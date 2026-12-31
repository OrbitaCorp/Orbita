import { coincide, esUnidad, MILESIMAS_MAX, type Medida } from './medida';
import { aCentavos, aPesos } from './plata';
import type { PromoHecha } from './promos';

// Lo que la caja le manda a la API. Todo pasa por acá, haya internet o no: la caja guarda cada operación en el
// navegador y la manda apenas puede, en el orden en que se hicieron. Con un solo camino, vender sin conexión no es un
// caso aparte que se rompe solo el día que hace falta.
//
// Se leen de a una y a mano, no con un DTO: si una sola viene mal, el ValidationPipe rechazaría el lote entero y la
// cola quedaría trabada para siempre. Así la mala vuelve con su motivo y las demás entran.

export const METODOS = ['CASH', 'DEBIT_CARD', 'CREDIT_CARD', 'TRANSFER', 'QR'] as const;
export type Metodo = (typeof METODOS)[number];

export interface Renglon {
  /** null: importe libre, sin producto. */
  varianteId: string | null;
  nombre: string;
  detalle: string | null;
  cantidad: number;
  precio: number;
  /** Lo que le descontaron las promociones a este renglón, en pesos. */
  promo: number;
  /** Si va por kilo o por metro: cuánto y a cuánto. Ahí `cantidad` es 1 y `precio`, el importe. */
  medida: Medida | null;
  /** El IMEI o el número de serie de esa unidad. */
  serie: string | null;
}
/** Algo que el cliente trajo de vuelta. */
export interface Devuelto { varianteId: string | null; nombre: string; detalle: string | null; cantidad: number; precio: number }

interface Base {
  id: string;
  fecha: Date;
  /** Quién la hizo en la caja: puede no ser quien tiene la sesión abierta cuando vuelve internet. */
  miembroId: string | null;
  sinConexion: boolean;
  /** En cuál de las cajas del local: '' es la principal. */
  puesto: string;
  /** Dónde se hizo. null: lo mandó una caja que no lo dice, y vale la del pedido. */
  sucursal: string | null;
}

export interface OpCliente extends Base { tipo: 'cliente'; nombre: string; telefono: string | null }
export interface OpAbrirCaja extends Base { tipo: 'abrir_caja'; montoInicial: number }
export interface OpCerrarCaja extends Base { tipo: 'cerrar_caja'; cajaId: string; contado: number; nota: string | null }
export interface OpMovimiento extends Base { tipo: 'movimiento'; cajaId: string | null; clase: 'INGRESO' | 'RETIRO'; monto: number; concepto: string }
export interface OpCobroFiado extends Base { tipo: 'cobro_fiado'; cajaId: string | null; clienteId: string; monto: number; metodo: Metodo; nota: string | null }
export interface OpVenta extends Base {
  tipo: 'venta';
  cajaId: string | null;
  clienteId: string | null;
  renglones: Renglon[];
  /** Las promociones que entraron y cuánto descontó cada una. Suman lo mismo que `promo` de los renglones. */
  promos: PromoHecha[];
  /** Descuento sobre el total hecho a mano, en pesos. Va aparte de las promociones. */
  descuento: number;
  /** El cupón que se usó y cuánto descontó, después de las promociones y del descuento a mano. */
  cupon: { id: string; codigo: string; monto: number } | null;
  pagos: { metodo: Metodo; monto: number }[];
  /** Los cobros hechos por la caja con los que se pagó (PosCobro). Ya están sumados en `pagos`: esto solo los une a la venta. */
  cobros: string[];
  fiado: number;
  /** El encargo o el presupuesto que se está cobrando. */
  documentoId: string | null;
  /** Lo que ya estaba pago con la seña. */
  sena: number;
  devueltos: Devuelto[];
  /** Lo que se paga con lo devuelto. Si lo devuelto vale más, la diferencia sale de la caja como un movimiento aparte. */
  cambio: number;
  /** Con cuánto efectivo pagó (el vuelto es la diferencia con lo cobrado en efectivo). */
  recibido: number | null;
  subtotal: number;
  total: number;
}

