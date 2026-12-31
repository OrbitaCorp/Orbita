import type { PrismaService } from '../prisma/prisma.service';
import { diaYHoraArgentina, inicioDeDiaArgentina } from '../common/utils/hora-argentina';
import { fmtPesos } from '../common/utils/pesos';
import { DIFERENCIA_MINIMA } from '../pos/dominio/avisos';
import type { PosReportesService } from '../pos/pos-reportes.service';
import type { ReporteSemanalData } from './reporte-semanal.types';

// La semana de un punto de venta. Los números son los de su pantalla Reportes (PosReportesService): acá se eligen los que
// entran en un vistazo. No tiene tienda online, así que las visitas y los productos vistos van en cero y la página no los
// muestra.

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MAS_VENDIDOS = 5;
/** Con más de esta parte sin costo cargado, la ganancia dice poco. */
const PARTE_SIN_COSTO = 0.2;

type DelPos = NonNullable<ReporteSemanalData['pos']>;
interface Semana { lunes: string; domingo: string; lunesAnterior: string; domingoAnterior: string }

export async function semanaDelPos(
  prisma: PrismaService,
  reportes: PosReportesService,
  negocio: { id: string; name: string; subdomain: string; logoUrl: string | null; colorPrimary: string | null },
  s: Semana,
): Promise<ReporteSemanalData> {
  const [r, antes, cajas, faltan] = await Promise.all([
    reportes.reporte(negocio.id, s.lunes, s.domingo),
    reportes.reporte(negocio.id, s.lunesAnterior, s.domingoAnterior),
    reportes.cajas(negocio.id, s.lunes, s.domingo),
    prisma.$queryRaw<{ nombre: string }[]>`
      SELECT p."name" AS nombre FROM "variant_stock" s JOIN "product_variants" v ON v."id" = s."variant_id" JOIN "products" p ON p."id" = v."product_id" JOIN "branches" b ON b."id" = s."branch_id"
      WHERE p."business_id" = ${negocio.id} AND p."deleted_at" IS NULL AND v."deleted_at" IS NULL AND v."is_active" AND b."is_active" AND s."quantity" <= s."stock_min"
        AND EXISTS (SELECT 1 FROM "order_items" i JOIN "pos_ventas" pv ON pv."order_id" = i."order_id" WHERE i."variant_id" = v."id" AND pv."business_id" = ${negocio.id} AND pv."anulada_en" IS NULL AND pv."fecha" >= ${inicioDeDiaArgentina(s.lunes)})
      GROUP BY p."id", p."name" ORDER BY p."name"`,
  ]);
  const mejor = [...r.dias].sort((a, b) => b.total - a.total)[0];
  const data: ReporteSemanalData = {
    version: 1,
    negocio: { nombre: negocio.name, logoUrl: negocio.logoUrl, colorPrimario: negocio.colorPrimary, urlTienda: `https://${negocio.subdomain}.orbita.site/panel/pos` },
    semana: { desde: s.lunes, hasta: s.domingo },
    ventas: { total: r.total, pedidos: r.ventas, ticketPromedio: r.ventas ? r.promedio : null, anterior: { total: antes.total, pedidos: antes.ventas } },
    visitas: { total: 0, anterior: 0 },
    vistasProductos: { total: 0, anterior: 0 },
    clientesNuevos: 0,
    conversion: null,
    mejorDia: mejor ? { nombre: DIAS[diaYHoraArgentina(inicioDeDiaArgentina(mejor.dia)).dia], pedidos: mejor.ventas } : null,
    masVistos: [], masVendidos: [], miranNoCompran: [], sinStockConVistas: [],
    consejos: [],
    pos: {
      ganancia: r.ganancia, sinCosto: r.sinCosto, gastos: r.gastos, fiado: r.fiado,
      medios: r.medios.filter((m) => m.monto > 0),
      masVendidos: r.productos.filter((p) => p.id).slice(0, MAS_VENDIDOS).map((p) => ({ nombre: p.detalle ? `${p.nombre} ${p.detalle}` : p.nombre, cantidad: p.cantidad, unidad: p.unidad, total: p.total })),
      cajasConDiferencia: cajas.filter((c) => Math.abs(c.diferencia ?? 0) >= DIFERENCIA_MINIMA).map((c) => c.diferencia!),
      faltan: { cuantos: faltan.length, primero: faltan[0]?.nombre ?? null },
    },
  };
  data.consejos = consejosDelPos(data, data.pos!);
  return data;
}

/** «vendiste $1.250.000 en 412 ventas». Va en el medio del mensaje. */
export const resumenDelPos = (d: ReporteSemanalData): string =>
  d.ventas.pedidos > 0 ? `vendiste ${fmtPesos(Math.round(d.ventas.total))} en ${d.ventas.pedidos} ${d.ventas.pedidos === 1 ? 'venta' : 'ventas'}` : 'esta semana no hubo ventas';

/** Hasta tres, del más urgente al más general. */
export function consejosDelPos(d: ReporteSemanalData, p: DelPos): string[] {
  const consejos: string[] = [];
  if (p.faltan.primero) {
    const otros = p.faltan.cuantos - 1;
    consejos.push(`${otros ? `«${p.faltan.primero}» y ${otros === 1 ? 'otro producto que vendés están' : `otros ${otros} productos que vendés están`}` : `«${p.faltan.primero}» está`} en el mínimo o sin stock. En Stock ves qué reponer antes de quedarte sin nada.`);
  }
  if (p.cajasConDiferencia.length) {
    const n = p.cajasConDiferencia.length;
    consejos.push(`${n === 1 ? 'Una caja cerró' : `${n} cajas cerraron`} con diferencia. En Reportes, Cajas, ves cuánto y quién la cerró.`);
  }
  if (d.ventas.total > 0 && p.sinCosto > d.ventas.total * PARTE_SIN_COSTO) {
    consejos.push(`De ${fmtPesos(Math.round(p.sinCosto))} que vendiste no se sabe la ganancia, porque esos productos no tienen el costo cargado. Empezá por los que más vendés.`);
  }
  if (p.fiado > 0) consejos.push(`Fiaste ${fmtPesos(Math.round(p.fiado))} esta semana. En Clientes ves cuánto te debe cada uno.`);
  if (!consejos.length) {
    consejos.push(d.ventas.pedidos > 0
      ? 'Todo en orden: las cajas cerraron bien y no te falta nada de lo que vendés.'
      : 'Si vendiste y no lo cargaste, abrí la caja hoy: con unos días de ventas ya ves qué te deja más y qué te falta reponer.');
  }
  return consejos.slice(0, 3);
}
