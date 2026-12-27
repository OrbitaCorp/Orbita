// Las cuentas del módulo Llenar huecos: qué horarios (o noches) se liberaron y
// siguen vacíos, a quién conviene ofrecérselos y qué se les dice. Puro.
//
// El orden de la lista es lo que hace que funcione: primero quien suele venir
// ese día a esa hora. Escribirles a todos siempre cansa y dejan de contestar.
import { DIAS_SEMANA, diaSemana, diasEntre, fechaCorta, fechaLarga, hhmm, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { chocaRango, precioEstadia } from '@/lib/reservas/estadia'
import { pesos, precioTurnosSeguidos } from '@/lib/reservas/precio'
import { cuenta, fechaDeReserva, rangosOcupados, unidadPorId, type Cliente, type NegocioAlquiler, type Reserva } from './index'
import { telefonoComparable, type Persona } from './fidelidad'
import { deTipo, type Registro } from './registros'
import { libreEnFechas } from './series'
import { linkWhatsApp } from './textos'

/** Un horario de una cancha (inicio y fin) o unas noches de un alojamiento (salida) que están libres. */
export interface Hueco { unidadId: string; fecha: ISO; inicio?: number; fin?: number; salida?: ISO; precio: number; /** La reserva que se canceló, si salió de una. */ de?: string; huespedes?: number }
/** Lo que manda el sitio cuando alguien quiere un lugar ocupado. */
export interface PedidoDeAviso { unidadId: string; fecha: ISO; inicio?: number; fin?: number; salida?: ISO; nombre: string; telefono: string }
export const claveDeHueco = (h: Pick<Hueco, 'unidadId' | 'fecha' | 'inicio' | 'salida'>) => `${h.unidadId}:${h.fecha}:${h.inicio ?? h.salida}`
/** Más lejos que esto no hay apuro: se vende solo. */
export const DIAS_DE_HUECOS = 30
/** A quien se le escribió por otro hueco hace menos que esto, va último. */
export const DIAS_DE_DESCANSO = 7

export function precioDeHueco(n: NegocioAlquiler, h: Omit<Hueco, 'precio'>): number {
  if (h.salida) { const p = n.propiedades.find(x => x.id === h.unidadId); return p ? precioEstadia(h.fecha, h.salida, p.tarifa).total : 0 }
  const u = n.unidades.find(x => x.id === h.unidadId)
  return u ? precioTurnosSeguidos(u.tarifaHora, n.duracionMin, ((h.fin ?? 0) - (h.inicio ?? 0)) / n.duracionMin, diaSemana(h.fecha), h.inicio ?? 0, n.reglasPrecio).final : 0
}

export function sigueLibre(n: NegocioAlquiler, reservas: Reserva[], h: Hueco, hoy: ISO, ahora: number): boolean {
  if (h.fecha < hoy) return false
  if (h.salida) return !chocaRango(h.fecha, h.salida, rangosOcupados(n, reservas, h.unidadId))
  if (h.fecha === hoy && (h.inicio ?? 0) <= ahora) return false
  return libreEnFechas(n, reservas, h.unidadId, [h.fecha], h.inicio ?? 0, h.fin ?? 0).libres.length > 0
}

/** Lo que alguien canceló y nadie volvió a tomar, lo más urgente primero. */
export function liberados(n: NegocioAlquiler, reservas: Reserva[], hoy: ISO, ahora: number): Hueco[] {
  const hasta = sumarDias(hoy, DIAS_DE_HUECOS)
  const vistos = new Set<string>()
  return reservas.filter(r => r.estado === 'cancelada' && !r.meses).map((r): Hueco | null => {
    const fecha = r.entrada ?? r.fecha
    if (!fecha || fecha < hoy || fecha > hasta || !unidadPorId(n, r.unidadId)) return null
    const h = { unidadId: r.unidadId, fecha, de: r.id, ...(r.salida ? { salida: r.salida, huespedes: r.huespedes } : { inicio: r.inicio, fin: r.fin }) }
    return { ...h, precio: precioDeHueco(n, h) }
  }).filter((h): h is Hueco => {
    if (!h || vistos.has(claveDeHueco(h)) || !sigueLibre(n, reservas, h, hoy, ahora)) return false
    vistos.add(claveDeHueco(h))
    return true
  }).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.inicio ?? 0) - (b.inicio ?? 0))
}

