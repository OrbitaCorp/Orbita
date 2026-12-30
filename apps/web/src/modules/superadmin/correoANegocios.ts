// Escribirle a los negocios desde la cartera, a uno o a varios: lo que se decide sin dibujar nada. El cuadro está en
// EscribirANegocios.tsx y las reglas del envío, en la API (apps/api/src/platform/correo/a-negocios.ts): cada negocio
// recibe su propio correo, a quién se le escribe lo resuelve el servidor, y el mismo correo no le llega dos veces.

import type { EnvioANegocios, FilaDeCartera, ResultadoDeNegocio } from '@/lib/platform/api'

/** A qué dirección le sale: la cuenta de su dueña o dueño y, si no tiene, el email de contacto de su tienda. La misma regla que la API. */
export const correoDe = (f: Pick<FilaDeCartera, 'owner' | 'contact'>): string | null => f.owner?.email.trim() || f.contact.email?.trim() || null

/** «Se le escribió hoy», «hace 3 días»: la última vez que el equipo le mandó un correo desde el panel. null: nunca. */
export function ultimoCorreo(iso: string | null, ahora: Date): string | null {
  if (!iso) return null
  const dias = Math.floor((ahora.getTime() - new Date(iso).getTime()) / 86_400_000)
  if (dias <= 0) return 'Se le escribió hoy'
  if (dias === 1) return 'Se le escribió ayer'
  if (dias < 60) return `Se le escribió hace ${dias} días`
  return `Se le escribió hace ${Math.floor(dias / 30)} meses`
}

// ── Lo que se completa solo ─────────────────────────────────────────────────

/** Las variables que la API reemplaza en el asunto y en el mensaje, con los datos de cada negocio. */
export const VARIABLES = [
  { clave: 'nombre', texto: 'Nombre', es: 'El nombre de pila de su dueña o dueño' },
  { clave: 'negocio', texto: 'Negocio', es: 'Cómo se llama el negocio' },
  { clave: 'tienda', texto: 'Su tienda', es: 'La dirección web de su tienda' },
] as const

/** Pone «{variable}» donde está el cursor, o en lugar de lo que estaba seleccionado, y dice dónde queda el cursor. */
export function ponerVariable(texto: string, desde: number, hasta: number, clave: string): { texto: string; cursor: number } {
  const variable = `{${clave}}`
  const a = Math.max(0, Math.min(desde, texto.length))
  const b = Math.max(a, Math.min(hasta, texto.length))
  return { texto: texto.slice(0, a) + variable + texto.slice(b), cursor: a + variable.length }
}

// ── Antes de mandar ─────────────────────────────────────────────────────────

/** Lo que falta para poder mandar, dicho para quien escribe. null: está todo. `quedan`: los correos que quedan hoy (null si no se sabe). */
export function queFalta(e: { elegidos: number; asunto: string; cuerpo: string; quedan: number | null }): string | null {
  if (e.elegidos === 0) return 'Elegí al menos un negocio.'
  if (e.asunto.trim().length < 3) return 'Escribí un asunto.'
  if (e.cuerpo.trim().length < 10) return 'El mensaje es muy corto.'
  if (e.quedan !== null && e.elegidos > e.quedan) {
    if (e.quedan === 0) return 'Hoy ya salió el máximo de correos del panel. Mañana se puede seguir.'
    const lugar = e.quedan === 1 ? 'se puede mandar 1 correo más' : `se pueden mandar ${e.quedan} correos más`
    return e.elegidos === 1 ? `Hoy ${lugar}.` : `Hoy ${lugar} y elegiste ${e.elegidos}. Sacá algunos de la lista o seguí mañana.`
  }
  return null
}

// ── El envío, de a tandas ───────────────────────────────────────────────────

/**
 * Cuántos negocios van en cada pedido. Los correos salen de a uno, con una pausa entre uno y otro: de a pocos, cada
 * pedido tarda unos segundos (la API está detrás de un proxy que corta los pedidos largos) y se va viendo cuántos
 * salieron. La API acepta hasta 10.
 */
export const POR_TANDA = 5

export function enTandas<T>(lista: T[], de = POR_TANDA): T[][] {
  const tandas: T[][] = []
  for (let i = 0; i < lista.length; i += de) tandas.push(lista.slice(i, i + de))
  return tandas
}

export const SE_CORTO = 'Se cortó la conexión antes de saber si había salido'
export const NO_SE_LLEGO = 'No se llegó a mandar'
export const LO_DETUVISTE = 'Lo detuviste antes de que saliera'

const noSalio = (businessId: string, error: string, estado: ResultadoDeNegocio['estado'] = 'fallo'): ResultadoDeNegocio => ({ businessId, negocio: null, to: null, estado, error })

/** Un error de la API que explica qué pasó (una casilla que ya no existe, sin permiso) se muestra tal cual; lo demás es la red. */
function motivoDe(err: unknown): string {
  const e = err as { status?: unknown; message?: unknown } | null
  return typeof e?.status === 'number' && e.status >= 400 && e.status < 500 && typeof e.message === 'string' && e.message ? e.message : SE_CORTO
}