/** Un encargo para otro día o un presupuesto. */
export interface OpDocumento extends Base {
  tipo: 'documento';
  clase: 'ENCARGO' | 'PRESUPUESTO';
  cajaId: string | null;
  clienteId: string | null;
  nombre: string;
  telefono: string | null;
  nota: string | null;
  renglones: Renglon[];
  descuento: number;
  total: number;
  sena: { metodo: Metodo; monto: number } | null;
  entrega: Date | null;
  /** AAAA-MM-DD */
  vence: string | null;
}
export interface OpCancelarDocumento extends Base { tipo: 'cancelar_documento'; documentoId: string }

export type Operacion = OpCliente | OpAbrirCaja | OpCerrarCaja | OpMovimiento | OpCobroFiado | OpVenta | OpDocumento | OpCancelarDocumento;

/** Lo que está mal en una operación, para decírselo a quien vende. No se reintenta. */
export class OperacionInvalida extends Error {}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOPE = 999_999_999;

type Crudo = Record<string, unknown>;
const falla = (motivo: string): never => { throw new OperacionInvalida(motivo); };

const id = (v: unknown, que: string): string => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : falla(`Falta ${que}.`));
const idOpcional = (v: unknown, que: string): string | null => (v === null || v === undefined || v === '' ? null : id(v, que));
const texto = (v: unknown, que: string, max: number): string => {
  const t = typeof v === 'string' ? v.trim() : '';
  if (!t) return falla(`Falta ${que}.`);
  return t.slice(0, max);
};
const textoOpcional = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const plata = (v: unknown, que: string, minimo = 0): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < minimo || v > TOPE) return falla(`${que}: el importe no es válido.`);
  return aPesos(aCentavos(v));
};
const metodo = (v: unknown): Metodo => ((METODOS as readonly unknown[]).includes(v) ? (v as Metodo) : falla('El medio de pago no es válido.'));

function fecha(v: unknown, ahora: Date): Date {
  const f = typeof v === 'string' ? new Date(v) : new Date(NaN);
  if (Number.isNaN(f.getTime())) return falla('Falta la fecha.');
  // Un reloj adelantado no puede guardar una venta en el futuro: no saldría en el día de hoy.
  return f > ahora ? ahora : f;
}

function medida(v: unknown, cantidad: number, importe: number): Medida | null {
  if (v === null || v === undefined) return null;
  const x = v as Crudo;
  const { unidad, milesimas } = x;
  if (!esUnidad(unidad) || typeof milesimas !== 'number' || !Number.isInteger(milesimas) || milesimas < 1 || milesimas > MILESIMAS_MAX || cantidad !== 1) return falla('Hay un peso o una medida que no es válida.');
  const m: Medida = { unidad, milesimas, precio: plata(x.precio, 'Precio') };
  return coincide(importe, m) ? m : falla('El importe no coincide con el peso.');
}

const cuantos = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 99_999 ? v : falla('Hay una cantidad que no es válida.'));

function losRenglones(v: unknown): Renglon[] {
  const crudos = Array.isArray(v) ? v : [];
  if (crudos.length > 300) falla('La venta tiene demasiados renglones.');
  return crudos.map((r): Renglon => {
    const x = (r ?? {}) as Crudo;
    const cantidad = cuantos(x.cantidad);
    const serie = textoOpcional(x.serie, 60);
    if (serie && cantidad !== 1) falla('Cada número de serie va en su renglón.');
    const precio = plata(x.precio, 'Precio');
    const promo = plata(x.promo ?? 0, 'Promoción');
    if (aCentavos(promo) > aCentavos(precio) * cantidad) falla('Una promoción descuenta más de lo que vale el producto.');
    return {
      varianteId: idOpcional(x.varianteId, 'el producto'),
      nombre: texto(x.nombre, 'el nombre de un producto', 160),
      detalle: textoOpcional(x.detalle, 120),
      cantidad,
      precio,
      promo,
      medida: medida(x.medida, cantidad, precio),
      serie,
    };
  });
}
const valen = (renglones: { precio: number; cantidad: number }[]): number => renglones.reduce((t, r) => t + aCentavos(r.precio) * r.cantidad, 0);

