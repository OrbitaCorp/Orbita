import { BadRequestException, ConflictException, Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { PERMISSIONS } from '../common/permisos/catalogo';
import { motivoSubdominioInvalido } from '../common/utils/subdominio';
import { ROLE_DEFS, ROLE_PERMISSIONS } from '../onboarding/onboarding.service';
import { NotificacionesEquipoService } from '../notificaciones-app/notificaciones-equipo.service';
import { avisoDeAltaDirecta } from '../subscriptions/avisos-al-telefono';
import { CrearNegocioAlquileresDto } from './dto/crear-negocio-alquileres.dto';

/** Alojamiento por noche. Las claves son las de RUBROS_ALQUILERES del front (apps/web/src/modules/alquileres/datos). */
const RUBROS_DE_ESTADIA = ['casa', 'depto', 'cabana', 'quinta', 'hostel', 'camping'] as const;

/** Lo que se alquila por hora (canchas, salas, boxes): su panel escribe en la API desde la etapa C1 de canchas. */
export const RUBROS_POR_HORA = ['canchas', 'salas-ensayo', 'boxes', 'estudio', 'cowork', 'sala-reuniones'] as const;

/**
 * Rubros de Alquileres que se pueden crear hoy: alojamiento por noche y alquiler
 * por hora. Los salones y el alquiler por mes se suman cuando su panel escriba
 * en la API. El formulario de Superadmin ofrece los mismos, en este orden
 * (apps/web/src/modules/superadmin/negocioAlquileres.ts).
 */
export const RUBROS_ALQUILERES_HABILITADOS = [...RUBROS_DE_ESTADIA, ...RUBROS_POR_HORA] as const;

/**
 * El horario con el que nace un negocio por hora: todos los días (0 = domingo)
 * de 09:00 a 24:00. Sin horario el motor no ofrece ningún turno; el dueño lo
 * cambia después en su panel (Horarios).
 */
export const HORARIO_DE_FABRICA_POR_HORA: Record<string, [number, number][]> = Object.fromEntries(
  ['0', '1', '2', '3', '4', '5', '6'].map((dia) => [dia, [[540, 1440]] as [number, number][]]),
);

const MOTIVO_OCULTO = 'Negocio de prueba de Alquileres, creado desde Superadmin';
const MOTIVO_CORTESIA = 'Alquileres todavía no se cobra: negocio creado desde Superadmin';

/**
 * Crear un negocio de Alquileres desde Superadmin.
 *
 * El alta pública sigue con Alquileres en "Próximamente": mientras tanto esta
 * es la única forma de tener un negocio real de alquiler (plan
 * docs/superpowers/plans/2026-11-23-alquileres-en-produccion.md, etapa 1).
 * Arma lo mismo que OnboardingService.registerBusiness (sucursal, roles con
 * sus permisos, dueño, configs) y además:
 *  - el rubro en `industry: "alquileres"` y `subrubros`, como Turnos;
 *  - oculto de buscadores (`hiddenFromSearch`): se entra solo con el link;
 *  - cortesía por un año, sin cobro;
 *  - la config de reservas del módulo, con confirmación manual: una reserva
 *    del sitio queda pendiente hasta que el dueño registra la seña;
 *  - el dueño entra con la contraseña que eligió el superadmin. No se le fuerza
 *    el cambio al entrar: esa pantalla hoy vive en el panel de Tienda (Mi
 *    perfil), y el panel de Alquileres todavía no tiene la suya. Son negocios
 *    de prueba del equipo; la puede cambiar con "¿Olvidaste tu contraseña?".
 */
@Injectable()
export class NegociosAlquileresService {
  constructor(
    private readonly prisma: PrismaService,
    // El teléfono del equipo de Órbita. Opcional para los tests que arman el service a mano.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
  ) {}

  async crear(adminId: string, dto: CrearNegocioAlquileresDto) {
    const subdomain = dto.subdominio.trim().toLowerCase();
    const email = dto.duenoEmail.trim().toLowerCase();
    const nombre = dto.nombre.trim();

    if (!(RUBROS_ALQUILERES_HABILITADOS as readonly string[]).includes(dto.rubro)) {
      throw new BadRequestException('Por ahora se pueden crear negocios de alojamiento por noche o de alquiler por hora. Los salones vienen después.');
    }
    const motivo = motivoSubdominioInvalido(subdomain);
    if (motivo) throw new BadRequestException(motivo);
    if (await this.prisma.business.findUnique({ where: { subdomain }, select: { id: true } })) {
      throw new ConflictException('Ese subdominio ya está en uso.');
    }
    // Si el dueño ya tiene una cuenta, este espacio se le suma (auth/espacios.ts): entra con su contraseña de siempre y
    // la que se escribió acá no se usa. Solo con el email confirmado, que es lo que asegura que la cuenta es de esa
    // persona: el superadmin no puede comprobar su contraseña.
    let hashDeSiempre: string | null = null;
    if (await this.prisma.member.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } })) {
      const cuenta = await this.prisma.member.findFirst({
        where: { email, emailVerified: true, passwordHash: { not: null }, hasTempPassword: false, status: 'ACTIVE', readOnly: false, role: { name: 'owner' }, business: { deletedAt: null } },
        select: { passwordHash: true },
        orderBy: { createdAt: 'asc' },
      });
      hashDeSiempre = cuenta?.passwordHash ?? null;
      if (!hashDeSiempre) throw new ConflictException('Ese email ya está en un negocio de Órbita y no se le puede sumar otro: tiene que ser el del dueño y estar confirmado.');
    }

    const passwordHash = hashDeSiempre ?? (await argon2.hash(dto.contrasena, { type: argon2.argon2id }));

    // El catálogo de permisos es global: se asegura fuera de la transacción, como en el alta.
    for (const perm of PERMISSIONS) {
      await this.prisma.permission.upsert({ where: { code: perm.code }, update: {}, create: perm });
    }
    const permisos = await this.prisma.permission.findMany({ where: { code: { in: Object.values(ROLE_PERMISSIONS).flat() } } });
    const porCodigo = new Map(permisos.map((p) => [p.code, p.id]));

    const ahora = new Date();
    const finCortesia = new Date(ahora.getFullYear() + 1, ahora.getMonth(), ahora.getDate());

    const { business, member } = await this.prisma.$transaction(
      async (tx) => {
        const business = await tx.business.create({
          data: {
            name: nombre,
            industry: 'alquileres',
            subrubros: [dto.rubro],
            subdomain,
            mode: 'FULL',
            isActive: true,
            operatesOnline: true,
            hiddenFromSearch: true,
            hiddenFromSearchReason: MOTIVO_OCULTO,
            // Sin el tutorial de primeros pasos de Tienda: no aplica a este panel.
            tutorial: { variante: 'checklist', fase: 'terminado', etapa: 2, paso: 0, hechas: [], minimizado: false },
          },
        });
        await tx.branch.create({ data: { businessId: business.id, name: 'Principal', isDefault: true } });

        const roles: Record<string, { id: string }> = {};
        for (const def of ROLE_DEFS) {
          const role = await tx.role.create({ data: { businessId: business.id, name: def.name, color: def.color, isDefault: true } });
          roles[def.name] = role;
          const ids = (ROLE_PERMISSIONS[def.name] ?? []).map((c) => porCodigo.get(c)).filter((id): id is string => !!id);
          if (ids.length > 0) await tx.rolePermission.createMany({ data: ids.map((permissionId) => ({ roleId: role.id, permissionId })) });
        }

        const member = await tx.member.create({
          data: {
            businessId: business.id,
            name: dto.duenoNombre.trim(),
            email,
            roleId: roles.owner.id,
            status: 'ACTIVE',
            hasTempPassword: false,
            passwordHash,
            // Lo cargó un superadmin: no se le pide verificar el email.
            emailVerified: true,
          },
        });

        await tx.businessConfig.create({
          data: { businessId: business.id, acceptsMercadopago: false, acceptsCash: false, acceptsTransfer: false, acceptsPickup: false, acceptsCard: false, acceptsCoordinateLater: false },
        });
        await tx.storefrontConfig.create({
          data: { businessId: business.id, storeName: nombre, colorMode: 'light', showRating: true, showNewBadge: true, showWhatsapp: true, showLowStock: false },
        });
        await tx.notificationConfig.create({
          data: { businessId: business.id, matrix: { nuevo_pedido: { panel: true, email: true }, pago_confirmado: { panel: true, email: true } } },
        });
        await tx.subscription.create({
          data: {
            businessId: business.id, origin: 'COMP', status: 'ACTIVE', plan: 'standard', amount: new Prisma.Decimal(0),
            currentPeriodStart: ahora, currentPeriodEnd: finCortesia, grantedBy: adminId, grantReason: MOTIVO_CORTESIA,
          },
        });
        await tx.reservaConfig.create({
          data: {
            businessId: business.id, modulo: 'ALQUILERES', activo: true,
            // Manual: la reserva del sitio queda pendiente hasta que el dueño registra la seña.
            confirmacion: 'MANUAL',
            // La estadía no tiene horario de apertura: se entra y se sale a la hora de cada propiedad.
            // Lo que se alquila por hora nace abierto todos los días, de 9 a 24.
            horario: (RUBROS_POR_HORA as readonly string[]).includes(dto.rubro) ? HORARIO_DE_FABRICA_POR_HORA : {},
            anticipacionMinimaMinutos: 0, anticipacionMaximaDias: 365,
            cancelacionHastaHoras: 48, reprogramacionHastaHoras: 48,
            senaPorcentaje: 30, senaReembolsable: true,
            // En la estadía, una misma persona no puede tomar todas las fechas desde el sitio: la pendiente no se vence sola.
            maximoActivasPorCliente: (RUBROS_DE_ESTADIA as readonly string[]).includes(dto.rubro) ? 5 : 0, listaDeEspera: false,
          },
        });
        await tx.platformAdminLog.create({
          data: { adminId, action: 'create_alquileres_business', targetType: 'business', targetId: business.id, details: { subdomain, rubro: dto.rubro, ownerEmail: email } },
        });
        return { business, member };
      },
      { timeout: 15000 },
    );

    // Al resto del equipo: quien lo creó ya lo sabe. Nunca tira.
    await this.equipo?.avisar(async () => {
      const admin = await this.prisma.platformAdmin.findUnique({ where: { id: adminId }, select: { name: true } });
      const como = `Alquileres, con un año de cortesía. Lo creó ${admin?.name ?? 'alguien del equipo'} desde el superadmin.`;
      return { ...avisoDeAltaDirecta({ id: business.id, name: nombre }, como), salvo: adminId };
    });

    return { business: { id: business.id, name: business.name, subdomain: business.subdomain }, owner: { email: member.email } };
  }
}
