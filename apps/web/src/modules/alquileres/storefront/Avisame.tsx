// «Avisame si se libera»: lo que la persona quería está ocupado y deja su
// WhatsApp. Aparece debajo de los horarios (o del calendario), plegado: quien
// encuentra otro lugar ni lo mira. No promete el lugar ni un aviso automático:
// le escribe el negocio.
import { useId, useState } from 'react'
import { BellRing, Check } from 'lucide-react'
import { fechaLarga, hhmm, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { HOY } from '../datos'
import type { PedidoDeAviso } from '../datos/huecos'
import { linkWhatsApp } from '../datos/textos'

export type Avisar = (p: PedidoDeAviso) => Promise<string | null>
const CSS = `
  .avi { margin-top: 18px; border-radius: 14px; background: var(--color-surface); padding: 4px 16px; }
  .avi-abrir { appearance: none; width: 100%; min-height: 56px; border: 0; background: none; font: inherit; color: var(--color-text); text-align: left; cursor: pointer; display: flex; align-items: center; gap: 12px; padding: 8px 0; }
  .avi-abrir svg { flex-shrink: 0; color: var(--color-primary); }
  .avi-abrir b { display: block; font-size: 15.5px; } .avi-abrir small { display: block; font-size: 14px; line-height: 1.35; color: var(--color-body); }
  .avi-abrir:focus-visible, .avi-horas button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 8px; }
  .avi-cuerpo { display: flex; flex-direction: column; gap: 14px; padding: 6px 0 16px; }
  .avi-horas { display: flex; flex-wrap: wrap; gap: 8px; }
  .avi-horas button { appearance: none; min-width: 72px; min-height: 46px; border-radius: 10px; border: 2px solid var(--color-border); background: var(--color-bg); color: var(--color-text); font: inherit; font-size: 15.5px; font-weight: 600; cursor: pointer; }
  .avi-horas button[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .avi-listo { display: flex; gap: 12px; align-items: flex-start; margin: 0; padding: 14px 0; font-size: 15px; line-height: 1.45; color: var(--color-text); }
  .avi-listo svg { flex-shrink: 0; margin-top: 1px; color: var(--color-primary); }
  .avi .rv-input { min-height: 48px; font-size: 16px; }
`

type Props = { unidadId: string; nombre: string; negocio: string; onAvisar: Avisar } & ({ fecha: ISO; ocupadas: number[]; duracion: number } | { ocupadas?: undefined; fecha?: undefined; duracion?: undefined })

export function Avisame({ unidadId, nombre: unidad, negocio, onAvisar, fecha, ocupadas, duracion }: Props) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [hora, setHora] = useState<number | null>(ocupadas?.length === 1 ? ocupadas[0] : null)
  const [entrada, setEntrada] = useState('')
  const [salida, setSalida] = useState('')
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [error, setError] = useState('')
  const [mandando, setMandando] = useState(false)
  const [hecho, setHecho] = useState('')
  if (ocupadas && !ocupadas.length) return null

  const pedir = async () => {
    if (ocupadas && hora === null) { setError('Elegí qué horario te gustaría.'); return }
    if (!ocupadas && (!entrada || !salida || salida <= entrada)) { setError('Elegí el día que llegás y el que te vas.'); return }
    if (nombre.trim().length < 2) { setError('Decinos tu nombre.'); return }
    if (telefono.replace(/\D/g, '').length < 8 || !linkWhatsApp(telefono)) { setError('Escribí un celular con código de área.'); return }
    setError(''); setMandando(true)
    const motivo = await onAvisar({ unidadId, nombre: nombre.trim(), telefono: telefono.trim(), ...(ocupadas ? { fecha: fecha!, inicio: hora!, fin: hora! + duracion! } : { fecha: entrada, salida }) })
    setMandando(false)
    if (motivo) { setError(motivo); return }
    setHecho(ocupadas ? `${fechaLarga(fecha!).toLowerCase()} a las ${hhmm(hora!)}` : `${rangoTxt(entrada, salida)}`)
  }
  return (
    <section className="avi" aria-label="Avisame si se libera"><style>{CSS}</style>
      {hecho ? <p className="avi-listo" role="status"><Check size={22} aria-hidden /><span><b>Listo, quedaste anotado.</b> Si se libera {unidad} ({hecho}), {negocio} te escribe por WhatsApp. Todavía no es una reserva.</span></p> : <>
        <button type="button" className="avi-abrir" aria-expanded={abierto} aria-controls={`${id}-c`} onClick={() => setAbierto(!abierto)}><BellRing size={22} aria-hidden /><span><b>Avisame si se libera</b><small>{ocupadas ? '¿Querías un horario ocupado?' : '¿Querías fechas que ya están tomadas?'} Dejá tu WhatsApp.</small></span></button>
        {abierto && (
          <div className="avi-cuerpo" id={`${id}-c`}>
            {ocupadas ? (
              <div className="avi-horas" role="group" aria-label="Qué horario te gustaría">{ocupadas.map(h => <button key={h} type="button" aria-pressed={hora === h} onClick={() => { setHora(h); setError('') }}>{hhmm(h)}</button>)}</div>
            ) : (
              <div className="rv-dos">
                <div className="rv-campo"><label htmlFor={`${id}-e`}>Llegás</label><input id={`${id}-e`} className="rv-input" type="date" min={HOY} value={entrada} onChange={e => { setEntrada(e.target.value); if (salida && salida <= e.target.value) setSalida('') }} /></div>
                <div className="rv-campo"><label htmlFor={`${id}-s`}>Te vas</label><input id={`${id}-s`} className="rv-input" type="date" min={entrada ? sumarDias(entrada, 1) : HOY} value={salida} onChange={e => setSalida(e.target.value)} /></div>
              </div>
            )}
            <div className="rv-campo"><label htmlFor={`${id}-n`}>Tu nombre</label><input id={`${id}-n`} className="rv-input" autoComplete="name" maxLength={120} value={nombre} onChange={e => setNombre(e.target.value)} /></div>
            <div className="rv-campo"><label htmlFor={`${id}-t`}>Tu WhatsApp</label><input id={`${id}-t`} className="rv-input" inputMode="tel" autoComplete="tel" maxLength={30} placeholder="3757 55-0000" value={telefono} onChange={e => setTelefono(e.target.value)} aria-describedby={`${id}-u`} /><span id={`${id}-u`} className="rv-ayuda">Lo usa {negocio} para avisarte de este lugar.</span></div>
            {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
            <button type="button" className="rv-btn rv-btn--primario" style={{ minHeight: 50 }} disabled={mandando} aria-busy={mandando} onClick={() => void pedir()}>{mandando ? 'Anotando…' : 'Avisame'}</button>
          </div>
        )}
      </>}
    </section>
  )
}
