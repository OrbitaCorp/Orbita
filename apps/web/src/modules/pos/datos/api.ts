import { authedFetch } from '@/lib/auth/authClient'
import { mensajeDeError } from '@/lib/api'
import type { Aviso } from './avisos'
import type { Cupon } from './cupones'
import type { Unidad } from './medida'
import type { Promo } from './promos'
import type { Base, Caja, Cliente, ConfigPos, Cuenta, Documento, Operacion, PorMedio, Resultado, Sucursal, VentasDelDia, Proveedor, Metodo } from './tipos'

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

/** En qué sucursal está este dispositivo: va en cada pedido. '' es la principal. */
let sucursal = ''
export const ponerSucursal = (s: string) => { sucursal = s }

async function llamar<T>(ruta: string, method = 'GET', cuerpo?: unknown, raiz = '/pos'): Promise<T> {
  const corte = new AbortController()
  const archivo = cuerpo instanceof FormData
  const reloj = setTimeout(() => corte.abort(), archivo ? 60_000 : ESPERA_MS)
  try {
    const res = await authedFetch(`${API_BASE}${raiz}${ruta}`, { method, signal: corte.signal, ...(sucursal && { headers: { 'x-pos-sucursal': sucursal } }), ...(cuerpo === undefined ? {} : { body: archivo ? cuerpo : JSON.stringify(cuerpo) }) })
    const json = res.headers.get('content-type')?.includes('application/json') ? await res.json() : null
    if (!res.ok) throw new PosApiError(res.status, mensajeDeError(res.status, json))
    return json as T
  } catch (e) {
    throw e instanceof PosApiError ? e : new PosApiError(0, SIN_INTERNET)
  } finally {
    clearTimeout(reloj)
  }
}

