// Qué hay que limpiar cada día y para qué hora. La lista sale sola de las
// salidas (las reservas de acá y las estadías de Airbnb): el registro recién
// se crea al asignar a alguien o al marcarla lista. Lo que se agrega a mano y
// lo que quedó asignado de una reserva cancelada salen del registro.
import { useState } from 'react'
import { Check, MessageCircle, Plus, Trash2, UserPlus } from 'lucide-react'
import { aMinutos, fechaCorta, fechaLarga, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { Area, Campo, Modal, Nota, Vacio } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta, palabrasDe, type Bloqueo, type NegocioAlquiler, type Reserva } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { BotonFinal, ElegirLlaves, Facil, Pregunta } from '../facil'
import { CSS_RESUMEN, Opciones, Titular } from '../resumen'
import type { PropsModulo } from './comunes'

export interface Tarea {
  clave: string
  unidadId: string
  unidad: string
  fecha: ISO
  /** De dónde sale: alguien se va, se anotó a mano, o se había asignado para una reserva que ya no termina ese día. */
  origen: 'reserva' | 'airbnb' | 'mano' | 'cancelada' | 'movida'
  /** La reserva que termina ese día. */
  reservaId?: string
  /** Desde qué hora está vacía, si alguien se va. */
  desde?: number
  /** Para qué hora tiene que estar, si ese día entra alguien. */
  para?: number
  /** Si ese día no entra nadie, cuándo entra el próximo. */
  proxima?: ISO
  registro?: Registro<'limpieza'>
}

const esAirbnb = (b: Bloqueo) => b.origen === 'ical' && b.externoTipo !== 'CERRADO'
type NegocioMinimo = Pick<NegocioAlquiler, 'propiedades' | 'bloqueos' | 'nombre'>

/** Las limpiezas entre dos días (incluidos), con lo que ya se anotó de cada una. Las más urgentes, primero. */
export function tareasEntre(n: NegocioMinimo, reservas: Reserva[], registros: Registro[], desde: ISO, hasta: ISO): Tarea[] {
  const vivas = reservas.filter(r => r.estado !== 'cancelada' && r.entrada && r.salida)
  const afuera = n.bloqueos.filter(esAirbnb)
  const enRango = (f: ISO | undefined): f is ISO => !!f && f >= desde && f <= hasta
  const anotadas = deTipo(registros, 'limpieza').filter(g => enRango(g.fecha))
  const out: Tarea[] = []
  const armar = (unidadId: string, fecha: ISO, origen: Tarea['origen'], registro?: Registro<'limpieza'>, reservaId?: string) => {
    const p = n.propiedades.find(x => x.id === unidadId)
    const entradas = [...vivas.filter(r => r.unidadId === unidadId).map(r => r.entrada!), ...afuera.filter(b => b.unidadId === unidadId).map(b => b.desde)].filter(f => f >= fecha).sort()
    const haySalida = origen === 'reserva' || origen === 'airbnb'
    out.push({
      clave: `${unidadId}|${fecha}`, unidadId, unidad: p?.nombre ?? n.nombre, fecha, origen, reservaId, registro,
      ...(haySalida ? { desde: p?.checkOut ?? 10 * 60 } : {}),
      ...(entradas[0] === fecha ? { para: p?.checkIn ?? 15 * 60 } : entradas[0] ? { proxima: entradas[0] } : {}),
    })
  }
  const registroDe = (unidadId: string, fecha: ISO) => anotadas.find(g => g.recursoId === unidadId && g.fecha === fecha)
  for (const p of n.propiedades) {
    const salidas = new Map<ISO, Reserva | null>()
    for (const b of afuera) if (b.unidadId === p.id && enRango(b.hasta)) salidas.set(b.hasta, null)
    for (const r of vivas) if (r.unidadId === p.id && enRango(r.salida)) salidas.set(r.salida, r)
    for (const [fecha, r] of salidas) armar(p.id, fecha, r ? 'reserva' : 'airbnb', registroDe(p.id, fecha), r?.id)
  }
  const yaEsta = new Set(out.map(t => t.clave))
  for (const g of anotadas) {
    if (yaEsta.has(`${g.recursoId}|${g.fecha}`)) continue
    // La reserva para la que se asignó. Sin ella anotada, alcanza con una cancelada que terminaba ese mismo día.
    const suya = g.reservaId ? reservas.find(r => r.id === g.reservaId) : reservas.find(r => r.estado === 'cancelada' && r.unidadId === g.recursoId && r.salida === g.fecha)
    armar(g.recursoId ?? '', g.fecha!, suya?.estado === 'cancelada' ? 'cancelada' : suya ? 'movida' : 'mano', g)
  }
  const lista = (t: Tarea) => Number(t.registro?.estado === 'lista')
  return out.sort((a, b) => a.fecha.localeCompare(b.fecha) || lista(a) - lista(b) || (a.para ?? 9999) - (b.para ?? 9999) || a.unidad.localeCompare(b.unidad))
}

