// Las cuentas y los textos de un presupuesto. Puro: lo prueban las pruebas y lo
// dibuja Presupuestos.tsx.
import { fechaCorta, fechaLarga, partes, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { unidadPorId, type NegocioAlquiler } from '../../datos'
import type { DatosDe, EstadoDe, Registro } from '../../datos/registros'
import { esc } from './hojaComun'

export type DatosPresupuesto = DatosDe['presupuesto']
export type ItemPresupuesto = DatosPresupuesto['items'][number]
export type EstadoPresupuesto = EstadoDe<'presupuesto'>

export const totalPresupuesto = (items: Pick<ItemPresupuesto, 'cantidad' | 'precio'>[]) => items.reduce((s, i) => s + i.cantidad * i.precio, 0)
/** Venció si pasó el día y todavía nadie contestó: uno aceptado o perdido ya no vence. */
export const estaVencido = (p: Registro<'presupuesto'>, hoy: ISO) => (p.estado === 'consulta' || p.estado === 'enviado') && !!p.datos.vence && p.datos.vence < hoy
/** Los subrubros que le venden a empresas: se pide la empresa y el CUIT. */
export const esDeEmpresas = (rubro: string) => rubro === 'auditorio' || rubro === 'sala-reuniones'

/** Lo que el negocio ya tiene con precio: paquetes o precios de lo que alquila (de uno, si se eligió) y los extras. */
export function preciosDelNegocio(n: NegocioAlquiler, unidadId?: string): { concepto: string; precio: number }[] {
  const es = (id: string) => !unidadId || id === unidadId
  return [
    ...n.salones.filter(s => es(s.id)).flatMap(s => s.paquetes.map(p => ({ concepto: `${s.nombre} · ${p.nombre}`, precio: p.precio }))),
    ...n.unidades.filter(u => es(u.id)).map(u => ({ concepto: `${u.nombre}, por hora`, precio: u.tarifaHora })),
    ...n.propiedades.filter(p => es(p.id)).map(p => (p.modalidad === 'mes' && p.mensual ? { concepto: `${p.nombre}, por mes`, precio: p.mensual.precioMes } : { concepto: `${p.nombre}, por noche`, precio: p.tarifa.precioNoche })),
    ...n.extras.map(e => ({ concepto: e.nombre, precio: e.precio })),
  ].filter(x => x.precio > 0)
}

export function motivoDelPresupuesto(d: DatosPresupuesto, rubro: string): string | null {
  if (!d.clienteNombre.trim()) return 'Escribí quién pide el presupuesto.'
  if (esDeEmpresas(rubro) && !d.empresa?.trim()) return 'Escribí la empresa.'
  if (d.cuit?.trim() && d.cuit.replace(/\D/g, '').length !== 11) return 'El CUIT tiene 11 números.'
  if (!d.evento.trim()) return 'Escribí para qué es.'
  if (d.items.some(i => !i.concepto.trim())) return 'Hay un renglón sin nombre.'
  return null
}
/** Para mandarlo o darlo por aceptado tiene que tener un precio. */
export const motivoDePasar = (p: Registro<'presupuesto'>, a: EstadoPresupuesto): string | null =>
  (a === 'enviado' || a === 'aceptado') && totalPresupuesto(p.datos.items) <= 0 ? 'Primero ponele precio: todavía no tiene ningún renglón.' : null

const conAnio = (f: ISO) => `${fechaLarga(f)} de ${partes(f).anio}`
export function mensajePresupuesto(n: NegocioAlquiler, p: Registro<'presupuesto'>): string {
  const d = p.datos
  const unidad = p.recursoId ? unidadPorId(n, p.recursoId)?.nombre : undefined
  return [
    `Hola ${d.clienteNombre.split(' ')[0]}, te paso el presupuesto de ${n.nombre} para ${d.evento}${p.fecha ? `, ${fechaLarga(p.fecha).toLowerCase()}` : ''}${unidad ? `, en ${unidad}` : ''}${d.invitados ? ` (${d.invitados} personas)` : ''}:`,
    '', ...d.items.map(i => `• ${i.cantidad > 1 ? `${i.cantidad} × ` : ''}${i.concepto}: ${pesos(i.cantidad * i.precio)}`), '', `Total: ${pesos(totalPresupuesto(d.items))}`,
    ...(d.vence ? [`Vale hasta el ${fechaCorta(d.vence)}.`] : []), ...(d.notas?.trim() ? ['', d.notas.trim()] : []),
  ].join('\n')
}
/** El presupuesto como HTML para imprimir. Todo lo escrito pasa por `esc`. */
export function presupuestoParaImprimir(n: NegocioAlquiler, p: Registro<'presupuesto'>, hoy: ISO): string {
  const d = p.datos
  const unidad = p.recursoId ? unidadPorId(n, p.recursoId)?.nombre : undefined
  const linea = (k: string, v?: string | number) => (v ? `<p><b>${k}:</b> ${esc(v)}</p>` : '')
  return `<h1>${esc(n.nombre)}</h1><p class="gris">${esc([n.direccion, n.ciudad, n.telefono].filter(Boolean).join(' · '))}</p>`
    + `<section><h2>Presupuesto</h2>${linea('Fecha', conAnio(hoy))}${linea('Para', d.clienteNombre)}${linea('Empresa', d.empresa)}${linea('CUIT', d.cuit)}${linea('Motivo', d.evento)}${linea('Día', p.fecha && conAnio(p.fecha))}${linea('Lugar', unidad)}${linea('Personas', d.invitados)}</section>`
    + `<table><thead><tr><th>Detalle</th><th class="num">Cantidad</th><th class="num">Precio</th><th class="num">Subtotal</th></tr></thead><tbody>${d.items.map(i => `<tr><td>${esc(i.concepto)}</td><td class="num">${esc(i.cantidad)}</td><td class="num">${esc(pesos(i.precio))}</td><td class="num">${esc(pesos(i.cantidad * i.precio))}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${esc(pesos(totalPresupuesto(d.items)))}</td></tr></tfoot></table>`
    + `${d.vence ? `<p>Vale hasta el ${esc(conAnio(d.vence))}.</p>` : ''}${d.notas?.trim() ? `<p class="pre">${esc(d.notas.trim())}</p>` : ''}<p class="gris">Este presupuesto no es una factura ni reserva la fecha.</p>`
}