/** Noches sueltas de un alojamiento: hasta tres, encerradas entre dos ocupadas. Son las que nadie encuentra solo. */
export function nochesSueltas(n: NegocioAlquiler, reservas: Reserva[], hoy: ISO): Hueco[] {
  if (n.tipo !== 'estadia') return []
  return n.propiedades.filter(p => p.modalidad !== 'mes').flatMap(p => {
    const ocupados = rangosOcupados(n, reservas, p.id).filter(r => r.salida >= hoy).sort((a, b) => a.entrada.localeCompare(b.entrada))
    return ocupados.slice(1).flatMap((r, i): Hueco[] => {
      const fecha = ocupados[i].salida, noches = diasEntre(fecha, r.entrada)
      if (noches < 1 || noches > 3 || diasEntre(hoy, fecha) > DIAS_DE_HUECOS) return []
      const h = { unidadId: p.id, fecha, salida: r.entrada }
      return [{ ...h, precio: precioDeHueco(n, h) }]
    })
  }).sort((a, b) => a.fecha.localeCompare(b.fecha))
}

// ─── A quién ─────────────────────────────────────────────────────────────────
export interface Candidato { cliente: Cliente; /** Por qué se lo propone, en una frase. */ motivo: string; /** Se le escribió hace poco por otro hueco: cuándo. */ escritoEl?: ISO; /** Pidió desde el sitio que le avisen: su pedido. */ espera?: Registro<'espera'> }
export interface Lista { candidatos: Candidato[]; /** Con reserva ese día, frenados por faltas, que pidieron que no, o sin teléfono. */ afuera: { conReserva: number; frenados: number; noQuieren: number; sinTelefono: number } }

const quienEs = (c: Cliente) => telefonoComparable(c.telefono) ?? `id:${c.id}`
const pideQueNo = (registros: Registro[]) => {
  const l = deTipo(registros, 'ficha').filter(f => f.datos.sinAvisos)
  return (c: Cliente) => { const t = telefonoComparable(c.telefono); return l.some(f => f.datos.clienteId === c.id || (t !== null && telefonoComparable(f.datos.telefono) === t)) }
}

/** Los pedidos de aviso que siguen en pie, el más próximo primero. */
export const enEspera = (registros: Registro[], hoy: ISO) => deTipo(registros, 'espera').filter(e => e.estado === 'esperando' && !!e.fecha && e.fecha >= hoy).sort((a, b) => a.fecha!.localeCompare(b.fecha!) || (a.datos.inicio ?? 0) - (b.datos.inicio ?? 0) || a.creado.localeCompare(b.creado))

/** Quiénes pidieron justo eso (o lo mismo en otra unidad, después). Van en el orden en que lo pidieron. */
export function loEsperan(registros: Registro[], h: Hueco, hoy: ISO): Registro<'espera'>[] {
  return enEspera(registros, hoy).filter(e => h.salida ? !!e.datos.salida && e.fecha! < h.salida && e.datos.salida > h.fecha : e.fecha === h.fecha && (e.datos.inicio ?? 0) < (h.fin ?? 0) && (e.datos.fin ?? 0) > (h.inicio ?? 0))
    .sort((a, b) => Number(b.recursoId === h.unidadId) - Number(a.recursoId === h.unidadId) || a.creado.localeCompare(b.creado))
}

