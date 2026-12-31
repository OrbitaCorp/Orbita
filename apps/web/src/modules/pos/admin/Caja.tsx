// Abrir la caja, anotar lo que entra y sale, y cerrarla. Al cerrar primero se cuenta y recién después se ve cuánto tenía
// que haber: si se muestra antes, uno termina escribiendo ese número en lugar de contar.
import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Area, Campo, Modal, Seccion, Selector, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi } from '../datos/api'
import { nuevoId } from '../datos/motor'
import { cuentaDelCajon, htmlDelCierre } from '../datos/papel'
import { leerImporte, nombreMedio, pesos, sumar } from '../datos/plata'
import type { Caja as TipoCaja } from '../datos/tipos'
import { Importe } from './Importe'
import { LotePayway } from './LotePayway'
import { Hoja, type PapelRef } from './Papel'
import { usePos } from './usePos'
import { Encabezado } from './Cabeza'
import { Buscador, Tabla } from './Tabla'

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
  return (
    <dl className="pos-cuenta">
      {cuentaDelCajon(c).map(([t, n]) => <div key={t}><dt>{t}</dt><dd className="pos-n">{pesos(n)}</dd></div>)}
      <div data-total><dt>Tenía que haber</dt><dd className="pos-n">{pesos(c.esperado)}</dd></div>
      {c.contado !== null && <div><dt>Se contó</dt><dd className="pos-n">{pesos(c.contado)}</dd></div>}
    </dl>
  )
}
/** Con qué pagaron, y el total. */
function Medios({ c, sinEfectivo }: { c: TipoCaja; sinEfectivo?: boolean }) {
  const van = c.porMedio.filter(p => p.monto !== 0 && !(sinEfectivo && p.metodo === 'CASH'))
  if (!van.length && !c.ventas.fiado) return null
  return (
    <dl className="pos-cuenta">
      {van.map(p => <div key={p.metodo}><dt>{nombreMedio(p.metodo)}</dt><dd className="pos-n">{pesos(p.monto)}</dd></div>)}
      {c.ventas.fiado > 0 && <div><dt>Quedó fiado</dt><dd className="pos-n">{pesos(c.ventas.fiado)}</dd></div>}
      {!sinEfectivo && <div data-total><dt>{c.ventas.cantidad} {c.ventas.cantidad === 1 ? 'venta' : 'ventas'}</dt><dd className="pos-n">{pesos(c.ventas.total)}</dd></div>}
    </dl>
  )
}
const Movimientos = ({ c }: { c: TipoCaja }) => (
  <div className="rv-lista">{c.movimientos.map(m => <div key={m.id} className="pos-fila"><b>{m.concepto}</b><small>{[hora(m.fecha), m.quien].filter(Boolean).join(' · ')}</small><span className="pos-der pos-n">{pesos(m.clase === 'INGRESO' ? m.monto : -m.monto)}</span></div>)}</div>
)
function Diferencia({ d }: { d: number }) {
  return <div className="pos-dale" role="status"><span>{d === 0 ? 'Está todo' : d > 0 ? 'Sobran' : 'Faltan'}</span><strong className="pos-n" style={d === 0 ? undefined : { color: d < 0 ? 'var(--chip-error-fg)' : 'var(--chip-warning-fg)' }}>{d === 0 ? 'Cierra justo' : pesos(Math.abs(d))}</strong></div>
}

/** Los billetes que andan. Lo demás (monedas, los de menos) se suma aparte. */
const BILLETES = [20_000, 10_000, 2_000, 1_000, 500, 200, 100]