const quienClave = (d: DatosDe['limpieza']) => d.telefono?.replace(/\D/g, '') || (d.quien ?? '').trim().toLowerCase()

/** Quién limpia ese día y qué le toca, de lo que sigue pendiente. Sin las canceladas: no hay que mandar a nadie. */
export function porPersona(tareas: Tarea[]): { quien: string; telefono: string; tareas: Tarea[] }[] {
  const grupos = new Map<string, { quien: string; telefono: string; tareas: Tarea[] }>()
  for (const t of tareas) {
    const d = t.registro?.datos
    if (!d || t.registro?.estado === 'lista' || t.origen === 'cancelada' || t.origen === 'movida' || !quienClave(d)) continue
    const g = grupos.get(quienClave(d)) ?? { quien: d.quien ?? '', telefono: d.telefono ?? '', tareas: [] }
    g.tareas.push(t)
    grupos.set(quienClave(d), g)
  }
  return [...grupos.values()]
}

/** El mensaje para quien limpia: solo las unidades y las horas, nada de quién se aloja. */
export function mensajeDeLimpieza(quien: string, fecha: ISO, tareas: Tarea[], negocio: string): string {
  const lineas = tareas.map(t => {
    const d = t.registro?.datos ?? {}
    return [`- ${t.unidad}`, t.desde !== undefined && `se desocupa a las ${hhmm(t.desde)}`, d.hora !== undefined && `te esperamos a las ${hhmm(d.hora)}`, t.para !== undefined ? `tiene que estar para las ${hhmm(t.para)}` : 'ese día no entra nadie', d.nota?.trim()].filter(Boolean).join(' · ')
  })
  return `Hola${quien.trim() ? ` ${quien.trim().split(' ')[0]}` : ''}, te escribo de ${negocio}. Para limpiar el ${fechaLarga(fecha).toLowerCase()}:\n${lineas.join('\n')}\n¿Me confirmás que podés?`
}

/** Las personas que ya limpiaron, para no escribirlas de nuevo. La más nueva, primero. */
export function personasConocidas(registros: Registro[]): { quien: string; telefono: string }[] {
  const vistas = new Map<string, { quien: string; telefono: string }>()
  for (const g of [...deTipo(registros, 'limpieza')].sort((a, b) => b.creado.localeCompare(a.creado))) {
    if (g.datos.quien?.trim() && !vistas.has(quienClave(g.datos))) vistas.set(quienClave(g.datos), { quien: g.datos.quien, telefono: g.datos.telefono ?? '' })
  }
  return [...vistas.values()].slice(0, 5)
}

