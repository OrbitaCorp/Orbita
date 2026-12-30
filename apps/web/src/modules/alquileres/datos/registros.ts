// Lo que guardan los módulos de cada subrubro (datos/modulos.ts): un registro
// por cosa anotada (un consumo, una entrada, un contrato). Todos viven en una
// misma tabla de la API (alquileres_registros) o, en la demo, en el navegador.
// `datos` depende de `tipo`; la API valida cada uno (apps/api/src/alquileres/
// dominio/registros.ts) y los dos lados tienen que decir lo mismo.
//
// La plata de una reserva se sigue registrando en la reserva. Acá va lo que no
// es el alquiler: un consumo, un gasto, la cuota de un contrato.
import { diaSemana, sumarDias, type ISO } from '@/lib/reservas/fechas'
import type { MetodoDePago } from './index'

export interface DatosDe {
  /** Un turno fijo semanal. `turnos` lo escribe el sistema: la reserva de cada fecha, o por qué no se pudo crear. */
  serie: { clienteNombre: string; telefono: string; dia: number; inicio: number; fin: number; desde: ISO; hasta?: ISO; precio?: number; turnos: { fecha: ISO; reservaId?: string; motivo?: string }[] }
  /** Uno por reserva. Lo pagado también se anota en la reserva: `pagado` solo marca de quién vino. */
  jugadores: { jugadores: { id: string; nombre: string; monto: number; pagado: boolean; metodo?: MetodoDePago }[] }
  producto: { nombre: string; precio: number }
  cargo: { concepto: string; cantidad: number; precio: number; pagado: boolean; metodo?: MetodoDePago; productoId?: string }
  equipo: { nombre: string; cantidad: number; precio: number }
  /** Un equipo pedido para una reserva. La API no deja pasar de la cantidad que hay a esa hora. */
  uso: { equipoId: string; cantidad: number }
  pack: { clienteNombre: string; telefono: string; nombre: string; horas: number; precio: number; pagado: boolean; metodo?: MetodoDePago; vence?: ISO; usos: { id: string; fecha: ISO; horas: number; reservaId?: string }[] }
  /** Una por reserva: lo que hay que saber (campos) y lo que hay que tener listo (tareas). */
  hoja: { campos: Record<string, string>; tareas: { id: string; texto: string; hecha: boolean }[] }
  presupuesto: { clienteNombre: string; telefono: string; empresa?: string; cuit?: string; evento: string; invitados?: number; items: { id: string; concepto: string; cantidad: number; precio: number }[]; vence?: ISO; notas?: string }
  /** Uno por reserva. La cuota cobrada también se anota como pago de la reserva. */
  plan: { cuotas: { id: string; vence: ISO; monto: number; pagada: boolean; metodo?: MetodoDePago; pagadaEl?: ISO }[] }
  /** Uno por unidad: lo que tiene que estar al devolverla. */
  inventario: { items: { id: string; nombre: string; cantidad: number }[] }
  /** Una por reserva. El depósito no es un ingreso. */
  entrega: { deposito: number; metodo?: MetodoDePago; recibidoEl?: ISO; faltantes: { nombre: string; cantidad: number }[]; descuento: number; motivo?: string; devueltoEl?: ISO }
  /** Quien entra sin reserva. Las horas, en minutos desde las 00:00. */
  entrada: { nombre: string; telefono?: string; cantidad: number; precio: number; pagado: boolean; metodo?: MetodoDePago; ingreso: number; duracionMin?: number; salida?: number; nota?: string }
  limpieza: { quien?: string; telefono?: string; hora?: number; nota?: string }
  /** Una por unidad. Es privada: el sitio la da solo con el enlace de la reserva, y el acceso, cerca de la llegada y con todo pago. */
  guia: { llegada: string; wifi: string; claveWifi: string; acceso: string; normas: string; contacto: string; recomendaciones: string }
  huesped: { nombre: string; documento: string; nacionalidad: string; nacimiento?: ISO; domicilio?: string; vehiculo?: string }
  /** `arregloId`: si salió de un arreglo, cuál. Así no se anota dos veces. */
  gasto: { concepto: string; categoria: string; monto: number; arregloId?: string }
  /** `precios` y `expensas`: desde qué mes (AAAA-MM) vale cada uno; antes de las primeras expensas no se cobran. Las cuotas no se guardan: salen de acá (cuotasDe). */
  contrato: {
    inquilino: string; telefono: string; email?: string; documento?: string; garante?: string; patente?: string
    inicio: ISO; fin?: ISO; diaPago: number; precios: { desde: string; monto: number }[]; expensas?: { desde: string; monto: number }[]; cadaMeses: number; indice: string
    deposito: number; depositoDevueltoEl?: ISO; terminadoEl?: ISO; notas?: string
    pagos: { id: string; periodo: string; monto: number; metodo: MetodoDePago; fecha: ISO }[]
  }
  arreglo: { titulo: string; detalle?: string; quien?: string; costo?: number; resueltoEl?: ISO }
  /** Uno por reserva: el premio de fidelidad que se usó ahí y con qué visitas se pagó (datos/fidelidad.ts). La rebaja ya está en el total de la reserva. */
  premio: { clienteId: string; clienteNombre: string; descuento: number; usos: { reservaId: string; cantidad: number }[] }
  /** Una por reserva, de la pantalla Hoy: ya llegó (tiene la llave) o ya se fue (la devolvió). Las horas, en minutos desde las 00:00. */
  llave: { entro?: number; salio?: number }
  /** Una por cliente: si el dueño lo bloqueó y qué faltas le perdonó. Las faltas son sus reservas con `noVino`. */
  ficha: { clienteId: string; clienteNombre: string; telefono: string; bloqueado: boolean; motivo?: string; perdonadas: string[]; /** Pidió que no le ofrezcan huecos (módulo Llenar huecos). */ sinAvisos?: boolean }
  /** «Avisame si se libera», pedido desde el sitio: qué lugar ocupado quiere. `fecha` es el día, o el de llegada si tiene `salida`. */
  espera: { inicio?: number; fin?: number; salida?: ISO; nombre: string; telefono: string }
  /** Un hueco que se ofreció: a cuánto y a quién se le escribió (`el` = qué día). `fecha` es el día, o el de llegada si tiene `salida`. */
  oferta: { inicio?: number; fin?: number; salida?: ISO; precio: number; antes: number; avisados: { clienteId: string; clienteNombre: string; telefono: string; el: ISO }[] }
}
export type TipoRegistro = keyof DatosDe

