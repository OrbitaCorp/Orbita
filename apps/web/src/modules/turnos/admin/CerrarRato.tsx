// Cerrar un rato la agenda: una persona que sale antes, unas vacaciones, un corte
// de luz. Deja de ofrecer esas horas en el sitio y en Nuevo turno; los turnos ya
// dados no se tocan (se avisa cuántos quedaron adentro). Los feriados y las
// vacaciones de todo el negocio siguen en Horarios. Solo en un negocio real.
import { useEffect, useState } from 'react'
import { Modal } from '@/design-system/reservas/piezas'
import { diasEntre, esISO, sumarDias } from '@/lib/reservas/fechas'
import { hhmm, MEDIAS_HORAS } from '@/modules/turnos/horario'
import type { Recurso } from '@/modules/turnos/datos'
import type { OrigenTurnos } from '../datos/origen'
import type { Cierre, CierreNuevo } from '../datos/origen/mapear'
import { fechaCorta } from '../datos/agenda'
import { hoyISO } from '../datos/equipo'
import { Campo, Dos, Selector } from './configuracion/ui'
import { ErrorCampo } from './piezasPanel'

const CSS = `
  .tu-ce-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; }
  .tu-ce-chips > .rv-chip > i { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  .tu-ce-lista { list-style: none; margin: 20px 0 0; padding: 0; }
  .tu-ce-lista > li { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 6px 0; border-top: 1px solid var(--color-border); font-size: 13.5px; }
  .tu-ce-lista > li > div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .tu-ce-lista b { display: block; font-weight: 600; color: var(--color-text); }
  .tu-ce-lista span { color: var(--color-muted); }
  @media (max-width: 768px) { .tu-ce-chips > .rv-chip, .tu-ce-lista .rv-btn { min-height: 44px; } }
`

/** "Del 2 al 9 de enero" en corto: los días y, si no es entero, las horas. */
export function cuandoCierra(c: Pick<Cierre, 'dia' | 'diaFin' | 'inicio' | 'fin'>): string {
  const entero = c.inicio === 0 && c.fin >= 1439
  const horas = entero ? '' : `, de ${hhmm(c.inicio)} a ${hhmm(c.fin)}`
  return c.dia === c.diaFin ? `${fechaCorta(c.dia)}${horas}` : entero ? `${fechaCorta(c.dia)} al ${fechaCorta(c.diaFin)}` : `${fechaCorta(c.dia)} ${hhmm(c.inicio)} al ${fechaCorta(c.diaFin)} ${hhmm(c.fin)}`
}

/** Qué le falta a lo que se cargó, o null si está bien. */
export function errorCierre(c: { dia: number; diaFin: number; rato: [number, number] | null }): string | null {
  if (c.dia < 0) return 'Elegí de hoy en adelante.'
  if (c.diaFin < c.dia) return 'El último día es anterior al primero.'
  if (c.diaFin - c.dia > (c.rato ? 31 : 180)) return c.rato ? 'Unas horas se cierran hasta un mes por vez.' : 'Hasta seis meses por vez.'
  if (c.rato && c.rato[1] <= c.rato[0]) return 'La hora de fin tiene que ser después de la de inicio.'
  return null
}

