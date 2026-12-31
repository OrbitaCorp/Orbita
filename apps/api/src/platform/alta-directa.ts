import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PERMISSIONS } from '../common/permisos/catalogo';
import { motivoSubdominioInvalido } from '../common/utils/subdominio';
import { ROLE_DEFS, ROLE_PERMISSIONS } from '../onboarding/onboarding.service';
import type { PrismaService } from '../prisma/prisma.service';

// Lo que comparten los negocios que se crean desde Superadmin (Alquileres y Turnos): los datos del dueño y lo que todo
// negocio necesita para existir (sucursal, roles con sus permisos, dueño y configs), igual que
// OnboardingService.registerBusiness. Lo propio de cada módulo lo suma su servicio, en la misma transacción.

export interface DatosDelAltaDirecta {
  nombre: string;
  subdominio: string;
  duenoNombre: string;
  duenoEmail: string;
  contrasena: string;
}

export interface AltaPreparada {
  nombre: string;
  subdomain: string;
  email: string;
  duenoNombre: string;
  passwordHash: string;
  /** El email ya era de una cuenta: entra con su contraseña de siempre, y la que se escribió no se usa. */
  cuentaExistente: boolean;
  permisos: Map<string, string>;
}

/** Comprueba el subdominio y el email, y deja listo lo que va fuera de la transacción. No crea el negocio. */
export async function prepararAltaDirecta(prisma: PrismaService, d: DatosDelAltaDirecta): Promise<AltaPreparada> {
  const subdomain = d.subdominio.trim().toLowerCase();
  const email = d.duenoEmail.trim().toLowerCase();

  const motivo = motivoSubdominioInvalido(subdomain);
  if (motivo) throw new BadRequestException(motivo);
  if (await prisma.business.findUnique({ where: { subdomain }, select: { id: true } })) {
    throw new ConflictException('Ese subdominio ya está en uso.');
  }
  // Si el dueño ya tiene una cuenta, este espacio se le suma (auth/espacios.ts): entra con su contraseña de siempre y
  // la que se escribió acá no se usa. Solo con el email confirmado, que es lo que asegura que la cuenta es de esa
  // persona: el superadmin no puede comprobar su contraseña.
  let hashDeSiempre: string | null = null;
  if (await prisma.member.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } })) {
    const cuenta = await prisma.member.findFirst({
      where: { email, emailVerified: true, passwordHash: { not: null }, hasTempPassword: false, status: 'ACTIVE', readOnly: false, role: { name: 'owner' }, business: { deletedAt: null } },
      select: { passwordHash: true },
      orderBy: { createdAt: 'asc' },
    });
    hashDeSiempre = cuenta?.passwordHash ?? null;
    if (!hashDeSiempre) throw new ConflictException('Ese email ya está en un negocio de Órbita y no se le puede sumar otro: tiene que ser el del dueño y estar confirmado.');
  }
  const passwordHash = hashDeSiempre ?? (await argon2.hash(d.contrasena, { type: argon2.argon2id }));

  // El catálogo de permisos es global: se asegura fuera de la transacción, como en el alta.
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({ where: { code: perm.code }, update: {}, create: perm });
  }
  const filas = await prisma.permission.findMany({ where: { code: { in: Object.values(ROLE_PERMISSIONS).flat() } } });
  return {
    nombre: d.nombre.trim(), subdomain, email, duenoNombre: d.duenoNombre.trim(), passwordHash,
    cuentaExistente: !!hashDeSiempre,
    permisos: new Map(filas.map((p) => [p.code, p.id])),
  };
}

/** El negocio con su sucursal, sus roles, su dueño y sus configs. `propio`: lo que cambia según el módulo (rubro, visibilidad). */
export async function crearBaseDelNegocio(
  tx: Prisma.TransactionClient,
  alta: AltaPreparada,
  propio: Pick<Prisma.BusinessUncheckedCreateInput, 'industry' | 'subrubros'> & Partial<Prisma.BusinessUncheckedCreateInput>,
) {
  const business = await tx.business.create({
    data: { name: alta.nombre, subdomain: alta.subdomain, mode: 'FULL', isActive: true, operatesOnline: true, ...propio },
  });
  const businessId = business.id;
  await tx.branch.create({ data: { businessId, name: 'Principal', isDefault: true } });

  const roles: Record<string, { id: string }> = {};
  for (const def of ROLE_DEFS) {
    const role = await tx.role.create({ data: { businessId, name: def.name, color: def.color, isDefault: true } });
    roles[def.name] = role;
    const ids = (ROLE_PERMISSIONS[def.name] ?? []).map((c) => alta.permisos.get(c)).filter((id): id is string => !!id);
    if (ids.length > 0) await tx.rolePermission.createMany({ data: ids.map((permissionId) => ({ roleId: role.id, permissionId })) });
  }

  const member = await tx.member.create({
    data: {
      businessId,
      name: alta.duenoNombre,
      email: alta.email,
      roleId: roles.owner.id,
      status: 'ACTIVE',
      hasTempPassword: false,
      passwordHash: alta.passwordHash,
      // Lo cargó un superadmin: no se le pide verificar el email.
      emailVerified: true,
    },
  });

  await tx.businessConfig.create({
    data: { businessId, acceptsMercadopago: false, acceptsCash: false, acceptsTransfer: false, acceptsPickup: false, acceptsCard: false, acceptsCoordinateLater: false },
  });
  await tx.storefrontConfig.create({
    data: { businessId, storeName: alta.nombre, colorMode: 'light', showRating: true, showNewBadge: true, showWhatsapp: true, showLowStock: false },
  });
  await tx.notificationConfig.create({
    data: { businessId, matrix: { nuevo_pedido: { panel: true, email: true }, pago_confirmado: { panel: true, email: true } } },
  });
  return { business, member };
}