export const ESTADOS = {
  serie: ['activa', 'terminada'], jugadores: ['abierto'], producto: ['activo'], cargo: ['abierto'], equipo: ['activo'], uso: ['pedido', 'devuelto', 'roto'], pack: ['activo'],
  hoja: ['abierta', 'lista'], presupuesto: ['consulta', 'enviado', 'aceptado', 'perdido'], plan: ['abierto'], inventario: ['activo'], entrega: ['pendiente', 'entregado', 'cerrado'],
  entrada: ['adentro', 'salio'], limpieza: ['pendiente', 'lista'], guia: ['activa'], huesped: ['activo'], gasto: ['activo'], contrato: ['vigente', 'terminado'], arreglo: ['pendiente', 'encurso', 'resuelto'], premio: ['usado'], ficha: ['activa'], llave: ['entregada', 'devuelta'], oferta: ['abierta', 'tomada'], espera: ['esperando', 'cerrada'],
} as const satisfies Record<TipoRegistro, readonly string[]>
export type EstadoDe<T extends TipoRegistro> = (typeof ESTADOS)[T][number]

export interface Registro<T extends TipoRegistro = TipoRegistro> {
  id: string
  tipo: T
  estado: EstadoDe<T>
  /** La cancha, el salón o la propiedad. */
  recursoId?: string
  reservaId?: string
  fecha?: ISO
  datos: DatosDe[T]
  /** Sube en cada cambio: guardar sobre una versión vieja se rechaza. */
  version: number
  creado: string
}
export type NuevoRegistro<T extends TipoRegistro = TipoRegistro> = { [K in T]: { tipo: K; estado?: EstadoDe<K>; recursoId?: string; reservaId?: string; fecha?: ISO; datos: DatosDe[K] } }[T]
/** `datos` va entero, con lo que no cambió. */
export interface CambioRegistro<T extends TipoRegistro = TipoRegistro> { estado?: EstadoDe<T>; fecha?: ISO; datos?: DatosDe[T] }
export type NuevaSerie = { recursoId: string } & Omit<DatosDe['serie'], 'turnos'>

/** Los que hay uno solo por reserva o por unidad (la limpieza, por unidad y día). */
export const UNICO_POR: Partial<Record<TipoRegistro, 'reserva' | 'recurso' | 'recurso-fecha' | 'cliente'>> = { jugadores: 'reserva', hoja: 'reserva', plan: 'reserva', entrega: 'reserva', inventario: 'recurso', guia: 'recurso', limpieza: 'recurso-fecha', premio: 'reserva', ficha: 'cliente', llave: 'reserva' }

export const deTipo = <T extends TipoRegistro>(lista: Registro[], tipo: T): Registro<T>[] => lista.filter(r => r.tipo === tipo) as unknown as Registro<T>[]
export const deReserva = <T extends TipoRegistro>(lista: Registro[], tipo: T, reservaId: string) => deTipo(lista, tipo).filter(r => r.reservaId === reservaId)

