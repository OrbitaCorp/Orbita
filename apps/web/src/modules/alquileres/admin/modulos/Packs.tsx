// Packs: horas (o usos, en un pelotero) pagadas por adelantado, y cuántas
// quedan. Cada uno es una pila que se va gastando. Lo que queda no se guarda:
// sale de restar los usos. La plata del pack va en su registro; no es un pago
// de ninguna reserva.
import { useState, type CSSProperties } from 'react'
import { Eye, MessageCircle, Pencil, Plus, Trash2, Undo2, Wallet } from 'lucide-react'
import { diasEntre, fechaCorta, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, FilaSwitch, Nota } from '@/design-system/reservas/piezas'
import { HOY, clientePorId, fechaDeReserva, pagadoDe, unidadPorId, type Cliente, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { CampoNumero } from '../configuracion/comun'
import { ElegirMetodo, ElegirPersona, Hecho, Pregunta } from '../facil'
import { nombreDePila } from '../llaves'
import { CSS_RESUMEN, Titular } from '../resumen'
import { Formulario } from './Consumos'
import { Botones, Cobrar, idCorto, type PropsModulo } from './comunes'

type Pack = Registro<'pack'>
type Uso = DatosDe['pack']['usos'][number]

// ─── Las cuentas ─────────────────────────────────────────────────────────────
const redondo = (n: number) => Math.round(n * 100) / 100
export const usadasDe = (p: Pick<DatosDe['pack'], 'usos'>) => redondo(p.usos.reduce((s, u) => s + u.horas, 0))
export const quedanDe = (p: Pick<DatosDe['pack'], 'horas' | 'usos'>) => Math.max(0, redondo(p.horas - usadasDe(p)))
/** El día que vence todavía se puede usar. */
export const vencidoEl = (p: Pick<DatosDe['pack'], 'vence'>, fecha: ISO) => !!p.vence && p.vence < fecha
export const horasDeReserva = (r: Pick<Reserva, 'inicio' | 'fin'>) => redondo(Math.max(0, (r.fin ?? 0) - (r.inicio ?? 0)) / 60)
/** Las reservas que ya se pagaron con un pack (de cualquiera). */
export const reservasConPack = (registros: Registro[]) => new Set(deTipo(registros, 'pack').flatMap(p => p.datos.usos.map(u => u.reservaId)).filter((x): x is string => !!x))

/** "1,5" o "1.5". Lo que no es un número vale 0. */
export const leerHoras = (s: string) => { const n = Number(s.trim().replace(',', '.')); return Number.isFinite(n) && n > 0 ? redondo(n) : 0 }

const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
const numero = (s: string) => s.replace(/\D/g, '').slice(-8)
/** Si el pack es de esa persona: el mismo teléfono (los últimos ocho números) o el mismo nombre. */
export function esDeLaPersona(p: Pick<DatosDe['pack'], 'clienteNombre' | 'telefono'>, c: Pick<Cliente, 'nombre' | 'telefono'> | undefined): boolean {
  if (!c) return false
  const tel = numero(p.telefono)
  return (tel.length === 8 && tel === numero(c.telefono)) || (!!plano(p.clienteNombre) && plano(p.clienteNombre) === plano(c.nombre))
}

/** Las reservas de esa persona que se pueden pagar con el pack: sin cancelar, con algo por pagar y sin otro pack encima. */
export function reservasParaUsar(pack: Pack, registros: Registro[], reservas: Reserva[], clientes: Cliente[], hoy: ISO): Reserva[] {
  const tomadas = reservasConPack(registros)
  return reservas
    .filter(r => r.estado !== 'cancelada' && horasDeReserva(r) > 0 && fechaDeReserva(r) >= sumarDias(hoy, -45) && !tomadas.has(r.id)
      && (r.total === 0 || pagadoDe(r) < r.total) && esDeLaPersona(pack.datos, clientePorId(r.clienteId, clientes)))
    .sort((a, b) => fechaDeReserva(a).localeCompare(fechaDeReserva(b)) || (a.inicio ?? 0) - (b.inicio ?? 0))
}

/** Por qué no se pueden descontar esas horas, o null. Un pack vencido avisa, pero no lo impide. */
export function motivoDeNoUsar(pack: Pick<Pack, 'datos'>, registros: Registro[], horas: number, u: Unidades, reservaId?: string): string | null {
  if (horas <= 0) return `Escribí ${u.cuantos} ${u.varios} usa.`
  if (reservaId && reservasConPack(registros).has(reservaId)) return 'Esa reserva ya se descontó de un pack.'
  const quedan = quedanDe(pack.datos)
  return horas > quedan ? `Le ${quedan === 1 ? 'queda' : 'quedan'} ${cuantas(quedan, u)}: no alcanza para ${cuantas(horas, u)}.` : null
}

export interface Unidades { uno: string; varios: string; pack: string; cuantos: 'cuántas' | 'cuántos'; las: 'las' | 'los' }
/** Un pelotero vende entradas, no horas. */
export const unidadesDePack = (rubro: string): Unidades => (rubro === 'pelotero' ? { uno: 'uso', varios: 'usos', pack: 'pase', cuantos: 'cuántos', las: 'los' } : { uno: 'hora', varios: 'horas', pack: 'pack', cuantos: 'cuántas', las: 'las' })
export const cuantas = (n: number, u: Unidades) => `${n.toLocaleString('es-AR')} ${n === 1 ? u.uno : u.varios}`

const SUGERIDOS: Record<string, [string, number][]> = {
  pelotero: [['5 entradas', 5], ['10 entradas', 10], ['20 entradas', 20]],
  cowork: [['Pack 10 horas', 10], ['Plan 20 horas', 20], ['Plan 40 horas', 40]],
}
export const packsSugeridos = (rubro: string): [string, number][] => SUGERIDOS[rubro] ?? [['5 horas', 5], ['10 horas', 10], ['20 horas', 20]]

export function estadoDePack(p: DatosDe['pack'], hoy: ISO): { tono: 'ok' | 'aviso' | 'error' | 'gris'; label: string; sirve: boolean } {
  if (quedanDe(p) === 0) return { tono: 'gris', label: 'Usado entero', sirve: false }
  if (vencidoEl(p, hoy)) return { tono: 'error', label: 'Vencido', sirve: false }
  const dias = p.vence ? diasEntre(hoy, p.vence) : null
  if (dias !== null && dias <= 7) return { tono: 'aviso', label: dias === 0 ? 'Vence hoy' : dias === 1 ? 'Vence mañana' : `Vence en ${dias} días`, sirve: true }
  return { tono: 'ok', label: 'Al día', sirve: true }
}

// ─── La pantalla ─────────────────────────────────────────────────────────────
const CSS = `
  .pck { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; } @media (min-width: 900px) { .pck { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
  .pck > li { padding: 14px; border-radius: 20px; background: var(--color-bg); min-width: 0; } .dark .pck > li { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .pck-ver { appearance: none; border: 0; background: none; padding: 0; width: 100%; font: inherit; text-align: left; color: var(--color-body); font-size: 14.5px; line-height: 1.35; cursor: pointer; border-radius: 12px; }
  .pck-ver:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 4px; }
  .pck-ver > b { display: block; font-size: 18px; line-height: 1.2; letter-spacing: -0.015em; color: var(--color-text); overflow-wrap: anywhere; }
  /* La pila: el cuerpo, la punta y la carga que queda. */
  .pck-pila { position: relative; display: flex; align-items: center; height: 74px; margin: 12px 13px 10px 0; border: 4px solid #12275A; border-radius: 16px; padding: 0 16px; isolation: isolate; color: #12275A; background: #FFFFFF; overflow: visible; }
  .pck-pila::after { content: ''; position: absolute; right: -14px; top: 19px; width: 9px; height: 28px; border-radius: 0 5px 5px 0; background: #12275A; }
  .dark .pck-pila { border-color: #8EA9DF; } .dark .pck-pila::after { background: #8EA9DF; }
  .pck-pila::before { content: ''; position: absolute; z-index: -1; left: 4px; top: 4px; bottom: 4px; width: calc((100% - 8px) * var(--carga)); min-width: 8px; border-radius: 8px; background: #8FE0B4; }
  .pck-pila[data-carga='baja']::before { background: #FFB3A9; } .pck-pila[data-carga='nada']::before { display: none; } .pck-pila[data-carga='vencida']::before { background: #D5D9E2; }
  .pck-pila strong { font-size: 24px; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; } .pck-pila span { margin-left: auto; font-size: 14.5px; font-weight: 600; }
  .pck-ver small { font-size: 14.5px; } .pck-ver small[data-ojo='true'] { color: var(--chip-error-fg); font-weight: 700; }
  .pck-botones { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; margin-top: 12px; } .pck-botones .rv-btn { min-height: 50px; border-radius: 13px; font-size: 16px; }
  .pck-usos { list-style: none; margin: 0 0 12px; padding: 0; } .pck-usos li { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--color-border); font-size: 14.5px; line-height: 1.35; color: var(--color-body); } .pck-usos b { display: block; font-size: 16px; color: var(--color-text); } .pck-usos em { font-style: normal; font-weight: 700; color: var(--chip-error-fg); } .pck-usos .rv-btn { min-width: 48px; min-height: 46px; }
`
const quedanTxt = (n: number, u: Unidades) => `${n === 1 ? 'Queda' : 'Quedan'} ${cuantas(n, u)}`

export default function Packs({ negocio, reservas, clientes, modulo, registros, crear, cambiar, borrar, onVerReserva }: PropsModulo) {
  const [form, setForm] = useState<Pack | 'nuevo' | null>(null)
  const [usando, setUsando] = useState<string | null>(null)
  const [cobrando, setCobrando] = useState<string | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [todos, setTodos] = useState(false)
  const u = unidadesDePack(negocio.rubro)
  const packs = deTipo(registros, 'pack').sort((a, b) => (a.datos.vence ?? '9999').localeCompare(b.datos.vence ?? '9999') || a.datos.clienteNombre.localeCompare(b.datos.clienteNombre))
  const porId = (id: string | null) => (id ? packs.find(p => p.id === id) : undefined)
  // Uno que ya no sirve pero no se cobró sigue arriba: falta la plata.
  const vigentes = packs.filter(p => estadoDePack(p.datos, HOY).sirve || !p.datos.pagado)
  const terminados = packs.filter(p => !vigentes.includes(p))
  const sirven = packs.filter(p => estadoDePack(p.datos, HOY).sirve)
  const sinCobrar = packs.filter(p => !p.datos.pagado && p.datos.precio > 0)
  const pronto = sirven.find(p => p.datos.vence && diasEntre(HOY, p.datos.vence) <= 7)
  const porUsar = redondo(sirven.reduce((s, p) => s + quedanDe(p.datos), 0))
  const enUso = porId(usando), enCobro = porId(cobrando), detalle = porId(abierto)

  const pila = (p: Pack) => {
    const d = p.datos, quedan = quedanDe(d), e = estadoDePack(d, HOY)
    const carga = d.horas > 0 ? Math.min(1, quedan / d.horas) : 0
    const vencido = vencidoEl(d, HOY)
    return (
      <li key={p.id}>
        <button type="button" className="pck-ver" onClick={() => setAbierto(p.id)}>
          <b>{d.clienteNombre}</b>{d.nombre}
          <span className="pck-pila" data-carga={quedan === 0 ? 'nada' : vencido ? 'vencida' : carga <= 0.25 ? 'baja' : 'bien'} style={{ '--carga': carga } as CSSProperties}><strong>{quedan === 0 ? 'Se usó entero' : quedanTxt(quedan, u)}</strong><span>de {d.horas.toLocaleString('es-AR')}</span></span>
          <small data-ojo={e.tono === 'error' || e.tono === 'aviso'}>{e.tono === 'error' ? `Venció el ${fechaCorta(d.vence!)}` : e.tono === 'aviso' ? e.label : d.vence ? `Vence el ${fechaCorta(d.vence)}` : 'No vence'}</small>
          {!d.pagado && <small> · Sin pagar</small>}
        </button>
        {(quedan > 0 || (!d.pagado && d.precio > 0)) && <div className="pck-botones">
          {quedan > 0 && <button type="button" className={`rv-btn${vencido ? '' : ' rv-btn--primario'}`} onClick={() => setUsando(p.id)} aria-label={`Descontar ${u.varios} de ${d.clienteNombre}`}>Descontar</button>}
          {!d.pagado && d.precio > 0 && <button type="button" className="rv-btn aln-plata" onClick={() => setCobrando(p.id)} aria-label={`Cobrarle ${pesos(d.precio)} a ${d.clienteNombre}`}>Cobrar {pesos(d.precio)}</button>}
        </div>}
      </li>
    )
  }

  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={pronto ? <>{pronto.datos.clienteNombre} pierde {cuantas(quedanDe(pronto.datos), u)} si no {u.las} usa: <b>{estadoDePack(pronto.datos, HOY).label.toLowerCase()}</b>.</> : sinCobrar.length ? <>Te falta cobrar <b>{pesos(sinCobrar.reduce((s, p) => s + p.datos.precio, 0))}</b>.</> : packs.length === 0 ? `Vendé ${u.varios} ${u.las === 'las' ? 'juntas' : 'juntos'} y desconta${u.las} a medida que ${u.las} usan.` : undefined}>
        <span className="rv-sr">{modulo.label}: </span>{packs.length === 0 ? `Todavía no vendiste ningún ${u.pack}` : porUsar ? (sirven.length === 1 ? `A ${sirven[0].datos.clienteNombre} le ${porUsar === 1 ? 'queda' : 'quedan'} ${cuantas(porUsar, u)}` : `Quedan ${cuantas(porUsar, u)} por usar en ${sirven.length} ${u.pack}s`) : `No hay ${u.varios} por usar`}
      </Titular>
      {vigentes.length > 0 && <ul className="pck">{vigentes.map(pila)}</ul>}
      {terminados.length > 0 && <section aria-label="Terminados"><h2>Terminados</h2><ul className="pck">{(todos ? terminados : terminados.slice(0, 4)).map(pila)}</ul>{!todos && terminados.length > 4 && <button type="button" className="rv-btn" style={{ marginTop: 12, minHeight: 46 }} onClick={() => setTodos(true)}>Ver los {terminados.length}</button>}</section>}
      <div className="res-pie"><button type="button" className="rv-btn rv-btn--primario" onClick={() => setForm('nuevo')}><Plus size={20} aria-hidden /> {negocio.rubro === 'cowork' ? 'Nuevo plan o pack' : `Nuevo ${u.pack}`}</button></div>

      {detalle && <Detalle pack={detalle} negocio={negocio} reservas={reservas} u={u} cambiar={cambiar} borrar={borrar} onVerReserva={onVerReserva} onCobrar={() => { setAbierto(null); setCobrando(detalle.id) }} onEditar={() => { setAbierto(null); setForm(detalle) }} onCerrar={() => setAbierto(null)} />}
      {form && <FormPack pack={form === 'nuevo' ? null : form} negocio={negocio} clientes={clientes} reservas={reservas} u={u} crear={crear} cambiar={cambiar} onCerrar={() => setForm(null)} />}
      {enUso && <Usar pack={enUso} negocio={negocio} registros={registros} reservas={reservas} clientes={clientes} u={u} cambiar={cambiar} onCerrar={() => setUsando(null)} />}
      {enCobro && <Cobrar titulo={`Cobrarle a ${enCobro.datos.clienteNombre}`} bajada={enCobro.datos.nombre} monto={enCobro.datos.precio} onCerrar={() => setCobrando(null)}
        onCobrar={async metodo => (enCobro.datos.pagado ? null : cambiar(enCobro, { datos: { ...enCobro.datos, pagado: true, metodo } }, `Cobraste ${pesos(enCobro.datos.precio)}`))} />}
    </div>
  )
}

