// Lo que comparten las pantallas de los módulos: qué reciben, cómo se nombra
// una reserva, cómo se elige una y cómo se cobra algo.
import { useState, type ReactNode } from 'react'
import { fechaCorta, hhmm, rangoTxt, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Modal, Selector } from '@/design-system/reservas/piezas'
import { AHORA, HOY, clientePorId, fechaDeReserva, tituloEvento, unidadPorId, type Cliente, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import type { InfoModulo } from '../../datos/modulos'
import type { Persona } from '../../datos/fidelidad'
import type { CambioRegistro, NuevaSerie, NuevoRegistro, Registro, TipoRegistro } from '../../datos/registros'
import type { Cambiar } from '../CambiosReserva'
import { BotonFinal, ElegirMetodo, Facil } from '../facil'

/** Lo que recibe la pantalla de cada módulo. Lo que escribe devuelve por qué no se pudo, o null si quedó; con `texto` avisa al terminar. */
export interface PropsModulo {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  clientes: Cliente[]
  real: boolean
  /** El nombre que le da este subrubro y para qué sirve. */
  modulo: InfoModulo
  registros: Registro[]
  /** La reserva desde cuya ficha se llegó (?de=): la pantalla la muestra primero o ya elegida. */
  reservaInicial?: string
  crear: (r: NuevoRegistro, texto?: string) => Promise<string | null>
  cambiar: <T extends TipoRegistro>(r: Registro<T>, c: CambioRegistro<T>, texto?: string) => Promise<string | null>
  borrar: (r: Registro<never> | Registro, texto?: string) => Promise<string | null>
  crearSerie: (s: NuevaSerie) => Promise<string | null>
  terminarSerie: (r: Registro<'serie'>) => Promise<string | null>
  /** Cobrar, mover o cancelar la reserva misma (la plata del alquiler va siempre ahí). */
  onCambiarReserva: Cambiar
  onVerReserva: (id: string) => void
  /** Cargar una reserva nueva (Llenar huecos: al que dijo que sí). */
  onReservar?: (r: Reserva, c: Cliente) => Promise<string | null>
  /** Solo Fidelidad y Faltas: cada persona con lo que juntó y lo que faltó, y cómo guardar la regla. */
  personas?: Persona[]
  onConfigurar?: (c: Partial<NegocioAlquiler>, texto?: string) => Promise<string | null>
}

export const idCorto = () => Math.random().toString(36).slice(2, 9)
export const quienDe = (r: Reserva | undefined, clientes: Cliente[]) => (!r ? '—' : r.evento ? tituloEvento(r.evento) : clientePorId(r.clienteId, clientes)?.nombre ?? '—')
/** "Cancha 1 · sáb 14 nov, 17:00 a 18:00" o "Cabaña Arrayán · 14 al 19 de noviembre". */
export const dondeYCuando = (n: NegocioAlquiler, r: Reserva) =>
  `${unidadPorId(n, r.unidadId)?.nombre ?? n.nombre} · ${r.entrada && r.salida ? rangoTxt(r.entrada, r.salida) : `${fechaCorta(r.fecha ?? HOY)}, ${hhmm(r.inicio ?? 0)} a ${hhmm(r.fin ?? 0)}`}`
/** Las que están en curso o por venir (y, si se pide, desde unos días atrás), en orden. */
export const reservasVigentes = (reservas: Reserva[], desde: ISO = HOY) =>
  reservas.filter(r => r.estado !== 'cancelada' && (r.salida ?? r.fecha ?? '') >= desde).sort((a, b) => fechaDeReserva(a).localeCompare(fechaDeReserva(b)) || (a.inicio ?? 0) - (b.inicio ?? 0))

/** Elegir para qué reserva es. Muestra las primeras 60: lo de hoy y lo que sigue. */
export function ElegirReserva({ negocio, reservas, clientes, valor, onChange, label = 'Reserva' }: { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; valor: string; onChange: (id: string) => void; label?: string }) {
  const lista = reservasVigentes(reservas).slice(0, 60)
  const elegida = valor && !lista.some(r => r.id === valor) ? reservas.find(r => r.id === valor) : undefined
  return <Selector label={label} valor={valor} onChange={onChange} opciones={[{ id: '', label: 'Elegí una' }, ...[...(elegida ? [elegida] : []), ...lista].map(r => ({ id: r.id, label: `${quienDe(r, clientes)} · ${dondeYCuando(negocio, r)}` }))]} />
}

/** Las reservas que vienen, a la vista para tocarlas. La elegida va primero si no está entre las próximas (se llegó desde su ficha). */
export function TiraDeReservas({ negocio, reservas, clientes, valor, onChange, label }: { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; valor: string; onChange: (id: string) => void; label: string }) {
  const vigentes = reservasVigentes(reservas).filter(r => r.salida || (r.fecha ?? '') > HOY || (r.fin ?? 0) > AHORA)
  const elegida = valor && !vigentes.slice(0, 8).some(r => r.id === valor) ? reservas.find(r => r.id === valor) : undefined
  const lista = [...(elegida ? [elegida] : []), ...vigentes.slice(0, 8)]
  if (!lista.length) return null
  return <>
    <div className="res-turnos" role="group" aria-label={label}>{lista.map(r => <button key={r.id} type="button" aria-pressed={r.id === valor} onClick={() => onChange(r.id)}><b>{quienDe(r, clientes)}</b>{r.entrada && r.salida ? `${unidadPorId(negocio, r.unidadId)?.nombre ?? ''}` : `${r.fecha === HOY ? 'Hoy' : fechaCorta(r.fecha ?? HOY)}, ${hhmm(r.inicio ?? 0)}`}</button>)}</div>
    {vigentes.length > 8 && <details className="res-otra"><summary>Es otra reserva</summary><ElegirReserva negocio={negocio} reservas={reservas} clientes={clientes} valor={valor} onChange={id => { if (id) onChange(id) }} /></details>}
  </>
}

/** Elegir una opción con botones, para las reglas del dueño (en vez de un desplegable). */
export function Botones<T extends string | number>({ titulo, valor, onChange, opciones, columnas = 3 }: { titulo: string; valor: T; onChange: (v: T) => void; opciones: { id: T; label: string }[]; columnas?: number }) {
  return <div role="group" aria-label={titulo}><h4>{titulo}</h4><div className="aln-medios" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }}>{opciones.map(o => <button key={o.id} type="button" className="aln-medio" aria-pressed={valor === o.id} onClick={() => onChange(o.id)}>{o.label}</button>)}</div></div>
}
/** La ventana donde el dueño cambia la regla de un módulo. Se cierra cuando quedó guardada. */
export function VentanaRegla({ titulo, resumen, onGuardar, onCerrar, children }: { titulo: string; /** Cómo queda, en una frase. */ resumen: ReactNode; onGuardar: () => Promise<string | null>; onCerrar: () => void; children: ReactNode }) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    setError(''); setGuardando(true)
    const motivo = await onGuardar()
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo={titulo} ancho={500} onCerrar={onCerrar} pie={<BotonFinal disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar'}</BotonFinal>}>
      <Facil><p style={{ margin: 0, fontSize: 18, lineHeight: 1.35, fontWeight: 600, color: 'var(--color-text)' }} aria-live="polite">{resumen}</p>{children}{error && <p role="alert" className="rv-error" style={{ margin: 0 }}>{error}</p>}</Facil>
    </Modal>
  )
}

/** Confirmar un cobro: cuánto y cómo pagó. Se cierra recién cuando quedó. */
export function Cobrar({ titulo, bajada, monto, onCobrar, onCerrar, children }: { titulo: string; bajada?: string; monto: number; onCobrar: (m: MetodoDePago) => Promise<string | null>; onCerrar: () => void; children?: ReactNode }) {
  const [metodo, setMetodo] = useState<MetodoDePago>('EFECTIVO')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const cobrar = async () => {
    setError(''); setGuardando(true)
    const motivo = await onCobrar(metodo)
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo={titulo} bajada={bajada} ancho={440} onCerrar={() => { if (!guardando) onCerrar() }}
      pie={<BotonFinal plata disabled={guardando} onClick={() => void cobrar()}>{guardando ? 'Guardando…' : `Cobré ${pesos(monto)}`}</BotonFinal>}>
      {children}
      <Facil><ElegirMetodo valor={metodo} onChange={setMetodo} /></Facil>
      {error && <p role="alert" className="rv-error" style={{ marginBottom: 0 }}>{error}</p>}
    </Modal>
  )
}
