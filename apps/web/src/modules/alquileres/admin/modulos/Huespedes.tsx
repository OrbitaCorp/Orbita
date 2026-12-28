// El registro de quienes se alojan, como los documentos en fila sobre el
// mostrador: uno por persona, y un hueco por cada uno que falta. La planilla
// se imprime o se baja. Son datos personales: se guardan solo para esto y se
// borran desde acá, también los de una reserva cancelada o vieja que ya no
// está en la agenda.
import { useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Download, MessageCircle, Plus, Printer } from 'lucide-react'
import { fechaRelativa, partes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { Campo, Modal } from '@/design-system/reservas/piezas'
import { HOY, capital, clientePorId, codigoDe, cuenta, palabrasDe, unidadPorId, type Cliente, type NegocioAlquiler, type Reserva } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { BotonFinal, Facil } from '../facil'
import { nombreDePila } from '../llaves'
import { BotonConfirmar } from '../piezas'
import { CSS_RESUMEN, Opciones, Titular } from '../resumen'
import { dondeYCuando, quienDe, type PropsModulo } from './comunes'

type Huesped = Registro<'huesped'>
export interface Fila { r: Reserva; huespedes: Huesped[] }

/** Los días hacia adelante que cuentan como "próximas llegadas". */
const PRONTO = 7

/** Las reservas por momento, cada una con sus huéspedes. Primero las llegadas de hoy y de los próximos días. */
export function porMomento(reservas: Reserva[], registros: Registro[], hoy: ISO) {
  const deCada = new Map<string, Huesped[]>()
  for (const h of deTipo(registros, 'huesped')) deCada.set(h.reservaId ?? '', [...(deCada.get(h.reservaId ?? '') ?? []), h])
  const filas = reservas.filter(r => r.estado !== 'cancelada' && r.entrada && r.salida).map(r => ({ r, huespedes: deCada.get(r.id) ?? [] })).sort((a, b) => a.r.entrada!.localeCompare(b.r.entrada!))
  const visibles = new Set(filas.map(f => f.r.id))
  const pronto = sumarDias(hoy, PRONTO)
  return {
    llegan: filas.filter(({ r }) => r.entrada! >= hoy && r.entrada! <= pronto),
    estan: filas.filter(({ r }) => r.entrada! < hoy && r.salida! >= hoy),
    adelante: filas.filter(({ r }) => r.entrada! > pronto),
    fueron: filas.filter(({ r }) => r.salida! < hoy).reverse(),
    /** De una reserva cancelada, borrada o de hace mucho: ya no hacen falta, y tienen que poder borrarse. */
    sueltos: [...deCada].filter(([id]) => !visibles.has(id)).flatMap(([, h]) => h),
  }
}

const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const soloLetras = (s: string) => plano(s).replace(/[.\s-]/g, '')
/** Busca en quien reservó, la unidad, el código y los datos de cada huésped. Un documento, con o sin puntos. */
export function buscarFilas(filas: Fila[], texto: string, negocio: NegocioAlquiler, clientes: Cliente[]): Fila[] {
  const q = plano(texto.trim())
  if (!q) return filas
  return filas.filter(({ r, huespedes }) => [quienDe(r, clientes), unidadPorId(negocio, r.unidadId)?.nombre ?? '', codigoDe(r), ...huespedes.flatMap(h => [h.datos.nombre, h.datos.documento, h.datos.vehiculo ?? ''])]
    .some(x => plano(x).includes(q) || (soloLetras(q) !== '' && soloLetras(x).includes(soloLetras(q)))))
}

const dma = (f?: ISO) => { if (!f) return ''; const p = partes(f); return `${String(p.dia).padStart(2, '0')}/${String(p.mes).padStart(2, '0')}/${p.anio}` }
export const COLUMNAS = ['Unidad', 'Entrada', 'Salida', 'Nombre', 'Documento', 'Nacionalidad', 'Nacimiento', 'Domicilio', 'Vehículo', 'Reserva']
/** Una fila por huésped, en el orden de las columnas. */
export const planillaDe = (filas: Fila[], negocio: NegocioAlquiler): string[][] => filas.flatMap(({ r, huespedes }) => huespedes.map(({ datos: d }) =>
  [unidadPorId(negocio, r.unidadId)?.nombre ?? negocio.nombre, dma(r.entrada), dma(r.salida), d.nombre, d.documento, d.nacionalidad, dma(d.nacimiento), d.domicilio ?? '', d.vehiculo ?? '', codigoDe(r)]))

/** El CSV que Excel abre bien acá: punto y coma, tildes, y nada que se lea como una fórmula. */
export function csvDe(filas: string[][]): string {
  const celda = (v: string) => `"${(/^\s*[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`
  return `\uFEFF${[COLUMNAS, ...filas].map(f => f.map(celda).join(';')).join('\r\n')}`
}
function bajar(nombre: string, contenido: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = nombre; a.click()
  URL.revokeObjectURL(url)
}

/** Qué falta para guardar a alguien, o null. */
export function motivoDeHuesped(d: DatosDe['huesped'], hoy: ISO): string | null {
  if (!d.nombre) return 'Escribí el nombre y el apellido.'
  if (!d.documento) return 'Escribí el documento o el pasaporte.'
  if (!d.nacionalidad) return 'Escribí la nacionalidad.'
  if (d.nacimiento && (d.nacimiento > hoy || d.nacimiento < '1900-01-01')) return 'Revisá la fecha de nacimiento.'
  return null
}

/** Cuántos documentos faltan. Sin saber cuántos vienen, al menos el de quien reservó. */
export const cuantosFaltan = ({ r, huespedes }: Fila) => Math.max(0, (r.huespedes ?? 1) - huespedes.length)
export const mensajePedirDatos = (n: NegocioAlquiler, r: Reserva, nombre: string, faltan: number) =>
  `Hola ${nombre.split(' ')[0]}, te escribimos de ${n.nombre}. ${r.entrada! >= HOY ? 'Para tenerte todo listo cuando llegues, pasanos' : 'Para completar el registro, pasanos'} ${faltan === 1 ? 'los datos de quien falta anotar' : `los datos de las ${faltan} personas que faltan anotar`}: nombre y apellido, documento y nacionalidad. Si vienen en auto, también la patente. ¡Gracias!`

const CSS = `
  .alu { display: grid; gap: 12px; list-style: none; margin: 0; padding: 0; }
  .alu > li { padding: 16px; border-radius: 18px; background: var(--color-bg); min-width: 0; }
  .dark .alu > li { background: color-mix(in srgb, var(--color-text) 8%, var(--color-bg)); }
  .alu-cab { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  .alu-cab div { min-width: 0; font-size: 14.5px; line-height: 1.35; color: var(--color-body); } .alu-cab b { display: block; font-size: 18px; line-height: 1.2; letter-spacing: -0.015em; color: var(--color-text); overflow-wrap: anywhere; }
  .alu-cab strong { flex-shrink: 0; font-size: 15px; color: var(--color-text); white-space: nowrap; } .alu-cab strong[data-urge='true'] { color: var(--chip-error-fg); }
  .alu-otro { appearance: none; border: 0; background: none; font: inherit; font-size: 15px; font-weight: 600; color: var(--color-body); min-height: 44px; margin-top: 4px; padding: 0; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; border-radius: 8px; } .alu-otro:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .alu-cab strong[data-listo='true'] { color: var(--chip-success-fg); }
  .alu-docs { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; margin-top: 14px; }
  /* Un documento: la foto, dos renglones y la franja. */
  .alu-doc { appearance: none; position: relative; border: 0; border-radius: 9px; aspect-ratio: 1.5; min-width: 0; padding: 12px 8px 6px 40px; background: #CFE3F7; color: #12275A; font: inherit; font-size: 13.5px; line-height: 1.15; font-weight: 700; text-align: left; cursor: pointer; overflow: hidden; display: flex; flex-direction: column; justify-content: center; gap: 6px; }
  .alu-doc::before { content: ''; position: absolute; inset: 0 0 auto; height: 8px; background: #3F7CC4; }
  .alu-doc > svg { position: absolute; left: 8px; top: 50%; width: 26px; transform: translateY(-38%); }
  .alu-doc span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .alu-doc i { height: 3px; border-radius: 2px; background: #7FA6D3; width: 80%; } .alu-doc i + i { width: 55%; }
  .alu-doc[data-falta='true'] { padding: 6px; align-items: center; background: transparent; border: 2px dashed var(--color-muted); color: var(--color-text); text-align: center; gap: 2px; } .alu-doc[data-falta='true']::before { display: none; }
  .alu-doc[data-falta='true'] > svg { position: static; transform: none; width: 22px; }
  .alu-doc:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
  .alu-pedir.rv-btn { width: 100%; min-height: 48px; margin-top: 12px; border-radius: 13px; font-size: 15.5px; }
  .alu-planillas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 24px; } .alu-planillas .rv-btn { min-height: 54px; border-radius: 14px; font-size: 15.5px; }
  .alu-mas summary { min-height: 48px; display: flex; align-items: center; font-size: 16px; font-weight: 600; color: var(--color-text); cursor: pointer; }
  @media (min-width: 900px) { .alu { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
  .alu-planilla { display: none; }
  @media print {
    /* La planilla cuelga del body: al imprimir se ve solo ella. El papel es siempre claro. */
    body:has(> .alu-planilla) > :not(.alu-planilla) { display: none !important; }
    .alu-planilla { display: block; color-scheme: light; color: CanvasText; background: Canvas; font-size: 11px; }
    .alu-planilla h1 { font-size: 16px; margin: 0 0 4px; color: inherit; }
    .alu-planilla table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    .alu-planilla th, .alu-planilla td { border: 1px solid CanvasText; padding: 4px 6px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
    .alu-planilla tr { break-inside: avoid; }
    @page { size: landscape; margin: 12mm; }
  }
`

const Cara = () => <svg viewBox="0 0 26 30" aria-hidden><rect width="26" height="30" rx="3" fill="#FFFFFF" /><circle cx="13" cy="11" r="5.5" fill="#3F7CC4" /><path d="M3 30c0-7 4.500-11 10-11s10 4 10 11z" fill="#3F7CC4" /></svg>

export default function Huespedes({ negocio, reservas, clientes, registros, modulo, reservaInicial, crear, cambiar, borrar }: PropsModulo) {
  const inicial = reservas.find(r => r.id === reservaInicial)
  const [ver, setVer] = useState<'proximas' | 'pasadas'>(inicial?.salida && inicial.salida < HOY ? 'pasadas' : 'proximas')
  const [texto, setTexto] = useState('')
  const [abierta, setAbierta] = useState<{ reserva: string; huesped?: string } | null>(null)
  const [imprimir, setImprimir] = useState(false)
  const [todas, setTodas] = useState(false)
  const palabras = palabrasDe(negocio)
  const m = porMomento(reservas, registros, HOY)
  const buscar = (f: Fila[]) => buscarFilas(f, texto, negocio, clientes)
  const llegan = buscar(m.llegan), estan = buscar(m.estan), adelante = buscar(m.adelante), fueron = buscar(m.fueron)
  const aLaVista = ver === 'proximas' ? [...llegan, ...estan, ...adelante] : fueron
  const planilla = planillaDe(aLaVista, negocio)
  const urgentes = [...m.estan, ...m.llegan.filter(f => f.r.entrada === HOY)].filter(f => cuantosFaltan(f) > 0)
  const faltan = [...m.llegan, ...m.estan].reduce((s, f) => s + cuantosFaltan(f), 0)
  const reserva = abierta ? reservas.find(r => r.id === abierta.reserva) : undefined
  const filaInicial = inicial && aLaVista.find(f => f.r.id === inicial.id)

  const fila = (f: Fila) => {
    const { r, huespedes } = f
    const quien = quienDe(r, clientes), faltanAca = cuantosFaltan(f), seFue = r.salida! < HOY
    const c = r.evento ? undefined : clientePorId(r.clienteId, clientes)
    const pedir = !seFue && faltanAca > 0 && c ? linkWhatsApp(c.telefono, mensajePedirDatos(negocio, r, c.nombre, faltanAca)) : null
    // Hasta seis huecos; un contingente de treinta no necesita treinta.
    const huecos = Math.min(faltanAca, 6)
    return (
      <li key={r.id}>
        <div className="alu-cab">
          <div><b>{quien}</b>{dondeYCuando(negocio, r)}{r.entrada! >= HOY && <> · <span>llega {fechaRelativa(r.entrada!, HOY).toLowerCase()}</span></>}</div>
          <strong data-listo={faltanAca === 0} data-urge={urgentes.some(u => u.r.id === r.id)}>{r.huespedes ? `${huespedes.length} de ${r.huespedes}` : faltanAca ? 'Falta' : 'Listo'}</strong>
        </div>
        <div className="alu-docs">
          {huespedes.map(h => <button key={h.id} type="button" className="alu-doc" onClick={() => setAbierta({ reserva: r.id, huesped: h.id })} aria-label={`Ver los datos de ${h.datos.nombre}`}><Cara /><span>{nombreDePila(h.datos.nombre)}</span><i aria-hidden /><i aria-hidden /></button>)}
          {Array.from({ length: huecos }, (_, i) => <button key={i} type="button" className="alu-doc" data-falta="true" onClick={() => setAbierta({ reserva: r.id })} aria-label={`Anotar a alguien de ${quien}`}><Plus aria-hidden />{i === huecos - 1 && faltanAca > huecos ? `y ${faltanAca - huecos} más` : 'Falta'}</button>)}
        </div>
        {!faltanAca && <button type="button" className="alu-otro" onClick={() => setAbierta({ reserva: r.id })} aria-label={`Anotar a alguien más de ${quien}`}><Plus size={17} aria-hidden /> Alguien más</button>}
        {pedir && <a className="rv-btn alu-pedir" href={pedir} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden /> Pedirle los datos a {nombreDePila(c!.nombre)}</a>}
      </li>
    )
  }
  const caja = (titulo: string, filas: Fila[]) => { const l = filas.filter(f => f !== filaInicial); return l.length > 0 && <section aria-label={titulo}><h2>{titulo}</h2><ul className="alu">{l.map(fila)}</ul></section> }
  const tope = ver === 'proximas' ? 6 : 10
  const recortar = (f: Fila[]) => (todas || texto ? f : f.slice(0, tope))
  const verMas = (f: Fila[]) => !todas && !texto && f.length > tope && <button type="button" className="rv-btn" style={{ marginTop: 12, minHeight: 48 }} onClick={() => setTodas(true)}>Ver las {f.length}</button>

  return (
    <div className="rv-pagina res">
      <style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={faltan ? `${urgentes.length ? 'En total faltan' : 'Llegan en los próximos siete días. Faltan'} los datos de ${cuenta(faltan, 'persona', 'personas')}.` : undefined}>
        <span className="rv-sr">{modulo.label}: </span>{urgentes.length === 1 ? `${urgentes[0].r.entrada === HOY ? 'Hoy llega' : 'Ya está'} ${nombreDePila(quienDe(urgentes[0].r, clientes))} y faltan sus datos` : urgentes.length ? `Faltan datos de ${urgentes.length} reservas que ya están o llegan hoy` : faltan ? 'Nadie de hoy sin anotar' : m.llegan.length || m.estan.length ? 'Están todos anotados' : 'Nadie llega en los próximos siete días'}
      </Titular>
      <Opciones label="Qué reservas" valor={ver} onChange={v => { setVer(v); setTodas(false) }} opciones={[{ id: 'proximas', label: 'Llegan o ya están' }, { id: 'pasadas', label: 'Ya se fueron' }]} />
      {(texto || reservas.length > 8) && <Campo label="Buscar" value={texto} onChange={setTexto} placeholder="Nombre, documento o patente" />}
      {filaInicial && <section aria-label="La reserva que estabas viendo"><h2>La que estabas viendo</h2><ul className="alu">{fila(filaInicial)}</ul></section>}
      {ver === 'proximas' ? <>
        {caja('Están ahora', estan)}
        {caja('Llegan en estos días', llegan)}
        {caja('Más adelante', recortar(adelante))}
        {verMas(adelante)}
      </> : <>
        {caja('Ya se fueron', recortar(fueron))}
        {verMas(fueron)}
      </>}
      {!aLaVista.length && (texto || ver === 'pasadas') && <p className="res-sub" style={{ marginTop: 18 }}>{texto ? 'No encontramos a nadie. Probá con otro nombre o mirá en la otra lista.' : 'Todavía no se fue nadie.'}</p>}
      {ver === 'pasadas' && m.sueltos.length > 0 && !texto && (
        <section aria-label="De reservas canceladas o viejas">
          <h2>De reservas canceladas o viejas</h2>
          <p className="res-sub" style={{ marginBottom: 10 }}>Si ya no los necesitás, borralos.</p>
          <ul className="res-lista">{m.sueltos.map(h => <li key={h.id} className="res-persona"><div><span><b>{h.datos.nombre}</b><small>{h.datos.documento} · {h.datos.nacionalidad}</small></span></div><BotonConfirmar pregunta="¿Borrar sus datos?" si="Sí, borrar" onConfirmar={() => void borrar(h, 'Datos borrados')}>Borrar</BotonConfirmar></li>)}</ul>
        </section>
      )}
      {planilla.length > 0 && <div className="alu-planillas">
        <button type="button" className="rv-btn" onClick={() => { flushSync(() => setImprimir(true)); window.print() }}><Printer size={18} aria-hidden /> Imprimir la planilla</button>
        <button type="button" className="rv-btn" onClick={() => bajar(`huespedes-${HOY}.csv`, csvDe(planilla))}><Download size={18} aria-hidden /> Bajar para Excel</button>
      </div>}
      <p className="res-sub" style={{ margin: '16px 0 0', fontSize: 14.5 }}>{planilla.length > 0 && `La planilla lleva a ${planilla.length === 1 ? 'la persona' : `las ${planilla.length} personas`} de esta lista. `}Son datos personales: borralos cuando no hagan falta. No reemplaza el libro o el registro que pida tu provincia.{negocio.calendariosExternos.length > 0 && ' Los de Airbnb no aparecen: no son reservas tuyas en Órbita.'}</p>
      {reserva && abierta && <DeLaReserva key={`${reserva.id}:${abierta.huesped ?? ''}`} reserva={reserva} huesped={abierta.huesped} negocio={negocio} clientes={clientes} huespedes={deTipo(registros, 'huesped').filter(h => h.reservaId === reserva.id)} crear={crear} cambiar={cambiar} borrar={borrar} onCerrar={() => setAbierta(null)} />}
      {imprimir && createPortal(
        <div className="alu-planilla">
          <h1>{modulo.label} · {negocio.nombre}</h1>
          <div>{ver === 'proximas' ? 'Próximas y en curso' : 'Ya se fueron'} · impresa el {dma(HOY)} · {cuenta(planilla.length, 'persona', 'personas')}</div>
          <table>
            <thead><tr>{COLUMNAS.map((c, i) => <th key={c}>{i === 0 ? capital(palabras.unidad) : c}</th>)}</tr></thead>
            <tbody>{planilla.map((f, i) => <tr key={i}>{f.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody>
          </table>
        </div>, document.body)}
    </div>
  )
}

const VACIO = { nombre: '', documento: '', nacionalidad: 'Argentina', nacimiento: '', domicilio: '', vehiculo: '' }

/** Los datos de uno. Al anotar, sigue con el próximo hasta que están todos los que vienen. */
function DeLaReserva({ reserva, huesped, negocio, clientes, huespedes, crear, cambiar, borrar, onCerrar }: Pick<PropsModulo, 'negocio' | 'clientes' | 'crear' | 'cambiar' | 'borrar'> & { reserva: Reserva; huesped?: string; huespedes: Huesped[]; onCerrar: () => void }) {
  const edita = huesped ? huespedes.find(h => h.id === huesped) : undefined
  // El primero que se carga suele ser quien reservó.
  const [v, setV] = useState(() => edita ? { ...VACIO, ...edita.datos } : { ...VACIO, nombre: huespedes.length || reserva.evento ? '' : clientes.find(c => c.id === reserva.clienteId)?.nombre ?? '' })
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const set = (k: keyof typeof VACIO) => (x: string) => setV(a => ({ ...a, [k]: x }))
  const vienen = reserva.huespedes ?? 1
  const numero = huespedes.length + 1, sigue = !huesped && numero < vienen
  const guardar = async () => {
    if (guardando) return
    const t = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()])) as typeof VACIO
    const datos: DatosDe['huesped'] = { nombre: t.nombre, documento: t.documento, nacionalidad: t.nacionalidad, ...(t.nacimiento ? { nacimiento: t.nacimiento } : {}), ...(t.domicilio ? { domicilio: t.domicilio } : {}), ...(t.vehiculo ? { vehiculo: t.vehiculo } : {}) }
    const falta = motivoDeHuesped(datos, HOY)
    if (falta) { setError(falta); return }
    setError(''); setGuardando(true)
    const motivo = edita ? await cambiar(edita, { datos }, 'Datos guardados') : await crear({ tipo: 'huesped', reservaId: reserva.id, datos }, `${nombreDePila(datos.nombre)} quedó anotado`)
    setGuardando(false)
    if (motivo !== null) setError(motivo)
    else if (sigue) setV({ ...VACIO, nacionalidad: t.nacionalidad })
    else onCerrar()
  }
  return (
    <Modal titulo={edita ? edita.datos.nombre : vienen > 1 && numero <= vienen ? `Persona ${numero} de ${vienen}` : 'Anotar a alguien'} bajada={`${quienDe(reserva, clientes)} · ${dondeYCuando(negocio, reserva)}`} ancho={500} onCerrar={onCerrar} onEnviar={() => void guardar()}
      pie={<>{error && <span role="alert" className="rv-modal-izq rv-error" style={{ fontSize: 14 }}>{error}</span>}<BotonFinal disabled={guardando} aria-busy={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : sigue ? 'Guardar y seguir con el próximo' : 'Guardar'}</BotonFinal></>}>
      <button type="submit" hidden tabIndex={-1} aria-hidden />
      <Facil>
        <Campo label="Nombre y apellido" value={v.nombre} onChange={set('nombre')} maxLength={120} autoComplete="off" />
        <Campo label="Documento o pasaporte" value={v.documento} onChange={set('documento')} maxLength={40} autoComplete="off" />
        <Campo label="Nacionalidad" value={v.nacionalidad} onChange={set('nacionalidad')} maxLength={60} autoComplete="off" />
        <details className="alu-mas" open={!!edita && !!(edita.datos.nacimiento || edita.datos.vehiculo || edita.datos.domicilio)}>
          <summary>Patente, nacimiento y domicilio</summary>
          <div className="aln">
            <Campo label="Patente del auto" value={v.vehiculo} onChange={set('vehiculo')} maxLength={60} autoComplete="off" />
            <Campo label="Nacimiento" type="date" value={v.nacimiento} onChange={set('nacimiento')} max={HOY} />
            <Campo label="Domicilio" value={v.domicilio} onChange={set('domicilio')} maxLength={160} autoComplete="off" />
          </div>
        </details>
        {edita && <div><BotonConfirmar pregunta="¿Borrar sus datos?" si="Sí, borrar" onConfirmar={() => { setError(''); void borrar(edita, 'Datos borrados').then(x => (x === null ? onCerrar() : setError(x))) }}>Borrar sus datos</BotonConfirmar></div>}
      </Facil>
    </Modal>
  )
}
