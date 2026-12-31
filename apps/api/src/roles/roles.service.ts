import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UpsertRoleDto } from './dto/upsert-role.dto';
import { EVENTOS_AL_EQUIPO } from '../notifications/notification-events';

const roleInclude = {
  rolePermissions: { include: { permission: true } },
  // Sin quienes dejaron el equipo (Member.bajaEn).
  _count: { select: { members: { where: { bajaEn: null } } } },
} satisfies Prisma.RoleInclude;

type RoleWithRelations = Prisma.RoleGetPayload<{ include: typeof roleInclude }>;

// Nombres que un rol personalizado no puede usar. Los permisos de "zona
// peligrosa" (pausar la tienda, cambiar el modo, invitar, borrar miembros)
// los decide RolesGuard por el NOMBRE del rol, no por sus permisos, y
// MembersService trata como dueño a quien tiene un rol llamado "owner". Un
// rol personalizado renombrado "owner" o "admin" heredaba todo eso: un admin
// renombraba el rol de un empleado y lo convertía en dueño (auditoría interna
// 10/09, ítem `api.roles`). "propietario" es como el panel muestra owner/admin.
const NOMBRES_RESERVADOS = ['owner', 'admin', 'propietario'];

// Un código repetido en el array creaba dos filas iguales en role_permissions
// y la unique las rechazaba con un 500 (auditoría interna 10/09).
const sinRepetidos = (codes: string[]) => [...new Set(codes)];

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    // Registro de auditoría (ítem `api.audit`). Opcional solo para los tests.
    private readonly audit?: AuditService,
  ) {}

  // ── Roles ────────────────────────────────────────────────────────────────

  async findAll(businessId: string) {
    const roles = await this.prisma.role.findMany({
      where: { businessId },
      include: roleInclude,
      orderBy: { createdAt: 'asc' },
    });
    // El rol de fábrica "admin" quedó deprecado: tenía los MISMOS permisos que
    // owner, así que para el negocio eran un solo rol ("Propietario") con dos
    // nombres. Los negocios nuevos ya no lo crean (ver onboarding.service); a
    // los que lo tienen de antes se lo escondemos SI no hay nadie asignado —
    // si alguien todavía lo usa se sigue mostrando, para no dejar a un miembro
    // con un rol fantasma que el panel no sabe nombrar.
    const visibles = roles.filter(
      (r) => !(r.isDefault && r.name === 'admin' && r._count.members === 0),
    );
    return visibles.map((r) => this.toResponse(r));
  }

  async create(businessId: string, dto: UpsertRoleDto, actorId?: string) {
    const permissions = sinRepetidos(dto.permissions);
    await this.validatePermissionCodes(permissions);
    await this.assertNombreDisponible(businessId, dto.name);
    const avisos = this.validarAvisos(dto.notificationEvents);

    const role = await this.prisma.role.create({
      data: {
        businessId,
        name: dto.name.trim(),
        description: dto.description ?? null,
        color: dto.color ?? null,
        isDefault: false,
        notificationEvents: avisos ?? Prisma.DbNull,
        rolePermissions: {
          create: permissions.map((code) => ({ permission: { connect: { code } } })),
        },
      },
      include: roleInclude,
    });
    await this.audit?.registrar({
      businessId, memberId: actorId, entityType: 'role', entityId: role.id, action: 'CREATE',
      changes: [
        { field: 'name', before: null, after: role.name },
        { field: 'permissions', before: null, after: permissions },
      ],
    });
    return this.toResponse(role);
  }

  async update(businessId: string, id: string, dto: UpsertRoleDto, actorId?: string) {
    const role = await this.findOneRaw(businessId, id);
    // El rol de DUEÑO no se toca nunca: sacarle permisos al owner es la
    // receta para que un negocio se deje afuera de su propio panel.
    if (role.isDefault && (role.name === 'owner' || role.name === 'admin')) {
      throw new UnprocessableEntityException('El rol de propietario no se puede editar');
    }
    const permissions = sinRepetidos(dto.permissions);
    await this.validatePermissionCodes(permissions);
    const avisos = this.validarAvisos(dto.notificationEvents);
    // Solo los roles personalizados cambian de nombre (los de fábrica lo conservan).
    if (!role.isDefault) await this.assertNombreDisponible(businessId, dto.name, id);
    // Foto de antes para el registro de auditoría (solo si hay dónde registrar).
    const permisosAntes = this.audit
      ? (await this.prisma.rolePermission.findMany({ where: { roleId: id }, select: { permission: { select: { code: true } } } }))
          .map((rp) => rp.permission.code)
          .sort()
      : [];

    // Reemplazo completo de permisos: más simple y predecible que un diff
    // incremental, y el volumen por rol (~19 permisos máx.) lo hace barato.
    const updated = await this.prisma.$transaction(async (tx) => {
      // El update de campos escalares va scopeado por businessId acá mismo — no
      // depende del findOneRaw de arriba para el aislamiento.
      //
      // Para un rol DE FÁBRICA (admin/empleado) solo se editan los PERMISOS:
      // el nombre y el color son identidad del sistema y quedan como están
      // (se reescribe el mismo nombre solo para conservar el chequeo de
      // tenencia por count). Un rol custom edita todo.
      const { count } = await tx.role.updateMany({
        where: { id, businessId },
        data: role.isDefault
          ? { name: role.name, notificationEvents: avisos ?? Prisma.DbNull }
          : { name: dto.name.trim(), description: dto.description ?? null, color: dto.color ?? null, notificationEvents: avisos ?? Prisma.DbNull },
      });
      if (count === 0) throw new NotFoundException('Rol no encontrado');

      // rolePermissions es un nested write: Prisma solo lo acepta contra un
      // `where` por clave única, no admite updateMany con relaciones anidadas.
      // Usar `id` solo acá es seguro porque el updateMany de arriba, en la misma
      // transacción, ya confirmó que este `id` pertenece a `businessId` — y
      // businessId de un Role nunca se reasigna (ningún endpoint lo modifica),
      // así que no queda ventana de carrera real.
      return tx.role.update({
        where: { id },
        data: {
          rolePermissions: {
            deleteMany: {},
            create: permissions.map((code) => ({ permission: { connect: { code } } })),
          },
        },
        include: roleInclude,
      });
    });

    const cambios = AuditService.diferencias(
      { name: role.name, permissions: permisosAntes, notificationEvents: role.notificationEvents ?? null },
      { name: updated.name, permissions: [...permissions].sort(), notificationEvents: avisos },
      ['name', 'permissions', 'notificationEvents'],
    );
    if (cambios.length > 0) {
      await this.audit?.registrar({ businessId, memberId: actorId, entityType: 'role', entityId: id, action: 'UPDATE', changes: cambios });
    }
    return this.toResponse(updated);
  }

  async remove(businessId: string, id: string, actorId?: string) {
    const role = await this.findOneRaw(businessId, id);
    if (role.isDefault) {
      throw new UnprocessableEntityException('No se puede eliminar un rol por defecto');
    }

    let result: Prisma.BatchPayload;
    const borrar = () => this.prisma.role.deleteMany({ where: { id, businessId } });
    try {
      // Si solo lo tiene gente que ya dejó el equipo, no traba: pasan al rol de fábrica, que no usan.
      result = await borrar().catch(async (err: unknown) => {
        if (!(await this.soltarBajas(businessId, id, err))) throw err;
        return borrar();
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new UnprocessableEntityException(
          'No se puede eliminar: hay miembros con este rol asignado',
        );
      }
      throw err;
    }
    if (result.count === 0) throw new NotFoundException('Rol no encontrado');

    await this.audit?.registrar({
      businessId, memberId: actorId, entityType: 'role', entityId: id, action: 'DELETE',
      changes: [{ field: 'name', before: role.name, after: null }],
    });
    return { ok: true };
  }

  private async soltarBajas(businessId: string, roleId: string, err: unknown): Promise<boolean> {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003')) return false;
    const bajas = await this.prisma.member?.count({ where: { businessId, roleId, bajaEn: { not: null } } });
    const otro = bajas ? await this.prisma.role.findFirst({ where: { businessId, name: 'empleado', id: { not: roleId } }, select: { id: true } }) : null;
    if (!otro) return false;
    await this.prisma.member.updateMany({ where: { businessId, roleId, bajaEn: { not: null } }, data: { roleId: otro.id } });
    return true;
  }

  // ── Permissions (catálogo global) ───────────────────────────────────────

  findAllPermissions() {
    return this.prisma.permission.findMany({ orderBy: [{ group: 'asc' }, { label: 'asc' }] });
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private async findOneRaw(businessId: string, id: string) {
    const role = await this.prisma.role.findFirst({ where: { id, businessId } });
    if (!role) throw new NotFoundException('Rol no encontrado');
    return role;
  }

  // Ver NOMBRES_RESERVADOS arriba. Tampoco se repiten nombres dentro del
  // negocio (sin distinguir mayúsculas): el panel muestra los roles por nombre.
  private async assertNombreDisponible(businessId: string, nombre: string, exceptoId?: string) {
    const limpio = nombre.trim();
    if (NOMBRES_RESERVADOS.includes(limpio.toLowerCase())) {
      throw new BadRequestException(`"${limpio}" es un nombre reservado del sistema, elegí otro`);
    }
    const repetido = await this.prisma.role.findFirst({
      where: { businessId, name: { equals: limpio, mode: 'insensitive' }, ...(exceptoId ? { id: { not: exceptoId } } : {}) },
      select: { id: true },
    });
    if (repetido) throw new BadRequestException('Ya hay un rol con ese nombre en este negocio');
  }

  // Avisos por email de un rol: null = todos. Una lista que ya cubre todos los
  // eventos del equipo se guarda como null, así "todos" tiene una sola forma (y un
  // evento nuevo que se agregue más adelante le llega también a estos roles).
  private validarAvisos(eventos?: string[] | null): string[] | null {
    if (!eventos) return null;
    const unicos = [...new Set(eventos)];
    const validos = new Set<string>(EVENTOS_AL_EQUIPO);
    const invalidos = unicos.filter((e) => !validos.has(e));
    if (invalidos.length > 0) {
      throw new BadRequestException(`Avisos inválidos: ${invalidos.join(', ')}`);
    }
    return EVENTOS_AL_EQUIPO.every((e) => unicos.includes(e)) ? null : unicos;
  }

  private async validatePermissionCodes(codes: string[]) {
    if (codes.length === 0) return;
    const found = await this.prisma.permission.findMany({ where: { code: { in: codes } } });
    const foundCodes = new Set(found.map((p) => p.code));
    const invalid = codes.filter((c) => !foundCodes.has(c));
    if (invalid.length > 0) {
      throw new BadRequestException(`Permisos inválidos: ${invalid.join(', ')}`);
    }
  }

  private toResponse(role: RoleWithRelations) {
    return {
      id: role.id,
      name: role.name,
      description: role.description,
      color: role.color,
      isDefault: role.isDefault,
      permissions: role.rolePermissions.map((rp) => rp.permission.code),
      // null = recibe todos los avisos por email.
      notificationEvents: (role.notificationEvents as string[] | null) ?? null,
      memberCount: role._count.members,
    };
  }
}
