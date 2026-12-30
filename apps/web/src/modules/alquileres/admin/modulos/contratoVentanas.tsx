// Las ventanas de Contratos y cobros: cobrar un mes, el recibo, cargar o editar
// un contrato, terminarlo y su ficha.
import { useState } from 'react'
import { Pencil, Printer, RotateCcw, Trash2 } from 'lucide-react'
import { pesos } from '@/lib/reservas/precio'
import type { ISO } from '@/lib/reservas/fechas'
import { Area, Campo, Modal, Nota, Selector } from '@/design-system/reservas/piezas'
import { HOY, METODOS_DE_PAGO, capital, laUnidad, palabrasDe, type MetodoDePago, type NegocioAlquiler } from '../../datos'
import { cuotasDe, expensasDelMes, precioDelMes, type Cuota } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { ElegirMetodo } from '../facil'
import { BotonConfirmar } from '../piezas'
import { idCorto, type PropsModulo } from './comunes'
import { BotonWhatsApp, Dato, Ventana } from './contratoPiezas'
import {
  choqueDeContrato, choqueTxt, cobradosAfuera, cobradosAfueraTxt, conExpensas, conPago, datosDeForm, fechaTxt, filasDeRecibo, leToca, mesDe, mesesAnteriores, motivoDeNoCambiarExpensas, moverPeriodo, NO_ES_FACTURA,
  periodoTxt, plazoCumplido, precioActual, precioEditable, problemaDeContrato, problemaDePago, reciboHtml, reciboTexto, sinPago, type Contrato, type DatosContrato, type FormContrato,
} from './contratoCuentas'

export const CUOTA: Record<Cuota['estado'], { label: string; tono: 'ok' | 'aviso' | 'error' | 'gris' }> = {
  pagada: { label: 'Pagada', tono: 'ok' }, parcial: { label: 'Pagó una parte', tono: 'aviso' }, pendiente: { label: 'Por cobrar', tono: 'gris' }, vencida: { label: 'Vencida', tono: 'error' },
}
type Cambiar = PropsModulo['cambiar']
interface Base { negocio: NegocioAlquiler; lugar: string; onCerrar: () => void }

export function CobrarMes({ contrato: c, lugar, periodo, onCerrar, cambiar, onCobrado }: Base & { contrato: Contrato; periodo?: string; cambiar: Cambiar; onCobrado: (d: DatosContrato, pagoId: string) => void }) {
  const actual = mesDe(HOY)
  // Hasta el mes que viene, por si paga por adelantado.
  const hasta = moverPeriodo(periodo && periodo > actual ? periodo : actual, 1)
  const deben = cuotasDe(c.datos, HOY, hasta).filter(q => q.falta > 0)
  const primera = deben.find(q => q.periodo === periodo) ?? deben[0]
  const [mes, setMes] = useState(primera?.periodo ?? '')
  const [monto, setMonto] = useState(primera?.falta ?? 0)
  const [metodo, setMetodo] = useState<MetodoDePago>('TRANSFERENCIA')
  const [fecha, setFecha] = useState<ISO>(HOY)
  // Se decide al abrir: al anotar el último mes, la ventana pasa al recibo y no a este aviso.
  const [nada] = useState(!deben.length)
  const q = deben.find(x => x.periodo === mes)
  if (nada) return <Modal titulo="Cobrar" bajada={`${c.datos.inquilino} · ${lugar}`} ancho={440} onCerrar={onCerrar} pie={<button type="button" className="rv-btn" onClick={onCerrar}>Volver</button>}><p style={{ margin: 0 }}>No le queda nada por pagar.</p></Modal>
  const queda = q ? q.falta - monto : 0
  return (
    <Ventana plata titulo="Cobrar" bajada={`${c.datos.inquilino}, ${lugar}`} boton={monto > 0 ? `Cobré ${pesos(monto)}` : 'Cobré'} bloqueado={problemaDePago(q, monto, fecha, HOY)} ancho={480} onCerrar={onCerrar}
      onListo={() => {}}
      onGuardar={async () => {
        const id = idCorto()
        const d = conPago(c.datos, { id, periodo: mes, monto, metodo, fecha })
        const motivo = await cambiar(c, { datos: d }, 'Pago anotado')
        if (motivo === null) onCobrado(d, id)
        return motivo
      }}>
      <h3>¿Qué mes?</h3>
      <div className="aln-medios" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="group" aria-label="Qué mes">{deben.map(x => <button key={x.periodo} type="button" className="aln-medio" aria-pressed={mes === x.periodo} onClick={() => { setMes(x.periodo); setMonto(x.falta) }}>{capital(periodoTxt(x.periodo))}<small>{x.pagado > 0 ? 'faltan ' : ''}{pesos(x.falta)}{x.estado === 'vencida' ? ', vencido' : ''}</small></button>)}</div>
      <CampoNumero key={mes} label="¿Cuánto te pagó?" plata valor={monto} onValor={setMonto} ayuda={monto > 0 && queda > 0 ? `Va a quedar debiendo ${pesos(queda)} de ese mes.` : 'Si te pagó una parte, escribí esa parte.'} />
      <ElegirMetodo valor={metodo} onChange={setMetodo} />
      <Campo label="¿Qué día?" type="date" value={fecha} max={HOY} onChange={setFecha} />
    </Ventana>
  )
}