// ─── Turnos fijos ────────────────────────────────────────────────────────────
/** Cuántas semanas hacia adelante se crean. La API las va corriendo sola. */
export const SEMANAS_DE_SERIE = 8
/** Las próximas fechas de una serie, desde `hoy` (o desde que empieza). */
export function fechasDeSerie(s: Pick<DatosDe['serie'], 'dia' | 'desde' | 'hasta'>, hoy: ISO, semanas = SEMANAS_DE_SERIE): ISO[] {
  const desde = s.desde > hoy ? s.desde : hoy
  const primera = sumarDias(desde, (s.dia - diaSemana(desde) + 7) % 7)
  return Array.from({ length: semanas }, (_, i) => sumarDias(primera, i * 7)).filter(f => !s.hasta || f <= s.hasta)
}

// ─── Contratos por mes ───────────────────────────────────────────────────────
export interface Cuota { periodo: string; vence: ISO; monto: number; pagado: number; falta: number; estado: 'pagada' | 'parcial' | 'pendiente' | 'vencida' }
const mesSiguiente = (p: string) => { const [a, m] = p.split('-').map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}` }
export const precioDelMes = (c: Pick<DatosDe['contrato'], 'precios'>, periodo: string) =>
  [...c.precios].sort((a, b) => a.desde.localeCompare(b.desde)).filter((p, i) => i === 0 || p.desde <= periodo).at(-1)?.monto ?? 0
/** Las expensas de un mes. Antes de las primeras, cero. */
export const expensasDelMes = (c: Pick<DatosDe['contrato'], 'expensas'>, periodo: string) =>
  [...(c.expensas ?? [])].sort((a, b) => a.desde.localeCompare(b.desde)).filter(e => e.desde <= periodo).at(-1)?.monto ?? 0
/** Las cuotas de un contrato hasta un mes (AAAA-MM), una por mes desde que empieza. La del primer mes no vence antes de entrar. */
export function cuotasDe(c: DatosDe['contrato'], hoy: ISO, hastaMes = hoy.slice(0, 7)): Cuota[] {
  const fin = c.terminadoEl ?? c.fin
  const out: Cuota[] = []
  for (let p = c.inicio.slice(0, 7); p <= hastaMes && out.length < 600; p = mesSiguiente(p)) {
    // El día en que termina ya no se alquila: un contrato hasta el 1/3 no debe marzo.
    if (fin && `${p}-01` >= fin) break
    const enElMes = `${p}-${String(Math.min(28, Math.max(1, c.diaPago))).padStart(2, '0')}`
    const vence = enElMes < c.inicio ? c.inicio : enElMes
    const monto = precioDelMes(c, p) + expensasDelMes(c, p)
    const pagado = c.pagos.filter(x => x.periodo === p).reduce((s, x) => s + x.monto, 0)
    const falta = Math.max(0, monto - pagado)
    out.push({ periodo: p, vence, monto, pagado, falta, estado: falta === 0 ? 'pagada' : vence < hoy ? 'vencida' : pagado > 0 ? 'parcial' : 'pendiente' })
  }
  return out
}
/** El mes en que toca el próximo aumento, o null si el contrato no lo tiene pactado. */
export function proximoAumento(c: Pick<DatosDe['contrato'], 'precios' | 'cadaMeses'>): string | null {
  const ultimo = [...c.precios].sort((a, b) => a.desde.localeCompare(b.desde)).at(-1)
  if (!ultimo || c.cadaMeses <= 0) return null
  let p = ultimo.desde
  for (let i = 0; i < c.cadaMeses; i++) p = mesSiguiente(p)
  return p
}

// ─── Equipos ─────────────────────────────────────────────────────────────────
type Cuando = { id: string; fecha?: ISO; inicio?: number; fin?: number; entrada?: ISO; salida?: ISO; estado: string }
const sePisan = (a: Cuando, b: Cuando) => a.entrada && b.entrada
  ? a.entrada < (b.salida ?? '') && b.entrada < (a.salida ?? '')
  : a.fecha === b.fecha && (a.inicio ?? 0) < (b.fin ?? 0) && (b.inicio ?? 0) < (a.fin ?? 0)
/** Cuántos de un equipo quedan para esa reserva: los que hay, menos los pedidos por otras a la misma hora. */
export function equiposLibres(registros: Registro[], reservas: Cuando[], equipoId: string, r: Cuando): number {
  const hay = deTipo(registros, 'equipo').find(e => e.id === equipoId)?.datos.cantidad ?? 0
  const porId = new Map(reservas.map(x => [x.id, x]))
  const tomados = deTipo(registros, 'uso').filter(u => u.datos.equipoId === equipoId && u.estado !== 'devuelto' && u.reservaId !== r.id)
    .filter(u => { const otra = porId.get(u.reservaId ?? ''); return !!otra && (u.estado === 'roto' || (otra.estado !== 'cancelada' && sePisan(otra, r))) })
  return Math.max(0, hay - tomados.reduce((s, u) => s + u.datos.cantidad, 0))
}
