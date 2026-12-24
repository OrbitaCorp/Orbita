import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { formatearCuit } from '../common/utils/cuit';
import { CONDICIONES_RECEPTOR, DOC_CUIT, DOC_SIN_IDENTIFICAR, ItemFactura, esNotaDeCredito, importeExento, letraDe, numeroFiscal, urlQr } from './reglas';

export interface EmisorFactura {
  razonSocial: string;
  domicilio: string;
  condicionIva: 'MONOTRIBUTO' | 'RESPONSABLE_INSCRIPTO';
  ingresosBrutos: string | null;
  inicioActividades: string | null;
}

export interface FacturaParaPdf {
  entorno: string;
  cuit: string;
  puntoVenta: number;
  tipo: number;
  numero: number;
  fecha: string;
  /** Cuándo se prestó, si es un servicio ("AAAA-MM-DD"). */
  fechaServicio?: string | null;
  docTipo: number;
  docNro: string;
  condicionReceptor: number;
  receptorNombre: string | null;
  total: number;
  neto: number;
  iva: number;
  cae: string;
  caeVencimiento: string;
  emisor: EmisorFactura;
  items: ItemFactura[];
}

const plata = (n: number) => `$ ${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dia = (iso: string) => iso.split('-').reverse().join('/');

export async function pdfDeFactura(f: FacturaParaPdf): Promise<Buffer> {
  const qr = await QRCode.toBuffer(urlQr(f), { margin: 1, width: 300 });
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const partes: Buffer[] = [];
  const listo = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (d: Buffer) => partes.push(d));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);
  });

  const letra = letraDe(f.tipo);
  const gris = '#666666';
  const negrita = () => doc.font('Helvetica-Bold');
  const normal = () => doc.font('Helvetica');

  if (f.entorno !== 'produccion') {
    negrita().fontSize(11).fillColor('#c0392b').text('COMPROBANTE DE PRUEBA · SIN VALIDEZ FISCAL', 40, 20, { align: 'center', width: 515 });
    doc.fillColor('black');
  }

  // Cabecera: emisor, letra y número.
  negrita().fontSize(15).text(f.emisor.razonSocial, 40, 45, { width: 220 });
  normal().fontSize(9).fillColor(gris);
  doc.text(f.emisor.domicilio, { width: 220 });
  doc.text(f.emisor.condicionIva === 'MONOTRIBUTO' ? 'Responsable Monotributo' : 'IVA Responsable Inscripto', { width: 220 });
  doc.fillColor('black');

  doc.rect(275, 45, 45, 45).stroke();
  negrita().fontSize(26).text(letra, 275, 52, { width: 45, align: 'center' });
  normal().fontSize(7).text(`COD. ${String(f.tipo).padStart(3, '0')}`, 275, 80, { width: 45, align: 'center' });

  negrita().fontSize(14).text(esNotaDeCredito(f.tipo) ? 'NOTA DE CRÉDITO' : 'FACTURA', 340, 45, { width: 215 });
  normal().fontSize(9);
  doc.text(`N° ${numeroFiscal(f.puntoVenta, f.numero)}`, { width: 215 });
  doc.text(`Fecha: ${dia(f.fecha)}`, { width: 215 });
  doc.text(`CUIT: ${formatearCuit(f.cuit)}`, { width: 215 });
  doc.text(`Ingresos Brutos: ${f.emisor.ingresosBrutos ?? '-'}`, { width: 215 });
  doc.text(`Inicio de actividades: ${f.emisor.inicioActividades ? dia(f.emisor.inicioActividades) : '-'}`, { width: 215 });

  // Receptor.
  let y = 140;
  doc.moveTo(40, y).lineTo(555, y).stroke();
  y += 8;
  normal().fontSize(9);
  doc.text(`Cliente: ${f.receptorNombre ?? 'Consumidor Final'}`, 40, y, { width: 290 });
  if (f.docTipo !== DOC_SIN_IDENTIFICAR) {
    doc.text(f.docTipo === DOC_CUIT ? `CUIT: ${formatearCuit(f.docNro)}` : `DNI: ${f.docNro}`, 340, y, { width: 215 });
  }
  y += 14;
  doc.text(`Condición frente al IVA: ${CONDICIONES_RECEPTOR[f.condicionReceptor] ?? '-'}`, 40, y, { width: 290 });
  if (f.fechaServicio) doc.text(`Fecha del servicio: ${dia(f.fechaServicio)}`, 340, y, { width: 215 });
  y += 20;
  doc.moveTo(40, y).lineTo(555, y).stroke();

  // Detalle. En la factura A los precios van sin IVA.
  const exento = letra === 'C' ? 0 : importeExento(f);
  const factor = letra === 'A' && f.total > 0 && !exento ? f.neto / f.total : 1;
  const fila = (a: string, b: string, c: string, d: string) => {
    const alto = Math.max(doc.heightOfString(a, { width: 270 }), 11);
    if (y + alto > 640) {
      doc.addPage();
      y = 40;
    }
    doc.text(a, 40, y, { width: 270 });
    doc.text(b, 315, y, { width: 40, align: 'right' });
    doc.text(c, 360, y, { width: 95, align: 'right' });
    doc.text(d, 460, y, { width: 95, align: 'right' });
    y += alto + 5;
  };
  y += 8;
  negrita();
  fila('Descripción', 'Cant.', 'Precio', 'Importe');
  normal();
  for (const i of f.items) fila(i.descripcion, String(i.cantidad), plata(i.precio * factor), plata(i.importe * factor));

  // Totales.
  if (y > 620) {
    doc.addPage();
    y = 40;
  }
  doc.moveTo(40, y).lineTo(555, y).stroke();
  y += 10;
  const total = (etiqueta: string, valor: string) => {
    doc.text(etiqueta, 300, y, { width: 155, align: 'right' });
    doc.text(valor, 460, y, { width: 95, align: 'right' });
    y += 15;
  };
  if (letra === 'A') {
    total('Neto gravado', plata(f.neto));
    total('IVA', plata(f.iva));
  }
  if (exento) total('Exento de IVA', plata(exento));
  negrita().fontSize(11);
  total('Total', plata(f.total));
  normal().fontSize(9);
  if (letra === 'B') {
    y += 4;
    doc.text('Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)', 40, y);
    doc.text(`IVA contenido: ${plata(f.iva)}`, 40, y + 12);
  }

  // Pie: QR y CAE.
  doc.image(qr, 40, 690, { width: 95 });
  negrita().text(`CAE: ${f.cae}`, 320, 730, { width: 235, align: 'right' });
  normal().text(`Vencimiento del CAE: ${dia(f.caeVencimiento)}`, 320, 744, { width: 235, align: 'right' });

  doc.end();
  return listo;
}