/** Contar billete por billete. Avisa cuánto va; null: hay algo mal escrito. */
export function Contar({ onCambio }: { onCambio: (total: number | null) => void }) {
  const [cuantos, setCuantos] = useState<Record<number, number>>({})
  const [otros, setOtros] = useState('')
  const [entero, setEntero] = useState(false)
  const sacar = (c: Record<number, number>, o: string) => {
    const resto = o.trim() ? leerImporte(o) : 0
    onCambio(resto === null ? null : sumar(resto, ...BILLETES.map(b => b * (c[b] ?? 0))))
  }
  const poner = (b: number, n: number) => { const c = { ...cuantos, [b]: Math.max(0, Math.min(9_999, n)) }; setCuantos(c); sacar(c, otros) }
  const escribir = (v: string) => { setOtros(v); sacar(entero ? {} : cuantos, v) }
  return (
    <div className="pos-pila">
      {!entero && <div className="pos-billetes" role="group" aria-label="Billetes">
        {BILLETES.map(b => (
          <div key={b}>
            <span className="pos-n">{pesos(b)}</span>
            <span className="pos-cant">
              <button type="button" aria-label={`Un billete menos de ${pesos(b)}`} disabled={!cuantos[b]} onClick={() => poner(b, (cuantos[b] ?? 0) - 1)}><Minus size={16} /></button>
              <input inputMode="numeric" aria-label={`Cuántos billetes de ${pesos(b)}`} placeholder="0" maxLength={4} value={cuantos[b] || ''} onFocus={e => e.target.select()} onChange={e => poner(b, Number(e.target.value.replace(/\D/g, '')) || 0)} />
              <button type="button" aria-label={`Un billete más de ${pesos(b)}`} onClick={() => poner(b, (cuantos[b] ?? 0) + 1)}><Plus size={16} /></button>
            </span>
            <span className="pos-n">{cuantos[b] ? pesos(b * cuantos[b]) : ''}</span>
          </div>
        ))}
      </div>}
      <Importe grande={entero} label={entero ? '¿Cuánto efectivo hay en el cajón?' : 'Monedas y otros billetes'} value={otros} onChange={escribir} placeholder="0" />
      <div><button type="button" className="pos-enlace" onClick={() => { setEntero(!entero); setCuantos({}); setOtros(''); onCambio(0) }}>{entero ? 'Contar por billete' : 'Ya lo conté: escribir el total'}</button></div>
    </div>
  )
}

