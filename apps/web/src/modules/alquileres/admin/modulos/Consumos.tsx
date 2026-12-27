// Consumos: lo que se cobra aparte del alquiler (la cantina, la leña, el
// catering), anotado a la cuenta de cada reserva. No toca la plata de la
// reserva: cada renglón es un registro propio y se cobra acá.
import { useState, type ReactNode } from 'react'
import { ArrowRight, CalendarDays, Check, HandCoins, Minus, Pencil, Plus, Sun, Trash2 } from 'lucide-react'
import { MESES, partes, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Chip, Encabezado, Kpi, Modal, Nota, Seccion, Vacio } from '@/design-system/reservas/piezas'
import { HOY, METODOS_DE_PAGO, cuenta, fechaDeReserva, type MetodoDePago, type Reserva } from '../../datos'
import { deTipo, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
import { Cobrar, ElegirReserva, dondeYCuando, quienDe, type PropsModulo } from './comunes'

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
  const medios = METODOS_DE_PAGO.filter(m => mes.porMetodo[m.id] || hoy.porMetodo[m.id])

  const nombreDe = (c: Pick<CuentaDeReserva, 'id' | 'reserva'>) => (c.reserva ? quienDe(c.reserva, clientes) : c.id === SIN_RESERVA ? 'Sin reserva' : 'Una reserva anterior')
  const dondeDe = (c: Pick<CuentaDeReserva, 'reserva'>) => (c.reserva ? `${dondeYCuando(negocio, c.reserva)}${c.reserva.estado === 'cancelada' ? ' · cancelada' : ''}` : 'Ya no figura en la agenda del panel')
  const cobrarCuenta = (c: CuentaDeReserva) => setCobrando({ ids: c.cargos.filter(x => !x.datos.pagado).map(x => x.id), titulo: `Cobrarle a ${nombreDe(c)}` })

  const enCobro = cobrando ? cargos.filter(c => cobrando.ids.includes(c.id) && !c.datos.pagado) : []
  const reservaAbierta = abierta ? reservas.find(r => r.id === abierta) : undefined
  const cuentaAbierta: CuentaDeReserva | null = !abierta ? null
    : cuentas.find(c => c.id === abierta) ?? (reservaAbierta ? { id: abierta, reserva: reservaAbierta, cargos: [], total: 0, falta: 0 } : null)

  const fila = (c: CuentaDeReserva) => (
    <div key={c.id} className="alm-fila">
      <span className="rv-item-cuerpo">
        <span className="rv-item-titulo">{nombreDe(c)}</span>
        <span className="rv-item-sub">{dondeDe(c)}</span>
        <span className="rv-item-sub">{cuenta(c.cargos.length, 'consumo', 'consumos')} · total {pesos(c.total)}{c.falta > 0 && <> · <span className="alm-falta">falta {pesos(c.falta)}</span></>}</span>
      </span>
      <span className="alm-acciones">
        {c.falta === 0 && <Chip tono="ok">Cobrada</Chip>}
        <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbierta(c.id)} aria-label={`Abrir la cuenta de ${nombreDe(c)}`}>Abrir</button>
        {c.falta > 0 && <button type="button" className="rv-btn rv-btn--sm rv-btn--primario" onClick={() => cobrarCuenta(c)} aria-label={`Cobrarle ${pesos(c.falta)} a ${nombreDe(c)}`}>Cobrar</button>}
      </span>
    </div>
  )

  return (
    <div className="rv-pagina">
      <style>{CSS_FILAS}</style>
      <Encabezado titulo={modulo.label} bajada={modulo.para} />
      <div className="rv-kpis rv-kpis--3">
        <Kpi i={0} label="Falta cobrar" Icon={HandCoins} tono={deben.length ? 'aviso' : 'ok'} valor={pesos(faltaDeCargos(cargos))} nota={deben.length ? `en ${cuenta(deben.length, 'cuenta', 'cuentas')}` : 'nadie debe consumos'} />
        <Kpi i={1} label="Vendido hoy" Icon={Sun} valor={pesos(hoy.total)} nota={hoy.sinCobrar > 0 ? `${pesos(hoy.sinCobrar)} sin cobrar` : 'todo cobrado'} />
        <Kpi i={2} label={`Vendido en ${mesNombre}`} Icon={CalendarDays} valor={pesos(mes.total)} nota={mes.sinCobrar > 0 ? `${pesos(mes.sinCobrar)} sin cobrar` : 'todo cobrado'} />
      </div>
      <div style={{ marginTop: 16 }}><Nota tono="info">Esto se cobra aparte del alquiler: no cambia el total ni el saldo de la reserva.</Nota></div>

      <div className="alm-dos">
        <div>
          <Seccion titulo="Cuentas abiertas" bajada="Elegí una reserva para anotarle algo.">
            <ElegirReserva label="Anotar un consumo a" negocio={negocio} reservas={reservas} clientes={clientes} valor="" onChange={id => { if (id) setAbierta(id) }} />
            <div className="rv-lista" style={{ marginTop: 10 }}>
              {deben.map(fila)}
              {deben.length === 0 && <p className="rv-ayuda" style={{ margin: '6px 0 0' }}>Nadie debe consumos.</p>}
            </div>
          </Seccion>
          {cobradas.length > 0 && (
            <Seccion titulo="Ya cobradas" bajada={cuenta(cobradas.length, 'cuenta', 'cuentas')} acciones={<button type="button" className="rv-btn rv-btn--sm" aria-expanded={verCobradas} onClick={() => setVerCobradas(!verCobradas)}>{verCobradas ? 'Ocultar' : 'Ver'}</button>}>
              {verCobradas && <div className="rv-lista">{cobradas.slice(0, 30).map(fila)}</div>}
              {verCobradas && cobradas.length > 30 && <p className="ala-pie-nota">Se muestran las 30 más nuevas.</p>}
            </Seccion>
          )}
        </div>
        <div>
          <Seccion titulo="Productos y precios" bajada="Para sumarlos con un toque." acciones={<button type="button" className="rv-btn rv-btn--sm" onClick={() => setProducto('nuevo')}><Plus size={15} aria-hidden /> Agregar</button>}>
            {productos.length === 0 ? <Vacio titulo="Todavía no hay productos" texto="Cargá lo que más vendés, con su precio." /> : (
              <div className="rv-lista">
                {productos.map(p => (
                  <div key={p.id} className="alm-fila">
                    <span className="rv-item-cuerpo" style={{ flexBasis: 120 }}><span className="rv-item-titulo">{p.datos.nombre}</span></span>
                    <span className="alm-monto">{pesos(p.datos.precio)}</span>
                    <span className="alm-acciones">
                      <button type="button" className="rv-btn rv-btn--sm" onClick={() => setProducto(p)} aria-label={`Editar ${p.datos.nombre}`}><Pencil size={14} aria-hidden /></button>
                      <BotonConfirmar pregunta="¿Borrarlo de la lista?" si="Sí, borrar" onConfirmar={() => { void borrar(p, 'Producto borrado') }}><Trash2 size={14} aria-hidden /><span className="rv-sr">Borrar {p.datos.nombre}</span></BotonConfirmar>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <p className="ala-pie-nota">Cambiar un precio no toca lo que ya anotaste.</p>
          </Seccion>
          <Seccion titulo="Cómo te pagaron" bajada="Según el día en que se anotó el consumo.">
            <table className="rv-tabla">
              <thead><tr><th>Medio</th><th>Hoy</th><th>{mesNombre}</th></tr></thead>
              <tbody>
                {medios.map(m => <tr key={m.id}><td>{m.label}</td><td data-label="Hoy" className="rv-num">{pesos(hoy.porMetodo[m.id] ?? 0)}</td><td data-label="En el mes" className="rv-num">{pesos(mes.porMetodo[m.id] ?? 0)}</td></tr>)}
                <tr><td>Sin cobrar</td><td data-label="Hoy" className="rv-num">{pesos(hoy.sinCobrar)}</td><td data-label="En el mes" className="rv-num">{pesos(mes.sinCobrar)}</td></tr>
              </tbody>
            </table>
          </Seccion>
        </div>
      </div>

      {cuentaAbierta && (
        <VentanaCuenta key={cuentaAbierta.id} c={cuentaAbierta} titulo={nombreDe(cuentaAbierta)} bajada={dondeDe(cuentaAbierta)} productos={productos} crear={crear} cambiar={cambiar} borrar={borrar}
          onCobrarTodo={() => cobrarCuenta(cuentaAbierta)} onCobrarUno={x => setCobrando({ ids: [x.id], titulo: `Cobrar ${x.datos.concepto}` })}
          onVerReserva={cuentaAbierta.reserva ? () => onVerReserva(cuentaAbierta.id) : undefined} onCerrar={() => setAbierta(null)} />
      )}
      {producto && <FormProducto producto={producto === 'nuevo' ? null : producto} crear={crear} cambiar={cambiar} onCerrar={() => setProducto(null)} />}
      {/* Va último: queda encima de la cuenta abierta. */}
      {cobrando && (
        <Cobrar titulo={cobrando.titulo} bajada={`${cuenta(enCobro.length, 'consumo', 'consumos')}. No incluye el alquiler.`} monto={faltaDeCargos(enCobro)} onCerrar={() => setCobrando(null)}
          onCobrar={async metodo => cobroAMedias(await unoPorUno(pasosDeCargos(enCobro, metodo, cambiar, `Cobraste ${pesos(faltaDeCargos(enCobro))}`)), enCobro.length)} />
      )}
    </div>
  )
}

/** La cuenta de una reserva: lo anotado, los productos para sumar con un toque y uno suelto. */
function VentanaCuenta({ c, titulo, bajada, productos, crear, cambiar, borrar, onCobrarTodo, onCobrarUno, onVerReserva, onCerrar }: Pick<PropsModulo, 'crear' | 'cambiar' | 'borrar'> & {
  c: CuentaDeReserva; titulo: string; bajada: string; productos: Producto[]
  onCobrarTodo: () => void; onCobrarUno: (c: Cargo) => void; onVerReserva?: () => void; onCerrar: () => void
}) {
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [suelto, setSuelto] = useState({ concepto: '', cantidad: 1, precio: 0 })
  // Cada uno que entra deja el formulario como nuevo.
  const [sumados, setSumados] = useState(0)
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
    if (await hacer(() => crear({ tipo: 'cargo', ...de, fecha: HOY, datos: { concepto, cantidad: suelto.cantidad, precio: suelto.precio, pagado: false } }))) { setSuelto({ concepto: '', cantidad: 1, precio: 0 }); setSumados(n => n + 1) }
  }
  const orden = [...c.cargos].sort((a, b) => Number(a.datos.pagado) - Number(b.datos.pagado))
  return (
    <Modal titulo={titulo} bajada={bajada} ancho={620} onCerrar={onCerrar} pie={<>
      {onVerReserva && <button type="button" className="rv-btn rv-modal-izq" onClick={onVerReserva}>Ver la reserva <ArrowRight size={15} aria-hidden /></button>}
      <button type="button" className="rv-btn" onClick={onCerrar}>Cerrar</button>
      {c.falta > 0 && <button type="button" className="rv-btn rv-btn--primario" disabled={ocupado} onClick={onCobrarTodo}>Cobrar {pesos(c.falta)}</button>}
    </>}>
      {orden.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no hay nada anotado.</p> : (
        <div className="rv-lista">
          {orden.map(x => (
            <div key={x.id} className="alm-fila">
              <span className="rv-item-cuerpo">
                <span className="rv-item-titulo">{x.datos.concepto}</span>
                <span className="rv-item-sub">{x.datos.cantidad} × {pesos(x.datos.precio)} = {pesos(totalDeCargo(x))}</span>
              </span>
              <span className="alm-acciones">
                {x.datos.pagado ? <Chip tono="ok">Pagado{x.datos.metodo ? ` · ${METODOS_DE_PAGO.find(m => m.id === x.datos.metodo)?.label}` : ''}</Chip> : <>
                  <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado || x.datos.cantidad <= 1} onClick={() => { void cantidad(x, x.datos.cantidad - 1) }} aria-label={`Uno menos de ${x.datos.concepto}`}><Minus size={14} aria-hidden /></button>
                  <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado} onClick={() => { void cantidad(x, x.datos.cantidad + 1) }} aria-label={`Uno más de ${x.datos.concepto}`}><Plus size={14} aria-hidden /></button>
                  <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado} onClick={() => onCobrarUno(x)} aria-label={`Cobrar ${x.datos.concepto}`}>Cobrar</button>
                  <BotonConfirmar pregunta="¿Borrarlo?" si="Sí, borrar" onConfirmar={() => { void hacer(() => borrar(x)) }}><Trash2 size={14} aria-hidden /><span className="rv-sr">Borrar {x.datos.concepto}</span></BotonConfirmar>
                </>}
              </span>
            </div>
          ))}
        </div>
      )}
      {error && <p role="alert" className="rv-error" style={{ margin: '10px 0 0' }}>{error}</p>}
      <div className="alm-bloque">
        <div className="rv-rotulo">Sumar con un toque</div>
        {productos.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Cargá tus productos en esta misma pantalla y aparecen acá.</p> : (
          <div className="alm-botones">{productos.map(p => <button key={p.id} type="button" className="rv-btn rv-btn--sm" disabled={ocupado} onClick={() => { void sumar(p) }}><Plus size={14} aria-hidden /> {p.datos.nombre} · {pesos(p.datos.precio)}</button>)}</div>
        )}
      </div>
      <form className="alm-bloque rv-pila" noValidate onSubmit={e => { e.preventDefault(); void sumarSuelto() }} key={sumados}>
        <div className="rv-rotulo" style={{ marginBottom: 0 }}>O escribilo</div>
        <Campo label="Qué consumió" value={suelto.concepto} maxLength={80} onChange={v => setSuelto({ ...suelto, concepto: v })} />
        <div className="rv-dos">
          <CampoNumero label="Cantidad" valor={suelto.cantidad} min={1} onValor={v => setSuelto({ ...suelto, cantidad: v })} />
          <CampoNumero label="Precio de cada uno" plata valor={suelto.precio} onValor={v => setSuelto({ ...suelto, precio: v })} />
        </div>
        <button type="submit" className="rv-btn" disabled={ocupado} style={{ alignSelf: 'flex-start' }}><Plus size={15} aria-hidden /> Sumar{suelto.precio > 0 ? ` ${pesos(suelto.precio * suelto.cantidad)}` : ''}</button>
      </form>
    </Modal>
  )
}

function FormProducto({ producto, crear, cambiar, onCerrar }: Pick<PropsModulo, 'crear' | 'cambiar'> & { producto: Producto | null; onCerrar: () => void }) {
  const [nombre, setNombre] = useState(producto?.datos.nombre ?? '')
  const [precio, setPrecio] = useState(producto?.datos.precio ?? 0)
  const datos = { nombre: nombre.trim(), precio }
  return (
    <Formulario titulo={producto ? 'Editar producto' : 'Producto nuevo'} boton="Guardar" ancho={440} onCerrar={onCerrar}
      falta={!datos.nombre ? 'Escribí el nombre.' : precio <= 0 ? 'Escribí el precio.' : null}
      onGuardar={() => (producto ? cambiar(producto, { datos }, 'Producto guardado') : crear({ tipo: 'producto', datos }, 'Producto agregado'))}>
      <Campo label="Nombre" value={nombre} maxLength={80} onChange={setNombre} placeholder="Gaseosa" />
      <CampoNumero label="Precio" plata valor={precio} onValor={setPrecio} />
    </Formulario>
  )
}
