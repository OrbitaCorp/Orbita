import { HttpException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { CategoriesService } from '../categories/categories.service';
import { CreateProductDto } from '../products/dto/create-product.dto';
import { validarConDto } from '../orbi/tools/acciones/validar-args';
import { describeError } from '../common/utils/describe-error.util';
import {
  ArchivoInvalido, armarProductos, leerExcel, leerFilasDeTexto, plano, type ErrorFila, type ProductoImportable,
} from '../products/importacion/excel-productos';

// Importar muchos productos juntos por WhatsApp: el dueño manda el Excel de la plantilla (o un .csv), o pega las filas
// copiadas de una planilla. Se lee y se valida con la MISMA lógica que la importación del panel
// (products/importacion/excel-productos.ts), se le muestra un resumen con los errores, y recién cuando toca "Importar" se
// crean las categorías que falten y los productos, con el mismo servicio y DTO que el formulario.

/** Más que esto, mejor desde el panel: cada producto se crea dentro del pedido del webhook. */
export const MAX_PRODUCTOS_POR_WHATSAPP = 300;
export const MAX_BYTES_EXCEL = 5 * 1024 * 1024;
const EN_PARALELO = 4;

/** Lo que queda guardado entre el resumen y el "Importar" (columna whatsapp_owner_numbers.importacion). */
export interface ImportacionPendiente {
  productos: Pick<ProductoImportable, 'nombre' | 'categoria' | 'fila' | 'input'>[];
  creadaAt: string;
}

export type Lectura =
  | { ok: true; pendiente: ImportacionPendiente; resumen: string }
  | { ok: false; error: string };

export interface ResultadoDeImportar {
  creados: number;
  fallidos: { fila: number; nombre: string; error: string }[];
  categoriasNuevas: string[];
}

@Injectable()
export class WhatsappDuenoImportacionService {
  private readonly logger = new Logger(WhatsappDuenoImportacionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly productos: ProductsService,
    private readonly categorias: CategoriesService,
  ) {}

  /** Lee el archivo (xlsx o csv) o el texto pegado y arma el resumen para confirmar. No crea nada. */
  async leer(businessId: string, fuente: { archivo: Buffer; nombre: string } | { texto: string }): Promise<Lectura> {
    let lectura: ReturnType<typeof armarProductos>;
    try {
      const filas = 'texto' in fuente
        ? leerFilasDeTexto(fuente.texto)
        : /\.(csv|txt)$/i.test(fuente.nombre)
          ? leerFilasDeTexto(fuente.archivo.toString('utf8'))
          : await leerExcel(fuente.archivo);
      const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { mode: true } });
      lectura = armarProductos(filas, { vidriera: negocio?.mode === 'SHOWCASE' });
    } catch (e) {
      if (e instanceof ArchivoInvalido) return { ok: false, error: e.message };
      this.logger.warn(`No se pudo leer la importación por WhatsApp (${businessId}): ${describeError(e)}`);
      return { ok: false, error: 'No pude leer el archivo. Tiene que ser el Excel de la plantilla (.xlsx) o un .csv.' };
    }

    if (lectura.productos.length === 0) {
      return { ok: false, error: `No hay ningún producto listo para importar.${erroresEnTexto(lectura.errores)}` };
    }
    if (lectura.productos.length > MAX_PRODUCTOS_POR_WHATSAPP) {
      return { ok: false, error: `Son ${lectura.productos.length} productos: por WhatsApp entran hasta ${MAX_PRODUCTOS_POR_WHATSAPP} por vez. Partilo en partes, o importalo desde Productos → Importar en el panel.` };
    }

    const existentes = await this.prisma.category.findMany({ where: { businessId }, select: { name: true } });
    const conocidas = new Set(existentes.map((c) => plano(c.name)));
    const nuevas = lectura.categorias.filter((c) => !conocidas.has(plano(c)));
    const publicados = lectura.productos.filter((p) => p.publicado).length;

    const partes = [
      `Leí *${lectura.productos.length} producto${lectura.productos.length === 1 ? '' : 's'}* para importar` +
        (publicados > 0 ? ` (${publicados} publicado${publicados === 1 ? '' : 's'}, el resto como borrador).` : ', como borrador.'),
      ...lectura.productos.slice(0, 5).map((p) => `• ${p.nombre}: $${p.precio.toLocaleString('es-AR')}${p.cantVariantes ? ` (${p.cantVariantes} variantes)` : ''}`),
      ...(lectura.productos.length > 5 ? [`… y ${lectura.productos.length - 5} más.`] : []),
      ...(nuevas.length > 0 ? [`Categorías nuevas que voy a crear: ${nuevas.slice(0, 8).join(', ')}${nuevas.length > 8 ? '…' : ''}.`] : []),
      ...(lectura.errores.length > 0 ? [`Ojo: ${filasConError(lectura.errores)} con errores no se van a importar.${erroresEnTexto(lectura.errores)}`] : []),
    ];
    return {
      ok: true,
      resumen: partes.join('\n'),
      pendiente: {
        productos: lectura.productos.map((p) => ({ nombre: p.nombre, categoria: p.categoria, fila: p.fila, input: p.input })),
        creadaAt: new Date().toISOString(),
      },
    };
  }

  /** Crea las categorías que falten y los productos. Un producto que falla no frena al resto: se cuenta y se dice cuál. */
  async importar(businessId: string, pendiente: ImportacionPendiente): Promise<ResultadoDeImportar> {
    const ids = new Map<string, string>();
    for (const c of await this.prisma.category.findMany({ where: { businessId }, select: { id: true, name: true } })) ids.set(plano(c.name), c.id);
    const categoriasNuevas: string[] = [];
    const fallidos: ResultadoDeImportar['fallidos'] = [];

    for (const nombre of new Set(pendiente.productos.map((p) => p.categoria))) {
      if (ids.has(plano(nombre))) continue;
      try {
        const c = (await this.categorias.create(businessId, { name: nombre } as never)) as { id: string };
        ids.set(plano(nombre), c.id);
        categoriasNuevas.push(nombre);
      } catch (e) {
        this.logger.warn(`No se pudo crear la categoría "${nombre}" al importar por WhatsApp: ${describeError(e)}`);
      }
    }

    let creados = 0;
    const cola = [...pendiente.productos];
    const trabajador = async () => {
      for (let p = cola.shift(); p; p = cola.shift()) {
        const categoryId = ids.get(plano(p.categoria));
        if (!categoryId) {
          fallidos.push({ fila: p.fila, nombre: p.nombre, error: `no se pudo crear la categoría ${p.categoria}` });
          continue;
        }
        const valido = await validarConDto(CreateProductDto, { ...p.input, categoryId, photoType: 'flat', specs: [] });
        if (!valido.ok) {
          fallidos.push({ fila: p.fila, nombre: p.nombre, error: valido.error });
          continue;
        }
        try {
          await this.productos.create(businessId, valido.valor);
          creados++;
        } catch (e) {
          fallidos.push({ fila: p.fila, nombre: p.nombre, error: e instanceof HttpException ? mensajeDe(e) : 'no se pudo crear' });
          if (!(e instanceof HttpException)) this.logger.error(`Falló un producto importado por WhatsApp (${businessId}): ${describeError(e)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: EN_PARALELO }, trabajador));
    return { creados, fallidos: fallidos.sort((a, b) => a.fila - b.fila), categoriasNuevas };
  }
}

/** El texto final para el dueño, después de importar. */
export function textoDelResultado(r: ResultadoDeImportar, subdominio: string): string {
  const partes = [
    r.creados > 0 ? `Listo ✅ Importé *${r.creados} producto${r.creados === 1 ? '' : 's'}*.` : 'No se pudo importar ningún producto.',
    ...(r.categoriasNuevas.length > 0 ? [`Creé las categorías: ${r.categoriasNuevas.join(', ')}.`] : []),
    ...(r.fallidos.length > 0
      ? [`No entraron ${r.fallidos.length}:`, ...r.fallidos.slice(0, 5).map((f) => `• Fila ${f.fila}, ${f.nombre}: ${f.error}`), ...(r.fallidos.length > 5 ? [`… y ${r.fallidos.length - 5} más.`] : [])]
      : []),
    ...(r.creados > 0 ? [`Las fotos las sumás desde Productos en el panel. Tu tienda: https://${subdominio}.orbita.site`] : []),
  ];
  return partes.join('\n');
}

function filasConError(errores: ErrorFila[]): string {
  const n = new Set(errores.map((e) => e.fila)).size;
  return `${n} fila${n === 1 ? '' : 's'}`;
}

function erroresEnTexto(errores: ErrorFila[]): string {
  if (errores.length === 0) return '';
  const lineas = errores.slice(0, 5).map((e) => `• Fila ${e.fila}, ${e.columna}: ${e.mensaje}`);
  return `\n${lineas.join('\n')}${errores.length > 5 ? `\n… y ${errores.length - 5} errores más.` : ''}`;
}

function mensajeDe(e: HttpException): string {
  const r = e.getResponse();
  if (typeof r === 'string') return r;
  const m = (r as { message?: unknown }).message;
  return Array.isArray(m) ? String(m[0]) : typeof m === 'string' ? m : e.message;
}
