// Lo que devuelve y recibe la API de reservas (apps/api/src/reservas): el
// contrato que comparten Turnos, Alquileres y Gimnasio. Copia de
// apps/api/src/reservas/reservas.types.ts y de los DTOs: si cambia algo allá,
// cambia acá. Ningún módulo importa de otro; los tres importan de acá.

import type { MiMembresia, PlanPublico } from './turnos'

export type Modulo = 'TURNOS' | 'ALQUILERES' | 'GIMNASIO'
export type TipoRecurso = 'PROFESIONAL' | 'ESPACIO' | 'CANCHA' | 'SALON' | 'ALOJAMIENTO' | 'CLASE'
export type Estado = 'RETENIDA' | 'PENDIENTE' | 'CONFIRMADA' | 'COMPLETADA' | 'CANCELADA' | 'VENCIDA' | 'AUSENTE'
export type Origen = 'TIENDA' | 'PANEL'
export type Actor = 'CLIENTE' | 'NEGOCIO' | 'SISTEMA'
export type Confirmacion = 'AUTOMATICA' | 'MANUAL'
export type EstadoEspera = 'ESPERANDO' | 'TOMADA' | 'CANCELADA'
/** Por dónde sale el recordatorio automático. WHATSAPP todavía no se puede elegir (la API lo rechaza). */
export type CanalRecordatorio = 'NINGUNO' | 'EMAIL' | 'WHATSAPP'
export type MetodoDePago = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA' | 'MERCADOPAGO' | 'OTRO'
export type SenaAlCancelar = 'DEVUELTA' | 'PERDIDA' | 'SIN_SENA'

/** Estados que ocupan lugar en el recurso. */
export const OCUPAN: readonly Estado[] = ['RETENIDA', 'PENDIENTE', 'CONFIRMADA']

/** [desde, hasta) en minutos desde las 00:00 de Argentina. */
export type Tramo = [number, number]
/** Por día de la semana (0 = domingo … 6 = sábado), los tramos abiertos. En una clase, cada tramo es una sesión. */
export type HorarioSemanal = Partial<Record<'0' | '1' | '2' | '3' | '4' | '5' | '6', Tramo[]>>

export interface Extra { id: string; nombre: string; precio: number }

/** Lo que `datos` puede traer según el tipo de recurso. Cada módulo agrega lo suyo. */
export interface DatosRecurso {
  extras?: Extra[]
  /** Alojamientos: minutos del día. */
  checkIn?: number
  checkOut?: number
  nochesMinimas?: number
  /** Cuántas noches seguidas acepta el sitio (el panel no tiene tope). */
  nochesMaximas?: number
  [clave: string]: unknown
}

export interface Config {
  modulo: Modulo
  activo: boolean
  confirmacion: Confirmacion
  retencionMinutos: number
  anticipacionMinimaMinutos: number
  anticipacionMaximaDias: number
  cancelacionHastaHoras: number
  reprogramacionHastaHoras: number
  reprogramacionesMaximas: number
  senaPorcentaje: number
  /** Seña de monto fijo en pesos: mayor a 0 manda sobre el porcentaje. Opcional: una API anterior no lo manda. */
  senaMonto?: number
  senaReembolsable: boolean
  /** Cobrar la seña online con el Mercado Pago del negocio. En el sitio, ya resuelto: solo si además tiene MP conectado. Opcional: una API anterior no lo manda. */
  senaOnline?: boolean
  maximoActivasPorCliente: number
  listaDeEspera: boolean
  margenMinutos: number
  horario: HorarioSemanal
  /** Lo propio de cada módulo: el motor lo guarda sin interpretar. Lo que esté en `publico` lo ve el sitio. */
  datos?: Record<string, unknown> | null
  /** El recordatorio automático antes de cada reserva confirmada. Opcional: una API anterior no lo manda. */
  recordatorioCanal?: CanalRecordatorio
  recordatorioHoras?: number
}

