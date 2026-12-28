// Suspender por lluvia: a quiénes les toca, con el mensaje escrito para cada
// uno. No bloquea ni cancela nada solo: el dueño decide persona por persona.
import { useState } from 'react'
import { Ban, CalendarDays, Check, CloudRain, MessageCircle, Umbrella, Undo2 } from 'lucide-react'
import { esISO, fechaCorta, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Vacio } from '@/design-system/reservas/piezas'
import { AHORA, HOY, clientePorId, cuenta, pagadoDe, palabrasDe, unidadPorId, unidadesDe, type NegocioAlquiler, type Reserva } from '../../datos'
import { linkWhatsApp } from '../../datos/textos'
import { Pregunta } from '../facil'
import { nombreDePila } from '../llaves'
import { CSS_RESUMEN, Opciones, Titular } from '../resumen'
import { quienDe, type PropsModulo } from './comunes'

/** Si el detalle dice que está bajo techo. "Sin techar", "no techada" y "descubierta" son al aire libre. */
export function esTechada(u: { nombre: string; detalle: string }): boolean {
  const t = `${u.nombre} ${u.detalle}`.toLowerCase()
  return /\b(techad|cubiert|bajo techo|indoor)/.test(t) && !/\bno (est[aá] )?(techad|cubiert)/.test(t)
}

/** Las que siguen en pie ese día, en esas canchas, y terminan después de esa hora (la que está en juego también cuenta). */
export const afectadas = (reservas: Reserva[], fecha: ISO, desde: number, unidades: string[]) =>
  reservas.filter(r => (r.estado === 'pendiente' || r.estado === 'confirmada') && r.fecha === fecha && (r.fin ?? 0) > desde && unidades.includes(r.unidadId))
    .sort((a, b) => (a.inicio ?? 0) - (b.inicio ?? 0) || a.unidadId.localeCompare(b.unidadId))

/** Cómo quedó una cancelada desde acá. */
export type Salida = 'devolver' | 'sindevolver' | 'sinpago'

/** El mensaje para uno. Antes de decidir, pregunta; ya cancelada, lo cuenta. No promete la devolución si no se eligió. */
export function mensajeDeLluvia(n: Pick<NegocioAlquiler, 'nombre'>, r: Pick<Reserva, 'inicio' | 'fecha'>, o: { nombre: string; unidad: string; hoy: ISO; pagado: number; salida?: Salida }): string {
  const cuando = `${r.fecha === o.hoy ? 'hoy' : `el ${fechaCorta(r.fecha ?? o.hoy)}`} a las ${hhmm(r.inicio ?? 0)}`
  const hola = `Hola ${o.nombre.split(' ')[0]}, te escribimos de ${n.nombre}.`
  if (o.salida) return `${hola} Por la lluvia cancelamos tu reserva de ${cuando} en ${o.unidad}.${o.salida === 'devolver' ? ` Te vamos a devolver los ${pesos(o.pagado)} que pagaste.` : ''} Cuando quieras volver, escribinos y buscamos otro día.`
  return `${hola} Por la lluvia no se va a poder usar ${o.unidad} ${cuando}. ¿Querés pasarlo a otro día o preferís cancelar?${o.pagado > 0 ? ` Tenemos anotado que pagaste ${pesos(o.pagado)}.` : ''}`
}

const CSS = `
  /* El cielo sobre las canchas: las que se mojan se suspenden; las techadas siguen. Se tocan para cambiarlo. */
  .llu { max-width: 760px; }
  .llu-cielo { position: relative; overflow: hidden; border-radius: 22px; background: linear-gradient(180deg, #223A63, #3C5B86 70%); color: #FFFFFF; padding: 16px; }
  .llu-gotas { position: absolute; inset: -40px 0 0; pointer-events: none; opacity: 0.5; background-image: linear-gradient(100deg, transparent 47%, #BFD8FF 48%, #BFD8FF 52%, transparent 53%), linear-gradient(100deg, transparent 47%, #BFD8FF 48%, #BFD8FF 52%, transparent 53%); background-size: 34px 40px, 50px 62px; background-position: 0 0, 17px 20px; -webkit-mask-image: repeating-linear-gradient(180deg, #000 0 12px, transparent 12px 40px); mask-image: repeating-linear-gradient(180deg, #000 0 12px, transparent 12px 40px); animation: lluCae 900ms linear infinite; }
  @keyframes lluCae { to { transform: translate(-7px, 40px); } }
  @media (prefers-reduced-motion: reduce) { .llu-gotas { animation: none; } }
  .llu-canchas { position: relative; display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
  .llu-canchas button { appearance: none; position: relative; min-height: 92px; padding: 12px; border: 2px solid rgba(255,255,255,0.75); border-radius: 14px; background: #14804F; color: #FFFFFF; font: inherit; text-align: left; cursor: pointer; }
  .llu-canchas b { display: block; font-size: 17px; letter-spacing: -0.02em; } .llu-canchas small { display: flex; align-items: center; gap: 5px; margin-top: 4px; font-size: 14px; }
  .llu-canchas button[aria-pressed='true'] { background: #0F3E5E; border-style: dashed; }
  .llu-canchas button:focus-visible { outline: 3px solid #FFFFFF; outline-offset: 2px; }
  .res-lista > li[data-avisado='true'] { background: var(--color-surface-alt); }
`

