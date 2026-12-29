// Lo que la caja sabe y lo que hace. El contrato de la API: apps/api/src/pos (README.md y dominio/operaciones.ts).

import type { Promo, PromoHecha } from './promos'
import type { Modulo, Vista } from './subrubros'

export type Metodo = 'CASH' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'TRANSFER' | 'QR'

export interface Producto {
  /** El id de la variante: es lo que se vende. */
  id: string
  productoId: string
  nombre: string
  detalle: string | null
  codigo: string | null
  precio: number
  costo: number | null
  categoriaId: string | null
  /** null: no se le lleva el stock. */
  stock: number | null
  stockMin: number
}
export interface Categoria { id: string; nombre: string }
export interface Cliente { id: string; nombre: string; telefono: string | null; limite: number | null; saldo: number; ultimo: string | null }
export interface PorMedio { metodo: Metodo; monto: number }
export interface MovimientoCaja { id: string; clase: 'INGRESO' | 'RETIRO'; monto: number; concepto: string; fecha: string; quien: string | null }
export interface Caja {
  id: string
  abiertaEn: string
  abiertaPor: string | null
  cerradaEn: string | null
  cerradaPor: string | null
  montoInicial: number
  contado: number | null
  diferencia: number | null
  nota: string | null
  ventas: { cantidad: number; total: number; fiado: number; anuladas: number }
  porMedio: PorMedio[]
  efectivoVentas: number
  efectivoFiado: number
  devueltoEfectivo: number
  ingresos: number
  retiros: number
  /** El efectivo que tendría que haber en el cajón. */
  esperado: number
  movimientos: MovimientoCaja[]
}
export interface Negocio { nombre: string; razonSocial: string | null; cuit: string | null; direccion: string | null; telefono: string | null; subrubros: string[] }
export interface ConfigPos {
  anchoTicket: number; leyendaTicket: string | null
  /** Sin esto (lo que quedó guardado en un navegador antes de que existieran): valen las del subrubro. */
  modulos?: Modulo[]
  /** null o ausente: la típica del subrubro. */
  vista?: Vista | null
}

/** Todo lo que hace falta para vender: se guarda en el navegador y con eso sigue sin internet. */
export interface Base {
  servidor: string
  negocio: Negocio
  permisos: { gestiona: boolean }
  config: ConfigPos
  productos: Producto[]
  categorias: Categoria[]
  masVendidos: string[]
  clientes: Cliente[]
  caja: Caja | null
  /** Sin esto (guardado en el navegador antes de que existieran): ninguna. */
  promos?: Promo[]
}

// ─── Lo que hace la caja ───

export interface RenglonVendido { varianteId: string | null; nombre: string; detalle: string | null; cantidad: number; precio: number; /** Lo que le descontaron las promociones. */ promo?: number }

interface OpBase { id: string; fecha: string; miembroId: string | null; sinConexion: boolean }
export interface OpVenta extends OpBase { tipo: 'venta'; cajaId: string | null; clienteId: string | null; renglones: RenglonVendido[]; promos?: PromoHecha[]; descuento: number; pagos: PorMedio[]; fiado: number; recibido: number | null }
export interface OpAbrirCaja extends OpBase { tipo: 'abrir_caja'; montoInicial: number }
export interface OpCerrarCaja extends OpBase { tipo: 'cerrar_caja'; cajaId: string; contado: number; nota: string | null }
export interface OpMovimiento extends OpBase { tipo: 'movimiento'; cajaId: string | null; clase: 'INGRESO' | 'RETIRO'; monto: number; concepto: string }
export interface OpCobroFiado extends OpBase { tipo: 'cobro_fiado'; cajaId: string | null; clienteId: string; monto: number; metodo: Metodo; nota: string | null }
export interface OpCliente extends OpBase { tipo: 'cliente'; nombre: string; telefono: string | null }
export type Operacion = OpVenta | OpAbrirCaja | OpCerrarCaja | OpMovimiento | OpCobroFiado | OpCliente
type SinComunes<T> = T extends Operacion ? Omit<T, 'fecha' | 'miembroId' | 'sinConexion'> : never
/** Lo que decide cada pantalla; la fecha, quién y si había internet los pone usePos. */
export type OperacionNueva = SinComunes<Operacion>

export interface Resultado { id: string | null; estado: 'ok' | 'rechazada' | 'reintentar'; motivo?: string; numero?: number; cajaId?: string | null; avisos?: string[] }

/** Una operación guardada en el navegador que todavía no llegó. */
export interface EnCola {
  seq: number
  negocioId: string
  op: Operacion
  intentos: number
  /** Por qué no se pudo guardar: deja de mandarse sola y alguien la tiene que mirar. */
  problema: string | null
}

/** Una venta ya hecha, como la devuelve la API. */
export interface Venta {
  id: string
  numero: number | null
  fecha: string
  quien: string | null
  sinConexion: boolean
  avisos: string[]
  cliente: { id: string; nombre: string } | null
  subtotal: number
  promos: PromoHecha[]
  /** El hecho a mano, sin las promociones. */
  descuento: number
  total: number
  fiado: number
  recibido: number | null
  renglones: RenglonVendido[]
  pagos: PorMedio[]
  anulada: { fecha: string; quien: string | null } | null
}
export interface VentasDelDia {
  fecha: string
  pagina: number
  paginas: number
  cantidad: number
  resumen: { ventas: number; total: number; fiado: number; porMedio: PorMedio[] }
  ventas: Venta[]
}
export interface Cuenta {
  cliente: Cliente
  movimientos: { id: string; tipo: 'CARGO' | 'PAGO' | 'ANULACION'; monto: number; metodo: Metodo | null; nota: string | null; fecha: string; quien: string | null; venta: { numero: number; detalle: string } | null }[]
}
/** Quién está en la caja. */
export interface Quien { miembroId: string; nombre: string; rol: string; negocioId: string; negocio: string; subrubros: string[] }