/** Lo que el sitio público ve de la config. */
export type ConfigPublica = Pick<Config,
  'modulo' | 'confirmacion' | 'retencionMinutos' | 'anticipacionMinimaMinutos' | 'anticipacionMaximaDias' | 'cancelacionHastaHoras'
  | 'reprogramacionHastaHoras' | 'reprogramacionesMaximas' | 'senaPorcentaje' | 'senaMonto' | 'senaReembolsable' | 'senaOnline' | 'listaDeEspera' | 'horario'>
  /** Lo que el módulo puso en `datos.publico` de la config (el alias para transferir, el WhatsApp…). */
  & {
    publico?: Record<string, unknown> | null
    /** Turnos: las membresías que se pueden pedir desde el sitio. */
    membresias?: PlanPublico[] | null
  }

export interface Recurso {
  id: string
  modulo: Modulo
  tipo: TipoRecurso
  nombre: string
  descripcion: string | null
  cupo: number
  duracionMinutos: number | null
  pasoMinutos: number | null
  margenMinutos: number | null
  maximoSeguidos: number
  precio: number
  horario: HorarioSemanal | null
  datos: DatosRecurso | null
  /** Solo en el panel. */
  memberId?: string | null
  orden: number
  activo: boolean
}

export interface Servicio {
  id: string
  modulo: Modulo
  nombre: string
  descripcion: string | null
  duracionMinutos: number
  precio: number
  reservableOnline: boolean
  recursoIds: string[]
  orden: number
  activo: boolean
}

export interface ServicioFoto {
  id: string; nombre: string; duracionMinutos: number; precio: number
  /** Turnos: si se hacen varios servicios seguidos en el mismo turno, cada uno (el principal primero). Lo de arriba es la suma. */
  partes?: { id: string; nombre: string; duracionMinutos: number; precio: number }[]
}

export interface Reserva {
  id: string
  modulo: Modulo
  recursoId: string
  servicioId: string | null
  codigo: string
  estado: Estado
  origen: Origen
  /** Instantes ISO (UTC). */
  inicio: string
  fin: string
  /** El día de Argentina y los minutos desde sus 00:00, para dibujar. */
  fecha: string
  inicioMinutos: number
  finMinutos: number
  cantidad: number
  retenidaHasta: string | null
  clienteId: string | null
  clienteNombre: string
  clienteTelefono: string | null
  clienteEmail: string | null
  notas: string | null
  /** Turnos, a quien no ve los datos de contacto: de quién es, sin decir su teléfono ni su email. */
  clienteClave?: string
  /** Solo en el panel. */
  notaInterna?: string | null
  servicio: ServicioFoto | null
  extras: Extra[] | null
  /** Lo propio de cada módulo: cuántos huéspedes vienen, por dónde llegó la reserva… */
  datos?: Record<string, unknown> | null
  precio: number
  sena: number
  pagado: number
  pagoMetodo: string | null
  confirmadaEn: string | null
  completadaEn: string | null
  canceladaEn: string | null
  canceladaPor: Actor | null
  motivoCancelacion: string | null
  reprogramaciones: number
  version: number
  creadaEn: string
}

/** La reserva recién creada o confirmada desde el sitio: trae el token del enlace personal (una sola vez). */
export interface ReservaConToken extends Reserva {
  token: string
  /**
   * La hora del servidor (instante ISO) al responder retener y confirmar: el sitio mide con ella cuánto le queda
   * a un lugar retenido aunque el reloj del celular esté corrido. Una API anterior no la manda.
   */
  ahora?: string
}

export interface Politica {
  puedeCancelar: boolean
  puedeReprogramar: boolean
  cancelarHasta: string | null
  reprogramarHasta: string | null
  reprogramacionesRestantes: number
  senaSiCancela: SenaAlCancelar
  motivo: string | null
}