export function Recibo({ negocio, lugar, datos, pagoId, recien, onCerrar }: Base & { datos: DatosContrato; pagoId: string; recien?: boolean }) {
  const [error, setError] = useState('')
  const filas = filasDeRecibo(datos, lugar, pagoId)
  const imprimir = () => {
    const w = window.open('', '_blank')
    if (!w) { setError('El navegador no dejó abrir la ventana para imprimir. Permitila y probá de nuevo.'); return }
    setError('')
    w.document.write(reciboHtml(negocio, filas))
    w.document.close()
    w.focus()
    w.print()
  }
  return (
    <Modal titulo={recien ? 'Pago anotado' : 'Recibo'} bajada={recien ? 'Si te lo pide, acá tenés el recibo.' : undefined} ancho={480} onCerrar={onCerrar} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <BotonWhatsApp className="rv-btn" telefono={datos.telefono} quien={datos.inquilino} texto={reciboTexto(negocio, filas)}>Mandar por WhatsApp</BotonWhatsApp>
      <button type="button" className="rv-btn" onClick={imprimir}><Printer size={15} aria-hidden /> Imprimir</button>
      <button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button>
    </>}>
      <dl className="alct-datos">{filas.map(([k, v]) => <Dato key={k} label={k}>{v}</Dato>)}</dl>
      <p className="ala-pie-nota">{NO_ES_FACTURA} Por WhatsApp no se manda solo: se abre escrito.</p>
    </Modal>
  )
}