const CSS = `
  /* El cartel del picaporte: rojo, por limpiar; verde, lista. Lo grande es para qué hora tiene que estar. */
  .lim { max-width: 860px; }
  .lim-puertas { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(158px, 1fr)); gap: 12px; }
  .lim-cartel { position: relative; display: flex; flex-direction: column; min-height: 268px; padding: 74px 12px 12px; border-radius: 80px 80px 16px 16px; background: #C8372D; color: #FFFFFF; text-align: center; }
  .lim-cartel::before { content: ''; position: absolute; top: 14px; left: 50%; width: 50px; height: 50px; margin-left: -25px; border-radius: 50%; background: var(--color-surface); box-shadow: inset 0 3px 0 rgba(0,0,0,0.18); }
  .lim-cartel[data-estado='sinapuro'] { background: #12275A; } .lim-cartel[data-estado='lista'] { background: #0F6E46; } .lim-cartel[data-estado='sobra'] { background: #6B6250; }
  .lim-ver { appearance: none; flex: 1; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; padding: 0 0 10px; border-radius: 12px; display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .lim-ver:focus-visible, .lim-cartel .rv-btn:focus-visible { outline: 3px solid #FFFFFF; outline-offset: 1px; }
  .lim-ver b { font-size: 16.5px; line-height: 1.15; overflow-wrap: anywhere; } .lim-ver strong { font-size: 25px; line-height: 1.05; letter-spacing: -0.03em; margin: 4px 0 2px; font-variant-numeric: tabular-nums; } .lim-ver span { font-size: 14px; line-height: 1.3; }
  .lim-cartel .rv-btn { width: 100%; min-height: 46px; border: 0; border-radius: 11px; background: #FFFFFF; color: #12275A; font-size: 15px; } .lim-cartel[data-estado='lista'] .rv-btn { background: rgba(255,255,255,0.18); color: #FFFFFF; }
  .lim-gente { display: grid; gap: 8px; margin-top: 16px; }
`

type Abierta = { tarea: Tarea } | { nueva: true }

