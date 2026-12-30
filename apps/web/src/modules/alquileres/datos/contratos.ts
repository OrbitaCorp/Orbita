// Lo alquilado por mes, en el calendario: cada contrato ocupa su unidad desde
// que empieza hasta que termina (o, sin fin, por años), como un bloqueo que
// sabe de quién es. En un negocio real el servidor deja ese mismo bloqueo, con
// el id del contrato: acá se lo reemplaza, así no queda dos veces.
import { sumarDias, type ISO } from '@/lib/reservas/fechas'
import type { Bloqueo, NegocioAlquiler } from './index'
import { deTipo, type DatosDe, type Registro } from './registros'

const DIAS_SIN_FIN = 3650
/** [desde, hasta) que ocupa. La misma cuenta que ocupaElContrato de la API. */
export function ocupaElContrato(c: Pick<DatosDe['contrato'], 'inicio' | 'fin' | 'terminadoEl'>, hoy: ISO): { desde: ISO; hasta: ISO } | null {
  const hasta = c.terminadoEl ?? c.fin ?? sumarDias(hoy > c.inicio ? hoy : c.inicio, DIAS_SIN_FIN)
  return hasta > c.inicio ? { desde: c.inicio, hasta } : null
}

export function conContratos(n: NegocioAlquiler, registros: Registro[] | null, hoy: ISO): NegocioAlquiler {
  const contratos = deTipo(registros ?? [], 'contrato')
  if (!contratos.length) return n
  const ids = new Set(contratos.map(c => c.id))
  const suyos = contratos.flatMap((c): Bloqueo[] => { const r = ocupaElContrato(c.datos, hoy); return r && c.recursoId ? [{ id: c.id, unidadId: c.recursoId, ...r, motivo: `Por mes: ${c.datos.inquilino}`, origen: 'dueno', inquilino: c.datos.inquilino, porMes: c.datos.precios }] : [] })
  return { ...n, bloqueos: [...n.bloqueos.filter(b => !ids.has(b.id)), ...suyos] }
}