const INDICES = ['IPC', 'ICL', 'Porcentaje fijo', 'A convenir']
const CADA = [0, 1, 2, 3, 4, 6, 12]
export function FormularioContrato({ negocio, contratos, contrato: antes, recursoId, onCerrar, crear, cambiar }: Omit<Base, 'lugar'> & { contratos: Contrato[]; contrato?: Contrato; recursoId?: string } & Pick<PropsModulo, 'crear' | 'cambiar'>) {
  const d = antes?.datos
  const palabras = palabrasDe(negocio)
  const mensual = (id: string) => negocio.propiedades.find(p => p.id === id)?.mensual
  const [f, setF] = useState<FormContrato>(() => ({
    inquilino: d?.inquilino ?? '', telefono: d?.telefono ?? '', email: d?.email ?? '', documento: d?.documento ?? '', garante: d?.garante ?? '', patente: d?.patente ?? '',
    recursoId: antes?.recursoId ?? recursoId ?? '', inicio: d?.inicio ?? HOY, fin: d?.fin ?? '', diaPago: d?.diaPago ?? 10,
    precio: d ? precioActual(d, HOY) : mensual(recursoId ?? '')?.precioMes ?? 0, precioDesde: d?.precios[0]?.desde ?? mesDe(HOY), expensas: 0,
    cadaMeses: d?.cadaMeses ?? 0, indice: d?.indice ?? 'A convenir', deposito: d?.deposito ?? mensual(recursoId ?? '')?.deposito ?? 0, notas: d?.notas ?? '', anteriores: '',
  }))
  const set = <K extends keyof FormContrato>(k: K, v: FormContrato[K]) => setF(a => ({ ...a, [k]: v }))
  const elegirLugar = (id: string) => setF(a => {
    // El precio y el depósito de la ficha del lugar, salvo que ya se haya escrito otro.
    const previo = mensual(a.recursoId), nuevo = mensual(id)
    if (antes) return { ...a, recursoId: id }
    return { ...a, recursoId: id, precio: !a.precio || a.precio === previo?.precioMes ? nuevo?.precioMes ?? a.precio : a.precio, deposito: !a.deposito || a.deposito === previo?.deposito ? nuevo?.deposito ?? a.deposito : a.deposito }
  })
  const viejos = mesesAnteriores(f.inicio, f.fin, HOY)
  const conPrecio = precioEditable(antes)
  const desdes = f.inicio ? [...viejos.slice(-36), ...(mesDe(f.inicio) >= mesDe(HOY) ? [mesDe(f.inicio)] : [mesDe(HOY)])] : []
  const desde = desdes.includes(f.precioDesde) ? f.precioDesde : desdes[0] ?? mesDe(HOY)
  const aGuardar = { ...f, precioDesde: desde }
  const esCochera = negocio.rubro === 'cochera'
  return (
    <Ventana titulo={antes ? 'Editar contrato' : 'Nuevo contrato'} bajada={antes?.datos.inquilino} boton="Guardar" bloqueado={problemaDeContrato(aGuardar, contratos, HOY, antes)} ancho={640} onCerrar={onCerrar}
      onGuardar={() => {
        const datos = datosDeForm(aGuardar, HOY, idCorto, antes)
        // El lugar no se cambia después: es otro contrato.
        return antes ? cambiar(antes, { datos }, 'Contrato guardado') : crear({ tipo: 'contrato', estado: 'vigente', recursoId: f.recursoId, datos }, 'Contrato guardado')
      }}>
      <h3 className="rv-h3">Quién alquila</h3>
      <div className="rv-dos">
        <Campo label={capital(palabras.cliente)} value={f.inquilino} onChange={v => set('inquilino', v)} maxLength={120} placeholder={negocio.rubro === 'oficina-mes' ? 'Persona o empresa' : 'Nombre y apellido'} />
        <Campo label="WhatsApp" type="tel" inputMode="tel" value={f.telefono} onChange={v => set('telefono', v)} maxLength={40} placeholder="Con característica" />
        <Campo label="Email (si querés)" type="email" inputMode="email" value={f.email} onChange={v => set('email', v)} maxLength={160} />
        <Campo label={negocio.rubro === 'oficina-mes' ? 'CUIT o DNI (si querés)' : 'DNI o CUIT (si querés)'} value={f.documento} onChange={v => set('documento', v)} maxLength={40} />
        {esCochera && <Campo label="Patente (si querés)" value={f.patente} onChange={v => set('patente', v.toUpperCase())} maxLength={20} placeholder="AB 123 CD" ayuda="Para saber de quién es un auto." />}
        {negocio.rubro === 'depto-mes' && <Campo label="Garante (si querés)" value={f.garante} onChange={v => set('garante', v)} maxLength={160} placeholder="Nombre y teléfono" />}
      </div>
      <h3 className="rv-h3">Qué alquila y hasta cuándo</h3>
      {antes ? <p className="rv-ayuda" style={{ margin: 0 }}>{negocio.propiedades.find(p => p.id === antes.recursoId)?.nombre ?? 'Sin lugar'}. Si se muda a {palabras.genero === 'm' ? 'otro' : 'otra'}, terminá este contrato y cargá uno nuevo.</p>
        : <Selector label={capital(palabras.unidad)} valor={f.recursoId} onChange={elegirLugar} opciones={[{ id: '', label: palabras.genero === 'm' ? 'Elegí uno' : 'Elegí una' }, ...negocio.propiedades.map(p => ({ id: p.id, label: p.nombre }))]} />}
      <div className="rv-dos">
        <Campo label="Desde" type="date" value={f.inicio} onChange={v => set('inicio', v)} />
        <Campo label="Hasta (si tiene fin)" type="date" value={f.fin} min={f.inicio} onChange={v => set('fin', v)} ayuda="El día que se va. Vacío: sin fecha de fin." />
      </div>
      <h3 className="rv-h3">Cuánto y cuándo paga</h3>
      <div className="rv-dos">
        {conPrecio && <CampoNumero label="Precio por mes" plata valor={f.precio} onValor={v => set('precio', v)} />}
        {!antes && <CampoNumero label="Expensas por mes (si las cobrás)" plata valor={f.expensas} onValor={v => set('expensas', v)} />}
        <CampoNumero label="Día de pago" valor={f.diaPago} onValor={v => set('diaPago', v)} ayuda="Hasta qué día puede pagar, del 1 al 28." error={f.diaPago < 1 || f.diaPago > 28 ? 'Va del 1 al 28.' : undefined} />
        <CampoNumero label="Depósito" plata valor={f.deposito} onValor={v => set('deposito', v)} ayuda="No cuenta como ingreso: se devuelve." />
      </div>
      {!conPrecio && <Nota>El precio es {pesos(f.precio)}. Ya hay meses cobrados o un aumento, así que el precio nuevo va en Aumentos.</Nota>}
      {conPrecio && viejos.length > 0 && <Selector label="Paga ese precio desde" valor={desde} onChange={v => set('precioDesde', v)} opciones={desdes.map(p => ({ id: p, label: capital(periodoTxt(p)) }))} ayuda="Desde el último aumento. De ahí se cuenta el próximo." />}
      {!antes && viejos.length > 0 && <Selector label={viejos.length === 1 ? `¿Ya te pagó ${periodoTxt(viejos[0])}?` : `¿Ya te pagó los ${viejos.length} meses anteriores?`} valor={f.anteriores} onChange={v => set('anteriores', v)}
        opciones={[{ id: '', label: 'Elegí' }, { id: 'pagos', label: 'Sí, están todos pagos' }, { id: 'debe', label: 'No, debe alguno: lo anoto después' }]} ayuda={f.anteriores === 'pagos' ? 'Se anotan como cobrados con ese precio.' : f.anteriores === 'debe' ? 'Van a figurar todos como vencidos. Anotá los que sí te pagó desde Cobros.' : undefined} />}
      <div className="rv-dos">
        <Selector label="Aumenta" valor={f.cadaMeses} onChange={v => set('cadaMeses', v)} opciones={[...new Set([...CADA, f.cadaMeses])].sort((a, b) => a - b).map(n => ({ id: n, label: n === 0 ? 'No quedó pactado' : n === 1 ? 'Todos los meses' : `Cada ${n} meses` }))} />
        {f.cadaMeses > 0 && <Selector label="Según" valor={f.indice} onChange={v => set('indice', v)} opciones={[...new Set([...INDICES, ...(f.indice ? [f.indice] : [])])].map(x => ({ id: x, label: x }))} />}
      </div>
      <Area label="Notas" value={f.notas} onChange={v => set('notas', v)} maxLength={1000} placeholder={esCochera ? 'Control 0231, llave del portón' : 'Lo que quieras recordar'} />
    </Ventana>
  )
}

