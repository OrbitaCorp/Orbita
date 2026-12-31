// Lo que la caja sabe y lo que hace. El contrato de la API: apps/api/src/pos (README.md y dominio/operaciones.ts).

import type { FormatoBalanza } from './balanza'
import type { Cupon, CuponUsado } from './cupones'
import type { Medida, Unidad } from './medida'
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
  marca?: string | null
  foto?: string | null
  /** null o ausente: por unidad. 'KG' o 'M': el precio es del kilo o del metro, y el stock va en eso. */
  unidad?: Unidad | null
  /** null: no se le lleva el stock. */
  stock: number | null
  stockMin: number
  // Lo de cada función. Puede faltar en lo que quedó guardado en un navegador antes de que existieran.
  /** El precio de la lista mayorista. */
  mayor?: number | null
  /** Lo que valen las doce juntas. */
  docena?: number | null
  /** El cajón o la caja entera: cuántas trae y cuánto vale. */
  bulto?: { unidades: number; precio: number } | null
  /** Lo que se cobra si no trae el envase. */
  envase?: number | null
  pideSerie?: boolean
  /** A qué producto pasa al abrir la bolsa, y cuántos kilos (o unidades) trae. */
  suelto?: { id: string; trae: number } | null
}
export interface Categoria { id: string; nombre: string }
export interface Cliente { id: string; nombre: string; telefono: string | null; limite: number | null; saldo: number; ultimo: string | null }
export interface PorMedio { metodo: Metodo; monto: number }
export interface MovimientoCaja { id: string; clase: 'INGRESO' | 'RETIRO'; monto: number; concepto: string; fecha: string; quien: string | null }
export interface Caja {
  id: string
  /** Cuál de las cajas del local. '' o ausente: la principal. */
  puesto?: string
  /** El nombre de su sucursal. */
  sucursal?: string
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
  efectivoSenas?: number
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
  /** Las etiquetas de balanza que sabe leer. */
  balanza?: FormatoBalanza[]
  /** Los nombres de las otras cajas del local, además de la principal. */
  puestos?: string[]
  /** Los avisos que el dueño apagó para todos (datos/avisos.ts). */
  avisosApagados?: string[]
}

/** Lo que se le puede dar a un empleado de a una tarea. */
export type Tarea = 'descuentos' | 'devoluciones' | 'productos' | 'compras' | 'clientes' | 'reportes'
/** Un depósito guarda mercadería y no vende. */
export interface Sucursal { id: string; nombre: string; direccion: string | null; deposito: boolean; principal: boolean }

/** Todo lo que hace falta para vender: se guarda en el navegador y con eso sigue sin internet. */
export interface Base {
  servidor: string
  negocio: Negocio
  /** `gestiona` da todo. Las tareas faltan en lo que quedó guardado antes de que existieran: ahí vale solo `gestiona`. */
  permisos: { gestiona: boolean } & Partial<Record<Tarea, boolean>>
  config: ConfigPos
  productos: Producto[]
  categorias: Categoria[]
  masVendidos: string[]
  clientes: Cliente[]
  caja: Caja | null
  /** Sin esto (guardado en el navegador antes de que existieran): ninguna. */
  promos?: Promo[]
  cupones?: Cupon[]
  /** La de esta computadora, y todas las que hay. */
  sucursal?: string
  sucursales?: Sucursal[]
  /** Los encargos y presupuestos sin cobrar. */
  documentos?: Documento[]
  /** Las demás cajas abiertas del local. Solo para quien administra. */
  otrasCajas?: Caja[]
  /** Puede mostrar el QR de Mercado Pago con el importe. */
  qr?: boolean
  /** De quién son los posnet a los que esta caja les manda el importe. */
  posnets?: Proveedor[]
}

/** Con quién cobra la caja sola: el QR es de Mercado Pago; el posnet, de cualquiera. */
export type Proveedor = 'MERCADOPAGO' | 'PAYWAY' | 'NAVE' | 'CLOVER'

// ─── Lo que hace la caja ───

export interface RenglonVendido { varianteId: string | null; nombre: string; detalle: string | null; cantidad: number; precio: number; /** Lo que le descontaron las promociones. */ promo?: number; /** Por kilo o por metro: cuánto. Ahí `cantidad` es 1 y `precio`, el importe. */ medida?: Medida | null; /** El IMEI o el número de serie de esa unidad. */ serie?: string | null }
/** Algo que el cliente trajo de vuelta. */
export interface Devuelto { varianteId: string | null; nombre: string; detalle: string | null; cantidad: number; precio: number }

