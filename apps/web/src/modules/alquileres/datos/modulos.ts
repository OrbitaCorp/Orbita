// Los módulos de cada subrubro: qué pantallas extra tiene un complejo de
// canchas, un hostel o una cochera. Puro (sin React ni íconos): lo usan la
// barra lateral, la pantalla "Módulos" y la demo.
//
// Un módulo se construye una vez y cada subrubro lo llama como se dice ahí (el
// "turno fijo" de una cancha es la "banda fija" de una sala). `fabrica` son los
// que vienen prendidos; `opcionales`, los que el dueño puede prender. Lo que no
// está en ninguna de las dos no se ofrece. `esconde` son las secciones de
// siempre que en ese subrubro sobran.
// Por qué cada uno: docs/alquileres/modulos-por-subrubro.md.
import type { NegocioAlquiler } from './index'

export const MODULOS_ORDEN = [
  'contratos', 'aumentos', 'presupuestos', 'fijos', 'huecos', 'lluvia', 'jugadores', 'entradas', 'hoja', 'equipos', 'consumos', 'cuentas', 'packs', 'fidelidad', 'faltas', 'cuotas', 'entrega', 'limpieza', 'huespedes', 'guia', 'gastos', 'arreglos',
] as const
export type ModuloId = (typeof MODULOS_ORDEN)[number]

export interface InfoModulo { id: ModuloId; label: string; para: string }

const BASE: Record<ModuloId, Omit<InfoModulo, 'id'>> = {
  contratos: { label: 'Contratos y cobros', para: 'Quién alquila, hasta cuándo, y quién debe el mes.' },
  aumentos: { label: 'Aumentos', para: 'Avisa a quién le toca y calcula el precio nuevo. Lo confirmás vos.' },
  presupuestos: { label: 'Presupuestos', para: 'De la consulta al sí: qué ofreciste, a cuánto y hasta cuándo vale.' },
  fijos: { label: 'Turnos fijos', para: 'El mismo día y hora todas las semanas, sin cargarlo cada vez.' },
  huecos: { label: 'Llenar huecos', para: 'Alguien no viene: ofrecé ese lugar a quien más probable es que lo tome.' },
  lluvia: { label: 'Suspender por lluvia', para: 'A quiénes afecta, con el mensaje listo para cada uno.' },
  jugadores: { label: 'Jugadores', para: 'Quién juega y quién ya pagó su parte.' },
  entradas: { label: 'Entradas', para: 'Quién está adentro sin reserva, cuánto pagó y cuánto le queda.' },
  hoja: { label: 'Hoja de preparación', para: 'Qué hay que tener listo hoy y para quién.' },
  equipos: { label: 'Equipos', para: 'Cuántos hay de cada uno, para no prometer dos veces lo mismo.' },
  consumos: { label: 'Consumos', para: 'Lo que se cobra aparte del alquiler, reserva por reserva.' },
  cuentas: { label: 'Cuentas del mes', para: 'Cuántas horas usó cada uno y cuánto debe.' },
  packs: { label: 'Packs de horas', para: 'Horas pagadas por adelantado y cuántas quedan.' },
  fidelidad: { label: 'Fidelidad', para: 'Un premio para el que vuelve: cada tantas visitas, una gratis o con descuento.' },
  faltas: { label: 'Faltas', para: 'Quién reservó y no vino. Con varias faltas, no reserva más por tu sitio.' },
  cuotas: { label: 'Plan de pagos', para: 'Las cuotas de cada evento y cuál vence.' },
  entrega: { label: 'Entrega y devolución', para: 'El depósito y el control de lo que falta o se rompió.' },
  limpieza: { label: 'Limpieza', para: 'Qué hay que limpiar, para qué hora y quién.' },
  huespedes: { label: 'Registro de huéspedes', para: 'Los datos de quienes se alojan.' },
  guia: { label: 'Guía del huésped', para: 'Cómo llegar, wifi, normas y clave, en el enlace de su reserva.' },
  gastos: { label: 'Gastos', para: 'Lo que sale, para saber cuánto te queda.' },
  arreglos: { label: 'Arreglos', para: 'Reclamos y reparaciones, y en qué están.' },
}

