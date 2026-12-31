import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { leerModulosAlta } from './modulos-alta';
import { AuthService } from '../auth/auth.service';
import { MailService } from '../mail/mail.service';
import { RegisterBusinessDto } from './dto/register-business.dto';
import { UpdateOnboardingBusinessDto } from './dto/update-onboarding-business.dto';
import { AltaTurnosDto } from './dto/alta-turnos.dto';
import type { PaginaDeTraslados } from './dto/alta-traslados.dto';
import { errorDeHorario } from '../reservas/dominio/horario';
import { motivoSubdominioInvalido } from '../common/utils/subdominio';
import { buscarSucursalPrincipal } from '../common/utils/sucursal-principal';
import { PERMISSIONS } from '../common/permisos/catalogo';
import { esSubrubroPos, modulosDe } from '../pos/dominio/subrubros';
import { randomUUID } from 'crypto';
import * as argon2 from 'argon2';

// Plazo para verificar el email desde "Mi perfil" del panel. Vive acá porque
// acá nace el member; member-profile lo vuelve a aplicar si cambia el email.
export const DIAS_PARA_VERIFICAR_EMAIL = 14;

// ─── Catálogo de rubros (RBT-292/293) ──────────────────────────────────────
// Única fuente de verdad para el selector de rubros del onboarding (antes
// vivía hardcodeado en el frontend, en dos lugares que podían desincronizarse
// — ver PENDIENTES.md). `icon` es un string (nombre de ícono de lucide-react)
// que el frontend mapea localmente a un componente; el backend no puede
// devolver JSX. Solo "tienda" tiene `subrubros` y `disponible: true` — el
// resto son rubros "Próximamente" (roadmap visible, sin funcionalidad real
// todavía), consistente con "por ahora solo Tienda" del contrato original.

const CATEGORIAS = [
  { key: 'tienda', label: 'Tienda & Stock', icon: 'ShoppingBag' },
  { key: 'turnos', label: 'Turnos & Agenda', icon: 'CalendarDays' },
  { key: 'gastro', label: 'Gastronomía', icon: 'UtensilsCrossed' },
  { key: 'servicios', label: 'Servicios', icon: 'Wrench' },
  { key: 'turismo', label: 'Traslados', icon: 'Plane' },
  { key: 'educacion', label: 'Educación', icon: 'GraduationCap' },
  { key: 'eventos', label: 'Eventos', icon: 'PartyPopper' },
] as const;

