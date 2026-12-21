import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CuotaService } from '../common/cuota/cuota.service';
import { AI_ASSIST_DIA_NEGOCIO } from '../common/cuota/limites';
import { describeError } from '../common/utils/describe-error.util';
import { SELECT_DIRECCION_DE_LA_TIENDA, linksDeLaTienda } from '../common/utils/links-de-la-tienda';
import { ImageStudioService } from '../image-studio/image-studio.service';
import { armarPlaca } from '../image-studio/placa';
import { cargarProductos } from '../orbi/tools/acciones/resolver-nombres';
import { ProductAiService } from '../products/product-ai.service';
import { WhatsappMediosService } from './whatsapp-medios.service';
import { IMAGENES_POR_DIA, NO_SE_PUDO, TOPE_DE_IMAGENES, productoDeLaCharla, productoNombrado, type PedidoDeImagen } from './whatsapp-dueno-imagen';

// Lo que Orbi hace con la foto que manda el dueño por WhatsApp. Reusa lo del panel: el escaneo de "Nuevo producto" (nombre,
// categoría y descripción) y "Fondo con IA" (recorte local y Workers AI). Todo es del paquete Avanzado.

/** El escaneo se espera dentro del pedido de WhatsApp: si la IA no contestó en este tiempo, Orbi pregunta como antes. */
const TIEMPO_MAX_MIRAR_MS = 15_000;
/** De ese tiempo, lo que se espera a Gemini; el resto alcanza para el respaldo (Groq contesta en 2 a 4 segundos). */
const TIEMPO_MAX_GEMINI_MS = 9_000;

export interface DatosDeLaFoto {
  nombre?: string;
  descripcion?: string;
  categoria?: { id: string; nombre: string };
  /** Hay una mano sosteniendo el producto. undefined: no lo dijo. */
  mano?: boolean;
}

export interface ProductoParaLaImagen {
  producto?: { id: string; nombre: string; precio: number; foto: string | null };
  varios?: string[];
}

@Injectable()
export class WhatsappDuenoImagenService {
  private readonly logger = new Logger(WhatsappDuenoImagenService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cuota: CuotaService,
    private readonly medios: WhatsappMediosService,
    private readonly estudio: ImageStudioService,
    private readonly ia: ProductAiService,
  ) {}

  /** Qué se ve en la foto. Mejor esfuerzo: null si no se pudo (sin cuota, la IA caída, una foto que no se lee). */
  async mirarFoto(businessId: string, url: string, categorias: { id: string; name: string }[]): Promise<DatosDeLaFoto | null> {
    let corte: NodeJS.Timeout | undefined;
    try {
      const buffer = await this.medios.leerFotoPropia(businessId, url);
      if (!buffer || !(await this.cuota.consumir(`ai-assist:${businessId}`, AI_ASSIST_DIA_NEGOCIO))) return null;
      const r = await Promise.race([
        this.ia.scanProductImage(businessId, { buffer, mimetype: 'image/jpeg', originalname: 'whatsapp.jpg' } as Express.Multer.File, TIEMPO_MAX_GEMINI_MS),
        new Promise<null>((ok) => {
          corte = setTimeout(() => ok(null), TIEMPO_MAX_MIRAR_MS);
        }),
      ]);
      if (!r) return null;
      const categoria = categorias.find((c) => c.id === r.suggestedCategoryId);
      return {
        ...(r.name && r.name !== 'Producto escaneado' ? { nombre: r.name } : {}),
        ...(r.description ? { descripcion: r.description } : {}),
        ...(categoria ? { categoria: { id: categoria.id, nombre: categoria.name } } : {}),
        ...(r.heldByHand !== undefined ? { mano: r.heldByHand } : {}),
      };
    } catch (e) {
      this.logger.warn(`No se pudo mirar la foto del dueño (${businessId}): ${describeError(e)}`);
      return null;
    } finally {
      clearTimeout(corte);
    }
  }

