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
}

interface Base {
  id: string;
  fecha: Date;
  /** Quién la hizo en la caja: puede no ser quien tiene la sesión abierta cuando vuelve internet. */
  miembroId: string | null;
  sinConexion: boolean;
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
  pagos: { metodo: Metodo; monto: number }[];
  fiado: number;
  /** Con cuánto efectivo pagó (el vuelto es la diferencia con lo cobrado en efectivo). */
  recibido: number | null;
  subtotal: number;
  total: number;
}

export type Operacion = OpCliente | OpAbrirCaja | OpCerrarCaja | OpMovimiento | OpCobroFiado | OpVenta;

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

function venta(c: Crudo, base: Base): OpVenta {
  const crudos = Array.isArray(c.renglones) ? c.renglones : [];
  if (!crudos.length) falla('La venta no tiene productos.');
  if (crudos.length > 300) falla('La venta tiene demasiados renglones.');
  const renglones = crudos.map((r): Renglon => {
    const x = (r ?? {}) as Crudo;
    const cantidad = x.cantidad;
    if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > 99_999) falla('Hay una cantidad que no es válida.');
    const precio = plata(x.precio, 'Precio');
    const promo = plata(x.promo ?? 0, 'Promoción');
    if (aCentavos(promo) > aCentavos(precio) * (cantidad as number)) falla('Una promoción descuenta más de lo que vale el producto.');
    return {
      varianteId: idOpcional(x.varianteId, 'el producto'),
      nombre: texto(x.nombre, 'el nombre de un producto', 160),
      detalle: textoOpcional(x.detalle, 120),
      cantidad: cantidad as number,
      precio,
      promo,
    };
  });
  const subtotal = renglones.reduce((t, r) => t + aCentavos(r.precio) * r.cantidad, 0);
  // Una caja con la versión anterior no manda promociones: es una venta sin ninguna.
  const promos = (Array.isArray(c.promos) ? c.promos : []).slice(0, 100).map((p): PromoHecha => {
    const x = (p ?? {}) as Crudo;
    return { id: id(x.id, 'la promoción'), nombre: texto(x.nombre, 'el nombre de la promoción', 60), monto: plata(x.monto, 'Promoción', 0.01) };
  });
  const enPromos = promos.reduce((t, p) => t + aCentavos(p.monto), 0);
  if (enPromos !== renglones.reduce((t, r) => t + aCentavos(r.promo), 0)) falla('Las promociones no coinciden con los productos.');
  const descuento = aCentavos(plata(c.descuento ?? 0, 'Descuento'));
  if (descuento > subtotal - enPromos) falla('El descuento es mayor que la venta.');
  const total = subtotal - enPromos - descuento;

  const pagos = (Array.isArray(c.pagos) ? c.pagos : []).map((p) => {
    const x = (p ?? {}) as Crudo;
    return { metodo: metodo(x.metodo), monto: plata(x.monto, 'Pago', 0.01) };
  });
  const fiado = plata(c.fiado ?? 0, 'Fiado');
  const clienteId = idOpcional(c.clienteId, 'el cliente');
  if (fiado > 0 && !clienteId) falla('Para fiar hace falta el cliente.');
  const cubierto = pagos.reduce((t, p) => t + aCentavos(p.monto), aCentavos(fiado));
  if (cubierto !== total) falla('Lo cobrado no coincide con el total de la venta.');

  const efectivo = pagos.filter((p) => p.metodo === 'CASH').reduce((t, p) => t + aCentavos(p.monto), 0);
  const recibido = c.recibido === null || c.recibido === undefined ? null : plata(c.recibido, 'Efectivo recibido');
  if (recibido !== null && aCentavos(recibido) < efectivo) falla('El efectivo recibido no alcanza.');

  return {
    ...base, tipo: 'venta', cajaId: idOpcional(c.cajaId, 'la caja'), clienteId, renglones, promos, pagos, fiado,
    recibido: efectivo > 0 ? recibido : null,
    descuento: aPesos(descuento), subtotal: aPesos(subtotal), total: aPesos(total),
  };
}

/** Lee una operación tal como llega. Tira OperacionInvalida con un motivo que se le puede mostrar a la persona. */
export function leerOperacion(crudo: unknown, ahora = new Date()): Operacion {
  if (!crudo || typeof crudo !== 'object') return falla('La operación no se entiende.');
  const c = crudo as Crudo;
  const base: Base = { id: id(c.id, 'el identificador'), fecha: fecha(c.fecha, ahora), miembroId: idOpcional(c.miembroId, 'quién la hizo'), sinConexion: c.sinConexion === true };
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
    default:
      return falla('La operación no se entiende.');
  }
}
