// El cliente de la API de Alquileres (apps/api/src/alquileres): lo que no es
// una reserva. Hoy, lo que el alojamiento cobró por Airbnb, importado del
// archivo de ganancias. Las propiedades, las reservas, los bloqueos y el
// calendario de Airbnb siguen siendo del motor compartido (lib/reservasApi).
//
// Las rutas del panel (/alquileres/...) van con la sesión del panel
// (authedFetch), igual que lib/reservasApi. Los errores salen como
// ReservasApiError con el mensaje de la API, que ya viene en castellano y
// listo para mostrar ("Al archivo le falta la columna del monto…").
// Contrato: apps/api/src/alquileres/README.md.
import { authedFetch } from '@/lib/auth/authClient'
import { mensajeDeError } from '@/lib/api'
import { ReservasApiError, query } from '@/lib/reservasApi/cliente'
import type { ISO } from '@/lib/reservas/fechas'
import type { CambioRegistro, NuevaSerie, NuevoRegistro, Registro } from '../registros'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

/** Lo que el archivo trae, antes de guardar nada. */
export interface VistaPreviaApi {
  estadias: number
  /** La primera entrada y la última salida de lo leído. */
  desde: string | null
  hasta: string | null
  totales: { moneda: string; neto: number; estadias: number }[]
  /** Filas que no se pudieron leer, con el número de fila del archivo (el encabezado es la 1). */
  descartadas: { linea: number; motivo: string }[]
  /** Filas que no son de una estadía (transferencias al banco, o ajustes de estadías que no están importadas): no se importan. */
  otrasFilas: number
  /** Ajustes sueltos que se suman a estadías ya importadas (el archivo de otro período). */
  ajustes: number
  /** Cada aviso del archivo, con la propiedad que ya tiene unida si la tiene. */
  avisos: { nombre: string; estadias: number; recursoId: string | null }[]
}

export interface ImportadoApi { creadas: number; actualizadas: number; sinImportar: number }

export interface IngresoExternoApi {
  id: string
  recursoId: string
  canal: 'airbnb'
  codigo: string
  entrada: string
  salida: string
  noches: number
  huesped: string | null
  montoBruto: number
  comision: number
  limpieza: number
  montoNeto: number
  moneda: string
}

/**
 * De todo lo importado del negocio, no solo del rango pedido. `avisos`: de qué avisos de Airbnb es, cada uno
 * con su propiedad; no viene si la API es anterior (el front sale unos minutos antes).
 */
export interface ResumenDeGanancias { estadias: number; ultimaImportacion: string | null; hasta: string | null; avisos?: { nombre: string; recursoId: string; estadias: number }[] }

/** Una reserva que ya pasó, para contar visitas y faltas. */
export interface VisitaApi { id: string; falto: boolean; fecha: string; noches: number; clienteId: string | null; clienteNombre: string; clienteTelefono: string | null; clienteEmail: string | null }

export interface IngresosApi { filas: IngresoExternoApi[]; resumen: ResumenDeGanancias }

/** A qué propiedad corresponde un aviso del archivo; `null` es "no importarlo". */
export interface UnionDeAviso { nombre: string; recursoId: string | null }

async function delPanel<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await authedFetch(`${API_BASE}/alquileres${path}`, init)
  const esJson = res.headers.get('content-type')?.includes('application/json')
  const body = esJson ? await res.json().catch(() => null) : null
  if (!res.ok) throw new ReservasApiError(res.status, mensajeDeError(res.status, body))
  return body as T
}

const conCuerpo = (body: unknown, method = 'POST'): RequestInit => ({ method, body: JSON.stringify(body) })

/** La API manda `null` en lo que no tiene; el panel usa la ausencia. */
const sinNulos = (r: Registro): Registro => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null)) as unknown as Registro

export const alquileresPanel = {
  /** Las estadías importadas que tocan el rango (los dos días incluidos), y el resumen de todo. */
  ingresos: (desde: ISO, hasta: ISO) => delPanel<IngresosApi>(`/ingresos${query({ desde, hasta })}`),
  /** Lee el archivo y cuenta qué trae. No guarda nada. 400 con el motivo si no se entiende. */
  vistaPreviaDeAirbnb: (texto: string) => delPanel<VistaPreviaApi>('/ingresos/airbnb/vista-previa', conCuerpo({ texto })),
  /** Guarda. Tienen que venir todos los avisos del archivo, cada uno con su propiedad o con `null`. Todo o nada. */
  importarDeAirbnb: (texto: string, avisos: UnionDeAviso[]) => delPanel<ImportadoApi>('/ingresos/airbnb/importar', conCuerpo({ texto, avisos })),
  /** Borra todo lo importado de Airbnb. Las uniones de avisos se conservan. */
  borrarLoDeAirbnb: () => delPanel<{ ok: true; borradas: number }>('/ingresos/airbnb', { method: 'DELETE' }),
  /** Lo anotado en los módulos del subrubro: todo lo que sigue abierto y lo de los últimos meses. */
  registros: () => delPanel<{ data: Registro[] }>('/registros').then(r => r.data.map(sinNulos)),
  /** Quién vino y quién faltó en los últimos dos años. */
  visitas: () => delPanel<{ data: VisitaApi[] }>('/visitas').then(r => r.data),
  crearRegistro: (r: NuevoRegistro) => delPanel<Registro>('/registros', conCuerpo(r)).then(sinNulos),
  /** 409 si alguien lo cambió antes (`version`). */
  cambiarRegistro: (id: string, c: CambioRegistro & { version: number }) => delPanel<Registro>(`/registros/${encodeURIComponent(id)}`, conCuerpo(c, 'PATCH')).then(sinNulos),
  borrarRegistro: (id: string) => delPanel<{ ok: true }>(`/registros/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  /** La serie con una reserva por semana. 400 si no se pudo ninguna. */
  crearSerie: (s: NuevaSerie) => delPanel<Registro>('/series', conCuerpo(s)).then(sinNulos),
  terminarSerie: (id: string) => delPanel<Registro>(`/series/${encodeURIComponent(id)}/terminar`, { method: 'POST' }).then(sinNulos),
  /** Borra lo importado de un solo aviso y olvida su unión con la propiedad. 404 si de ese aviso ya no hay nada. */
  borrarAvisoDeAirbnb: (nombre: string) => delPanel<{ ok: true; borradas: number }>('/ingresos/airbnb/borrar-aviso', conCuerpo({ nombre })),
}