function Usar({ pack, negocio, registros, reservas, clientes, u, cambiar, onCerrar }: Pick<PropsModulo, 'negocio' | 'registros' | 'reservas' | 'clientes' | 'cambiar'> & { pack: Pack; u: Unidades; onCerrar: () => void }) {
  // Solo donde se reserva por hora: el pase de un pelotero es para la entrada, no para un cumpleaños.
  const suyas = negocio.tipo === 'cancha' ? reservasParaUsar(pack, registros, reservas, clientes, HOY) : []
  // Viene elegida la última que ya fue o, si no hay, la próxima: descontar sin reserva la deja figurando impaga.
  const [reservaId, setReservaId] = useState(() => (suyas.filter(x => fechaDeReserva(x) <= HOY).at(-1) ?? suyas[0])?.id ?? '')
  const [mas, setMas] = useState(false)
  const [texto, setTexto] = useState('1')
  const [fecha, setFecha] = useState<ISO>(HOY)
  const r = suyas.find(x => x.id === reservaId)
  const horas = r ? horasDeReserva(r) : u.uno === 'uso' ? Math.floor(leerHoras(texto)) : leerHoras(texto)
  const dia = r ? fechaDeReserva(r) : fecha
  const motivo = motivoDeNoUsar(pack, registros, horas, u, r?.id)
  const quedan = quedanDe(pack.datos)
  const uso: Omit<Uso, 'id'> = { fecha: dia, horas, ...(r ? { reservaId: r.id } : {}) }
  return (
    <Formulario titulo={`Descontarle a ${pack.datos.clienteNombre}`} bajada={`${pack.datos.nombre} · ${quedanTxt(quedan, u).toLowerCase()}`} boton={motivo ? 'Descontar' : `Descontar ${cuantas(horas, u)}`} falta={motivo} onCerrar={onCerrar}
      onGuardar={() => cambiar(pack, { datos: { ...pack.datos, usos: [...pack.datos.usos, { id: idCorto(), ...uso }] } }, `Descontado. ${quedan - horas === 1 ? 'Queda' : 'Quedan'} ${cuantas(redondo(quedan - horas), u)}`)}>
      {suyas.length > 0 && <Botones titulo="¿Por cuál reserva?" columnas={1} valor={reservaId} onChange={setReservaId} opciones={[...(mas ? suyas : suyas.filter((x, i) => i < 4 || x.id === reservaId)).map(x => ({ id: x.id, label: `${fechaCorta(fechaDeReserva(x))}, ${hhmm(x.inicio ?? 0)} a ${hhmm(x.fin ?? 0)} · ${unidadPorId(negocio, x.unidadId)?.nombre ?? ''} · ${cuantas(horasDeReserva(x), u)}` })), { id: '', label: 'Por ninguna: escribo cuánto' }]} />}
      {!mas && suyas.length > 5 && <button type="button" className="rv-btn rv-btn--fantasma" style={{ minHeight: 46 }} onClick={() => setMas(true)}>Ver todas ({suyas.length})</button>}
      {!r && <>
        <Campo label={u.uno === 'uso' ? '¿Cuántos usos?' : '¿Cuántas horas?'} value={texto} onChange={setTexto} inputMode={u.uno === 'uso' ? 'numeric' : 'decimal'} ayuda={u.uno === 'uso' ? undefined : 'Una hora y media es 1,5.'} />
        <Campo label="¿Qué día?" type="date" value={fecha} max={HOY} onChange={v => { if (v) setFecha(v) }} />
      </>}
      {r && pagadoDe(r) > 0 && <Nota tono="aviso">De esa reserva ya pagó {pesos(pagadoDe(r))}. Si la cubrís con el {u.pack}, esa plata queda a su favor: arreglala con esa persona.</Nota>}
      {vencidoEl(pack.datos, dia) && <Nota tono="aviso">{vencidoEl(pack.datos, HOY) ? `Este ${u.pack} venció el ${fechaCorta(pack.datos.vence!)}.` : `Este ${u.pack} vence el ${fechaCorta(pack.datos.vence!)}, antes de esa reserva.`} Podés descontar igual.</Nota>}
    </Formulario>
  )
}

