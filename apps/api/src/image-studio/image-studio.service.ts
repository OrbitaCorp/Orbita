import { BadRequestException, ForbiddenException, Injectable, InternalServerErrorException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';
import { BusinessesService } from '../businesses/businesses.service';
import { BackgroundRemovalService } from '../background-removal/background-removal.service';
import { CloudflareImageService } from '../cloudflare/cloudflare-image.service';
import { R2Service } from '../r2/r2.service';
import { ENTRADA_IMAGEN } from '../common/utils/subida-imagen';
import { fondoIaEnMantenimiento, fondoIaMotor, MENSAJE_FONDO_IA_MANTENIMIENTO } from '../common/utils/fondo-ia-mantenimiento';
import {
  BACKGROUND_STYLES,
  DEFAULT_BACKGROUND_STYLE,
  SIN_FONDO_KEY,
  BLANCO_LISO_KEY,
  NEGRO_LISO_KEY,
  type BackgroundStyle,
} from './background-styles';

export interface ImageStudioResult {
  /** Imagen resultante en base64, lista para <img src="data:{mimeType};base64,...">. */
  base64: string;
  mimeType: string;
  /** Solo en generateModelWearing(): el resultado no es determinístico, avisar antes de publicar. */
  advertencia?: string;
}

/**
 * 0..1 — cuánto aro de luz necesita un producto sobre fondo negro, según la
 * luminosidad media (ponderada por alfa) de su RGBA crudo: 1 para productos
 * oscuros (luma <= 40), 0 para claros (luma >= 150).
 */
export function intensidadAroSegunLuminosidad(rgba: Buffer): number {
  let suma = 0;
  let pesos = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a === 0) continue;
    suma += (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) * a;
    pesos += a;
  }
  if (pesos === 0) return 1;
  const luma = suma / pesos;
  return Math.min(1, Math.max(0, 1 - (luma - 40) / 110));
}

/** La imagen para publicar se espera dentro del pedido de WhatsApp: si la IA no contestó en este tiempo, va el recorte. */
const TIEMPO_MAX_IMAGEN_MS = 25_000;

const PROMPT_MODELO_DEFAULT =
  'a photorealistic person wearing this exact garment, natural studio lighting, e-commerce fashion photography, neutral background';

/**
 * Orquesta las dos funciones de imagen del paquete "Avanzado" (RBT — sin
 * ticket puntual todavía, ver resumen de la tarea): fondo generado para
 * fotos de producto, y "prenda en un modelo". Usa Cloudflare Workers AI
 * (Flux) — ver CloudflareImageService para el porqué de Workers AI en vez
 * de Gemini (sin tier gratis para imágenes) o Groq (no genera imágenes).
 */
@Injectable()
export class ImageStudioService {
  private readonly logger = new Logger(ImageStudioService.name);

  constructor(
    private readonly businesses: BusinessesService,
    private readonly backgroundRemoval: BackgroundRemovalService,
    private readonly cloudflareImage: CloudflareImageService,
    private readonly r2: R2Service,
    private readonly config: ConfigService,
  ) {}

  // Fotos YA GUARDADAS de un producto (edición, no alta) llegan como URL, no
  // como archivo — bajarlas desde el NAVEGADOR pega contra CORS del storage;
  // servidor a servidor no hay ese problema. Lo que sí hay que cuidar es
  // SSRF: solo se permite bajar de nuestro propio storage (Supabase o R2),
  // nunca una URL arbitraria que mande el cliente — si no, este endpoint
  // sería un proxy para pegarle a cualquier host desde nuestra IP.
  private async resolverImagenPorUrl(imageUrl: string): Promise<{ buffer: Buffer; mimetype: string }> {
    const supabaseUrl = this.config.get<string>('SUPABASE_URL');
    const r2PublicUrl = this.config.get<string>('R2_PUBLIC_URL');
    const permitido = [supabaseUrl, r2PublicUrl].some((base) => !!base && imageUrl.startsWith(base));
    if (!permitido) throw new BadRequestException('La URL de la imagen no pertenece a este negocio');

    let res: Response;
    try {
      res = await fetch(imageUrl);
    } catch (error) {
      this.logger.error(`No se pudo bajar la imagen guardada (${imageUrl}): ${error}`);
      throw new BadRequestException('No se pudo leer la foto guardada. Probá de nuevo.');
    }
    if (!res.ok) throw new BadRequestException('No se pudo leer la foto guardada. Probá de nuevo.');

    return { buffer: Buffer.from(await res.arrayBuffer()), mimetype: res.headers.get('content-type') || 'image/jpeg' };
  }

