import { svgDeBarras } from './barras'
import { UNIDADES } from './medida'
import { pesos } from './plata'
import { nombreCompleto } from './producto'
import type { Producto } from './tipos'

// Etiquetas de precio para la góndola o la prenda. En hoja A4 (común o autoadhesiva, de a tres por fila) con cualquier
// impresora, o de a una en el rollo de la impresora de tickets.

export type Papel = 'a4' | 'rollo'
export interface Etiqueta { producto: Producto; copias: number }

const e = (t: string) => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
function una(p: Producto): string {
  const barras = p.codigo ? svgDeBarras(p.codigo) : null
  return `<div class="e"><b>${e(nombreCompleto(p))}</b><strong>${e(pesos(p.precio))}${p.unidad ? `<i>/${UNIDADES[p.unidad].corto}</i>` : ''}</strong>${barras ? `<div class="b">${barras}<span>${e(p.codigo!)}</span></div>` : ''}</div>`
}

export function htmlDeEtiquetas(etiquetas: Etiqueta[], papel: Papel, anchoTicket = 80): string {
  const rollo = papel === 'rollo'
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas de precio</title><style>
@page{${rollo ? `size:${anchoTicket}mm auto;margin:0` : 'size:A4;margin:8mm'}}
*{box-sizing:border-box}
html{background:#fff}
body{margin:0;color:#000;font:13px/1.25 system-ui,"Segoe UI",Arial,sans-serif;${rollo ? `width:${anchoTicket === 58 ? 48 : 72}mm;margin:0 auto` : 'display:grid;grid-template-columns:repeat(3,1fr);gap:0'}}
.e{display:grid;grid-template-rows:auto 1fr auto;gap:2mm;padding:4mm;break-inside:avoid;${rollo ? 'border-bottom:1px dashed #000' : 'min-height:38mm;border:1px dashed #bbb'}}
b{font-weight:600;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
strong{font-size:26px;letter-spacing:-.02em;align-self:center}i{font-style:normal;font-size:.5em;font-weight:500}
.b{display:grid;gap:1mm;font:10px/1 ui-monospace,Consolas,monospace;text-align:center}.b svg{width:100%;max-width:44mm;height:10mm;margin:0 auto;display:block}
</style></head><body>${etiquetas.flatMap(x => Array.from({ length: x.copias }, () => una(x.producto))).join('')}</body></html>`
}
