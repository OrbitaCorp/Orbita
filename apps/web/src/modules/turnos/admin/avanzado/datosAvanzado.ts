// Catálogo del "Avanzado" de Turnos y datos de ejemplo de sus pantallas.
// Tarjeta de fidelidad, regla para quien falta y "te toca volver" funcionan de
// verdad (las aplica la API: avanzadoReal.tsx), igual que el catálogo. Paquetes,
// membresías y precios por horario siguen siendo DEMO: solo visual, nada se
// guarda; por eso en el panel de un negocio real no aparecen. Los montos de
// ejemplo están en ARS y se derivan de los servicios del rubro (datos/) para
// que cada rubro vea precios coherentes con lo que cobra.
import { ofreceCatalogo, recomiendaCatalogo } from '@/modules/turnos/datos/catalogo'
import { ofreceFidelidad, type AvanzadoGuardado } from '@/modules/turnos/datos/avanzado'
import { ofrecePuntos } from '@/modules/turnos/datos/puntos'
import { CLIENTES, type RubroTurnos, type ServicioTipo } from '@/modules/turnos/datos'

// ─── Catálogo de funciones ────────────────────────────────────────────────────
// Las que un negocio de turnos usa de verdad: repartir la demanda con precios
// por horario, cobrar por adelantado con packs y abonos, cuidarse de las faltas
// y que los clientes vuelvan (tarjeta de sellos y aviso de "te toca volver").

export type FuncionId = 'paquetes' | 'membresias' | 'precios-horario' | 'fidelidad' | 'faltas' | 'volver' | 'catalogo'

export interface Funcion {
  id: FuncionId
  label: string
  /** Lo que hace, en pocas palabras: se lee debajo del nombre mientras está apagada. */
  desc: string
  recomendada: (r: RubroTurnos) => boolean
  /** Si se ofrece en el rubro (sin esto, en todos). */
  ofrecida?: (r: RubroTurnos) => boolean
  /** La parte de la configuración real que la guarda (las que aplica la API). Sin esto, es de la demo. */
  real?: keyof AvanzadoGuardado
  /** Va en todos los planes: no pide el Avanzado. */
  enTodos?: boolean
  /** Todavía es una muestra: solo se ve en la demo. */
  muestra?: boolean
}

const en = (...keys: string[]) => (r: RubroTurnos) => keys.includes(r.key)

export const FUNCIONES: Funcion[] = [
  { id: 'fidelidad', label: 'Tarjeta de fidelidad', real: 'fidelidad', desc: 'Cada tantos turnos, uno de regalo',
    recomendada: en('barberia', 'peluqueria', 'estilista', 'unas', 'depilacion', 'spa', 'estetica', 'electro', 'medicina-alternativa'), ofrecida: ofreceFidelidad },
  { id: 'volver', label: 'Te toca volver', real: 'mantenimiento', desc: 'Un WhatsApp cuando les toca volver',
    recomendada: en('pestanas', 'unas', 'depilacion', 'barberia', 'peluqueria', 'estilista', 'estetica', 'podologia', 'odonto', 'medicina-estetica', 'nutricion') },
  { id: 'faltas', label: 'Regla para quien falta', real: 'ausencias', enTodos: true, desc: 'Quien faltó, reserva con seña',
    recomendada: en('barberia', 'unas', 'pestanas', 'tatuajes', 'consulta', 'centro-medico', 'clinica', 'odonto', 'kinesio', 'psico', 'nutricion', 'podologia', 'fono', 'clases') },
  // No en consultas médicas, centros médicos, clínicas, psicología ni fonoaudiología.
  { id: 'catalogo', label: 'Catálogo online', desc: 'Tus productos, en tu página', recomendada: recomiendaCatalogo, ofrecida: ofreceCatalogo },

  { id: 'paquetes', label: 'Paquetes y bonos', muestra: true, desc: 'Varias sesiones en un solo pago',
    recomendada: en('kinesio', 'estetica', 'electro', 'depilacion', 'spa', 'pestanas', 'fono', 'medicina-alternativa', 'clases', 'medicina-estetica') },
  { id: 'membresias', label: 'Membresías y abonos', muestra: true, desc: 'Un abono por mes, que se cobra solo', recomendada: en('estetica', 'spa', 'depilacion', 'electro', 'kinesio') },
  { id: 'precios-horario', label: 'Precios por horario', muestra: true, desc: 'Descuento en los horarios flojos', recomendada: en('electro', 'spa', 'depilacion', 'estetica') },
]

/** Las funciones que se ofrecen en un rubro. En un negocio real (`deVerdad`), solo las que funcionan. */
export const funcionesDe = (r: RubroTurnos, deVerdad = false) => FUNCIONES.filter(f => (f.ofrecida?.(r) ?? true) && !(deVerdad && f.muestra))
  .map(f => (f.id === 'fidelidad' && ofrecePuntos(r) ? { ...f, desc: 'Un premio por volver, con sellos o puntos' } : f))

export const funcionPorId = (id: string) => FUNCIONES.find(f => f.id === id)

