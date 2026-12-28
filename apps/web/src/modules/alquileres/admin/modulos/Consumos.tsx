// Consumos: lo que se cobra aparte del alquiler (la cantina, la leña, el
// catering), anotado a la cuenta de cada reserva. No toca la plata de la
// reserva: cada renglón es un registro propio y se cobra acá.
import { useState, type ReactNode } from 'react'
import { ArrowRight, Check, Minus, Pencil, Plus, Trash2 } from 'lucide-react'
import { MESES, partes, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Modal, Vacio } from '@/design-system/reservas/piezas'
import { HOY, METODOS_DE_PAGO, cuenta, fechaDeReserva, type MetodoDePago, type Reserva } from '../../datos'
import { deTipo, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { BotonFinal, Facil } from '../facil'
import { BotonConfirmar } from '../piezas'
import { CSS_RESUMEN, Parte, Titular } from '../resumen'
import { Cobrar, TiraDeReservas, dondeYCuando, quienDe, type PropsModulo } from './comunes'

type Cargo = Registro<'cargo'>
type Producto = Registro<'producto'>

// ─── Las cuentas ─────────────────────────────────────────────────────────────
export const totalDeCargo = (c: Cargo) => c.datos.cantidad * c.datos.precio
export const faltaDeCargos = (cs: Cargo[]) => cs.filter(c => !c.datos.pagado).reduce((s, c) => s + totalDeCargo(c), 0)
const diaDeCargo = (c: Cargo): ISO => c.fecha ?? c.creado.slice(0, 10)

/** La clave de lo que se anotó sin reserva. */
export const SIN_RESERVA = 'sin-reserva'
export interface CuentaDeReserva { id: string; reserva?: Reserva; cargos: Cargo[]; total: number; falta: number }

/** Una cuenta por reserva con algo anotado: primero las que deben, y entre ellas la más nueva. */
export function cuentasDeConsumos(cargos: Cargo[], reservas: Reserva[]): CuentaDeReserva[] {
  const porId = new Map(reservas.map(r => [r.id, r]))
  const grupos = new Map<string, Cargo[]>()
  for (const c of cargos) { const id = c.reservaId ?? SIN_RESERVA; grupos.set(id, [...(grupos.get(id) ?? []), c]) }
  const dia = (x: CuentaDeReserva) => (x.reserva ? fechaDeReserva(x.reserva) : diaDeCargo(x.cargos[0]))
  return [...grupos].map(([id, cs]): CuentaDeReserva => ({ id, reserva: porId.get(id), cargos: cs, total: cs.reduce((s, c) => s + totalDeCargo(c), 0), falta: faltaDeCargos(cs) }))
    .sort((a, b) => Number(b.falta > 0) - Number(a.falta > 0) || dia(b).localeCompare(dia(a)))
}

/** Lo vendido en un día (AAAA-MM-DD) o en un mes (AAAA-MM), según cuándo se anotó. */
export function vendidoEn(cargos: Cargo[], periodo: string): { total: number; sinCobrar: number; porMetodo: Partial<Record<MetodoDePago, number>> } {
  const suyos = cargos.filter(c => diaDeCargo(c).startsWith(periodo))
  const porMetodo: Partial<Record<MetodoDePago, number>> = {}
  for (const c of suyos) if (c.datos.pagado) { const m = c.datos.metodo ?? 'OTRO'; porMetodo[m] = (porMetodo[m] ?? 0) + totalDeCargo(c) }
  return { total: suyos.reduce((s, c) => s + totalDeCargo(c), 0), sinCobrar: faltaDeCargos(suyos), porMetodo }
}

/** Tocar de nuevo el mismo producto suma al renglón sin pagar de hoy en vez de repetirlo. Si cambió el precio, va aparte. */
export const renglonDelProducto = (cargos: Cargo[], p: Producto, hoy: ISO) =>
  cargos.find(c => !c.datos.pagado && c.datos.productoId === p.id && c.datos.precio === p.datos.precio && diaDeCargo(c) === hoy)

/** Varias escrituras, una detrás de la otra. Corta en la primera que falla y dice cuántas entraron. */
export async function unoPorUno(pasos: (() => Promise<string | null>)[]): Promise<{ hechos: number; motivo: string | null }> {
  let hechos = 0
  for (const paso of pasos) {
    const motivo = await paso()
    if (motivo !== null) return { hechos, motivo }
    hechos++
  }
  return { hechos, motivo: null }
}

/** null si entraron todos; si no, qué quedó cobrado y que lo demás se puede reintentar. */
export const cobroAMedias = ({ hechos, motivo }: { hechos: number; motivo: string | null }, total: number): string | null =>
  motivo === null ? null
    : hechos === 0 ? motivo
      : `${hechos === 1 ? 'Quedó cobrado 1' : `Quedaron cobrados ${hechos}`} de ${total}. El siguiente no se pudo: ${motivo} Lo ya cobrado no se vuelve a cobrar.`

/** Los pasos para cobrar los renglones sin pagar. El aviso sale con el último. */
export const pasosDeCargos = (cargos: Cargo[], metodo: MetodoDePago, cambiar: PropsModulo['cambiar'], aviso?: string) =>
  cargos.filter(c => !c.datos.pagado).map((c, i, l) => () => cambiar(c, { datos: { ...c.datos, pagado: true, metodo } }, i === l.length - 1 ? aviso : undefined))

// ─── Piezas que también usan Cuentas, Packs y Entradas ───────────────────────
export const CSS_FILAS = `
  .alm-fila { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; padding: 12px 0; min-width: 0; }
  .alm-fila > .rv-item-cuerpo { flex: 1 1 190px; }
  .alm-fila .rv-item-titulo, .alm-fila .rv-item-sub { white-space: normal; overflow-wrap: anywhere; }
  .alm-acciones { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-left: auto; }
  .alm-monto { font-family: var(--rv-mono); font-size: 14px; font-weight: 600; color: var(--color-text); white-space: nowrap; }
  .alm-falta { color: var(--chip-warning-fg); font-weight: 600; }
  .alm-dos { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 16px; align-items: start; margin-top: 16px; }
  .alm-dos > div { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  .alm-botones { display: flex; flex-wrap: wrap; gap: 8px; }
  .alm-botones > .rv-btn { white-space: normal; text-align: left; max-width: 100%; }
  .alm-bloque { margin-top: 18px; }
  .alm-bloque > .rv-rotulo { margin-bottom: 8px; }
  @media (max-width: 900px) { .alm-dos { grid-template-columns: minmax(0, 1fr); } }
`

/** Una ventana con un formulario: se cierra recién cuando quedó guardado, y el motivo se ve adentro. */
export function Formulario({ titulo, bajada, boton, falta, onGuardar, onCerrar, children, ancho = 480 }: {
  titulo: string; bajada?: ReactNode; boton: string; ancho?: number
  /** Por qué todavía no se puede guardar. Se dice al tocar el botón. */
  falta?: string | null
  onGuardar: () => Promise<string | null>; onCerrar: () => void; children: ReactNode
}) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    if (guardando) return
    if (falta) { setError(falta); return }
    setError(''); setGuardando(true)
    const motivo = await onGuardar()
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo={titulo} bajada={bajada} ancho={ancho} onCerrar={onCerrar} onEnviar={() => { void guardar() }} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <button type="button" className="rv-btn" onClick={onCerrar}>Volver</button>
      <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}><Check size={15} aria-hidden /> {guardando ? 'Guardando…' : boton}</button>
    </>}>
      <div className="rv-pila">{children}</div>
    </Modal>
  )
}

