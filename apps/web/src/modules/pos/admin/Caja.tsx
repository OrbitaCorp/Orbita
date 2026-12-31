// Abrir la caja, anotar lo que entra y sale, y cerrarla. Al cerrar primero se cuenta y recién después se ve cuánto tenía
// que haber: si se muestra antes, uno termina escribiendo ese número en lugar de contar.
import { useEffect, useRef, useState } from 'react'
import { Banknote, NotebookPen, Receipt } from 'lucide-react'
import { Area, Campo, Encabezado, Kpi, Modal, Seccion, Selector, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi } from '../datos/api'
import { nuevoId } from '../datos/motor'
import { leerImporte, nombreMedio, pesos, sumar } from '../datos/plata'
import type { Caja as TipoCaja } from '../datos/tipos'
import { Importe } from './Importe'
import { LotePayway } from './LotePayway'
import { usePos } from './usePos'

const cuando = (iso: string) => new Date(iso).toLocaleString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
export const nombreCaja = (puesto?: string) => puesto || 'Caja principal'
export const textoDiferencia = (d: number) => (d === 0 ? 'Cierra justo' : d > 0 ? `Sobran ${pesos(d)}` : `Faltan ${pesos(-d)}`)

export function AbrirCaja({ onCerrar, onAbierta }: { onCerrar: () => void; onAbierta: () => void }) {
  const { hacer } = usePos()
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const abrir = async () => {
    if (guardando) return
    const monto = texto.trim() ? leerImporte(texto) : 0
    if (monto === null) { setError('Escribí el importe en números. Por ejemplo: 10000.'); return }
    setGuardando(true)
    const op = await hacer({ tipo: 'abrir_caja', id: nuevoId(), montoInicial: monto })
    setGuardando(false)
    if (op) onAbierta()
  }
  return (
    <Modal titulo="Abrir la caja" onCerrar={onCerrar} onEnviar={() => void abrir()} foco={campo} ancho={420} pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho" disabled={guardando}>Abrir caja</button>}>
      <Importe ref={campo} label="¿Cuánto efectivo hay en el cajón?" value={texto} onChange={v => { setTexto(v); setError('') }} placeholder="0" error={error} ayuda="El cambio con el que arrancás." />
    </Modal>
  )
}

function Movimiento({ clase, onCerrar }: { clase: 'INGRESO' | 'RETIRO'; onCerrar: () => void }) {
  const { base, hacer, avisar } = usePos()
  const [texto, setTexto] = useState('')
  const [concepto, setConcepto] = useState('')
  const [error, setError] = useState<{ monto?: string; concepto?: string }>({})
  const [guardando, setGuardando] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const sale = clase === 'RETIRO'
  const guardar = async () => {
    if (guardando) return
    const monto = leerImporte(texto)
    if (!monto) { setError({ monto: 'Poné el importe.' }); return }
    if (!concepto.trim()) { setError({ concepto: 'Poné para qué fue: después nadie se acuerda.' }); return }
    setGuardando(true)
    const op = await hacer({ tipo: 'movimiento', id: nuevoId(), cajaId: base.caja?.id ?? null, clase, monto, concepto: concepto.trim() })
    setGuardando(false)
    if (op) { avisar(sale ? 'Retiro anotado' : 'Ingreso anotado', pesos(monto)); onCerrar() }
  }
  return (
    <Modal titulo={sale ? 'Sacar plata de la caja' : 'Poner plata en la caja'} onCerrar={onCerrar} onEnviar={() => void guardar()} foco={campo} ancho={420} pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho" disabled={guardando}>{sale ? 'Anotar el retiro' : 'Anotar el ingreso'}</button>}>
      <div className="pos-pila">
        <Importe ref={campo} label="Cuánto" value={texto} onChange={v => { setTexto(v); setError({}) }} error={error.monto} />
        <Campo label="Para qué" value={concepto} onChange={v => { setConcepto(v); setError({}) }} error={error.concepto} placeholder={sale ? 'Pago al proveedor de pan' : 'Más cambio'} maxLength={120} autoComplete="off" />
      </div>
    </Modal>
  )
}

