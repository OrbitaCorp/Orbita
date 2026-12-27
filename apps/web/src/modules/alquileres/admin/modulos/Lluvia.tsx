// Suspender por lluvia: a quiénes les toca, con el mensaje escrito para cada
// uno. No bloquea ni cancela nada solo: el dueño decide persona por persona.
import { useState } from 'react'
import { Ban, Check, MessageCircle } from 'lucide-react'
import { esISO, fechaCorta, fechaLarga, hhmm, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Campo, Chip, Encabezado, Modal, Nota, Seccion, Selector, Vacio } from '@/design-system/reservas/piezas'
import { AHORA, HOY, capital, clientePorId, cuenta, lasUnidades, pagadoDe, palabrasDe, unidadPorId, unidadesDe, type NegocioAlquiler, type Reserva } from '../../datos'
import { linkWhatsApp } from '../../datos/textos'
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

function Cancelar({ reserva: r, quien, onCancelar, onCerrar }: { reserva: Reserva; quien: string; onCancelar: (s: Salida) => Promise<string | null>; onCerrar: () => void }) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const pagado = pagadoDe(r)
  const cancelar = async (s: Salida) => {
    setError(''); setGuardando(true)
    const motivo = await onCancelar(s)
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo={`¿Cancelar la reserva de ${quien}?`} bajada={`${capital(fechaCorta(r.fecha ?? HOY))}, ${hhmm(r.inicio ?? 0)} a ${hhmm(r.fin ?? 0)}`} ancho={500} onCerrar={onCerrar} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <button type="button" className="rv-btn" onClick={onCerrar} disabled={guardando}>No, volver</button>
      {pagado > 0 ? <>
        <button type="button" className="rv-btn rv-btn--peligro" onClick={() => void cancelar('sindevolver')} disabled={guardando}>Cancelar sin devolver</button>
        <button type="button" className="rv-btn rv-btn--peligro" onClick={() => void cancelar('devolver')} disabled={guardando}><Ban size={15} aria-hidden /> Cancelar y devolver</button>
      </> : <button type="button" className="rv-btn rv-btn--peligro" onClick={() => void cancelar('sinpago')} disabled={guardando}><Ban size={15} aria-hidden /> Sí, cancelar</button>}
    </>}>
      <p style={{ margin: 0 }}>El lugar queda libre y no se puede deshacer. {pagado > 0 ? `Ya pagó ${pesos(pagado)}: elegí si se devuelve. La devolución la hacés vos, Órbita no transfiere.` : 'No tiene pagos.'} Si dejó su email, le avisamos la cancelación.</p>
    </Modal>
  )
}