  // Mismo helper que ya usan games/social-proof/promo-modal/two-for-one/
  // countdown (BusinessesService.hasActiveAddon) — auditoría interna 09/09
  // (ítem api.common) encontró que varios de esos módulos NO revalidaban el
  // add-on con una query propia distinta, ver audit-seed.ts. No repetir ese
  // error acá con una query de Prisma propia.
  private async requireAddonAvanzado(businessId: string): Promise<void> {
    if (!(await this.businesses.hasActiveAddon(businessId, 'ADVANCED'))) {
      throw new ForbiddenException('ADDON_REQUIRED:ADVANCED');
    }
  }

  // "Sin fondo": siempre el recorte local (ONNX), en los dos modos — ni Gemini ni
  // Workers AI garantizan canal alfa real.
  private async recorteSinFondo(buffer: Buffer, businessId: string): Promise<ImageStudioResult> {
    const png = await this.backgroundRemoval.removeBackground(buffer, businessId);
    return { base64: png.toString('base64'), mimeType: 'image/png' };
  }

  // Elige una de las variantes pre-generadas al azar (no siempre la misma,
  // para que no todos los productos con el mismo estilo se vean idénticos)
  // y la baja de R2. Si R2 no responde (caso raro, no el camino feliz), cae
  // a generar en vivo con Flux en vez de romper el pedido del vendedor —
  // más lento pero mejor que un 500.
  private async obtenerFondoCacheado(style: BackgroundStyle, businessId: string): Promise<Buffer> {
    if (!style.backgroundKeys || style.backgroundKeys.length === 0) {
      return (await this.cloudflareImage.generateImage(style.prompt)).buffer;
    }
    const key = style.backgroundKeys[Math.floor(Math.random() * style.backgroundKeys.length)];
    const url = this.r2.publicUrlDe(key);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (error) {
      this.logger.warn(`No se pudo bajar el fondo cacheado (${url}) para negocio ${businessId}, generando en vivo: ${error}`);
      return (await this.cloudflareImage.generateImage(style.prompt)).buffer;
    }
  }

  private async obtenerFondoParaComposicion(style: BackgroundStyle, businessId: string): Promise<Buffer> {
    if (style.localAsset) {
      const candidates = [
        path.resolve(process.cwd(), style.localAsset),
        path.resolve(process.cwd(), 'apps/api', style.localAsset),
        path.resolve(__dirname, 'assets/fondos', path.basename(style.localAsset)),
        path.resolve(__dirname, '../../src/image-studio/assets/fondos', path.basename(style.localAsset)),
      ];
      for (const p of candidates) {
        if (fs.existsSync(p)) {
          return await fs.promises.readFile(p);
        }
      }
      this.logger.warn(`Asset local no encontrado para ${style.localAsset}, usando fallback`);
    }

    if (style.backgroundKeys && style.backgroundKeys.length > 0) {
      return await this.obtenerFondoCacheado(style, businessId);
    }

    const defaultStyle = BACKGROUND_STYLES[DEFAULT_BACKGROUND_STYLE];
    if (defaultStyle && defaultStyle.backgroundKeys && defaultStyle.backgroundKeys.length > 0) {
      return await this.obtenerFondoCacheado(defaultStyle, businessId);
    }

    return (await this.cloudflareImage.generateImage(style.prompt)).buffer;
  }

