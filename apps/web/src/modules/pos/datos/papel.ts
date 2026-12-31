import type { Caja, ConfigPos, Devuelto, Metodo, Negocio, PorMedio, RenglonVendido } from './tipos'
import { enTexto } from './medida'
import { nombreMedio, pesos, sumar } from './plata'
import type { PromoHecha } from './promos'
import { totalRenglon } from './ticket'

export interface DatosDelPapel {
  numero: number | null
  fecha: string
  vendedor: string | null
  cliente: string | null
  renglones: RenglonVendido[]
  promos?: PromoHecha[]
  cupon?: { codigo: string; monto: number } | null
  descuento: number
  total: number
  pagos: PorMedio[]
  fiado: number
  recibido: number | null
  /** Lo que debe el cliente después de esta venta, si se llevó algo fiado. */
  saldo?: number | null
  anulada?: boolean
  sena?: number
  cambio?: number
  devueltos?: Devuelto[]
  /** Si no es una venta: "Presupuesto" o "Encargo", con sus datos al pie. */
  titulo?: string
  pie?: [string, string][]
}

export const vueltoDe = (d: Pick<DatosDelPapel, 'pagos' | 'recibido'>): number => {
  const efectivo = sumar(...d.pagos.filter(p => p.metodo === ('CASH' satisfies Metodo)).map(p => p.monto))
  return d.recibido === null ? 0 : Math.max(0, sumar(d.recibido, -efectivo))
}

const e = (t: string) => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const fila = (a: string, b: string, clase = '') => `<div class="f ${clase}"><span>${e(a)}</span><span>${e(b)}</span></div>`

const cssDelPapel = (angosto: boolean) => `@page{size:${angosto ? 58 : 80}mm auto;margin:0}
*{box-sizing:border-box}
html{background:#fff}
body{margin:0 auto;padding:12px 10px 16px;width:100%;max-width:${angosto ? 48 : 72}mm;color:#000;font:${angosto ? 11 : 12.5}px/1.45 ui-monospace,Consolas,"Courier New",monospace}
@media print{body{padding:2mm 0 8mm}}
h1{margin:0;font-size:1.35em;text-align:center;overflow-wrap:anywhere}
p{margin:0;text-align:center;overflow-wrap:anywhere}
hr{border:0;border-top:1px dashed #000;margin:7px 0}
.f{display:flex;justify-content:space-between;gap:8px}.f span:first-child{min-width:0;overflow-wrap:anywhere}.f span:last-child{white-space:nowrap}
.t{font-size:1.4em;font-weight:700}.s{padding-left:1.2em}`

/**
 * El ticket como una página suelta: lo mismo que se ve es lo que se imprime. Va con la impresora de tickets instalada en
 * la computadora (la que sea), por la ventana de imprimir del navegador. Un renglón por producto y sin colores: esas
 * impresoras solo tienen negro. El papel de 58 mm imprime 48 y el de 80, 72.
 */
