// Los cambios que hace quien reservó desde el enlace de su turno (MiTurno.tsx): otro día y otra hora, con la misma
// persona o con otra que haga lo mismo, y otro servicio a la misma hora. Los dos cuentan como uno de sus cambios.
import { useEffect, useState } from 'react'
import { CalendarClock, Scissors } from 'lucide-react'
import { ReservasApiError, sitio } from '@/lib/reservasApi/cliente'
import type { ServicioFoto } from '@/lib/reservasApi/tipos'
import { fechaLarga, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { Modal } from '@/design-system/reservas/piezas'
import { ahoraArgentina } from '@/modules/turnos/datos/origen/mapear'
import { MAX_DIAS } from './origenSitio'
import { teclasRadio } from './reserva/acciones'
import { SemanaDias } from './reserva/SemanaDias'

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`
const DIAS_PRIMERO = 21

/** Lo que el negocio ofrece, para poder cambiar. Se pide al abrir el turno. */
export interface Ofrece {
  servicios: { id: string; nombre: string; duracionMinutos: number; precio: number; recursoIds: string[] }[]
  recursos: { id: string; nombre: string }[]
  eligeRecurso: boolean
  maxDias: number
}

/** Quiénes más pueden hacer ese turno (la persona de ahora va siempre, y primera). */
export function quienesPueden(o: Ofrece | null, servicioIds: string[], actual: { id: string; nombre: string }): { id: string; nombre: string }[] {
  if (!o?.eligeRecurso) return [actual]
  const hace = (id: string) => servicioIds.every(s => { const x = o.servicios.find(y => y.id === s); return !!x && (!x.recursoIds.length || x.recursoIds.includes(id)) })
  return [actual, ...o.recursos.filter(r => r.id !== actual.id && hace(r.id))]
}

/** Los servicios por los que se puede cambiar: los que hace la misma persona, sin el de ahora. */
export const otrosServicios = (o: Ofrece | null, servicioId: string | null, recursoId: string) =>
  (o?.servicios ?? []).filter(s => s.id !== servicioId && (!s.recursoIds.length || s.recursoIds.includes(recursoId)))

export function CambiarHorario({ slug, token, recurso, servicioId, servicio, actual, restantes, ofrece, onCerrar, onListo }: {
  slug: string; token: string; recurso: { id: string; nombre: string }; servicioId: string; servicio: ServicioFoto | null
  actual: { fecha: ISO; inicio: number }; restantes: number; ofrece: Ofrece | null
  onCerrar: () => void; onListo: (fecha: ISO, inicio: number) => void
}) {
  const api = sitio(slug)
  const ids = servicio?.partes?.map(p => p.id) ?? [servicioId]
  const mas = ids.slice(1).join(',')
  const personas = quienesPueden(ofrece, ids, recurso)
  const [recursoId, setRecursoId] = useState(recurso.id)
  const [dias, setDias] = useState<{ fecha: ISO; libres: number; cerrado: boolean }[] | null>(null)
  const [fecha, setFecha] = useState<ISO | null>(null)
  const [horas, setHoras] = useState<Record<string, number[]>>({})
  const [hora, setHora] = useState<number | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const maxDias = ofrece?.maxDias ?? DIAS_PRIMERO

  useEffect(() => {
    let vivo = true
    const { hoy } = ahoraArgentina()
    const pedir = (desde: ISO, cuantos: number) => sitio(slug).disponibilidadRango({ modulo: 'TURNOS', recursoId, servicioId, ...(mas ? { tambien: mas } : {}), mi: token, desde, hasta: sumarDias(desde, cuantos - 1) })
    const primeros = Math.min(DIAS_PRIMERO, maxDias)
    pedir(hoy, primeros).then(
      r => {
        if (!vivo) return
        setDias(r.dias); setFecha(f => f ?? r.dias.find(d => d.libres > 0)?.fecha ?? null)
        if (maxDias <= primeros) return
        // Los que siguen llegan atrás; si fallan, quedan los primeros.
        pedir(sumarDias(hoy, primeros), maxDias - primeros).then(m => {
          if (!vivo) return
          setDias([...r.dias, ...m.dias]); setFecha(f => f ?? m.dias.find(d => d.libres > 0)?.fecha ?? null)
        }, () => undefined)
      },
      (e: unknown) => { if (vivo) setError(e instanceof Error && e.message ? e.message : 'No pudimos traer los días.') },
    )
    return () => { vivo = false }
  }, [slug, token, recursoId, servicioId, mas, maxDias])

  const claveHoras = fecha ? `${recursoId}|${fecha}` : null
  useEffect(() => {
    if (!fecha || !claveHoras || horas[claveHoras]) return
    let vivo = true
    sitio(slug).disponibilidad({ modulo: 'TURNOS', recursoId, servicioId, ...(mas ? { tambien: mas } : {}), mi: token, fecha }).then(
      d => { if (vivo) setHoras(h => ({ ...h, [claveHoras]: d.franjas.filter(f => f.libres > 0).map(f => f.inicioMinutos) })) },
      (e: unknown) => { if (vivo) setError(e instanceof Error && e.message ? e.message : 'No pudimos traer los horarios.') },
    )
    return () => { vivo = false }
  }, [slug, token, recursoId, servicioId, mas, fecha, claveHoras, horas])

  const guardar = async () => {
    if (!fecha || hora === null || !claveHoras) return
    setGuardando(true); setError(null)
    try {
      await api.reprogramar(token, { fecha, inicioMinutos: hora, ...(recursoId !== recurso.id ? { recursoId } : {}) })
      onListo(fecha, hora)
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No pudimos cambiarlo. Probá con otro horario.')
      // Si se ocupó en el medio, se vuelven a traer los horarios de ese día.
      if (e instanceof ReservasApiError && e.esConflicto) { setHora(null); setHoras(h => { const resto = { ...h }; delete resto[claveHoras]; return resto }) }
    } finally {
      setGuardando(false)
    }
  }

  // El horario de ahora, con la misma persona, no es un cambio.
  const esElDeAhora = (m: number) => recursoId === recurso.id && fecha === actual.fecha && m === actual.inicio
  const libresDelDia = claveHoras ? horas[claveHoras]?.filter(m => !esElDeAhora(m)) : undefined
  return (
    <Modal titulo="Cambiar el horario" icono={<CalendarClock size={18} aria-hidden />}
      bajada={`Ahora: ${fechaLarga(actual.fecha)} a las ${hhmm(actual.inicio)}.${quedanTxt(restantes)}`}
      onCerrar={onCerrar}
      pie={<>
        <button type="button" className="rv-btn" onClick={onCerrar}>Volver</button>
        <button type="button" className="rv-btn rv-btn--primario" disabled={!fecha || hora === null || guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Cambiar'}</button>
      </>}>
      {personas.length > 1 && (
        <div role="radiogroup" aria-label="Con quién" onKeyDown={teclasRadio} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
          {personas.map(p => (
            <button key={p.id} type="button" role="radio" aria-checked={recursoId === p.id} tabIndex={recursoId === p.id ? 0 : -1} className="tur-hora" style={{ width: 'auto', padding: '0 16px' }}
              onClick={() => { if (p.id === recursoId) return; setRecursoId(p.id); setDias(null); setFecha(null); setHora(null); setError(null) }}>{p.nombre}</button>
          ))}
        </div>
      )}
      {!dias && !error && <p aria-busy="true" style={{ margin: 0, color: 'var(--color-muted)' }}>Buscando días con lugar…</p>}
      {dias && (
        <SemanaDias dias={dias.map(d => ({ iso: d.fecha, libres: d.cerrado ? 0 : d.libres, cerrado: d.cerrado }))} hoy={dias[0]?.fecha ?? ''} etiqueta="Día"
          fecha={fecha} onFecha={f => { setFecha(f); setHora(null) }} />
      )}
      {dias && !fecha && <p style={{ margin: '12px 0 0', color: 'var(--color-muted)' }}>No quedan días con lugar por ahora. Probá más adelante.</p>}
      {fecha && (
        <div style={{ marginTop: 16 }}>
          {!libresDelDia && <p aria-busy="true" style={{ margin: 0, color: 'var(--color-muted)' }}>Buscando horarios…</p>}
          {libresDelDia?.length === 0 && <p style={{ margin: 0, color: 'var(--color-muted)' }}>Ese día ya no quedan horarios. Elegí otro.</p>}
          {!!libresDelDia?.length && (
            <div className="tur-horas" role="radiogroup" aria-label={`Horarios del ${fechaLarga(fecha).toLowerCase()}`} onKeyDown={teclasRadio}>
              {libresDelDia.map((m, i) => (
                <button key={m} type="button" role="radio" aria-checked={hora === m} tabIndex={hora === m || (hora === null && i === 0) ? 0 : -1} className="tur-hora" onClick={() => setHora(m)}>{hhmm(m)}</button>
              ))}
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" style={{ margin: '12px 0 0', color: 'var(--color-error)', fontSize: 13.5 }}>{error}</p>}
    </Modal>
  )
}

const quedanTxt = (n: number) => (n ? ` Te ${n === 1 ? 'queda 1 cambio' : `quedan ${n} cambios`}.` : '')

export function CambiarServicio({ slug, token, opciones, version, restantes, onCerrar, onListo }: {
  slug: string; token: string; opciones: Ofrece['servicios']; version?: number; restantes: number
  onCerrar: () => void; onListo: (nombre: string) => void
}) {
  const [elegido, setElegido] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guardar = async () => {
    const s = opciones.find(x => x.id === elegido)
    if (!s) return
    setGuardando(true); setError(null)
    try {
      await sitio(slug).cambiarServicio(token, { servicioId: s.id, ...(version ? { version } : {}) })
      onListo(s.nombre)
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No pudimos cambiarlo. Probá de nuevo.')
      setGuardando(false)
    }
  }
  return (
    <Modal titulo="Cambiar el servicio" icono={<Scissors size={18} aria-hidden />} bajada={`El turno sigue a la misma hora.${quedanTxt(restantes)}`} onCerrar={onCerrar}
      pie={<>
        <button type="button" className="rv-btn" onClick={onCerrar}>Volver</button>
        <button type="button" className="rv-btn rv-btn--primario" disabled={!elegido || guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Cambiar'}</button>
      </>}>
      <div role="radiogroup" aria-label="Servicio" onKeyDown={teclasRadio} style={{ display: 'grid', gap: 8 }}>
        {opciones.map((s, i) => (
          <button key={s.id} type="button" role="radio" aria-checked={elegido === s.id} tabIndex={elegido === s.id || (!elegido && i === 0) ? 0 : -1} className="tur-hora"
            style={{ height: 'auto', minHeight: 52, padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, textAlign: 'left' }} onClick={() => { setElegido(s.id); setError(null) }}>
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{s.nombre}</span>
            <span className="rv-num" style={{ flexShrink: 0, fontWeight: 400 }}>{s.duracionMinutos} min · {s.precio > 0 ? pesos(s.precio) : 'Sin cargo'}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert" style={{ margin: '12px 0 0', color: 'var(--color-error)', fontSize: 13.5 }}>{error}</p>}
    </Modal>
  )
}
