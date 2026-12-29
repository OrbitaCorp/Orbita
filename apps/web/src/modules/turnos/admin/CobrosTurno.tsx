// Lo que se cobró de un turno y lo que falta, dentro de su detalle: cobrar (la
// seña, una parte o todo) diciendo cómo pagó, y deshacer un cobro cargado por
// error. Solo con un negocio real: la demo no guarda cobros.
import { useEffect, useState } from 'react'
import { pesos } from '@/modules/turnos/datos'
import type { MetodoDePago } from '@/lib/reservasApi/tipos'
import type { CobroTurno } from '../datos/origen/mapear'
import type { TurnoAgenda } from '../datos/agenda'
import { Campo } from './configuracion/ui'
import { ErrorCampo } from './piezasPanel'

export const METODOS: { id: MetodoDePago; label: string }[] = [
  { id: 'EFECTIVO', label: 'Efectivo' }, { id: 'TRANSFERENCIA', label: 'Transferencia' }, { id: 'TARJETA', label: 'Tarjeta' }, { id: 'MERCADOPAGO', label: 'Mercado Pago' }, { id: 'OTRO', label: 'Otro' },
]

/** Lo que falta cobrar del turno. Uno cancelado o al que no vino nadie no debe nada. */
export const faltaCobrar = (t: Pick<TurnoAgenda, 'estado' | 'precio' | 'pagado'>) =>
  (t.estado === 'cancelado' || t.estado === 'ausente' ? 0 : Math.max(0, t.precio - (t.pagado ?? 0)))

/** Lo que se escribió como plata: "12.500" o "12500,50". null si no es un número mayor que cero. */
export function leerMonto(v: string): number | null {
  const n = Number(v.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}

/** En una línea, cómo viene el pago. */
export function pagoDelTurno(t: Pick<TurnoAgenda, 'estado' | 'precio' | 'pagado'>): string {
  const pagado = t.pagado ?? 0
  if (t.estado === 'cancelado' || t.estado === 'ausente') return pagado > 0 ? `Había pagado ${pesos(pagado)}` : ''
  if (t.precio <= 0 && pagado <= 0) return ''
  if (pagado <= 0) return 'Sin cobrar'
  return pagado >= t.precio ? `Pagado: ${pesos(pagado)}` : `Pagó ${pesos(pagado)} de ${pesos(t.precio)}`
}

const CSS = `
  .tu-cob-cab { display: flex; align-items: center; justify-content: space-between; gap: 10px 14px; flex-wrap: wrap; min-height: 40px; }
  .tu-cob-cab > b { font-size: 14px; font-weight: 600; color: var(--color-text); }
  .tu-cob-botones { display: flex; gap: 8px; flex-wrap: wrap; }
  .tu-cob-metodos { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; }
  .tu-cob-fila { display: flex; align-items: center; gap: 12px; min-height: 44px; border-top: 1px solid var(--color-border); font-size: 13px; color: var(--color-body); }
  .tu-cob-fila > span:first-child { flex: 1; min-width: 0; }
  .tu-cob-fila > b { font-weight: 600; color: var(--color-text); }
  @media (max-width: 768px) { .tu-cob-cab .rv-btn, .tu-cob-metodos > .rv-chip { min-height: 44px; } }
`

export interface AccionesDeCobro {
  cobrar: (monto: number, metodo: MetodoDePago) => Promise<boolean>
  cobros: (id: string) => Promise<CobroTurno[]>
  anular: (c: CobroTurno) => Promise<boolean>
}

export default function CobrosTurno({ turno, senaMonto, puedeCobrar, acciones }: {
  turno: TurnoAgenda
  /** Lo que falta de la seña; 0 si no se pide o ya está. */
  senaMonto: number
  puedeCobrar: boolean
  acciones: AccionesDeCobro
}) {
  const pagado = turno.pagado ?? 0
  const falta = faltaCobrar(turno)
  const [monto, setMonto] = useState<string | null>(null)
  const [metodo, setMetodo] = useState<MetodoDePago>('EFECTIVO')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  // Los cobros se piden cuando hay algo pagado, y de nuevo si cambia cuánto.
  const [lista, setLista] = useState<{ de: string; cobros: CobroTurno[] } | null>(null)
  const clave = pagado > 0 ? `${turno.id}|${pagado}` : null
  const pedir = acciones.cobros
  useEffect(() => {
    if (!clave) return
    let vivo = true
    pedir(turno.id).then(cobros => { if (vivo) setLista({ de: clave, cobros }) }, () => { /* sin el detalle: el total se ve igual */ })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, turno.id])
  const cobros = clave && lista?.de === clave ? lista.cobros : []

  const registrar = async () => {
    const n = leerMonto(monto ?? '')
    if (n === null) { setError('Escribí cuánto te pagó.'); return }
    if (n > falta) { setError(`Falta cobrar ${pesos(falta)}: no puede ser más que eso.`); return }
    setGuardando(true)
    const pudo = await acciones.cobrar(n, metodo)
    setGuardando(false)
    if (pudo) setMonto(null)
  }
  const deshacer = async (c: CobroTurno) => {
    setGuardando(true)
    await acciones.anular(c)
    setGuardando(false)
  }
  const abrir = (n: number) => { setMonto(String(n)); setError('') }
  const texto = pagoDelTurno(turno)
  if (!texto && falta <= 0) return null

  return (
    <section className="tu-det-sec" aria-label="Cobro del turno">
      <style>{CSS}</style>
      <div className="tu-cob-cab">
        <b className="rv-num">{texto}</b>
        {puedeCobrar && falta > 0 && monto === null && (
          <span className="tu-cob-botones">
            {senaMonto > 0 && senaMonto < falta && <button type="button" onClick={() => abrir(senaMonto)} className="rv-btn">Registrar la seña de <span className="rv-num">{pesos(senaMonto)}</span></button>}
            <button type="button" onClick={() => abrir(falta)} className="rv-btn">Cobrar <span className="rv-num">{pesos(falta)}</span></button>
          </span>
        )}
      </div>
      {puedeCobrar && monto !== null && falta > 0 && (
        <div style={{ marginTop: 12 }}>
          <Campo label="Cuánto te pagó" mono prefijo="$" value={monto} onChange={v => { setMonto(v); setError('') }} />
          {error && <ErrorCampo>{error}</ErrorCampo>}
          <div className="tu-cob-metodos" role="group" aria-label="Cómo pagó">
            {METODOS.map(m => <button key={m.id} type="button" aria-pressed={m.id === metodo} className="rv-chip rv-chip--borde" onClick={() => setMetodo(m.id)}>{m.label}</button>)}
          </div>
          <div className="tu-cob-botones">
            <button type="button" className="rv-btn" disabled={guardando} onClick={() => setMonto(null)}>Ahora no</button>
            <button type="button" className="rv-btn rv-btn--primario" disabled={guardando} onClick={() => void registrar()}>{guardando ? 'Guardando…' : 'Registrar cobro'}</button>
          </div>
        </div>
      )}
      {cobros.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {cobros.map(c => (
            <div key={c.id} className="tu-cob-fila">
              <span>{c.metodo} · <span className="rv-num">{c.cuando}</span></span>
              <b className="rv-num">{pesos(c.monto)}</b>
              {puedeCobrar && c.deshacer && <button type="button" className="tuc-link" disabled={guardando} onClick={() => void deshacer(c)} aria-label={`Deshacer el cobro de ${pesos(c.monto)}`}>Deshacer</button>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