export const TIENDA_SUBRUBROS = [
  // 'detodo' va primero a pedido: es la opción "no encaja en ninguna de las
  // otras", y quien vende de todo un poco no debería tener que escanear las
  // demás tarjetas para encontrarla al final.
  //
  // La `key` es la que usa el alta de producto para sugerir variantes y
  // especificaciones (ver PRESETS en apps/web/src/modules/ventas/panel/
  // catalogo/presetsVariantes.ts): un subrubro nuevo acá necesita su entrada
  // allá, o el negocio que lo elija cae a los modelos genéricos.
  { key: 'detodo', icon: 'Store', label: 'De todo un poco', descripcion: 'Tienda variada sin un rubro fijo', tipo: 'simple' },
  { key: 'indumentaria', icon: 'Shirt', label: 'Indumentaria', descripcion: 'Talles, colores y variantes', tipo: 'variantes' },
  { key: 'calzado', icon: 'Footprints', label: 'Calzado', descripcion: 'Numeración y variantes por talle', tipo: 'variantes' },
  { key: 'cosmetica', icon: 'Sparkles', label: 'Perfumería / Cosmética', descripcion: 'Vencimientos y control de lotes', tipo: 'simple' },
  { key: 'electronica', icon: 'Smartphone', label: 'Electrónica', descripcion: 'N° de serie / IMEI por unidad', tipo: 'serie' },
  { key: 'ferreteria', icon: 'Hammer', label: 'Ferretería', descripcion: 'Miles de SKUs, venta por unidad', tipo: 'simple' },
  { key: 'corralon', icon: 'Package2', label: 'Corralón / Construcción', descripcion: 'Venta por m², kg o litro', tipo: 'volumen' },
  { key: 'libreria', icon: 'BookOpen', label: 'Librería', descripcion: 'ISBN, editorial y autor', tipo: 'simple' },
  { key: 'jugueteria', icon: 'Gift', label: 'Juguetería / Regalería', descripcion: 'Edad recomendada por producto y regalos por ocasión', tipo: 'simple' },
  { key: 'petshop', icon: 'PawPrint', label: 'Pet Shop', descripcion: 'Alimentos por peso y accesorios', tipo: 'volumen' },
  { key: 'repuestos', icon: 'Car', label: 'Repuestos Automotor', descripcion: 'Compatibilidad por modelo de vehículo', tipo: 'serie' },
  { key: 'joyeria', icon: 'Gem', label: 'Joyería', descripcion: 'Materiales, peso y tasación', tipo: 'simple' },
  { key: 'muebleria', icon: 'Sofa', label: 'Mueblería', descripcion: 'Medidas físicas y variantes de color', tipo: 'simple' },
  { key: 'informatica', icon: 'Monitor', label: 'Informática', descripcion: 'Compatibilidades técnicas', tipo: 'serie' },
  { key: 'mayorista', icon: 'Package', label: 'Distribuidora / Mayorista', descripcion: 'Precios escalonados por volumen', tipo: 'volumen' },
  { key: 'limpieza', icon: 'Droplets', label: 'Limpieza', descripcion: 'Litros y concentración', tipo: 'volumen' },
  { key: 'vivero', icon: 'Sprout', label: 'Vivero / Floricultura', descripcion: 'Plantas y flores con cuidados especiales', tipo: 'volumen' },
  // 'artistica' y 'merceria' venían combinados en un solo rubro ("Artística /
  // Mercería"); se separaron a pedido (RBT — ver comentario en Jira) porque
  // son dos tipos de negocio distintos con variantes distintas: Artística es
  // materiales sueltos (simple), Mercería vende por color/medida como
  // Indumentaria (variantes).
  { key: 'artistica', icon: 'Palette', label: 'Artística', descripcion: 'Materiales, técnica y tamaño de cada obra', tipo: 'simple' },
  { key: 'artesanias', icon: 'Amphora', label: 'Artesanías', descripcion: 'Piezas hechas a mano, por material, tamaño y color', tipo: 'simple' },
  { key: 'merceria', icon: 'Scissors', label: 'Mercería', descripcion: 'Hilos, telas y variantes de color y medida', tipo: 'variantes' },
  { key: 'pasteleria', icon: 'Cake', label: 'Pastelerías', descripcion: 'Tamaños, sabores y fecha de entrega', tipo: 'variantes' },
  { key: 'insumos', icon: 'Boxes', label: 'Insumos', descripcion: 'Materiales y materias primas variadas, sin rubro fijo', tipo: 'simple' },
  // Tanda del 2026-09-18: rubros comunes de tienda online que no tenían una
  // tarjeta propia y caían en "De todo un poco". Las descripciones nombran
  // solo lo que el alta de producto sugiere de verdad (variantes y ficha
  // técnica) — nada de "venta por metro" ni "IMEI por unidad", que el
  // producto todavía no tiene.
  { key: 'pesca', icon: 'Fish', label: 'Artículos de pesca', descripcion: 'Largo de caña, diámetro de línea y número de anzuelo', tipo: 'variantes' },
  { key: 'deportes', icon: 'Dumbbell', label: 'Deportes / Fitness', descripcion: 'Talles, pesos y equipamiento', tipo: 'variantes' },
  { key: 'bebes', icon: 'Baby', label: 'Bebés / Maternidad', descripcion: 'Talles por edad y pañales por tamaño', tipo: 'variantes' },
  { key: 'alimentos', icon: 'Apple', label: 'Almacén / Dietética', descripcion: 'Peso, sabor y presentación', tipo: 'variantes' },
  { key: 'celulares', icon: 'Headphones', label: 'Accesorios de celular', descripcion: 'Fundas por modelo, cargadores y conectores', tipo: 'variantes' },
  { key: 'hogar', icon: 'Lamp', label: 'Hogar / Deco / Bazar', descripcion: 'Medidas de cama, capacidad y colores', tipo: 'variantes' },
  { key: 'bicicleteria', icon: 'Bike', label: 'Bicicletería', descripcion: 'Rodado, talle de cuadro y repuestos', tipo: 'variantes' },
] as const;