// ─── La pantalla ─────────────────────────────────────────────────────────────
const CSS = `
  .can { max-width: 760px; }
  /* La cuenta es un ticket: lo consumido, renglón por renglón, y el total abajo. */
  .can-ticket { margin: 4px 0 18px; padding: 4px 16px 14px; background: #FFFDF5; color: #1B2233; border-radius: 6px 6px 0 0; -webkit-mask: radial-gradient(7px at 7px 100%, transparent 98%, #000) 0 0 / 14px 100% repeat-x; mask: radial-gradient(7px at 7px 100%, transparent 98%, #000) 0 0 / 14px 100% repeat-x; padding-bottom: 22px; }
  .can-ticket ul { list-style: none; margin: 0; padding: 0; }
  .can-ticket li { padding: 11px 0; border-bottom: 1px dashed #C9C3B0; }
  .can-ticket li > div:first-child { display: flex; justify-content: space-between; gap: 12px; font-size: 16px; font-weight: 600; } .can-ticket li > div:first-child span:last-child { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .can-ticket small { display: block; font-size: 14px; color: #555C6E; }
  .can-ticket li[data-pago='true'] > div:first-child { font-weight: 500; color: #555C6E; }
  .can-mas { display: flex; align-items: center; gap: 6px; margin-top: 8px; }
  .can-mas button { appearance: none; min-width: 44px; min-height: 44px; padding: 0 10px; border: 1px solid #C9C3B0; border-radius: 10px; background: #FFFFFF; color: #1B2233; font: inherit; font-size: 14.5px; font-weight: 600; cursor: pointer; display: inline-grid; place-items: center; }
  .can-mas button:disabled { opacity: 0.5; cursor: default; } .can-mas button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .can-mas b { min-width: 26px; text-align: center; font-size: 17px; font-variant-numeric: tabular-nums; } .can-mas > :nth-child(4) { margin-left: auto; }
  .can-total { display: flex; justify-content: space-between; align-items: baseline; padding-top: 12px; font-size: 16px; } .can-total b { font-size: 28px; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
  /* La barra: cada producto, un botón grande. */
  .can-barra { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
  .can-barra button { appearance: none; position: relative; min-height: 78px; padding: 10px 8px; border: 0; border-radius: 14px; background: #12275A; color: #FFFFFF; font: inherit; font-size: 15px; line-height: 1.2; font-weight: 700; cursor: pointer; overflow-wrap: anywhere; }
  .can-barra small { display: block; margin-top: 4px; font-size: 14px; font-weight: 500; color: #D5E2FB; font-variant-numeric: tabular-nums; }
  .can-barra em { position: absolute; top: -6px; right: -4px; min-width: 26px; height: 26px; padding: 0 7px; border-radius: 999px; display: grid; place-items: center; background: #FFC83D; color: #2E1D00; font-style: normal; font-size: 14px; }
  .can-barra button:active { transform: scale(0.97); } .can-barra button:disabled { opacity: 0.6; } .can-barra button:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  .can-barra button.can-suelto { background: transparent; color: var(--color-text); box-shadow: inset 0 0 0 2px var(--color-border); }
`

