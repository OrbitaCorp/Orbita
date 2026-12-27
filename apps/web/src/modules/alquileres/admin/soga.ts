// La cuenta del calendario de estadías (CalendarioEstadia.tsx), sin pantalla:
// qué va colgado en cada soga, qué huecos quedan y cuántas noches libres hay.
import { diasEntre, diaSemana, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { HOY, clientePorId, esMensual, type Bloqueo, type Cliente, type NegocioAlquiler, type Reserva } from '../datos'

export type Tono = 'reserva' | 'pendiente' | 'mes' | 'pasada' | 'externo' | 'cerrado' | 'bloqueo'
export interface Sabana {
  id: string
  unidadId: string
  /** [desde, hasta): el día `hasta` ya puede entrar otro. */
  desde: ISO
  hasta: ISO
  titulo: string
  tono: Tono
}

/** Cuánto se puede mirar para atrás y para adelante. Arranca siempre en lunes: el fondo de los fines de semana se repite cada siete. */
export const primerDia = (hoy: ISO): ISO => { const d = sumarDias(hoy, -35); return sumarDias(d, -diaSemana(d)) }
export const DIAS_QUE_SE_VEN = 7 * 30

/** De qué calendario externo vino un bloqueo, por su nombre: "Airbnb · Cabaña Lapacho" → "Airbnb". */
export function canalExterno(n: Pick<NegocioAlquiler, 'calendariosExternos'>, b: Bloqueo): string {
  const nombre = n.calendariosExternos.find(c => c.id === b.calendarioId)?.nombre ?? b.motivo
  return /airbnb/i.test(nombre) ? 'Airbnb' : nombre.split(' · ')[0] || 'Externo'
}

/** Todo lo que ocupa: las reservas (menos las canceladas) y los bloqueos, del dueño o de otro calendario. */
export function sabanasDe(n: NegocioAlquiler, reservas: Reserva[], clientes: Cliente[], hoy: ISO = HOY): Sabana[] {
  return [
    ...reservas.filter(r => r.estado !== 'cancelada' && r.entrada && r.salida).map((r): Sabana => ({
      id: r.id, unidadId: r.unidadId, desde: r.entrada!, hasta: r.salida!, titulo: clientePorId(r.clienteId, clientes)?.nombre ?? 'Sin nombre',
      tono: r.estado === 'pendiente' ? 'pendiente' : r.estado === 'completada' || r.salida! < hoy ? 'pasada' : 'reserva',
    })),
    ...n.bloqueos.map((b): Sabana => ({
      id: b.id, unidadId: b.unidadId, desde: b.desde, hasta: b.hasta,
      ...(b.inquilino ? { titulo: b.inquilino, tono: b.hasta <= hoy ? 'pasada' as const : 'mes' as const } : b.origen === 'dueno' ? { titulo: b.motivo || 'Bloqueada', tono: 'bloqueo' as const } : b.externoTipo === 'CERRADO' ? { titulo: `Cerrada en ${canalExterno(n, b)}`, tono: 'cerrado' as const } : { titulo: canalExterno(n, b), tono: 'externo' as const }),
    })),
  ]
}

/** Los huecos de una unidad desde hoy: de cuándo a cuándo no hay nada. El último llega hasta donde se mira. */
export function huecosDe(sabanas: Pick<Sabana, 'desde' | 'hasta'>[], hoy: ISO, fin: ISO): { desde: ISO; hasta: ISO; noches: number }[] {
  const out: { desde: ISO; hasta: ISO; noches: number }[] = []
  let libre = hoy
  for (const s of [...sabanas].filter(x => x.hasta > hoy).sort((a, b) => a.desde.localeCompare(b.desde))) {
    if (s.desde > libre) out.push({ desde: libre, hasta: s.desde, noches: diasEntre(libre, s.desde) })
    if (s.hasta > libre) libre = s.hasta
  }
  if (libre < fin) out.push({ desde: libre, hasta: fin, noches: diasEntre(libre, fin) })
  return out
}

/** Las noches libres de los próximos siete días, en todo lo que se alquila por noche. */
export function libresEnLaSemana(n: Pick<NegocioAlquiler, 'propiedades'>, sabanas: Sabana[], hoy: ISO): number {
  const fin = sumarDias(hoy, 7)
  return n.propiedades.filter(p => !esMensual(p)).reduce((s, p) => s + huecosDe(sabanas.filter(x => x.unidadId === p.id), hoy, fin).filter(h => h.desde < fin).reduce((a, h) => a + diasEntre(h.desde, h.hasta < fin ? h.hasta : fin), 0), 0)
}