export function CambiarExpensas({ contrato: c, lugar, onCerrar, cambiar }: Base & { contrato: Contrato; cambiar: Cambiar }) {
  const actual = mesDe(HOY)
  const inicio = mesDe(c.datos.inicio)
  // Desde hace un año (o desde que empezó) hasta dentro de seis meses; arranca en el primero sin nada cobrado.
  const meses = Array.from({ length: 19 }, (_, i) => moverPeriodo(actual, i - 12)).filter(p => p >= inicio)
  const opciones = meses.length ? meses : [inicio]
  const ultimo = c.datos.pagos.map(p => p.periodo).sort().at(-1) ?? ''
  const [desde, setDesde] = useState(opciones.find(p => p >= actual && p > ultimo) ?? opciones[opciones.length - 1])
  const [monto, setMonto] = useState(expensasDelMes(c.datos, desde))
  const sigue = [...(c.datos.expensas ?? [])].sort((a, b) => a.desde.localeCompare(b.desde)).find(e => e.desde > desde)
  return (
    <Ventana titulo="Cambiar expensas" bajada={`${c.datos.inquilino} · ${lugar}`} boton="Guardar" ancho={480} bloqueado={motivoDeNoCambiarExpensas(c.datos, desde, monto)} onCerrar={onCerrar} onGuardar={() => cambiar(c, { datos: conExpensas(c.datos, desde, monto) }, 'Expensas guardadas')}>
      <div className="rv-dos">
        <CampoNumero label="Expensas por mes" plata valor={monto} onValor={setMonto} ayuda="En 0 si no las cobrás más." />
        <Selector label="Desde" valor={desde} onChange={setDesde} opciones={opciones.map(p => ({ id: p, label: capital(periodoTxt(p)) }))} />
      </div>
      <p className="rv-ayuda" style={{ margin: 0 }}>{sigue ? `Valen hasta ${periodoTxt(moverPeriodo(sigue.desde, -1))}: desde ${periodoTxt(sigue.desde)} ya cargaste ${pesos(sigue.monto)}.` : 'Valen desde ese mes hasta que las cambies.'} Los meses que ya cobraste quedan como están.</p>
    </Ventana>
  )
}