export default function Lluvia({ negocio, reservas, clientes, modulo, onCambiarReserva, onVerReserva }: PropsModulo) {
  const palabras = palabrasDe(negocio)
  const unidades = unidadesDe(negocio)
  const { desde: abre, hasta: cierra } = negocio.apertura
  // Desde la hora en curso si es hoy; otro día, desde que abre.
  const horaDe = (f: ISO) => (f === HOY ? Math.min(Math.max(abre, Math.floor(AHORA / 60) * 60), Math.max(abre, cierra - 60)) : abre)
  const [fecha, setFecha] = useState<ISO>(HOY)
  const [otroDia, setOtroDia] = useState(false)
  const [desde, setDesde] = useState(() => horaDe(HOY))
  const [elegidas, setElegidas] = useState<string[]>(() => unidades.filter(u => !esTechada(u)).map(u => u.id))
  const [avisados, setAvisados] = useState<string[]>([])
  const [salidas, setSalidas] = useState<Record<string, { salida: Salida; pagado: number }>>({})
  const [abierta, setAbierta] = useState<string | null>(null)
  const [error, setError] = useState('')

  const lista = afectadas(reservas, fecha, desde, elegidas)
  // Las que se cancelaron recién siguen a la vista: falta avisarles.
  const canceladas = reservas.filter(r => salidas[r.id] && r.fecha === fecha && r.estado === 'cancelada' && elegidas.includes(r.unidadId))
  const filas = [...lista, ...canceladas].sort((a, b) => (a.inicio ?? 0) - (b.inicio ?? 0)).map(r => {
    const c = clientePorId(r.clienteId, clientes)
    const hecha = r.estado === 'cancelada' ? salidas[r.id] : undefined
    // Lo que había pagado al cancelarla: después de la devolución la API puede contestar cero.
    const suyo = hecha?.pagado ?? pagadoDe(r)
    const unidad = unidadPorId(negocio, r.unidadId)?.nombre ?? negocio.nombre
    return { r, quien: quienDe(r, clientes), unidad, suyo, salida: hecha?.salida, avisado: avisados.includes(r.id), wa: c?.telefono ? linkWhatsApp(c.telefono, mensajeDeLluvia(negocio, r, { nombre: c.nombre, unidad, hoy: HOY, pagado: suyo, salida: hecha?.salida })) : null }
  })
  const pagado = lista.reduce((s, r) => s + pagadoDe(r), 0)
  const horas: { id: string; label: string }[] = []
  for (let h = fecha === HOY ? horaDe(HOY) : abre; h < cierra; h += 60) horas.push({ id: String(h), label: h === (fecha === HOY ? horaDe(HOY) : abre) ? (fecha === HOY ? 'Desde ahora' : 'Todo el día') : `Desde las ${h / 60}` })
  const marcar = (id: string) => setAvisados(l => (l.includes(id) ? l : [...l, id]))
  const siguiente = filas.find(f => f.wa && !f.avisado)
  const ver = filas.find(f => f.r.id === abierta)
  const irA = (f: ISO) => { setFecha(f); setDesde(horaDe(f)); setOtroDia(false) }
  const manana = sumarDias(HOY, 1)
  const cancelar = async (r: Reserva, s: Salida) => {
    setAbierta(null); setError('')
    const suyo = pagadoDe(r)
    const motivo = await onCambiarReserva(r.id, { estado: 'cancelada', ...(s !== 'sinpago' ? { mantenerSena: s === 'sindevolver' } : {}) }, s === 'devolver' ? `Reserva cancelada. Acordate de devolver ${pesos(suyo)}.` : 'Reserva cancelada. El lugar quedó libre.')
    if (motivo) { setError(motivo); return }
    // Después de cancelar el mensaje es otro: hay que volver a avisarle.
    setSalidas(x => ({ ...x, [r.id]: { salida: s, pagado: suyo } })); setAvisados(x => x.filter(id => id !== r.id))
  }

  if (!unidades.length) return <div className="rv-pagina res"><style>{CSS_RESUMEN}</style><h1 className="res-titular">{modulo.label}</h1><Vacio titulo={`Todavía no cargaste ${palabras.unidades}`} /></div>
  const cuandoTxt = fecha === HOY ? 'hoy' : fecha === manana ? 'mañana' : `el ${fechaCorta(fecha)}`
  return (
    <div className="rv-pagina res llu"><style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={lista.length ? <>{pagado > 0 ? <><b>{pesos(pagado)} ya pagados</b>. </> : 'Nadie pagó nada todavía. '}Acá no se cancela nada solo: avisales y decidís con cada uno.</> : 'Tocá una cancha si también se suspende.'}>
        <span className="rv-sr">{modulo.label}: </span>{filas.length ? `La lluvia toca ${cuenta(filas.length, 'turno', 'turnos')}` : `Nadie tiene turno ${cuandoTxt}`}
      </Titular>
      <Opciones label="Qué día" valor={otroDia || (fecha !== HOY && fecha !== manana) ? 'otro' : fecha} onChange={v => (v === 'otro' ? setOtroDia(true) : irA(v))} opciones={[{ id: HOY, label: 'Hoy' }, { id: manana, label: 'Mañana' }, { id: 'otro', label: otroDia || fecha === HOY || fecha === manana ? 'Otro día' : fechaCorta(fecha) }]} />
      {otroDia && <div style={{ maxWidth: 260, margin: '-6px 0 16px' }}><Campo label="Qué día" type="date" value={fecha} min={HOY} onChange={v => { if (esISO(v) && v >= HOY) { setFecha(v); setDesde(horaDe(v)) } }} /></div>}
      <Opciones label="Desde qué hora" valor={String(desde)} onChange={v => setDesde(Number(v))} opciones={horas} />
      <section className="llu-cielo" aria-label={`Qué ${palabras.unidades} se suspenden`}>
        <div className="llu-gotas" aria-hidden />
        <div className="llu-canchas">{unidades.map(u => { const on = elegidas.includes(u.id); return <button key={u.id} type="button" aria-pressed={on} onClick={() => setElegidas(on ? elegidas.filter(x => x !== u.id) : [...elegidas, u.id])}><b>{u.nombre}</b><small>{on ? <><CloudRain size={15} aria-hidden /> Se suspende</> : <><Umbrella size={15} aria-hidden /> {esTechada(u) ? 'Techada, sigue' : 'Sigue'}</>}</small></button> })}</div>
      </section>
      {error && <p className="rv-error" role="alert" style={{ margin: '12px 0 0' }}>{error}</p>}
      {filas.length > 0 && <>
        <h2>A quién avisarle{avisados.length > 0 ? ` (${avisados.filter(id => filas.some(f => f.r.id === id)).length} de ${filas.length})` : ''}</h2>
        <ul className="res-lista">{filas.map(f => (
          <li key={f.r.id} className="res-persona" data-avisado={f.avisado}>
            <button type="button" onClick={() => setAbierta(f.r.id)} aria-label={`Qué hacer con el turno de ${f.quien}`}><span><b>{f.quien}</b><small>{hhmm(f.r.inicio ?? 0)}, {f.unidad}{f.salida ? `. Cancelada${f.salida === 'devolver' ? `: devolvé ${pesos(f.suyo)}` : ''}` : f.suyo > 0 ? `. Pagó ${pesos(f.suyo)}` : ''}</small></span></button>
            {f.wa ? <a className="rv-btn" href={f.wa} target="_blank" rel="noopener noreferrer" onClick={() => marcar(f.r.id)} aria-label={`Escribirle a ${f.quien} por WhatsApp${f.avisado ? ' de nuevo' : ''}`}>{f.avisado ? <><Check size={18} aria-hidden /> Avisado</> : <MessageCircle size={19} aria-hidden />}</a> : <small style={{ padding: '0 6px' }}>Sin teléfono</small>}
          </li>
        ))}</ul>
        <p style={{ margin: '12px 2px 0', fontSize: 14, lineHeight: 1.4 }}>A quién avisaste no se guarda: se borra al salir. Para que no entren reservas nuevas, bloqueá el día en el calendario.</p>
        {siguiente && <div className="res-pie"><a className="rv-btn rv-btn--primario" href={siguiente.wa!} target="_blank" rel="noopener noreferrer" onClick={() => marcar(siguiente.r.id)}><MessageCircle size={20} aria-hidden /> {avisados.length ? 'Seguir con' : 'Avisarle a'} {nombreDePila(siguiente.quien)}</a></div>}
      </>}
      {ver && <Pregunta titulo={ver.quien} volver="Cerrar" onVolver={() => setAbierta(null)}
        texto={ver.salida ? `Ya la cancelaste${ver.salida === 'devolver' ? `. Acordate de devolverle ${pesos(ver.suyo)}: Órbita no transfiere` : ''}. Falta contarle.` : `${ver.unidad}, ${hhmm(ver.r.inicio ?? 0)} a ${hhmm(ver.r.fin ?? 0)}. ${ver.suyo > 0 ? `Pagó ${pesos(ver.suyo)}.` : 'No pagó nada.'}`}
        respuestas={ver.salida ? [] : [
          { label: 'Pasarlo a otro día', detalle: 'Se abre su reserva para cambiar la fecha.', Icon: CalendarDays, onElegir: () => onVerReserva(ver.r.id) },
          ...(ver.suyo > 0 ? [
            { label: `Cancelar y devolverle ${pesos(ver.suyo)}`, detalle: 'La devolución la hacés vos: Órbita no transfiere.', peligro: true, Icon: Undo2, onElegir: () => void cancelar(ver.r, 'devolver') },
            { label: 'Cancelar sin devolver', peligro: true, Icon: Ban, onElegir: () => void cancelar(ver.r, 'sindevolver') },
          ] : [{ label: 'Cancelar el turno', detalle: 'No se puede deshacer.', peligro: true, Icon: Ban, onElegir: () => void cancelar(ver.r, 'sinpago') }]),
        ]} />}
    </div>
  )
}