function Detalle({ pack, negocio, reservas, u, cambiar, borrar, onVerReserva, onCobrar, onEditar, onCerrar }: Pick<PropsModulo, 'negocio' | 'reservas' | 'cambiar' | 'borrar' | 'onVerReserva'> & { pack: Pack; u: Unidades; onCobrar: () => void; onEditar: () => void; onCerrar: () => void }) {
  const [error, setError] = useState('')
  const [pide, setPide] = useState<string | 'borrar' | null>(null)
  const d = pack.datos
  const quedan = quedanDe(d)
  const wa = linkWhatsApp(d.telefono, `Hola ${d.clienteNombre.split(' ')[0]}, te escribimos de ${negocio.nombre}. De tu ${u.pack} «${d.nombre}» ${quedan === 1 ? 'te queda' : 'te quedan'} ${cuantas(quedan, u)}${d.vence ? `. ${vencidoEl(d, HOY) ? 'Venció' : 'Vence'} el ${fechaCorta(d.vence)}` : ''}.${d.pagado ? '' : ` Falta pagar ${pesos(d.precio)}.`}`)
  const deshacer = async (id: string) => { const m = await cambiar(pack, { datos: { ...d, usos: d.usos.filter(x => x.id !== id) } }, `Devuelto al ${u.pack}`); setError(m ?? ''); if (m === null) setPide(null) }
  const quitar = async () => { const m = await borrar(pack, `${u.pack === 'pase' ? 'Pase' : 'Pack'} borrado`); if (m === null) onCerrar(); else setError(m) }
  const alerta = error && <span role="alert" className="rv-error" style={{ display: 'block', marginTop: 8 }}>{error}</span>
  if (pide === 'borrar') return <Pregunta titulo={`¿Borrar el ${u.pack} de ${d.clienteNombre}?`} texto={<>No se puede deshacer.{alerta}</>} onVolver={() => setPide(null)} respuestas={[{ label: 'Sí, borrarlo', peligro: true, Icon: Trash2, onElegir: () => void quitar() }]} />
  const uso = d.usos.find(x => x.id === pide)
  if (uso) {
    const r = uso.reservaId ? reservas.find(y => y.id === uso.reservaId) : undefined
    return <Pregunta titulo={`${cuantas(uso.horas, u)} del ${fechaCorta(uso.fecha)}`} texto={alerta || undefined} volver="Volver" onVolver={() => setPide(null)} respuestas={[{ label: `Devolver ${cuantas(uso.horas, u)} al ${u.pack}`, Icon: Undo2, onElegir: () => void deshacer(uso.id) }, ...(r ? [{ label: 'Ver la reserva', Icon: Eye, onElegir: () => onVerReserva(r.id) }] : [])]} />
  }
  return (
    <Pregunta titulo={d.clienteNombre} volver="Cerrar" onVolver={onCerrar} texto={<>{d.nombre}, {pesos(d.precio)}, {d.pagado ? 'pagado' : 'sin pagar'}. {quedan === 0 ? 'Se usó entero' : `${quedanTxt(quedan, u)} de ${d.horas.toLocaleString('es-AR')}`}.{alerta}</>} respuestas={[
      ...(!d.pagado && d.precio > 0 ? [{ label: `Cobrarle ${pesos(d.precio)}`, Icon: Wallet, onElegir: onCobrar }] : []),
      ...(wa ? [{ label: 'Contarle cuánto le queda', detalle: 'Se abre WhatsApp con el mensaje escrito.', Icon: MessageCircle, onElegir: () => { window.open(wa, '_blank', 'noopener') } }] : []),
      { label: 'Cambiar los datos', Icon: Pencil, onElegir: onEditar },
      // Solo uno cargado por error: con usos o cobrado, es historia.
      ...(d.usos.length === 0 && !d.pagado ? [{ label: 'Borrarlo', peligro: true, Icon: Trash2, onElegir: () => setPide('borrar') }] : []),
    ]}>
      {d.usos.length > 0 && <ul className="pck-usos">{[...d.usos].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(x => {
        const r = x.reservaId ? reservas.find(y => y.id === x.reservaId) : undefined
        return <li key={x.id}><span><b>{fechaCorta(x.fecha)}: usó {cuantas(x.horas, u)}</b>{r ? `${unidadPorId(negocio, r.unidadId)?.nombre ?? ''}, ${hhmm(r.inicio ?? 0)} a ${hhmm(r.fin ?? 0)}` : x.reservaId ? 'Una reserva anterior' : 'Sin reserva'}{r?.estado === 'cancelada' && <> · <em>se canceló</em></>}</span><button type="button" className="rv-btn" onClick={() => { setError(''); setPide(x.id) }} aria-label={`Corregir lo del ${fechaCorta(x.fecha)}`}><Pencil size={17} aria-hidden /></button></li>
      })}</ul>}
    </Pregunta>
  )
}

