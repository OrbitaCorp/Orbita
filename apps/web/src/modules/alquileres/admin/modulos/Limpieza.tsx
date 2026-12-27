// Qué hay que limpiar cada día y para qué hora. La lista sale sola de las
// salidas (las reservas de acá y las estadías de Airbnb): el registro recién
// se crea al asignar a alguien o al marcarla lista. Lo que se agrega a mano y
// lo que quedó asignado de una reserva cancelada salen del registro.
import { useState, type ReactNode } from 'react'
import { Check, MessageCircle, Plus, UserPlus } from 'lucide-react'
import { aMinutos, fechaCorta, fechaLarga, fechaRelativa, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { Area, Campo, Chip, Encabezado, Modal, Nota, Selector, Vacio } from '@/design-system/reservas/piezas'
import { HOY, capital, cuenta, palabrasDe, type Bloqueo, type NegocioAlquiler, type Reserva } from '../../datos'
import { deTipo, type DatosDe, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { BotonConfirmar } from '../piezas'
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
  .all-dia { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 4px; }
  .all-dia span { font-size: 13px; color: var(--color-muted); }
  .all-tarea { display: flex; align-items: center; gap: 10px 14px; padding: 12px 0; flex-wrap: wrap; }
  .all-tarea .rv-item-cuerpo { flex: 1 1 220px; }
  .all-tarea .rv-item-titulo { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; white-space: normal; }
  .all-tarea .rv-item-sub { overflow-wrap: anywhere; }
  .all-tarea[data-lista='true'] .rv-item-titulo { color: var(--color-muted); }
  .all-acciones { display: flex; gap: 8px; flex-wrap: wrap; }
  .all-avisar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--color-border); }
