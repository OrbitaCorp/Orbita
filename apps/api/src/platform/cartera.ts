import { Prisma } from '@prisma/client';
import { etapaDe, type Etapa } from './seguimiento/etapas';
import { moduloDe, type ModuloNegocio } from './modulos-negocio';

// El «CRM» del super panel (29/12/2026, para marketing y para todo el equipo): la cartera, los negocios reales,
// uno por uno, con lo que hace falta para conocerlos y escribirles. Rubro, plan, si pagan y si renovaron, cómo vienen
// armando, cómo venden, de qué tamaño son y por dónde contactarlos.
//
// Es lo único de los negocios que ve el rol MARKETING, y es OTRA lectura, no la de `listBusinesses` con columnas
// escondidas: el `select` de abajo es todo lo que se lee de la base. No hay plata. Lo que paga cada negocio y lo que
// vende (montos, pedidos, clientes) ni siquiera sale de Postgres: de los cobros se lee cuántos se aprobaron, no de
// cuánto fueron, y de los pedidos, cuántos hay, solo para decir si ya vendió (el número no viaja al panel).
// Si alguna vez hace falta un dato más acá, que no sea de plata y que lo pruebe el spec.

/** Los que cuentan como clientes: ni los de prueba del equipo, ni la demo pública, ni los borrados. */
export const FILTRO_CARTERA = { isTest: false, isDemo: false, deletedAt: null } satisfies Prisma.BusinessWhereInput;

export const SELECT_CARTERA = {
  id: true,
  name: true,
  industry: true,
  subrubros: true,
  subdomain: true,
  mode: true,
  isActive: true,
  isPaused: true,
  cancelledAt: true,
  createdAt: true,
  operatesPhysical: true,
  operatesOnline: true,
  // Quienes entran al panel, del más antiguo al más nuevo (la dueña o el dueño es el primero con ese rol). El estado se
  // lee para no contar como equipo una invitación que nadie aceptó.
  members: {
    where: { readOnly: false },
    select: { name: true, email: true, status: true, lastAccessAt: true, role: { select: { name: true } } },
    orderBy: { createdAt: 'asc' },
  },
  businessConfig: { select: { email: true, whatsapp: true, instagram: true, tiktok: true, facebook: true } },
  // Solo los dominios propios que funcionan: uno pendiente, suspendido o vencido no lleva a la tienda.
  customDomains: { where: { status: 'ACTIVE' }, select: { domain: true }, orderBy: { createdAt: 'asc' } },
  reservasConfig: { select: { modulo: true } },
  subscription: {
    select: {
      status: true,
      origin: true,
      plan: true,
      turnosPlan: true,
      turnosAvanzado: true,
      esPrueba: true,
      currentPeriodEnd: true,
      mpPreapprovalId: true,
      _count: { select: { payments: { where: { status: 'APPROVED' } } } },
    },
  },
  _count: {
    select: {
      products: { where: { deletedAt: null } },
      orders: { where: { deletedAt: null } },
      reservasRecursos: { where: { eliminadoEn: null } },
      reservas: true,
    },
  },
} satisfies Prisma.BusinessSelect;

export type NegocioDeCartera = Prisma.BusinessGetPayload<{ select: typeof SELECT_CARTERA }>;

/** Cómo viene armando su negocio: las etapas de Seguimiento que no dependen del pago. */
export type Armado = Extract<Etapa, 'bienvenida' | 'sin_productos' | 'sin_publicar' | 'se_enfrio' | 'sin_ventas' | 'vendiendo'>;

export interface PagoDeCartera {
  /** De dónde sale la suscripción: la paga el negocio, es la prueba gratis o una cortesía del equipo. */
  tipo: 'paga' | 'prueba' | 'cortesia';
  /** Cómo está hoy: al día, con el pago vencido (los días de gracia), suspendida por no pagar o dada de baja. */
  estado: 'al_dia' | 'vencido' | 'suspendida' | 'baja';
  /** Cuántos cobros se le aprobaron (no de cuánto). Con dos o más, renovó. */
  pagos: number;
  /** Empezó con la prueba gratis y después pagó. */
  vinoDePrueba: boolean;
  /** Hasta cuándo llega el período actual. */
  hasta: string;
  /** Débito automático de Mercado Pago: se renueva sin que nadie haga nada. */
  renuevaSolo: boolean;
}

