// Equipos: cuántos hay de cada uno y cuáles salen con cada reserva, para no
// prometer dos veces lo mismo. Se ve como el tablero del taller: lo que está,
// colgado; lo prestado, con su silueta; lo roto, en rojo. El precio es un dato:
// acá no se cobra.
import { useState } from 'react'
import { ArchiveX, Armchair, Camera, Check, Drum, Eye, Guitar, HandHelping, Lightbulb, Mic, Minus, Monitor, Package, Pencil, Piano, Plus, Projector, Speaker, Trash2, Wrench, type LucideIcon } from 'lucide-react'
import { hhmm } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Nota } from '@/design-system/reservas/piezas'
import { AHORA, HOY, cuenta, fechaDeReserva, type NegocioAlquiler, type Reserva } from '../../datos'
import { modulosPrendidos } from '../../datos/modulos'
import { deTipo, equiposLibres, type DatosDe, type Registro } from '../../datos/registros'
import { CampoNumero } from '../configuracion/comun'
import { Pregunta, type Respuesta } from '../facil'
import { CSS_RESUMEN, Titular } from '../resumen'
import { TiraDeReservas, dondeYCuando, quienDe, reservasVigentes, type PropsModulo } from './comunes'
import { Ventana } from './contratoPiezas'

type Equipo = Registro<'equipo'>
type Uso = Registro<'uso'>

/** Los que se le pueden sumar a esa reserva: los libres a esa hora, menos los que ella ya tiene (pedidos o rotos). */
export function quedanPara(registros: Registro[], reservas: Reserva[], equipoId: string, r: Reserva): number {
  const suyos = deTipo(registros, 'uso').filter(u => u.reservaId === r.id && u.datos.equipoId === equipoId && u.estado !== 'devuelto').reduce((s, u) => s + u.datos.cantidad, 0)
  return Math.max(0, equiposLibres(registros, reservas, equipoId, r) - suyos)
}

/** Lo pedido y sin devolver, por reserva: primero la que se vino a ver, después por fecha. Las canceladas no se llevan nada. */
export function pedidosPorReserva(registros: Registro[], reservas: Reserva[], primero?: string): { reserva: Reserva; usos: Uso[] }[] {
  const usos = deTipo(registros, 'uso').filter(u => u.estado === 'pedido')
  return reservas.filter(r => r.estado !== 'cancelada' && (r.id === primero || usos.some(u => u.reservaId === r.id)))
    .map(reserva => ({ reserva, usos: usos.filter(u => u.reservaId === reserva.id) }))
    .sort((a, b) => Number(b.reserva.id === primero) - Number(a.reserva.id === primero) || fechaDeReserva(a.reserva).localeCompare(fechaDeReserva(b.reserva)) || (a.reserva.inicio ?? 0) - (b.reserva.inicio ?? 0))
}

/** Las reservas de hoy en adelante que se quedarían sin lo prometido si hubiera esa cantidad. */
export function quedanCortas(registros: Registro[], reservas: Reserva[], equipoId: string, cantidad: number, hoy: string): Reserva[] {
  const con = registros.map(x => (x.id === equipoId ? { ...x, datos: { ...x.datos, cantidad } } as Registro : x))
  return pedidosPorReserva(registros, reservas).filter(p => (p.reserva.salida ?? p.reserva.fecha ?? '') >= hoy)
    .filter(p => { const pide = p.usos.filter(u => u.datos.equipoId === equipoId).reduce((s, u) => s + u.datos.cantidad, 0); return pide > 0 && pide > equiposLibres(con, reservas, equipoId, p.reserva) }).map(p => p.reserva)
}

const rotosDe = (registros: Registro[], equipoId: string) => deTipo(registros, 'uso').filter(u => u.estado === 'roto' && u.datos.equipoId === equipoId).reduce((s, u) => s + u.datos.cantidad, 0)
const cuandoTxt = (n: NegocioAlquiler) => (n.tipo === 'estadia' ? 'en esas fechas' : 'a esa hora')

/** Ya empezó: lo que pidió no está en su lugar. */
const empezo = (r: Reserva) => fechaDeReserva(r) < HOY || (fechaDeReserva(r) === HOY && (r.inicio ?? 0) <= AHORA)
/** Ya terminó y no lo devolvió. */
const termino = (r: Reserva) => { const fin = r.salida ?? r.fecha ?? ''; return fin < HOY || (fin === HOY && r.fin !== undefined && r.fin <= AHORA) }