export default function Limpieza({ negocio, reservas, registros, modulo, crear, cambiar, borrar }: PropsModulo) {
  const [abierta, setAbierta] = useState<Abierta | null>(null)
  const [viendo, setViendo] = useState<string | null>(null)
  const [elegido, setElegido] = useState<ISO>(HOY)
  const [ocupada, setOcupada] = useState<string | null>(null)
  const palabras = palabrasDe(negocio)
  const fin = sumarDias(HOY, 7)
  const tareas = tareasEntre(negocio, reservas, registros, HOY, fin)
  // Lo asignado que quedó sin marcar en la última semana, y lo agregado para más adelante: solo lo que tiene registro.
  const conRegistro = (desde: ISO, hasta: ISO) => tareasEntre(negocio, reservas, registros, desde, hasta).filter(t => t.registro?.estado === 'pendiente')
  const atrasadas = conRegistro(sumarDias(HOY, -7), sumarDias(HOY, -1))
  const adelante = conRegistro(sumarDias(HOY, 8), sumarDias(HOY, 365))
  const sinSalida = [...tareas, ...adelante].filter(t => (t.origen === 'cancelada' || t.origen === 'movida') && t.registro?.estado === 'pendiente')
  const delDia = (f: ISO) => tareas.filter(t => t.fecha === f)
  const pendientesDe = (f: ISO) => delDia(f).filter(t => t.registro?.estado !== 'lista').length
  const faltan = pendientesDe(HOY)
  const dias = Array.from({ length: 8 }, (_, i) => sumarDias(HOY, i)).filter(f => f === HOY || f === elegido || delDia(f).length > 0)
  const suyas = delDia(elegido)
  const tarea = [...tareas, ...atrasadas, ...adelante].find(t => t.clave === viendo)

  const marcar = async (t: Tarea) => {
    setOcupada(t.clave)
    if (t.registro) await cambiar(t.registro, { estado: t.registro.estado === 'lista' ? 'pendiente' : 'lista' }, t.registro.estado === 'lista' ? 'Quedó pendiente de nuevo' : `${t.unidad} está lista`)
    else await crear({ tipo: 'limpieza', estado: 'lista', recursoId: t.unidadId, fecha: t.fecha, datos: {}, ...(t.reservaId ? { reservaId: t.reservaId } : {}) }, `${t.unidad} está lista`)
    setOcupada(null)
  }
  const esSobra = (t: Tarea) => t.origen === 'cancelada' || t.origen === 'movida'
  const quienDeTarea = (t: Tarea) => { const d = t.registro?.datos ?? {}; return [d.quien || d.telefono, d.hora !== undefined && `a las ${hhmm(d.hora)}`].filter(Boolean).join(' ') }
  const cuandoTxt = (t: Tarea) => esSobra(t) ? (t.origen === 'cancelada' ? 'La reserva se canceló: ese día no se va nadie' : 'La reserva cambió: ese día no se va nadie')
    : t.origen === 'mano' ? (negocio.calendariosExternos.some(c => c.unidadId === t.unidadId) ? 'Ese día no figura ninguna salida' : 'La agregaste vos')
      : `${t.origen === 'airbnb' ? 'Sale una estadía de Airbnb' : 'Se desocupa'} a las ${hhmm(t.desde ?? 0)}`

  const cartel = (t: Tarea, conFecha = false) => {
    const lista = t.registro?.estado === 'lista', sobra = esSobra(t) && !lista
    return (
      <li key={t.clave} className="lim-cartel" data-estado={lista ? 'lista' : sobra ? 'sobra' : t.para !== undefined ? 'apuro' : 'sinapuro'}>
        <button type="button" className="lim-ver" onClick={() => setViendo(t.clave)} aria-label={`${t.unidad}: ver qué hacer`}>
          <b>{t.unidad}</b>
          <strong>{lista ? 'Lista' : sobra ? 'Ya no hace falta' : t.para !== undefined ? `Para las ${hhmm(t.para)}` : 'Sin apuro'}</strong>
          <span>{conFecha ? `${capital(fechaCorta(t.fecha))}. ` : ''}{lista ? '' : t.desde !== undefined ? `Se vacía a las ${hhmm(t.desde)}` : sobra ? (t.origen === 'cancelada' ? 'Se canceló' : 'Cambió la fecha') : ''}</span>
          <span>{quienDeTarea(t) || (lista ? '' : 'Nadie asignado')}</span>
        </button>
        {sobra ? <button type="button" className="rv-btn" onClick={() => void borrar(t.registro!, 'Limpieza quitada')}>Quitar</button>
          : <button type="button" className="rv-btn" disabled={ocupada !== null} onClick={() => void marcar(t)} aria-label={lista ? `${t.unidad}: volver a pendiente` : `${t.unidad}: ya está lista`}>{lista ? 'No está lista' : <><Check size={17} aria-hidden /> Ya está</>}</button>}
      </li>
    )
  }
  const agregar = <button type="button" className="rv-btn" style={{ minHeight: 50, borderRadius: 14, fontSize: 15.5 }} onClick={() => setAbierta({ nueva: true })}><Plus size={18} aria-hidden /> Agregar una limpieza</button>

  if (!negocio.propiedades.length) return <div className="rv-pagina res"><style>{CSS_RESUMEN}</style><h1 className="res-titular">{modulo.label}</h1><Vacio titulo={`Todavía no cargaste ${palabras.genero === 'm' ? 'ningún' : 'ninguna'} ${palabras.unidad}`} texto={`Cargá ${palabras.genero === 'm' ? 'el primero' : 'la primera'} en «${capital(palabras.unidades)}» y volvé.`} /></div>
  return (
    <div className="rv-pagina res lim"><style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={`Sale sola de las salidas${negocio.calendariosExternos.length ? ', también las de Airbnb' : ''}. En rojo, donde entra gente ese mismo día.`}><span className="rv-sr">{modulo.label}: </span>{faltan ? `Hoy ${faltan === 1 ? 'falta' : 'faltan'} ${cuenta(faltan, palabras.unidad, palabras.unidades)}` : delDia(HOY).length ? 'Hoy está todo listo' : 'Hoy no hay que limpiar'}</Titular>
      {sinSalida.length > 0 && (
        <div style={{ marginBottom: 16 }}><Nota tono="aviso"><b>Hay {cuenta(sinSalida.length, 'limpieza asignada', 'limpiezas asignadas')} para una reserva que se canceló o cambió.</b> {sinSalida.map(t => `${t.unidad}, ${fechaCorta(t.fecha)}${t.registro?.datos.quien ? ` (${t.registro.datos.quien})` : ''}`).join(' · ')}. Avisale a quien iba a limpiar.</Nota></div>
      )}
      <Opciones label="Qué día" valor={elegido} onChange={setElegido} opciones={dias.map(f => ({ id: f, label: f === HOY ? 'Hoy' : f === sumarDias(HOY, 1) ? 'Mañana' : capital(fechaCorta(f)), cuantos: pendientesDe(f) || undefined }))} />
      {suyas.length > 0 ? <ul className="lim-puertas">{suyas.map(t => cartel(t))}</ul> : <p className="res-sub">{elegido === HOY ? 'Hoy no se va nadie.' : 'Ese día no se va nadie.'}</p>}
      <div className="lim-gente">
        {porPersona(suyas).map(g => {
          const wa = linkWhatsApp(g.telefono, mensajeDeLimpieza(g.quien, elegido, g.tareas, negocio.nombre))
          const nombre = g.quien || g.telefono
          return wa ? <a key={nombre} className="rv-btn rv-btn--primario res-grande" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} aria-hidden /> Mandarle la lista a {nombre} ({g.tareas.length})</a>
            : <p key={nombre} style={{ margin: 0, fontSize: 15 }}>{nombre} no tiene un teléfono válido: cargalo para escribirle.</p>
        })}
        {agregar}
      </div>
      {atrasadas.length > 0 && <><h2>Quedaron sin marcar</h2><ul className="lim-puertas">{atrasadas.map(t => cartel(t, true))}</ul></>}
      {adelante.length > 0 && <><h2>Más adelante</h2><ul className="lim-puertas">{adelante.map(t => cartel(t, true))}</ul></>}
      {tarea && !abierta && <Pregunta titulo={tarea.unidad} volver="Cerrar" onVolver={() => setViendo(null)}
        texto={<>{capital(fechaLarga(tarea.fecha))}. {cuandoTxt(tarea)}. {tarea.para !== undefined ? `Tiene que estar para las ${hhmm(tarea.para)}, que entra gente.` : tarea.proxima ? `Los próximos entran el ${fechaCorta(tarea.proxima)}.` : 'Por ahora no entra nadie después.'}{quienDeTarea(tarea) ? <><br />La limpia <b>{quienDeTarea(tarea)}</b>.</> : null}{tarea.registro?.datos.nota ? <><br />{tarea.registro.datos.nota}</> : null}</>}
        respuestas={[
          { label: tarea.registro?.estado === 'lista' ? 'Todavía no está lista' : 'Ya está lista', Icon: Check, onElegir: () => { setViendo(null); void marcar(tarea) } },
          ...(tarea.registro?.estado !== 'lista' ? [{ label: quienDeTarea(tarea) ? 'Cambiar quién la limpia' : 'Elegir quién la limpia', detalle: 'También la hora y una nota.', Icon: UserPlus, onElegir: () => { setViendo(null); setAbierta({ tarea }) } }] : []),
          ...((esSobra(tarea) || tarea.origen === 'mano') && tarea.registro ? [{ label: 'Quitar esta limpieza', peligro: true, Icon: Trash2, onElegir: () => { setViendo(null); void borrar(tarea.registro!, 'Limpieza quitada') } }] : []),
        ]} />}
      {abierta && <Asignar negocio={negocio} registros={registros} abierta={abierta} crear={crear} cambiar={cambiar} onCerrar={() => setAbierta(null)} />}
    </div>
  )
}

