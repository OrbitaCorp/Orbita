import { HttpException, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LLM_ADAPTER_DUENO, type LlmAdapter, type LlmUsage } from '../orbi/llm/llm-adapter.interface';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { CategoriesService } from '../categories/categories.service';
import { CreateProductDto } from '../products/dto/create-product.dto';
import { validarConDto } from '../orbi/tools/acciones/validar-args';
import { describeError } from '../common/utils/describe-error.util';
import {
  ArchivoInvalido, armarProductos, leerExcel, leerFilasDeTexto, pareceTablaPegada, plano, type ErrorFila, type FilaCruda, type ProductoImportable,
} from '../products/importacion/excel-productos';
import {
  aplicarStockPorVariante, esDeLaPlantilla, filasDesdeLeidos, productosDesdeTabla, tablaDeExcel, tablaDeTexto, type FilasArmadas, type Tabla,
} from '../products/importacion/tabla-libre';
import { MAX_CARACTERES_DE_LISTA, MAX_PRODUCTOS_DE_TEXTO, extraerProductos, mapearColumnas } from './whatsapp-dueno-lectura-ia';

// Importar muchos productos juntos por WhatsApp: el dueño manda el Excel de la plantilla (o un .csv), o pega las filas
// copiadas de una planilla. Se lee y se valida con la MISMA lógica que la importación del panel
// (products/importacion/excel-productos.ts), se le muestra un resumen con los errores, y recién cuando toca "Importar" se
// crean las categorías que falten y los productos, con el mismo servicio y DTO que el formulario.
//
// Si no es la plantilla (un Excel con otras columnas, una lista del bloc de notas, un texto largo), la IA dice qué es cada columna
// o saca los productos del texto (whatsapp-dueno-lectura-ia.ts), y de ahí sigue igual: las mismas validaciones y el mismo resumen,
// más el botón "Ver en Excel" para que lo revise en la plantilla antes de importar.

/** Más que esto, mejor desde el panel: cada producto se crea dentro del pedido del webhook. */
export const MAX_PRODUCTOS_POR_WHATSAPP = 300;
export const MAX_BYTES_EXCEL = 5 * 1024 * 1024;
const EN_PARALELO = 4;

/** Lo que queda guardado entre el resumen y el "Importar" (columna whatsapp_owner_numbers.importacion). */
export interface ImportacionPendiente {
  /** `fotos`: las que mandó el dueño de ese producto (la tanda por foto, whatsapp-dueno-tanda.ts). */
  productos: (Pick<ProductoImportable, 'nombre' | 'categoria' | 'fila' | 'input'> & { fotos?: string[] })[];
  creadaAt: string;
  /** No venía en la plantilla: lo acomodó Orbi (con IA). Se ofrece "Ver en Excel". */
  acomodado?: boolean;
}

/**
 * Después de importar, Orbi pide las fotos de cada producto creado, de a uno (misma columna, otra forma). Las que manda se suman a
 * ese producto; "Saltar" pasa al siguiente y "Terminar" corta.
 */
export interface RondaDeFotos {
  ronda: { productos: { id: string; nombre: string }[]; indice: number; conFotos: number };
  creadaAt: string;
}

export const esImportacionPendiente = (x: unknown): x is ImportacionPendiente => !!x && typeof x === 'object' && Array.isArray((x as { productos?: unknown }).productos);
export const esRondaDeFotos = (x: unknown): x is RondaDeFotos => !!x && typeof x === 'object' && !!(x as { ronda?: unknown }).ronda && Array.isArray((x as RondaDeFotos).ronda.productos);

export type Lectura =
  | { ok: true; pendiente: ImportacionPendiente; resumen: string; usos: LlmUsage[] }
  | { ok: false; error: string; usos: LlmUsage[] };