export default function Lluvia({ negocio, reservas, clientes, modulo, onCambiarReserva, onVerReserva }: PropsModulo) {
  const palabras = palabrasDe(negocio)
  const unidades = unidadesDe(negocio)
  const { desde: abre, hasta: cierra } = negocio.apertura
  // Desde la hora en curso si es hoy; otro día, desde que abre.
  const horaDe = (f: ISO) => (f === HOY ? Math.min(Math.max(abre, Math.floor(AHORA / 60) * 60), Math.max(abre, cierra - 60)) : abre)
  const [fecha, setFecha] = useState<ISO>(HOY)
  const [desde, setDesde] = useState(() => horaDe(HOY))
  const [elegidas, setElegidas] = useState<string[]>(() => unidades.filter(u => !esTechada(u)).map(u => u.id))
  const [avisados, setAvisados] = useState<string[]>([])
  const [salidas, setSalidas] = useState<Record<string, { salida: Salida; pagado: number }>>({})
  const [cancelando, setCancelando] = useState<string | null>(null)

  const lista = afectadas(reservas, fecha, desde, elegidas)
  // Las que se cancelaron recién siguen a la vista: falta avisarles.
  const canceladas = reservas.filter(r => salidas[r.id] && r.fecha === fecha && r.estado === 'cancelada' && elegidas.includes(r.unidadId))
  const filas = [...lista, ...canceladas].sort((a, b) => (a.inicio ?? 0) - (b.inicio ?? 0))
  const pagado = lista.reduce((s, r) => s + pagadoDe(r), 0)
  const horas: { id: number; label: string }[] = []
  for (let h = abre; h < cierra; h += 60) horas.push({ id: h, label: hhmm(h) })
  const reserva = cancelando ? lista.find(r => r.id === cancelando) : undefined
  const alternar = (l: string[], id: string) => (l.includes(id) ? l.filter(x => x !== id) : [...l, id])

  if (!unidades.length) return <div className="rv-pagina"><Encabezado titulo={modulo.label} bajada={modulo.para} /><Vacio titulo={`Todavía no cargaste ${palabras.unidades}`} /></div>
  return (
    <div className="rv-pagina">
      <Encabezado titulo={modulo.label} bajada={modulo.para} />
      <div className="rv-pila">
        <Seccion titulo="¿Qué se suspende?">
          <div className="rv-pila">
            <div className="rv-dos" style={{ maxWidth: 480 }}>
              <Campo label="Día" type="date" value={fecha} min={HOY} onChange={v => { if (esISO(v) && v >= HOY) { setFecha(v); setDesde(horaDe(v)) } }} />
              <Selector label="Desde las" valor={desde} onChange={setDesde} opciones={horas} />
            </div>
            <div className="rv-campo">
              <span id="lluvia-unidades">{capital(palabras.unidades)}</span>
              <div className="rv-fila" role="group" aria-labelledby="lluvia-unidades" style={{ gap: 8 }}>
                {unidades.map(u => <button key={u.id} type="button" className="rv-chip rv-chip--borde" aria-pressed={elegidas.includes(u.id)} onClick={() => setElegidas(alternar(elegidas, u.id))}>{elegidas.includes(u.id) && <Check size={13} aria-hidden />}{u.nombre}{esTechada(u) ? ' (techada)' : ''}</button>)}
              </div>
              <span className="rv-ayuda">Vienen marcadas las que no dicen «techada» en su detalle.</span>
            </div>
          </div>
        </Seccion>
        <Nota>Acá no se bloquea ni se cancela nada solo. Para que no entren reservas nuevas, usá Días bloqueados.</Nota>
        <Seccion titulo={fecha === HOY ? 'Afectados de hoy' : `Afectados del ${fechaLarga(fecha).toLowerCase()}`}
          bajada={lista.length ? `${cuenta(lista.length, 'reserva', 'reservas')}${pagado > 0 ? ` · ${pesos(pagado)} ya pagados` : ' · sin pagos'}` : undefined}>
          {elegidas.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Marcá arriba {lasUnidades(palabras)} que se suspenden.</p>
            : filas.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Nadie tiene reserva ahí desde las {hhmm(desde)}.</p> : (
              <>
                <p className="rv-ayuda" style={{ margin: '0 0 6px' }}>WhatsApp abre el mensaje escrito: no se manda solo. «Avisado» es una ayuda para ahora: no se guarda y se borra al salir de esta pantalla.</p>
                <div className="rv-lista">
                  {filas.map(r => {
                    const c = clientePorId(r.clienteId, clientes)
                    const quien = quienDe(r, clientes)
                    const unidad = unidadPorId(negocio, r.unidadId)?.nombre ?? negocio.nombre
                    const hecha = r.estado === 'cancelada' ? salidas[r.id] : undefined
                    const salida = hecha?.salida
                    // Lo que había pagado al cancelarla: después de la devolución la API puede contestar cero.
                    const suyo = hecha?.pagado ?? pagadoDe(r)
                    const wa = c?.telefono ? linkWhatsApp(c.telefono, mensajeDeLluvia(negocio, r, { nombre: c.nombre, unidad, hoy: HOY, pagado: suyo, salida })) : null
                    const avisado = avisados.includes(r.id)
                    return (
                      <div key={r.id} className="rv-item" style={{ flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                          <span className="rv-item-titulo" style={{ whiteSpace: 'normal' }}>{quien}</span>
                          <span className="rv-item-sub">{hhmm(r.inicio ?? 0)} a {hhmm(r.fin ?? 0)} · {unidad} · {suyo > 0 ? <>pagó <span className="rv-num">{pesos(suyo)}</span></> : 'no pagó nada'}{!wa && ' · sin teléfono para WhatsApp'}</span>
                        </div>
                        {salida && <Chip tono="error">{salida === 'devolver' ? `Cancelada · devolvé ${pesos(suyo)}` : 'Cancelada'}</Chip>}
                        <div className="rv-fila" style={{ gap: 8 }}>
                          {wa && <a className="rv-btn rv-btn--sm" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${quien} por WhatsApp`}><MessageCircle size={15} aria-hidden /> WhatsApp</a>}
                          <button type="button" className="rv-btn rv-btn--sm" aria-pressed={avisado} aria-label={avisado ? `${quien} ya está avisado. Desmarcar` : `Marcar avisado a ${quien}`} onClick={() => setAvisados(alternar(avisados, r.id))}>{avisado && <Check size={15} aria-hidden />} {avisado ? 'Avisado' : 'Marcar avisado'}</button>
                          <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerReserva(r.id)} aria-label={`Ver la reserva de ${quien}`}>Ver reserva</button>
                          {!salida && <button type="button" className="rv-btn rv-btn--sm rv-btn--peligro" onClick={() => setCancelando(r.id)} aria-label={`Cancelar la reserva de ${quien}`}><Ban size={15} aria-hidden /> Cancelar</button>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
        </Seccion>
      </div>
      {reserva && <Cancelar reserva={reserva} quien={quienDe(reserva, clientes)} onCerrar={() => setCancelando(null)} onCancelar={async s => {
        const motivo = await onCambiarReserva(reserva.id, { estado: 'cancelada', ...(s !== 'sinpago' ? { mantenerSena: s === 'sindevolver' } : {}) }, s === 'devolver' ? `Reserva cancelada. Acordate de devolver ${pesos(pagadoDe(reserva))}.` : 'Reserva cancelada. El lugar quedó libre.')
        // Después de cancelar el mensaje es otro: hay que volver a avisarle.
        if (motivo === null) { setSalidas(x => ({ ...x, [reserva.id]: { salida: s, pagado: pagadoDe(reserva) } })); setAvisados(x => x.filter(id => id !== reserva.id)) }
        return motivo
      }} />}
    </div>
  )
}