function CerrarCaja({ caja, onCerrar, onAbrir }: { caja: TipoCaja; onCerrar: () => void; onAbrir: () => void }) {
  const { base, quien, hacer } = usePos()
  const [va, setVa] = useState<number | null>(0)
  const [nota, setNota] = useState('')
  const [error, setError] = useState('')
  const [paso, setPaso] = useState<'contar' | 'revisar' | 'cerrada'>('contar')
  const [guardando, setGuardando] = useState(false)
  // Fija desde que se empieza a contar: al cerrar, la caja deja de estar en los datos.
  const [cerrada, setCerrada] = useState<TipoCaja | null>(null)
  const papel = useRef<PapelRef>(null)
  const contado = va ?? 0
  const diferencia = sumar(contado, -caja.esperado)
  const cerrar = async () => {
    if (guardando) return
    setGuardando(true)
    const op = await hacer({ tipo: 'cerrar_caja', id: nuevoId(), cajaId: caja.id, contado, nota: nota.trim() || null })
    setGuardando(false)
    if (!op) return
    setCerrada({ ...caja, contado, diferencia, nota: nota.trim() || null, cerradaEn: op.fecha, cerradaPor: quien.nombre })
    setPaso('cerrada')
  }
  const seguir = () => {
    if (va === null) { setError('Las monedas no son un importe. Escribilas en números.'); return }
    if (diferencia === 0) void cerrar(); else setPaso('revisar')
  }
  if (cerrada && paso === 'cerrada') {
    return (
      <Modal titulo="Caja cerrada" onCerrar={onCerrar} ancho={480} pie={<>
        <button type="button" className="rv-btn" onClick={() => papel.current?.imprimir()}>Imprimir el cierre</button>
        <button type="button" className="rv-btn" onClick={onAbrir}>Abrir otra caja</button>
        <button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button>
      </>}>
        <div className="pos-pila">
          <Diferencia d={cerrada.diferencia!} />
          <Cuenta c={cerrada} />
          <Medios c={cerrada} sinEfectivo />
          <div className="pos-fuera" aria-hidden><Hoja ref={papel} titulo="Cierre de caja" html={htmlDelCierre(cerrada, nombreCaja(caja.puesto), base.negocio, base.config)} /></div>
        </div>
      </Modal>
    )
  }
  if (paso === 'revisar') {
    return (
      <Modal titulo="No coincide" onCerrar={onCerrar} onEnviar={() => void cerrar()} ancho={480} pie={<>
        <button type="button" className="rv-btn" onClick={() => setPaso('contar')}>Contar de nuevo</button>
        <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>Cerrar igual</button>
      </>}>
        <div className="pos-pila">
          <Diferencia d={diferencia} />
          <Cuenta c={{ ...caja, contado }} />
          <Area label="Algo para anotar" value={nota} onChange={setNota} maxLength={300} placeholder="Por qué puede ser la diferencia" />
        </div>
      </Modal>
    )
  }
  return (
    <Modal titulo="Contá el efectivo" bajada="Todo lo que hay en el cajón, también el cambio con el que abriste." onCerrar={onCerrar} onEnviar={seguir} ancho={480} pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho" disabled={guardando}>Cerrar la caja</button>}>
      <div className="pos-pila">
        <Contar onCambio={n => { setVa(n); setError('') }} />
        <div className="pos-total"><span>Contaste</span><strong className="pos-n">{pesos(contado)}</strong></div>
        {error && <p className="rv-error" role="alert">{error}</p>}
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
  // La que se está cerrando: sigue acá para mostrar cómo quedó, aunque ya no esté abierta.
  const [cerrando, setCerrando] = useState<TipoCaja | null>(null)
  const [verCierres, setVerCierres] = useState(false)
  const cerrar = () => { setVentana(null); setCerrando(null) }
  if (verCierres) return <Cierres onVolver={() => setVerCierres(false)} />
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo={varias ? nombreCaja(estado.puesto) : 'Caja'} bajada={caja ? <>{caja.abiertaPor ? <>La abrió <b>{caja.abiertaPor}</b></> : 'Está abierta'} {esDeHoy(caja.abiertaEn) ? `a las ${hora(caja.abiertaEn)}` : `el ${cuando(caja.abiertaEn)}`}, con <b className="pos-n">{pesos(caja.montoInicial)}</b> de cambio.</> : undefined} acciones={caja ? <>
        <button type="button" className="rv-btn" onClick={() => setVentana('INGRESO')}>Poner plata</button>
        <button type="button" className="rv-btn" onClick={() => setVentana('RETIRO')}>Sacar plata</button>
        <button type="button" className="rv-btn rv-btn--primario" onClick={() => { setCerrando(caja); setVentana('cerrar') }}>Cerrar la caja</button>
      </> : undefined} />
      <div className="rv-pila">
        <LotePayway />
        {!caja && <Vacio titulo="La caja está cerrada" texto="Abrila con el cambio que tenés en el cajón y empezá a vender." accion={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana('abrir')}>Abrir la caja</button>} />}
        {caja && (
          <div className={ve ? 'pos-mitades' : undefined}>
            {ve && <Seccion titulo="Cómo te pagaron">{caja.ventas.cantidad ? <Medios c={caja} /> : <p className="rv-bajada">Todavía no hay ventas en esta caja.</p>}</Seccion>}
            <Seccion titulo="Lo que entró y salió a mano">{caja.movimientos.length ? <Movimientos c={caja} /> : <p className="rv-bajada">Nada por ahora. Acá queda lo que ponés o sacás del cajón sin que sea una venta, como pagarle al del pan.</p>}</Seccion>
          </div>
        )}
        {ve && (base.otrasCajas?.length ?? 0) > 0 && (
          <Seccion titulo="Las otras cajas abiertas">
            <div className="rv-lista">{base.otrasCajas!.map(c => <div key={c.id} className="pos-fila"><b>{nombreCaja(c.puesto)}</b><small>{[sucursal && c.sucursal, c.abiertaPor, `${c.ventas.cantidad} ${c.ventas.cantidad === 1 ? 'venta' : 'ventas'}`].filter(Boolean).join(' · ')}</small><span className="pos-der"><span className="pos-n">{pesos(c.ventas.total)}</span><small className="pos-n">En el cajón {pesos(c.esperado)}</small></span></div>)}</div>
            <dl className="pos-cuenta" style={{ marginTop: 10 }}><div data-total><dt>{sucursal ? 'Vendido entre todas' : 'Vendido en todo el local'}</dt><dd className="pos-n">{pesos(sumar(caja?.ventas.total ?? 0, ...base.otrasCajas!.map(c => c.ventas.total)))}</dd></div></dl>
          </Seccion>
        )}
        {(varias || sucursal) && <CualEs />}
        {ve && <div><button type="button" className="pos-enlace" onClick={() => setVerCierres(true)}>Ver los cierres anteriores</button></div>}
      </div>
      {ventana === 'abrir' && <AbrirCaja onCerrar={cerrar} onAbierta={cerrar} />}
      {ventana === 'cerrar' && cerrando && <CerrarCaja caja={cerrando} onCerrar={cerrar} onAbrir={() => { setCerrando(null); setVentana('abrir') }} />}
      {(ventana === 'INGRESO' || ventana === 'RETIRO') && <Movimiento clase={ventana} onCerrar={cerrar} />}
    </div>
  )
}
const esDeHoy = (iso: string) => new Date(iso).toDateString() === new Date().toDateString()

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