  /** Trabaja la foto (fondo, mano) y la deja guardada. Gasta una de las imágenes del día. */
  async trabajar(businessId: string, p: PedidoDeImagen, rehacer = false): Promise<{ ok: true; limpia: string; motor: 'ia' | 'recorte' } | { ok: false; error: string }> {
    const buffer = p.foto ? await this.medios.leerFotoPropia(businessId, p.foto) : null;
    if (!buffer) return { ok: false, error: 'No pude abrir esa foto. Mandámela de nuevo.' };
    if (!(await this.cuota.consumir(`whatsapp-imagen:${businessId}`, IMAGENES_POR_DIA))) return { ok: false, error: TOPE_DE_IMAGENES };
    try {
      const r = await this.estudio.imagenParaPublicar(businessId, { buffer, mimetype: 'image/jpeg' }, {
        ...(p.estilo ? { estilo: p.estilo } : {}),
        ...(p.escena ? { escena: p.escena } : {}),
        // Si no se pudo mirar la foto, la IA sirve para los dos casos (con mano o sin).
        limpiar: p.limpiar ?? true,
        rehacer,
      });
      return { ok: true, limpia: await this.medios.guardarImagenDeOrbi(businessId, r.buffer), motor: r.motor };
    } catch (e) {
      this.logger.error(`No se pudo armar la imagen del dueño (${businessId}): ${describeError(e)}`);
      return { ok: false, error: NO_SE_PUDO };
    }
  }

  /** La imagen que se le manda: con el nombre y el precio abajo, o la foto trabajada sola. Null si no se pudo. */
  async terminar(businessId: string, p: PedidoDeImagen): Promise<string | null> {
    if (!p.limpia) return null;
    if (!p.conPrecio || !p.precio) return p.limpia;
    try {
      const [foto, negocio] = await Promise.all([
        this.medios.leerFotoPropia(businessId, p.limpia),
        this.prisma.business.findFirst({ where: { id: businessId }, select: SELECT_DIRECCION_DE_LA_TIENDA }),
      ]);
      if (!foto) return null;
      const direccion = negocio ? linksDeLaTienda(negocio).portada.replace('https://', '') : undefined;
      return await this.medios.guardarImagenDeOrbi(businessId, await armarPlaca({ foto, nombre: p.nombre, precio: p.precio, direccion }));
    } catch (e) {
      this.logger.error(`No se pudo escribir el precio en la imagen (${businessId}): ${describeError(e)}`);
      return null;
    }
  }

  /** El producto de la tienda que nombró, con su foto principal y su precio. */
  async buscarProducto(businessId: string, texto: string): Promise<ProductoParaLaImagen> {
    return this.conSusDatos(businessId, productoNombrado(texto, await cargarProductos(this.prisma, businessId)));
  }

  /** "Una imagen de eso": el producto del que venían hablando. `textos`, del más nuevo al más viejo. */
  async productoDeLaCharla(businessId: string, textos: string[]): Promise<ProductoParaLaImagen> {
    if (textos.length === 0) return {};
    return this.conSusDatos(businessId, productoDeLaCharla(textos, await cargarProductos(this.prisma, businessId)));
  }

  async productoPorId(businessId: string, id: string): Promise<ProductoParaLaImagen> {
    return this.conSusDatos(businessId, { uno: { id } });
  }

  private async conSusDatos(businessId: string, r: { uno?: { id: string }; varios?: { name: string }[] }): Promise<ProductoParaLaImagen> {
    if (!r.uno) return r.varios ? { varios: r.varios.map((v) => v.name) } : {};
    const p = await this.prisma.product.findFirst({
      where: { id: r.uno.id, businessId, deletedAt: null },
      select: { id: true, name: true, basePrice: true, images: { select: { url: true }, orderBy: [{ isPrimary: 'desc' }, { position: 'asc' }], take: 1 } },
    });
    if (!p) return {};
    const foto = p.images[0] ? await this.medios.prepararFotoDeProducto(businessId, p.images[0].url) : null;
    return { producto: { id: p.id, nombre: p.name, precio: Number(p.basePrice), foto } };
  }
}