const RUBROS = [
  { key: 'tienda', icon: 'ShoppingBag', label: 'Tienda Online', descripcion: 'Catálogo, carrito y ventas online', categoria: 'tienda', disponible: true, subrubros: TIENDA_SUBRUBROS },
  { key: 'barberia', icon: 'Scissors', label: 'Barbería / Peluquería', descripcion: 'Múltiples profesionales y agenda', categoria: 'turnos', disponible: false, subrubros: [] },
  { key: 'estetica', icon: 'Sparkles', label: 'Estética / Spa', descripcion: 'Cabinas y salas disponibles', categoria: 'turnos', disponible: false, subrubros: [] },
  { key: 'clinica', icon: 'Hospital', label: 'Clínica / Consultorio', descripcion: 'Historias clínicas y turnos médicos', categoria: 'turnos', disponible: false, subrubros: [] },
  { key: 'odonto', icon: 'Smile', label: 'Odontología', descripcion: 'Tratamientos por etapas', categoria: 'turnos', disponible: false, subrubros: [] },
  { key: 'psico', icon: 'Brain', label: 'Psicología', descripcion: 'Sesiones recurrentes fijas', categoria: 'turnos', disponible: false, subrubros: [] },
  { key: 'gym', icon: 'Dumbbell', label: 'Gimnasio / Personal Trainer', descripcion: 'Cupos por clase y membresías', categoria: 'turnos', disponible: false, subrubros: [] },
  { key: 'foto', icon: 'Camera', label: 'Fotografía / Producción', descripcion: 'Reservas por jornada completa', categoria: 'turnos', disponible: false, subrubros: [] },
  { key: 'rotiseria', icon: 'UtensilsCrossed', label: 'Rotisería / Comidas', descripcion: 'Menú del día, delivery y pedidos', categoria: 'gastro', disponible: false, subrubros: [] },
  { key: 'cafeteria', icon: 'Coffee', label: 'Cafetería / Bar', descripcion: 'Carta digital, pedidos y delivery', categoria: 'gastro', disponible: false, subrubros: [] },
  { key: 'restaurant', icon: 'UtensilsCrossed', label: 'Restaurante', descripcion: 'Reservas de mesa, menú y pedidos', categoria: 'gastro', disponible: false, subrubros: [] },
  { key: 'juridico', icon: 'Scale', label: 'Estudio Jurídico', descripcion: 'Gestión de clientes y casos legales', categoria: 'servicios', disponible: false, subrubros: [] },
  { key: 'coaching', icon: 'Briefcase', label: 'Consultoría / Coaching', descripcion: 'Reuniones online y presenciales', categoria: 'servicios', disponible: false, subrubros: [] },
  { key: 'taller', icon: 'Car', label: 'Taller Mecánico', descripcion: 'Registro de vehículos por cliente', categoria: 'servicios', disponible: false, subrubros: [] },
  { key: 'gomeria', icon: 'Disc3', label: 'Gomería', descripcion: 'Atención rápida y alta rotación', categoria: 'servicios', disponible: false, subrubros: [] },
  { key: 'vet', icon: 'PawPrint', label: 'Veterinaria', descripcion: 'Múltiples mascotas por cliente', categoria: 'servicios', disponible: false, subrubros: [] },
  { key: 'inmobiliaria', icon: 'Home', label: 'Inmobiliaria', descripcion: 'Propiedades, clientes e inquilinos', categoria: 'servicios', disponible: false, subrubros: [] },
  { key: 'turismo', icon: 'Plane', label: 'Traslados', descripcion: 'Remises, taxis y viajes a destinos', categoria: 'turismo', disponible: false, subrubros: [] },
  { key: 'hospedaje', icon: 'Hotel', label: 'Hotel / Hospedaje', descripcion: 'Habitaciones, check-in y reservas', categoria: 'turismo', disponible: false, subrubros: [] },
  { key: 'academia', icon: 'GraduationCap', label: 'Academia / Escuela', descripcion: 'Clases, cupos y seguimiento de alumnos', categoria: 'educacion', disponible: false, subrubros: [] },
  { key: 'clases', icon: 'BookOpen', label: 'Clases Particulares', descripcion: 'Agenda de clases y seguimiento', categoria: 'educacion', disponible: false, subrubros: [] },
  { key: 'boliche', icon: 'PartyPopper', label: 'Boliche / Eventos', descripcion: 'Entradas, lista VIP y reservas de mesa', categoria: 'eventos', disponible: false, subrubros: [] },
  { key: 'catering', icon: 'Wine', label: 'Catering', descripcion: 'Presupuestos, fechas y menú personalizado', categoria: 'eventos', disponible: false, subrubros: [] },
] as const;

// ─── Catálogo de permisos + roles default ──────────────────────────────────
// El catálogo de permisos vive en common/permisos/catalogo.ts (lo comparte con
// Orbi). prisma/seed.ts sigue con su copia deliberada: no puede importar de src/.