/** De dónde sale lo que tiene que haber en el cajón. */
function Cuenta({ c }: { c: TipoCaja }) {
  const lineas: [string, number][] = [['Con lo que abrió', c.montoInicial], ['Ventas en efectivo', c.efectivoVentas], ['Pagos de fiado en efectivo', c.efectivoFiado], ['Señas en efectivo', c.efectivoSenas ?? 0], ['Entró', c.ingresos], ['Salió', -c.retiros], ['Devuelto por ventas anuladas', -c.devueltoEfectivo]]
  return (
    <dl className="pos-cuenta">
      {lineas.filter(([, n], i) => i < 2 || n !== 0).map(([t, n]) => <div key={t}><dt>{t}</dt><dd className="pos-n">{pesos(n)}</dd></div>)}
      <div data-total><dt>Tendría que haber</dt><dd className="pos-n">{pesos(c.esperado)}</dd></div>
      {c.contado !== null && <div><dt>Se contó</dt><dd className="pos-n">{pesos(c.contado)}</dd></div>}
    </dl>
  )
}
function OtrosMedios({ c }: { c: TipoCaja }) {
  const otros = c.porMedio.filter(p => p.metodo !== 'CASH' && p.monto !== 0)
  if (!otros.length && !c.ventas.fiado) return null
  return (
    <dl className="pos-cuenta">
      {otros.map(p => <div key={p.metodo}><dt>{nombreMedio(p.metodo)}</dt><dd className="pos-n">{pesos(p.monto)}</dd></div>)}
      {c.ventas.fiado > 0 && <div><dt>Quedó fiado</dt><dd className="pos-n">{pesos(c.ventas.fiado)}</dd></div>}
    </dl>
  )
}