export function TerminarContrato({ contrato: c, negocio, lugar, onCerrar, cambiar }: Base & { contrato: Contrato; cambiar: Cambiar }) {
  const [fecha, setFecha] = useState<string>(c.datos.fin && c.datos.fin < HOY ? c.datos.fin : HOY)
  const [devuelto, setDevuelto] = useState<'' | 'si' | 'no'>('')
  const [cuando, setCuando] = useState<string>(HOY)
  const datos: DatosContrato = { ...c.datos, terminadoEl: fecha || HOY, ...(devuelto === 'si' ? { depositoDevueltoEl: cuando } : {}) }
  const cuotas = cuotasDe(datos, HOY).filter(q => q.falta > 0)
  const deuda = cuotas.reduce((s, q) => s + q.falta, 0)
  const afuera = fecha ? cobradosAfuera(c.datos.pagos, c.datos.inicio, fecha) : []
  const conDeposito = c.datos.deposito > 0 && !c.datos.depositoDevueltoEl
  const bloqueado = !fecha ? 'Elegí qué día se fue.' : fecha > HOY ? 'Todavía no llegó ese día. Si ya sabés cuándo se va, ponelo como fecha de fin en Editar.'
    : fecha < c.datos.inicio ? 'No puede ser antes de que empiece el contrato.' : afuera.length ? cobradosAfueraTxt(afuera)
      : conDeposito && !devuelto ? 'Decinos si ya devolviste el depósito.' : devuelto === 'si' && (!cuando || cuando > HOY) ? 'Revisá qué día devolviste el depósito.' : null
  return (
    <Ventana titulo="Terminar contrato" bajada={`${c.datos.inquilino} · ${lugar}`} boton="Terminar contrato" bloqueado={bloqueado} ancho={480} onCerrar={onCerrar} onGuardar={() => cambiar(c, { estado: 'terminado', datos }, 'Contrato terminado')}>
      <Campo label="Qué día se fue" type="date" value={fecha} min={c.datos.inicio} max={HOY} onChange={setFecha} ayuda={`Desde ese día ${laUnidad(palabrasDe(negocio))} queda libre. El mes en que se va cuenta entero.`} />
      {deuda > 0 ? <Nota tono="aviso">Queda debiendo {pesos(deuda)} ({cuotas.map(q => periodoTxt(q.periodo)).join(', ')}). No se marca como cobrado: lo podés seguir cobrando después.</Nota> : <Nota>No queda debiendo nada.</Nota>}
      {conDeposito && <Selector label={`Depósito de ${pesos(c.datos.deposito)}`} valor={devuelto} onChange={setDevuelto} opciones={[{ id: '', label: 'Elegí' }, { id: 'si', label: 'Ya se lo devolví' }, { id: 'no', label: 'Todavía no se lo devolví' }]} />}
      {devuelto === 'si' && <Campo label="Qué día se lo devolviste" type="date" value={cuando} max={HOY} onChange={setCuando} />}
    </Ventana>
  )
}

