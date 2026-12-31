import { createHash, randomBytes, randomInt } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { AuditService } from '../audit/audit.service';
import { describeError } from '../common/utils/describe-error.util';
import { tempPasswordHoras, vencimientoContrasenaTemporal } from '../common/utils/contrasena-temporal';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import * as argon2 from 'argon2';
import { verificarCuentaNueva } from '../subscriptions/limites-turnos';
import { nombreDelRol, queHace } from '../pos/dominio/permisos';

// Sin caracteres ambiguos (0/O, 1/l/I) para que sea legible al copiarla del email.
const TEMP_PASSWORD_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

// 24 horas: un link de acceso al panel dando vueltas en una casilla de mail
// es una puerta abierta — si no lo usó en el día, que pida que lo reinviten.
const INVITATION_TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000; // 1 día

@Injectable()
export class MembersService {
  private readonly logger = new Logger(MembersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    // Registro de auditoría (ítem `api.audit`). Opcional solo para los tests.
    private readonly audit?: AuditService,
  ) {}

  async findAll(businessId: string) {
    const members = await this.prisma.member.findMany({
      where: { businessId, bajaEn: null },
      include: { role: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return members.map((m) => this.toResponse(m));
  }

  async invite(businessId: string, actorRoleName: string, dto: InviteMemberDto, actorId?: string) {
    const existing = await this.prisma.member.findUnique({
      where: { businessId_email: { businessId, email: dto.email } },
    });
    if (existing) throw new ConflictException('Ese email ya es miembro de este negocio');

    const role = await this.prisma.role.findFirst({ where: { id: dto.roleId, businessId } });
    if (!role) throw new BadRequestException('Rol inválido');
    // Invitar acepta cualquier rol del negocio, incluido "owner": un admin
    // podía invitar a una cuenta suya como propietaria y, con ella, degradar
    // al dueño real. Mismo criterio que update(): solo el dueño crea dueños
    // (auditoría interna 10/09, ítem `api.members`).
    if (role.name === 'owner' && actorRoleName !== 'owner') {
      throw new UnprocessableEntityException('Solo el dueño puede invitar a otro propietario.');
    }
    // En un negocio de Turnos, las cuentas del equipo dependen del plan (subscriptions/limites-turnos.ts).
    await verificarCuentaNueva(this.prisma, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      include: { storefrontConfig: { select: { storeName: true } }, posConfig: { select: { businessId: true } } },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');

    const tempPassword = this.genTempPassword();
    const invitationToken = randomBytes(32).toString('hex');
    const invitationTokenExpiresAt = new Date(Date.now() + INVITATION_TOKEN_EXPIRY_MS);

    const tempPasswordHash = await argon2.hash(tempPassword, { type: argon2.argon2id });

    const member = await this.prisma.member.create({
      data: {
        businessId,
        name: dto.name,
        email: dto.email,
        roleId: dto.roleId,
        status: 'PENDING',
        hasTempPassword: true,
        // La temporal de la invitación vence junto con el link (24 h): el
        // login ya la rechazaba por assertInvitacionVigente, pero así la
        // columna dice lo mismo que el mail (hallazgo contrasena-temporal-reseteo).
        tempPasswordExpiresAt: invitationTokenExpiresAt,
        passwordHash: tempPasswordHash,
        invitationToken,
        invitationTokenExpiresAt,
      },
    });

    // El token de aceptación es un secreto aleatorio de un solo uso (32 bytes),
    // no el memberId — expira a las 24 horas y se limpia al aceptar (ver auth.service).
    const storeName = business.storefrontConfig?.storeName ?? business.name;
    const panelUrl = `${process.env.FRONTEND_URL ?? 'http://localhost:3001'}/aceptar-invitacion?token=${invitationToken}`;
    const emailSent = (await this.mail.sendMemberInvitation(
      dto.email,
      {
        storeName,
        roleName: business.posConfig ? nombreDelRol(role.name) : role.name,
        panelUrl,
        tempPassword,
      },
      { businessId, memberId: member.id },
    )) !== false;

    // Nombre y rol: el email del invitado no hace falta para saber qué pasó.
    await this.audit?.registrar({
      businessId, memberId: actorId, entityType: 'member', entityId: member.id, action: 'CREATE',
      changes: [
        { field: 'name', before: null, after: member.name },
        { field: 'role', before: null, after: role.name },
      ],
    });

    return {
      id: member.id,
      name: member.name,
      email: member.email,
      status: member.status,
      hasTempPassword: member.hasTempPassword,
      // (Fase 4 — Alex) Se devuelve también para que el panel la pueda mostrar
      // y copiar — el endpoint ya es solo owner/admin, y el email igual sale.
      tempPassword,
      // El proveedor puede rechazarlo: el panel dice si salió.
      emailSent,
    };
  }

  // actorId/actorRoleName: quién está editando (del token). Se usan para cerrar
  // la escalación de privilegios — el guard @Roles ya limita a owner/admin, pero
  // acá se protege el caso puntual del rol "owner", que ningún admin debe tocar.
  async update(
    businessId: string,
    actorId: string,
    actorRoleName: string,
    id: string,
    dto: UpdateMemberDto,
  ) {
    const objetivo = await this.findOneRaw(businessId, id);
    const esObjetivoOwner = objetivo.role.name === 'owner';

    // Al dueño solo lo edita el dueño, también el nombre: antes un admin podía
    // renombrarlo (auditoría interna 10/09, ítem `api.members`).
    if (esObjetivoOwner && actorRoleName !== 'owner' && !dto.roleId) {
      throw new UnprocessableEntityException('Solo el dueño puede editar a un propietario.');
    }

    // Nadie puede cambiarle el rol al dueño (ni degradarlo, ni "reasignarlo"),
    // y solo el propio dueño puede ascender a alguien a owner. Sin esto, un
    // admin podía hacerse owner o degradar al owner y después resetearle la clave.
    if (dto.roleId) {
      const nuevoRol = await this.prisma.role.findFirst({ where: { id: dto.roleId, businessId } });
      if (!nuevoRol) throw new BadRequestException('Rol inválido');

      const asciendeAOwner = nuevoRol.name === 'owner';
      if ((esObjetivoOwner || asciendeAOwner) && actorRoleName !== 'owner') {
        throw new UnprocessableEntityException('Solo el dueño puede cambiar el rol de propietario.');
      }
      // Un admin no puede reasignarse el rol a sí mismo (evita auto-ascensos y
      // que se saque permisos por error y quede sin acceso de gestión).
      if (id === actorId && actorRoleName !== 'owner') {
        throw new UnprocessableEntityException('No podés cambiar tu propio rol.');
      }
      // El último dueño no se degrada: el dueño sí podía cambiarse su propio
      // rol y dejar el negocio sin nadie que pueda borrar miembros, cambiar el
      // modo o pausar la tienda (auditoría interna 10/09, ítem `api.members`).
      if (esObjetivoOwner && !asciendeAOwner) {
        const owners = await this.prisma.member.count({ where: { businessId, role: { name: 'owner' } } });
        if (owners <= 1) {
          throw new UnprocessableEntityException('El negocio tiene que tener al menos un propietario. Nombrá a otro antes de cambiar este rol.');
        }
      }
    }

    // businessId va en el where del updateMany — la query garantiza el
    // aislamiento por sí misma, no depende del findOneRaw previo.
    const { count } = await this.prisma.member.updateMany({
      where: { id, businessId },
      data: { name: dto.name, roleId: dto.roleId },
    });
    if (count === 0) throw new NotFoundException('Miembro no encontrado');

    const updated = await this.findOneRaw(businessId, id);
    const cambios = AuditService.diferencias(
      { name: objetivo.name, role: objetivo.role.name },
      { name: updated.name, role: updated.role.name },
      ['name', 'role'],
    );
    if (cambios.length > 0) {
      await this.audit?.registrar({ businessId, memberId: actorId, entityType: 'member', entityId: id, action: 'UPDATE', changes: cambios });
    }
    if (objetivo.role.id !== updated.role.id && id !== actorId) await this.avisarCambioDeRol(businessId, updated);
    return this.toResponse(updated);
  }

  // (Fase 4 — Alex) Resetear la contraseña de un miembro: genera una temporal
  // nueva (mismo formato legible que la de la invitación), lo marca para que
  // deba cambiarla en el próximo acceso, y la devuelve para que el dueño pueda
  // copiarla del panel. Si sendEmail es true, el miembro recibe un mail con un
  // LINK a la pantalla de restablecer contraseña (crea la definitiva ahí mismo,
  // como en la invitación) + la temporal como plan B para entrar por el login.
  // El link reusa el motor de "olvidé mi contraseña" (código de un solo uso,
  // hasheado, con límite de intentos), con 1 hora de vida por venir en un mail.
  //
  // Al owner no se le resetea la contraseña desde acá: para eso está el flujo
  // propio de "olvidé mi contraseña" (forgot-password), que valida identidad.
  async resetPassword(businessId: string, actorId: string, actorRoleName: string, id: string, sendEmail: boolean) {
    const member = await this.findOneRaw(businessId, id);
    if (member.role.name === 'owner') {
      throw new UnprocessableEntityException('La contraseña del dueño se cambia desde "Olvidé mi contraseña"');
    }
    // La temporal vuelve en la respuesta: que un admin se la resetee a OTRO
    // admin era tomarle la cuenta a un par. Eso queda para el dueño; la propia
    // sí (auditoría interna 10/09, ítem `api.members`).
    if (member.role.name === 'admin' && actorRoleName !== 'owner' && member.id !== actorId) {
      throw new UnprocessableEntityException('Solo el dueño puede resetear la contraseña de un administrador.');
    }

    const tempPassword = this.genTempPassword();
    const tempPasswordHash = await argon2.hash(tempPassword, { type: argon2.argon2id });

    // La temporal vence (TEMP_PASSWORD_HORAS, default 72 h): quien la generó
    // la conoce, y sin vencimiento servía para entrar como esa persona para
    // siempre (hallazgo MEDIA contrasena-temporal-reseteo, auditoría 09/09).
    // El login la rechaza pasada la fecha; cambiarla la limpia.
    await this.prisma.member.update({
      where: { id: member.id },
      data: { passwordHash: tempPasswordHash, hasTempPassword: true, tempPasswordExpiresAt: vencimientoContrasenaTemporal() },
    });

    // Todas las sesiones abiertas del miembro dejan de valer: con la
    // contraseña vieja invalidada no tiene sentido dejar tokens vivos.
    await this.prisma.refreshToken.updateMany({
      where: { userId: member.id, userType: 'MEMBER', revokedAt: null },
      data: { revokedAt: new Date() },
    });

    let emailSent = false;
    if (sendEmail) {
      const business = await this.prisma.business.findUnique({
        where: { id: businessId },
        include: { storefrontConfig: { select: { storeName: true } } },
      });
      const storeName = business?.storefrontConfig?.storeName ?? business?.name ?? 'tu tienda';

      // Código de un solo uso para el link del mail — misma tabla y misma
      // validación que "olvidé mi contraseña" (hasheado, 5 intentos máx.).
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      await this.prisma.passwordResetToken.create({
        data: {
          codeHash: createHash('sha256').update(code).digest('hex'),
          email: member.email,
          userType: 'MEMBER',
          businessId,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hora: viene en un mail
        },
      });
      const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
      const resetUrl = `${frontend}/restablecer-contrasena?email=${encodeURIComponent(member.email)}&code=${code}`;

      emailSent = (await this.mail.sendMemberPasswordReset(
        member.email,
        { storeName, resetUrl, tempPassword, tempPasswordHoras: tempPasswordHoras() },
        { businessId, memberId: member.id },
      )) !== false;
    }

    // Que se reseteó y a quién; la contraseña temporal NUNCA va al registro.
    await this.audit?.registrar({
      businessId, memberId: actorId, entityType: 'member', entityId: member.id, action: 'UPDATE',
      changes: [{ field: 'reseteo_de_clave', before: null, after: member.name }],
    });
    return { tempPassword, emailSent };
  }

  async remove(businessId: string, id: string, actorId?: string) {
    const member = await this.findOneRaw(businessId, id);
    if (member.role.name === 'owner') {
      throw new UnprocessableEntityException('No se puede eliminar al owner');
    }

    // En el punto de venta, borrar a alguien dejaba sin nombre lo que vendió: se da de baja. Quien nunca entró no vendió nada.
    const pos = await this.negocioDePos(businessId);
    if (pos && member.status !== 'PENDING') {
      await this.darDeBaja(businessId, id);
    } else {
      const { count } = await this.prisma.member.deleteMany({ where: { id, businessId } });
      if (count === 0) throw new NotFoundException('Miembro no encontrado');
    }
    // Los códigos de recuperación pendientes de esa cuenta mueren con ella: si
    // se lo vuelve a invitar con el mismo email, un código viejo no puede
    // aplicarse a la cuenta nueva.
    await this.prisma.passwordResetToken.deleteMany({ where: { email: member.email, businessId, userType: 'MEMBER' } });
    await this.audit?.registrar({
      businessId, memberId: actorId, entityType: 'member', entityId: id, action: 'DELETE',
      changes: [
        { field: 'name', before: member.name, after: null },
        { field: 'role', before: member.role.name, after: null },
      ],
    });
    // Sin memberId: la cuenta ya no es de esa persona. A una invitación que nadie aceptó no hay nada que avisarle.
    if (pos && member.status !== 'PENDING') await this.avisar(() => this.mail.sendMemberRemoved(member.email, { nombre: member.name, storeName: pos.nombre }, { businessId }));
    return { ok: true };
  }

  // ── Punto de venta ───────────────────────────────────────────────────────

  /** Cómo se llama el negocio, si es de POS. */
  private async negocioDePos(businessId: string): Promise<{ nombre: string; subdomain: string } | null> {
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true, posConfig: { select: { businessId: true } } } });
    return b?.posConfig ? { nombre: b.name, subdomain: b.subdomain } : null;
  }

  /**
   * Queda la fila con su nombre y nada que sirva para entrar. El email se suelta: con él se la puede volver a invitar, y
   * los que no llevan a nadie (.invalid) nunca reciben correos.
   */
  private async darDeBaja(businessId: string, id: string): Promise<void> {
    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.member.updateMany({
        where: { id, businessId, bajaEn: null },
        data: { bajaEn: ahora, status: 'PENDING', email: `baja-${id}@baja.invalid`, passwordHash: null, googleId: null, invitationToken: null, invitationTokenExpiresAt: null },
      });
      if (count === 0) throw new NotFoundException('Miembro no encontrado');
      await tx.refreshToken.updateMany({ where: { userId: id, userType: 'MEMBER', revokedAt: null }, data: { revokedAt: ahora } });
      await tx.emailVerificationToken.deleteMany({ where: { memberId: id } });
      await tx.dispositivoApp.deleteMany({ where: { memberId: id } });
    });
  }

  private async avisarCambioDeRol(businessId: string, m: { id: string; name: string; email: string; status: string; role: { id: string; name: string } }): Promise<void> {
    const pos = m.status === 'ACTIVE' ? await this.negocioDePos(businessId) : null;
    if (!pos) return;
    const permisos = await this.prisma.rolePermission.findMany({ where: { roleId: m.role.id }, select: { permission: { select: { code: true } } } });
    await this.avisar(() => this.mail.sendMemberRoleChanged(
      m.email,
      { nombre: m.name, storeName: pos.nombre, roleName: nombreDelRol(m.role.name), queHace: m.role.name === 'owner' ? queHace(['pos.manage']) : queHace(permisos.map((p) => p.permission.code)), panelUrl: `https://${pos.subdomain}.orbita.site/panel` },
      { businessId, memberId: m.id },
    ));
  }

  /** El cambio ya se hizo: que el correo falle no lo deshace ni le da error a quien lo hizo. */
  private async avisar(envio: () => Promise<unknown>): Promise<void> {
    try {
      await envio();
    } catch (e) {
      this.logger.warn(`No se pudo mandar un correo del equipo: ${describeError(e)}`);
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private async findOneRaw(businessId: string, id: string) {
    const member = await this.prisma.member.findFirst({
      where: { id, businessId, bajaEn: null },
      include: { role: { select: { id: true, name: true } } },
    });
    if (!member) throw new NotFoundException('Miembro no encontrado');
    return member;
  }

  private toResponse(member: {
    id: string;
    name: string;
    email: string;
    role: { id: string; name: string };
    status: string;
    hasTempPassword: boolean;
    lastAccessAt: Date | null;
  }) {
    return {
      id: member.id,
      name: member.name,
      email: member.email,
      role: member.role,
      status: member.status,
      hasTempPassword: member.hasTempPassword,
      lastAccessAt: member.lastAccessAt,
    };
  }

  private genTempPassword(): string {
    const bytes = randomBytes(12);
    let out = '';
    for (let i = 0; i < 12; i++) {
      out += TEMP_PASSWORD_CHARS[bytes[i] % TEMP_PASSWORD_CHARS.length];
    }
    return out;
  }
}
