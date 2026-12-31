import { useEffect, useRef, useState } from 'react'
import { Banknote, Receipt, Scale } from 'lucide-react'
import { Chip, Encabezado, Kpi, Modal, Nota, Seccion, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi } from '../datos/api'
import { queda, sinDevolver } from '../datos/devolucion'
import { pendientes } from '../datos/motor'
import { enTexto } from '../datos/medida'
import { nombreMedio, pesos, sumar } from '../datos/plata'
import { nombreCompleto } from '../datos/producto'
import type { Venta, VentasDelDia } from '../datos/tipos'
import { DevolverParte } from './DevolverParte'
import { DevolverCobro, PROVEEDORES, conQue } from './EsperarCobro'
import { FacturaVenta } from './Facturas'
import { Papel, type PapelRef } from './Papel'
import { Buscador, Partes, Tabla } from './Tabla'
import { usePos } from './usePos'

const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** Lo que hay que mirar de una venta que entró igual (la API no rechaza una venta ya hecha). */
const AVISOS: Record<string, string> = {
  stock: 'Se vendió más de lo que había en stock', precio: 'Se cobró con un precio distinto del actual', descuento: 'Tiene un descuento de alguien sin permiso para hacerlo',
  caja: 'Se vendió sin caja abierta', producto: 'Tiene un producto que ya no está cargado', limite: 'El cliente pasó su límite de fiado',
  cobro: 'Se anotó con un pago con QR o posnet que no figura como hecho, o que ya estaba en otra venta',
  promo: 'Descontó más de lo que dan las promociones cargadas ahora', sena: 'Usó una seña que no coincide con la del encargo',
  cupon: 'Usó un cupón que ya no valía o que descuenta otra cosa',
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
  const cuandoFue = (v: Venta) => (buscado ? `${new Date(v.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}, ${hora(v.fecha)}` : hora(v.fecha))
  return (
    <div className="rv-pagina">
      <Encabezado titulo="Ventas" acciones={!buscado && <input type="date" className="rv-input" style={{ width: 'auto' }} aria-label="Día" value={fecha} max={hoy()} onChange={e => { if (e.target.value) { setFecha(e.target.value); setPagina(1) } }} />} />
      <div className="rv-pila">
        <form role="search" className="pos-busqueda" onSubmit={e => { e.preventDefault(); buscar(escrito) }}>
          <Buscador label="Buscar una venta" placeholder="Número, cliente, producto o número de serie" valor={escrito} onCambio={v => { setEscrito(v); if (!v) buscar('') }} />
          <button type="submit" className="rv-btn">Buscar</button>
        </form>
        {sinMandar > 0 && <Nota tono="aviso">{sinMandar === 1 ? 'Hay una venta guardada en este dispositivo que todavía no se mandó.' : `Hay ${sinMandar} ventas guardadas en este dispositivo que todavía no se mandaron.`} Aparecen acá cuando vuelva internet.</Nota>}
        {!actual ? <Cargando texto="Buscando las ventas…" forma="pagina" /> : 'error' in actual ? <Vacio titulo="No pudimos traer las ventas" texto={actual.error} accion={<button type="button" className="rv-btn" onClick={() => setVuelta(v => v + 1)}>Probar de nuevo</button>} /> : !actual.d.ventas.length ? <Vacio titulo={buscado ? 'Ninguna venta coincide' : 'Sin ventas ese día'} texto={buscado ? 'Probá con el número del ticket o el nombre del cliente.' : 'Elegí otro día arriba, o buscala por número o cliente.'} /> : <>
          {!buscado && <div className="rv-kpis rv-kpis--3">
            <Kpi label="Vendido" valor={pesos(actual.d.resumen.total)} nota={actual.d.resumen.devuelto ? `después se devolvieron ${pesos(actual.d.resumen.devuelto)}` : undefined} Icon={Banknote} />
            <Kpi label="Ventas" valor={actual.d.resumen.ventas} Icon={Receipt} i={1} />
            <Kpi label="Por venta" valor={pesos(actual.d.resumen.ventas ? actual.d.resumen.total / actual.d.resumen.ventas : 0)} Icon={Scale} i={2} />
          </div>}
          <div className={buscado ? undefined : 'pos-dos-cols'}>
            <section className="rv-card pos-caja-lista">
              <Tabla label="Ventas" filas={actual.d.ventas} clave={v => v.id} onAbrir={setAbierta} bajo={v => [cuandoFue(v), comoPago(v), v.cliente?.nombre].filter(Boolean).join(' · ')} columnas={[
                { titulo: 'Venta', de: v => <><b>{!v.renglones.length && 'Devolución'}{v.renglones.map(r => (r.medida ? `${enTexto(r.medida)} ${r.nombre}` : r.cantidad > 1 ? `${r.cantidad} ${r.nombre}` : r.nombre)).join(', ')}</b>{v.numero && <small className="pos-solo-ancha">Nº {v.numero}</small>}</> },
                { titulo: buscado ? 'Cuándo' : 'Hora', de: cuandoFue },
                ...(actual.d.ventas.some(v => v.cliente) ? [{ titulo: 'Cliente', de: (v: Venta) => v.cliente?.nombre ?? '—' }] : []),
                { titulo: 'Pagó con', de: comoPago },
                { titulo: 'Total', de: v => <b style={v.anulada ? { textDecoration: 'line-through', color: 'var(--color-muted)' } : undefined}>{pesos(v.total)}</b>, der: true, movil: 'lado' },
                ...(actual.d.ventas.some(v => v.anulada || v.avisos.length || v.devoluciones?.length) ? [{ titulo: 'Estado', de: (v: Venta) => (v.anulada ? <Chip tono="gris">Anulada</Chip> : v.devoluciones?.length ? <Chip tono="gris">Con devolución</Chip> : v.avisos.length > 0 ? <Chip tono="aviso">Para revisar</Chip> : null), movil: 'lado2' as const }] : []),
              ]} />
              {actual.d.paginas > 1 && <div className="pos-barra" style={{ justifyContent: 'space-between' }}>
                <button type="button" className="rv-btn" disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)}>Anteriores</button>
                <span className="rv-muted" style={{ fontSize: 13.5 }}>Página {pagina} de {actual.d.paginas}</span>
                <button type="button" className="rv-btn" disabled={pagina >= actual.d.paginas} onClick={() => setPagina(p => p + 1)}>Siguientes</button>
              </div>}
            </section>
            {!buscado && <Seccion titulo="Cómo pagaron"><Partes formato={pesos} partes={[...actual.d.resumen.porMedio.map(p => ({ nombre: nombreMedio(p.metodo), total: p.monto })), ...(actual.d.resumen.fiado > 0 ? [{ nombre: 'Fiado', total: actual.d.resumen.fiado }] : [])]} /></Seccion>}
          </div>
        </>}
      </div>
      {abierta && <Detalle venta={abierta} onCerrar={() => setAbierta(null)} onAnulada={() => { setAbierta(null); setVuelta(v => v + 1) }} />}
    </div>
  )
}

