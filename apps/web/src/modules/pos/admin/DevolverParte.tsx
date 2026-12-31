// Devolver una parte: de una venta, a quien compró; o de una compra, al proveedor.
import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { FilaSwitch, Modal, Nota, Segmentado } from '@/design-system/reservas/piezas'
import { posApi, type Entrada } from '../datos/api'
import { fiadoSinDevolver, importeDeVuelta, queda, sinDevolver, type RenglonDeVenta } from '../datos/devolucion'
import { UNIDADES, alGramo, enTexto, stockEnTexto } from '../datos/medida'
import { nuevoId } from '../datos/motor'
import { MEDIOS, aCentavos, aPesos, leerImporte, nombreMedio, paraCampo, pesos, sumar } from '../datos/plata'
import type { Metodo, Venta } from '../datos/tipos'
import { Importe } from './Importe'
import { leerCantidad, useGuardar } from './Mercaderia'
import { usePos } from './usePos'

const nombreDe = (r: RenglonDeVenta) => [r.nombre, r.detalle, r.medida && enTexto(r.medida)].filter(Boolean).join(' ')

export function DevolverParte({ venta, onCerrar, onListo }: { venta: Venta; onCerrar: () => void; onListo: () => void }) {
  const { avisar, estado } = usePos()
  const [id] = useState(nuevoId)
  const renglones = venta.renglones.filter(r => r.id && queda(r) > 0)
  // Con una sola cosa para devolver no hay nada que elegir.
  const [vuelven, setVuelven] = useState<Record<string, number>>(() => (renglones.length === 1 && queda(renglones[0]) === 1 ? { [renglones[0].id!]: 1 } : {}))
  const [escrito, setEscrito] = useState<string | null>(null)
  const [metodo, setMetodo] = useState<Metodo>(venta.pagos[0]?.metodo ?? 'CASH')
  const [repone, setRepone] = useState(true)
  const { guardando, error, setError, guardar } = useGuardar()
  const elegidos = renglones.filter(r => vuelven[r.id!] > 0)
  const tope = sinDevolver(venta)
  const sugerido = Math.min(tope, sumar(...elegidos.map(r => importeDeVuelta(r, vuelven[r.id!]))))
  const monto = escrito === null ? sugerido : leerImporte(escrito) ?? (escrito.trim() === '0' ? 0 : null)
  const deLoFiado = Math.min(fiadoSinDevolver(venta), monto ?? 0)
  const enMano = sumar(monto ?? 0, -deLoFiado)
  const todo = renglones.every(r => vuelven[r.id!] === queda(r)) && !venta.devoluciones?.length
  const poner = (r: RenglonDeVenta, n: number) => { setVuelven(v => ({ ...v, [r.id!]: n })); setEscrito(null); setError('') }
  const enviar = async () => {
    if (!elegidos.length) { setError('Elegí qué devuelve.'); return }
    if (monto === null) { setError('Escribí cuánto le devolvés, en números.'); return }
    if (monto > tope) { setError(`De esta venta quedan ${pesos(tope)} sin devolver.`); return }
    if (await guardar(() => posApi.devolverParte(venta.id, { id, renglones: elegidos.map(r => ({ itemId: r.id!, cantidad: vuelven[r.id!] })), monto, metodo, repone, puesto: estado.puesto }))) {
      avisar('Devolución anotada', enMano > 0 ? `Devolvele ${pesos(enMano)} ${metodo === 'CASH' ? 'en efectivo' : `por ${nombreMedio(metodo)}`}.` : undefined)
      onListo()
    }
  }
  return (
    <Modal titulo="¿Qué devuelve?" encima onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={500} pie={<>
      <button type="button" className="rv-btn" onClick={onCerrar}>Volver</button>
      <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando || !elegidos.length}>{guardando ? 'Guardando…' : monto ? `Devolver ${pesos(monto)}` : 'Devolver'}</button>
    </>}>
      <div className="pos-pila">
        <div className="rv-lista">
          {renglones.map(r => {
            const n = vuelven[r.id!] ?? 0
            return (
              <div key={r.id} className="pos-devuelve" data-si={n > 0 || undefined}>
                <span><b>{nombreDe(r)}</b><small className="pos-n">{n > 0 ? pesos(importeDeVuelta(r, n)) : r.medida ? pesos(r.vale ?? 0) : `${queda(r) === 1 ? 'Llevó 1' : `Quedan ${queda(r)}`} · ${pesos(importeDeVuelta(r, 1))} c/u`}</small></span>
                {queda(r) === 1
                  ? <button type="button" className="rv-chip" aria-pressed={n > 0} aria-label={`Devuelve ${nombreDe(r)}`} onClick={() => poner(r, n ? 0 : 1)}>Devuelve</button>
                  : <span className="pos-cant">
                    <button type="button" aria-label={`Uno menos de ${nombreDe(r)}`} disabled={!n} onClick={() => poner(r, n - 1)}><Minus size={17} /></button>
                    <output className="pos-n" aria-label={`Cuántos devuelve de ${nombreDe(r)}`}>{n}</output>
                    <button type="button" aria-label={`Uno más de ${nombreDe(r)}`} disabled={n >= queda(r)} onClick={() => poner(r, n + 1)}><Plus size={17} /></button>
                  </span>}
              </div>
            )
          })}
        </div>
        {elegidos.length > 0 && <>
          {todo && (venta.cobros?.length ?? 0) > 0 && <Nota tono="aviso">Devuelve todo. Con «Anular venta», lo que pagó con el QR o el posnet se devuelve desde acá.</Nota>}
          <Importe grande={false} label="Cuánto le devolvés" value={escrito ?? paraCampo(sugerido)} onChange={v => { setEscrito(v); setError('') }} ayuda="Lo que pagó por eso, con los descuentos que tuvo. Lo podés cambiar." />
          {deLoFiado > 0 && <p className="rv-bajada" style={{ margin: 0 }}>{enMano > 0 ? `${pesos(deLoFiado)} se descuentan` : 'Se descuenta'} de lo que debe {venta.cliente?.nombre ?? 'el cliente'}{enMano > 0 ? ` y ${pesos(enMano)} se los devolvés.` : '. No le das plata.'}</p>}
          {enMano > 0 && <div className="rv-campo"><span className="pos-rotulo">Cómo se los devolvés</span>
            <div className="pos-opciones" role="group" aria-label="Cómo se los devolvés">{MEDIOS.map(m => <button key={m.id} type="button" className="rv-btn" aria-pressed={metodo === m.id} onClick={() => setMetodo(m.id)}>{m.nombre}</button>)}</div>
            <span className="rv-muted" style={{ fontSize: 13 }}>{metodo === 'CASH' ? 'Se descuenta de la caja abierta.' : 'Acá queda anotado. La plata devolvela por ese medio.'}</span></div>}
          <FilaSwitch titulo="Vuelve al stock" ayuda={repone ? 'Se puede volver a vender.' : 'Está roto o vencido: queda anotado como merma.'} on={repone} onChange={setRepone} />
        </>}
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}