  /**
   * Genera un fondo nuevo para una foto de producto, eligiendo un estilo del
   * catálogo curado (ver background-styles.ts — madera, mármol con plantas,
   * calle urbana, lino con flores, etc., cada uno pensado para un rubro
   * distinto: no es lo mismo perfumería que ropa urbana o joyería).
   *
   * A PROPÓSITO no le pide a la IA que edite la foto completa: en pruebas,
   * pedirle a Flux "cambiá el fondo, dejá el producto igual" a veces
   * devolvía un producto distinto (mismo prompt, dos corridas, dos prendas
   * diferentes — no es determinístico; con un prompt de estilo editorial
   * "lino + flores" convirtió unos aros en un colgante). Acá el fondo se
   * genera aparte (texto → imagen, con el tercio central vacío a propósito)
   * y se compone LOCALMENTE con sharp sobre el recorte que ya da
   * BackgroundRemovalService — el producto queda pixel-perfecto, la IA
   * nunca lo toca. Validado a mano con una foto de producto real (remera
   * MLB) contra varios estilos del catálogo — ver resumen de la tarea.
   *
   * Sombra de contacto (feedback real: sin esto el producto "flota" sobre
   * el fondo) — también determinística, no generativa: se difumina la
   * silueta del alfa del recorte y se usa como canal alfa de un negro semi-
   * transparente, desplazada unos px (luz simulada desde arriba-izquierda).
   * Se probó primero pedirle a la IA que ajustara luz/sombra sobre la
   * imagen YA compuesta con una consigna ultra conservadora ("no cambies
   * nada más") — igual reinventó la prenda (remera distinta, logo
   * distinto). Ni con el pedido más chico posible es confiable tocar la
   * imagen con este modelo, así que la sombra queda 100% del lado de sharp.
   *
   * El fondo NO se genera en vivo por default: cada estilo trae 3 variantes
   * ya generadas y subidas a R2 (scripts/image-studio/seed-backgrounds.ts)
   * — se elige una al azar y se compone, sin llamar a Flux ni gastar cuota.
   * Tiene sentido porque el fondo es genérico (centro vacío a propósito, no
   * depende del producto del vendedor) — no hacía falta generarlo de nuevo
   * en cada uso. Si el vendedor escribe una `descripcion` personalizada, ahí
   * sí se genera en vivo (es un pedido que el catálogo pre-armado no cubre).
   *
   * `file` o `imageUrl`, uno de los dos: `file` para una foto pendiente
   * recién subida (alta), `imageUrl` para una YA GUARDADA de un producto en
   * edición — ver resolverImagenPorUrl().
   */
  async generateBackground(
    businessId: string,
    file?: { buffer: Buffer; mimetype: string },
    estilo?: string,
    descripcion?: string,
    imageUrl?: string,
    photoType?: 'flat' | 'volume',
  ): Promise<ImageStudioResult> {
    await this.requireAddonAvanzado(businessId);

    // EN MANTENIMIENTO (24/09/2026, pedido explícito): se está reconstruyendo
    // este pipeline (modo gratis actual + modo premium nuevo con Gemini/
    // Workers AI). El toggle de producto (products.service.ts) queda pausado
    // igual; uploadStorefrontImage() en businesses.service.ts (sliders de
    // Apariencia/Plantillas) NO se toca, sigue andando con el modelo local.
    // Se habilita con FONDO_IA_MANTENIMIENTO=false (ver fondo-ia-mantenimiento.ts).
    if (fondoIaEnMantenimiento()) throw new ServiceUnavailableException(MENSAJE_FONDO_IA_MANTENIMIENTO);

    const origen = file ?? (imageUrl ? await this.resolverImagenPorUrl(imageUrl) : undefined);
    if (!origen) throw new BadRequestException('Falta la imagen a procesar');

    // "Sin fondo": siempre el recorte local (ONNX segmenter)
    if (estilo === SIN_FONDO_KEY) return this.recorteSinFondo(origen.buffer, businessId);

    const key = estilo ?? DEFAULT_BACKGROUND_STYLE;
    const style: BackgroundStyle | undefined = BACKGROUND_STYLES[key];
    if (!style && key !== BLANCO_LISO_KEY && key !== NEGRO_LISO_KEY) throw new BadRequestException('Estilo de fondo inválido');

    // Flujo unificado:
    // 1. Intenta Workers AI (1 solo intento rápido con timeout estricto de 7s).
    // 2. Si falla (error, flag de contenido NSFW, cuota o timeout),
    //    aplica inmediatamente fallback al modelo local pulido (BiRefNet-Lite + sombra orgánica + composición).
    // Fondos lisos (blanco / negro) SIN descripción personalizada: directo al
    // modelo local, sin pasar por Workers AI. Un fondo liso no necesita
    // generación, y Flux (feedback 01/10/2026) redibuja el producto — texto de
    // etiquetas y letreros deformado — y con "rim light" en el prompt dibuja un
    // resplandor ("aurora") del color de la prenda alrededor de toda la
    // silueta. La composición local deja el producto idéntico a la foto.
    if (!descripcion && key === BLANCO_LISO_KEY) return await this.componerFondoBlanco(origen.buffer, businessId);
    if (!descripcion && key === NEGRO_LISO_KEY) return await this.componerFondoNegro(origen.buffer, businessId);

    const prompt = key === BLANCO_LISO_KEY
      ? this.promptFondoBlancoLiso(descripcion)
      : key === NEGRO_LISO_KEY
        ? this.promptFondoNegroLiso(descripcion)
        : this.promptPremium(style!, descripcion);
    let workersResult: { buffer: Buffer; mimeType: string } | null = null;
    let ultimoError: any = null;

    try {
      this.logger.log(`[generateBackground] Consultando Workers AI (estilo: ${key})`);
      const workersPromise = this.cloudflareImage.editImage(prompt, origen.buffer, origen.mimetype, 1);
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('TIMEOUT_WORKERS_AI')), 7000),
      );
      const res = await Promise.race([workersPromise, timeoutPromise]);
      if (res && res.buffer && res.buffer.length > 0) {
        workersResult = res;
      }
    } catch (err: any) {
      ultimoError = err;
      this.logger.warn(`[generateBackground] Workers AI no disponible o demorado (${err?.message || err}). Pasando inmediatamente al modelo local.`);
    }

    if (workersResult) {
      return {
        base64: workersResult.buffer.toString('base64'),
        mimeType: workersResult.mimeType || 'image/jpeg',
      };
    }

    // Fallback al modelo local pulido (BiRefNet + sombra orgánica doble capa + composición):
    this.logger.log(
      `[generateBackground] Fallback al modelo local (BiRefNet-Lite + sombra orgánica + composición) para estilo: ${key} (${ultimoError?.message})`,
    );
    if (key === BLANCO_LISO_KEY) {
      return await this.componerFondoBlanco(origen.buffer, businessId);
    }
    if (key === NEGRO_LISO_KEY) {
      return await this.componerFondoNegro(origen.buffer, businessId);
    }
    return await this.componerConModeloLocal(businessId, origen.buffer, style!, descripcion);
  }

  /**
   * La foto de un producto lista para publicar, cuando el dueño se la pide a Orbi por WhatsApp (whatsapp/whatsapp-dueno-imagen).
   * Usa lo mismo que "Fondo con IA", con una diferencia: si en la foto hay una mano o alguien sosteniendo el producto
   * (`limpiar`), el recorte no alcanza (la mano quedaría en la imagen) y hay que pedirle a la IA que la saque y reconstruya lo que tapaba.
   *
   * - Sin mano y sin un fondo pedido (o blanco / negro): el recorte local. El producto queda idéntico al de la foto.
   * - Con mano: Workers AI. Si falla o tarda, el recorte local.
   * - Un fondo del catálogo o descripto: Workers AI y, si falla, la composición local de generateBackground().
   *
   * `motor` dice cuál la hizo: la IA redibuja el producto, así que al dueño se le avisa que la mire antes de publicarla.
   */
  async imagenParaPublicar(
    businessId: string,
    file: { buffer: Buffer; mimetype: string },
    o: { estilo?: string; escena?: string; limpiar: boolean; rehacer?: boolean },
  ): Promise<{ buffer: Buffer; motor: 'ia' | 'recorte' }> {
    await this.requireAddonAvanzado(businessId);
    if (fondoIaEnMantenimiento()) throw new ServiceUnavailableException(MENSAJE_FONDO_IA_MANTENIMIENTO);

    const liso = !o.escena && (!o.estilo || o.estilo === BLANCO_LISO_KEY || o.estilo === NEGRO_LISO_KEY);
    const recorte = async () => {
      const r = await this.generateBackground(businessId, file, liso ? (o.estilo ?? BLANCO_LISO_KEY) : (o.estilo ?? DEFAULT_BACKGROUND_STYLE));
      return { buffer: Buffer.from(r.base64, 'base64'), motor: 'recorte' as const };
    };
    if (liso && !o.limpiar && !o.rehacer) return recorte();

    let corte: NodeJS.Timeout | undefined;
    try {
      const r = await Promise.race([
        this.cloudflareImage.editImage(this.promptParaPublicar(o), file.buffer, file.mimetype, 3, { ancho: 1024, alto: 1024 }),
        new Promise<never>((_, rechazar) => {
          corte = setTimeout(() => rechazar(new Error('TIMEOUT_WORKERS_AI')), TIEMPO_MAX_IMAGEN_MS);
        }),
      ]);
      return { buffer: r.buffer, motor: 'ia' };
    } catch (e) {
      this.logger.warn(`[imagenParaPublicar] Workers AI no pudo (${e instanceof Error ? e.message : e}); va con el recorte local.`);
      return recorte();
    } finally {
      clearTimeout(corte);
    }
  }

  private promptParaPublicar(o: { estilo?: string; escena?: string; limpiar: boolean }): string {
    const estilo = o.estilo ? BACKGROUND_STYLES[o.estilo] : undefined;
    const fondo = o.escena
      ? `on this background (described in Spanish by the shop owner): "${o.escena}", photorealistic, with a soft contact shadow`
      : estilo
        ? `on this background: ${estilo.prompt} With a soft contact shadow`
        : o.estilo === NEGRO_LISO_KEY
          ? 'on a clean seamless black studio background, softly lit so its edges stand out'
          : o.estilo === BLANCO_LISO_KEY
            ? 'on a clean seamless pure white studio background with a soft contact shadow'
            : 'on a clean seamless light studio background with a soft contact shadow';
    return (
      'This is a product photo taken by hand. ' +
      (o.limpiar
        ? 'Remove the hand, the arm and everything else that is not the product, and reconstruct the part the fingers were covering. '
        : 'Remove everything that is not the product. ') +
      `Show only the product, centered, resting naturally on the surface (not floating), ${fondo}. ` +
      'Keep the product identical to the photo: same shape, same proportions, same angle, same stitching, same engraved details, same text and logos, ' +
      'and the same color of every part (gold or brass metal stays gold, do not turn it silver). Do not redesign it, do not simplify it, do not add text.'
    );
  }

  private async componerConModeloLocal(
    businessId: string,
    origenBuffer: Buffer,
    style: BackgroundStyle,
    descripcion?: string,
  ): Promise<ImageStudioResult> {
    const cutout = await this.backgroundRemoval.removeBackground(origenBuffer, businessId);
    const meta = await sharp(cutout, ENTRADA_IMAGEN).metadata();
    const cutoutWidth = meta.width ?? 1024;
    const cutoutHeight = meta.height ?? 1024;

    const MARGEN_FONDO = 1.35;
    const anchoConMargen = Math.round(cutoutWidth * MARGEN_FONDO);
    const altoConMargen = Math.round(cutoutHeight * MARGEN_FONDO);

    const ASPECT_OBJETIVO = 3 / 4;
    const productoEsMasAnchoQueElObjetivo = anchoConMargen / altoConMargen > ASPECT_OBJETIVO;
    const width = productoEsMasAnchoQueElObjetivo ? anchoConMargen : Math.round(altoConMargen * ASPECT_OBJETIVO);
    const height = productoEsMasAnchoQueElObjetivo ? Math.round(anchoConMargen / ASPECT_OBJETIVO) : altoConMargen;
    const left = Math.round((width - cutoutWidth) / 2);
    const top = Math.round((height - cutoutHeight) / 2);

    const backgroundBuffer = descripcion
      ? (await this.cloudflareImage.generateImage(`${style.prompt} Additional style note: ${descripcion}.`)).buffer
      : await this.obtenerFondoParaComposicion(style, businessId);

    let composedBuffer: Buffer;
    try {
      const backgroundResized = await sharp(backgroundBuffer, ENTRADA_IMAGEN)
        .resize(width, height, { fit: 'cover' })
        .toBuffer();

      // Sombra de contacto profesional en DOBLE CAPA calculada sobre el lienzo completo:
      // Al renderizar primero el producto centrado en el lienzo final (width x height)
      // con márgenes libres, el desenfoque gaussiano decae de forma 100% natural
      // a cero opacidad sin recortarse contra los límites de una caja delimitadora
      // (evita esquinas cuadradas y líneas rectas en mangas o dobladillos).
      const prodFull = await sharp({
        create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
      })
        .composite([{ input: cutout, left, top }])
        .png()
        .toBuffer();

      const alphaFull = await sharp(prodFull).extractChannel(3).raw().toBuffer();

      // Capa A: Oclusión de Contacto fina (blur 4) - estricto 1 canal b-w
      const alphaContacto = await sharp(alphaFull, { raw: { width, height, channels: 1 } })
        .toColourspace('b-w')
        .blur(4)
        .toColourspace('b-w')
        .raw()
        .toBuffer();

      // Capa B: Difusión Ambiental suave (blur 22) - estricto 1 canal b-w
      const alphaAmbiente = await sharp(alphaFull, { raw: { width, height, channels: 1 } })
        .toColourspace('b-w')
        .blur(22)
        .toColourspace('b-w')
        .raw()
        .toBuffer();

      const contactoRgba = Buffer.alloc(width * height * 4);
      const ambienteRgba = Buffer.alloc(width * height * 4);

      for (let i = 0; i < width * height; i++) {
        contactoRgba[i * 4] = 12;
        contactoRgba[i * 4 + 1] = 12;
        contactoRgba[i * 4 + 2] = 12;
        contactoRgba[i * 4 + 3] = Math.round(alphaContacto[i] * 0.35);

        ambienteRgba[i * 4] = 15;
        ambienteRgba[i * 4 + 1] = 15;
        ambienteRgba[i * 4 + 2] = 15;
        ambienteRgba[i * 4 + 3] = Math.round(alphaAmbiente[i] * 0.18);
      }

      const sombraContacto = await sharp(contactoRgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
      const sombraAmbiente = await sharp(ambienteRgba, { raw: { width, height, channels: 4 } }).png().toBuffer();

      composedBuffer = await sharp(backgroundResized, ENTRADA_IMAGEN)
        .composite([
          { input: sombraAmbiente, top: 8, left: 2 },
          { input: sombraContacto, top: 2, left: 0 },
          { input: prodFull, top: 0, left: 0 },
        ])
        .png()
        .toBuffer();
    } catch (error) {
      this.logger.warn(`Error en sombra orgánica, aplicando composición directa: ${error}`);
      try {
        const backgroundResized = await sharp(backgroundBuffer, ENTRADA_IMAGEN)
          .resize(width, height, { fit: 'cover' })
          .toBuffer();
        composedBuffer = await sharp(backgroundResized, ENTRADA_IMAGEN)
          .composite([{ input: cutout, left, top }])
          .png()
          .toBuffer();
      } catch (fallbackErr) {
        this.logger.error(`Error crítico en composición: ${fallbackErr}`);
        return { base64: cutout.toString('base64'), mimeType: 'image/png' };
      }
    }

    return { base64: composedBuffer.toString('base64'), mimeType: 'image/png' };
  }

  private async componerFondoBlanco(origenBuffer: Buffer, businessId: string): Promise<ImageStudioResult> {
    const cutout = await this.backgroundRemoval.removeBackground(origenBuffer, businessId);
    const meta = await sharp(cutout, ENTRADA_IMAGEN).metadata();
    const cutoutWidth = meta.width ?? 1024;
    const cutoutHeight = meta.height ?? 1024;

    const MARGEN_FONDO = 1.35;
    const anchoConMargen = Math.round(cutoutWidth * MARGEN_FONDO);
    const altoConMargen = Math.round(cutoutHeight * MARGEN_FONDO);

    const ASPECT_OBJETIVO = 3 / 4;
    const productoEsMasAnchoQueElObjetivo = anchoConMargen / altoConMargen > ASPECT_OBJETIVO;
    const width = productoEsMasAnchoQueElObjetivo ? anchoConMargen : Math.round(altoConMargen * ASPECT_OBJETIVO);
    const height = productoEsMasAnchoQueElObjetivo ? Math.round(anchoConMargen / ASPECT_OBJETIVO) : altoConMargen;
    const left = Math.round((width - cutoutWidth) / 2);
    const top = Math.round((height - cutoutHeight) / 2);

    let composedBuffer: Buffer;
    try {
      const prodFull = await sharp({
        create: {
          width,
          height,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .composite([{ input: cutout, left, top }])
        .png()
        .toBuffer();

      const alphaFull = await sharp(prodFull).extractChannel(3).raw().toBuffer();

      const alphaContacto = await sharp(alphaFull, { raw: { width, height, channels: 1 } })
        .toColourspace('b-w')
        .blur(4)
        .toColourspace('b-w')
        .raw()
        .toBuffer();

      const alphaAmbiente = await sharp(alphaFull, { raw: { width, height, channels: 1 } })
        .toColourspace('b-w')
        .blur(22)
        .toColourspace('b-w')
        .raw()
        .toBuffer();

      const contactoRgba = Buffer.alloc(width * height * 4);
      const ambienteRgba = Buffer.alloc(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        contactoRgba[i * 4] = 15;
        contactoRgba[i * 4 + 1] = 15;
        contactoRgba[i * 4 + 2] = 15;
        contactoRgba[i * 4 + 3] = Math.round(alphaContacto[i] * 0.25);

        ambienteRgba[i * 4] = 20;
        ambienteRgba[i * 4 + 1] = 20;
        ambienteRgba[i * 4 + 2] = 20;
        ambienteRgba[i * 4 + 3] = Math.round(alphaAmbiente[i] * 0.10);
      }

      const sombraContacto = await sharp(contactoRgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
      const sombraAmbiente = await sharp(ambienteRgba, { raw: { width, height, channels: 4 } }).png().toBuffer();

      const fondoBlanco = await sharp({
        create: {
          width,
          height,
          channels: 3,
          background: { r: 255, g: 255, b: 255 },
        },
      })
        .png()
        .toBuffer();

      composedBuffer = await sharp(fondoBlanco)
        .composite([
          { input: sombraAmbiente, top: 6, left: 0 },
          { input: sombraContacto, top: 2, left: 0 },
          { input: prodFull, top: 0, left: 0 },
        ])
        .png()
        .toBuffer();
    } catch (error) {
      this.logger.warn(`Error en sombra orgánica para fondo blanco, aplicando composición directa: ${error}`);
      try {
        const fondoBlanco = await sharp({
          create: {
            width,
            height,
            channels: 3,
            background: { r: 255, g: 255, b: 255 },
          },
        })
          .composite([{ input: cutout, left, top }])
          .png()
          .toBuffer();
        composedBuffer = fondoBlanco;
      } catch (fallbackErr) {
        this.logger.error(`Error crítico en composición fondo blanco: ${fallbackErr}`);
        return { base64: cutout.toString('base64'), mimeType: 'image/png' };
      }
    }

    return { base64: composedBuffer.toString('base64'), mimeType: 'image/png' };
  }

  // Mismo tratamiento que componerFondoBlanco() pero sobre lienzo negro puro
  // — con una diferencia real: esa sombra de contacto oscurece, así que sobre
  // negro no se ve nada (quedaría el producto "flotando" sin ningún anclaje
  // visual). Acá se usa un aro de luz clara sutil en su lugar (mismo cálculo
  // de alfil doble capa, pero aclarando en vez de oscureciendo) para dar la
  // misma sensación de apoyo/profundidad que el contact shadow le da al fondo
  // blanco.
    // Lienzo del fondo "Negro liso". Negro puro por ahora; se aísla acá para poder
  // probar un oscuro más suave (con viñeta) sin tocar la composición.
  protected async lienzoOscuro(width: number, height: number): Promise<Buffer> {
    return sharp({ create: { width, height, channels: 3, background: { r: 0, g: 0, b: 0 } } })
      .png()
      .toBuffer();
  }

private async componerFondoNegro(origenBuffer: Buffer, businessId: string): Promise<ImageStudioResult> {
    const cutout = await this.backgroundRemoval.removeBackground(origenBuffer, businessId);
    const meta = await sharp(cutout, ENTRADA_IMAGEN).metadata();
    const cutoutWidth = meta.width ?? 1024;
    const cutoutHeight = meta.height ?? 1024;

    const MARGEN_FONDO = 1.35;
    const anchoConMargen = Math.round(cutoutWidth * MARGEN_FONDO);
    const altoConMargen = Math.round(cutoutHeight * MARGEN_FONDO);

    const ASPECT_OBJETIVO = 3 / 4;
    const productoEsMasAnchoQueElObjetivo = anchoConMargen / altoConMargen > ASPECT_OBJETIVO;
    const width = productoEsMasAnchoQueElObjetivo ? anchoConMargen : Math.round(altoConMargen * ASPECT_OBJETIVO);
    const height = productoEsMasAnchoQueElObjetivo ? Math.round(anchoConMargen / ASPECT_OBJETIVO) : altoConMargen;
    const left = Math.round((width - cutoutWidth) / 2);
    const top = Math.round((height - cutoutHeight) / 2);

    let composedBuffer: Buffer;
    try {
      const prodFull = await sharp({
        create: {
          width,
          height,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .composite([{ input: cutout, left, top }])
        .png()
        .toBuffer();

      const alphaFull = await sharp(prodFull).extractChannel(3).raw().toBuffer();

      const alphaContacto = await sharp(alphaFull, { raw: { width, height, channels: 1 } })
        .toColourspace('b-w')
        .blur(4)
        .toColourspace('b-w')
        .raw()
        .toBuffer();

      const alphaAmbiente = await sharp(alphaFull, { raw: { width, height, channels: 1 } })
        .toColourspace('b-w')
        .blur(16)
        .toColourspace('b-w')
        .raw()
        .toBuffer();

      // Mismas dos capas que componerFondoBlanco(), pero con RGB claro
      // (aclara) en vez de oscuro — sobre fondo negro, oscurecer no se nota.
      // La intensidad depende de qué tan oscuro es el producto: uno claro (una
      // remera blanca) ya se separa solo del negro, y el aro le dibujaba un
      // resplandor alrededor de toda la silueta (feedback 30/09/2026); uno
      // oscuro (zapatilla negra) sí lo necesita para no fundirse con el fondo.
      const intensidadAro = intensidadAroSegunLuminosidad(await sharp(prodFull).raw().toBuffer());
      const contactoRgba = Buffer.alloc(width * height * 4);
      const ambienteRgba = Buffer.alloc(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        contactoRgba[i * 4] = 235;
        contactoRgba[i * 4 + 1] = 235;
        contactoRgba[i * 4 + 2] = 235;
        contactoRgba[i * 4 + 3] = Math.round(alphaContacto[i] * 0.18 * intensidadAro);

        ambienteRgba[i * 4] = 245;
        ambienteRgba[i * 4 + 1] = 245;
        ambienteRgba[i * 4 + 2] = 245;
        ambienteRgba[i * 4 + 3] = Math.round(alphaAmbiente[i] * 0.08 * intensidadAro);
      }

      const rimContacto = await sharp(contactoRgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
      const rimAmbiente = await sharp(ambienteRgba, { raw: { width, height, channels: 4 } }).png().toBuffer();

      const fondoNegro = await this.lienzoOscuro(width, height);

      composedBuffer = await sharp(fondoNegro)
        .composite([
          { input: rimAmbiente, top: 0, left: 0 },
          { input: rimContacto, top: 0, left: 0 },
          { input: prodFull, top: 0, left: 0 },
        ])
        .png()
        .toBuffer();
    } catch (error) {
      this.logger.warn(`Error en aro de luz para fondo negro, aplicando composición directa: ${error}`);
      try {
        const fondoNegro = await sharp(await this.lienzoOscuro(width, height))
          .composite([{ input: cutout, left, top }])
          .png()
          .toBuffer();
        composedBuffer = fondoNegro;
      } catch (fallbackErr) {
        this.logger.error(`Error crítico en composición fondo negro: ${fallbackErr}`);
        return { base64: cutout.toString('base64'), mimeType: 'image/png' };
      }
    }

    return { base64: composedBuffer.toString('base64'), mimeType: 'image/png' };
  }

  // Instrucción de edición para Workers AI (generateBackground(), 1er intento
  // del flujo unificado): un solo call de edición sobre la foto COMPLETA,
  // reusando style.prompt tal cual (pensado para el catálogo gratis, con
  // VISTA_CENITAL) — en la práctica el modelo lo interpreta como la textura
  // del fondo, no como un mandato de cámara para toda la foto, así que sirve
  // igual para productos en ángulo. Refuerzo de preservación de color (pedido
  // explícito del vendedor): antes solo decía "same colors" en la misma frase
  // que forma/texto/logos — se lo separa en su propia oración, explícito
  // sobre qué NO hacer (viraje de balance de blancos, recoloreo "para
  // combinar" con el fondo nuevo), porque es el punto más fácil de perder en
  // una edición generativa de la foto completa.
  private promptPremium(style: BackgroundStyle, descripcion?: string): string {
    const escena = descripcion ? `${style.prompt} Additional style note: ${descripcion}.` : style.prompt;
    return (
      'This is a product photo. Replace ONLY the background with the following scene, keeping the product ' +
      'itself pixel-perfect: same shape, same angle, same text, same numbers, same logos, same stitching, same ' +
      'zippers — do not redraw, restyle or reinterpret the product in any way, only place it on the new ' +
      'background with a soft realistic contact shadow. Keep the EXACT original color of the product (same hue, ' +
      'saturation and brightness as the source photo) — do not shift white balance, do not recolor, do not apply ' +
      `any color grading or tint to the product to match the new background. Background scene: ${escena}`
    );
  }

  private promptFondoBlancoLiso(descripcion?: string): string {
    const extra = descripcion ? ` Additional style note: ${descripcion}.` : '';
    return (
      'This is a product photo. Replace ONLY the background with a seamless, solid, perfectly flat, uniform, pure white (#FFFFFF) ' +
      'studio background, with no texture, no patterns, no props, and no scene details. ' +
      'Keep the product itself pixel-perfect: same shape, same angle, same text, same numbers, same logos, same stitching, same zippers ' +
      '— do not redraw, restyle, recolor or reinterpret the product in any way. ' +
      'Keep the EXACT original color of the product (same hue, saturation and brightness as the source photo) — do not shift white balance, ' +
      'do not recolor, do not apply any color grading or tint to the product. ' +
      'Add only a subtle, clean, soft realistic contact shadow directly underneath the product so it rests naturally on the pure white floor.' +
      extra
    );
  }

  private promptFondoNegroLiso(descripcion?: string): string {
    const extra = descripcion ? ` Additional style note: ${descripcion}.` : '';
    return (
      'This is a product photo. Replace ONLY the background with a seamless, solid, perfectly flat, uniform, pure black (#000000) ' +
      'studio background, with no texture, no patterns, no props, and no scene details. ' +
      'Keep the product itself pixel-perfect: same shape, same angle, same text, same numbers, same logos, same stitching, same zippers ' +
      '— do not redraw, restyle, recolor or reinterpret the product in any way. ' +
      'Keep the EXACT original color of the product (same hue, saturation and brightness as the source photo) — do not shift white balance, ' +
      'do not recolor, do not apply any color grading or tint to the product. ' +
      'Add only a subtle, soft rim light along the product edges so it stands out clearly against the black background, ' +
      'without adding any visible ground shadow (a dark shadow would not be visible on pure black anyway).' +
      extra
    );
  }

  /**
   * Genera una versión de la prenda puesta en un modelo. A diferencia de
   * generateBackground(), acá SÍ se le pide a la IA que reinterprete la
   * imagen completa — no hay forma de componer esto localmente. La fidelidad
   * mejoró mucho el 22/09/2026 al corregir un bug en
   * CloudflareImageService.editImage() (el campo de la imagen de referencia
   * estaba mal — ver comentario ahí), pero sigue sin ser un "probador
   * virtual" con garantías: no es inpainting con máscara, así que no hay
   * certeza formal de que estampas/logos se reproduzcan exactos — se
   * devuelve con advertencia explícita para que el vendedor lo revise antes
   * de publicarlo en la tienda.
   */
  async generateModelWearing(
    businessId: string,
    file: { buffer: Buffer; mimetype: string },
    descripcion?: string,
  ): Promise<ImageStudioResult> {
    await this.requireAddonAvanzado(businessId);

    const prompt = descripcion ? `${PROMPT_MODELO_DEFAULT}, ${descripcion}` : PROMPT_MODELO_DEFAULT;
    const result = await this.cloudflareImage.editImage(prompt, file.buffer, file.mimetype);

    return {
      base64: result.buffer.toString('base64'),
      mimeType: result.mimeType,
      advertencia: 'Resultado generado por IA, no determinístico: revisá que la prenda se vea fiel al producto real antes de publicarlo.',
    };
  }
}