export interface ResultadoDeImportar {
  creados: number;
  /** Los creados, en el orden del archivo (para pedirles las fotos). */
  nuevos: { id: string; nombre: string; fotos?: string[] }[];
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
    // Sin IA (tests, o un entorno sin claves) solo se lee la plantilla, como antes.
    @Optional() @Inject(LLM_ADAPTER_DUENO) private readonly llm?: Pick<LlmAdapter, 'streamChat'>,
    @Optional() private readonly config?: ConfigService,
  ) {}

  /**
   * Lee el archivo (xlsx o csv), las filas pegadas o el texto con la lista, y arma el resumen para confirmar. No crea nada.
   * `pistas`: lo que el dueño escribió junto ("todos van en Ropa", "ponele 40% de ganancia"). `publicar`: los que se pueden publicar
   * salen publicados (vienen con su foto); sin eso, como borrador hasta tenerla.
   */
  async leer(businessId: string, fuente: ({ archivo: Buffer; nombre: string } | { texto: string }) & { pistas?: string; publicar?: boolean }): Promise<Lectura> {
    const usos: LlmUsage[] = [];
    let lectura: ReturnType<typeof armarProductos>;
    let avisos: string[] = [];
    let acomodado = false;
    try {
      const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { mode: true } });
      const vidriera = negocio?.mode === 'SHOWCASE';
      const armado = await this.armar(businessId, fuente, vidriera, usos);
      if ('error' in armado) return { ok: false, error: armado.error, usos };
      lectura = armado.lectura;
      if (fuente.publicar) {
        for (const p of lectura.productos) {
          if (p.publicado || (!vidriera && p.stockTotal <= 0)) continue;
          p.publicado = true;
          p.input.status = 'PUBLISHED';
        }
      }
      avisos = armado.avisos;
      acomodado = armado.acomodado;
    } catch (e) {
      if (e instanceof ArchivoInvalido) return { ok: false, error: e.message, usos };
      this.logger.warn(`No se pudo leer la importación por WhatsApp (${businessId}): ${describeError(e)}`);
      return { ok: false, error: 'No pude leer el archivo. Mandame un Excel (.xlsx) o un .csv, o escribime la lista de productos (uno por renglón, con su precio).', usos };
    }

    if (lectura.productos.length === 0) {
      return { ok: false, error: `No hay ningún producto listo para importar.${erroresEnTexto(lectura.errores)}`, usos };
    }
    if (lectura.productos.length > MAX_PRODUCTOS_POR_WHATSAPP) {
      return { ok: false, error: `Son ${lectura.productos.length} productos: por WhatsApp entran hasta ${MAX_PRODUCTOS_POR_WHATSAPP} por vez. Partilo en partes, o importalo desde Productos → Importar en el panel.`, usos };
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
      ...avisos,
      ...(lectura.errores.length > 0 ? [`Ojo: ${filasConError(lectura.errores)} con errores no se van a importar.${erroresEnTexto(lectura.errores, acomodado)}`] : []),
      ...(acomodado ? ['Si querés revisarlo antes, tocá *Ver en Excel* y te lo mando en la plantilla.'] : []),
    ];
    return {
      ok: true,
      resumen: partes.join('\n'),
      usos,
      pendiente: {
        productos: lectura.productos.map((p) => ({ nombre: p.nombre, categoria: p.categoria, fila: p.fila, input: p.input })),
        creadaAt: new Date().toISOString(),
        ...(acomodado ? { acomodado: true } : {}),
      },
    };
  }

  /**
   * De la fuente a productos validados. La plantilla (o filas en su orden, sin errores) se lee sin IA; lo demás pasa por la IA
   * (columnas de otra planilla, o los productos de un texto) y después por la MISMA validación.
   */
  private async armar(
    businessId: string,
    fuente: ({ archivo: Buffer; nombre: string } | { texto: string }) & { pistas?: string },
    vidriera: boolean,
    usos: LlmUsage[],
  ): Promise<{ lectura: ReturnType<typeof armarProductos>; avisos: string[]; acomodado: boolean } | { error: string }> {
    const pistas = fuente.pistas ?? '';
    const esXlsx = 'archivo' in fuente && !/\.(csv|txt)$/i.test(fuente.nombre);
    const texto = 'texto' in fuente ? fuente.texto : esXlsx ? '' : fuente.archivo.toString('utf8');
    const tabla: Tabla | null = esXlsx ? await tablaDeExcel((fuente as { archivo: Buffer }).archivo) : pareceTablaPegada(texto) || pareceCsv(texto) ? tablaDeTexto(texto) : null;
    const comoPlantilla = (filas: FilaCruda[]) => ({ lectura: armarProductos(filas, { vidriera }), avisos: [], acomodado: false });

    if (tabla) {
      if (esDeLaPlantilla(tabla)) return comoPlantilla(esXlsx ? await leerExcel((fuente as { archivo: Buffer }).archivo) : leerFilasDeTexto(texto));
      // Filas sin títulos en el orden de la plantilla (lo que ya andaba): si se leen sin errores, no hace falta la IA.
      if (!esXlsx) {
        const directo = (() => { try { return armarProductos(leerFilasDeTexto(texto), { vidriera }); } catch { return null; } })();
        if (directo && directo.productos.length > 0 && directo.errores.length === 0) return { lectura: directo, avisos: [], acomodado: false };
      }
      if (!this.llm) return comoPlantilla(esXlsx ? await leerExcel((fuente as { archivo: Buffer }).archivo) : leerFilasDeTexto(texto));
      const r = await mapearColumnas({ llm: this.llm, modelo: this.modelo, tabla, pistas });
      usos.push(...r.usos);
      if (!r.valor) return { error: 'No me di cuenta qué columna es cada cosa. ¿Me decís en qué columna está el nombre, el precio y el stock? O mandame la plantilla completa (pedime "la plantilla" y te la paso).' };
      const leidos = productosDesdeTabla(tabla, r.valor);
      if (leidos.length === 0) return { error: 'No encontré productos en el archivo. ¿Está en la primera hoja?' };
      return this.validar(filasDesdeLeidos(leidos, r.valor), vidriera);
    }

    if (!this.llm) return comoPlantilla(leerFilasDeTexto(texto));
    if (texto.length > MAX_CARACTERES_DE_LISTA) {
      return { error: `El texto es muy largo para leerlo de una vez (hasta ${MAX_CARACTERES_DE_LISTA.toLocaleString('es-AR')} caracteres). Mandámelo en partes, o pasalo a la plantilla (pedime "la plantilla").` };
    }
    const categorias = (await this.prisma.category.findMany({ where: { businessId }, select: { name: true }, take: 60 })).map((c) => c.name);
    const r = await extraerProductos({ llm: this.llm, modelo: this.modelo, texto: [pistas, texto].filter(Boolean).join('\n'), categorias });
    usos.push(...r.usos);
    if (!r.valor) return { error: 'No encontré productos en lo que me mandaste. Escribilos uno por renglón, con el nombre y el precio (y el stock si lo tenés).' };
    const armadas = filasDesdeLeidos(r.valor.productos, r.valor);
    if (r.valor.productos.length >= MAX_PRODUCTOS_DE_TEXTO) armadas.avisos.push(`Leí los primeros ${MAX_PRODUCTOS_DE_TEXTO}: el resto mandámelo en otro mensaje, o en Excel.`);
    return this.validar(armadas, vidriera);
  }

  private validar(a: FilasArmadas, vidriera: boolean) {
    const lectura = armarProductos(a.filas, { vidriera });
    aplicarStockPorVariante(lectura, a.stockPorVariante);
    // El stock por variante se aplica después de validar: "para publicar necesita stock" se vuelve a mirar con el total real.
    for (const p of lectura.productos) {
      if (p.publicado && !vidriera && p.stockTotal <= 0) {
        p.publicado = false;
        p.input.status = 'DRAFT';
      }
    }
    return { lectura, avisos: a.avisos, acomodado: true };
  }

  private get modelo(): string | undefined {
    return this.config?.get<string>('ORBI_MODEL_DUENO') ?? undefined;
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
    const nuevos: { id: string; nombre: string; fila: number; fotos?: string[] }[] = [];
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
          const creado = (await this.productos.create(businessId, valido.valor)) as { id?: string } | undefined;
          creados++;
          if (creado?.id) nuevos.push({ id: creado.id, nombre: p.nombre, fila: p.fila, ...(p.fotos?.length ? { fotos: p.fotos } : {}) });
        } catch (e) {
          fallidos.push({ fila: p.fila, nombre: p.nombre, error: e instanceof HttpException ? mensajeDe(e) : 'no se pudo crear' });
          if (!(e instanceof HttpException)) this.logger.error(`Falló un producto importado por WhatsApp (${businessId}): ${describeError(e)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: EN_PARALELO }, trabajador));
    return {
      creados,
      nuevos: nuevos.sort((a, b) => a.fila - b.fila).map(({ fila: _f, ...n }) => n),
      fallidos: fallidos.sort((a, b) => a.fila - b.fila),
      categoriasNuevas,
    };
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
    ...(r.creados > 0 ? [`Tu tienda: https://${subdominio}.orbita.site`] : []),
  ];
  return partes.join('\n');
}

