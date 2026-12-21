// El selector de días del sitio: una semana completa a todo el ancho, con el
// mes arriba y dos flechas para pasar de semana. Lo usan la reserva, el
// "Reprogramar" de Mis turnos y el "Cambiar el horario" del enlace del turno,
// con cualquier plantilla (pinta con los tokens del tema; CSS_AGENDA, en
// estilo.tsx).
//
// De cada día se dice una sola cosa: si tiene lugar (el puntito). Cerrado y
// completo se ven apagados; el motivo lo dice la etiqueta para lectores.
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DIAS_CORTOS, diaSemana, fechaLarga, partes, type ISO } from '@/lib/reservas/fechas'
import { diaVecino, semanasDe, tituloSemana, type DiaElegible } from './semana'

interface Props {
  dias: DiaElegible[]
  hoy: ISO
  fecha: ISO | null
  onFecha: (f: ISO) => void
  etiqueta?: string
  /** Todavía no se sabe qué días tienen lugar: se ve la semana, sin poder elegir. */
  cargando?: boolean
}

export function SemanaDias({ dias, hoy, fecha, onFecha, etiqueta = 'Día del turno', cargando }: Props) {
  const grupo = useRef<HTMLDivElement>(null)
  const enfocar = useRef(false)
  // La semana que se mira. Vale mientras no cambie el día elegido: al elegir otro, se va a la suya.
  const [vista, setVista] = useState<{ de: ISO | null; i: number } | null>(null)
  const semanas = semanasDe(dias)
  const suya = Math.max(0, semanas.findIndex(s => s.some(c => c.iso === fecha)))
  const i = Math.min(vista && vista.de === fecha ? vista.i : suya, Math.max(0, semanas.length - 1))

  // Con las flechas del teclado el día puede caer en otra semana: el foco lo sigue cuando ya está dibujado.
  useEffect(() => {
    if (!enfocar.current) return
    enfocar.current = false
    grupo.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }, [fecha])

  if (!semanas.length) return null
  const semana = semanas[i]
  const elegible = (d?: DiaElegible) => !cargando && !!d && d.libres > 0
  const elegido = semana.some(c => c.iso === fecha && elegible(c.dia))
  const primero = semana.find(c => elegible(c.dia))?.iso
  const ir = (a: number) => { if (a >= 0 && a < semanas.length) setVista({ de: fecha, i: a }) }

  const teclas = (e: React.KeyboardEvent<HTMLElement>) => {
    const desde = (e.target as HTMLElement).closest<HTMLElement>('[data-iso]')?.dataset.iso
    const destino = desde && diaVecino(dias, desde, e.key)
    if (!destino) return
    e.preventDefault()
    if (destino === fecha) { grupo.current?.querySelector<HTMLElement>(`[data-iso="${destino}"]`)?.focus(); return }
    enfocar.current = true
    onFecha(destino)
  }

  return (
    <div className="tur-sem">
      <div className="tur-sem-cab">
        <p className="tur-sem-mes" aria-live="polite">{tituloSemana(semana)}</p>
        {/* aria-disabled y no disabled: en el tope, el foco no se pierde. */}
        <button type="button" className="tur-sem-flecha" aria-disabled={i === 0} onClick={() => ir(i - 1)} aria-label="Semana anterior"><ChevronLeft size={20} aria-hidden /></button>
        <button type="button" className="tur-sem-flecha" aria-disabled={i === semanas.length - 1} onClick={() => ir(i + 1)} aria-label="Semana siguiente"><ChevronRight size={20} aria-hidden /></button>
      </div>
      <div ref={grupo} className="tur-sem-dias" role="radiogroup" aria-label={etiqueta} aria-busy={cargando} onKeyDown={teclas}>
        {semana.map(({ iso, dia }) => {
          const esHoy = iso === hoy
          const corto = esHoy ? 'Hoy' : DIAS_CORTOS[diaSemana(iso)]
          const num = partes(iso).dia
          // Ya pasó o es más adelante de lo que se puede reservar: completa la semana, nada más.
          if (!dia) return <span key={iso} className="tur-sem-dia" data-fuera aria-hidden><small>{corto}</small><b>{num}</b><i /></span>
          const puede = elegible(dia)
          const sel = puede && iso === fecha
          return (
            <button key={iso} type="button" role="radio" data-iso={iso} data-hoy={esHoy || undefined} className="tur-sem-dia" aria-checked={sel} disabled={!puede}
              tabIndex={sel || (!elegido && iso === primero) ? 0 : -1} onClick={() => onFecha(iso)}
              aria-label={`${fechaLarga(iso)}${esHoy ? ', hoy' : ''}: ${cargando ? 'buscando lugar' : dia.cerrado ? 'cerrado' : puede ? 'con horarios libres' : 'completo'}`}>
              <small>{corto}</small><b>{num}</b><i data-on={puede} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