`

type Abierta = { tarea: Tarea } | { nueva: true }

export default function Limpieza({ negocio, reservas, registros, modulo, crear, cambiar, borrar }: PropsModulo) {
  const [abierta, setAbierta] = useState<Abierta | null>(null)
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
  const hoy = delDia(HOY)
  const pendientes = hoy.filter(t => t.registro?.estado !== 'lista').length

  const marcar = async (t: Tarea) => {
    setOcupada(t.clave)
    if (t.registro) await cambiar(t.registro, { estado: t.registro.estado === 'lista' ? 'pendiente' : 'lista' }, t.registro.estado === 'lista' ? 'Quedó pendiente de nuevo' : `${t.unidad} está lista`)
    else await crear({ tipo: 'limpieza', estado: 'lista', recursoId: t.unidadId, fecha: t.fecha, datos: {}, ...(t.reservaId ? { reservaId: t.reservaId } : {}) }, `${t.unidad} está lista`)
    setOcupada(null)
  }

  const fila = (t: Tarea, conFecha = false) => {
    const d = t.registro?.datos ?? {}
    const lista = t.registro?.estado === 'lista'
    const sobra = t.origen === 'cancelada' || t.origen === 'movida'
    const conAirbnb = negocio.calendariosExternos.some(c => c.unidadId === t.unidadId)
    const cuando = sobra ? (t.origen === 'cancelada' ? 'La reserva se canceló: ese día no se va nadie' : 'La reserva cambió: ese día no se va nadie')
      : t.origen === 'mano' ? (conAirbnb ? 'Ese día no figura ninguna salida' : 'Agregada a mano')
        : `${t.origen === 'airbnb' ? 'Sale una estadía de Airbnb' : 'Se desocupa'} a las ${hhmm(t.desde ?? 0)}`
    const entra = t.para !== undefined ? `tiene que estar para las ${hhmm(t.para)}` : t.proxima ? `el próximo entra el ${fechaCorta(t.proxima)}` : 'nadie entra después, por ahora'
    const quien = [d.quien || d.telefono, d.hora !== undefined && `a las ${hhmm(d.hora)}`].filter(Boolean).join(' ')
    return (
      <div key={t.clave} className="all-tarea" data-lista={lista}>
        <div className="rv-item-cuerpo">
          <span className="rv-item-titulo">{t.unidad}
            {lista ? <Chip tono="ok">Lista</Chip> : sobra ? <Chip tono="error">{t.origen === 'cancelada' ? 'Se canceló' : 'Cambió la fecha'}</Chip> : t.para !== undefined ? <Chip tono="aviso">Entra alguien ese día</Chip> : null}
          </span>
          <span className="rv-item-sub">{conFecha && `${capital(fechaRelativa(t.fecha, HOY))} · `}{cuando} · {entra}</span>
          {!lista && <span className="rv-item-sub">{quien ? `La limpia ${quien}` : 'Sin asignar'}{d.nota ? ` · ${d.nota}` : ''}</span>}
          {lista && quien && <span className="rv-item-sub">La limpió {d.quien || d.telefono}</span>}
        </div>
        <div className="all-acciones">
          {!lista && <button type="button" className="rv-btn rv-btn--sm" onClick={() => setAbierta({ tarea: t })} aria-label={`${quien ? 'Cambiar quién limpia' : 'Asignar'} ${t.unidad}`}><UserPlus size={15} aria-hidden /> {quien ? 'Cambiar' : 'Asignar'}</button>}
          {(sobra || t.origen === 'mano') && t.registro && !lista && <BotonConfirmar pregunta="¿Quitarla?" onConfirmar={() => void borrar(t.registro!, 'Limpieza quitada')}>Quitar</BotonConfirmar>}
          <button type="button" className={`rv-btn rv-btn--sm${lista || sobra ? '' : ' rv-btn--primario'}`} disabled={ocupada !== null} onClick={() => void marcar(t)} aria-label={lista ? `${t.unidad}: volver a pendiente` : `${t.unidad}: ya está lista`}>
            {lista ? 'No está lista' : <><Check size={15} aria-hidden /> Ya está lista</>}
          </button>
        </div>
      </div>
    )
  }
  const avisar = (f: ISO, suyas: Tarea[]) => {
    const gente = porPersona(suyas)
    return gente.length > 0 && (
      <div className="all-avisar">
        {gente.map(g => {
          const wa = linkWhatsApp(g.telefono, mensajeDeLimpieza(g.quien, f, g.tareas, negocio.nombre))
          const nombre = g.quien || g.telefono
          return wa ? <a key={nombre} className="rv-btn rv-btn--sm" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} aria-hidden /> Escribirle a {nombre} ({g.tareas.length})</a>
            : <span key={nombre} className="rv-ayuda">{nombre} no tiene un teléfono válido: cargalo para escribirle.</span>
        })}
      </div>
    )
  }
  const dia = (titulo: string, f: ISO, vacio?: string): ReactNode => {
    const suyas = delDia(f)
    if (!suyas.length && !vacio) return null
    return (
      <section key={f} className="rv-card rv-card--pad" aria-label={titulo}>
        <div className="all-dia"><h2 className="rv-h2">{titulo}</h2><span>{f === HOY ? fechaLarga(f) : fechaCorta(f)}{suyas.length > 0 && ` · ${suyas.filter(t => t.registro?.estado === 'lista').length} de ${suyas.length} listas`}</span></div>
        {suyas.length ? <><div className="rv-lista">{suyas.map(t => fila(t))}</div>{avisar(f, suyas)}</> : <p className="rv-ayuda" style={{ margin: 0 }}>{vacio}</p>}
      </section>
    )
  }
  const siguientes = Array.from({ length: 6 }, (_, i) => sumarDias(HOY, i + 2))

  if (!negocio.propiedades.length) return <div className="rv-pagina"><Encabezado titulo={modulo.label} bajada={modulo.para} /><Vacio titulo={`Todavía no cargaste ${palabras.genero === 'm' ? 'ningún' : 'ninguna'} ${palabras.unidad}`} texto={`Cargá ${palabras.genero === 'm' ? 'el primero' : 'la primera'} en «${capital(palabras.unidades)}» y volvé.`} /></div>
  return (
    <div className="rv-pagina">
      <style>{CSS}</style>
      <Encabezado titulo={modulo.label}
        bajada={`${pendientes ? `Hoy ${pendientes === 1 ? 'falta' : 'faltan'} ${cuenta(pendientes, palabras.unidad, palabras.unidades)}.` : hoy.length ? 'Hoy está todo listo.' : 'Hoy no hay nada para limpiar.'} La lista sale sola de las salidas${negocio.calendariosExternos.length ? ', también las de Airbnb' : ''}.`}
        acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierta({ nueva: true })}><Plus size={16} aria-hidden /> Agregar una limpieza</button>} />
      <div className="rv-pila">
        {sinSalida.length > 0 && (
          <Nota tono="aviso"><b>Hay {cuenta(sinSalida.length, 'limpieza asignada', 'limpiezas asignadas')} para una reserva que se canceló o cambió.</b> {sinSalida.map(t => `${t.unidad}, ${fechaCorta(t.fecha)}${t.registro?.datos.quien ? ` (${t.registro.datos.quien})` : ''}`).join(' · ')}. Avisale a quien iba a limpiar y quitala, o dejala si igual hace falta.</Nota>
        )}
        {atrasadas.length > 0 && (
          <section className="rv-card rv-card--pad" aria-label="Sin marcar">
            <div className="all-dia"><h2 className="rv-h2">Quedaron sin marcar</h2><span>{atrasadas.length}</span></div>
            <div className="rv-lista">{atrasadas.map(t => fila(t, true))}</div>
          </section>
        )}
        {dia('Hoy', HOY, 'Hoy no se va nadie.')}
        {dia('Mañana', sumarDias(HOY, 1), 'Mañana no se va nadie.')}
        {siguientes.some(f => delDia(f).length) ? siguientes.map(f => dia(capital(fechaLarga(f)), f)) : <p className="rv-ayuda" style={{ margin: 0 }}>Nada para limpiar en los seis días siguientes.</p>}
        {adelante.length > 0 && (
          <section className="rv-card rv-card--pad" aria-label="Más adelante">
            <div className="all-dia"><h2 className="rv-h2">Más adelante</h2><span>Lo que ya anotaste</span></div>
            <div className="rv-lista">{adelante.map(t => fila(t, true))}</div>
          </section>
        )}
        <p className="rv-ayuda" style={{ margin: 0 }}>Los mensajes no se mandan solos: se abre WhatsApp con la lista escrita y lo enviás vos. No lleva datos de quien se aloja.</p>
      </div>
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

  return (
    <Modal titulo={tarea ? `Limpieza de ${tarea.unidad}` : 'Agregar una limpieza'} ancho={480} onCerrar={onCerrar} onEnviar={() => void guardar()}
      bajada={tarea ? `${fechaLarga(tarea.fecha)}${tarea.desde !== undefined ? ` · se desocupa a las ${hhmm(tarea.desde)}` : ''}${tarea.para !== undefined ? ` · para las ${hhmm(tarea.para)}` : ''}` : 'Un repaso, vidrios, o algo que no sale de una salida.'}
      pie={<><button type="button" className="rv-btn" onClick={onCerrar}>Volver</button><button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button></>}>
      <div className="rv-pila">
        {!tarea && <div className="rv-dos"><Selector label={capital(palabras.unidad)} valor={unidadId} onChange={setUnidadId} opciones={negocio.propiedades.map(p => ({ id: p.id, label: p.nombre }))} /><Campo label="Día" type="date" value={fecha} onChange={setFecha} min={HOY} /></div>}
        {conocidas.length > 0 && <div className="rv-fila" role="group" aria-label="Personas que ya limpiaron">{conocidas.map(p => <button key={`${p.quien}${p.telefono}`} type="button" className="rv-btn rv-btn--sm" onClick={() => { setQuien(p.quien); setTelefono(p.telefono) }}>{p.quien}</button>)}</div>}
        <div className="rv-dos"><Campo label="Quién limpia" value={quien} onChange={setQuien} maxLength={80} /><Campo label="Teléfono" value={telefono} onChange={setTelefono} type="tel" inputMode="tel" maxLength={40} /></div>
        <Campo label="A qué hora va (opcional)" type="time" value={hora} onChange={setHora} />
        <Area label="Nota (opcional)" value={nota} onChange={setNota} maxLength={300} placeholder="Cambiar toallas, revisar la heladera…" ayuda="Va en el mensaje a quien limpia: no pongas datos de los huéspedes." />
        {error && <p role="alert" className="rv-error" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}
