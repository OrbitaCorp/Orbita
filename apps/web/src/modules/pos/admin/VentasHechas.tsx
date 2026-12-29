import { useEffect, useRef, useState } from 'react'
import { Chip, Encabezado, Modal, Nota, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi } from '../datos/api'
import { pendientes } from '../datos/motor'
import { enTexto } from '../datos/medida'
import { nombreMedio, pesos } from '../datos/plata'
import { nombreCompleto } from '../datos/producto'
import type { Venta, VentasDelDia } from '../datos/tipos'
import { FacturaVenta } from './Facturas'
import { Papel, type PapelRef } from './Papel'
import { usePos } from './usePos'

const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** Lo que hay que mirar de una venta que entró igual (la API no rechaza una venta ya hecha). */
const AVISOS: Record<string, string> = {
  stock: 'Se vendió más de lo que había en stock', precio: 'Se cobró con un precio distinto del actual', descuento: 'Tiene un descuento de alguien sin permiso para hacerlo',
  caja: 'Se vendió sin caja abierta', producto: 'Tiene un producto que ya no está cargado', limite: 'El cliente pasó su límite de fiado',
  promo: 'Descontó más de lo que dan las promociones cargadas ahora', sena: 'Usó una seña que no coincide con la del encargo',
}
const comoPago = (v: Venta) => [...v.pagos.map(p => nombreMedio(p.metodo)), ...(v.fiado > 0 ? ['Fiado'] : []), ...(v.sena ? ['Seña'] : []), ...(v.cambio ? ['Cambio'] : [])].join(' + ')

export default function Ventas() {
  const { estado } = usePos()
  const [escrito, setEscrito] = useState('')
  const [buscado, setBuscado] = useState('')
  const [fecha, setFecha] = useState(hoy)
  const [pagina, setPagina] = useState(1)
  const [vuelta, setVuelta] = useState(0)
  const [dia, setDia] = useState<{ de: string; d: VentasDelDia } | { de: string; error: string } | null>(null)
  const [abierta, setAbierta] = useState<Venta | null>(null)
  const sinMandar = pendientes(estado.cola).filter(x => x.op.tipo === 'venta').length
  const pedido = `${fecha}:${pagina}:${buscado}`
  const buscar = (q: string) => { setBuscado(q.trim()); setPagina(1) }
  useEffect(() => {
    let vigente = true
    posApi.ventas(fecha, pagina, buscado).then(d => { if (vigente) setDia({ de: pedido, d }) }, (e: Error) => { if (vigente) setDia({ de: pedido, error: e.message }) })
    return () => { vigente = false }
  }, [fecha, pagina, buscado, pedido, vuelta, sinMandar])
  const actual = dia?.de === pedido ? dia : null
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Ventas" acciones={!buscado && <input type="date" className="rv-input" style={{ width: 'auto' }} aria-label="Día" value={fecha} max={hoy()} onChange={e => { if (e.target.value) { setFecha(e.target.value); setPagina(1) } }} />} />
      <div className="rv-pila">
        <form role="search" className="pos-buscar" onSubmit={e => { e.preventDefault(); buscar(escrito) }}>
          <input type="search" className="rv-input" aria-label="Buscar una venta" placeholder="Número de venta, cliente, producto o número de serie" maxLength={60} value={escrito} onChange={e => { setEscrito(e.target.value); if (!e.target.value) buscar('') }} />
          <button type="submit" className="rv-btn">Buscar</button>
        </form>
        {sinMandar > 0 && <Nota tono="aviso">{sinMandar === 1 ? 'Hay una venta guardada en este dispositivo que todavía no se mandó.' : `Hay ${sinMandar} ventas guardadas en este dispositivo que todavía no se mandaron.`} Aparecen acá cuando vuelva internet.</Nota>}
        {!actual ? <Cargando texto="Buscando las ventas…" forma="pagina" /> : 'error' in actual ? <Vacio titulo="No pudimos traer las ventas" texto={actual.error} accion={<button type="button" className="rv-btn" onClick={() => setVuelta(v => v + 1)}>Probar de nuevo</button>} /> : !actual.d.ventas.length ? <Vacio titulo={buscado ? 'Ninguna venta coincide' : 'Sin ventas ese día'} /> : <>
          {!buscado && <section className="rv-card rv-card--pad">
            <dl className="pos-cifras">
              <div><dt>Vendido</dt><dd className="pos-n">{pesos(actual.d.resumen.total)}</dd></div>
              <div><dt>Ventas</dt><dd className="pos-n">{actual.d.resumen.ventas}</dd></div>
              {actual.d.resumen.porMedio.map(p => <div key={p.metodo}><dt>{nombreMedio(p.metodo)}</dt><dd className="pos-n">{pesos(p.monto)}</dd></div>)}
              {actual.d.resumen.fiado > 0 && <div><dt>Fiado</dt><dd className="pos-n">{pesos(actual.d.resumen.fiado)}</dd></div>}
            </dl>
          </section>}
          <section className="rv-card rv-card--pad">
            <div className="rv-lista">
              {actual.d.ventas.map(v => (
                <button key={v.id} type="button" className="pos-fila" onClick={() => setAbierta(v)}>
                  <b>{!v.renglones.length && 'Devolución'}{v.renglones.map(r => (r.medida ? `${enTexto(r.medida)} ${r.nombre}` : r.cantidad > 1 ? `${r.cantidad} ${r.nombre}` : r.nombre)).join(', ')}</b>
                  <small>{[buscado ? `${new Date(v.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}, ${hora(v.fecha)}` : hora(v.fecha), v.numero && `Nº ${v.numero}`, comoPago(v), v.cliente?.nombre].filter(Boolean).join(' · ')}</small>
                  <span className="pos-der"><span className="pos-n" style={v.anulada ? { textDecoration: 'line-through', color: 'var(--color-muted)' } : undefined}>{pesos(v.total)}</span>
                    {v.anulada ? <Chip tono="gris">Anulada</Chip> : v.avisos.length > 0 && <Chip tono="aviso">Para revisar</Chip>}</span>
                </button>
              ))}
            </div>
            {actual.d.paginas > 1 && <div className="rv-entre" style={{ marginTop: 14 }}>
              <button type="button" className="rv-btn" disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)}>Anteriores</button>
              <span className="rv-muted" style={{ fontSize: 13.5 }}>Página {pagina} de {actual.d.paginas}</span>
              <button type="button" className="rv-btn" disabled={pagina >= actual.d.paginas} onClick={() => setPagina(p => p + 1)}>Siguientes</button>
            </div>}
          </section>
        </>}
      </div>
      {abierta && <Detalle venta={abierta} onCerrar={() => setAbierta(null)} onAnulada={() => { setAbierta(null); setVuelta(v => v + 1) }} />}
    </div>
  )
}