/**
 * Manda de a tandas y va avisando cómo viene. Devuelve un resultado por negocio, en el orden pedido. Corta sola si se
 * llega al tope del día o si un pedido falla, y cuando `seguir()` dice que no: los que faltaban vuelven como no
 * enviados, con el motivo. Volver a intentar los que no salieron es seguro, también los de un pedido que se cortó:
 * la API no le manda dos veces el mismo correo al mismo negocio.
 */
export async function enviarEnTandas(e: {
  ids: string[]
  enviar: (ids: string[]) => Promise<EnvioANegocios>
  alAvanzar?: (hechos: ResultadoDeNegocio[]) => void
  /** Se pregunta antes de cada tanda. */
  seguir?: () => boolean
  /** Entre una tanda y la siguiente, para no pasar el ritmo que acepta el proveedor de correo. */
  pausaMs?: number
  porTanda?: number
}): Promise<ResultadoDeNegocio[]> {
  const hechos: ResultadoDeNegocio[] = []
  let corte: { error: string; estado: ResultadoDeNegocio['estado'] } | null = null
  for (const [i, tanda] of enTandas(e.ids, e.porTanda).entries()) {
    if (!corte && e.seguir && !e.seguir()) corte = { error: LO_DETUVISTE, estado: 'fallo' }
    if (corte) {
      const { error, estado } = corte
      hechos.push(...tanda.map((id) => noSalio(id, error, estado)))
      continue
    }
    if (i > 0 && e.pausaMs) await new Promise((r) => setTimeout(r, e.pausaMs))
    try {
      const r = await e.enviar(tanda)
      const porId = new Map(r.resultados.map((x) => [x.businessId, x]))
      hechos.push(...tanda.map((id) => porId.get(id) ?? noSalio(id, SE_CORTO)))
      const tope = r.resultados.find((x) => x.estado === 'tope')
      if (tope) corte = { error: tope.error ?? 'Se llegó al tope de correos del día', estado: 'tope' }
    } catch (err) {
      const motivo = motivoDe(err)
      hechos.push(...tanda.map((id) => noSalio(id, motivo)))
      corte = { error: NO_SE_LLEGO, estado: 'fallo' }
    }
    e.alAvanzar?.([...hechos])
  }
  return hechos
}

// ── Cómo salió ──────────────────────────────────────────────────────────────

/** Ya está: salió ahora, o ese mismo correo ya le había salido hace unos minutos. */
export const salio = (r: Pick<ResultadoDeNegocio, 'estado'>) => r.estado === 'enviado' || r.estado === 'simulado' || r.estado === 'repetido'

/** Vale la pena volver a intentarlo. Que no tenga email o que ya no esté en la lista no se arregla insistiendo. */
export const seReintenta = (r: Pick<ResultadoDeNegocio, 'estado'>) => r.estado === 'fallo' || r.estado === 'tope'

export function resumenDe(resultados: ResultadoDeNegocio[]): { salieron: number; total: number; titulo: string } {
  const total = resultados.length
  const salieron = resultados.filter(salio).length
  const titulo = salieron === total
    ? (total === 1 ? 'El correo salió.' : `Salieron los ${total} correos.`)
    : salieron === 0
      ? (total === 1 ? 'El correo no salió.' : 'No salió ningún correo.')
      : `${salieron === 1 ? 'Salió 1 correo' : `Salieron ${salieron} correos`} de ${total}.`
  return { salieron, total, titulo }
}

/**
 * Lo que se dice al cerrar el cuadro cuando no quedó nada por mandar. Lo que ya había salido hace unos minutos no se
 * cuenta como mandado ahora: si era todo eso, se avisa que no se repitió.
 */
export function avisoDe(resultados: ResultadoDeNegocio[], aQuien?: string): { texto: string; tono: 'green' | 'amber' } {
  const nuevos = resultados.filter((r) => r.estado === 'enviado' || r.estado === 'simulado')
  const repetidos = resultados.filter((r) => r.estado === 'repetido').length
  const dePrueba = nuevos.some((r) => r.estado === 'simulado') ? ' En este entorno no salen de verdad.' : ''
  const yaLoTenian = repetidos === 1 ? 'ya le había salido hace unos minutos' : 'ya les había salido hace unos minutos'
  if (nuevos.length === 0) return { texto: `Ese mismo correo ${yaLoTenian}: no se mandó de nuevo.`, tono: 'amber' }
  const salieron = nuevos.length === 1
    ? (aQuien ? `Le escribiste a ${aQuien}${nuevos[0].to ? ` (${nuevos[0].to})` : ''}.` : 'Salió 1 correo.')
    : `Salieron ${nuevos.length} correos, uno para cada negocio.`
  const resto = repetidos > 0 ? ` A ${repetidos === 1 ? '1 negocio' : `${repetidos} negocios`} ${yaLoTenian} y no se repitió.` : ''
  return { texto: salieron + resto + dePrueba, tono: 'green' }
}