function CerrarCaja({ caja, onCerrar }: { caja: TipoCaja; onCerrar: () => void }) {
  const { hacer, avisar } = usePos()
  const [texto, setTexto] = useState('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState('')
  const [contado, setContado] = useState<number | null>(null)
  const [guardando, setGuardando] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const contar = () => {
    const n = leerImporte(texto)
    if (n === null) { setError('Contá la plata del cajón y escribí cuánto hay. Si no hay nada, poné 0.'); return }
    setContado(n)
  }
  const cerrar = async () => {
    if (contado === null || guardando) return
    setGuardando(true)
    const op = await hacer({ tipo: 'cerrar_caja', id: nuevoId(), cajaId: caja.id, contado, nota: nota.trim() || null })
    setGuardando(false)
    if (op) { avisar('Caja cerrada', textoDiferencia(sumar(contado, -caja.esperado))); onCerrar() }
  }
  if (contado === null) {
    return (
      <Modal titulo="Cerrar la caja" onCerrar={onCerrar} onEnviar={contar} foco={campo} ancho={440} pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho">Ver cómo cerró</button>}>
        <Importe ref={campo} label="¿Cuánto efectivo hay en el cajón?" value={texto} onChange={v => { setTexto(v); setError('') }} error={error} ayuda="Contá todo, también el cambio con el que abriste." />
      </Modal>
    )
  }
  const diferencia = sumar(contado, -caja.esperado)
  return (
    <Modal titulo="Así cerró" onCerrar={onCerrar} onEnviar={() => void cerrar()} ancho={460} pie={<>
      <button type="button" className="rv-btn rv-btn--lg" onClick={() => setContado(null)}>Contar de nuevo</button>
      <button type="submit" className="rv-btn rv-btn--primario rv-btn--lg" disabled={guardando}>Cerrar caja</button>
    </>}>
      <div className="pos-pila">
        <div className="pos-vuelto" data-tono={diferencia === 0 ? undefined : 'aviso'} role="status"><span>{diferencia === 0 ? 'Está todo' : diferencia > 0 ? 'Sobran' : 'Faltan'}</span><strong className="pos-n">{diferencia === 0 ? 'Cierra justo' : pesos(Math.abs(diferencia))}</strong></div>
        <Cuenta c={{ ...caja, contado }} />
        <OtrosMedios c={caja} />
        <Area label="Nota (opcional)" value={nota} onChange={setNota} maxLength={300} placeholder={diferencia === 0 ? '' : 'Por qué puede ser la diferencia'} />
      </div>
    </Modal>
  )
}

export default function Caja() {
  const { base, puede, sucursal, estado } = usePos()
  const ve = puede('reportes')
  const { caja } = base
  const varias = (base.config.puestos?.length ?? 0) > 0
  const [ventana, setVentana] = useState<'abrir' | 'cerrar' | 'INGRESO' | 'RETIRO' | null>(null)
  const cerrar = () => setVentana(null)
  return (
    <div className={ve ? 'rv-pagina' : 'rv-pagina rv-pagina--form'}>
      <Encabezado titulo={varias ? nombreCaja(estado.puesto) : 'Caja'} bajada={caja ? `Abierta desde ${cuando(caja.abiertaEn)}${caja.abiertaPor ? `, por ${caja.abiertaPor}` : ''}.` : 'Está cerrada.'} acciones={caja ? <>
        <button type="button" className="rv-btn" onClick={() => setVentana('INGRESO')}>Poner plata</button>
        <button type="button" className="rv-btn" onClick={() => setVentana('RETIRO')}>Sacar plata</button>
        <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana('cerrar')}>Cerrar caja</button>
      </> : undefined} />
      <div className="rv-pila">
        <LotePayway />
        {(varias || sucursal) && <CualEs />}
        {caja && (
          <div className="rv-kpis rv-kpis--3">
            <Kpi label="Ventas" valor={caja.ventas.cantidad} Icon={Receipt} />
            {ve && <Kpi label="Vendido" valor={pesos(caja.ventas.total)} Icon={Banknote} i={1} />}
            {ve && caja.ventas.fiado > 0 && <Kpi label="De eso, fiado" valor={pesos(caja.ventas.fiado)} Icon={NotebookPen} tono="aviso" i={2} />}
          </div>
        )}
        <div className={ve ? 'pos-dos-cols' : undefined}><div className="rv-pila">
        {!caja && <Vacio titulo="La caja está cerrada" texto="Abrila con el cambio que tenés en el cajón y empezá a vender." accion={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana('abrir')}>Abrir caja</button>} />}
        {caja && (
          <Seccion titulo="Plata que entró y salió" bajada={caja.movimientos.length ? undefined : 'Lo que ponés o sacás del cajón sin que sea una venta, como pagarle al del pan.'}>
            <div className="rv-lista">{caja.movimientos.map(m => <div key={m.id} className="pos-fila"><b>{m.concepto}</b><small>{[hora(m.fecha), m.quien].filter(Boolean).join(' · ')}</small><span className="pos-der pos-n">{pesos(m.clase === 'INGRESO' ? m.monto : -m.monto)}</span></div>)}</div>
          </Seccion>
        )}
        {ve && (base.otrasCajas?.length ?? 0) > 0 && (
          <Seccion titulo="Las otras cajas abiertas">
            <div className="rv-lista">{base.otrasCajas!.map(c => <div key={c.id} className="pos-fila"><b>{nombreCaja(c.puesto)}</b><small>{[sucursal && c.sucursal, c.abiertaPor, `${c.ventas.cantidad} ${c.ventas.cantidad === 1 ? 'venta' : 'ventas'}`].filter(Boolean).join(' · ')}</small><span className="pos-der"><span className="pos-n">{pesos(c.ventas.total)}</span><small className="pos-n">En el cajón {pesos(c.esperado)}</small></span></div>)}</div>
            <dl className="pos-cuenta" style={{ marginTop: 10 }}><div data-total><dt>{sucursal ? 'Vendido entre todas' : 'Vendido en todo el local'}</dt><dd className="pos-n">{pesos(sumar(caja?.ventas.total ?? 0, ...base.otrasCajas!.map(c => c.ventas.total)))}</dd></div></dl>
          </Seccion>
        )}
        </div>
        {ve && <Cierres key={caja?.id ?? 'cerrada'} />}
        </div>
      </div>
      {ventana === 'abrir' && <AbrirCaja onCerrar={cerrar} onAbierta={cerrar} />}
      {ventana === 'cerrar' && caja && <CerrarCaja caja={caja} onCerrar={cerrar} />}
      {(ventana === 'INGRESO' || ventana === 'RETIRO') && <Movimiento clase={ventana} onCerrar={cerrar} />}
    </div>
  )
}