export function Ficha({ contrato: c, contratos, lugar, onCerrar, cambiar, borrar, onCobrar, onRecibo, onEditar, onExpensas, onTerminar }: Base & { contrato: Contrato; contratos: Contrato[]; onCobrar: (periodo: string) => void; onRecibo: (pagoId: string) => void; onEditar: () => void; onExpensas: () => void; onTerminar: () => void } & Pick<PropsModulo, 'cambiar' | 'borrar'>) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const d = c.datos
  const hacer = async (accion: () => Promise<string | null>, alListo?: () => void) => {
    if (guardando) return
    setError(''); setGuardando(true)
    const motivo = await accion()
    setGuardando(false)
    if (motivo === null) alListo?.()
    else setError(motivo)
  }
  const primeraQueDebe = cuotasDe(d, HOY).find(q => q.falta > 0)?.periodo ?? d.pagos.map(p => p.periodo).sort().at(-1) ?? null
  const [viendo, setViendo] = useState<string | null>(primeraQueDebe)
  const ultimoPago = d.pagos.map(p => p.periodo).sort().at(-1) ?? ''
  const cuotas = cuotasDe(d, HOY, ultimoPago > mesDe(HOY) ? ultimoPago : mesDe(HOY))
  const toca = c.estado === 'vigente' ? leToca(c) : null
  const reabrir = () => {
    const resto = { ...d }
    delete resto.terminadoEl
    const choque = choqueDeContrato(contratos, { id: c.id, recursoId: c.recursoId ?? '', inicio: d.inicio, fin: d.fin && d.fin > HOY ? d.fin : undefined }, HOY)
    if (choque) { setError(choqueTxt(choque, HOY)); return }
    void hacer(() => cambiar(c, { estado: 'vigente', datos: resto }, 'Contrato vigente otra vez'))
  }
  return (
    <Modal titulo={d.inquilino} bajada={`${lugar} · ${d.telefono || 'sin teléfono'}`} ancho={640} onCerrar={onCerrar} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <BotonWhatsApp className="rv-btn" telefono={d.telefono} quien={d.inquilino} texto={`Hola ${d.inquilino}`} />
      {c.estado === 'vigente' ? <>
        <button type="button" className="rv-btn" onClick={onTerminar}>Terminar</button>
        <button type="button" className="rv-btn rv-btn--primario" onClick={onEditar}><Pencil size={15} aria-hidden /> Editar</button>
      </> : <button type="button" className="rv-btn" disabled={guardando} onClick={reabrir}><RotateCcw size={15} aria-hidden /> Volver a abrirlo</button>}
    </>}>
      <div className="rv-pila">
        {plazoCumplido(c, HOY) && <Nota tono="aviso">El plazo terminó el {fechaTxt(d.fin!)} y ya no se suman meses para cobrar. Si sigue, tocá Editar y poné otra fecha de fin (o dejala vacía). Si se fue, tocá Terminar.</Nota>}
        <dl className="alct-datos">
          <Dato label="Contrato">{fechaTxt(d.inicio)} {d.fin ? `al ${fechaTxt(d.fin)}` : 'en adelante'}{c.estado === 'terminado' && d.terminadoEl ? ` · se fue el ${fechaTxt(d.terminadoEl)}` : ''}</Dato>
          <Dato label="Paga por mes">{pesos(precioActual(d, HOY))}{expensasDelMes(d, mesDe(HOY)) ? ` + ${pesos(expensasDelMes(d, mesDe(HOY)))} de expensas` : ''}, hasta el {d.diaPago}{c.estado === 'vigente' && <> · <button type="button" className="rv-link" onClick={onExpensas}>Cambiar expensas</button></>}</Dato>
          <Dato label="Aumento">{d.cadaMeses > 0 ? `Cada ${d.cadaMeses === 1 ? 'mes' : `${d.cadaMeses} meses`}, ${d.indice || 'a convenir'}${toca ? `. Le toca en ${periodoTxt(toca)}` : ''}` : 'No quedó pactado'}</Dato>
          <Dato label="Depósito">{d.deposito > 0 ? `${pesos(d.deposito)}${d.depositoDevueltoEl ? ` · devuelto el ${fechaTxt(d.depositoDevueltoEl)}` : ' · sin devolver'}` : 'Sin depósito'}</Dato>
          {d.patente && <Dato label="Patente">{d.patente}</Dato>}
          {d.documento && <Dato label="Documento o CUIT">{d.documento}</Dato>}
          {d.garante && <Dato label="Garante">{d.garante}</Dato>}
          {d.email && <Dato label="Email">{d.email}</Dato>}
          {d.notas && <Dato label="Notas">{d.notas}</Dato>}
        </dl>
        {c.estado === 'terminado' && d.deposito > 0 && !d.depositoDevueltoEl && <div><BotonConfirmar pregunta="¿Se lo devolviste hoy?" si="Sí, hoy" onConfirmar={() => void hacer(() => cambiar(c, { datos: { ...d, depositoDevueltoEl: HOY } }, 'Depósito devuelto'))}>Devolví el depósito</BotonConfirmar></div>}
        <div>
          <h3 className="rv-h3" style={{ marginBottom: 8 }}>Mes por mes</h3>
          <div className="ctr-meses">{cuotas.map(q => <button key={q.periodo} type="button" data-estado={q.estado} aria-pressed={viendo === q.periodo} onClick={() => setViendo(viendo === q.periodo ? null : q.periodo)} aria-label={`${capital(periodoTxt(q.periodo))}: ${CUOTA[q.estado].label}`}><b>{periodoTxt(q.periodo).slice(0, 3)}</b>{q.periodo.slice(0, 4)}</button>)}</div>
          {cuotas.filter(q => q.periodo === viendo).map(q => (
            <div key={q.periodo} className="ctr-mes">
              <p><b>{capital(periodoTxt(q.periodo))}: {CUOTA[q.estado].label.toLowerCase()}.</b> {pesos(precioDelMes(d, q.periodo))}{expensasDelMes(d, q.periodo) ? ` más ${pesos(expensasDelMes(d, q.periodo))} de expensas` : ''}. Vence el {fechaTxt(q.vence)}{q.falta > 0 && q.pagado > 0 ? `; faltan ${pesos(q.falta)}` : ''}.</p>
              {d.pagos.filter(p => p.periodo === q.periodo).map(p => (
                <div key={p.id} className="ctr-pago">
                  <span>Pagó {pesos(p.monto)} el {fechaTxt(p.fecha)}, {(METODOS_DE_PAGO.find(m => m.id === p.metodo)?.label ?? 'otro').toLowerCase()}</span>
                  <button type="button" className="rv-btn" onClick={() => onRecibo(p.id)} aria-label={`Recibo de ${pesos(p.monto)} de ${periodoTxt(q.periodo)}`}>Recibo</button>
                  <BotonConfirmar className="rv-btn" pregunta={`¿Deshacer el pago de ${pesos(p.monto)}?`} si="Sí, deshacer" onConfirmar={() => void hacer(() => cambiar(c, { datos: sinPago(d, p.id) }, 'Pago deshecho'))}>Deshacer</BotonConfirmar>
                </div>
              ))}
              {q.falta > 0 && <button type="button" className="rv-btn aln-plata ctr-cobre" onClick={() => onCobrar(q.periodo)} aria-label={`Cobré ${periodoTxt(q.periodo)}`}>Cobrar {pesos(q.falta)}</button>}
            </div>
          ))}
          {cuotas.length === 0 && <p style={{ margin: '8px 0 0', fontSize: 15 }}>Todavía no empezó: no hay meses para cobrar.</p>}
        </div>
        {d.pagos.length === 0 && <div><BotonConfirmar className="rv-btn rv-btn--sm rv-btn--peligro" pregunta="¿Borrar este contrato? No se puede recuperar." si="Sí, borrar" onConfirmar={() => void hacer(() => borrar(c, 'Contrato borrado'), onCerrar)}><Trash2 size={15} aria-hidden /> Lo cargué por error: borrarlo</BotonConfirmar></div>}
      </div>
    </Modal>
  )
}