/** Un correo que esta persona puede recibir. */
export interface MiAviso { id: Aviso; prendido: boolean }
export interface DatosProducto { nombre: string; marca?: string | null; precio: number; costo: number | null; codigo: string | null; categoria: string | null; unidad?: Unidad | null; stockMin: number; stock?: number | null
  /** Sin esto, lo de cada función queda como estaba. */
  extra?: { mayor: number | null; docena: number | null; bultoUnidades: number | null; bultoPrecio: number | null; envase: number | null; pideSerie: boolean; sueltoId: string | null; sueltoTrae: number | null }
  variantes?: VarianteNueva[]
  /** El precio y el costo van a todos los talles y colores. */
  todos?: boolean
}
/** Lo que se puede pedir: el QR en la pantalla, o una tarjeta en el posnet. */
export type MedioCobro = 'QR' | 'DEBIT_CARD' | 'CREDIT_CARD'
/** `medio`: con qué se pagó de verdad. `imagen`: el QR, mientras se espera. `enPosnet`: ya se ve en el aparato. `aprobado`: el banco dijo que sí y falta que quede firme. `devolviendo`: falta terminarlo en el posnet. `dudoso`: se cortó al pedirlo y no se sabe si llegó al posnet. */
export interface CobroDeCaja { id: string; proveedor: Proveedor; monto: number; medio: MedioCobro; enPosnet: boolean; aprobado: boolean; devolviendo: boolean; dudoso?: boolean; motivo: string | null; estado: 'PENDIENTE' | 'PAGADO' | 'CANCELADO' | 'VENCIDO' | 'DEVUELTO'; vence: string; imagen: string | null }
export interface PagoSuelto { id: string; proveedor: Proveedor; monto: number; medio: MedioCobro; pagadoEn: string | null }
export interface Posnet { id: string; nombre: string; /** Está en una sucursal y caja de Mercado Pago. */ vinculado: boolean; puestos: string[] }
export interface EstadoQr { conectada: boolean; cuenta: string | null; sucursal: string | null; sucursales: { id: string; nombre: string; direccion: string | null }[] }
/** `terminales`: el número de cada caja. */
export interface EstadoPayway { disponible: boolean; conectada: boolean; cuit: string | null; terminales: Record<string, string> }
/** El cierre de lote del posnet de esta caja. FALTA: cobró y todavía no se pidió. CERRANDO: espera al posnet. */
export interface LoteDePayway { estado: 'AL_DIA' | 'FALTA' | 'CERRANDO' | 'FALLO'; desde: string | null }
/** `puntos`: el ID del punto de venta de Nave de cada caja. */
export interface EstadoNave { disponible: boolean; puntos: Record<string, string> }
/** `cuenta` sin `conectada`: se desconectó del lado de Clover. */
export interface EstadoClover { disponible: boolean; conectada: boolean; cuenta: string | null; posnets: Record<string, string> }
export interface AparatoClover { serie: string; nombre: string; puestos: string[] }
export interface VarianteNueva { talle: string | null; color: string | null; stock: number | null }
export interface Merma { id: string; fecha: string; quien: string | null; motivo: string; cantidad: number; unidad: Unidad | null; nombre: string; costo: number }
export interface Vencimiento { id: string; varianteId: string; nombre: string; unidad: Unidad | null; vence: string; queda: number }
export interface Entrada {
  id: string; fecha: string; nombre: string | null; proveedor: string | null; comprobante: string | null; quien: string | null; total: number; pagado: number; kilos: number | null
  /** Lo que se le devolvió al proveedor, y dónde entró la mercadería. */
  devuelto?: number; sucursal?: string
  renglones: { varianteId: string; nombre: string; unidad: Unidad | null; cantidad: number; costo: number; vence?: string | null; devuelta?: number }[]
}
export interface Entradas { entradas: Entrada[]; proveedores: { id: string; nombre: string; debe: number }[] }
export interface CompraNueva { proveedor: string | null; comprobante: string | null; fecha: string; pagada: boolean; renglones: { varianteId: string; cantidad: number; costo: number; precio: number | null; vence: string | null }[] }
export interface DesposteNuevo { nombre: string; kilos: number; costo: number; fecha: string; cortes: { varianteId: string; cantidad: number }[] }
/** A quién se le compra. `debe`: lo que falta pagarle de todas sus compras. */
export interface ProveedorDeCompras { id: string; nombre: string; contacto: string | null; telefono: string | null; email: string | null; compras: number; total: number; debe: number; ultima: string | null }
export interface Gasto { id: string; fecha: string; categoria: string; detalle: string | null; monto: number; quien: string | null }
export interface Gastos { total: number; porCategoria: { nombre: string; total: number }[]; gastos: Gasto[] }
export interface MovimientoDeStock { id: string; fecha: string; motivo: string | null; cantidad: number; quien: string | null }
/** Una fila de la planilla de productos. Lo que falta queda como estaba. */
export interface FilaProducto { nombre: string; precio?: number | null; costo?: number | null; codigo?: string | null; categoria?: string | null; marca?: string | null; unidad?: Unidad | null; stock?: number | null; stockMin?: number | null }
export interface Importado { creados: number; actualizados: number; errores: { fila: number; motivo: string }[] }
/** `cajasAbiertas`, `productos` y `costo`: qué hay ahí ahora. */
export interface SucursalConStock extends Sucursal { cajasAbiertas: number; productos: number; costo: number }
export interface Pase { id: string; fecha: string; desde: string; hasta: string; nota: string | null; quien: string | null; deshecho: string | null; renglones: { varianteId: string; nombre: string; unidad: Unidad | null; cantidad: number }[] }
export interface CierreDeCaja { id: string; puesto?: string; sucursal?: string; abiertaEn: string; cerradaEn: string | null; quien: string | null; ventas: number; total: number; esperado: number; contado: number | null; diferencia: number | null }
export interface ReporteDeStock {
  productos: number; costo: number; venta: number; sinCosto: number
  categorias: { nombre: string; costo: number; venta: number }[]
  /** Lo que hay y no se vendió en esos días. */
  quietos: { id: string; nombre: string; detalle: string | null; categoria: string | null; unidad: Unidad | null; cantidad: number; costo: number | null; venta: number }[]
}
export interface Reporte {
  desde: string; hasta: string; ventas: number; total: number; devuelto: number; promedio: number
  /** null: ningún producto vendido tiene el costo cargado. */
  ganancia: number | null
  sinCosto: number; merma: number
  /** Lo que cuesta tener abierto, y lo que se compró para vender (que no se resta: ya está en el costo de lo vendido). */
  gastos: number; porGasto: { nombre: string; total: number }[]; compras: number; fiado: number
  dias: { dia: string; ventas: number; total: number }[]
  /** Opcional: una API anterior no la manda. */
  horas?: { hora: number; total: number }[]
  medios: PorMedio[]
  vendedores: { nombre: string; ventas: number; total: number }[]
  categorias: { nombre: string; total: number }[]
  marcas: { nombre: string; total: number }[]
  clientes: { id: string; nombre: string; ventas: number; total: number; fiado: number }[]
  sucursales: { nombre: string; ventas: number; total: number }[]
  /** `debe`: lo que falta pagar de las compras de esos días. */
  proveedores: { nombre: string; compras: number; total: number; debe: number }[]
  productos: { id: string | null; nombre: string; detalle: string | null; categoria: string | null; marca: string | null; unidad: Unidad | null; cantidad: number; total: number; ganancia: number | null }[]
}