export default function CerrarRato({ recursos, puedeTodos, dia, recursoId, cierres, onCerrar, onHecho }: {
  /** Las agendas que puede cerrar quien mira. */
  recursos: Recurso[]
  /** Si puede cerrar todas a la vez. */
  puedeTodos: boolean
  dia: number
  recursoId?: string
  cierres: NonNullable<OrigenTurnos['cierres']>
  onCerrar: () => void
  /** Se cerró o se volvió a abrir algo: la agenda se trae de nuevo. */
  onHecho: (titulo: string, detalle?: string) => void
}) {
  const hoy = hoyISO()
  const [quien, setQuien] = useState<string | null>(recursos.some(r => r.id === recursoId) ? recursoId ?? null : recursos.length === 1 || !puedeTodos ? recursos[0]?.id ?? null : null)
  const [desde, setDesde] = useState(sumarDias(hoy, Math.max(0, dia)))
  const [hasta, setHasta] = useState(sumarDias(hoy, Math.max(0, dia)))
  const [horas, setHoras] = useState(true)
  const [de, setDe] = useState(12 * 60)
  const [a, setA] = useState(14 * 60)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [lista, setLista] = useState<Cierre[]>([])
  const [vuelta, setVuelta] = useState(0)
  useEffect(() => {
    let vivo = true
    cierres.listar().then(l => { if (vivo) setLista(l) }, () => { /* sin la lista: se puede cerrar igual */ })
    return () => { vivo = false }
  }, [cierres, vuelta])
  const suyos = lista.filter(c => (c.recursoId === null ? puedeTodos : recursos.some(r => r.id === c.recursoId)))
  const nombre = (id: string | null) => (id === null ? 'Todos' : recursos.find(r => r.id === id)?.nombre ?? '')
  const mensaje = (e: unknown) => (e instanceof Error && e.message ? e.message : 'No se pudo guardar. Probá de nuevo en un rato.')

  const guardar = async () => {
    if (guardando) return
    if (!esISO(desde) || !esISO(hasta)) { setError('Elegí los días.'); return }
    const nuevo: CierreNuevo = { recursoId: quien, dia: diasEntre(hoy, desde), diaFin: diasEntre(hoy, hasta), rato: horas ? [de, a] : null, motivo: motivo.trim() }
    const mal = errorCierre(nuevo as Parameters<typeof errorCierre>[0])
    if (mal) { setError(mal); return }
    setGuardando(true)
    try {
      const { afectados } = await cierres.crear(nuevo)
      onHecho('Horario cerrado', afectados > 0 ? `${afectados === 1 ? 'Quedó un turno' : `Quedaron ${afectados} turnos`} en ese horario: ${afectados === 1 ? 'movelo o cancelalo' : 'movelos o cancelalos'}.` : 'Ya no se puede reservar.')
      onCerrar()
    } catch (e) { setError(mensaje(e)); setGuardando(false) }
  }
  const abrir = async (c: Cierre) => {
    setGuardando(true)
    try { await cierres.borrar(c.id); setVuelta(n => n + 1); onHecho('Horario abierto', 'Se puede volver a reservar.') } catch (e) { setError(mensaje(e)) }
    setGuardando(false)
  }
  const chip = (id: string | null, activo: boolean, texto: string, elegir: () => void, color?: string) =>
    <button key={id ?? texto} type="button" className="rv-chip rv-chip--borde" aria-pressed={activo} onClick={elegir}>{color && <i aria-hidden style={{ background: color }} />}{texto}</button>

  return (
    <Modal titulo="Cerrar un rato" bajada="Ese horario deja de ofrecerse." onCerrar={onCerrar} onEnviar={() => void guardar()}
      pie={<>
        <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" disabled={guardando} className="rv-btn rv-btn--primario">{guardando ? 'Guardando…' : 'Cerrar ese horario'}</button>
      </>}>
      <style>{CSS}</style>
      {recursos.length > 1 && (
        <div className="tu-ce-chips" role="group" aria-label="La agenda de quién">
          {puedeTodos && chip(null, quien === null, 'Todos', () => setQuien(null))}
          {recursos.map(r => chip(r.id, quien === r.id, r.nombre, () => setQuien(r.id), r.color))}
        </div>
      )}
      <Dos>
        <Campo label="Desde el" type="date" value={desde} onChange={v => { setDesde(v); if (esISO(v) && (!esISO(hasta) || hasta < v)) setHasta(v); setError('') }} />
        <Campo label="Hasta el" type="date" value={hasta} onChange={v => { setHasta(v); setError('') }} />
      </Dos>
      <div className="tu-ce-chips" role="group" aria-label="Cuánto">
        {chip('horas', horas, 'Unas horas', () => setHoras(true))}
        {chip('entero', !horas, 'Todo el día', () => setHoras(false))}
      </div>
      {horas && (
        <Dos>
          <Selector label="De" valor={de} onChange={v => { setDe(v); setError('') }} opciones={MEDIAS_HORAS.map(m => ({ id: m, label: hhmm(m) }))} />
          <Selector label="A" valor={a} onChange={v => { setA(v); setError('') }} opciones={MEDIAS_HORAS.map(m => ({ id: m, label: hhmm(m) }))} />
        </Dos>
      )}
      <Campo label="Motivo" value={motivo} onChange={setMotivo} placeholder="Opcional, solo lo ve tu equipo" maxLength={80} />
      {error && <ErrorCampo>{error}</ErrorCampo>}
      {suyos.length > 0 && (
        <ul className="tu-ce-lista" aria-label="Lo que ya está cerrado">
          {suyos.map(c => (
            <li key={c.id}>
              <div><b className="rv-num">{cuandoCierra(c)}</b><span>{[recursos.length > 1 ? nombre(c.recursoId) : '', c.motivo].filter(Boolean).join(' · ')}</span></div>
              <button type="button" className="rv-btn rv-btn--sm" disabled={guardando} onClick={() => void abrir(c)} aria-label={`Abrir ${cuandoCierra(c)}`}>Abrir</button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
