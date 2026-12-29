import { authedFetch } from '@/lib/auth/authClient'
import { mensajeDeError } from '@/lib/api'
import type { Unidad } from './medida'
import type { Promo } from './promos'
import type { Base, Caja, Cliente, ConfigPos, Cuenta, Documento, Operacion, PorMedio, Resultado, VentasDelDia } from './tipos'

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

export interface DatosProducto { nombre: string; precio: number; costo: number | null; codigo: string | null; categoria: string | null; unidad?: Unidad | null; stockMin: number; stock?: number | null
  /** Sin esto, lo de cada función queda como estaba. */
  extra?: { mayor: number | null; docena: number | null; bultoUnidades: number | null; bultoPrecio: number | null; envase: number | null; pideSerie: boolean; sueltoId: string | null; sueltoTrae: number | null }
  variantes?: VarianteNueva[]
  /** El precio y el costo van a todos los talles y colores. */
  todos?: boolean
}
export interface VarianteNueva { talle: string | null; color: string | null; stock: number | null }
export interface Merma { id: string; fecha: string; quien: string | null; motivo: string; cantidad: number; unidad: Unidad | null; nombre: string; costo: number }
export interface Vencimiento { id: string; varianteId: string; nombre: string; unidad: Unidad | null; vence: string; queda: number }
export interface Entrada {
  id: string; fecha: string; nombre: string | null; proveedor: string | null; comprobante: string | null; quien: string | null; total: number; pagado: number; kilos: number | null
  renglones: { varianteId: string; nombre: string; unidad: Unidad | null; cantidad: number; costo: number; vence?: string | null }[]
}
export interface Entradas { entradas: Entrada[]; proveedores: { id: string; nombre: string; debe: number }[] }
export interface CompraNueva { proveedor: string | null; comprobante: string | null; fecha: string; pagada: boolean; renglones: { varianteId: string; cantidad: number; costo: number; precio: number | null; vence: string | null }[] }
export interface DesposteNuevo { nombre: string; kilos: number; costo: number; fecha: string; cortes: { varianteId: string; cantidad: number }[] }
export interface Reporte {
  desde: string; hasta: string; ventas: number; total: number; devuelto: number; promedio: number
  /** null: ningún producto vendido tiene el costo cargado. */
  ganancia: number | null
  sinCosto: number; merma: number
  dias: { dia: string; ventas: number; total: number }[]
  medios: PorMedio[]
  vendedores: { nombre: string; ventas: number; total: number }[]
  categorias: { nombre: string; total: number }[]
  productos: { id: string | null; nombre: string; detalle: string | null; categoria: string | null; unidad: Unidad | null; cantidad: number; total: number; ganancia: number | null }[]
}

export const posApi = {
  arranque: (puesto = '') => llamar<Base>(`/arranque${puesto ? `?puesto=${encodeURIComponent(puesto)}` : ''}`),
  sincronizar: (operaciones: Operacion[]) => llamar<{ resultados: Resultado[] }>('/sincronizar', 'POST', { operaciones }),
  ventas: (fecha: string, pagina: number, buscar = '') => llamar<VentasDelDia>(`/ventas?fecha=${fecha}&pagina=${pagina}${buscar ? `&buscar=${encodeURIComponent(buscar)}` : ''}`),
  anular: (id: string, puesto = '') => llamar<{ id: string }>(`/ventas/${id}/anular`, 'POST', { puesto }),
  documentos: () => llamar<Documento[]>('/documentos'),
  reporte: (desde: string, hasta: string) => llamar<Reporte>(`/reportes?desde=${desde}&hasta=${hasta}`),
  cierres: () => llamar<Caja[]>('/cajas'),
  cuenta: (clienteId: string) => llamar<Cuenta>(`/clientes/${clienteId}`),
  cambiarCliente: (id: string, d: { nombre: string; telefono: string | null; limite: number | null }) => llamar<Cliente>(`/clientes/${id}`, 'PUT', d),
  crearProducto: (d: DatosProducto) => llamar<{ id: string }>('/productos', 'POST', d),
  cambiarProducto: (id: string, d: DatosProducto) => llamar<{ id: string }>(`/productos/${id}`, 'PUT', d),
  ajustarStock: (id: string, d: { accion: 'sumar' | 'contar' | 'dejar'; cantidad?: number }) => llamar<{ stock: number | null }>(`/productos/${id}/stock`, 'POST', d),
  agregarVariantes: (productoId: string, variantes: VarianteNueva[]) => llamar<{ productoId: string }>(`/productos/${productoId}/variantes`, 'POST', { variantes }),
  cambiarPrecios: (precios: { id: string; precio: number }[]) => llamar<{ cambiados: number }>('/precios', 'POST', { precios }),
  ponerCodigos: (ids: string[]) => llamar<{ puestos: number }>('/codigos', 'POST', { ids }),
  abrirBolsa: (id: string, cantidad: number) => llamar<{ id: string }>(`/productos/${id}/abrir`, 'POST', { cantidad }),
  merma: () => llamar<Merma[]>('/merma'),
  anotarMerma: (d: { varianteId: string; cantidad: number; motivo: string }) => llamar<{ id: string }>('/merma', 'POST', d),
  vencimientos: () => llamar<Vencimiento[]>('/vencimientos'),
  anotarVencimiento: (d: { varianteId: string; vence: string; cantidad: number }) => llamar<{ id: string }>('/vencimientos', 'POST', d),
  tirarVencido: (id: string) => llamar<{ id: string }>(`/vencimientos/${id}/tirar`, 'POST'),
  sacarVencimiento: (id: string) => llamar<{ id: string }>(`/vencimientos/${id}`, 'DELETE'),
  compras: () => llamar<Entradas>('/compras'),
  comprar: (d: CompraNueva) => llamar<{ id: string; total: number }>('/compras', 'POST', d),
  pagarCompra: (id: string, monto: number) => llamar<{ id: string }>(`/compras/${id}/pagar`, 'POST', { monto }),
  despostes: () => llamar<Entradas>('/despostes'),
  despostar: (d: DesposteNuevo) => llamar<{ id: string }>('/despostes', 'POST', d),
  borrarEntrada: (id: string) => llamar<{ id: string }>(`/entradas/${id}`, 'DELETE'),
  borrarProducto: (id: string) => llamar<{ id: string }>(`/productos/${id}`, 'DELETE'),
  crearPromo: (d: Omit<Promo, 'id'>) => llamar<{ id: string }>('/promos', 'POST', d),
  cambiarPromo: (id: string, d: Omit<Promo, 'id'>) => llamar<{ id: string }>(`/promos/${id}`, 'PUT', d),
  borrarPromo: (id: string) => llamar<{ id: string }>(`/promos/${id}`, 'DELETE'),
  guardarNegocio: (d: { nombre: string; direccion: string | null; telefono: string | null }) => llamar<{ ok: true }>('/negocio', 'PUT', d),
  guardarConfig: (d: ConfigPos & { subrubros: string[] }) => llamar<ConfigPos>('/config', 'PUT', d),
}
export type PosApi = typeof posApi