function Detalle({ venta, onCerrar, onAnulada }: { venta: Venta; onCerrar: () => void; onAnulada: () => void }) {
  const { gestiona, motor, avisar, estado } = usePos()
  const [confirmar, setConfirmar] = useState(false)
  const [anulando, setAnulando] = useState(false)
  const papel = useRef<PapelRef>(null)
  const anular = async () => {
    setAnulando(true)
    try {
      await posApi.anular(venta.id, estado.puesto)
      void motor.refrescar()
      avisar('Venta anulada')
      onAnulada()
    } catch (e) { avisar('No se pudo anular', (e as Error).message, 'error'); setAnulando(false); setConfirmar(false) }
  }
  const efectivo = venta.pagos.find(p => p.metodo === 'CASH')?.monto ?? 0
  return (
    <>
      <Modal titulo={venta.numero ? `Venta Nº ${venta.numero}` : 'Venta'} bajada={venta.anulada ? `Anulada${venta.anulada.quien ? ` por ${venta.anulada.quien}` : ''}` : venta.sinConexion ? 'Se hizo sin internet' : undefined} onCerrar={onCerrar} ancho={440} pie={<>
        {gestiona && !venta.anulada && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setConfirmar(true)}>Anular venta</button>}
        <button type="button" className="rv-btn rv-btn--primario" onClick={() => papel.current?.imprimir()}>Imprimir ticket</button>
      </>}>
        <div className="pos-pila">
          {venta.avisos.map(a => AVISOS[a]).filter(Boolean).map(t => <Nota key={t} tono="aviso">{t}.</Nota>)}
          <FacturaVenta id={venta.id} anulada={!!venta.anulada} gestiona={gestiona} />
          <Papel ref={papel} datos={{ ...venta, vendedor: venta.quien, cliente: venta.cliente?.nombre ?? null, anulada: !!venta.anulada }} />
        </div>
      </Modal>
      {confirmar && (
        <Modal titulo="¿Anular esta venta?" encima onCerrar={() => setConfirmar(false)} ancho={420} pie={<>
          <button type="button" className="rv-btn" onClick={() => setConfirmar(false)}>Volver</button>
          <button type="button" className="rv-btn rv-btn--primario" disabled={anulando} onClick={() => void anular()}>Anular venta</button>
        </>}>
          <p className="rv-bajada" style={{ margin: 0 }}>Los productos vuelven al stock{venta.fiado > 0 ? ' y se borra de lo que debe el cliente' : ''}.{efectivo > 0 ? ` Devolvé ${pesos(efectivo)} en efectivo: se descuenta de la caja abierta.` : ''}{venta.pagos.some(p => p.metodo !== 'CASH') ? ' Lo que pagó con tarjeta, QR o transferencia hay que devolverlo por ese medio: esto solo lo anota.' : ''}{venta.devueltos?.length ? ` Lo que trajo para cambiar (${venta.devueltos.map(nombreCompleto).join(', ')}) sale del stock: devolvéselo. Si le diste plata por la diferencia, no vuelve sola a la caja.` : ''}{venta.sena ? ` El encargo vuelve a quedar pendiente, con su seña de ${pesos(venta.sena)}.` : ''} No se puede deshacer.</p>
        </Modal>
      )}
    </>
  )
}