type CobroDeVenta = NonNullable<Venta['cobros']>[number]

function Detalle({ venta, onCerrar, onAnulada }: { venta: Venta; onCerrar: () => void; onAnulada: () => void }) {
  const { puede, gestiona, motor, avisar, estado } = usePos()
  const devuelve = puede('devoluciones')
  const [parte, setParte] = useState(false)
  const devoluciones = venta.devoluciones ?? []
  const [confirmar, setConfirmar] = useState(false)
  const [anulando, setAnulando] = useState(false)
  const [devolver, setDevolver] = useState<CobroDeVenta | null>(null)
  // Lo que se devuelve en el posnet después de anular: arranca solo.
  const [alAnular, setAlAnular] = useState(false)
  const papel = useRef<PapelRef>(null)
  // Lo que se cobró con el QR o el posnet de la caja se devuelve desde acá: solo, o en el aparato si es de Payway. Lo demás, por donde se cobró.
  const porDevolver = (venta.cobros ?? []).filter(c => !c.devuelto)
  const solos = porDevolver.filter(c => c.proveedor !== 'PAYWAY')
  const enPosnet = porDevolver.filter(c => c.proveedor === 'PAYWAY')
  const porSolos = sumar(...solos.map(c => c.monto))
  const deQuien = [...new Set(solos.map(c => PROVEEDORES[c.proveedor]))].join(' y ')
  const porPayway = sumar(...enPosnet.map(c => c.monto))
  const aMano = sumar(...venta.pagos.filter(p => p.metodo !== 'CASH').map(p => p.monto), -porSolos, -porPayway)
  const anular = async () => {
    setAnulando(true)
    try {
      await posApi.anular(venta.id, estado.puesto)
      // Si una falla, la venta queda anulada igual y se devuelve después desde su detalle.
      const fallas = (await Promise.allSettled(solos.map(c => posApi.devolverCobro(c.id)))).filter(r => r.status === 'rejected')
      void motor.refrescar()
      if (fallas.length) avisar('Venta anulada, pero falta devolver la plata', 'Abrí la venta y tocá Devolver.', 'error')
      else avisar('Venta anulada')
      if (enPosnet.length) { setConfirmar(false); setAlAnular(true); setDevolver(enPosnet[0]) } else onAnulada()
    } catch (e) { avisar('No se pudo anular', (e as Error).message, 'error'); setAnulando(false); setConfirmar(false) }
  }
  const efectivo = venta.pagos.find(p => p.metodo === 'CASH')?.monto ?? 0
  return (
    <>
      <Modal titulo={venta.numero ? `Venta Nº ${venta.numero}` : 'Venta'} bajada={venta.anulada ? `Anulada${venta.anulada.quien ? ` por ${venta.anulada.quien}` : ''}` : [venta.sucursal, venta.sinConexion && 'Se hizo sin internet'].filter(Boolean).join(' · ') || undefined} onCerrar={onCerrar} ancho={490} pie={<>
        {devuelve && !venta.anulada && !devoluciones.length && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setConfirmar(true)}>Anular venta</button>}
        {devuelve && !venta.anulada && sinDevolver(venta) > 0 && venta.renglones.some(r => r.id && queda(r) > 0) && <button type="button" className="rv-btn" onClick={() => setParte(true)}>Devolver una parte</button>}
        <button type="button" className="rv-btn rv-btn--primario" onClick={() => papel.current?.imprimir()}>Imprimir ticket</button>
      </>}>
        <div className="pos-pila">
          {venta.avisos.map(a => AVISOS[a]).filter(Boolean).map(t => <Nota key={t} tono="aviso">{t}.</Nota>)}
          {devoluciones.map(d => (
            <div key={d.id} className="pos-ajuste">
              <div className="pos-linea"><b>Devolvió {d.renglones.map(r => [r.cantidad > 1 && r.cantidad, r.nombre, r.detalle].filter(Boolean).join(' ')).join(', ')}</b><b className="pos-n">{pesos(d.monto)}</b></div>
              <small className="rv-muted">{[new Date(d.fecha).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }), d.quien, d.metodo && nombreMedio(d.metodo), d.fiado > 0 && `${pesos(d.fiado)} de lo que debía`, !d.repone && 'no volvió al stock'].filter(Boolean).join(' · ')}</small>
            </div>
          ))}
          {venta.anulada && devuelve && porDevolver.map(c => <Nota key={c.id} tono="aviso">Falta devolver {pesos(c.monto)} que pagaron {conQue(c.medio)}. <button type="button" className="rv-btn" onClick={() => setDevolver(c)}>Devolver</button></Nota>)}
          <FacturaVenta id={venta.id} anulada={!!venta.anulada} gestiona={gestiona} devuelve={devuelve} conDevolucion={devoluciones.length > 0} />
          <Papel ref={papel} datos={{ ...venta, vendedor: venta.quien, cliente: venta.cliente?.nombre ?? null, anulada: !!venta.anulada }} />
        </div>
      </Modal>
      {parte && <DevolverParte venta={venta} onCerrar={() => setParte(false)} onListo={onAnulada} />}
      {devolver && <DevolverCobro cobro={devolver} yaConfirmado={alAnular} onCerrar={() => { setDevolver(null); if (alAnular) onAnulada() }} onListo={() => { avisar('Plata devuelta'); onAnulada() }} />}
      {confirmar && (
        <Modal titulo="¿Anular esta venta?" encima onCerrar={() => setConfirmar(false)} ancho={420} pie={<>
          <button type="button" className="rv-btn" onClick={() => setConfirmar(false)}>Volver</button>
          <button type="button" className="rv-btn rv-btn--primario" disabled={anulando} onClick={() => void anular()}>Anular venta</button>
        </>}>
          <p className="rv-bajada" style={{ margin: 0 }}>Los productos vuelven al stock{venta.fiado > 0 ? ' y se borra de lo que debe el cliente' : ''}.{efectivo > 0 ? ` Devolvé ${pesos(efectivo)} en efectivo: se descuenta de la caja abierta.` : ''}{porSolos > 0 ? ` Los ${pesos(porSolos)} que entraron por ${deQuien} se devuelven solos.` : ''}{porPayway > 0 ? ` Los ${pesos(porPayway)} que pagó en el posnet de Payway se devuelven ahí, en el paso que sigue.` : ''}{aMano > 0 ? ` ${porSolos > 0 || porPayway > 0 ? 'Lo demás que pagó sin efectivo' : 'Lo que pagó con tarjeta, QR o transferencia'} hay que devolverlo por ese medio: esto solo lo anota.` : ''}{venta.devueltos?.length ? ` Lo que trajo para cambiar (${venta.devueltos.map(nombreCompleto).join(', ')}) sale del stock: devolvéselo. Si le diste plata por la diferencia, no vuelve sola a la caja.` : ''}{venta.sena ? ` El encargo vuelve a quedar pendiente, con su seña de ${pesos(venta.sena)}.` : ''} No se puede deshacer.</p>
        </Modal>
      )}
    </>
  )
}