export function htmlDelPapel(d: DatosDelPapel, negocio: Negocio, config: ConfigPos): string {
  const angosto = config.anchoTicket === 58
  const cuando = new Date(d.fecha).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  const vuelto = vueltoDe(d)
  const promos = d.promos ?? []
  const devueltos = d.devueltos ?? []
  const datos = [negocio.direccion, negocio.telefono, negocio.cuit && `CUIT ${negocio.cuit}`].filter((x): x is string => !!x)
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${d.titulo ?? 'Ticket'}${d.numero ? ` ${d.numero}` : ''}</title><style>
${cssDelPapel(angosto)}
</style></head><body>
<h1>${e(negocio.nombre)}</h1>${datos.map(x => `<p>${e(x)}</p>`).join('')}
<hr>
${d.titulo ? `<p><b>${e(d.titulo.toUpperCase())}</b></p>` : ''}${fila(cuando, d.titulo ? '' : d.numero ? `Nº ${d.numero}` : 'Sin número')}
${d.vendedor ? fila('Atendió', d.vendedor) : ''}${d.cliente ? fila('Cliente', d.cliente) : ''}
${d.anulada ? '<p><b>VENTA ANULADA</b></p>' : ''}
<hr>
${d.renglones.map(r => fila(`${r.nombre}${r.detalle ? ` ${r.detalle}` : ''}`, pesos(totalRenglon(r))) + (r.medida ? `<div class="s">${e(`${enTexto(r.medida)} x ${pesos(r.medida.precio)}`)}</div>` : r.cantidad > 1 ? `<div class="s">${r.cantidad} x ${e(pesos(r.precio))}</div>` : '') + (r.serie ? `<div class="s">Serie ${e(r.serie)}</div>` : '')).join('')}
${devueltos.length ? `${d.renglones.length ? '<hr>' : ''}<p>Devolvió</p>${devueltos.map(x => fila(`${x.cantidad > 1 ? `${x.cantidad} ` : ''}${x.nombre}${x.detalle ? ` ${x.detalle}` : ''}`, pesos(-totalRenglon(x)))).join('')}` : ''}
<hr>
${d.descuento > 0 || d.cupon || promos.length ? fila('Subtotal', pesos(sumar(d.total, d.descuento, d.cupon?.monto ?? 0, ...promos.map(p => p.monto)))) : ''}
${promos.map(p => fila(p.nombre, pesos(-p.monto))).join('')}${d.descuento > 0 ? fila('Descuento', pesos(-d.descuento)) : ''}${d.cupon ? fila(`Cupón ${d.cupon.codigo}`, pesos(-d.cupon.monto)) : ''}
${fila('TOTAL', pesos(d.total), 't')}
<hr>
${d.cambio ? fila('Con lo que devolvió', pesos(d.cambio)) : ''}${d.sena ? fila('Seña que ya pagó', pesos(d.sena)) : ''}${(d.pie ?? []).map(([a, b]) => fila(a, b)).join('')}${d.pagos.map(p => fila(nombreMedio(p.metodo), pesos(p.metodo === 'CASH' && vuelto > 0 && d.recibido !== null ? d.recibido : p.monto))).join('')}
${vuelto > 0 ? fila('Vuelto', pesos(vuelto)) : ''}
${d.fiado > 0 ? fila('Queda fiado', pesos(d.fiado)) : ''}${d.saldo != null ? fila('Debe en total', pesos(d.saldo)) : ''}
<hr>
${config.leyendaTicket ? `<p>${e(config.leyendaTicket).replace(/\n/g, '<br>')}</p>` : ''}
<p>No válido como factura</p>
</body></html>`
}

/** El mismo ticket en texto, para mandarlo por WhatsApp. */
export function textoDelPapel(d: DatosDelPapel, negocio: Negocio): string {
  const vuelto = vueltoDe(d)
  const cuando = new Date(d.fecha).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  const menos: [string, number][] = [...(d.promos ?? []).map((p): [string, number] => [p.nombre, p.monto]), ['Descuento', d.descuento], [`Cupón ${d.cupon?.codigo ?? ''}`, d.cupon?.monto ?? 0], ['Con lo que devolvió', d.cambio ?? 0], ['Seña que ya pagó', d.sena ?? 0]]
  return [
    `*${negocio.nombre}*`, [cuando, d.numero && `Nº ${d.numero}`].filter(Boolean).join(' · '), '',
    ...d.renglones.map(r => `${r.medida ? `${enTexto(r.medida)} de ` : r.cantidad > 1 ? `${r.cantidad} x ` : ''}${[r.nombre, r.detalle].filter(Boolean).join(' ')}: ${pesos(totalRenglon(r))}`), '',
    ...menos.filter(([, m]) => m > 0).map(([que, m]) => `${que}: ${pesos(-m)}`),
    `*Total: ${pesos(d.total)}*`,
    ...(vuelto > 0 ? [`Vuelto: ${pesos(vuelto)}`] : []), ...(d.fiado > 0 ? [`Queda fiado: ${pesos(d.fiado)}`] : []), ...(d.saldo != null ? [`Debe en total: ${pesos(d.saldo)}`] : []),
    '', 'No válido como factura',
  ].join('\n')
}

/** De dónde sale lo que tenía que haber en el cajón, para la pantalla y para el papel. */
export const cuentaDelCajon = (c: Caja): [string, number][] => ([
  ['Con lo que abrió', c.montoInicial], ['Ventas en efectivo', c.efectivoVentas], ['Pagos de fiado en efectivo', c.efectivoFiado], ['Señas en efectivo', c.efectivoSenas ?? 0],
  ['Entró', c.ingresos], ['Salió', -c.retiros], ['Devuelto por ventas anuladas', -c.devueltoEfectivo],
] satisfies [string, number][]).filter(([, n], i) => i < 2 || n !== 0)

/** El cierre de una caja, para guardarlo impreso. Sale por la misma impresora que los tickets. */
export function htmlDelCierre(c: Caja, nombre: string, negocio: Negocio, config: ConfigPos): string {
  const dia = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
  const d = c.diferencia ?? 0
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cierre de caja</title><style>
${cssDelPapel(config.anchoTicket === 58)}
</style></head><body>
<h1>${e(negocio.nombre)}</h1><p>Cierre de ${e(nombre)}</p>
<hr>
${fila('Abrió', `${dia(c.abiertaEn)}`)}${c.abiertaPor ? fila('', c.abiertaPor) : ''}${c.cerradaEn ? fila('Cerró', dia(c.cerradaEn)) : ''}${c.cerradaPor ? fila('', c.cerradaPor) : ''}
<hr>
${fila(`Ventas: ${c.ventas.cantidad}`, pesos(c.ventas.total))}
${c.porMedio.filter(p => p.monto !== 0).map(p => fila(nombreMedio(p.metodo), pesos(p.monto))).join('')}${c.ventas.fiado > 0 ? fila('Quedó fiado', pesos(c.ventas.fiado)) : ''}
<hr>
${cuentaDelCajon(c).map(([t, n]) => fila(t, pesos(n))).join('')}
${fila('Tenía que haber', pesos(c.esperado))}${c.contado !== null ? fila('Se contó', pesos(c.contado)) : ''}
${fila(d === 0 ? 'Cierra justo' : d > 0 ? 'Sobran' : 'Faltan', d === 0 ? '' : pesos(Math.abs(d)), 't')}
${c.nota ? `<hr><p>${e(c.nota)}</p>` : ''}
</body></html>`
}