function Cierres({ onVolver }: { onVolver: () => void }) {
  const { estado, base } = usePos()
  const [lista, setLista] = useState<TipoCaja[] | { error: string } | null>(null)
  const [abierto, setAbierto] = useState<TipoCaja | null>(null)
  const [q, setQ] = useState('')
  const papel = useRef<PapelRef>(null)
  const sinMandar = estado.cola.length
  useEffect(() => {
    let vigente = true
    posApi.cierres().then(l => { if (vigente) setLista(l) }, () => { if (vigente) setLista({ error: 'Los cierres anteriores se ven con internet.' }) })
    return () => { vigente = false }
  }, [sinMandar])
  const varias = (base.config.puestos?.length ?? 0) > 0
  const quienFue = (c: TipoCaja) => [(varias || c.puesto) && nombreCaja(c.puesto), c.cerradaPor].filter(Boolean).join(' · ')
  const van = Array.isArray(lista) ? lista.filter(c => !q.trim() || `${cuando(c.cerradaEn ?? c.abiertaEn)} ${quienFue(c)}`.toLowerCase().includes(q.trim().toLowerCase())) : []
  const diferencia = (c: TipoCaja) => { const d = c.diferencia ?? 0; return <span style={d ? { color: d < 0 ? 'var(--chip-error-fg)' : 'var(--chip-warning-fg)' } : undefined}>{textoDiferencia(d)}</span> }
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Cierres anteriores" acciones={<button type="button" className="rv-btn" onClick={onVolver}>Volver a la caja</button>} />
      {!lista ? <Cargando texto="Buscando los cierres…" /> : 'error' in lista ? <p className="rv-bajada">{lista.error}</p> : !lista.length ? <p className="rv-bajada">Todavía no cerraste ninguna caja.</p> : <>
        {lista.length > 8 && <div className="pos-barra"><Buscador label="Buscar un cierre" placeholder="Buscar por día o por persona" valor={q} onCambio={setQ} /></div>}
        {van.length ? <Tabla label="Cierres anteriores" filas={van} clave={c => c.id} onAbrir={setAbierto} bajo={quienFue} columnas={[
          { titulo: 'Cuándo cerró', de: c => <b>{cuando(c.cerradaEn ?? c.abiertaEn)}</b> },
          { titulo: varias ? 'Caja' : 'Quién', de: quienFue },
          { titulo: 'Ventas', de: c => c.ventas.cantidad, der: true },
          { titulo: 'Vendido', de: c => <b>{pesos(c.ventas.total)}</b>, der: true, movil: 'lado' },
          { titulo: 'Efectivo', de: diferencia, der: true, movil: 'lado2' },
        ]} /> : <p className="pos-nada">Ningún cierre coincide.</p>}
      </>}
      {abierto && (
        <Modal lateral titulo={textoDiferencia(abierto.diferencia ?? 0)} bajada={`${cuando(abierto.abiertaEn)} a ${cuando(abierto.cerradaEn ?? abierto.abiertaEn)}`} onCerrar={() => setAbierto(null)} ancho={460} pie={<button type="button" className="rv-btn" onClick={() => papel.current?.imprimir()}>Imprimir el cierre</button>}>
          <div className="pos-pila"><Cuenta c={abierto} /><Medios c={abierto} />{abierto.nota && <p className="rv-bajada">{abierto.nota}</p>}
            {abierto.movimientos.length > 0 && <Movimientos c={abierto} />}
            <div className="pos-fuera" aria-hidden><Hoja ref={papel} titulo="Cierre de caja" html={htmlDelCierre(abierto, nombreCaja(abierto.puesto), base.negocio, base.config)} /></div>
          </div>
        </Modal>
      )}
    </div>
  )
}
