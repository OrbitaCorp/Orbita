// Lo que comparten las pantallas de los módulos: qué reciben, cómo se nombra
// una reserva, cómo se elige una y cómo se cobra algo.
import { useState, type ReactNode } from 'react'
import { fechaCorta, hhmm, rangoTxt, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Modal, Selector } from '@/design-system/reservas/piezas'
import { HOY, clientePorId, fechaDeReserva, tituloEvento, unidadPorId, type Cliente, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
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
    <Modal titulo={titulo} bajada={bajada} ancho={440} onCerrar={onCerrar}
      pie={<BotonFinal plata disabled={guardando} onClick={() => void cobrar()}>{guardando ? 'Guardando…' : `Cobré ${pesos(monto)}`}</BotonFinal>}>
      {children}
      <Facil><ElegirMetodo valor={metodo} onChange={setMetodo} /></Facil>
      {error && <p role="alert" className="rv-error" style={{ marginBottom: 0 }}>{error}</p>}
    </Modal>
  )
}