const DIBUJOS: [RegExp, LucideIcon][] = [[/guitarra|bajo(?!.*ampli)/i, Guitar], [/ampli|parlante|sonido|altavoz|monitor de/i, Speaker], [/micr[oó]f/i, Mic], [/bater[ií]a|tambor|redoblante|platillo/i, Drum], [/teclado|piano/i, Piano], [/proyector/i, Projector], [/pantalla|tele|monitor|compu/i, Monitor], [/luz|luces|flash|softbox|foco|l[aá]mpara/i, Lightbulb], [/c[aá]mara|tr[ií]pode|lente/i, Camera], [/silla|sill[oó]n|reposera|mesa/i, Armchair]]
const dibujoDe = (nombre: string) => (/ampli/i.test(nombre) ? Speaker : DIBUJOS.find(([re]) => re.test(nombre))?.[1] ?? Package)

const CSS = `
  .eqp { list-style: none; margin: 0; padding: 10px; border-radius: 20px; display: grid; gap: 8px; background: #12275A radial-gradient(#0A1738 2px, transparent 2.500px) 0 0 / 16px 16px; }
  .eqp button { appearance: none; width: 100%; height: 100%; border: 0; border-radius: 14px; padding: 12px; background: #1C3676; color: #DCE8FF; font: inherit; text-align: left; cursor: pointer; }
  .eqp button:focus-visible { outline: 3px solid #FFC83D; outline-offset: 2px; }
  .eqp-cab { display: flex; justify-content: space-between; gap: 12px; font-size: 15px; line-height: 1.3; } .eqp-cab b { font-size: 17px; color: #FFFFFF; overflow-wrap: anywhere; } .eqp-cab span { flex-shrink: 0; text-align: right; }
  .eqp-ganchos { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 10px; }
  .eqp-ganchos i { width: 42px; height: 42px; border-radius: 10px; display: grid; place-items: center; background: #FFFFFF; color: #12275A; font-style: normal; font-weight: 700; font-size: 14px; }
  .eqp-ganchos i[data-esta='sale'] { background: #8FBBFF; }
  .eqp-ganchos i[data-esta='prestado'] { background: none; border: 2px dashed #9DB6E6; color: #9DB6E6; } .eqp-ganchos i[data-esta='roto'] { background: #C8372D; color: #FFFFFF; } .eqp-ganchos i[data-esta='mas'] { background: none; color: #FFFFFF; }
  @media (min-width: 900px) { .eqp { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .eqp-quien { display: grid; gap: 10px; list-style: none; margin: 0; padding: 0; } @media (min-width: 900px) { .eqp-quien { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
  .eqp-quien > li { padding: 14px 16px; border-radius: 18px; background: var(--color-bg); font-size: 14.5px; line-height: 1.35; color: var(--color-body); min-width: 0; } .dark .eqp-quien > li { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .eqp-quien b { display: block; font-size: 17px; color: var(--color-text); overflow-wrap: anywhere; } .eqp-quien strong { color: var(--chip-error-fg); }
  .eqp-lleva { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .eqp-lleva button { appearance: none; border: 0; min-height: 46px; max-width: 100%; padding: 6px 14px 6px 10px; border-radius: 12px; background: var(--color-surface-alt); color: var(--color-text); font: inherit; font-size: 15px; font-weight: 600; text-align: left; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; } .eqp-lleva svg { flex-shrink: 0; }
  .eqp-lleva button[data-mas='true'] { background: none; border: 2px dashed var(--color-muted); }
  .eqp-lleva button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .eqp-cuantos { display: flex; align-items: center; gap: 12px; font-size: 16px; font-weight: 600; color: var(--color-text); } .eqp-cuantos > span:first-child { flex: 1; } .eqp-cuantos output { min-width: 34px; text-align: center; font-size: 24px; font-weight: 700; }
`
const Cuantos = ({ label, valor, max, onChange }: { label: string; valor: number; max: number; onChange: (n: number) => void }) => (
  <div className="eqp-cuantos" role="group" aria-label={label}><span>{label}</span>
    <button type="button" className="rv-btn rv-btn--icono" disabled={valor <= 1} onClick={() => onChange(valor - 1)} aria-label="Uno menos"><Minus size={18} aria-hidden /></button><output>{valor}</output>
    <button type="button" className="rv-btn rv-btn--icono" disabled={valor >= max} onClick={() => onChange(valor + 1)} aria-label="Uno más"><Plus size={18} aria-hidden /></button></div>
)