export type ClaseDocumento = 'ENCARGO' | 'PRESUPUESTO'
/** Un encargo para otro día o un presupuesto. */
export interface Documento {
  id: string
  clase: ClaseDocumento
  estado: 'PENDIENTE' | 'HECHO' | 'CANCELADO'
  clienteId: string | null
  nombre: string
  telefono: string | null
  nota: string | null
  renglones: RenglonVendido[]
  descuento: number
  total: number
  sena: PorMedio | null
  /** Para cuándo es un encargo. */
  entrega: string | null
  /** AAAA-MM-DD: hasta cuándo vale un presupuesto. */
  vence: string | null
  fecha: string
  quien: string | null
  /** El número de la venta, si ya se cobró. */
  venta: number | null
}

interface OpBase { id: string; fecha: string; miembroId: string | null; sinConexion: boolean; /** En cuál de las cajas del local. */ puesto?: string; /** En qué sucursal. Sin ella, la principal. */ sucursal?: string }
export interface OpVenta extends OpBase { tipo: 'venta'; cajaId: string | null; clienteId: string | null; renglones: RenglonVendido[]; promos?: PromoHecha[]; cupon?: CuponUsado | null; descuento: number; pagos: PorMedio[]; /** Los que se pagaron con el QR o el posnet de la caja: ya están sumados en `pagos`. */ cobros?: string[]; fiado: number; recibido: number | null; /** El encargo o presupuesto que se cobra. */ documentoId?: string | null; sena?: number; devueltos?: Devuelto[]; /** Lo que se paga con lo devuelto. */ cambio?: number }
export interface OpDocumento extends OpBase, Pick<Documento, 'clase' | 'clienteId' | 'nombre' | 'telefono' | 'nota' | 'renglones' | 'descuento' | 'total' | 'sena' | 'entrega' | 'vence'> { tipo: 'documento'; cajaId: string | null }
export interface OpCancelarDocumento extends OpBase { tipo: 'cancelar_documento'; documentoId: string }
export interface OpAbrirCaja extends OpBase { tipo: 'abrir_caja'; montoInicial: number }
export interface OpCerrarCaja extends OpBase { tipo: 'cerrar_caja'; cajaId: string; contado: number; nota: string | null }
export interface OpMovimiento extends OpBase { tipo: 'movimiento'; cajaId: string | null; clase: 'INGRESO' | 'RETIRO'; monto: number; concepto: string }
export interface OpCobroFiado extends OpBase { tipo: 'cobro_fiado'; cajaId: string | null; clienteId: string; monto: number; metodo: Metodo; nota: string | null }
export interface OpCliente extends OpBase { tipo: 'cliente'; nombre: string; telefono: string | null }
export type Operacion = OpVenta | OpAbrirCaja | OpCerrarCaja | OpMovimiento | OpCobroFiado | OpCliente | OpDocumento | OpCancelarDocumento
type SinComunes<T> = T extends Operacion ? Omit<T, 'fecha' | 'miembroId' | 'sinConexion' | 'puesto' | 'sucursal'> : never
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
  sena?: number
  cambio?: number
  devueltos?: Devuelto[]
  cupon?: { codigo: string; monto: number } | null
  /** Su sucursal, si no es la de esta computadora. */
  sucursal?: string | null
  /** `vale`: lo que se cobró de verdad por ese renglón, con su parte de los descuentos. `devuelto`: cuánto ya volvió. */
  renglones: (RenglonVendido & { id?: string; vale?: number; devuelto?: number })[]
  /** Las partes que ya volvieron. `fiado`: lo que se descontó de la deuda en lugar de darle plata. */
  devoluciones?: { id: string; fecha: string; quien: string | null; monto: number; metodo: Metodo | null; fiado: number; repone: boolean; renglones: { nombre: string; detalle: string | null; cantidad: number; importe: number; milesimas?: number | null }[] }[]
  pagos: PorMedio[]
  cobros?: { id: string; proveedor: Proveedor; monto: number; medio: Metodo; devuelto: boolean }[]
  anulada: { fecha: string; quien: string | null } | null
}
export interface VentasDelDia {
  fecha: string
  pagina: number
  paginas: number
  cantidad: number
  resumen: { ventas: number; total: number; fiado: number; devuelto?: number; porMedio: PorMedio[] }
  ventas: Venta[]
}
export interface Cuenta {
  cliente: Cliente
  movimientos: { id: string; tipo: 'CARGO' | 'PAGO' | 'ANULACION'; monto: number; metodo: Metodo | null; nota: string | null; fecha: string; quien: string | null; venta: { numero: number; detalle: string } | null }[]
  /** Todo lo que compró, haya pagado o quedado debiendo. */
  compras: { cantidad: number; total: number; ultimas: { id: string; fecha: string; numero: number; total: number; detalle: string }[] }
}
/** Quién está en la caja. */
export interface Quien { miembroId: string; nombre: string; rol: string; negocioId: string; negocio: string; subrubros: string[] }
