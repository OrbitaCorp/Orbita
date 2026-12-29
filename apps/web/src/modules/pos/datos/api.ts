import { authedFetch } from '@/lib/auth/authClient'
import { mensajeDeError } from '@/lib/api'
import type { Promo } from './promos'
import type { Base, Caja, Cliente, ConfigPos, Cuenta, Operacion, Resultado, VentasDelDia } from './tipos'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'
const ESPERA_MS = 20_000

/** `status` 0: no hubo respuesta (sin internet, o tardó demasiado). */
export class PosApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
  /** No es culpa de lo que se mandó: más tarde puede andar. */
  get pasajero() { return this.status === 0 || this.status === 429 || this.status >= 500 }
}

export const SIN_INTERNET = 'Para esto hace falta internet. Probá de nuevo cuando vuelva.'

async function llamar<T>(ruta: string, method = 'GET', cuerpo?: unknown): Promise<T> {
  const corte = new AbortController()
  const reloj = setTimeout(() => corte.abort(), ESPERA_MS)
  try {
    const res = await authedFetch(`${API_BASE}/pos${ruta}`, { method, signal: corte.signal, ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }) })
    const json = res.headers.get('content-type')?.includes('application/json') ? await res.json() : null
    if (!res.ok) throw new PosApiError(res.status, mensajeDeError(res.status, json))
    return json as T
  } catch (e) {
    throw e instanceof PosApiError ? e : new PosApiError(0, SIN_INTERNET)
  } finally {
    clearTimeout(reloj)
  }
}

export interface DatosProducto { nombre: string; precio: number; costo: number | null; codigo: string | null; categoria: string | null; stockMin: number; stock?: number | null }

export const posApi = {
  arranque: () => llamar<Base>('/arranque'),
  sincronizar: (operaciones: Operacion[]) => llamar<{ resultados: Resultado[] }>('/sincronizar', 'POST', { operaciones }),
  ventas: (fecha: string, pagina: number) => llamar<VentasDelDia>(`/ventas?fecha=${fecha}&pagina=${pagina}`),
  anular: (id: string) => llamar<{ id: string }>(`/ventas/${id}/anular`, 'POST'),
  cierres: () => llamar<Caja[]>('/cajas'),
  cuenta: (clienteId: string) => llamar<Cuenta>(`/clientes/${clienteId}`),
  cambiarCliente: (id: string, d: { nombre: string; telefono: string | null; limite: number | null }) => llamar<Cliente>(`/clientes/${id}`, 'PUT', d),
  crearProducto: (d: DatosProducto) => llamar<{ id: string }>('/productos', 'POST', d),
  cambiarProducto: (id: string, d: DatosProducto) => llamar<{ id: string }>(`/productos/${id}`, 'PUT', d),
  ajustarStock: (id: string, d: { accion: 'sumar' | 'contar' | 'dejar'; cantidad?: number }) => llamar<{ stock: number | null }>(`/productos/${id}/stock`, 'POST', d),
  borrarProducto: (id: string) => llamar<{ id: string }>(`/productos/${id}`, 'DELETE'),
  crearPromo: (d: Omit<Promo, 'id'>) => llamar<{ id: string }>('/promos', 'POST', d),
  cambiarPromo: (id: string, d: Omit<Promo, 'id'>) => llamar<{ id: string }>(`/promos/${id}`, 'PUT', d),
  borrarPromo: (id: string) => llamar<{ id: string }>(`/promos/${id}`, 'DELETE'),
  guardarNegocio: (d: { nombre: string; direccion: string | null; telefono: string | null }) => llamar<{ ok: true }>('/negocio', 'PUT', d),
  guardarConfig: (d: ConfigPos & { subrubros: string[] }) => llamar<ConfigPos>('/config', 'PUT', d),
}
export type PosApi = typeof posApi