export default function Consumos({ negocio, reservas, clientes, modulo, registros, reservaInicial, crear, cambiar, borrar, onVerReserva }: PropsModulo) {
  const [abierta, setAbierta] = useState<string | null>(reservaInicial ?? null)
  // Lo que se está cobrando, por id: si falla a la mitad, reintentar toma solo lo que sigue sin pagar.
  const [cobrando, setCobrando] = useState<{ ids: string[]; titulo: string } | null>(null)
  const [producto, setProducto] = useState<Producto | 'nuevo' | null>(null)
  const [verCobradas, setVerCobradas] = useState(false)

  const cargos = deTipo(registros, 'cargo')
  const productos = deTipo(registros, 'producto').sort((a, b) => a.datos.nombre.localeCompare(b.datos.nombre))
  const cuentas = cuentasDeConsumos(cargos, reservas)
  const deben = cuentas.filter(c => c.falta > 0)
  const cobradas = cuentas.filter(c => c.falta === 0)
  const hoy = vendidoEn(cargos, HOY)
  const mes = vendidoEn(cargos, HOY.slice(0, 7))
  const mesNombre = MESES[partes(HOY).mes - 1]
  const medios = METODOS_DE_PAGO.filter(m => mes.porMetodo[m.id])
  const mayorMedio = Math.max(1, ...medios.map(m => mes.porMetodo[m.id] ?? 0))
  const falta = faltaDeCargos(cargos)

  const nombreDe = (c: Pick<CuentaDeReserva, 'id' | 'reserva'>) => (c.reserva ? quienDe(c.reserva, clientes) : c.id === SIN_RESERVA ? 'Sin reserva' : 'Una reserva anterior')
  const dondeDe = (c: Pick<CuentaDeReserva, 'reserva'>) => (c.reserva ? `${dondeYCuando(negocio, c.reserva)}${c.reserva.estado === 'cancelada' ? ' · cancelada' : ''}` : 'Ya no figura en la agenda del panel')
  const cobrarCuenta = (c: CuentaDeReserva) => setCobrando({ ids: c.cargos.filter(x => !x.datos.pagado).map(x => x.id), titulo: `Cobrarle a ${nombreDe(c)}` })

  const enCobro = cobrando ? cargos.filter(c => cobrando.ids.includes(c.id) && !c.datos.pagado) : []
  const reservaAbierta = abierta ? reservas.find(r => r.id === abierta) : undefined
  const cuentaAbierta: CuentaDeReserva | null = !abierta ? null
    : cuentas.find(c => c.id === abierta) ?? (reservaAbierta ? { id: abierta, reserva: reservaAbierta, cargos: [], total: 0, falta: 0 } : null)

  const fila = (c: CuentaDeReserva) => (
    <li key={c.id} className="res-persona">
      <button type="button" onClick={() => setAbierta(c.id)} aria-label={`Abrir la cuenta de ${nombreDe(c)}`}><span><b>{nombreDe(c)}</b><small>{dondeDe(c)}. {cuenta(c.cargos.length, 'consumo', 'consumos')}</small></span></button>
      {c.falta > 0 ? <button type="button" className="rv-btn aln-plata" onClick={() => cobrarCuenta(c)} aria-label={`Cobrarle ${pesos(c.falta)} a ${nombreDe(c)}`}>Cobrar {pesos(c.falta)}</button> : <small style={{ paddingRight: 6 }}>{pesos(c.total)}</small>}
    </li>
  )

  return (
    <div className="rv-pagina res can"><style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={<>Hoy vendiste <b>{pesos(hoy.total)}</b> y en {mesNombre}, {pesos(mes.total)}. Va aparte del alquiler: no cambia lo que debe la reserva.</>}>
        <span className="rv-sr">{modulo.label}: </span>{falta > 0 ? `Falta cobrar ${pesos(falta)}` : 'No te deben nada'}
      </Titular>
      <h2 style={{ marginTop: 0 }}>¿Quién consumió?</h2>
      <TiraDeReservas label="Anotar un consumo a" negocio={negocio} reservas={reservas} clientes={clientes} valor="" onChange={setAbierta} />
      {deben.length > 0 && <><h2>Cuentas abiertas</h2><ul className="res-lista">{deben.map(fila)}</ul></>}

      <h2>Tus precios</h2>
      {productos.length === 0 ? <Vacio titulo="Todavía no hay productos" texto="Cargá lo que más vendés, con su precio." accion={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setProducto('nuevo')}><Plus size={17} aria-hidden /> Agregar</button>} /> : <>
        <div className="can-barra">
          {productos.map(p => <button key={p.id} type="button" onClick={() => setProducto(p)} aria-label={`Editar ${p.datos.nombre}, ${pesos(p.datos.precio)}`}>{p.datos.nombre}<small>{pesos(p.datos.precio)}</small></button>)}
          <button type="button" className="can-suelto" onClick={() => setProducto('nuevo')}><Plus size={20} aria-hidden style={{ display: 'block', margin: '0 auto 4px' }} />Agregar</button>
        </div>
        <p style={{ margin: '10px 2px 0', fontSize: 14 }}>Tocá uno para cambiarlo. Lo ya anotado queda con el precio de antes.</p>
      </>}

      {medios.length > 0 && <><h2>Cómo te pagaron en {mesNombre}</h2><ul className="res-lista">{medios.map(m => <Parte key={m.id} nombre={m.label} valor={pesos(mes.porMetodo[m.id] ?? 0)} parte={(mes.porMetodo[m.id] ?? 0) / mayorMedio} detalle={hoy.porMetodo[m.id] ? `${pesos(hoy.porMetodo[m.id]!)} hoy` : undefined} />)}</ul></>}
      {cobradas.length > 0 && <>
        <button type="button" className="rv-btn" style={{ minHeight: 48, marginTop: 24 }} aria-expanded={verCobradas} onClick={() => setVerCobradas(!verCobradas)}>{verCobradas ? 'Ocultar las cobradas' : `Ver las ${cobradas.length} ya cobradas`}</button>
        {verCobradas && <ul className="res-lista" style={{ marginTop: 10 }}>{cobradas.slice(0, 30).map(fila)}</ul>}
      </>}

      {cuentaAbierta && (
        <VentanaCuenta key={cuentaAbierta.id} c={cuentaAbierta} titulo={nombreDe(cuentaAbierta)} bajada={dondeDe(cuentaAbierta)} productos={productos} crear={crear} cambiar={cambiar} borrar={borrar}
          onCobrarTodo={() => cobrarCuenta(cuentaAbierta)} onCobrarUno={x => setCobrando({ ids: [x.id], titulo: `Cobrar ${x.datos.concepto}` })}
          onVerReserva={cuentaAbierta.reserva ? () => onVerReserva(cuentaAbierta.id) : undefined} onCerrar={() => setAbierta(null)} />
      )}
      {producto && <FormProducto producto={producto === 'nuevo' ? null : producto} crear={crear} cambiar={cambiar} borrar={borrar} onCerrar={() => setProducto(null)} />}
      {/* Va último: queda encima de la cuenta abierta. */}
      {cobrando && (
        <Cobrar titulo={cobrando.titulo} bajada={`${cuenta(enCobro.length, 'consumo', 'consumos')}. No incluye el alquiler.`} monto={faltaDeCargos(enCobro)} onCerrar={() => setCobrando(null)}
          onCobrar={async metodo => cobroAMedias(await unoPorUno(pasosDeCargos(enCobro, metodo, cambiar, `Cobraste ${pesos(faltaDeCargos(enCobro))}`)), enCobro.length)} />
      )}
    </div>
  )
}