export interface MiReserva {
  reserva: Reserva
  politica: Politica
  recurso: { id: string; nombre: string; tipo: TipoRecurso } | null
  negocio: { nombre: string }
  /** Turnos: la dirección del local. null si es a domicilio o no la cargó. Opcional: una API anterior no la manda. */
  direccion?: string | null
  /** Si alguna cuenta la guardó en "Mis turnos" (no dice cuál). Opcional: una API anterior no lo manda. */
  guardada?: boolean
  /** Si la seña que falta se puede pagar online desde acá. Opcional: una API anterior no lo manda. */
  senaOnline?: boolean
  /** La tarjeta de fidelidad de la persona (Turnos, si el negocio la usa). Opcional: una API anterior no lo manda. */
  fidelidad?: TarjetaDeReserva | null
  /** Sus puntos, si el negocio usa puntos en lugar de sellos. Opcional: una API anterior no lo manda. */
  puntos?: PuntosDeReserva | null
  /** Su membresía, si tiene. Opcionales: una API anterior no las manda. */
  membresia?: MiMembresia | null
  /** Qué hizo la membresía en este turno: lo incluyó o le hizo un descuento sobre `precioLista`. */
  conMembresia?: { incluido: boolean; descuento: number; precioLista: number } | null
  /** Dónde dejarle una reseña al negocio en Google, con el turno ya atendido. */
  resena?: string | null
}

/** Una tarjeta de sellos: cuántos lleva (de 0 a `meta`) y si el próximo turno que sume es el de premio. */
export interface Tarjeta { sellos: number; meta: number; premioListo: boolean }

/** La tarjeta vista desde un turno: además, el descuento del premio, si este turno es el canje y si este servicio suma. */
export interface TarjetaDeReserva extends Tarjeta { premio: number; canje: boolean; suma: boolean }

export interface PremioConPuntos { id: string; nombre: string; puntos: number }

/** Los puntos de una persona (Avanzado de Turnos → Tarjeta de fidelidad, en modo puntos). */
export interface PuntosDePersona {
  saldo: number
  /** Los próximos en vencer y el último día que valen (AAAA-MM-DD). */
  porVencer: { puntos: number; hasta: string } | null
  premios: PremioConPuntos[]
  /** Del más nuevo al más viejo, con signo. */
  movimientos: { id: string; tipo: 'TURNO' | 'BIENVENIDA' | 'CANJE' | 'AJUSTE' | 'VENCIMIENTO'; puntos: number; concepto: string; en: string }[]
}

/** Para la ficha del panel: además, lo que puede hacer quien mira. */
export interface PuntosDeCliente extends PuntosDePersona { puedeCanjear: boolean; puedeAjustar: boolean }

/** Los puntos vistos desde un turno: lo que va a dar cuando se atienda o, si ya se atendió, lo que dio. */
export interface PuntosDeReserva extends Omit<PuntosDePersona, 'movimientos'> { delTurno: number; sumados: boolean }

/** Alguien a quien le toca volver (Avanzado de Turnos → Te toca volver). */
export interface ParaVolver {
  reservaId: string
  clienteId: string
  clienteNombre: string
  clienteTelefono: string | null
  servicioId: string
  servicioNombre: string
  /** AAAA-MM-DD de la última visita de ese servicio. */
  fecha: string
  dias: number
  avisadoEn: string | null
}

/** Una reserva en "Mis turnos": lo justo para la lista. El detalle se abre con su token. */
export interface MiReservaEnLista {
  token: string
  codigo: string
  estado: Estado
  fecha: string
  inicioMinutos: number
  finMinutos: number
  servicio: string | null
  recurso: string
  precio: number
  /** Para repetirlo. Opcionales: una API anterior no los manda. */
  recursoId?: string
  servicioIds?: string[]
}

/** Las reservas guardadas en la cuenta: las próximas (todas) y las anteriores (por página). */
export interface MisReservas {
  proximas: MiReservaEnLista[]
  anteriores: MiReservaEnLista[]
  hayMas: boolean
}

export interface Franja {
  inicioMinutos: number
  finMinutos: number
  libres: number
  cupo: number
  /** Canchas: cuántas franjas seguidas se pueden tomar desde esta. */
  seguidas?: number
}

export interface DisponibilidadDia {
  fecha: string
  recursoId: string
  duracionMinutos: number
  cerrado: boolean
  franjas: Franja[]
}

export interface DisponibilidadRango {
  recursoId: string
  dias: { fecha: string; libres: number; cerrado: boolean }[]
}

export interface Noches {
  recursoId: string
  /** Noches ocupadas o bloqueadas: el día en que empieza cada una. */
  ocupadas: string[]
  nochesMinimas: number
  checkInMinutos: number
  checkOutMinutos: number
}