type SeccionQueSobra = 'hoy' | 'reservas' | 'disponibilidad' | 'clientes' | 'ingresos' | 'temporadas' | 'bloqueos' | 'reglas' | 'mensajes' | 'pagos' | 'calendarios' | 'ganancias' | 'extras' | 'apariencia'
interface DelRubro {
  fabrica: ModuloId[]
  opcionales: ModuloId[]
  nombres?: Partial<Record<ModuloId, string>>
  esconde?: SeccionQueSobra[]
}

/** Por mes se administra un contrato, no una fecha: la agenda y lo que cuelga de ella sobra. */
const POR_MES: SeccionQueSobra[] = ['hoy', 'reservas', 'disponibilidad', 'clientes', 'ingresos', 'temporadas', 'bloqueos', 'reglas', 'mensajes', 'pagos', 'calendarios', 'ganancias', 'apariencia']

const DE_RUBRO: Record<string, DelRubro> = {
  // Por hora
  canchas: { fabrica: ['fijos', 'huecos', 'lluvia', 'jugadores', 'consumos'], opcionales: ['fidelidad', 'faltas', 'cuentas', 'packs', 'equipos', 'gastos', 'arreglos'], nombres: { consumos: 'Cantina y consumos' } },
  'salas-ensayo': { fabrica: ['fijos', 'equipos', 'packs'], opcionales: ['huecos', 'fidelidad', 'faltas', 'cuentas', 'consumos', 'hoja', 'gastos', 'arreglos'], nombres: { fijos: 'Bandas fijas', equipos: 'Equipos e instrumentos' } },
  boxes: { fabrica: ['fijos', 'cuentas'], opcionales: ['huecos', 'fidelidad', 'faltas', 'packs', 'equipos', 'gastos', 'arreglos'], nombres: { fijos: 'Horarios fijos' }, esconde: ['extras'] },
  estudio: { fabrica: ['hoja', 'equipos'], opcionales: ['huecos', 'fidelidad', 'faltas', 'presupuestos', 'packs', 'consumos', 'fijos', 'gastos', 'arreglos'], nombres: { hoja: 'Sesiones del día', fijos: 'Horarios fijos', consumos: 'Cargos extra' } },
  cowork: { fabrica: ['packs', 'cuentas'], opcionales: ['huecos', 'fidelidad', 'faltas', 'fijos', 'consumos', 'equipos', 'gastos', 'arreglos'], nombres: { packs: 'Planes y packs', fijos: 'Lugares fijos' }, esconde: ['extras'] },
  'sala-reuniones': { fabrica: ['hoja', 'equipos', 'consumos'], opcionales: ['huecos', 'fidelidad', 'faltas', 'presupuestos', 'cuentas', 'fijos', 'gastos'], nombres: { hoja: 'Para preparar', consumos: 'Catering y servicios', fijos: 'Reuniones fijas' } },
  // Por bloque
  'salon-cumples': { fabrica: ['hoja', 'consumos'], opcionales: ['presupuestos', 'cuotas', 'entrega', 'gastos'], nombres: { hoja: 'Hoja del cumple' } },
  'salon-eventos': { fabrica: ['presupuestos', 'hoja', 'cuotas'], opcionales: ['entrega', 'consumos', 'equipos', 'gastos'], nombres: { hoja: 'Hoja del evento' } },
  pelotero: { fabrica: ['entradas', 'hoja', 'consumos'], opcionales: ['packs', 'presupuestos', 'gastos', 'arreglos'], nombres: { entradas: 'Entrada libre', hoja: 'Hoja del cumple', packs: 'Pases', consumos: 'Cantina y consumos' } },
  quincho: { fabrica: ['entrega'], opcionales: ['consumos', 'hoja', 'gastos', 'arreglos'], nombres: { hoja: 'Hoja del día' } },
  auditorio: { fabrica: ['presupuestos', 'hoja', 'equipos'], opcionales: ['consumos', 'cuotas', 'gastos'], nombres: { hoja: 'Armado de sala', consumos: 'Catering y servicios' } },
  // Por noche
  casa: { fabrica: ['limpieza', 'guia', 'entrega'], opcionales: ['contratos', 'huecos', 'fidelidad', 'faltas', 'huespedes', 'gastos', 'consumos', 'arreglos'], nombres: { contratos: 'Alquileres por mes' } },
  depto: { fabrica: ['limpieza', 'guia', 'huespedes', 'gastos'], opcionales: ['contratos', 'huecos', 'fidelidad', 'faltas', 'entrega', 'consumos', 'arreglos'], nombres: { contratos: 'Alquileres por mes' } },
  cabana: { fabrica: ['limpieza', 'guia', 'consumos', 'gastos'], opcionales: ['contratos', 'huecos', 'fidelidad', 'faltas', 'huespedes', 'entrega', 'equipos', 'arreglos'], nombres: { contratos: 'Alquileres por mes', consumos: 'Pedidos y consumos' } },
  quinta: { fabrica: ['limpieza', 'guia', 'entrega'], opcionales: ['contratos', 'huecos', 'fidelidad', 'faltas', 'huespedes', 'gastos', 'consumos', 'arreglos'], nombres: { contratos: 'Alquileres por mes' } },
  hostel: { fabrica: ['limpieza', 'huespedes', 'consumos', 'guia'], opcionales: ['contratos', 'huecos', 'fidelidad', 'faltas', 'gastos', 'equipos', 'arreglos'], nombres: { contratos: 'Alquileres por mes', limpieza: 'Limpieza de habitaciones', consumos: 'Consumos a la cuenta' } },
  camping: { fabrica: ['entradas', 'huespedes', 'consumos'], opcionales: ['contratos', 'huecos', 'fidelidad', 'faltas', 'guia', 'equipos', 'limpieza', 'gastos', 'arreglos'], nombres: { contratos: 'Alquileres por mes', entradas: 'Visitantes de día', huespedes: 'Registro de acampantes', consumos: 'Proveeduría y leña', guia: 'Guía del acampante' } },
  // Por mes
  'depto-mes': { fabrica: ['contratos', 'aumentos', 'arreglos', 'gastos'], opcionales: [], esconde: POR_MES },
  cochera: { fabrica: ['contratos', 'aumentos'], opcionales: ['gastos', 'arreglos'], nombres: { contratos: 'Cocheras y cobros' }, esconde: POR_MES },
  'oficina-mes': { fabrica: ['contratos', 'aumentos', 'gastos', 'arreglos'], opcionales: [], esconde: POR_MES },
}
const SIN_MODULOS: DelRubro = { fabrica: [], opcionales: [] }
const delRubro = (rubro: string): DelRubro => (Object.hasOwn(DE_RUBRO, rubro) ? DE_RUBRO[rubro] : SIN_MODULOS)

