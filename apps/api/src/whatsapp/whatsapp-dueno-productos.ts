import { HttpException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { CategoriesService } from '../categories/categories.service';
import { CreateProductDto } from '../products/dto/create-product.dto';
import { validarConDto } from '../orbi/tools/acciones/validar-args';
import { PRODUCTO, cargarCategorias, cargarProductos, invalidoDeResolucion, resolverNombre, type Candidato } from '../orbi/tools/acciones/resolver-nombres';
import { describeError } from '../common/utils/describe-error.util';
import { WhatsappMediosService } from './whatsapp-medios.service';
import { normal, opcionConFotos, type BorradorProducto, type DestinoDeFotos, type FotoDelBorrador } from './whatsapp-dueno-borrador';

// Crea el producto que el dueño armó por WhatsApp. Usa el MISMO servicio que el formulario del panel (ProductsService.create, con
// el mismo DTO y las mismas validaciones: nombre repetido, categoría de la tienda, precios, stock para publicar…) y las mismas fotos
// (ProductsService.addImage: las pasa a WebP y las guarda como las de la tienda). Así lo que se carga por acá no puede divergir del
// formulario.

export type ResultadoDeFotos = { ok: true; subidas: number; total: number; borradas: number } | { ok: false; error: string };

export type ResultadoDeCrear =
  | { ok: true; id: string; estado: 'PUBLISHED' | 'DRAFT'; fotosSubidas: number; fotosTotal: number }
  | { ok: false; error: string };

@Injectable()
export class WhatsappDuenoProductosService {
  private readonly logger = new Logger(WhatsappDuenoProductosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly productos: ProductsService,
    private readonly categorias: CategoriesService,
    private readonly medios: WhatsappMediosService,
  ) {}

  cargarCategorias(businessId: string): Promise<Candidato[]> {
    return cargarCategorias(this.prisma, businessId);
  }

  async crearCategoria(businessId: string, nombre: string): Promise<Candidato> {
    const c = await this.categorias.create(businessId, { name: nombre } as never);
    return { id: (c as { id: string }).id, name: nombre };
  }

  async esVidriera(businessId: string): Promise<boolean> {
    const n = await this.prisma.business.findUnique({ where: { id: businessId }, select: { mode: true } });
    return n?.mode === 'SHOWCASE';
  }

  async esTurismo(businessId: string): Promise<boolean> {
    const n = await this.prisma.business.findUnique({ where: { id: businessId }, select: { industry: true } });
    return (n?.industry ?? '').toLowerCase() === 'turismo';
  }

  /** El producto del borrador, publicado o como borrador. Si algo no pasa las validaciones del formulario, devuelve el motivo y NO crea nada. */
  async crear(businessId: string, b: BorradorProducto, publicar: boolean): Promise<ResultadoDeCrear> {
    if (!b.nombre || b.precio === undefined || !b.categoria) return { ok: false, error: 'Todavía faltan datos del producto.' };
    const vidriera = await this.esVidriera(businessId);
    const turismo = await this.esTurismo(businessId);
    const porPedido = turismo || b.porPedido === true;
    // Misma forma que arma el formulario: el stock de cada fila (en una vidriera, vacío = no se muestra).
    const stockDe = (s: number | undefined) => (porPedido ? {} : vidriera && s === undefined ? { showStock: false } : { initialStock: s ?? 0, ...(vidriera ? { showStock: true } : {}) });
    const opciones = b.opciones ?? [];
    const conVariantes = opciones.length > 0 && (b.variantes?.length ?? 0) > 0;
    const visual = conVariantes ? opcionConFotos(b) : null;
    const tachado = (precio: number) => (b.precioAnterior !== undefined && b.precioAnterior > precio ? { comparePrice: b.precioAnterior } : {});
    const variants = conVariantes
      ? b.variantes!.map((v) => {
          const precio = v.precio ?? b.precio!;
          return { price: precio, ...tachado(precio), ...(v.costo !== undefined ? { cost: v.costo } : {}), optionValues: v.valores, ...stockDe(v.stock), stockMin: 0 };
        })
      : [{ price: b.precio, ...tachado(b.precio), optionValues: [], ...stockDe(b.stock), stockMin: 0 }];
    const dto = {
      name: b.nombre,
      ...(b.descripcion ? { description: b.descripcion } : {}),
      categoryId: b.categoria.id,
      basePrice: b.precio,
      ...(b.precioAnterior !== undefined ? { comparePrice: b.precioAnterior } : {}),
      ...(b.costo !== undefined ? { cost: b.costo } : {}),
      status: publicar ? 'PUBLISHED' : 'DRAFT',
      photoType: 'flat',
      byOrder: porPedido,
      specs: (b.caracteristicas ?? []).map((c) => ({ label: c.nombre, value: c.valor })),
      ...(conVariantes ? { options: opciones.map((o, i) => ({ name: o.nombre, values: o.valores, isVisual: i === visual })) } : {}),
      variants,
    };

    const valido = await validarConDto(CreateProductDto, dto);
    if (!valido.ok) return { ok: false, error: valido.error };

    let id: string;
    try {
      id = ((await this.productos.create(businessId, valido.valor)) as { id: string }).id;
    } catch (e) {
      if (e instanceof HttpException) return { ok: false, error: mensajeDe(e) };
      this.logger.error(`No se pudo crear el producto por WhatsApp (${businessId}): ${describeError(e)}`);
      return { ok: false, error: 'No se pudo crear el producto ahora.' };
    }

    // Las fotos: primero las generales (la primera, principal) y después las de cada color. Si alguna falla, el producto ya está
    // creado y se avisa cuántas entraron.
    const valores = visual !== null ? await this.valoresConFotos(businessId, id) : new Map<string, string>();
    const generales = b.fotos.filter((f) => !f.valor || !valores.has(normal(f.valor)));
    const deValor = b.fotos.filter((f) => f.valor && valores.has(normal(f.valor)));
    const subidas = await this.subirFotos(businessId, id, [
      ...generales.map((f, i) => ({ foto: f, isPrimary: i === 0 })),
      ...deValor.map((f, i) => ({ foto: f, isPrimary: generales.length === 0 && i === 0, optionValueId: valores.get(normal(f.valor!)) })),
    ]);
    return { ok: true, id, estado: publicar ? 'PUBLISHED' : 'DRAFT', fotosSubidas: subidas, fotosTotal: b.fotos.length };
  }

  /** Un producto ya cargado por su nombre, con los valores de sus variantes (para mandarle fotos de un color). */
  async buscarProducto(businessId: string, nombre: string): Promise<{ ok: true; id: string; nombre: string; valores: string[] } | { ok: false; error: string }> {
    const r = resolverNombre(nombre, await cargarProductos(this.prisma, businessId));
    if (!r.ok) {
      const inv = invalidoDeResolucion('producto', nombre, r, PRODUCTO);
      return { ok: false, error: `${inv.motivo}${inv.opciones?.length ? ` (${inv.opciones.slice(0, 8).join(', ')})` : ''}.` };
    }
    const opciones = await this.prisma.productOption.findMany({ where: { productId: r.entidad.id, product: { businessId } }, select: { values: { select: { value: true } } } });
    return { ok: true, id: r.entidad.id, nombre: r.entidad.name, valores: opciones.flatMap((o) => o.values.map((v) => v.value)) };
  }

  /**
   * Las fotos que el dueño mandó para un producto que ya existe. "reemplazar" borra antes las que tiene (las generales, o las de ese
   * color). Usa los mismos métodos que el editor de fotos del panel (addImage y removeImage).
   */
  async aplicarFotos(businessId: string, destino: DestinoDeFotos, fotos: FotoDelBorrador[]): Promise<ResultadoDeFotos> {
    const producto = await this.prisma.product.findFirst({
      where: { id: destino.productoId, businessId, deletedAt: null },
      select: { id: true, images: { select: { id: true, optionValueId: true, isPrimary: true } }, options: { select: { id: true, isVisual: true, values: { select: { id: true, value: true } } } } },
    });
    if (!producto) return { ok: false, error: 'Ese producto ya no existe.' };
    let optionValueId: string | null = null;
    if (destino.valor) {
      const opcion = producto.options.find((o) => o.values.some((v) => normal(v.value) === normal(destino.valor!)));
      const valor = opcion?.values.find((v) => normal(v.value) === normal(destino.valor!));
      if (!opcion || !valor) return { ok: false, error: `"${destino.nombre}" ya no tiene la variante ${destino.valor}.` };
      if (!opcion.isVisual) {
        // Las fotos por valor van en UNA sola opción del producto (la "visual"). Si ninguna lo es, pasa a serlo esta, como en el panel.
        if (producto.options.some((o) => o.isVisual)) return { ok: false, error: `Las fotos de "${destino.nombre}" van por otra variante: cargalas desde el panel.` };
        await this.prisma.productOption.updateMany({ where: { id: opcion.id, productId: producto.id, product: { businessId } }, data: { isVisual: true } });
      }
      optionValueId = valor.id;
    }
    let borradas = 0;
    if (destino.modo === 'reemplazar') {
      for (const img of producto.images.filter((i) => i.optionValueId === optionValueId)) {
        try {
          await this.productos.removeImage(businessId, producto.id, img.id);
          borradas++;
        } catch (e) {
          this.logger.warn(`No se pudo borrar la foto ${img.id} de ${producto.id}: ${describeError(e)}`);
        }
      }
    }
    const quedaPrincipal = !destino.principal && destino.modo === 'agregar' && producto.images.some((i) => i.isPrimary);
    const subidas = await this.subirFotos(
      businessId,
      producto.id,
      fotos.map((f, i) => ({ foto: f, isPrimary: !optionValueId && !quedaPrincipal && i === 0, ...(optionValueId ? { optionValueId } : {}) })),
    );
    return { ok: true, subidas, total: fotos.length, borradas };
  }

  /** Los valores de la opción con fotos del producto recién creado: valor normalizado → id. */
  private async valoresConFotos(businessId: string, productId: string): Promise<Map<string, string>> {
    const valores = await this.prisma.productOptionValue.findMany({ where: { option: { productId, isVisual: true, product: { businessId } } }, select: { id: true, value: true } });
    return new Map(valores.map((v) => [normal(v.value), v.id]));
  }

  private async subirFotos(businessId: string, productId: string, fotos: { foto: FotoDelBorrador; isPrimary: boolean; optionValueId?: string }[]): Promise<number> {
    let subidas = 0;
    for (const [i, f] of fotos.entries()) {
      try {
        const buffer = await this.medios.leerFotoPropia(businessId, f.foto.url);
        if (!buffer) continue;
        const dto = { isPrimary: f.isPrimary, ...(f.optionValueId ? { optionValueId: f.optionValueId } : {}) };
        await this.productos.addImage(businessId, productId, dto as never, { buffer, mimetype: 'image/jpeg', originalname: `whatsapp-${i + 1}.jpg` });
        subidas++;
      } catch (e) {
        this.logger.warn(`No se pudo guardar la foto ${i + 1} del producto ${productId}: ${describeError(e)}`);
      }
    }
    return subidas;
  }
}

/** El mensaje de un error de validación (BadRequest, Conflict…) para decírselo al dueño tal cual. */
function mensajeDe(e: HttpException): string {
  const r = e.getResponse();
  if (typeof r === 'string') return r;
  const m = (r as { message?: unknown }).message;
  return Array.isArray(m) ? String(m[0]) : typeof m === 'string' ? m : e.message;
}