export interface FilaDeCartera {
  id: string;
  name: string;
  industry: string;
  subrubros: string[];
  modulo: ModuloNegocio;
  createdAt: string;
  /** FULL: tienda online, vende y cobra. SHOWCASE: vidriera, solo catálogo. */
  mode: 'FULL' | 'SHOWCASE';
  /** Si atiende en un local. null: no lo dijo en el alta. */
  localFisico: boolean | null;
  /** Lo que tiene cargado: productos en una tienda; en Turnos, Alquileres y Gimnasio, lo que se reserva. */
  cargado: number;
  /** Personas que entran al panel, contando a la dueña o al dueño. Con 1, trabaja sola/o. */
  equipo: number;
  /** El plan contratado. `turnos`: el tamaño que eligió un negocio de Turnos (independiente, equipo o centro). */
  plan: { clave: string; turnos: string | null; turnosAvanzado: boolean } | null;
  /** null: no tiene suscripción. */
  pago: PagoDeCartera | null;
  armado: Armado;
  /** La pausó su dueño/a: sigue en línea pero no toma pedidos. */
  pausada: boolean;
  /** La última vez que su dueño/a entró al panel. */
  ultimoAcceso: string | null;
  /** La última vez que el equipo le escribió un correo desde el panel (CRM o Seguimiento). null: nunca. */
  ultimoCorreo: string | null;
  owner: { name: string; email: string } | null;
  contact: { email: string | null; whatsapp: string | null; instagram: string | null; tiktok: string | null; facebook: string | null };
  /** El subdominio (`<subdomain>.orbita.site`) y los dominios propios activos, sin protocolo. */
  store: { subdomain: string; customDomains: string[] };
}

const texto = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** Si paga, si es una prueba o una cortesía, y cómo está hoy. Una baja pedida gana aunque la suscripción siga al día. */
export function pagoDe(b: Pick<NegocioDeCartera, 'cancelledAt' | 'subscription'>): PagoDeCartera | null {
  const s = b.subscription;
  if (!s) return null;
  return {
    tipo: s.origin === 'PAID' ? 'paga' : s.esPrueba ? 'prueba' : 'cortesia',
    estado: b.cancelledAt || s.status === 'CANCELLED' ? 'baja' : s.status === 'SUSPENDED' ? 'suspendida' : s.status === 'PAST_DUE' ? 'vencido' : 'al_dia',
    pagos: s._count.payments,
    vinoDePrueba: s.origin === 'PAID' && s.esPrueba,
    hasta: s.currentPeriodEnd.toISOString(),
    renuevaSolo: !!s.mpPreapprovalId,
  };
}

/** Los módulos que venden productos: en los demás no hay productos ni pedidos, hay una agenda y reservas. */
const vendeProductos = (modulo: ModuloNegocio) => modulo === 'TIENDA' || modulo === 'POS';

/**
 * En qué quedó el armado, con las mismas reglas y plazos que Seguimiento (etapas.ts) pero sin mirar el pago: acá el
 * pago se cuenta aparte, y un negocio puede estar pagando y a medio armar a la vez.
 */
export function armadoDe(b: Pick<NegocioDeCartera, 'createdAt' | 'isActive' | 'members' | 'reservasConfig' | '_count'>, ahora: Date): Armado {
  const tienda = vendeProductos(moduloDe(b.reservasConfig));
  return etapaDe(
    {
      creadoEl: b.createdAt,
      publicada: b.isActive,
      pausada: false,
      dadaDeBaja: false,
      productos: tienda ? b._count.products : b._count.reservasRecursos,
      pedidos: tienda ? b._count.orders : b._count.reservas,
      ultimoAccesoDueno: duenoDe(b.members)?.lastAccessAt ?? null,
      suscripcion: null,
    },
    ahora,
    // Sin suscripción, sin baja y sin pausa, etapaDe solo puede devolver una de las seis del armado.
  ) as Armado;
}

const duenoDe = (members: NegocioDeCartera['members']) => members.find((m) => m.role.name === 'owner') ?? null;

/** Arma la fila con campos nombrados uno por uno: lo que no está acá no llega al panel aunque el select crezca. */
export function aFilaDeCartera(b: NegocioDeCartera, ahora: Date, ultimoCorreo: Date | null = null): FilaDeCartera {
  const dueno = duenoDe(b.members);
  const modulo = moduloDe(b.reservasConfig);
  const c = b.businessConfig;
  const s = b.subscription;
  return {
    id: b.id,
    name: b.name,
    industry: b.industry,
    subrubros: b.subrubros,
    modulo,
    createdAt: b.createdAt.toISOString(),
    mode: b.mode,
    // El alta guarda las dos formas de atender. Sin ninguna (un negocio creado por WhatsApp o de antes), no se sabe.
    localFisico: b.operatesPhysical ? true : b.operatesOnline ? false : null,
    cargado: vendeProductos(modulo) ? b._count.products : b._count.reservasRecursos,
    equipo: Math.max(1, b.members.filter((m) => m.status === 'ACTIVE').length),
    plan: s ? { clave: s.plan, turnos: s.turnosPlan, turnosAvanzado: s.turnosAvanzado } : null,
    pago: pagoDe(b),
    armado: armadoDe(b, ahora),
    pausada: b.isPaused,
    ultimoAcceso: dueno?.lastAccessAt?.toISOString() ?? null,
    ultimoCorreo: ultimoCorreo?.toISOString() ?? null,
    owner: dueno ? { name: dueno.name, email: dueno.email } : null,
    contact: {
      email: texto(c?.email),
      whatsapp: texto(c?.whatsapp),
      instagram: texto(c?.instagram),
      tiktok: texto(c?.tiktok),
      facebook: texto(c?.facebook),
    },
    store: { subdomain: b.subdomain, customDomains: b.customDomains.map((d) => d.domain) },
  };
}
