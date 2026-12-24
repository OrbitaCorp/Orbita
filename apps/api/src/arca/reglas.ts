// Reglas fiscales puras (sin base ni red): qué comprobante corresponde, cómo
// se parten los importes, a quién hay que identificar y el texto del QR.

import { ArcaCondicionEmisor } from '@prisma/client';
import { cuitValido, limpiarCuit } from '../common/utils/cuit';

export const FACTURA_A = 1;
export const FACTURA_B = 6;
export const FACTURA_C = 11;
const NOTA_DE_CREDITO: Record<number, number> = { [FACTURA_A]: 3, [FACTURA_B]: 8, [FACTURA_C]: 13 };

export const DOC_CUIT = 80;
export const DOC_DNI = 96;
export const DOC_SIN_IDENTIFICAR = 99;

export const CONDICION_RI = 1;
export const CONDICION_EXENTO = 4;
export const CONDICION_CF = 5;
export const CONDICION_MONOTRIBUTO = 6;

export const CONDICIONES_RECEPTOR: Record<number, string> = {
  [CONDICION_RI]: 'IVA Responsable Inscripto',
  [CONDICION_EXENTO]: 'IVA Sujeto Exento',
  [CONDICION_CF]: 'Consumidor Final',
  [CONDICION_MONOTRIBUTO]: 'Responsable Monotributo',
};

// Id de alícuota de ARCA por porcentaje.
const ALICUOTAS: Record<string, number> = { '0': 3, '10.5': 4, '21': 5, '27': 6 };

export class ReglaFiscal extends Error {}

export function tipoDeFactura(emisor: ArcaCondicionEmisor, condicionReceptor: number): number {
  if (emisor === 'MONOTRIBUTO') return FACTURA_C;
  return condicionReceptor === CONDICION_RI || condicionReceptor === CONDICION_MONOTRIBUTO ? FACTURA_A : FACTURA_B;
}

export function notaDeCreditoDe(tipo: number): number {
  const nc = NOTA_DE_CREDITO[tipo];
  if (!nc) throw new ReglaFiscal('Ese comprobante no admite nota de crédito');
  return nc;
}

export const esNotaDeCredito = (tipo: number) => Object.values(NOTA_DE_CREDITO).includes(tipo);
export const letraDe = (tipo: number) => (tipo === 1 || tipo === 3 ? 'A' : tipo === 6 || tipo === 8 ? 'B' : 'C');

const centavos = (n: number) => Math.round(n * 100) / 100;

export interface Importes {
  total: number;
  neto: number;
  iva: number;
  alicuotaId: number | null;
}

/** El IVA de los servicios de un responsable inscripto (ArcaConfig.ivaServicios). */
export const IVA_SERVICIOS = ['21', '10.5', 'EXENTO'] as const;
export type IvaServicios = (typeof IVA_SERVICIOS)[number];

/**
 * Los precios de Órbita incluyen IVA: en A y B se lo separa del total; la C no discrimina. Un servicio exento (de salud,
 * por ejemplo) en A y B no tiene neto gravado ni IVA: todo es exento (ver importeExento).
 */
export function calcularImportes(total: number, tipo: number, alicuota: number | 'EXENTO'): Importes {
  const t = centavos(total);
  if (tipo === FACTURA_C) return { total: t, neto: t, iva: 0, alicuotaId: null };
  if (alicuota === 'EXENTO') return { total: t, neto: 0, iva: 0, alicuotaId: null };
  const id = ALICUOTAS[String(alicuota)];
  if (id === undefined) throw new ReglaFiscal(`La alícuota ${alicuota}% no está soportada`);
  const neto = centavos(t / (1 + alicuota / 100));
  return { total: t, neto, iva: centavos(t - neto), alicuotaId: id };
}

export interface Receptor {
  docTipo: number;
  docNro: string;
  condicion: number;
  nombre: string | null;
}

export interface ReceptorPedido {
  docTipo?: number;
  docNro?: string;
  condicion?: number;
  nombre?: string;
}

/** Lo que no es ni neto gravado ni IVA. */
export const importeExento = (c: { total: number; neto: number; iva: number }) => centavos(c.total - c.neto - c.iva) || 0; // sin el -0 del redondeo

