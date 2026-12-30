// Las cuentas de los alquileres por mes: quién debe, qué lugar está libre, qué
// no se puede tocar porque ya se cobró, los aumentos y los textos que se le
// mandan al inquilino. Puro: lo usan Contratos y Aumentos.
import { diasEntre, fechaNumerica, mesTxt, moverMes, partes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { conAjuste, pesos } from '@/lib/reservas/precio'
import { METODOS_DE_PAGO, type NegocioAlquiler } from '../../datos'
import { cuotasDe, expensasDelMes, precioDelMes, proximoAumento, type Cuota, type DatosDe, type Registro } from '../../datos/registros'

export type Contrato = Registro<'contrato'>
export type DatosContrato = DatosDe['contrato']
export type Pago = DatosContrato['pagos'][number]

// ─── Meses (AAAA-MM) ─────────────────────────────────────────────────────────
export const mesDe = (f: ISO) => f.slice(0, 7)
export const moverPeriodo = (p: string, n: number) => mesDe(moverMes(`${p}-01`, n))
/** "noviembre 2026". */
export const periodoTxt = (p: string) => mesTxt(`${p}-01`)
/** "14/11/2026". */
export const fechaTxt = (f: ISO) => `${fechaNumerica(f)}/${partes(f).anio}`
const enLista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

// ─── Quién debe ──────────────────────────────────────────────────────────────
export interface Deudor { c: Contrato; vencidas: Cuota[]; total: number; dias: number }
/** Los que tienen meses vencidos, el que hace más que debe primero. Quien ya se fue debiendo, también. */
export const deudores = (contratos: Contrato[], hoy: ISO): Deudor[] =>
  contratos.map(c => {
    const vencidas = cuotasDe(c.datos, hoy).filter(q => q.estado === 'vencida')
    return { c, vencidas, total: vencidas.reduce((s, q) => s + q.falta, 0), dias: vencidas[0] ? diasEntre(vencidas[0].vence, hoy) : 0 }
  }).filter(d => d.total > 0).sort((a, b) => b.dias - a.dias || b.total - a.total)

const ORDEN: Record<Cuota['estado'], number> = { vencida: 0, parcial: 1, pendiente: 2, pagada: 3 }
/** La cuota de cada contrato en un mes: primero lo que falta cobrar. */
export const cuotasDelMes = (contratos: Contrato[], hoy: ISO, periodo: string): { c: Contrato; q: Cuota }[] =>
  contratos.flatMap(c => { const q = cuotasDe(c.datos, hoy, periodo).find(x => x.periodo === periodo); return q ? [{ c, q }] : [] })
    .sort((a, b) => ORDEN[a.q.estado] - ORDEN[b.q.estado] || a.q.vence.localeCompare(b.q.vence) || a.c.datos.inquilino.localeCompare(b.c.datos.inquilino))
export const totalesDelMes = (filas: { q: Cuota }[]) => ({ cobrado: filas.reduce((s, f) => s + f.q.pagado, 0), falta: filas.reduce((s, f) => s + f.q.falta, 0) })

// ─── Cobrar ──────────────────────────────────────────────────────────────────
/** Por qué no se puede anotar ese pago, o null. */
export function problemaDePago(q: Cuota | undefined, monto: number, fecha: string, hoy: ISO): string | null {
  if (!q) return 'Elegí qué mes te pagó.'
  if (monto <= 0) return 'Escribí cuánto te pagó.'
  if (monto > q.falta) return `Es más de lo que falta de ${periodoTxt(q.periodo)} (${pesos(q.falta)}). Lo que sobra, anotalo en otro mes.`
  if (!fecha) return 'Elegí qué día te pagó.'
  if (fecha > hoy) return 'La fecha no puede ser un día que todavía no llegó.'
  return null
}
export const conPago = (d: DatosContrato, p: Pago): DatosContrato => ({ ...d, pagos: [...d.pagos, p] })
export const sinPago = (d: DatosContrato, id: string): DatosContrato => ({ ...d, pagos: d.pagos.filter(p => p.id !== id) })

// ─── Contratos y lugares ─────────────────────────────────────────────────────
/** Vigente pero con la fecha de fin pasada: mientras no se termine, el lugar sigue ocupado y no se generan más cuotas. */
export const plazoCumplido = (c: Contrato, hoy: ISO) => c.estado === 'vigente' && !!c.datos.fin && c.datos.fin <= hoy
/** Hasta cuándo ocupa el lugar (ese día ya está libre), o undefined si no se sabe. */
const ocupaHasta = (c: Contrato, hoy: ISO) => (c.estado === 'terminado' ? c.datos.terminadoEl ?? c.datos.fin ?? c.datos.inicio : plazoCumplido(c, hoy) ? undefined : c.datos.fin)

/** El contrato que ya tiene ese lugar en esas fechas. El día en que uno termina ya puede entrar otro. */
export const choqueDeContrato = (contratos: Contrato[], n: { id?: string; recursoId: string; inicio: ISO; fin?: ISO }, hoy: ISO): Contrato | undefined =>
  contratos.find(c => {
    if (c.id === n.id || c.recursoId !== n.recursoId) return false
    const hasta = ocupaHasta(c, hoy)
    return (!hasta || n.inicio < hasta) && (!n.fin || c.datos.inicio < n.fin)
  })
export const choqueTxt = (c: Contrato, hoy: ISO) =>
  plazoCumplido(c, hoy) ? `Lo tiene ${c.datos.inquilino}: su plazo terminó pero el contrato sigue abierto. Terminalo primero.`
    : `Ya lo tiene ${c.datos.inquilino} desde el ${fechaTxt(c.datos.inicio)}${c.datos.terminadoEl ?? c.datos.fin ? ` hasta el ${fechaTxt((c.datos.terminadoEl ?? c.datos.fin)!)}` : ', sin fecha de fin'}.`

/** Los meses con algo cobrado que quedarían afuera del contrato con esas fechas: esa plata dejaría de verse. */
export const cobradosAfuera = (pagos: Pago[], inicio: ISO, fin?: ISO): string[] =>
  [...new Set(pagos.map(p => p.periodo))].filter(p => p < mesDe(inicio) || (!!fin && `${p}-01` >= fin)).sort()
export const cobradosAfueraTxt = (meses: string[]) => `Ya cobraste ${enLista(meses.map(periodoTxt))} y con esa fecha ${meses.length === 1 ? 'queda' : 'quedan'} afuera. Cambiá la fecha o deshacé ese pago antes.`

export interface EstadoLugar { ocupa?: Contrato; sigue?: Contrato }
/** Quién está hoy en un lugar y quién entra después. */
export function estadoDeLugar(contratos: Contrato[], recursoId: string, hoy: ISO): EstadoLugar {
  const suyos = contratos.filter(c => c.recursoId === recursoId).sort((a, b) => a.datos.inicio.localeCompare(b.datos.inicio))
  return {
    ocupa: suyos.find(c => { const h = ocupaHasta(c, hoy); return c.datos.inicio <= hoy && (!h || h > hoy) }),
    sigue: suyos.find(c => c.estado === 'vigente' && c.datos.inicio > hoy),
  }
}
export const DIAS_AVISO_FIN = 60
/** Los que terminan en 60 días o ya cumplieron el plazo, el más cercano primero. */
export const porVencer = (contratos: Contrato[], hoy: ISO) =>
  contratos.filter(c => c.estado === 'vigente' && c.datos.fin && c.datos.fin <= sumarDias(hoy, DIAS_AVISO_FIN)).sort((a, b) => a.datos.fin!.localeCompare(b.datos.fin!))

const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const pegado = (s: string) => plano(s).replace(/[^a-z0-9]/g, '')
/** Por nombre, lugar, documento o patente ("ab123" encuentra "AB 123 CD"). */
export function coincide(c: Contrato, lugar: string, q: string): boolean {
  if (plano(`${c.datos.inquilino} ${lugar}`).includes(plano(q.trim()))) return true
  const k = pegado(q)
  return !!k && [c.datos.patente, c.datos.documento].some(x => !!x && pegado(x).includes(k))
}

export interface FormContrato {
  inquilino: string; telefono: string; email: string; documento: string; garante: string; patente: string; recursoId: string
  inicio: string; fin: string; diaPago: number; precio: number; precioDesde: string; expensas: number; cadaMeses: number; indice: string; deposito: number; notas: string
  /** Al cargar un contrato que ya venía: los meses de antes, ¿están pagos? */
  anteriores: '' | 'pagos' | 'debe'
}
/** Los meses de antes de este que ese contrato ya tendría que haber pagado. */
export const mesesAnteriores = (inicio: string, fin: string, hoy: ISO): string[] => {
  const out: string[] = []
  if (!inicio) return out
  for (let p = mesDe(inicio); p < mesDe(hoy) && !(fin && `${p}-01` >= fin) && out.length < 600; p = moverPeriodo(p, 1)) out.push(p)
  return out
}
/** Por qué no se puede guardar, o null. */
export function problemaDeContrato(f: FormContrato, contratos: Contrato[], hoy: ISO, antes?: Contrato): string | null {
  if (!f.inquilino.trim()) return 'Escribí a nombre de quién está.'
  if (!f.recursoId) return 'Elegí qué le alquilás.'
  if (!f.inicio) return 'Elegí desde cuándo.'
  if (f.inicio < '1990') return 'Revisá el año de la fecha de inicio.'
  if (f.fin && f.fin <= f.inicio) return 'La fecha de fin tiene que ser después de la de inicio.'
  if (f.diaPago < 1 || f.diaPago > 28) return 'El día de pago va del 1 al 28.'
  if (f.precio <= 0) return 'Escribí el precio por mes.'
  const afuera = antes ? cobradosAfuera(antes.datos.pagos, f.inicio, f.fin || undefined) : []
  if (afuera.length) return cobradosAfueraTxt(afuera)
  // Al corregir un teléfono no se vuelve a mirar: podría haber quedado otro contrato cargado para después.
  if (!antes || antes.recursoId !== f.recursoId || antes.datos.inicio !== f.inicio || (antes.datos.fin ?? '') !== f.fin) {
    const choque = choqueDeContrato(contratos, { id: antes?.id, recursoId: f.recursoId, inicio: f.inicio, fin: f.fin || undefined }, hoy)
    if (choque) return choqueTxt(choque, hoy)
  }
  if (!antes && mesesAnteriores(f.inicio, f.fin, hoy).length && !f.anteriores) return 'Decinos si los meses anteriores ya están pagos.'
  return null
}
/** El precio se corrige en la ficha solo mientras no haya nada cobrado: después movería meses ya pagos. */
export const precioEditable = (c?: Contrato) => !c || (c.datos.pagos.length === 0 && c.datos.precios.length === 1)
/** Si el contrato pasa a empezar antes, las expensas del comienzo también. */
const expensasDesdeInicio = (d: DatosContrato, inicio: ISO) =>
  d.expensas?.map(e => (e.desde === mesDe(d.inicio) && mesDe(inicio) < e.desde ? { ...e, desde: mesDe(inicio) } : e))
/** Lo que se guarda. `id` arma los de los pagos que se anotan por los meses ya pagos. */
export function datosDeForm(f: FormContrato, hoy: ISO, id: () => string, antes?: Contrato): DatosContrato {
  const txt = (s: string) => s.trim() || undefined
  const d: DatosContrato = {
    ...antes?.datos,
    inquilino: f.inquilino.trim(), telefono: f.telefono.trim(), email: txt(f.email), documento: txt(f.documento), garante: txt(f.garante), patente: txt(f.patente)?.toUpperCase(),
    inicio: f.inicio, fin: f.fin || undefined, diaPago: f.diaPago, cadaMeses: f.cadaMeses, indice: f.indice, deposito: f.deposito, notas: txt(f.notas),
    precios: precioEditable(antes) ? [{ desde: f.precioDesde < mesDe(f.inicio) ? mesDe(f.inicio) : f.precioDesde, monto: f.precio }] : antes!.datos.precios,
    expensas: antes ? expensasDesdeInicio(antes.datos, f.inicio) : f.expensas > 0 ? [{ desde: mesDe(f.inicio), monto: f.expensas }] : undefined,
    pagos: antes?.datos.pagos ?? [],
  }
  if (!antes && f.anteriores === 'pagos') {
    d.pagos = cuotasDe(d, hoy).filter(q => q.periodo < mesDe(hoy)).map(q => ({ id: id(), periodo: q.periodo, monto: q.falta, metodo: 'OTRO' as const, fecha: q.vence }))
  }
  return d
}

// ─── Aumentos ────────────────────────────────────────────────────────────────
/** "8,14" → 8,14. Vacío o mal escrito, null. Puede bajar ("-5"). */
export function leerPorcentaje(s: string): number | null {
  const t = s.trim().replace('%', '').trim().replace(',', '.')
  return /^[+-]?\d{1,4}(\.\d+)?$/.test(t) ? Number(t) : null
}
export const porcentajeTxt = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })} %`
export const variacion = (antes: number, despues: number) => (antes > 0 ? ((despues - antes) / antes) * 100 : 0)
export const conPorcentaje = (antes: number, pct: number) => Math.round(conAjuste(antes, pct))

/** El mes en que le toca, si el contrato llega hasta ahí. */
export function leToca(c: Contrato): string | null {
  const p = proximoAumento(c.datos)
  return p && !(c.datos.fin && `${p}-01` >= c.datos.fin) ? p : null
}
/** Por qué no se le puede cambiar el precio desde ese mes, o null. Lo ya cobrado no se toca. */
export function motivoDeNoAumentar(d: DatosContrato, desde: string): string | null {
  if (desde < mesDe(d.inicio)) return `Empieza en ${periodoTxt(mesDe(d.inicio))}.`
  if (d.fin && `${desde}-01` >= d.fin) return `El contrato termina el ${fechaTxt(d.fin)}.`
  const cobrado = d.pagos.map(p => p.periodo).filter(p => p >= desde).sort().at(-1)
  if (cobrado) return `Ya cobraste ${periodoTxt(cobrado)}. Elegí desde ${periodoTxt(moverPeriodo(cobrado, 1))}.`
  const cargado = d.precios.map(p => p.desde).filter(p => p >= desde).sort().at(-1)
  if (cargado) return `Ya tiene un precio cargado desde ${periodoTxt(cargado)}.`
  return null
}
export const conAumento = (d: DatosContrato, desde: string, monto: number): DatosContrato => ({ ...d, precios: [...d.precios, { desde, monto }].sort((a, b) => a.desde.localeCompare(b.desde)) })
export interface Cambio { desde: string; antes: number; despues: number; ultimo: boolean }
/** Los cambios de precio de un contrato, el más nuevo primero. El precio con el que empezó no es un cambio. */
export function historialDePrecios(d: DatosContrato): Cambio[] {
  const p = [...d.precios].sort((a, b) => a.desde.localeCompare(b.desde))
  return p.slice(1).map((x, i) => ({ desde: x.desde, antes: p[i].monto, despues: x.monto, ultimo: i === p.length - 2 })).reverse()
}
/** El último cambio se puede quitar mientras no se haya cobrado ningún mes con ese precio. */
export const sePuedeQuitar = (d: DatosContrato, x: Cambio) => x.ultimo && !d.pagos.some(p => p.periodo >= x.desde)
export const sinUltimoPrecio = (d: DatosContrato): DatosContrato => ({ ...d, precios: [...d.precios].sort((a, b) => a.desde.localeCompare(b.desde)).slice(0, -1) })
export const precioActual = (d: DatosContrato, hoy: ISO) => precioDelMes(d, mesDe(hoy))

// ─── Expensas ────────────────────────────────────────────────────────────────
/** Las expensas desde un mes, hasta el próximo cambio que ya esté cargado. */
export const conExpensas = (d: DatosContrato, desde: string, monto: number): DatosContrato =>
  ({ ...d, expensas: [...(d.expensas ?? []).filter(e => e.desde !== desde), { desde, monto }].sort((a, b) => a.desde.localeCompare(b.desde)) })
/** Por qué no se pueden cambiar desde ese mes, o null. Ningún mes con algo cobrado puede quedar con otras expensas. */
export function motivoDeNoCambiarExpensas(d: DatosContrato, desde: string, monto: number): string | null {
  if (desde < mesDe(d.inicio)) return `Empieza en ${periodoTxt(mesDe(d.inicio))}.`
  if (d.fin && `${desde}-01` >= d.fin) return `El contrato termina el ${fechaTxt(d.fin)}.`
  const nuevo = conExpensas(d, desde, monto)
  const cobrado = d.pagos.map(p => p.periodo).filter(p => expensasDelMes(d, p) !== expensasDelMes(nuevo, p)).sort().at(-1)
  if (cobrado) return `Ya cobraste ${periodoTxt(cobrado)}. Elegí desde ${periodoTxt(moverPeriodo(cobrado, 1))}.`
  return expensasDelMes(d, desde) === monto ? 'Son las mismas que ya tenés para ese mes.' : null
}

// ─── Lo que se le manda al inquilino ─────────────────────────────────────────
type Quien = Pick<NegocioAlquiler, 'nombre'>
export const mensajeDeuda = (n: Quien, d: DatosContrato, lugar: string, cuotas: Cuota[]) =>
  `Hola ${d.inquilino}, te escribo de ${n.nombre} por ${lugar}. Te recuerdo que ${cuotas.length === 1 ? 'está pendiente' : 'están pendientes'} ${enLista(cuotas.map(q => periodoTxt(q.periodo)))}: ${pesos(cuotas.reduce((s, q) => s + q.falta, 0))}${cuotas.length === 1 ? '' : ' en total'}. Si ya lo pagaste, mandame el comprobante. ¡Gracias!`
export const mensajeAumento = (n: Quien, d: DatosContrato, lugar: string, x: { desde: string; antes: number; despues: number }) =>
  `Hola ${d.inquilino}, te escribo de ${n.nombre} por ${lugar}. Desde ${periodoTxt(x.desde)} el alquiler pasa de ${pesos(x.antes)} a ${pesos(x.despues)} por mes (${porcentajeTxt(variacion(x.antes, x.despues))})${expensasDelMes(d, x.desde) ? `, más ${pesos(expensasDelMes(d, x.desde))} de expensas` : ''}. Cualquier duda, escribime.`

/** Lo que dice el recibo de un pago. Lo que falta es lo que faltaba después de ese pago, no lo de hoy. */
export function filasDeRecibo(d: DatosContrato, lugar: string, pagoId: string): [string, string][] {
  const i = d.pagos.findIndex(p => p.id === pagoId)
  const p = d.pagos[i]
  if (!p) return []
  const total = precioDelMes(d, p.periodo) + expensasDelMes(d, p.periodo)
  const falta = Math.max(0, total - d.pagos.slice(0, i + 1).filter(x => x.periodo === p.periodo).reduce((s, x) => s + x.monto, 0))
  return [
    ['Recibí de', d.inquilino], ...(d.documento ? [['Documento o CUIT', d.documento] as [string, string]] : []),
    ['Por', `Alquiler de ${lugar}, ${periodoTxt(p.periodo)}`], ['Monto', pesos(p.monto)],
    ['Cómo pagó', METODOS_DE_PAGO.find(m => m.id === p.metodo)?.label ?? 'Otro'], ['Fecha', fechaTxt(p.fecha)],
    ['De ese mes', falta > 0 ? `Faltan ${pesos(falta)}` : 'Queda pagado entero'],
  ]
}
export const NO_ES_FACTURA = 'Es un recibo de pago. No es una factura.'
export const reciboTexto = (n: Quien, filas: [string, string][]) => [`Recibo de ${n.nombre}`, ...filas.map(([k, v]) => `${k}: ${v}`), NO_ES_FACTURA].join('\n')
export const escaparHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
export function reciboHtml(n: Pick<NegocioAlquiler, 'nombre' | 'direccion' | 'telefono'>, filas: [string, string][]): string {
  const e = escaparHtml
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Recibo · ${e(n.nombre)}</title><style>
body { font-family: system-ui, sans-serif; max-width: 640px; margin: 32px auto; padding: 0 20px; line-height: 1.5 } h1 { font-size: 22px; margin: 0 } p { margin: 4px 0 }
table { width: 100%; border-collapse: collapse; margin: 24px 0 } th, td { text-align: left; vertical-align: top; padding: 10px 0; border-bottom: 1px solid; overflow-wrap: anywhere } th { width: 38%; font-weight: 600 }
.firma { margin-top: 64px; width: 240px; border-top: 1px solid; padding-top: 6px }</style></head><body>
<h1>Recibo de alquiler</h1><p>${e(n.nombre)}</p><p>${[n.direccion, n.telefono].filter(Boolean).map(e).join(' · ')}</p>
<table><tbody>${filas.map(([k, v]) => `<tr><th scope="row">${e(k)}</th><td>${e(v)}</td></tr>`).join('')}</tbody></table>
<p class="firma">Firma y aclaración</p><p>${NO_ES_FACTURA}</p></body></html>`
}

// ─── Arreglos ────────────────────────────────────────────────────────────────
export const conceptoDeArreglo = (titulo: string) => `Arreglo: ${titulo}`
/** El gasto que ya se anotó por un arreglo. Si no dice de cuál es: mismo concepto, mismo lugar y no antes de que se avisara. */
export const gastoDeArreglo = (gastos: Registro<'gasto'>[], a: Registro<'arreglo'>): Registro<'gasto'> | undefined =>
  gastos.find(g => g.datos.arregloId === a.id) ?? gastos.find(g => !g.datos.arregloId && g.datos.concepto === conceptoDeArreglo(a.datos.titulo) && g.recursoId === a.recursoId && (g.fecha ?? '') >= (a.fecha ?? ''))