const periodo = (desde: string, hasta: string, sucursal: string) => `desde=${desde}&hasta=${hasta}${sucursal ? `&sucursal=${sucursal}` : ''}`

export const posApi = {
  arranque: (puesto = '') => llamar<Base>(`/arranque${puesto ? `?puesto=${encodeURIComponent(puesto)}` : ''}`),
  sincronizar: (operaciones: Operacion[]) => llamar<{ resultados: Resultado[] }>('/sincronizar', 'POST', { operaciones }),
  ventas: (fecha: string, pagina: number, buscar = '') => llamar<VentasDelDia>(`/ventas?fecha=${fecha}&pagina=${pagina}${buscar ? `&buscar=${encodeURIComponent(buscar)}` : ''}`),
  anular: (id: string, puesto = '') => llamar<{ id: string }>(`/ventas/${id}/anular`, 'POST', { puesto }),
  devolverParte: (id: string, d: { id: string; renglones: { itemId: string; cantidad: number }[]; monto: number; metodo: Metodo; repone: boolean; puesto: string }) => llamar<{ id: string }>(`/ventas/${id}/devolver`, 'POST', d),
  estadoQr: () => llamar<EstadoQr>('/mercadopago'),
  elegirSucursalQr: (id: string) => llamar<{ ok: true }>('/mercadopago/sucursal', 'PUT', { id }),
  crearSucursalQr: (d: { calle: string; numero: string; ciudad: string; provincia: string }) => llamar<{ ok: true }>('/mercadopago/sucursal', 'POST', d),
  posnets: () => llamar<Posnet[]>('/mercadopago/posnets'),
  elegirPosnet: (puesto: string, posnet: string | null) => llamar<{ ok: true; reiniciar: boolean }>('/mercadopago/posnets', 'PUT', { puesto, posnet }),
  estadoPayway: () => llamar<EstadoPayway>('/payway'),
  conectarPayway: (d: { cuit: string; clavePublica: string; claveSecreta: string }) => llamar<EstadoPayway>('/payway', 'PUT', d),
  desconectarPayway: () => llamar<EstadoPayway>('/payway', 'DELETE'),
  elegirTerminal: (puesto: string, terminal: string | null) => llamar<EstadoPayway>('/payway/terminal', 'PUT', { puesto, terminal }),
  lotePayway: (puesto: string) => llamar<LoteDePayway>(`/payway/lote${puesto ? `?puesto=${encodeURIComponent(puesto)}` : ''}`),
  /** `aMano`: ya lo cerraron en el aparato. */
  cerrarLotePayway: (puesto: string, aMano = false) => llamar<LoteDePayway>('/payway/lote', 'POST', { puesto, aMano }),
  estadoNave: () => llamar<EstadoNave>('/nave'),
  elegirPunto: (puesto: string, punto: string | null) => llamar<EstadoNave>('/nave/punto', 'PUT', { puesto, punto }),
  estadoClover: () => llamar<EstadoClover>('/clover'),
  empezarClover: () => llamar<{ ir: string }>('/clover/conectar'),
  terminarClover: (d: { vinculo: string; comercio: string; code: string }) => llamar<EstadoClover>('/clover', 'POST', d),
  desconectarClover: () => llamar<EstadoClover>('/clover', 'DELETE'),
  aparatosClover: () => llamar<AparatoClover[]>('/clover/posnets'),
  elegirAparato: (puesto: string, posnet: string | null) => llamar<EstadoClover>('/clover/posnets', 'PUT', { puesto, posnet }),
  crearCobro: (d: { id: string; monto: number; medio: MedioCobro; proveedor: Proveedor; puesto: string; cuotas?: number }) => llamar<CobroDeCaja>('/cobros', 'POST', d),
  verCobro: (id: string) => llamar<CobroDeCaja>(`/cobros/${id}`),
  cancelarCobro: (id: string) => llamar<CobroDeCaja>(`/cobros/${id}/cancelar`, 'POST'),
  devolverCobro: (id: string) => llamar<CobroDeCaja>(`/cobros/${id}/devolver`, 'POST'),
  pagosSueltos: (puesto = '') => llamar<PagoSuelto[]>(`/cobros/sueltos${puesto ? `?puesto=${encodeURIComponent(puesto)}` : ''}`),
  documentos: () => llamar<Documento[]>('/documentos'),
  reporte: (desde: string, hasta: string, de = '') => llamar<Reporte>(`/reportes?${periodo(desde, hasta, de)}`),
  reporteDeCajas: (desde: string, hasta: string, de = '') => llamar<CierreDeCaja[]>(`/reportes/cajas?${periodo(desde, hasta, de)}`),
  reporteDeStock: (desde: string, hasta: string, de = '') => llamar<ReporteDeStock>(`/reportes/stock?${periodo(desde, hasta, de)}`),
  cierres: () => llamar<Caja[]>('/cajas'),
  cuenta: (clienteId: string) => llamar<Cuenta>(`/clientes/${clienteId}`),
  cambiarCliente: (id: string, d: { nombre: string; telefono: string | null; limite: number | null }) => llamar<Cliente>(`/clientes/${id}`, 'PUT', d),
  crearProducto: (d: DatosProducto) => llamar<{ id: string }>('/productos', 'POST', d),
  cambiarProducto: (id: string, d: DatosProducto) => llamar<{ id: string }>(`/productos/${id}`, 'PUT', d),
  importarProductos: (filas: FilaProducto[]) => llamar<Importado>('/productos/importar', 'POST', { filas }),
  ponerFoto: (id: string, foto: File) => { const d = new FormData(); d.append('file', foto); return llamar<{ foto: string }>(`/productos/${id}/foto`, 'POST', d) },
  quitarFoto: (id: string) => llamar<{ foto: null }>(`/productos/${id}/foto`, 'DELETE'),
  enCadaSucursal: (id: string) => llamar<{ id: string; nombre: string; stock: number | null }[]>(`/productos/${id}/sucursales`),
  ajustarStock: (id: string, d: { accion: 'sumar' | 'contar' | 'dejar'; cantidad?: number }) => llamar<{ stock: number | null }>(`/productos/${id}/stock`, 'POST', d),
  agregarVariantes: (productoId: string, variantes: VarianteNueva[]) => llamar<{ productoId: string }>(`/productos/${productoId}/variantes`, 'POST', { variantes }),
  cambiarPrecios: (precios: { id: string; precio: number; costo?: number }[]) => llamar<{ cambiados: number }>('/precios', 'POST', { precios }),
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
  devolverCompra: (id: string, d: { renglones: { varianteId: string; cantidad: number }[]; reembolso: boolean }) => llamar<{ id: string }>(`/compras/${id}/devolver`, 'POST', d),
  despostes: () => llamar<Entradas>('/despostes'),
  despostar: (d: DesposteNuevo) => llamar<{ id: string }>('/despostes', 'POST', d),
  borrarEntrada: (id: string) => llamar<{ id: string }>(`/entradas/${id}`, 'DELETE'),
  movimientos: (id: string) => llamar<MovimientoDeStock[]>(`/productos/${id}/movimientos`),
  proveedores: () => llamar<ProveedorDeCompras[]>('/proveedores'),
  guardarProveedor: (id: string | null, d: { nombre: string; contacto: string; telefono: string; email: string }) => llamar<{ id: string }>(`/proveedores${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', { nombre: d.nombre.trim(), contacto: d.contacto.trim() || null, telefono: d.telefono.trim() || null, email: d.email.trim() || null }),
  borrarProveedor: (id: string) => llamar<{ id: string }>(`/proveedores/${id}`, 'DELETE'),
  comprasDe: (id: string) => llamar<Entrada[]>(`/proveedores/${id}/compras`),
  pagarProveedor: (id: string, monto: number) => llamar<{ id: string }>(`/proveedores/${id}/pagar`, 'POST', { monto }),
  gastos: (desde: string, hasta: string) => llamar<Gastos>(`/gastos?desde=${desde}&hasta=${hasta}`),
  guardarGasto: (id: string | null, d: { fecha: string; categoria: string; detalle: string | null; monto: number }) => llamar<{ id: string }>(`/gastos${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', d),
  borrarGasto: (id: string) => llamar<{ id: string }>(`/gastos/${id}`, 'DELETE'),
  borrarProducto: (id: string) => llamar<{ id: string }>(`/productos/${id}`, 'DELETE'),
  crearPromo: (d: Omit<Promo, 'id'>) => llamar<{ id: string }>('/promos', 'POST', d),
  cambiarPromo: (id: string, d: Omit<Promo, 'id'>) => llamar<{ id: string }>(`/promos/${id}`, 'PUT', d),
  borrarPromo: (id: string) => llamar<{ id: string }>(`/promos/${id}`, 'DELETE'),
  guardarCupon: (id: string | null, d: Omit<Cupon, 'id' | 'usos'>) => llamar<{ id: string }>(`/cupones${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', d),
  borrarCupon: (id: string) => llamar<{ id: string }>(`/cupones/${id}`, 'DELETE'),
  sucursales: () => llamar<SucursalConStock[]>('/sucursales'),
  guardarSucursal: (id: string | null, d: { nombre: string; direccion: string | null; deposito: boolean }) => llamar<{ id: string }>(`/sucursales${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', d),
  cerrarSucursal: (id: string) => llamar<{ id: string }>(`/sucursales/${id}`, 'DELETE'),
  stockDe: (id: string) => llamar<{ varianteId: string; stock: number }[]>(`/sucursales/${id}/stock`),
  pases: () => llamar<Pase[]>('/pases'),
  pasar: (d: { desde: string; hasta: string; nota: string | null; renglones: { varianteId: string; cantidad: number }[] }) => llamar<{ id: string }>('/pases', 'POST', d),
  deshacerPase: (id: string) => llamar<{ id: string }>(`/pases/${id}/deshacer`, 'POST'),
  guardarNegocio: (d: { nombre: string; direccion: string | null; telefono: string | null }) => llamar<{ ok: true }>('/negocio', 'PUT', d),
  misAvisos: () => llamar<MiAviso[]>('/mis-avisos'),
  elegirAvisos: (apagados: Aviso[]) => llamar<MiAviso[]>('/mis-avisos', 'PUT', { apagados }),
  guardarConfig: (d: ConfigPos & { subrubros: string[] }) => llamar<ConfigPos>('/config', 'PUT', d),
}
export type PosApi = typeof posApi