export function aQuienOfrecer(n: NegocioAlquiler, reservas: Reserva[], clientes: Cliente[], registros: Registro[], personas: Persona[], h: Hueco, hoy: ISO): Lista {
  const afuera = { conReserva: 0, frenados: 0, noQuieren: 0, sinTelefono: 0 }
  const noQuiere = pideQueNo(registros)
  const grupos = new Map<string, { cliente: Cliente; ids: Set<string> }>()
  for (const c of clientes) { const g = grupos.get(quienEs(c)); if (g) g.ids.add(c.id); else grupos.set(quienEs(c), { cliente: c, ids: new Set([c.id]) }) }
  const suyas = new Map<string, Reserva[]>()
  for (const r of reservas) suyas.set(r.clienteId, [...(suyas.get(r.clienteId) ?? []), r])
  const soltó = reservas.find(r => r.id === h.de)?.clienteId
  const dia = diaSemana(h.fecha), otra = claveDeHueco(h)
  const escritos = new Map<string, ISO>()
  for (const o of deTipo(registros, 'oferta')) {
    if (o.recursoId && o.fecha && claveDeHueco({ unidadId: o.recursoId, fecha: o.fecha, inicio: o.datos.inicio, salida: o.datos.salida }) === otra) continue
    for (const a of o.datos.avisados) { const k = telefonoComparable(a.telefono) ?? `id:${a.clienteId}`; if (a.el > (escritos.get(k) ?? '')) escritos.set(k, a.el) }
  }

  // Quien lo pidió va primero y pase lo que pase con las otras reglas: esta vez es la persona la que quiere que le escriban.
  const vistos = new Set<string>()
  const pidieron = loEsperan(registros, h, hoy).flatMap((e): Candidato[] => {
    const k = telefonoComparable(e.datos.telefono) ?? `id:${e.id}`
    if (vistos.has(k) || !linkWhatsApp(e.datos.telefono)) return []
    vistos.add(k)
    const cliente = grupos.get(k)?.cliente ?? { id: `espera-${e.id}`, nombre: e.datos.nombre, telefono: e.datos.telefono }
    if (personas.some(p => p.frenado && p.ids.includes(cliente.id))) return []
    return [{ cliente, espera: e, motivo: e.recursoId === h.unidadId ? 'Pidió que le avises si se libera' : `Quería ${unidadPorId(n, e.recursoId ?? '')?.nombre ?? 'otra'} ${h.salida ? 'en esas fechas' : 'a esa hora'}` }]
  })
  const conPuntos = [...grupos.values()].flatMap(({ cliente, ids }) => {
    // El que lo soltó no lo quiere: ni cuenta ni se nombra.
    if ((soltó && ids.has(soltó)) || vistos.has(quienEs(cliente))) return []
    const todas = [...ids].flatMap(id => suyas.get(id) ?? [])
    // Sin ninguna reserva acá no hay de qué suponer que le interese, ni confianza para escribirle.
    if (!todas.length) return []
    if (!linkWhatsApp(cliente.telefono)) { afuera.sinTelefono++; return [] }
    if (noQuiere(cliente)) { afuera.noQuieren++; return [] }
    if (personas.some(p => p.frenado && p.ids.some(id => ids.has(id)))) { afuera.frenados++; return [] }
    const vivas = todas.filter(r => r.estado !== 'cancelada')
    if (vivas.some(r => (h.salida ? !!r.entrada && r.entrada < h.salida && r.salida! > h.fecha : r.fecha === h.fecha))) { afuera.conReserva++; return [] }
    const pasadas = vivas.filter(r => fechaDeReserva(r) < h.fecha)
    const ahi = pasadas.filter(r => r.unidadId === h.unidadId).length
    const ultima = pasadas.map(fechaDeReserva).sort().at(-1)
    const donde = unidadPorId(n, h.unidadId)?.nombre ?? ''
    const hace = ultima ? Math.max(0, diasEntre(ultima, hoy)) : 999
    const escritoEl = escritos.get(quienEs(cliente))
    const cerca = escritoEl && diasEntre(escritoEl, hoy) < DIAS_DE_DESCANSO ? escritoEl : undefined
    const reciente = Math.max(0, 1 - hace / 365)
    if (h.salida) {
      const motivo = ahi ? `Ya se quedó en ${donde}` : pasadas.length ? `Ya vino ${cuenta(pasadas.length, 'vez', 'veces')}` : vivas.length ? 'Tiene otra reserva más adelante' : 'Reservó y canceló'
      return [{ cliente, motivo, escritoEl: cerca, puntos: ahi * 3 + pasadas.length * 2 + reciente }]
    }
    const mismoDia = pasadas.filter(r => r.fecha && diaSemana(r.fecha) === dia)
    const cercaDeHora = (r: Reserva) => Math.abs((r.inicio ?? 0) - (h.inicio ?? 0)) <= 120
    const justo = mismoDia.filter(cercaDeHora).length, aEsaHora = pasadas.filter(cercaDeHora).length
    const nombreDia = DIAS_SEMANA[dia].toLowerCase(), plural = nombreDia.endsWith('s') ? nombreDia : `${nombreDia}s`
    const motivo = justo >= 2 ? `Suele venir los ${plural} a esa hora` : aEsaHora >= 2 ? 'Suele venir a esa hora' : mismoDia.length >= 2 ? `Suele venir los ${plural}` : ahi ? `Ya vino a ${donde}` : pasadas.length ? `Vino ${hace === 0 ? 'hoy' : `hace ${cuenta(hace, 'día', 'días')}`}` : vivas.length ? 'Tiene otra reserva más adelante' : 'Reservó y canceló'
    return [{ cliente, motivo, escritoEl: cerca, puntos: justo * 6 + aEsaHora * 2 + mismoDia.length * 2 + ahi + reciente }]
  })
  const candidatos = conPuntos.sort((a, b) => Number(!!a.escritoEl) - Number(!!b.escritoEl) || b.puntos - a.puntos || a.cliente.nombre.localeCompare(b.cliente.nombre, 'es')).map(({ cliente, motivo, escritoEl }) => ({ cliente, motivo, ...(escritoEl ? { escritoEl } : {}) }))
  return { candidatos: [...pidieron, ...candidatos], afuera }
}