/** Lo que costarían sueltas, con la tarifa más barata. Solo donde se cobra por hora. */
export const sueltasDesde = (n: Pick<NegocioAlquiler, 'tipo' | 'unidades'>, horas: number) =>
  n.tipo === 'cancha' && n.unidades.length && horas > 0 ? Math.min(...n.unidades.map(x => x.tarifaHora)) * horas : 0

function FormPack({ pack, negocio, clientes, reservas, u, crear, cambiar, onCerrar }: Pick<PropsModulo, 'negocio' | 'clientes' | 'reservas' | 'crear' | 'cambiar'> & { pack: Pack | null; u: Unidades; onCerrar: () => void }) {
  const sugeridos = packsSugeridos(negocio.rubro)
  const [v, setV] = useState(() => ({
    clienteNombre: pack?.datos.clienteNombre ?? '', telefono: pack?.datos.telefono ?? '', nombre: pack?.datos.nombre ?? sugeridos[1][0], horas: pack?.datos.horas ?? sugeridos[1][1],
    precio: pack?.datos.precio ?? 0, vence: pack ? pack.datos.vence ?? '' : sumarDias(HOY, 60),
  }))
  const [otro, setOtro] = useState(false)
  const [pago, setPago] = useState(false)
  const [gratis, setGratis] = useState(false)
  const [metodo, setMetodo] = useState<MetodoDePago>('TRANSFERENCIA')
  const poner = (c: Partial<typeof v>) => setV(a => ({ ...a, ...c }))
  const usadas = pack ? usadasDe(pack.datos) : 0
  const sueltas = sueltasDesde(negocio, v.horas)
  const falta = !v.clienteNombre.trim() ? 'Elegí de quién es.' : !v.nombre.trim() ? `Ponele un nombre al ${u.pack}.` : v.horas <= 0 ? `Escribí ${u.cuantos} ${u.varios} tiene.`
    : v.horas < usadas ? `Ya usó ${cuantas(usadas, u)}: no puede tener menos.` : v.precio <= 0 && !gratis && !pack?.datos.pagado ? 'Poné el precio, o marcá que es gratis.' : null
  const guardar = () => {
    const base = { clienteNombre: v.clienteNombre.trim(), telefono: v.telefono.trim(), nombre: v.nombre.trim(), horas: v.horas, precio: v.precio, ...(v.vence ? { vence: v.vence } : {}) }
    if (pack) return cambiar(pack, { datos: { ...base, pagado: pack.datos.pagado || v.precio === 0, ...(pack.datos.metodo ? { metodo: pack.datos.metodo } : {}), usos: pack.datos.usos } }, 'Cambios guardados')
    return crear({ tipo: 'pack', datos: { ...base, pagado: pago || v.precio === 0, ...(pago && v.precio > 0 ? { metodo } : {}), usos: [] } }, `${u.pack === 'pase' ? 'Pase' : 'Pack'} anotado`)
  }
  const sugerido = sugeridos.findIndex(([n, h]) => v.nombre === n && v.horas === h)
  return (
    <Formulario titulo={pack ? 'Cambiar los datos' : v.clienteNombre ? `Nuevo ${u.pack} para ${nombreDePila(v.clienteNombre)}` : `¿Para quién es el ${u.pack}?`} boton={pago && v.precio > 0 ? `Vendido y cobré ${pesos(v.precio)}` : 'Guardar'} falta={falta} onGuardar={guardar} onCerrar={onCerrar} ancho={500}>
      {pack ? <><Campo label="Nombre" value={v.clienteNombre} maxLength={80} onChange={x => poner({ clienteNombre: x })} /><Campo label="Teléfono" type="tel" inputMode="tel" value={v.telefono} maxLength={40} onChange={x => poner({ telefono: x })} /></>
        : v.clienteNombre ? <Hecho onCambiar={() => poner({ clienteNombre: '', telefono: '' })}>{v.clienteNombre}{v.telefono && <small>{v.telefono}</small>}</Hecho>
          : <ElegirPersona clientes={clientes} reservas={reservas} onElegir={c => poner({ clienteNombre: c.nombre, telefono: c.telefono })} />}
      {(pack || v.clienteNombre) && <>
        {!pack && <Botones titulo={`¿Qué ${u.pack}?`} columnas={2} valor={otro || sugerido < 0 ? -1 : sugerido} onChange={i => { setOtro(i < 0); if (i >= 0) poner({ nombre: sugeridos[i][0], horas: sugeridos[i][1] }) }} opciones={[...sugeridos.map(([label], id) => ({ id, label })), { id: -1, label: 'Otro' }]} />}
        {(pack || otro || sugerido < 0) && <><Campo label={`Nombre del ${u.pack}`} value={v.nombre} maxLength={60} onChange={x => poner({ nombre: x })} /><CampoNumero label={u.uno === 'uso' ? '¿Cuántos usos?' : '¿Cuántas horas?'} valor={v.horas} onValor={x => poner({ horas: x })} /></>}
        <CampoNumero label="Precio" plata valor={v.precio} onValor={x => poner({ precio: x })} ayuda={pack?.datos.pagado ? 'Ya está pagado: cambiarlo no registra otro cobro.' : sueltas ? `Sueltas saldrían desde ${pesos(sueltas)}.` : undefined} />
        {v.precio <= 0 && !pack?.datos.pagado && <FilaSwitch titulo="Es gratis" on={gratis} onChange={setGratis} />}
        <Campo label="Vence" type="date" value={v.vence} onChange={x => poner({ vence: x })} ayuda="Vacío: no vence." />
        {!pack && v.precio > 0 && <FilaSwitch titulo="Ya lo pagó" on={pago} onChange={setPago} />}
        {!pack && v.precio > 0 && pago && <ElegirMetodo valor={metodo} onChange={setMetodo} />}
      </>}
    </Formulario>
  )
}