/** La cuenta de una reserva: los productos para sumar con un toque y el ticket con lo anotado. */
function VentanaCuenta({ c, titulo, bajada, productos, crear, cambiar, borrar, onCobrarTodo, onCobrarUno, onVerReserva, onCerrar }: Pick<PropsModulo, 'crear' | 'cambiar' | 'borrar'> & {
  c: CuentaDeReserva; titulo: string; bajada: string; productos: Producto[]
  onCobrarTodo: () => void; onCobrarUno: (c: Cargo) => void; onVerReserva?: () => void; onCerrar: () => void
}) {
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [conSuelto, setConSuelto] = useState(false)
  const [suelto, setSuelto] = useState({ concepto: '', cantidad: 1, precio: 0 })
  const hacer = async (accion: () => Promise<string | null>) => {
    if (ocupado) return false
    setOcupado(true); setError('')
    const motivo = await accion()
    setOcupado(false); setError(motivo ?? '')
    return motivo === null
  }
  const de = c.id === SIN_RESERVA ? {} : { reservaId: c.id }
  const cantidad = (x: Cargo, n: number) => hacer(() => cambiar(x, { datos: { ...x.datos, cantidad: n } }))
  const sumar = (p: Producto) => {
    const igual = renglonDelProducto(c.cargos, p, HOY)
    if (igual) return cantidad(igual, igual.datos.cantidad + 1)
    return hacer(() => crear({ tipo: 'cargo', ...de, fecha: HOY, datos: { concepto: p.datos.nombre, cantidad: 1, precio: p.datos.precio, pagado: false, productoId: p.id } }))
  }
  const sumarSuelto = async () => {
    const concepto = suelto.concepto.trim()
    if (!concepto || suelto.precio <= 0) { setError(!concepto ? 'Escribí qué consumió.' : 'Escribí el precio.'); return }
    if (await hacer(() => crear({ tipo: 'cargo', ...de, fecha: HOY, datos: { concepto, cantidad: suelto.cantidad, precio: suelto.precio, pagado: false } }))) { setSuelto({ concepto: '', cantidad: 1, precio: 0 }); setConSuelto(false) }
  }
  const orden = [...c.cargos].sort((a, b) => Number(a.datos.pagado) - Number(b.datos.pagado))
  return (
    <Modal titulo={titulo} bajada={bajada} ancho={520} onCerrar={onCerrar} pie={c.falta > 0
      ? <BotonFinal plata disabled={ocupado} onClick={onCobrarTodo}>Cobrar {pesos(c.falta)}</BotonFinal>
      : <button type="button" className="rv-btn" style={{ flex: '1 1 100%', minHeight: 52, borderRadius: 14, fontSize: 16 }} onClick={onCerrar}>Cerrar</button>}>
      <Facil>
        <div className="can-barra">
          {productos.map(p => { const n = renglonDelProducto(c.cargos, p, HOY)?.datos.cantidad; return <button key={p.id} type="button" disabled={ocupado} onClick={() => { void sumar(p) }} aria-label={`Sumar ${p.datos.nombre}, ${pesos(p.datos.precio)}${n ? `. Lleva ${n}` : ''}`}>{p.datos.nombre}<small>{pesos(p.datos.precio)}</small>{n && <em aria-hidden>{n}</em>}</button> })}
          <button type="button" className="can-suelto" aria-expanded={conSuelto} onClick={() => setConSuelto(!conSuelto)}><Pencil size={18} aria-hidden style={{ display: 'block', margin: '0 auto 4px' }} />Otra cosa</button>
        </div>
        {conSuelto && (
          <form className="rv-pila" noValidate onSubmit={e => { e.preventDefault(); void sumarSuelto() }}>
            <Campo label="Qué consumió" value={suelto.concepto} maxLength={80} onChange={v => setSuelto({ ...suelto, concepto: v })} />
            <div className="rv-dos">
              <CampoNumero label="Cantidad" valor={suelto.cantidad} min={1} onValor={v => setSuelto({ ...suelto, cantidad: v })} />
              <CampoNumero label="Precio de cada uno" plata valor={suelto.precio} onValor={v => setSuelto({ ...suelto, precio: v })} />
            </div>
            <button type="submit" className="rv-btn rv-btn--primario" disabled={ocupado} style={{ minHeight: 50 }}><Plus size={17} aria-hidden /> Sumar{suelto.precio > 0 ? ` ${pesos(suelto.precio * suelto.cantidad)}` : ''}</button>
          </form>
        )}
        {error && <p role="alert" className="rv-error" style={{ margin: 0 }}>{error}</p>}
        {orden.length === 0 ? <p className="aln-guia">Todavía no hay nada anotado.</p> : (
          <div className="can-ticket">
            <ul>{orden.map(x => (
              <li key={x.id} data-pago={x.datos.pagado}>
                <div><span>{x.datos.concepto}</span><span>{pesos(totalDeCargo(x))}</span></div>
                <small>{x.datos.cantidad} × {pesos(x.datos.precio)}{x.datos.pagado && `. Pagó${x.datos.metodo ? ` con ${(METODOS_DE_PAGO.find(m => m.id === x.datos.metodo)?.label ?? '').toLowerCase()}` : ''}`}</small>
                {!x.datos.pagado && <div className="can-mas">
                  <button type="button" disabled={ocupado} onClick={() => { void (x.datos.cantidad > 1 ? cantidad(x, x.datos.cantidad - 1) : hacer(() => borrar(x))) }} aria-label={x.datos.cantidad > 1 ? `Uno menos de ${x.datos.concepto}` : `Borrar ${x.datos.concepto}`}>{x.datos.cantidad > 1 ? <Minus size={17} aria-hidden /> : <Trash2 size={17} aria-hidden />}</button>
                  <b aria-live="polite">{x.datos.cantidad}</b>
                  <button type="button" disabled={ocupado} onClick={() => { void cantidad(x, x.datos.cantidad + 1) }} aria-label={`Uno más de ${x.datos.concepto}`}><Plus size={17} aria-hidden /></button>
                  {orden.filter(y => !y.datos.pagado).length > 1 && <button type="button" disabled={ocupado} onClick={() => onCobrarUno(x)} aria-label={`Cobrar solo ${x.datos.concepto}`}>Cobrar esto</button>}
                </div>}
              </li>
            ))}</ul>
            <div className="can-total"><span>{c.falta > 0 ? 'Falta cobrar' : 'Todo cobrado'}</span><b>{pesos(c.falta > 0 ? c.falta : c.total)}</b></div>
          </div>
        )}
        {onVerReserva && <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 15 }} onClick={onVerReserva}>Ver la reserva <ArrowRight size={16} aria-hidden /></button>}
      </Facil>
    </Modal>
  )
}