/** Arranque de la demo: una prendida para que el hub no se vea vacío. */
export const ACTIVAS_INICIALES: Record<FuncionId, boolean> = { paquetes: true, membresias: false, 'precios-horario': false, fidelidad: false, faltas: false, volver: false, catalogo: false }

// ─── Formato ──────────────────────────────────────────────────────────────────

/** Pesos sin el "Incluido" de datos/index.ts: acá un 0 es un 0. */
export const ars = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`

/** 28 → «4 semanas», 90 → «3 meses». */
export const tiempoTxt = (d: number) => (d >= 60 && d % 30 === 0 ? `${d / 30} meses` : d === 30 ? '1 mes' : d === 365 ? '1 año' : d % 7 === 0 ? (d === 7 ? '1 semana' : `${d / 7} semanas`) : `${d} días`)

/** Servicio "típico" del rubro: el primero con precio que no sea un pack (una consulta gratis no sirve de base). */
export function servicioBase(r: RubroTurnos): ServicioTipo {
  return r.servicios.find(s => s.precio > 0 && !/pack/i.test(s.nombre)) ?? { nombre: 'Sesión', duracion: 60, precio: 10000 }
}

/** Servicios que tiene sentido vender en pack (no packs ni gratis). */
export const serviciosVendibles = (r: RubroTurnos) => {
  const l = r.servicios.filter(s => s.precio > 0 && !/pack/i.test(s.nombre))
  return l.length ? l : [servicioBase(r)]
}

/** Nombre del negocio → subdominio de ejemplo (sin tildes ni espacios). */
export const slugDe = (n: string) => n.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** Redondeo "de vidriera" a miles. */
export const redondear = (n: number) => Math.round(n / 1000) * 1000

// ─── Paquetes ─────────────────────────────────────────────────────────────────

export interface Paquete {
  id: string
  servicio: string
  sesiones: number
  precio: number
  /** Días de validez; 0 = no vence. */
  vence: number
  vendidos: number
}

export function paquetesDe(r: RubroTurnos): Paquete[] {
  const vs = serviciosVendibles(r)
  const a = vs[0]
  const b = vs[1] ?? vs[0]
  return [
    { id: 'p1', servicio: a.nombre, sesiones: 10, precio: redondear(a.precio * 10 * 0.85), vence: 120, vendidos: 14 },
    { id: 'p2', servicio: a.nombre, sesiones: 4, precio: redondear(a.precio * 4 * 0.92), vence: 60, vendidos: 23 },
    { id: 'p3', servicio: b.nombre, sesiones: 6, precio: redondear(b.precio * 6 * 0.88), vence: 90, vendidos: 6 },
  ]
}

/** Clientes con un pack en curso (de ejemplo). */
export const USOS_PAQUETE = [
  { cliente: CLIENTES[0].nombre, paquete: 'p1', usadas: 7, vence: '12/11' },
  { cliente: CLIENTES[2].nombre, paquete: 'p2', usadas: 3, vence: '04/10' },
  { cliente: CLIENTES[4].nombre, paquete: 'p1', usadas: 2, vence: '20/12' },
  { cliente: CLIENTES[6].nombre, paquete: 'p3', usadas: 5, vence: '30/10' },
]

// ─── Membresías ───────────────────────────────────────────────────────────────

export interface PlanMembresia {
  id: string
  nombre: string
  /** Turnos por semana; 0 = libre. */
  porSemana: number
  precio: number
  destacado?: boolean
}

export function planesDe(r: RubroTurnos): PlanMembresia[] {
  // El turno suelto del servicio típico marca el piso de precio del abono.
  const suelta = servicioBase(r).precio
  return [
    { id: 'm1', nombre: '2 veces por semana', porSemana: 2, precio: redondear(suelta * 8 * 0.45) },
    { id: 'm2', nombre: '3 veces por semana', porSemana: 3, precio: redondear(suelta * 12 * 0.38), destacado: true },
    { id: 'm3', nombre: 'Pase libre', porSemana: 0, precio: redondear(suelta * 20 * 0.3) },
  ]
}

// ─── Precios por horario ──────────────────────────────────────────────────────

export interface Franja { id: string; dias: string; desde: string; hasta: string; ajuste: number }
export const FRANJAS_INICIALES: Franja[] = [
  { id: 'f1', dias: 'Lun a jue', desde: '09:00', hasta: '12:00', ajuste: -15 },
  { id: 'f2', dias: 'Lun a vie', desde: '14:00', hasta: '16:00', ajuste: -10 },
]

/** Ocupación de ejemplo por día (lun–sáb) y franja de 2 h, 0–100. */
export const OCUPACION: number[][] = [
  [35, 48, 52, 70, 92, 88],
  [30, 44, 50, 74, 95, 90],
  [38, 51, 49, 72, 90, 84],
  [33, 46, 55, 78, 97, 93],
  [55, 62, 60, 85, 98, 96],
  [80, 94, 90, 76, 60, 0],
]
export const FRANJAS_OCUPACION = ['9–11', '11–13', '13–15', '15–17', '17–19', '19–21']
