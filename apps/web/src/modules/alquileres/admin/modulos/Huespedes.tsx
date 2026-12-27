// El registro de quienes se alojan, reserva por reserva: cuántos hay anotados
// de cuántos vienen, y la planilla para imprimir o bajar. Son datos
// personales: se guardan solo para esto y se borran desde acá, también los de
// una reserva cancelada o vieja que ya no está en la agenda.
import { useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Download, Pencil, Plus, Printer } from 'lucide-react'
import { fechaRelativa, partes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { Campo, Chip, Encabezado, Modal, Nota, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { HOY, capital, codigoDe, cuenta, palabrasDe, unidadPorId, type Cliente, type NegocioAlquiler, type Reserva } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { BotonConfirmar } from '../piezas'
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

const CSS = `
  .alu-fila { display: flex; align-items: center; gap: 10px 14px; padding: 12px 0; flex-wrap: wrap; }
  .alu-fila .rv-item-cuerpo { flex: 1 1 200px; }
  .alu-fila .rv-item-titulo, .alu-fila .rv-item-sub { white-space: normal; overflow-wrap: anywhere; }
  .alu-filtros { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 14px; align-items: end; }
  @media (max-width: 640px) { .alu-filtros { grid-template-columns: minmax(0, 1fr); } }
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

export default function Huespedes({ negocio, reservas, clientes, registros, modulo, reservaInicial, crear, cambiar, borrar }: PropsModulo) {
  const inicial = reservas.find(r => r.id === reservaInicial)
  const [ver, setVer] = useState<'proximas' | 'pasadas'>(inicial?.salida && inicial.salida < HOY ? 'pasadas' : 'proximas')
  const [texto, setTexto] = useState('')
  const [abierta, setAbierta] = useState<string | null>(inicial?.id ?? null)
  const [imprimir, setImprimir] = useState(false)
  const [todas, setTodas] = useState(false)
  const palabras = palabrasDe(negocio)
  const m = porMomento(reservas, registros, HOY)
  const buscar = (f: Fila[]) => buscarFilas(f, texto, negocio, clientes)
  const llegan = buscar(m.llegan), estan = buscar(m.estan), adelante = buscar(m.adelante), fueron = buscar(m.fueron)
  const aLaVista = ver === 'proximas' ? [...llegan, ...estan, ...adelante] : fueron
  const planilla = planillaDe(aLaVista, negocio)
  const faltan = m.llegan.filter(f => f.huespedes.length < (f.r.huespedes ?? 1)).length
  const reserva = abierta ? reservas.find(r => r.id === abierta) : undefined

  const fila = ({ r, huespedes }: Fila) => {
    const vienen = r.huespedes
    const completo = huespedes.length >= (vienen ?? 1)
    return (
      <div key={r.id} className="alu-fila">
        <div className="rv-item-cuerpo">
          <span className="rv-item-titulo">{quienDe(r, clientes)}</span>
          <span className="rv-item-sub">{dondeYCuando(negocio, r)}{r.entrada! >= HOY && ` · llega ${fechaRelativa(r.entrada!, HOY).toLowerCase()}`}</span>
        </div>
        <Chip tono={completo ? 'ok' : 'aviso'}>{vienen ? `${huespedes.length} de ${vienen}` : cuenta(huespedes.length, 'registrado', 'registrados')}</Chip>
        <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbierta(r.id)} aria-label={`${huespedes.length ? 'Ver o agregar huéspedes' : 'Registrar huéspedes'} de ${quienDe(r, clientes)}`}>{huespedes.length ? 'Ver y agregar' : 'Registrar'}</button>
      </div>
    )
  }
  const caja = (titulo: string, filas: Fila[], vacio?: string) => (filas.length > 0 || vacio) && (
    <section className="rv-card rv-card--pad" aria-label={titulo}>
      <h2 className="rv-h2" style={{ marginBottom: 4 }}>{titulo}</h2>
      {filas.length ? <div className="rv-lista">{filas.map(fila)}</div> : <p className="rv-ayuda" style={{ margin: 0 }}>{vacio}</p>}
    </section>
  )
  const recortar = (f: Fila[]) => (todas || texto ? f : f.slice(0, 20))
  const verMas = (f: Fila[]) => !todas && !texto && f.length > 20 && <button type="button" className="rv-btn" onClick={() => setTodas(true)}>Ver las {f.length}</button>

  return (
    <div className="rv-pagina">
      <style>{CSS}</style>
      <Encabezado titulo={modulo.label}
        bajada={faltan ? `${cuenta(faltan, 'reserva que llega en estos días todavía tiene', 'reservas que llegan en estos días todavía tienen')} gente sin registrar.` : m.llegan.length ? 'Los que llegan en estos días ya están registrados.' : 'Nadie llega en los próximos siete días.'}
        acciones={<>
          <button type="button" className="rv-btn" disabled={!planilla.length} onClick={() => bajar(`huespedes-${HOY}.csv`, csvDe(planilla))}><Download size={15} aria-hidden /> Bajar CSV</button>
          <button type="button" className="rv-btn" disabled={!planilla.length} onClick={() => { flushSync(() => setImprimir(true)); window.print() }}><Printer size={15} aria-hidden /> Imprimir planilla</button>
        </>} />
      <div className="rv-pila">
        <Nota tono="info">Son datos personales: se guardan solo para este registro y los podés borrar cuando no hagan falta. Esto no reemplaza el libro o el registro que pida tu provincia: consultalo.</Nota>
        <div className="alu-filtros">
          <Campo label="Buscar" value={texto} onChange={setTexto} placeholder="Nombre, documento, patente o código" />
          <Segmentado label="Qué reservas" valor={ver} onChange={setVer} opciones={[{ id: 'proximas', label: 'Próximas y en curso' }, { id: 'pasadas', label: 'Ya se fueron' }]} />
        </div>
        <p className="rv-ayuda" style={{ margin: 0 }}>{planilla.length ? `La planilla y el CSV llevan a ${planilla.length === 1 ? 'la persona' : `las ${planilla.length} personas`} de esta lista.` : 'En esta lista no hay nadie registrado todavía.'}{negocio.calendariosExternos.length > 0 && ' Las estadías de Airbnb no aparecen acá: no son reservas tuyas en Órbita.'}</p>
        {ver === 'proximas' ? <>
          {caja('Llegan hoy y en los próximos días', llegan, texto ? undefined : 'Nadie llega en los próximos siete días.')}
          {caja('Están ahora', estan)}
          {caja('Más adelante', recortar(adelante))}
          {verMas(adelante)}
        </> : <>
          {caja('Ya se fueron', recortar(fueron))}
          {verMas(fueron)}
        </>}
        {!aLaVista.length && (texto || ver === 'pasadas') && <Vacio titulo={texto ? 'No encontramos a nadie' : 'Todavía no se fue nadie'} texto={texto ? 'Probá con otro nombre, o mirá en la otra lista.' : undefined} />}
        {ver === 'pasadas' && m.sueltos.length > 0 && !texto && (
          <section className="rv-card rv-card--pad" aria-label="De reservas canceladas o viejas">
            <h2 className="rv-h2" style={{ marginBottom: 4 }}>De reservas canceladas o viejas</h2>
            <p className="rv-ayuda" style={{ marginBottom: 6 }}>Su reserva se canceló o ya no está en la agenda. Si no los necesitás, borralos.</p>
            <div className="rv-lista">{m.sueltos.map(h => (
              <div key={h.id} className="alu-fila">
                <div className="rv-item-cuerpo"><span className="rv-item-titulo">{h.datos.nombre}</span><span className="rv-item-sub">{h.datos.documento} · {h.datos.nacionalidad}</span></div>
                <BotonConfirmar pregunta="¿Borrar sus datos?" si="Sí, borrar" onConfirmar={() => void borrar(h, 'Datos borrados')}>Borrar</BotonConfirmar>
              </div>
            ))}</div>
          </section>
        )}
      </div>
      {reserva && <DeLaReserva key={reserva.id} reserva={reserva} negocio={negocio} clientes={clientes} huespedes={deTipo(registros, 'huesped').filter(h => h.reservaId === reserva.id)} crear={crear} cambiar={cambiar} borrar={borrar} onCerrar={() => setAbierta(null)} />}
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

function DeLaReserva({ reserva, negocio, clientes, huespedes, crear, cambiar, borrar, onCerrar }: Pick<PropsModulo, 'negocio' | 'clientes' | 'crear' | 'cambiar' | 'borrar'> & { reserva: Reserva; huespedes: Huesped[]; onCerrar: () => void }) {
  // El primero que se carga suele ser quien reservó.
  const primero = () => ({ ...VACIO, nombre: reserva.evento ? '' : clientes.find(c => c.id === reserva.clienteId)?.nombre ?? '' })
  const [edita, setEdita] = useState<Huesped | 'nuevo' | null>(huespedes.length ? null : 'nuevo')
  const [v, setV] = useState(huespedes.length ? VACIO : primero)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const set = (k: keyof typeof VACIO) => (x: string) => setV(a => ({ ...a, [k]: x }))
  const abrir = (h: Huesped | 'nuevo') => {
    setError(''); setEdita(h)
    setV(h === 'nuevo' ? (huespedes.length ? VACIO : primero()) : { ...VACIO, ...h.datos })
  }
  const guardar = async () => {
    if (guardando || !edita) return
    const t = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()])) as typeof VACIO
    const datos: DatosDe['huesped'] = { nombre: t.nombre, documento: t.documento, nacionalidad: t.nacionalidad, ...(t.nacimiento ? { nacimiento: t.nacimiento } : {}), ...(t.domicilio ? { domicilio: t.domicilio } : {}), ...(t.vehiculo ? { vehiculo: t.vehiculo } : {}) }
    const falta = motivoDeHuesped(datos, HOY)
    if (falta) { setError(falta); return }
    setError(''); setGuardando(true)
    const motivo = edita === 'nuevo' ? await crear({ tipo: 'huesped', reservaId: reserva.id, datos }, 'Huésped registrado') : await cambiar(edita, { datos }, 'Datos guardados')
    setGuardando(false)
    if (motivo === null) setEdita(null)
    else setError(motivo)
  }
  const quitar = async (h: Huesped) => { setError(''); const motivo = await borrar(h, 'Datos borrados'); if (motivo) setError(motivo) }
  const vienen = reserva.huespedes
  return (
    <Modal titulo={`Huéspedes de ${quienDe(reserva, clientes)}`} bajada={`${dondeYCuando(negocio, reserva)} · ${vienen ? `${huespedes.length} de ${vienen} registrados` : cuenta(huespedes.length, 'registrado', 'registrados')}`} ancho={560} onCerrar={onCerrar} onEnviar={edita ? () => void guardar() : undefined}
      pie={edita
        ? <><button type="button" className="rv-btn" onClick={() => (huespedes.length ? setEdita(null) : onCerrar())}>Volver</button><button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button></>
        : <><button type="button" className="rv-btn" onClick={onCerrar}>Cerrar</button><button type="button" className="rv-btn rv-btn--primario" onClick={() => abrir('nuevo')}><Plus size={15} aria-hidden /> Agregar huésped</button></>}>
      {edita ? (
        <div className="rv-pila">
          <Campo label="Nombre y apellido" value={v.nombre} onChange={set('nombre')} maxLength={120} autoComplete="off" />
          <div className="rv-dos"><Campo label="Documento o pasaporte" value={v.documento} onChange={set('documento')} maxLength={40} autoComplete="off" /><Campo label="Nacionalidad" value={v.nacionalidad} onChange={set('nacionalidad')} maxLength={60} autoComplete="off" /></div>
          <div className="rv-dos"><Campo label="Nacimiento (opcional)" type="date" value={v.nacimiento} onChange={set('nacimiento')} max={HOY} /><Campo label="Vehículo (opcional)" value={v.vehiculo} onChange={set('vehiculo')} maxLength={60} placeholder="Patente" autoComplete="off" /></div>
          <Campo label="Domicilio (opcional)" value={v.domicilio} onChange={set('domicilio')} maxLength={160} autoComplete="off" />
        </div>
      ) : (
        <div className="rv-lista">
          {huespedes.map(h => (
            <div key={h.id} className="alu-fila">
              <div className="rv-item-cuerpo">
                <span className="rv-item-titulo">{h.datos.nombre}</span>
                <span className="rv-item-sub">{[h.datos.documento, h.datos.nacionalidad, h.datos.nacimiento && `nació el ${dma(h.datos.nacimiento)}`, h.datos.domicilio, h.datos.vehiculo].filter(Boolean).join(' · ')}</span>
              </div>
              <button type="button" className="rv-btn rv-btn--sm" onClick={() => abrir(h)} aria-label={`Editar a ${h.datos.nombre}`}><Pencil size={14} aria-hidden /> Editar</button>
              <BotonConfirmar pregunta="¿Borrar sus datos?" si="Sí, borrar" onConfirmar={() => void quitar(h)}>Borrar</BotonConfirmar>
            </div>
          ))}
          {!huespedes.length && <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no hay nadie registrado.</p>}
        </div>
      )}
      {error && <p role="alert" className="rv-error" style={{ margin: '12px 0 0' }}>{error}</p>}
    </Modal>
  )
}
