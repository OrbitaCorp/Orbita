// Lo que se suma a "Día y hora" sin ser un paso más: otro servicio en el mismo turno y la lista de espera de un
// horario ocupado. Los dos arrancan cerrados: quien no los necesita, no los ve.
import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { duracionTxt, horaTxt, pesos, type RubroTurnos } from '@/modules/turnos/datos'
import { Campo } from './piezas'

export function SumarServicio({ servicios, posibles, sumados, onSumados }: {
  servicios: RubroTurnos['servicios']
  /** Los índices que se pueden sumar (los hace la misma persona). */
  posibles: number[]
  sumados: number[]
  onSumados: (s: number[]) => void
}) {
  const [abierto, setAbierto] = useState(false)
  if (!posibles.length && !sumados.length) return null
  return (
    <div className="tur-sumar">
      {sumados.map(i => (
        <button key={i} type="button" className="tur-sumar-op" data-on onClick={() => onSumados(sumados.filter(x => x !== i))} aria-label={`Sacar ${servicios[i].nombre}`}>
          {servicios[i].nombre} <X size={15} aria-hidden />
        </button>
      ))}
      {posibles.length > 0 && !abierto && <button type="button" className="tur-enlace" onClick={() => setAbierto(true)}><Plus size={16} aria-hidden /> Sumar otro servicio</button>}
      {abierto && posibles.map(i => (
        <button key={i} type="button" className="tur-sumar-op" onClick={() => { onSumados([...sumados, i]); setAbierto(false) }}>
          <Plus size={15} aria-hidden /> <span>{servicios[i].nombre} <small className="tur-num">{duracionTxt(servicios[i].duracion)} · {servicios[i].precio ? pesos(servicios[i].precio) : 'Sin cargo'}</small></span>
        </button>
      ))}
    </div>
  )
}

export interface PedidoEspera { m: number; recursoId: string }

const esEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())

/** Anotarse para un horario ocupado. Si se libera, el turno es suyo: por eso hace falta el correo, que es por donde se entera. */
export function EsperarHorario({ pedido, nombre: nombreInicial, email: emailInicial, onAnotar, onCerrar }: {
  pedido: PedidoEspera; nombre: string; email: string
  onAnotar: (p: PedidoEspera, d: { nombre: string; email: string }) => Promise<{ yaEstaba: boolean; posicion: number | null }>
  onCerrar: () => void
}) {
  const [nombre, setNombre] = useState(nombreInicial)
  const [email, setEmail] = useState(emailInicial)
  const [intento, setIntento] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState<string | null>(null)
  const errNombre = nombre.trim().length < 3 ? 'Escribí tu nombre y apellido.' : undefined
  const errEmail = esEmail(email) ? undefined : 'Escribí tu email: por ahí te avisamos.'

  const anotar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (enviando) return
    if (errNombre || errEmail) { setIntento(true); return }
    setEnviando(true); setError(null)
    try {
      const r = await onAnotar(pedido, { nombre: nombre.trim(), email: email.trim() })
      setListo(`${r.yaEstaba ? 'Ya estabas en la lista' : 'Listo, estás en la lista'}${r.posicion ? ` (en el lugar ${r.posicion})` : ''}. Si se libera, te llega un correo con el turno a tu nombre.`)
    } catch (x) {
      setError(x instanceof Error && x.message ? x.message : 'No pudimos anotarte. Probá de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="tur-espera tur-entra">
      <div className="tur-espera-cab">
        <p><b>Las {horaTxt(pedido.m)} está ocupado</b>{!listo && <span>Si se libera, el turno queda a tu nombre y te avisamos.</span>}</p>
        <button type="button" className="tur-redondo" onClick={onCerrar} aria-label="Cerrar la lista de espera"><X size={18} aria-hidden /></button>
      </div>
      {listo ? <p role="status" style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{listo}</p> : (
        <form noValidate onSubmit={anotar}>
          <div className="tur-campos">
            <Campo id="tur-espera-nombre" label="Nombre y apellido" valor={nombre} onChange={setNombre} error={intento ? errNombre : undefined} autoComplete="name" autoCapitalize="words" maxLength={80} />
            <Campo id="tur-espera-email" label="Email" valor={email} onChange={setEmail} error={intento ? errEmail : undefined} tipo="email" inputMode="email" autoComplete="email" autoCapitalize="none" maxLength={120} />
          </div>
          {error && <p role="alert" style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--color-error)' }}>{error}</p>}
          <button type="submit" className="tur-btn tur-btn--chico" disabled={enviando} aria-busy={enviando}>{enviando ? 'Anotándote…' : 'Anotarme'}</button>
        </form>
      )}
    </div>
  )
}