function filasConError(errores: ErrorFila[]): string {
  const n = new Set(errores.map((e) => e.fila)).size;
  return `${n} fila${n === 1 ? '' : 's'}`;
}

/** Un .csv o un texto con columnas: la mayoría de los renglones con el mismo separador. */
function pareceCsv(t: string): boolean {
  const lineas = t.split(/\r?\n/).filter((l) => l.trim());
  if (lineas.length < 2) return false;
  return [';', ','].some((sep) => {
    const n = lineas[0].split(sep).length;
    return n >= 3 && lineas.filter((l) => l.split(sep).length === n).length >= Math.ceil(lineas.length * 0.8);
  });
}

function erroresEnTexto(errores: ErrorFila[], acomodado = false): string {
  if (errores.length === 0) return '';
  // Lo acomodó Orbi: la "fila" es el número de producto en su lista, no una fila del archivo del dueño.
  const donde = acomodado ? 'Producto' : 'Fila';
  const lineas = errores.slice(0, 5).map((e) => `• ${donde} ${e.fila}, ${e.columna}: ${e.mensaje}`);
  return `\n${lineas.join('\n')}${errores.length > 5 ? `\n… y ${errores.length - 5} errores más.` : ''}`;
}

function mensajeDe(e: HttpException): string {
  const r = e.getResponse();
  if (typeof r === 'string') return r;
  const m = (r as { message?: unknown }).message;
  return Array.isArray(m) ? String(m[0]) : typeof m === 'string' ? m : e.message;
}