/** Mercadería de una compra que vuelve al proveedor. */
export function DevolverCompra({ entrada: e, onCerrar, onListo }: { entrada: Entrada; onCerrar: () => void; onListo: () => void }) {
  const { avisar } = usePos()
  const [cantidades, setCantidades] = useState<Record<string, string>>({})
  const [reembolso, setReembolso] = useState(false)
  const { guardando, error, setError, guardar } = useGuardar()
  const renglones = e.renglones.map(r => ({ ...r, quedan: alGramo(r.cantidad - (r.devuelta ?? 0)) })).filter(r => r.quedan > 0)
  const leidos = renglones.map(r => ({ r, texto: cantidades[r.varianteId]?.trim() ?? '', cantidad: leerCantidad(cantidades[r.varianteId] ?? '', r.unidad) }))
  const valor = sumar(...leidos.map(({ r, cantidad }) => aPesos(Math.round(aCentavos(r.costo) * (cantidad ?? 0)))))
  const debe = Math.max(0, sumar(e.total, -(e.devuelto ?? 0), -e.pagado))
  const sobra = Math.max(0, sumar(valor, -debe))
  const enviar = async () => {
    const van = leidos.filter(x => x.texto)
    if (!van.length) { setError('Poné cuánto le devolvés de algún producto.'); return }
    const mal = van.find(x => !x.cantidad || x.cantidad > x.r.quedan)
    if (mal) { setError(mal.cantidad ? `De ${mal.r.nombre} quedan ${stockEnTexto(mal.r.quedan, mal.r.unidad)} de esta compra.` : `Revisá la cantidad de ${mal.r.nombre}.`); return }
    if (await guardar(() => posApi.devolverCompra(e.id, { renglones: van.map(x => ({ varianteId: x.r.varianteId, cantidad: x.cantidad! })), reembolso }))) { avisar('Devolución anotada', `${pesos(valor)}. Ya salió del stock.`); onListo() }
  }
  return (
    <Modal titulo={e.proveedor ? `Devolverle a ${e.proveedor}` : 'Devolver al proveedor'} encima onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={480} pie={<>
      <button type="button" className="rv-btn" onClick={onCerrar}>Volver</button>
      <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : valor > 0 ? `Devolver ${pesos(valor)}` : 'Devolver'}</button>
    </>}>
      <div className="pos-pila">
        <div>
          {renglones.map(r => (
            <label key={r.varianteId} className="pos-precio"><span><b>{r.nombre}</b><small>{r.devuelta ? 'Quedan' : 'Compraste'} {stockEnTexto(r.quedan, r.unidad)} a {pesos(r.costo)}</small></span>
              <input className="rv-input" aria-label={`Cuánto devolvés de ${r.nombre}${r.unidad ? `, en ${UNIDADES[r.unidad].nombre}s` : ''}`} inputMode={r.unidad ? 'decimal' : 'numeric'} placeholder="0" maxLength={8} autoComplete="off" value={cantidades[r.varianteId] ?? ''}
                onChange={x => { const v = x.target.value.replace(r.unidad ? /[^\d.,]/g : /\D/g, ''); setCantidades(c => ({ ...c, [r.varianteId]: v })); setError('') }} /></label>
          ))}
        </div>
        {valor > 0 && valor > sobra && <p className="rv-bajada" style={{ margin: 0 }}>{pesos(sumar(valor, -sobra))} se descuentan de lo que le debés de esta compra.</p>}
        {sobra > 0 && (e.proveedor ? <div className="rv-campo"><span className="pos-rotulo">Ya le pagaste {pesos(sobra)}. ¿Qué hace con eso?</span>
          <Segmentado label="Qué hace con lo que ya le pagaste" valor={reembolso ? 'plata' : 'favor'} onChange={v => setReembolso(v === 'plata')} lleno opciones={[{ id: 'favor', label: 'Queda a favor' }, { id: 'plata', label: 'Me devolvió la plata' }]} />
          <span className="rv-muted" style={{ fontSize: 13 }}>{reembolso ? 'Si entró al cajón, anotalo también en Caja.' : 'Se descuenta de lo que le debas de otras compras.'}</span></div>
          : <p className="rv-bajada" style={{ margin: 0 }}>Te tienen que devolver {pesos(sobra)}. Si entran al cajón, anotalo en Caja.</p>)}
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}