function losDevueltos(v: unknown): Devuelto[] {
  return (Array.isArray(v) ? v : []).slice(0, 100).map((d): Devuelto => {
    const x = (d ?? {}) as Crudo;
    return { varianteId: idOpcional(x.varianteId, 'el producto'), nombre: texto(x.nombre, 'el nombre de un producto', 160), detalle: textoOpcional(x.detalle, 120), cantidad: cuantos(x.cantidad), precio: plata(x.precio, 'Precio') };
  });
}

function venta(c: Crudo, base: Base): OpVenta {
  const renglones = losRenglones(c.renglones);
  const devueltos = losDevueltos(c.devueltos);
  if (!renglones.length && !devueltos.length) falla('La venta no tiene productos.');
  const subtotal = valen(renglones);
  // Una caja con la versión anterior no manda promociones: es una venta sin ninguna.
  const promos = (Array.isArray(c.promos) ? c.promos : []).slice(0, 100).map((p): PromoHecha => {
    const x = (p ?? {}) as Crudo;
    return { id: id(x.id, 'la promoción'), nombre: texto(x.nombre, 'el nombre de la promoción', 60), monto: plata(x.monto, 'Promoción', 0.01) };
  });
  const enPromos = promos.reduce((t, p) => t + aCentavos(p.monto), 0);
  if (enPromos !== renglones.reduce((t, r) => t + aCentavos(r.promo), 0)) falla('Las promociones no coinciden con los productos.');
  const descuento = aCentavos(plata(c.descuento ?? 0, 'Descuento'));
  if (descuento > subtotal - enPromos) falla('El descuento es mayor que la venta.');
  const k = c.cupon as Crudo | null | undefined;
  const cupon = k ? { id: id(k.id, 'el cupón'), codigo: texto(k.codigo, 'el código del cupón', 30), monto: plata(k.monto, 'Cupón') } : null;
  const total = subtotal - enPromos - descuento - aCentavos(cupon?.monto ?? 0);
  if (total < 0) falla('El cupón descuenta más de lo que vale la venta.');

  const pagos = (Array.isArray(c.pagos) ? c.pagos : []).map((p) => {
    const x = (p ?? {}) as Crudo;
    return { metodo: metodo(x.metodo), monto: plata(x.monto, 'Pago', 0.01) };
  });
  const fiado = plata(c.fiado ?? 0, 'Fiado');
  const clienteId = idOpcional(c.clienteId, 'el cliente');
  if (fiado > 0 && !clienteId) falla('Para fiar hace falta el cliente.');
  const documentoId = idOpcional(c.documentoId, 'el encargo');
  const cobros = [...new Set((Array.isArray(c.cobros) ? c.cobros : []).slice(0, 20).map((x) => id(x, 'el cobro')))];
  const sena = plata(c.sena ?? 0, 'Seña');
  if (sena > 0 && !documentoId) falla('Falta de qué encargo es la seña.');
  const cambio = plata(c.cambio ?? 0, 'Cambio');
  if (aCentavos(cambio) > valen(devueltos)) falla('El cambio descuenta más de lo que se devolvió.');
  const cubierto = pagos.reduce((t, p) => t + aCentavos(p.monto), aCentavos(fiado) + aCentavos(sena) + aCentavos(cambio));
  if (cubierto !== total) falla('Lo cobrado no coincide con el total de la venta.');

  const efectivo = pagos.filter((p) => p.metodo === 'CASH').reduce((t, p) => t + aCentavos(p.monto), 0);
  const recibido = c.recibido === null || c.recibido === undefined ? null : plata(c.recibido, 'Efectivo recibido');
  if (recibido !== null && aCentavos(recibido) < efectivo) falla('El efectivo recibido no alcanza.');

  return {
    ...base, tipo: 'venta', cajaId: idOpcional(c.cajaId, 'la caja'), clienteId, renglones, promos, cupon, pagos, cobros, fiado, documentoId, sena, devueltos, cambio,
    recibido: efectivo > 0 ? recibido : null,
    descuento: aPesos(descuento), subtotal: aPesos(subtotal), total: aPesos(total),
  };
}