function EditarEquipo({ equipo, registros, reservas, onGuardar, onCerrar }: { equipo?: Equipo; registros: Registro[]; reservas: Reserva[]; onGuardar: (d: DatosDe['equipo']) => Promise<string | null>; onCerrar: () => void }) {
  const [nombre, setNombre] = useState(equipo?.datos.nombre ?? '')
  const [cantidad, setCantidad] = useState(equipo?.datos.cantidad ?? 1)
  const [precio, setPrecio] = useState(equipo?.datos.precio ?? 0)
  const cortas = equipo && cantidad < equipo.datos.cantidad ? quedanCortas(registros, reservas, equipo.id, cantidad, HOY).length : 0
  return (
    <Ventana titulo={equipo ? 'Cambiar los datos' : '¿Qué tenés?'} ancho={460} onCerrar={onCerrar} boton="Guardar" bloqueado={!nombre.trim() ? 'Escribí qué es.' : cantidad < 1 ? 'Tiene que haber al menos uno.' : null} onGuardar={() => onGuardar({ nombre: nombre.trim(), cantidad, precio })}>
      <Campo label="Qué es" value={nombre} onChange={setNombre} maxLength={80} placeholder="Amplificador de bajo" />
      <CampoNumero label="Cuántos hay" valor={cantidad} onValor={setCantidad} ayuda="Contá también los que están en arreglo." />
      <CampoNumero label="Precio de cada uno" plata valor={precio} onValor={setPrecio} ayuda="En 0, va sin cargo." />
      {cortas > 0 && <Nota tono="aviso">Con esa cantidad no alcanza para {cuenta(cortas, 'reserva que ya lo pidió', 'reservas que ya lo pidieron')}.</Nota>}
    </Ventana>
  )
}

function Pedir({ negocio, reservas, clientes, registros, equipos, inicial, equipo, onPedir, onCerrar }: Pick<PropsModulo, 'negocio' | 'reservas' | 'clientes' | 'registros'> & { equipos: Equipo[]; inicial: string; equipo: string; onPedir: (r: Reserva, e: Equipo, cantidad: number) => Promise<string | null>; onCerrar: () => void }) {
  const [reservaId, setReservaId] = useState(inicial)
  const [equipoId, setEquipoId] = useState(equipo)
  const [cantidad, setCantidad] = useState(1)
  const r = reservas.find(x => x.id === reservaId)
  const e = equipos.find(x => x.id === equipoId)
  const quedan = r && e ? quedanPara(registros, reservas, e.id, r) : null
  const falta = !r ? 'Elegí de quién es la reserva.' : !e ? 'Elegí qué se lleva.' : cantidad > (quedan ?? 0) ? (quedan ? `Solo ${quedan === 1 ? 'queda 1' : `quedan ${quedan}`} ${cuandoTxt(negocio)}.` : `No queda ninguno ${cuandoTxt(negocio)}.`) : null
  return (
    <Ventana titulo={r && inicial ? `¿Qué se lleva ${quienDe(r, clientes)}?` : e && equipo ? `¿Quién lleva ${e.datos.nombre.toLowerCase()}?` : '¿Quién lleva qué?'} bajada={r ? dondeYCuando(negocio, r) : undefined} ancho={500} onCerrar={onCerrar} boton={!falta && e ? `Anotar ${cantidad} ${e.datos.nombre.toLowerCase()}` : 'Anotar'} bloqueado={falta} onGuardar={() => (r && e ? onPedir(r, e, cantidad) : Promise.resolve(falta))}>
      {!inicial && <TiraDeReservas negocio={negocio} reservas={reservas} clientes={clientes} valor={reservaId} onChange={id => { setReservaId(id); setCantidad(1) }} label="Quién lo lleva" />}
      <div role="group" aria-label="Qué se lleva"><div className="aln-medios" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>{equipos.map(x => {
        const libres = r ? quedanPara(registros, reservas, x.id, r) : null
        const Icon = dibujoDe(x.datos.nombre)
        return <button key={x.id} type="button" className="aln-medio" aria-pressed={x.id === equipoId} disabled={libres === 0} style={libres === 0 ? { opacity: 0.55, cursor: 'not-allowed' } : undefined} onClick={() => { setEquipoId(x.id); setCantidad(1) }}><Icon size={22} aria-hidden />{x.datos.nombre}{libres !== null && <small>{libres === 0 ? 'no quedan' : libres === 1 ? 'queda 1' : `quedan ${libres}`}</small>}</button>
      })}</div></div>
      {quedan !== null && quedan > 1 && <Cuantos label="¿Cuántos?" valor={cantidad} max={quedan} onChange={setCantidad} />}
      {r && e && e.datos.precio > 0 && !!quedan && <Nota tono="aviso">Son {pesos(e.datos.precio * cantidad)} y no se suman solos a la reserva: acordate de cobrarlos.</Nota>}
      {quedan === 0 && <p className="rv-error" style={{ margin: 0 }}>{falta}</p>}
    </Ventana>
  )
}