// ─── Qué se les dice ─────────────────────────────────────────────────────────
export const cuandoDeHueco = (h: Hueco, hoy: ISO) => h.salida ? `del ${rangoTxt(h.fecha, h.salida)}` : `${h.fecha === hoy ? 'hoy' : diasEntre(hoy, h.fecha) === 1 ? 'mañana' : `el ${fechaLarga(h.fecha).toLowerCase()}`} de ${hhmm(h.inicio ?? 0)} a ${hhmm(h.fin ?? 0)}`
export const tituloDeHueco = (h: Hueco, hoy: ISO) => h.salida ? rangoTxt(h.fecha, h.salida) : `${h.fecha === hoy ? 'Hoy' : diasEntre(hoy, h.fecha) === 1 ? 'Mañana' : fechaCorta(h.fecha).replace(/^./, c => c.toUpperCase())}, ${hhmm(h.inicio ?? 0)}`

/** Con el descuento, en cientos: "$41.440" no lo dice nadie. */
export const conDescuento = (precio: number, pct: number) => (pct > 0 ? Math.round((precio * (1 - pct / 100)) / 100) * 100 : precio)

/** El mensaje sin el saludo, que lleva el nombre de cada uno. La última línea deja salirse: es lo que pide la ley para escribirle a alguien por una oferta. */
export function mensajeDeHueco(n: NegocioAlquiler, h: Hueco, precio: number, hoy: ISO): string {
  const u = unidadPorId(n, h.unidadId)
  const detalle = !h.salida && u && 'detalle' in u && u.detalle ? ` (${u.detalle})` : ''
  return [
    `${h.de ? 'Se liberó' : 'Tengo libre'} *${u?.nombre ?? n.nombre}*${detalle} *${cuandoDeHueco(h, hoy)}*.`,
    `${precio < h.precio ? `Te lo dejo a *${pesos(precio)}* en vez de ${pesos(h.precio)}.` : `Sale ${pesos(precio)}.`} El primero que me contesta se lo queda.`,
    '¿Te lo reservo?',
  ].join('\n')
}
export const BAJA = 'Si no querés que te avise de estas cosas, decime y listo.'
/** Al que pidió que le avisen: sin la línea para salirse, porque esto es lo que pidió. */
export const paraQuienPidio = (n: Pick<NegocioAlquiler, 'nombre'>, saludo: string, cuerpo: string) => `¡Hola ${saludo}! Te escribo de ${n.nombre}: me pediste que te avise.\n\n${cuerpo.trim()}`
/** `saludo`: cómo se le dice (nombreDePila de llaves.ts). */
export const paraUno = (n: Pick<NegocioAlquiler, 'nombre'>, saludo: string, cuerpo: string) => `¡Hola ${saludo}! Te escribo de ${n.nombre}.\n\n${cuerpo.trim()}\n\n${BAJA}`
export const paraTodos = (n: Pick<NegocioAlquiler, 'nombre'>, cuerpo: string) => `¡Hola! De ${n.nombre}:\n\n${cuerpo.trim()}`