function FormProducto({ producto, crear, cambiar, borrar, onCerrar }: Pick<PropsModulo, 'crear' | 'cambiar' | 'borrar'> & { producto: Producto | null; onCerrar: () => void }) {
  const [nombre, setNombre] = useState(producto?.datos.nombre ?? '')
  const [precio, setPrecio] = useState(producto?.datos.precio ?? 0)
  const datos = { nombre: nombre.trim(), precio }
  return (
    <Formulario titulo={producto ? 'Editar producto' : 'Producto nuevo'} boton="Guardar" ancho={440} onCerrar={onCerrar}
      falta={!datos.nombre ? 'Escribí el nombre.' : precio <= 0 ? 'Escribí el precio.' : null}
      onGuardar={() => (producto ? cambiar(producto, { datos }, 'Producto guardado') : crear({ tipo: 'producto', datos }, 'Producto agregado'))}>
      <Campo label="Nombre" value={nombre} maxLength={80} onChange={setNombre} placeholder="Gaseosa" />
      <CampoNumero label="Precio" plata valor={precio} onValor={setPrecio} />
      {producto && <div><BotonConfirmar pregunta="¿Borrarlo de la lista?" si="Sí, borrar" onConfirmar={() => { void borrar(producto, 'Producto borrado'); onCerrar() }}><Trash2 size={16} aria-hidden /> Borrar de la lista</BotonConfirmar></div>}
    </Formulario>
  )
}