// El negocio arranca con DOS roles nada más: Propietario (acceso total) y
// Empleado. "admin" ya no se crea: tenía exactamente los mismos permisos que
// owner, así que eran el mismo rol con dos nombres — decisión del equipo,
// una sola palabra ("Propietario") para el acceso total en toda la app.
// Exportados: los reusa NegociosAlquileresService (crear un negocio desde Superadmin).
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  owner: PERMISSIONS.map((p) => p.code),
  // Mensajes iba abierto a cualquier miembro sin permiso — el Empleado lo
  // suma acá para no perder ese acceso ahora que sí se verifica. Avanzado NO
  // se suma: eso ya era exclusivo de owner/admin, y sigue siéndolo por
  // default (el dueño lo habilita a mano en un rol si quiere delegarlo).
  empleado: [
    'orders.view', 'customers.view', 'inventory.view', 'catalog.view', 'config.team.view',
    'messages.view', 'messages.manage',
    // Reservas: el empleado (recepción) da, mueve y cancela turnos; configurar queda para el dueño.
    'reservas.view', 'reservas.manage',
    // Mostrador: el empleado vende, cobra fiado y abre y cierra la caja; anular, precios y costos quedan para el dueño.
    'pos.sell',
  ],
};

export const ROLE_DEFS = [
  // Colores identificatorios de cada rol. Van en el puntito del chip, no como
  // color de texto: antes el propietario era negro puro y en oscuro no se leía.
  { name: 'owner', color: '#3B82F6' },
  { name: 'empleado', color: '#10B981' },
];

const TEMP_SUBDOMAIN_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

function exigirHorarioValido(horario: AltaTurnosDto['horario']): void {
  const error = errorDeHorario(horario);
  if (error) throw new BadRequestException(error);
}

/** Lo que hace sembrarTurnos, dentro de una transacción de quien llama (también la usa el superadmin al crear un negocio). */
export async function sembrarAgendaDeTurnos(
  tx: Prisma.TransactionClient,
  businessId: string,
  ownerMemberId: string,
  dto: AltaTurnosDto,
): Promise<{ creado: boolean }> {
  exigirHorarioValido(dto.horario);
  const ya = await tx.reservaConfig.findUnique({ where: { businessId_modulo: { businessId, modulo: 'TURNOS' } } });
  if (ya) return { creado: false };
  await tx.reservaConfig.create({
    // Un negocio nuevo de Turnos arranca con el recordatorio por email prendido: es lo que más ausencias evita.
    data: { businessId, modulo: 'TURNOS', activo: true, recordatorioCanal: 'EMAIL', horario: dto.horario as Prisma.InputJsonValue, senaPorcentaje: dto.senaPorcentaje },
  });
  const persona = dto.agenda.tipo === 'PROFESIONAL';
  await tx.reservaRecurso.create({
    data: {
      businessId, modulo: 'TURNOS', tipo: dto.agenda.tipo, nombre: dto.agenda.nombre.trim(), cupo: 1, orden: 0,
      datos: { rol: dto.agenda.rol, color: dto.agenda.color, ...(persona ? { rolId: 'dueno' } : {}) },
      ...(persona ? { memberId: ownerMemberId } : {}),
    },
  });
  await tx.reservaServicio.createMany({
    data: dto.servicios.map((s, orden) => ({
      businessId, modulo: 'TURNOS' as const, nombre: s.nombre.trim(), duracionMinutos: s.duracionMinutos, precio: s.precio, orden,
    })),
  });
  return { creado: true };
}