/** Con varias cajas en el local, cuál es esta computadora. Queda guardado en este dispositivo. */
export function CualEs() {
  const { base, estado, sucursal, motor, avisar } = usePos()
  const [cambiando, setCambiando] = useState(false)
  const varias = (base.config.puestos?.length ?? 0) > 0 && !sucursal?.deposito
  const cambiar = async (puesto: string, lugar = estado.sucursal) => {
    if (cambiando || (puesto === estado.puesto && lugar === estado.sucursal)) return
    setCambiando(true)
    const bien = await motor.cambiarPuesto(puesto, lugar)
    setCambiando(false)
    const donde = base.sucursales?.find(s => (lugar ? s.id === lugar : s.principal))?.nombre
    if (bien) avisar(lugar === estado.sucursal ? `Este dispositivo es ${nombreCaja(puesto)}` : `Este dispositivo está en ${donde}`)
    else avisar('No se pudo cambiar', 'Hace falta internet y que no quede nada por mandar.', 'error')
  }
  return (
    <section className="rv-card rv-card--pad">
      <div className={sucursal && varias ? 'pos-form' : undefined}>
      {sucursal && <Selector label="Este dispositivo está en" valor={sucursal.principal ? '' : sucursal.id} onChange={s => void cambiar(estado.puesto, s)} ayuda={cambiando ? 'Cambiando…' : sucursal.deposito ? 'Los depósitos guardan mercadería, no venden.' : 'Vende con el stock de ese lugar.'}
        opciones={base.sucursales!.map(s => ({ id: s.principal ? '' : s.id, label: s.deposito ? `${s.nombre} (depósito)` : s.nombre }))} />}
      {varias && <Selector label="Este dispositivo es" valor={estado.puesto} onChange={p => void cambiar(p)} ayuda={cambiando ? 'Cambiando…' : 'Cada caja se abre y se cierra por su lado.'}
        opciones={['', ...(base.config.puestos ?? [])].map(p => ({ id: p, label: nombreCaja(p) }))} />}
      </div>
    </section>
  )
}

function Cierres() {
  const { estado, base } = usePos()
  const [lista, setLista] = useState<TipoCaja[] | { error: string } | null>(null)
  const [abierto, setAbierto] = useState<TipoCaja | null>(null)
  const sinMandar = estado.cola.length
  useEffect(() => {
    let vigente = true
    posApi.cierres().then(l => { if (vigente) setLista(l) }, () => { if (vigente) setLista({ error: 'Los cierres anteriores se ven con internet.' }) })
    return () => { vigente = false }
  }, [sinMandar])
  return (
    <Seccion titulo="Cierres anteriores">
      {!lista ? <Cargando texto="Buscando los cierres…" /> : 'error' in lista ? <p className="rv-bajada" style={{ margin: 0 }}>{lista.error}</p> : !lista.length ? <p className="rv-bajada" style={{ margin: 0 }}>Todavía no cerraste ninguna caja.</p> : (
        <div className="rv-lista">
          {lista.map(c => (
            <button key={c.id} type="button" className="pos-fila" onClick={() => setAbierto(c)}>
              <b>{cuando(c.cerradaEn ?? c.abiertaEn)}</b><small>{[((base.config.puestos?.length ?? 0) > 0 || c.puesto) && nombreCaja(c.puesto), c.cerradaPor, `${c.ventas.cantidad} ${c.ventas.cantidad === 1 ? 'venta' : 'ventas'}`].filter(Boolean).join(' · ')}</small>
              <span className="pos-der"><span className="pos-n">{pesos(c.ventas.total)}</span><small style={c.diferencia ? { color: 'var(--chip-warning-fg)' } : undefined}>{textoDiferencia(c.diferencia ?? 0)}</small></span>
            </button>
          ))}
        </div>
      )}
      {abierto && (
        <Modal titulo={textoDiferencia(abierto.diferencia ?? 0)} bajada={`${cuando(abierto.abiertaEn)} a ${cuando(abierto.cerradaEn ?? abierto.abiertaEn)}`} onCerrar={() => setAbierto(null)} ancho={460}>
          <div className="pos-pila"><Cuenta c={abierto} /><OtrosMedios c={abierto} />{abierto.nota && <p className="rv-bajada" style={{ margin: 0 }}>{abierto.nota}</p>}
            {abierto.movimientos.length > 0 && <div className="rv-lista">{abierto.movimientos.map(m => <div key={m.id} className="pos-fila"><b>{m.concepto}</b><small>{[hora(m.fecha), m.quien].filter(Boolean).join(' · ')}</small><span className="pos-der pos-n">{pesos(m.clase === 'INGRESO' ? m.monto : -m.monto)}</span></div>)}</div>}
          </div>
        </Modal>
      )}
    </Seccion>
  )
}