function Roto({ uso, nombre, onGuardar, onCerrar }: { uso: Uso; nombre: string; onGuardar: (cuantos: number) => Promise<string | null>; onCerrar: () => void }) {
  const total = uso.datos.cantidad
  const [cuantos, setCuantos] = useState(1)
  return (
    <Ventana titulo={`Se rompió: ${nombre}`} ancho={440} onCerrar={onCerrar} boton="Llevarlo a arreglar" onGuardar={() => onGuardar(cuantos)}>
      <p className="aln-guia" style={{ margin: 0 }}>Deja de ofrecerse hasta que esté arreglado.{total > 1 && cuantos < total ? ` ${total - cuantos === 1 ? 'El otro queda como devuelto' : `Los otros ${total - cuantos} quedan como devueltos`}.` : ''}</p>
      {total > 1 && <Cuantos label={`¿Cuántos de los ${total}?`} valor={cuantos} max={total} onChange={setCuantos} />}
    </Ventana>
  )
}

export default function Equipos({ negocio, reservas, clientes, modulo, registros, reservaInicial, crear, cambiar, borrar, onVerReserva }: PropsModulo) {
  const equipos = deTipo(registros, 'equipo').sort((a, b) => a.datos.nombre.localeCompare(b.datos.nombre, 'es'))
  const porId = new Map(equipos.map(e => [e.id, e]))
  const usos = deTipo(registros, 'uso')
  const [ventana, abrir] = useState<null | { que: 'nuevo' } | { que: 'ver' | 'borrar' | 'editar' | 'uso' | 'roto' | 'quitar'; id: string } | { que: 'pedir'; reserva: string; equipo: string }>(null)
  const [error, setError] = useState('')
  const setVentana = (v: typeof ventana) => { setError(''); abrir(v) }
  const [ocupado, setOcupado] = useState(false)
  const [todos, setTodos] = useState(false)
  const consumos = modulosPrendidos(negocio).find(m => m.id === 'consumos')
  const cerrar = () => setVentana(null)
  const equipo = ventana && 'id' in ventana ? porId.get(ventana.id) : undefined
  const uso = ventana && 'id' in ventana ? usos.find(u => u.id === ventana.id) : undefined
  const nombreDe = (u: Uso) => porId.get(u.datos.equipoId)?.datos.nombre ?? 'Equipo borrado'
  const pedidos = pedidosPorReserva(registros, reservas, reservaInicial)
  const llevan = pedidos.filter(p => p.reserva.id === reservaInicial || p.usos.length)
  const cuantosDe = (l: typeof pedidos) => l.reduce((s, p) => s + p.usos.reduce((x, u) => x + u.datos.cantidad, 0), 0)
  const sinDevolver = pedidos.filter(p => p.usos.length && termino(p.reserva)), afuera = pedidos.filter(p => empezo(p.reserva))
  const salenHoy = pedidos.filter(p => p.usos.length && fechaDeReserva(p.reserva) === HOY && !empezo(p.reserva)), horas = salenHoy.map(p => p.reserva.inicio ?? 0), primera = salenHoy.length && salenHoy[0].reserva.inicio !== undefined ? Math.min(...horas) : undefined, unaHora = new Set(horas).size === 1
  const hayParaQuien = reservasVigentes(reservas).some(r => !termino(r))
  const debenVolver = cuantosDe(sinDevolver), prestados = cuantosDe(afuera)
  const rotos = usos.filter(u => u.estado === 'roto').reduce((s, u) => s + u.datos.cantidad, 0)

  const directo = async (accion: () => Promise<string | null>) => {
    if (ocupado) return
    setError(''); setOcupado(true)
    const motivo = await accion()
    setOcupado(false)
    if (motivo !== null) setError(motivo)
    else setVentana(null)
  }
  const pedir = (r: Reserva, e: Equipo, cantidad: number) => {
    // Si la reserva ya lo tenía, se suma al mismo renglón.
    const ya = usos.find(u => u.reservaId === r.id && u.datos.equipoId === e.id && u.estado === 'pedido')
    return ya ? cambiar(ya, { datos: { ...ya.datos, cantidad: ya.datos.cantidad + cantidad } }, 'Equipo agregado')
      : crear({ tipo: 'uso', reservaId: r.id, fecha: fechaDeReserva(r), datos: { equipoId: e.id, cantidad } }, 'Equipo agregado')
  }
  const alerta = error && <span role="alert" className="rv-error" style={{ display: 'block', marginTop: 8 }}>{error}</span>
  const nuevo = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({ que: 'nuevo' })}><Plus size={20} aria-hidden /> Agregar algo que tengo</button>
  const colgado = (e: Equipo) => {
    const enArreglo = rotosDe(registros, e.id)
    const fuera = Math.min(afuera.reduce((s, p) => s + p.usos.filter(u => u.datos.equipoId === e.id).reduce((x, u) => x + u.datos.cantidad, 0), 0), Math.max(0, e.datos.cantidad - enArreglo))
    const estan = Math.max(0, e.datos.cantidad - enArreglo - fuera)
    // Lo que sale más tarde hoy: está, pero ya tiene dueño.
    const sale = Math.min(estan, salenHoy.reduce((s, p) => s + p.usos.filter(u => u.datos.equipoId === e.id).reduce((x, u) => x + u.datos.cantidad, 0), 0))
    const Icon = dibujoDe(e.datos.nombre)
    const todosLos = e.datos.cantidad > 7 ? [] : [...Array<string>(estan - sale).fill('esta'), ...Array<string>(sale).fill('sale'), ...Array<string>(fuera).fill('prestado'), ...Array<string>(enArreglo).fill('roto')]
    // Con muchos iguales se dibuja uno de cada estado con su número.
    const grupos: [string, number][] = [['esta', estan - sale], ['sale', sale], ['prestado', fuera], ['roto', enArreglo]]
    return (
      <li key={e.id}><button type="button" onClick={() => setVentana({ que: 'ver', id: e.id })}>
        <span className="eqp-cab"><b>{e.datos.nombre}</b><span>{sale > 0 ? `hoy ${sale === 1 ? 'sale' : 'salen'} ${sale}` : estan === 0 ? 'no hay ninguno' : estan === e.datos.cantidad ? (estan === 1 ? 'está' : 'están todos') : `${estan} de ${e.datos.cantidad}`}</span></span>
        <span className="eqp-ganchos" aria-hidden>{e.datos.cantidad <= 7 ? todosLos.map((x, i) => <i key={i} data-esta={x}>{x === 'roto' ? <Wrench size={20} /> : <Icon size={22} />}</i>)
          : grupos.filter(([, n]) => n > 0).map(([x, n]) => <span key={x} style={{ display: 'inline-flex', gap: 2 }}><i data-esta={x}>{x === 'roto' ? <Wrench size={20} /> : <Icon size={22} />}</i><i data-esta="mas">×{n}</i></span>)}</span>
        {(fuera > 0 || enArreglo > 0) && <span style={{ display: 'block', marginTop: 8, fontSize: 14.5 }}>{[fuera > 0 && `${fuera} ${fuera === 1 ? 'prestado' : 'prestados'}`, enArreglo > 0 && `${enArreglo} en arreglo`].filter(Boolean).join(' · ')}</span>}
      </button></li>
    )
  }
  const deEquipo = (e: Equipo): Respuesta[] => {
    const enUso = usos.some(u => u.datos.equipoId === e.id && (u.estado === 'roto' || (u.estado === 'pedido' && reservas.some(r => r.id === u.reservaId && r.estado !== 'cancelada'))))
    return [
      ...(hayParaQuien ? [{ label: 'Anotarlo para una reserva', Icon: HandHelping, onElegir: () => setVentana({ que: 'pedir', reserva: '', equipo: e.id }) }] : []),
      ...usos.filter(u => u.estado === 'roto' && u.datos.equipoId === e.id).map(u => { const r = reservas.find(x => x.id === u.reservaId); return { label: u.datos.cantidad === 1 ? 'Ya lo arreglaron' : `Ya arreglaron los ${u.datos.cantidad}`, detalle: r ? `Se rompió con ${quienDe(r, clientes)}.` : undefined, Icon: Check, onElegir: () => void directo(() => cambiar(u, { estado: 'devuelto' }, 'Arreglado. Ya se puede volver a pedir.')) } }),
      { label: 'Cambiar nombre, cantidad o precio', Icon: Pencil, onElegir: () => setVentana({ que: 'editar', id: e.id }) },
      ...(enUso ? [] : [{ label: 'Borrarlo', peligro: true, Icon: Trash2, onElegir: () => setVentana({ que: 'borrar', id: e.id }) }]),
    ]
  }

  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS}</style>
      {equipos.length === 0 ? <><Titular bajada="Poné qué tenés y cuántos hay. Después los sumás a cada reserva y ves cuántos quedan."><span className="rv-sr">{modulo.label}: </span>Todavía no cargaste equipos</Titular><div className="res-pie">{nuevo}</div></> : <>
        <Titular bajada={debenVolver ? `De ${sinDevolver.map(p => quienDe(p.reserva, clientes)).slice(0, 2).join(' y ')}${sinDevolver.length > 2 ? ` y ${sinDevolver.length - 2} más` : ''}.` : !prestados && salenHoy.length && primera !== undefined && !unaHora ? `Lo primero, a las ${hhmm(primera)}.` : rotos ? `${cuenta(rotos, 'cosa en arreglo', 'cosas en arreglo')}.` : undefined}>
          <span className="rv-sr">{modulo.label}: </span>{debenVolver ? `Te falta que devuelvan ${cuenta(debenVolver, 'cosa', 'cosas')}` : prestados ? `Tenés ${cuenta(prestados, 'cosa prestada', 'cosas prestadas')}` : rotos && !salenHoy.length ? 'Falta lo que está en arreglo' : salenHoy.length ? `Hoy${primera !== undefined && unaHora ? ` a las ${hhmm(primera)}` : ''} ${cuantosDe(salenHoy) === 1 ? 'sale 1 cosa' : `salen ${cuantosDe(salenHoy)} cosas`}` : 'Está todo en su lugar'}
        </Titular>
        <ul className="eqp">{equipos.map(colgado)}</ul>
        <h2>Quién lleva qué</h2>
        {llevan.length === 0 && <p className="res-sub">Nadie pidió nada todavía.</p>}
        <ul className="eqp-quien">{(todos ? llevan : llevan.slice(0, 6)).map(({ reserva: r, usos: suyos }) => (
          <li key={r.id}>
            <b>{quienDe(r, clientes)}</b>{dondeYCuando(negocio, r)}{suyos.length > 0 && termino(r) && <> · <strong>sin devolver</strong></>}
            <div className="eqp-lleva">
              {suyos.map(u => { const Icon = dibujoDe(nombreDe(u)); return <button key={u.id} type="button" onClick={() => setVentana({ que: 'uso', id: u.id })}><Icon size={20} aria-hidden /><span>{u.datos.cantidad} {nombreDe(u)}</span></button> })}
              {!termino(r) && <button type="button" data-mas="true" onClick={() => setVentana({ que: 'pedir', reserva: r.id, equipo: '' })} aria-label={`Sumarle algo a ${quienDe(r, clientes)}`}><Plus size={18} aria-hidden /> Algo más</button>}
            </div>
          </li>))}</ul>
        {!todos && llevan.length > 6 && <button type="button" className="rv-btn" style={{ marginTop: 12, minHeight: 46 }} onClick={() => setTodos(true)}>Ver las {llevan.length}</button>}
        <p className="res-sub" style={{ margin: '18px 0 0', fontSize: 14.5 }}>{consumos ? `El precio es un dato. Para cobrarlo, cargalo en ${consumos.label}.` : 'El precio es un dato: no se suma solo a la reserva ni se cobra desde acá.'}</p>
        <div className="res-pie" style={{ display: 'grid', gap: 8 }}>{hayParaQuien && <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({ que: 'pedir', reserva: '', equipo: '' })}><HandHelping size={20} aria-hidden /> Anotar para una reserva</button>}</div>
        <button type="button" className="rv-btn res-grande" style={{ marginTop: 10 }} onClick={() => setVentana({ que: 'nuevo' })}><Plus size={20} aria-hidden /> Agregar algo que tengo</button>
      </>}
      {ventana?.que === 'ver' && equipo && <Pregunta titulo={equipo.datos.nombre} volver="Cerrar" onVolver={cerrar} respuestas={deEquipo(equipo)} texto={<>{equipo.datos.cantidad === 1 ? 'Hay 1' : `Hay ${equipo.datos.cantidad}`}, {equipo.datos.precio > 0 ? `a ${pesos(equipo.datos.precio)} cada uno` : 'sin cargo'}.{usos.some(u => u.datos.equipoId === equipo.id && (u.estado === 'roto' || (u.estado === 'pedido' && reservas.some(r => r.id === u.reservaId && r.estado !== 'cancelada')))) && ' Para borrarlo, primero cerrá sus pedidos y arreglos.'}{alerta}</>} />}
      {ventana?.que === 'borrar' && equipo && <Pregunta titulo={`¿Borrar ${equipo.datos.nombre.toLowerCase()}?`} texto={<>No se puede deshacer.{alerta}</>} onVolver={() => setVentana({ que: 'ver', id: equipo.id })} respuestas={[{ label: 'Sí, borrarlo', peligro: true, Icon: Trash2, onElegir: () => void directo(() => borrar(equipo as unknown as Registro, 'Equipo borrado')) }]} />}
      {ventana?.que === 'uso' && uso && <Pregunta titulo={`${uso.datos.cantidad} ${nombreDe(uso)}`} volver="Cerrar" onVolver={cerrar} texto={<>{(porId.get(uso.datos.equipoId)?.datos.precio ?? 0) > 0 ? `${pesos((porId.get(uso.datos.equipoId)?.datos.precio ?? 0) * uso.datos.cantidad)} en total.` : 'Sin cargo.'}{alerta}</>} respuestas={[
        { label: uso.datos.cantidad === 1 ? 'Ya lo devolvió' : 'Ya los devolvió', Icon: Check, onElegir: () => void directo(() => cambiar(uso, { estado: 'devuelto' }, 'Devuelto')) },
        { label: 'Se rompió', Icon: Wrench, onElegir: () => setVentana({ que: 'roto', id: uso.id }) },
        { label: 'Al final no lo lleva', Icon: ArchiveX, onElegir: () => setVentana({ que: 'quitar', id: uso.id }) },
        ...(uso.reservaId && reservas.some(r => r.id === uso.reservaId) ? [{ label: 'Ver la reserva', Icon: Eye, onElegir: () => onVerReserva(uso.reservaId!) }] : []),
      ]} />}
      {ventana?.que === 'quitar' && uso && <Pregunta titulo={`¿Ya no lleva ${uso.datos.cantidad} ${nombreDe(uso).toLowerCase()}?`} texto={alerta || undefined} onVolver={() => setVentana({ que: 'uso', id: uso.id })} respuestas={[{ label: 'Sí, sacarlo de la reserva', peligro: true, Icon: ArchiveX, onElegir: () => void directo(() => borrar(uso as unknown as Registro, 'Quitado de la reserva')) }]} />}
      {(ventana?.que === 'nuevo' || (ventana?.que === 'editar' && equipo)) && <EditarEquipo equipo={ventana.que === 'editar' ? equipo : undefined} registros={registros} reservas={reservas} onCerrar={cerrar} onGuardar={d => (ventana.que === 'editar' && equipo ? cambiar(equipo, { datos: d }, 'Equipo guardado') : crear({ tipo: 'equipo', datos: d }, 'Equipo agregado'))} />}
      {ventana?.que === 'pedir' && <Pedir negocio={negocio} reservas={reservas} clientes={clientes} registros={registros} equipos={equipos} inicial={ventana.reserva} equipo={ventana.equipo} onPedir={pedir} onCerrar={cerrar} />}
      {/* Los que no se rompieron quedan devueltos: el renglón pasa a valer solo por los rotos. */}
      {ventana?.que === 'roto' && uso && <Roto uso={uso} nombre={nombreDe(uso)} onCerrar={cerrar} onGuardar={cuantos => cambiar(uso, { estado: 'roto', datos: { ...uso.datos, cantidad: cuantos } }, 'Marcado como roto')} />}
    </div>
  )
}