/** Lo que el dueño prendió o apagó. Lo que no está, como viene de fábrica. */
export type ModulosElegidos = Partial<Record<ModuloId, boolean>>

export const nombreDeModulo = (rubro: string, id: ModuloId) => delRubro(rubro).nombres?.[id] ?? BASE[id].label
export const infoDeModulo = (rubro: string, id: ModuloId): InfoModulo => ({ id, ...BASE[id], label: nombreDeModulo(rubro, id) })
export const deFabrica = (rubro: string, id: ModuloId) => delRubro(rubro).fabrica.includes(id)

/** Todos los que ese subrubro puede tener, en orden: primero los suyos. */
export function modulosOfrecidos(rubro: string): InfoModulo[] {
  const r = delRubro(rubro)
  return [...r.fabrica, ...r.opcionales].map(id => infoDeModulo(rubro, id))
}
/** Los prendidos, en el orden de la barra lateral. */
export function modulosPrendidos(n: Pick<NegocioAlquiler, 'rubro' | 'modulos'>): InfoModulo[] {
  const r = delRubro(n.rubro)
  return MODULOS_ORDEN.filter(id => (r.fabrica.includes(id) || r.opcionales.includes(id)) && (n.modulos?.[id] ?? r.fabrica.includes(id))).map(id => infoDeModulo(n.rubro, id))
}
export const esModulo = (v: string): v is ModuloId => (MODULOS_ORDEN as readonly string[]).includes(v)
export const seEsconde = (rubro: string, seccion: string) => (delRubro(rubro).esconde as string[] | undefined)?.includes(seccion) ?? false

/** Lo guardado en la config, cuidando que sean interruptores de módulos que existen. */
export function leerModulos(v: unknown): ModulosElegidos {
  if (!v || typeof v !== 'object') return {}
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => esModulo(k) && typeof x === 'boolean'))
}