export interface Historial {
  id: string
  de: Estado | null
  a: Estado
  quien: Actor
  memberId: string | null
  motivo: string | null
  datos: unknown
  createdAt: string
}

/** Un gasto o un adelanto de Turnos (Ganancias). */
export interface MovimientoReservas { id: string; tipo: 'GASTO_NEGOCIO' | 'GASTO_PROPIO' | 'ADELANTO'; personaId: string | null; fecha: string; concepto: string; monto: number }

export interface Bloqueo {
  id: string
  modulo: Modulo
  recursoId: string | null
  inicio: string
  fin: string
  motivo: string | null
  createdAt: string
  /** De dónde salió: lo cargó el negocio o vino de un calendario externo. Opcional: una API anterior no lo manda. */
  origen?: 'DUENO' | 'ICAL'
  /** Solo ICAL: de qué calendario vino. */
  calendarioId?: string | null
  /** Solo ICAL: una reserva hecha allá, o noches que allá figuran como no disponibles. */
  externoTipo?: 'RESERVADO' | 'CERRADO' | null
}

/** Un calendario .ics de afuera (hoy, el de un aviso de Airbnb) conectado a un recurso. */
export interface CalendarioExterno {
  id: string
  recursoId: string
  nombre: string
  /** El enlace sin su clave (`?s=…`): sirve para reconocerlo, no para bajarlo. */
  url: string
  activo: boolean
  /** Las noches que tiene bloqueadas de acá en adelante. Una API anterior no lo manda. */
  noches?: number
  /** Cuándo se intentó bajar por última vez (instante ISO); null si nunca. */
  ultimaSync: string | null
  /** Por qué falló la última vez, listo para mostrar; null si salió bien. */
  ultimoError: string | null
  /** Reservas activas de acá que pisan noches reservadas allá. */
  conflictos: { reservaId: string; codigo: string; desde: string; hasta: string }[]
}

export interface ConectarCalendario { modulo: Modulo; recursoId: string; nombre?: string; url: string }

export interface Espera {
  id: string
  modulo: Modulo
  recursoId: string
  inicio: string
  fin: string
  clienteId: string | null
  clienteNombre: string
  clienteTelefono: string | null
  clienteEmail: string | null
  /** Turnos: el servicio que eligió. */
  servicioId?: string | null
  estado: EstadoEspera
  reservaId: string | null
  createdAt: string
}

export interface MiEspera {
  id: string
  estado: EstadoEspera
  posicion: number | null
  inicio: string
  fin: string
  reserva: ReservaConToken | null
  /** Qué se esperaba (el recurso), como en "mi reserva". Una API anterior no lo manda. */
  recurso?: { id: string; nombre: string; tipo: TipoRecurso } | null
}

/**
 * Lo que contesta el sitio al anotarse en la lista de espera. `token` es el
 * enlace personal (con él se consulta el lugar en la lista y se sale): viene
 * una sola vez, hay que guardarlo. Si esa persona ya esperaba ese horario,
 * `yaEstaba` es true y `token` es null: se le muestra su lugar, sin enlace.
 */
export interface AnotadaEnEspera {
  id: string
  token: string | null
  yaEstaba: boolean
  estado: EstadoEspera
  posicion: number | null
  inicio: string
  fin: string
}

/** Las reservas de un recurso en un estado: cuántas, cuánto tiempo y cuánta plata. */
export interface ResumenEstado { cantidad: number; minutos: number; precio: number; pagado: number }

export interface ResumenRecurso {
  recursoId: string
  /** Minutos abiertos en esos días, sin lo bloqueado. null: no se mide por tiempo (clase, alojamiento) o ya no está activo. */
  minutosAbiertos: number | null
  porEstado: Partial<Record<Estado, ResumenEstado>>
}

/**
 * Una persona que reservó, con todo su historial en el módulo (GET /reservas/clientes). La clave es
 * la misma con la que el panel junta sus reservas (clienteKey en modules/turnos/datos/origen/mapear.ts).
 */
export interface ClienteReservas {
  clave: string
  nombre: string
  telefono: string | null
  /** Solo en Turnos, y solo a quien ve los datos de contacto. */
  email?: string | null
  visitas: number
  ausencias: number
  /** AAAA-MM-DD de la última atendida. */
  ultimaVisita: string | null
  gastado: number
}