function documento(c: Crudo, base: Base): OpDocumento {
  const clase = c.clase === 'ENCARGO' || c.clase === 'PRESUPUESTO' ? c.clase : falla('La operación no se entiende.');
  const renglones = losRenglones(c.renglones);
  if (!renglones.length) falla('No tiene productos.');
  const descuento = aCentavos(plata(c.descuento ?? 0, 'Descuento'));
  const total = valen(renglones) - renglones.reduce((t, r) => t + aCentavos(r.promo), 0) - descuento;
  if (total < 0) falla('El descuento es mayor que el total.');
  const s = c.sena as Crudo | null | undefined;
  const sena = s ? { metodo: metodo(s.metodo), monto: plata(s.monto, 'Seña', 0.01) } : null;
  if (sena && aCentavos(sena.monto) > total) falla('La seña es mayor que el total.');
  const entrega = typeof c.entrega === 'string' ? new Date(c.entrega) : null;
  if (entrega && Number.isNaN(entrega.getTime())) falla('La fecha de entrega no es válida.');
  const vence = typeof c.vence === 'string' ? c.vence : null;
  if (vence && !esDia(vence)) falla('La fecha hasta la que vale no es válida.');
  return {
    ...base, tipo: 'documento', clase, cajaId: idOpcional(c.cajaId, 'la caja'), clienteId: idOpcional(c.clienteId, 'el cliente'),
    nombre: texto(c.nombre, 'a nombre de quién', 80), telefono: textoOpcional(c.telefono, 30), nota: textoOpcional(c.nota, 300),
    renglones, descuento: aPesos(descuento), total: aPesos(total), sena, entrega, vence,
  };
}
/** AAAA-MM-DD de un día que existe: con el 31 de febrero, JavaScript pasa a marzo sin avisar. */
function esDia(v: string): boolean {
  const d = new Date(`${v}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Lee una operación tal como llega. Tira OperacionInvalida con un motivo que se le puede mostrar a la persona. */
export function leerOperacion(crudo: unknown, ahora = new Date()): Operacion {
  if (!crudo || typeof crudo !== 'object') return falla('La operación no se entiende.');
  const c = crudo as Crudo;
  const base: Base = { id: id(c.id, 'el identificador'), fecha: fecha(c.fecha, ahora), miembroId: idOpcional(c.miembroId, 'quién la hizo'), sinConexion: c.sinConexion === true, puesto: textoOpcional(c.puesto, 30) ?? '', sucursal: idOpcional(c.sucursal, 'la sucursal') };
  switch (c.tipo) {
    case 'cliente':
      return { ...base, tipo: 'cliente', nombre: texto(c.nombre, 'el nombre del cliente', 80), telefono: textoOpcional(c.telefono, 30) };
    case 'abrir_caja':
      return { ...base, tipo: 'abrir_caja', montoInicial: plata(c.montoInicial, 'Monto inicial') };
    case 'cerrar_caja':
      return { ...base, tipo: 'cerrar_caja', cajaId: id(c.cajaId, 'la caja'), contado: plata(c.contado, 'Efectivo contado'), nota: textoOpcional(c.nota, 300) };
    case 'movimiento':
      return {
        ...base, tipo: 'movimiento', cajaId: idOpcional(c.cajaId, 'la caja'),
        clase: c.clase === 'INGRESO' || c.clase === 'RETIRO' ? c.clase : falla('Falta decir si entra o sale plata.'),
        monto: plata(c.monto, 'Monto', 0.01), concepto: texto(c.concepto, 'el motivo', 120),
      };
    case 'cobro_fiado':
      return {
        ...base, tipo: 'cobro_fiado', cajaId: idOpcional(c.cajaId, 'la caja'), clienteId: id(c.clienteId, 'el cliente'),
        monto: plata(c.monto, 'Monto', 0.01), metodo: metodo(c.metodo), nota: textoOpcional(c.nota, 160),
      };
    case 'venta':
      return venta(c, base);
    case 'documento':
      return documento(c, base);
    case 'cancelar_documento':
      return { ...base, tipo: 'cancelar_documento', documentoId: id(c.documentoId, 'el encargo') };
    default:
      return falla('La operación no se entiende.');
  }
}
