// Las cuentas de Ingresos, puras y sin React: qué se vendió en un período y qué
// tan llenas fueron las clases. Las usa Ingresos.tsx y se prueban solas
// (__tests__/ventas.test.ts).
//
// De dónde sale cada venta:
// - Demo: cada socio de ejemplo trae su historia (el plan de ahora y, para
//   atrás, una renovación por vigencia desde su alta), y la clase suelta se
//   cobra al precio de la suelta.
// - API: nada se proyecta. Cada plan que la API devuelve de un alumno (los que
//   valen hoy, los que arrancan después y, si no le queda ninguno, el último)
//   es una venta, con el precio que tenía al asignarlo y el día en que arranca;
//   cada lugar cobrado aparte, con el precio de su reserva. Los planes que ya
//   vencieron y se reemplazaron no vienen: el historial de ventas es otra tarea.
// Todos los días son días de Argentina: la API manda instantes (cuándo se
// reservó) y se pasan a su día antes de comparar.
import { diaSemana, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { actividadDe, cupoDe, diaBloqueado, lugaresDe, planDe, type Inscripcion, type NegocioGym, type Socio } from '../datos'
import { relojArgentina } from '../datos/reloj'

/** Una venta: el día, cuánto y de qué plan (el nombre, por si el plan ya no está en Planes y precios). */
export interface Venta { fecha: ISO; monto: number; planId: string; nombre: string }

/** El día de Argentina de un "creada": la demo guarda el día; la API, el instante en UTC. */
export const diaDeCreada = (creada: string): ISO => (creada.length <= 10 ? creada : relojArgentina(new Date(creada)).hoy)

/** Las ventas entre dos días (los dos incluidos): planes vendidos o renovados y clases cobradas aparte. */
export function ventasEntre(negocio: NegocioGym, socios: Socio[], inscripciones: Inscripcion[], desde: ISO, hasta: ISO): Venta[] {
  const out: Venta[] = []
  for (const s of socios) {
    if (s.planes) {
      // Con la API: los planes que trae, cada uno con su foto (precio y nombre al asignarlo) y el día en que arranca.
      for (const p of s.planes) if (p.precio > 0 && p.desde >= desde && p.desde <= hasta) out.push({ fecha: p.desde, monto: p.precio, planId: p.planId, nombre: p.nombre })
      continue
    }
    // En la demo, su plan de ahora y una renovación por vigencia para atrás, desde que es socio.
    // Se agrupa por id de plan y no por nombre: dos planes pueden llamarse igual.
    const p = planDe(negocio, s.planId)
    if (!p || !s.desde || p.precio <= 0) continue
    const primera = s.alta && s.alta < s.desde ? s.alta : s.desde
    for (let f = s.desde; f >= primera && f >= desde; f = sumarDias(f, -p.vigenciaDias)) {
      if (f <= hasta) out.push({ fecha: f, monto: p.precio, planId: p.id, nombre: p.nombre })
    }
  }
  // La lista de espera y lo cancelado no cuentan: esa clase no se cobró.
  for (const i of inscripciones) {
    if (i.estado === 'cancelada' || i.estado === 'espera') continue
    const dia = diaDeCreada(i.creada)
    if (dia < desde || dia > hasta) continue
    if (i.precio !== undefined) {
      // Con la API: lo cobrado aparte, con el precio de su reserva (sin precio no se sabe cuánto fue: no se inventa).
      if (i.pago === 'aparte' && i.precio > 0) out.push({ fecha: dia, monto: i.precio, planId: i.planId ?? 'suelta', nombre: planDe(negocio, i.planId)?.nombre ?? 'Clase suelta' })
      continue
    }
    const p = planDe(negocio, i.planId)
    if (p?.tipo === 'suelta') out.push({ fecha: dia, monto: p.precio * lugaresDe(i), planId: p.id, nombre: p.nombre })
  }
  return out
}

/** Lo vendido por plan: los planes con precio (aunque no hayan vendido nada) y los que vendieron aunque ya no estén. */
export function ventasPorPlan(negocio: NegocioGym, ventas: Venta[]): { id: string; nombre: string; valor: number }[] {
  const filas = new Map<string, { id: string; nombre: string; valor: number }>()
  for (const p of negocio.planes) if (p.precio > 0 && !p.quitado) filas.set(p.id, { id: p.id, nombre: p.nombre, valor: 0 })
  for (const v of ventas) {
    const f = filas.get(v.planId) ?? { id: v.planId, nombre: v.nombre, valor: 0 }
    filas.set(v.planId, { ...f, valor: f.valor + v.monto })
  }
  return [...filas.values()].sort((a, b) => b.valor - a.valor)
}

/**
 * Ocupación: anotados sobre cupo en las clases del período que ya terminaron. Por actividad, también. Antes de
 * `primerDia` (el primer día con historial: la demo trae un mes para atrás, y un negocio real lo tiene desde que usa
 * Órbita) la grilla no cuenta: si no, el período anterior salía en cero y la variación inventaba una suba. Los días
 * sin clases tampoco (no hubo clase que llenar), ni las de hoy que todavía no terminaron. Sin clases con historial,
 * `total` es null y no se compara.
 */
export function ocupacionEntre(negocio: NegocioGym, inscripciones: Inscripcion[], desde: ISO, hasta: ISO, primerDia: ISO, hoy: ISO, ahora: number) {
  const fin = hasta < hoy ? hasta : hoy
  const porActividad = new Map<string, { anotados: number; cupo: number }>()
  let anotados = 0, cupo = 0
  for (let f = desde < primerDia ? primerDia : desde; f <= fin; f = sumarDias(f, 1)) {
    if (diaBloqueado(negocio, f)) continue
    for (const c of negocio.clases.filter(x => x.dia === diaSemana(f))) {
      if (f === hoy && c.inicio + (actividadDe(negocio, c.actividadId)?.duracion ?? 60) > ahora) continue
      const k = cupoDe(c, f, inscripciones)
      anotados += k.anotados; cupo += k.cupo
      const a = porActividad.get(c.actividadId) ?? { anotados: 0, cupo: 0 }
      porActividad.set(c.actividadId, { anotados: a.anotados + k.anotados, cupo: a.cupo + k.cupo })
    }
  }
  return { total: cupo ? anotados / cupo : null, porActividad }
}
