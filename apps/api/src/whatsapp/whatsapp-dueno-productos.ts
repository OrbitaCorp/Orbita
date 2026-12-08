import { HttpException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { CategoriesService } from '../categories/categories.service';
import { CreateProductDto } from '../products/dto/create-product.dto';
import { validarConDto } from '../orbi/tools/acciones/validar-args';
import { cargarCategorias, type Candidato } from '../orbi/tools/acciones/resolver-nombres';
import { describeError } from '../common/utils/describe-error.util';
import { WhatsappMediosService } from './whatsapp-medios.service';
import type { BorradorProducto } from './whatsapp-dueno-borrador';

// Crea el producto que el dueño armó por WhatsApp. Usa el MISMO servicio que el formulario del panel (ProductsService.create, con
// el mismo DTO y las mismas validaciones: nombre repetido, categoría de la tienda, precios, stock para publicar…) y las mismas fotos
// (ProductsService.addImage: las pasa a WebP y las guarda como las de la tienda). Así lo que se carga por acá no puede divergir del
// formulario.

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

  /** El producto del borrador, publicado o como borrador. Si algo no pasa las validaciones del formulario, devuelve el motivo y NO crea nada. */
  async crear(businessId: string, b: BorradorProducto, publicar: boolean): Promise<ResultadoDeCrear> {
    if (!b.nombre || b.precio === undefined || !b.categoria) return { ok: false, error: 'Todavía faltan datos del producto.' };
    const vidriera = await this.esVidriera(businessId);
    const porPedido = b.porPedido === true;
    // Misma forma que arma el formulario para un producto sin variantes: una sola fila con el stock general.
    const stock = porPedido ? {} : vidriera && b.stock === undefined ? { showStock: false } : { initialStock: b.stock ?? 0, ...(vidriera ? { showStock: true } : {}) };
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
      specs: [],
      variants: [{ price: b.precio, ...(b.precioAnterior !== undefined ? { comparePrice: b.precioAnterior } : {}), optionValues: [], ...stock, stockMin: 0 }],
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

    // Las fotos, una por una: si alguna falla el producto ya está creado y se avisa cuántas entraron.
    let subidas = 0;
    for (const [i, foto] of b.fotos.entries()) {
      try {
        const buffer = await this.medios.leerFotoPropia(businessId, foto.url);
        if (!buffer) continue;
        await this.productos.addImage(businessId, id, { isPrimary: i === 0 } as never, { buffer, mimetype: 'image/jpeg', originalname: `whatsapp-${i + 1}.jpg` });
        subidas++;
      } catch (e) {
        this.logger.warn(`No se pudo guardar la foto ${i + 1} del producto ${id}: ${describeError(e)}`);
      }
    }
    return { ok: true, id, estado: publicar ? 'PUBLISHED' : 'DRAFT', fotosSubidas: subidas, fotosTotal: b.fotos.length };
  }
}

/** El mensaje de un error de validación (BadRequest, Conflict…) para decírselo al dueño tal cual. */
function mensajeDe(e: HttpException): string {
  const r = e.getResponse();
  if (typeof r === 'string') return r;
  const m = (r as { message?: unknown }).message;
  return Array.isArray(m) ? String(m[0]) : typeof m === 'string' ? m : e.message;
}
