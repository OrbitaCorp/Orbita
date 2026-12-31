// Anotar un pago de membresía: el plan, cuánto, cómo y qué día. El negocio cobra como quiera (transferencia, efectivo,
// lo que coordine) y acá queda registrado; no hace falta Mercado Pago. Se usa desde la ficha de la persona
// (MembresiaCliente.tsx) y al aceptar a quien la pidió por el sitio o el mostrador (PedidosMostrador.tsx).
//
// Si todavía no tenía una, el mismo pago se la da. También se le puede dar sin pagar, y queda como "falta el primer pago".
import { useState } from 'react'
import { Modal } from '@/design-system/reservas/piezas'
import type { MembresiaDeCliente } from '@/lib/reservasApi/turnos'
import { claveDeIntento } from '@/lib/reservasApi/cliente'
import { LIMITES_MEMBRESIAS, MEDIOS_DE_PAGO, diaCorto, type MedioDePago, type PlanMembresia } from '../datos/membresias'
import { hoyISO } from '../datos/equipo'
import { Campo, Dos, Segmentado, Selector } from './configuracion/ui'
import { ErrorCampo } from './piezasPanel'

const MESES = [1, 2, 3, 6, 12]

export interface DatosDelPago { planId: string; meses: number; monto: number; medio: MedioDePago; fecha: string; nota?: string; intento: string }

export function PagoMembresia({ nombre, planes, planId, medio: medioInicial = 'transferencia', monto: montoInicial, bajada, renueva, pagar, dar, onCerrar, onListo }: {
  nombre: string
  planes: PlanMembresia[]
  /** El que ya tiene o el que pidió. */
  planId?: string
  medio?: MedioDePago
  /** Lo que ya pagó, si se sabe (Mercado Pago). */
  monto?: number
  bajada?: string
  /** Ya la tiene: no se ofrece dársela sin pago. */
  renueva?: boolean
  pagar: (d: DatosDelPago) => Promise<MembresiaDeCliente | null>
  dar?: (planId: string) => Promise<MembresiaDeCliente | null>
  onCerrar: () => void
  onListo: (m: MembresiaDeCliente | null, texto: string) => void
}) {
  const [plan, setPlan] = useState(() => planes.find(p => p.id === planId) ?? planes[0])
  const [pago, setPago] = useState<'si' | 'no'>('si')
  const [meses, setMeses] = useState(1)
  const [monto, setMonto] = useState(String(montoInicial ?? plan?.precio ?? ''))
  const [medio, setMedio] = useState<MedioDePago>(medioInicial)
  const [fecha, setFecha] = useState(hoyISO)
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [haciendo, setHaciendo] = useState(false)
  // Uno por formulario: si se corta la conexión y se toca de nuevo, el pago no se anota dos veces.
  const [intento] = useState(claveDeIntento)
  if (!plan) return null

  const conMonto = (p: PlanMembresia, n: number) => setMonto(String(Math.round(p.precio * n)))
  const guardar = async () => {
    if (haciendo) return
    const cuanto = Number(monto)
    if (pago === 'si' && (monto === '' || !Number.isFinite(cuanto) || cuanto > LIMITES_MEMBRESIAS.precio[1] * 12)) return setError('Decí cuánto pagó.')
    if (pago === 'si' && (!fecha || fecha > hoyISO())) return setError('Elegí qué día pagó.')
    setHaciendo(true); setError(null)
    try {
      const m = pago === 'no' && dar ? await dar(plan.id) : await pagar({ planId: plan.id, meses, monto: cuanto, medio, fecha, nota: nota.trim() || undefined, intento })
      const hasta = m?.membresia?.hasta
      onListo(m, pago === 'no' ? `${nombre} ya tiene ${plan.nombre}. Falta el primer pago.` : hasta ? `Pago anotado. Le vale hasta el ${diaCorto(hasta)}.` : 'Pago anotado.')
    } catch (e) { setError(e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.'); setHaciendo(false) }
  }

  return (
    <Modal encima ancho={480} titulo={renueva ? 'Registrar un pago' : `La membresía de ${nombre}`} bajada={bajada} onCerrar={onCerrar} onEnviar={() => void guardar()}
      pie={<>
        <button type="button" className="rv-btn" onClick={onCerrar}>Cancelar</button>
        <button type="submit" className="rv-btn rv-btn--primario" disabled={haciendo}>{haciendo ? 'Guardando…' : pago === 'no' ? 'Dársela' : 'Registrar pago'}</button>
      </>}>
      {planes.length > 1
        ? <Selector label="Membresía" valor={plan.id} opciones={planes.map(p => ({ id: p.id, label: p.nombre }))} onChange={id => { const p = planes.find(x => x.id === id); if (p) { setPlan(p); if (montoInicial === undefined) conMonto(p, meses) } }} />
        : !renueva && <p style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>{plan.nombre}</p>}
      {dar && !renueva && (
        <div style={{ marginBottom: 18 }}><Segmentado lleno label="¿Ya pagó?" valor={pago} onChange={v => { setPago(v); setError(null) }} opciones={[{ id: 'si', label: 'Ya pagó' }, { id: 'no', label: 'Paga después' }]} /></div>
      )}
      {pago === 'si' && <>
        <Dos>
          <Selector label="Cuántos meses" valor={meses} opciones={MESES.map(n => ({ id: n, label: n === 1 ? '1 mes' : `${n} meses` }))} onChange={n => { setMeses(n); if (montoInicial === undefined) conMonto(plan, n) }} />
          <Campo label="Cuánto pagó" value={monto} prefijo="$" mono onChange={v => { setMonto(v.replace(/\D/g, '').slice(0, 9)); setError(null) }} />
        </Dos>
        <Dos>
          <Selector label="Cómo" valor={medio} opciones={[...MEDIOS_DE_PAGO]} onChange={setMedio} />
          <Campo label="Qué día" type="date" value={fecha} onChange={v => { setFecha(v); setError(null) }} />
        </Dos>
        <Campo label="Nota (opcional)" value={nota} onChange={setNota} maxLength={200} placeholder="Ej.: transfirió a la cuenta de Juan" />
      </>}
      {error && <ErrorCampo>{error}</ErrorCampo>}
    </Modal>
  )
}