@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly mail: MailService,
  ) {}

  // ── RBT-292 ──────────────────────────────────────────────────────────────

  getRubros() {
    return { categorias: CATEGORIAS, rubros: RUBROS };
  }

  // ── RBT-293 — validar subdominio antes de que exista cuenta ─────────────

  async checkSubdomain(subdomain: string) {
    const normalized = (subdomain ?? '').trim().toLowerCase();
    const motivo = motivoSubdominioInvalido(normalized);
    if (motivo) return { available: false, reason: motivo };
    const existing = await this.prisma.business.findUnique({ where: { subdomain: normalized } });
    return { available: !existing };
  }

  /**
   * Variantes de subdominio a partir de un nombre, ya filtradas por
   * disponibilidad REAL contra la base (misma fuente de verdad que
   * checkSubdomain/RBT-293). La usa Orbi (suggestSubdomain / suggestBusinessName
   * en orbi/tools) para no ofrecerle nunca a nadie un nombre o subdominio que
   * en la práctica no puede usar porque ya está tomado — antes esa sugerencia
   * la inventaba el modelo a ojo, sin chequear nada, y la persona se enteraba
   * recién al querer publicar el negocio (ConflictException de updateDraft).
   *
   * Nada de sufijos random (a-b-c-1): son ilegibles y bajan la calidad de la
   * sugerencia, que es justo lo que se pidió evitar. Se prueban variantes
   * legibles en orden de preferencia y se cortan en la primera tanda de `max`
   * libres — si ninguna está libre, se devuelve vacío y quien llama decide
   * (pedir otro nombre, no simplemente inventar algo).
   */
  async suggestSubdomains(businessName: string, max = 3): Promise<string[]> {
    // Tope de 50 para que con los sufijos de abajo no se pase de 63.
    const base = this.slugify(businessName).slice(0, 50).replace(/-+$/, '');
    if (!base) return [];

    const candidatos = [...new Set([
      base,
      `${base}-ar`,
      `${base}tienda`,
      `${base}-tienda`,
      `${base}oficial`,
    ])];

    const libres: string[] = [];
    for (const candidato of candidatos) {
      if (libres.length >= max) break;
      if (candidato.length > 63) continue;
      const { available } = await this.checkSubdomain(candidato);
      if (available) libres.push(candidato);
    }
    return libres;
  }

  async checkEmail(email: string) {
    const normalized = (email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return { available: false, reason: 'Formato de email inválido' };
    }
    const existing = await this.prisma.member.findFirst({
      where: { email: { equals: normalized, mode: 'insensitive' } },
    });
    if (!existing) return { available: true };
    // Ya tiene cuenta: puede sumarle este espacio con su contraseña de siempre (auth/espacios.ts).
    // `available` sigue en false: quien solo mira eso (el alta por WhatsApp) no cambia.
    const suya = await this.prisma.member.findFirst({
      where: { email: normalized, passwordHash: { not: null }, hasTempPassword: false, status: 'ACTIVE', readOnly: false, business: { deletedAt: null } },
      select: { id: true },
    });
    return { available: false, cuentaExistente: !!suya };
  }

  // ── RBT-291 ──────────────────────────────────────────────────────────────

  // `passwordHashPrevio`: el alta paga (SubscriptionsService) guarda el hash
  // y no la contraseña mientras espera el pago — llega acá ya hasheada.
  //
  // `sumarA`: el espacio se suma a una cuenta que ya existe, de quien ya demostró
  // que sabe la contraseña (startCheckoutPending). Nace con el MISMO hash que esa
  // cuenta, que es lo que los deja como espacios de una sola (auth/espacios.ts).
  // `rubro`: lo pasan las altas que ya lo saben (hoy, Traslados y el punto de venta). Sin él, el negocio nace sin rubro y se completa después
  // con updateDraft; pero la bienvenida sale desde acá, y tiene que saber si le habla a una tienda o a una página.
  async registerBusiness(dto: RegisterBusinessDto, passwordHashPrevio?: string, sumarA?: { memberId: string; pendiente: string }, rubro?: string) {
    const cuenta = sumarA
      ? await this.prisma.member.findFirst({
          where: { id: sumarA.memberId, email: dto.email, hasTempPassword: false, passwordHash: { not: null } },
          select: { passwordHash: true, emailVerified: true, emailVerifyDueAt: true },
        })
      : null;
    if (!sumarA) {
      // Verificar que el email no esté ya en uso como member de otro negocio.
      const existingMember = await this.prisma.member.findFirst({
        where: { email: { equals: dto.email, mode: 'insensitive' } },
      });
      if (existingMember) {
        throw new ConflictException('Este email ya tiene un negocio registrado en Orbita');
      }
    }

    const passwordHash = cuenta?.passwordHash ?? passwordHashPrevio ?? (await argon2.hash(dto.password, { type: argon2.argon2id }));

    const subdomain = await this.generateUniqueSubdomain(dto.businessName);

    // Catálogo global de permisos: upsert idempotente, FUERA de la transacción
    // de negocio — Permission no tiene businessId (es global, no específico de
    // este negocio) y no hay razón para que su escritura sea atómica con la
    // creación del negocio. Mantenerlo afuera también evita que 20 upserts
    // secuenciales coman el timeout de la transacción de abajo (ver
    // PENDIENTES.md — causó un P2028 "Transaction not found" en la primera
    // versión de este método).
    for (const perm of PERMISSIONS) {
      await this.prisma.permission.upsert({ where: { code: perm.code }, update: {}, create: perm });
    }
    const allPermissions = await this.prisma.permission.findMany({
      where: { code: { in: Object.values(ROLE_PERMISSIONS).flat() } },
    });
    const permissionsByCode = new Map(allPermissions.map((p) => [p.code, p]));

    const result = await this.prisma.$transaction(
      async (tx) => {
        // El aviso de Mercado Pago y la vuelta del navegador pueden llegar juntos.
        // En una cuenta nueva, el segundo choca con el email repetido; acá no, así
        // que el alta pendiente se toma una sola vez, en la misma transacción.
        if (sumarA) {
          const { count } = await tx.pendingSignup.deleteMany({ where: { preapprovalId: sumarA.pendiente } });
          if (count !== 1) throw new ConflictException('Este espacio ya se creó');
        }
        const business = await tx.business.create({
          data: {
            name: dto.businessName,
            industry: rubro ?? '',
            subdomain,
            mode: 'FULL',
            isActive: false,
          },
        });

        const branch = await tx.branch.create({
          data: { businessId: business.id, name: 'Principal', isDefault: true },
        });

        const roles: Record<string, { id: string }> = {};
        for (const def of ROLE_DEFS) {
          const role = await tx.role.create({
            data: { businessId: business.id, name: def.name, color: def.color, isDefault: true },
          });
          roles[def.name] = role;

          const codes = ROLE_PERMISSIONS[def.name] ?? [];
          const permissionIds = codes.map((c) => permissionsByCode.get(c)?.id).filter((id): id is string => !!id);
          if (permissionIds.length > 0) {
            await tx.rolePermission.createMany({
              data: permissionIds.map((permissionId) => ({ roleId: role.id, permissionId })),
            });
          }
        }

        const member = await tx.member.create({
          data: {
            businessId: business.id,
            name: dto.ownerName,
            email: dto.email,
            roleId: roles.owner.id,
            status: 'ACTIVE',
            hasTempPassword: false,
            passwordHash,
            // Nace SIN verificar, con 14 días para hacerlo desde "Mi perfil"
            // (hallazgo `alta-sin-verificar-email`, decisión del 16/09). La
            // verificación NO va acá a propósito: pedir un código en el medio
            // del wizard le suma fricción al alta paga justo antes de cobrar.
            emailVerified: cuenta?.emailVerified ?? false,
            emailVerifyDueAt: cuenta ? cuenta.emailVerifyDueAt : new Date(Date.now() + DIAS_PARA_VERIFICAR_EMAIL * 24 * 60 * 60 * 1000),
            // El dueño entra al panel inmediatamente con el token emitido tras el alta.
            lastAccessAt: new Date(),
          },
        });

        // La tienda nace SIN ningún método de pago ni de entrega habilitado: el
        // dueño prende en Configuración solo lo que de verdad va a ofrecer (antes
        // arrancaban prendidos Mercado Pago, Efectivo y Retiro, y un cliente podía
        // elegir un medio que el dueño nunca configuró). Se pasan explícitos a
        // propósito: los @default del schema siguen en true para otras altas.
        await tx.businessConfig.create({
          data: {
            businessId: business.id,
            acceptsMercadopago: false,
            acceptsCash: false,
            acceptsTransfer: false,
            acceptsPickup: false,
            acceptsCard: false,
            acceptsCoordinateLater: false,
          },
        });

        await tx.storefrontConfig.create({
          data: {
            businessId: business.id,
            storeName: dto.businessName,
            colorMode: 'light',
            showRating: true,
            showNewBadge: true,
            showWhatsapp: true,
            showLowStock: false,
          },
        });

        await tx.notificationConfig.create({
          data: {
            businessId: business.id,
            matrix: {
              nuevo_pedido: { panel: true, email: true },
              pago_confirmado: { panel: true, email: true },
            },
          },
        });

        return { business, branch, member, role: roles.owner };
      },
      { timeout: 15000 },
    );

    const token = this.authService.signToken({ sub: result.member.id, type: 'member', businessId: result.business.id });

    // Bienvenida al DUEÑO — hallazgo de la auditoría de mails: no existía
    // ningún aviso al terminar el onboarding (sendWelcome es para un CLIENTE
    // creando cuenta en una tienda ajena, no para esto). Este es el único
    // punto de creación real de un negocio — lo reusa tanto el alta gratis/
    // dev (registerBusiness llamado directo) como la paga de verdad
    // (SubscriptionsService.confirmAndCreate llama a este mismo método), así
    // que alcanza con mandarlo acá una sola vez. Best-effort: un mail caído
    // nunca puede voltear el alta de un negocio ya creado y ya cobrado.
    const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
    this.mail
      .sendBusinessWelcome(dto.email, {
        ownerName: dto.ownerName,
        businessName: result.business.name,
        subdomain: result.business.subdomain,
        panelUrl: rubro === 'pos' ? `https://${result.business.subdomain}.orbita.site/panel` : `${frontend}/admin/${result.business.id}/ventas/dashboard`,
      }, { businessId: result.business.id, memberId: result.member.id })
      .catch((e) => this.logger.warn(`No se pudo mandar la bienvenida al dueño de ${result.business.id}: ${e}`));

    return {
      token,
      business: {
        id: result.business.id,
        name: result.business.name,
        subdomain: result.business.subdomain,
        mode: result.business.mode,
        isActive: result.business.isActive,
      },
      branch: { id: result.branch.id, name: result.branch.name },
      member: { id: result.member.id, name: result.member.name, email: result.member.email },
    };
  }

  // ── Actualizar datos mientras el negocio sigue "en configuración" ───────

  async updateDraft(businessId: string, dto: UpdateOnboardingBusinessDto) {
    // El DTO ya valida el subdominio, pero SubscriptionsService.confirmAndCreate()
    // llama acá directo con el que quedó guardado en el alta pendiente, sin
    // pasar por ValidationPipe (auditoría interna 10/09, ítem `api.businesses`).
    if (dto.subdomain !== undefined) {
      const motivo = motivoSubdominioInvalido(dto.subdomain);
      if (motivo) throw new BadRequestException(motivo);
    }

    const business = await this.prisma.business.findUnique({ where: { id: businessId } });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if (business.isActive) {
      throw new UnprocessableEntityException(
        'El negocio ya está publicado, subdomain y mode no se cambian por esta vía una vez activo',
      );
    }

    try {
      return await this.prisma.business.update({
        where: { id: businessId },
        data: {
          name: dto.name,
          industry: dto.industry,
          description: dto.description,
          subdomain: dto.subdomain,
          mode: dto.mode,
          subrubros: dto.subrubros,
          teamSize: dto.teamSize,
          operatesPhysical: dto.operatesPhysical,
          operatesOnline: dto.operatesOnline,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Ese subdominio ya está en uso');
      }
      throw err;
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-+|-+$)/g, '');
  }

  private async generateUniqueSubdomain(businessName: string): Promise<string> {
    let base = this.slugify(businessName).slice(0, 50).replace(/-+$/, '') || 'negocio';
    // Un nombre de menos de 3 letras o uno reservado ("Soporte") no sirve tal
    // cual: se le suma "-tienda", que sigue siendo legible. Con el tope de 50
    // y el sufijo random de abajo, nunca pasa de 63.
    if (motivoSubdominioInvalido(base)) base = `${base}-tienda`;
    // "Orbita Soporte" sigue reservado con el sufijo: se pasa a un nombre neutro
    // en vez de dejar creado, sin que nadie lo valide, un subdominio que se
    // hace pasar por Órbita. El real se elige después en el wizard.
    if (motivoSubdominioInvalido(base)) base = 'negocio';
    let candidate = base;
    for (let attempt = 0; attempt < 20; attempt++) {
      const existing = await this.prisma.business.findUnique({ where: { subdomain: candidate } });
      if (!existing) return candidate;
      // Sufijo aleatorio corto — el subdominio final "de verdad" se elige
      // después en el wizard (StepNegocio) vía updateDraft().
      const suffix = Array.from({ length: 4 }, () => TEMP_SUBDOMAIN_CHARS[Math.floor(Math.random() * TEMP_SUBDOMAIN_CHARS.length)]).join('');
      candidate = `${base}-${suffix}`;
    }
    throw new BadRequestException('No se pudo generar un subdominio único, intentá con otro nombre de negocio');
  }

  /** Qué módulos se pueden crear desde el alta: { tienda, turnos, alquileres, gimnasio } (modulos-alta.ts). */
  modulosAlta() {
    return leerModulosAlta(this.prisma);
  }

  // ── Alta de Turnos ───────────────────────────────────────────────────────
  // El negocio de Turnos nace por el mismo camino que una tienda (checkout →
  // confirmAndCreate, o el atajo de desarrollo) y acá recibe lo que el alta
  // dejó armado: la config de reservas (horario y seña), su primera agenda y
  // sus servicios. Es lo que hace andar el panel de Turnos y el sitio: sin
  // ReservaConfig de TURNOS, el motor contesta 404 en todo el módulo.
  //
  // La agenda PROFESIONAL es la del dueño (memberId y rolId "dueno", como la
  // arma el panel en Equipo); en los rubros por sala es el primer espacio.
  // Los servicios no llevan recursoIds: se dan en todas las agendas.
  //
  // Una sola vez: si el negocio ya tiene config de Turnos no se toca nada, así
  // un reintento (el webhook y la vuelta del pago casi juntos) no duplica.
  async sembrarTurnos(businessId: string, ownerMemberId: string, dto: AltaTurnosDto): Promise<{ creado: boolean }> {
    // Antes de abrir la transacción: un horario mal escrito no llega a la base.
    exigirHorarioValido(dto.horario);
    return this.prisma.$transaction((tx) => sembrarAgendaDeTurnos(tx, businessId, ownerMemberId, dto));
  }

  // La página con la que nace un negocio de Traslados: sus destinos publicados, la flota, el diseño y la foto de portada.
  // Se guarda igual que desde el panel (TurismoDestinos.tsx y TurismoVehiculos.tsx): cada destino es un producto por
  // pedido, sin stock, en la zona "Destinos", y la flota va en las secciones de la página. No mira el rubro del negocio:
  // en el alta corre a la par del updateDraft que lo escribe.
  //
  // Una sola vez: si ya hay algún destino no se toca nada, así un reintento del pago no duplica.
  async sembrarTraslados(businessId: string, pagina: PaginaDeTraslados): Promise<{ creado: boolean }> {
    const sucursal = await buscarSucursalPrincipal(this.prisma, businessId);
    if (!sucursal) throw new UnprocessableEntityException('El negocio no tiene una sucursal principal configurada');
    return this.prisma.$transaction(async (tx) => {
      if (await tx.product.count({ where: { businessId } })) return { creado: false };

      const vistos = new Set<string>();
      const destinos = pagina.destinos
        .map((d) => ({ ...d, nombre: d.nombre.trim(), id: randomUUID(), variante: randomUUID() }))
        // El panel no deja repetir el nombre dentro de una zona.
        .filter((d) => d.nombre && !vistos.has(d.nombre.toLowerCase()) && vistos.add(d.nombre.toLowerCase()));
      if (destinos.length) {
        const zona = await tx.category.create({ data: { businessId, name: 'Destinos', slug: 'destinos' } });
        await tx.product.createMany({
          data: destinos.map((d, position) => ({
            id: d.id, businessId, categoryId: zona.id, name: d.nombre, basePrice: d.precio, status: 'PUBLISHED' as const, byOrder: true, position,
          })),
        });
        await tx.productVariant.createMany({
          data: destinos.map((d) => ({ id: d.variante, productId: d.id, price: d.precio, isDefault: true, showStock: false })),
        });
        await tx.variantStock.createMany({ data: destinos.map((d) => ({ variantId: d.variante, branchId: sucursal.id, quantity: 0 })) });
        const fotos = destinos.flatMap((d) => (d.fotoUrl ? [{ productId: d.id, url: d.fotoUrl, position: 0, isPrimary: true }] : []));
        if (fotos.length) await tx.productImage.createMany({ data: fotos });
      }

      const secciones: Record<string, Record<string, string>> = {};
      if (pagina.portadaUrl) secciones.turismoHero = { imagen: pagina.portadaUrl };
      pagina.vehiculos.filter((v) => v.nombre.trim()).forEach((v, i) => {
        secciones[`turismoVehiculo_${i}`] = {
          id: `vehiculo-${i + 1}`, nombre: v.nombre.trim(), foto: v.fotoUrl ?? '', foto2: '',
          pasajeros: v.pasajeros > 0 ? String(v.pasajeros) : '', valijas: v.valijas > 0 ? String(v.valijas) : '',
          aire: String(v.aire), detalle: '',
        };
      });
      await tx.storefrontConfig.update({
        where: { businessId },
        data: {
          ...(pagina.plantilla ? { homeTemplate: pagina.plantilla } : {}),
          ...(Object.keys(secciones).length ? { homeTemplateData: { secciones } } : {}),
        },
      });
      return { creado: true };
    }, { timeout: 30000 });
  }

  // ── Alta del punto de venta ──────────────────────────────────────────────
  // Un negocio es de POS cuando tiene su PosConfig: sin ella todo /pos contesta 404. Nace con las funciones de sus
  // subrubros. Una sola vez: un reintento no pisa lo que el dueño ya haya cambiado.
  async sembrarPos(businessId: string, subrubros: readonly string[]): Promise<{ creado: boolean }> {
    const validos = subrubros.filter(esSubrubroPos);
    if (!validos.length) throw new BadRequestException('Elegí qué vende tu negocio.');
    const { count } = await this.prisma.posConfig.createMany({ data: [{ businessId, modulos: modulosDe(validos) }], skipDuplicates: true });
    return { creado: count === 1 };
  }
}