function Asignar({ negocio, registros, abierta, crear, cambiar, onCerrar }: Pick<PropsModulo, 'negocio' | 'registros' | 'crear' | 'cambiar'> & { abierta: Abierta; onCerrar: () => void }) {
  const tarea = 'tarea' in abierta ? abierta.tarea : null
  const palabras = palabrasDe(negocio)
  const antes = tarea?.registro?.datos
  const [unidadId, setUnidadId] = useState(tarea?.unidadId ?? negocio.propiedades[0]?.id ?? '')
  const [fecha, setFecha] = useState(tarea?.fecha ?? HOY)
  const [quien, setQuien] = useState(antes?.quien ?? '')
  const [telefono, setTelefono] = useState(antes?.telefono ?? '')
  const [hora, setHora] = useState(antes?.hora !== undefined ? hhmm(antes.hora) : '')
  const [nota, setNota] = useState(antes?.nota ?? '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const conocidas = personasConocidas(registros)

  const guardar = async () => {
    if (guardando) return
    if (!unidadId) { setError(`Elegí ${palabras.genero === 'm' ? 'un' : 'una'} ${palabras.unidad}.`); return }
    if (!tarea && !(fecha >= HOY)) { setError('Elegí un día de hoy en adelante.'); return }
    if (!tarea && deTipo(registros, 'limpieza').some(g => g.recursoId === unidadId && g.fecha === fecha)) { setError('Ese día ya tiene una limpieza anotada: cambiala desde la lista.'); return }
    const datos: DatosDe['limpieza'] = {
      ...(quien.trim() ? { quien: quien.trim() } : {}), ...(telefono.trim() ? { telefono: telefono.trim() } : {}),
      ...(hora ? { hora: aMinutos(hora) } : {}), ...(nota.trim() ? { nota: nota.trim() } : {}),
    }
    setError(''); setGuardando(true)
    const motivo = tarea?.registro ? await cambiar(tarea.registro, { datos }, 'Limpieza guardada')
      : await crear({ tipo: 'limpieza', recursoId: unidadId, fecha, datos, ...(tarea?.reservaId ? { reservaId: tarea.reservaId } : {}) }, tarea ? 'Limpieza asignada' : 'Limpieza agregada')
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }

  const otra = !conocidas.some(p => p.quien === quien && p.telefono === telefono)
  return (
    <Modal titulo={tarea ? tarea.unidad : 'Agregar una limpieza'} ancho={480} onCerrar={onCerrar} onEnviar={() => void guardar()}
      bajada={tarea ? `${fechaLarga(tarea.fecha)}${tarea.para !== undefined ? `, para las ${hhmm(tarea.para)}` : ''}` : 'Un repaso, vidrios, o algo que no sale de una salida.'}
      pie={<BotonFinal disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar'}</BotonFinal>}>
      <Facil>
        {!tarea && <><ElegirLlaves titulo={`¿Qué ${palabras.unidad}?`} propiedades={negocio.propiedades.map((p, i) => ({ p, i }))} elegidas={unidadId ? [unidadId] : []} onTocar={setUnidadId} /><Campo label="¿Qué día?" type="date" value={fecha} onChange={setFecha} min={HOY} /></>}
        <h3>¿Quién la limpia?</h3>
        {conocidas.length > 0 && <div className="aln-medios">{conocidas.map(p => <button key={`${p.quien}${p.telefono}`} type="button" className="aln-medio" aria-pressed={p.quien === quien && p.telefono === telefono} onClick={() => { setQuien(p.quien); setTelefono(p.telefono) }}>{p.quien}</button>)}<button type="button" className="aln-medio" aria-pressed={otra} onClick={() => { setQuien(''); setTelefono('') }}>Otra persona</button></div>}
        {otra && <div className="rv-dos"><Campo label="Nombre" value={quien} onChange={setQuien} maxLength={80} /><Campo label="Teléfono" value={telefono} onChange={setTelefono} type="tel" inputMode="tel" maxLength={40} /></div>}
        <Campo label="A qué hora va (si querés)" type="time" value={hora} onChange={setHora} />
        <Area label="Nota (si querés)" value={nota} onChange={setNota} maxLength={300} placeholder="Cambiar toallas, revisar la heladera…" ayuda="Va en el mensaje a quien limpia: no pongas datos de los huéspedes." />
        {error && <p role="alert" className="rv-error" style={{ margin: 0 }}>{error}</p>}
      </Facil>
    </Modal>
  )
}