/** Normaliza y valida a quién se le factura. */
export function validarReceptor(emisor: ArcaCondicionEmisor, r: ReceptorPedido, total: number, tope: number): Receptor {
  const condicion = r.condicion ?? CONDICION_CF;
  if (!CONDICIONES_RECEPTOR[condicion]) throw new ReglaFiscal('Condición frente al IVA no válida');
  const docTipo = r.docTipo ?? DOC_SIN_IDENTIFICAR;
  const docNro = limpiarCuit(r.docNro ?? '').replace(/\./g, '');
  const nombre = r.nombre?.trim() || null;

  if (docTipo === DOC_CUIT) {
    if (!cuitValido(docNro)) throw new ReglaFiscal('El CUIT del comprador no es válido');
  } else if (docTipo === DOC_DNI) {
    if (!/^\d{7,8}$/.test(docNro)) throw new ReglaFiscal('El DNI del comprador no es válido');
  } else if (docTipo !== DOC_SIN_IDENTIFICAR) {
    throw new ReglaFiscal('Tipo de documento no soportado');
  }

  if (condicion !== CONDICION_CF && docTipo !== DOC_CUIT) {
    throw new ReglaFiscal(`Para facturar a un ${CONDICIONES_RECEPTOR[condicion]} hace falta su CUIT`);
  }
  if (docTipo === DOC_SIN_IDENTIFICAR && total >= tope) {
    throw new ReglaFiscal(`Desde $${tope.toLocaleString('es-AR')} hay que identificar al comprador con DNI o CUIT`);
  }
  if (docTipo !== DOC_SIN_IDENTIFICAR && !nombre) throw new ReglaFiscal('Falta el nombre del comprador');
  return { docTipo, docNro: docTipo === DOC_SIN_IDENTIFICAR ? '0' : docNro, condicion, nombre };
}

export interface ItemFactura {
  descripcion: string;
  cantidad: number;
  precio: number;
  importe: number;
}

export interface PedidoAFacturar {
  total: number;
  items: { productName: string; variantLabel: string | null; quantity: number; unitPrice: number; editedPrice: number | null }[];
  envio: number;
}

/** El detalle de la factura. Lo que no cierra contra el total (descuentos, recargos) va en un renglón propio. */
export function itemsDelPedido(p: PedidoAFacturar): ItemFactura[] {
  const items: ItemFactura[] = p.items.map((i) => {
    const precio = i.editedPrice ?? i.unitPrice;
    return {
      descripcion: i.variantLabel ? `${i.productName} (${i.variantLabel})` : i.productName,
      cantidad: i.quantity,
      precio,
      importe: centavos(precio * i.quantity),
    };
  });
  if (p.envio > 0) items.push({ descripcion: 'Envío', cantidad: 1, precio: p.envio, importe: centavos(p.envio) });
  const resto = centavos(p.total - items.reduce((s, i) => s + i.importe, 0));
  if (resto !== 0) {
    items.push({ descripcion: resto < 0 ? 'Descuentos' : 'Recargos', cantidad: 1, precio: resto, importe: resto });
  }
  return items;
}

/** El detalle de la factura de un turno: un renglón con el servicio. `servicio` es la foto que guarda la reserva. */
export function itemsDelTurno(servicio: unknown, total: number): ItemFactura[] {
  const nombre = (servicio as { nombre?: unknown } | null)?.nombre;
  return [{ descripcion: (typeof nombre === 'string' && nombre.trim()) || 'Turno', cantidad: 1, precio: centavos(total), importe: centavos(total) }];
}

/** "00003-00000042" */
export function numeroFiscal(puntoVenta: number, numero: number): string {
  return `${String(puntoVenta).padStart(5, '0')}-${String(numero).padStart(8, '0')}`;
}

export interface DatosQr {
  fecha: string;
  cuit: string;
  puntoVenta: number;
  tipo: number;
  numero: number;
  total: number;
  docTipo: number;
  docNro: string;
  cae: string;
}

/** RG 4291: URL de ARCA con el comprobante en JSON y base64. */
export function urlQr(d: DatosQr): string {
  const datos = {
    ver: 1,
    fecha: d.fecha,
    cuit: Number(d.cuit),
    ptoVta: d.puntoVenta,
    tipoCmp: d.tipo,
    nroCmp: d.numero,
    importe: d.total,
    moneda: 'PES',
    ctz: 1,
    ...(d.docTipo !== DOC_SIN_IDENTIFICAR ? { tipoDocRec: d.docTipo, nroDocRec: Number(d.docNro) } : {}),
    tipoCodAut: 'E',
    codAut: Number(d.cae),
  };
  return `https://www.arca.gob.ar/fe/qr/?p=${Buffer.from(JSON.stringify(datos)).toString('base64')}`;
}