export interface Resumen {
  desde: string
  hasta: string
  porEstado: Partial<Record<Estado, number>>
  ingresos: number
  cobrado: number
  /** Lo mismo, por recurso. Opcional: una API anterior no lo manda. */
  porRecurso?: ResumenRecurso[]
}

export interface Paginado<T> { data: T[]; total: number; page: number; limit: number }

// ─── Lo que se manda ─────────────────────────────────────────────────────────

export interface Cliente { nombre: string; telefono?: string; email?: string }

/** Qué se quiere reservar. */
export interface Pedido {
  modulo: Modulo
  recursoId: string
  servicioId?: string
  /** Turnos: otros servicios seguidos, en el mismo turno (hasta 2). */
  tambien?: string[]
  fecha: string
  /** Minutos de Argentina. Un alojamiento lo ignora. */
  inicioMinutos?: number
  /** Canchas y salones: minutos totales (múltiplo de la duración del recurso). */
  duracionMinutos?: number
  /** Alojamientos: día del check-out. */
  fechaHasta?: string
  /** Lugares (clases). */
  cantidad?: number
  extras?: string[]
  notas?: string
  /** Lo propio del módulo (hasta 2.000 caracteres): el motor lo guarda sin interpretar. */
  datos?: Record<string, unknown>
}

/** Sitio, paso 1. `clave`: un uuid por intento (repetirlo devuelve la misma reserva). */
export interface Retener extends Pedido { clave: string }
/** Sitio, en un paso. */
export interface Reservar extends Retener { cliente: Cliente }
/** Sitio, paso 2. */
export interface Confirmar { cliente: Cliente; notas?: string }

export interface CrearDesdePanel extends Pedido {
  cliente?: Cliente
  clienteId?: string
  notaInterna?: string
  /** Exige reservas.config. */
  precio?: number
  estado?: 'CONFIRMADA' | 'PENDIENTE'
  fueraDeHorario?: boolean
  clave?: string
}

export interface Cancelar { motivo?: string; mantenerSena?: boolean; version?: number }
export interface Reprogramar { fecha: string; inicioMinutos?: number; fechaHasta?: string; recursoId?: string; fueraDeHorario?: boolean; /** El precio acordado. Exige reservas.config. */ precio?: number; version?: number }
export interface CambioDeEstado { motivo?: string; version?: number }
export interface Pago { monto: number; metodo: MetodoDePago; referencia?: string }

export type GuardarConfig = { modulo: Modulo } & Partial<Omit<Config, 'modulo'>>

export interface GuardarRecurso {
  modulo: Modulo
  tipo: TipoRecurso
  nombre: string
  /** null la borra (un texto vacío la API lo ignora). */
  descripcion?: string | null
  cupo?: number
  duracionMinutos?: number | null
  pasoMinutos?: number | null
  margenMinutos?: number | null
  maximoSeguidos?: number
  precio?: number
  horario?: HorarioSemanal | null
  datos?: DatosRecurso | null
  memberId?: string | null
  orden?: number
  activo?: boolean
}

export interface GuardarServicio {
  modulo: Modulo
  nombre: string
  descripcion?: string
  duracionMinutos: number
  precio?: number
  reservableOnline?: boolean
  recursoIds?: string[]
  orden?: number
  activo?: boolean
}

export interface CrearBloqueo {
  modulo: Modulo
  recursoId?: string
  fechaDesde: string
  minutoDesde?: number
  fechaHasta?: string
  minutoHasta?: number
  motivo?: string
}

export interface AnotarseEnEspera {
  modulo: Modulo
  recursoId: string
  fecha: string
  inicioMinutos: number
  /** Turnos: el servicio que se quiere (da la duración del turno). */
  servicioId?: string
  cliente: Cliente
}

export interface FiltroAgenda {
  modulo?: Modulo
  desde?: string
  hasta?: string
  recursoId?: string
  clienteId?: string
  estado?: Estado[]
  q?: string
  page?: number
  /** Hasta 500 por página (50 si no se manda). El orden es por inicio y por id: recorrer las páginas no repite ni saltea filas. */
  limit?: number
}
