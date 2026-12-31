import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { suspendidoPorPlataforma } from '../businesses/suspension';
import { pickPrimaryImageUrl, orderedImageUrls } from '../common/utils/product-image.util';
import { buscarSucursalPrincipal, whereSucursalPrincipal } from '../common/utils/sucursal-principal';
import { StorefrontProductsQueryDto } from './dto/storefront-products-query.dto';
import { MercadopagoService } from '../mercadopago/mercadopago.service';
import { DiscountsService } from '../discounts/discounts.service';
import { MetaPixelService } from '../meta-pixel/meta-pixel.service';
import { fechaArgentina } from '../common/utils/hora-argentina';
import { idiomasDelSitio } from '../idiomas/idiomas-del-sitio';

// Un negocio pausado o inactivo no debería ni resolver — mismo criterio que
// "no revelar de más" que ya usa auth.service.ts con businessSlug.
const NOT_FOUND = () => new NotFoundException('Negocio no encontrado');

// Explicación rica del 2x1/3x2 para el detalle de UN producto (RBT-675) —
// ver getProduct(). Con `scope: 'PRODUCT'`, `otherProducts` son los DEMÁS
// productos (sin el que se está viendo) que completan la promo — [] si el
// producto alcanza solo. Con `scope: 'CATEGORY'`, `categoryName` ya resuelve
// "a qué corresponde" sin necesitar la lista completa de productos.
type StorefrontPromoInfo = {
  label: string;
  llevaCantidad: number;
  pagaCantidad: number;
  scope: 'PRODUCT' | 'CATEGORY';
  categoryName: string | null;
  otherProducts: { id: string; name: string; imageUrl: string | null }[];
};

// Mismo helper que products.service.ts (Product.specs es Json?, sin tabla
// propia) — se repite acá en vez de importar entre módulos, mismo criterio
// que ya usa el resto del proyecto.
function normalizarSpecs(raw: Prisma.JsonValue | null): { label: string; value: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (s): s is { label: string; value: string } =>
      typeof s === 'object' && s !== null && !Array.isArray(s) &&
      typeof (s as Record<string, unknown>).label === 'string' && typeof (s as Record<string, unknown>).value === 'string',
  );
}

// Mismo criterio que normalizarSpecs: `contentBlocks` es Json? y una fila con
// forma inesperada no tiene que romper la ficha — se descartan los bloques
// sin link y se quedan solo los campos conocidos.
type BloqueContenido = { id: string; url: string; eyebrow?: string; title?: string; text?: string; ctaText?: string };
function normalizarBloques(raw: Prisma.JsonValue | null): BloqueContenido[] {
  if (!Array.isArray(raw)) return [];
  const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
  return raw.flatMap((b) => {
    if (typeof b !== 'object' || b === null || Array.isArray(b)) return [];
    const o = b as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.url !== 'string' || !o.url) return [];
    return [{ id: o.id, url: o.url, eyebrow: texto(o.eyebrow), title: texto(o.title), text: texto(o.text), ctaText: texto(o.ctaText) }];
  });
}

// Techo de lo que se puede comprar/mostrar de una sola variante en el
// storefront público. Con esto el número exacto de stock SOLO es observable
// cuando queda poco (que es justo cuando el comprador necesita verlo) — una
// tienda con mucho inventario nunca lo publica. De paso funciona como límite
// antifraude por línea de pedido.
const MAX_QTY_PUBLICO = 20;

// Tope de productos que entran al sitemap de una tienda. El protocolo admite
// 50.000 URLs por archivo; una tienda de Órbita está muy lejos de eso, y el
// tope evita que una consulta se descontrole si algún día pasa.
const MAX_URLS_SITEMAP = 10_000;

// Cuántas tiendas lista cada página del directorio público (orbita.site/tiendas).
const TIENDAS_POR_PAGINA = 48;

// La marca de un producto es su característica "Marca" (Product.specs, la
// tabla de "Características" de la ficha) — no hay un campo aparte. De acá
// sale el filtro "Marca" del catálogo (ver listProducts → availableBrands).
export function marcaDeSpecs(specs: Prisma.JsonValue | null | undefined): string | null {
  if (!Array.isArray(specs)) return null;
  for (const s of specs) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) continue;
    const { label, value } = s as Record<string, unknown>;
    if (typeof label === 'string' && label.trim().toLowerCase() === 'marca' && typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

// Lo que pide el directorio para mostrar una tienda (ver getDirectory).
const DIRECTORIO_MIN_PRODUCTOS = 3;
const DIRECTORIO_ESPERA_HORAS = 48;

// El precio que se muestra en la card/listado tiene que ser SIEMPRE el que
// realmente se cobra al agregar al carrito — nunca `Product.basePrice` como
// un número aparte que puede desincronizarse del precio real de la variante
// (pasa cuando el dueño edita precios por variante y basePrice queda viejo,
// o si el producto termina con más de una variante "sin opciones" por algún
// bug de edición: ver Jira). Para un producto CON opciones no hay una única
// variante que representar (cada combinación tiene su propio precio, el
// selector rápido/detalle ya lo resuelve) — ahí `basePrice` sigue siendo el
// "desde $X" de la card, sin cambios.
function precioRepresentativo<V extends { price: Prisma.Decimal; isDefault: boolean; stock: { quantity: number }[] }>(
  basePrice: Prisma.Decimal,
  variants: V[],
  tieneOpciones: boolean,
): number {
  if (tieneOpciones || variants.length === 0) return Number(basePrice);
  const variante =
    variants.find((v) => v.isDefault) ??
    variants.find((v) => v.stock.some((s) => s.quantity > 0)) ??
    variants[0];
  return Number(variante.price);
}

// Misma prioridad que precioRepresentativo() (isDefault → con stock → más
// vieja), pero devuelve la variante entera en vez del número — hace falta el
// `id` para poder evaluarle un descuento automático (RBT-613). `undefined`
// con `tieneOpciones` (no hay UNA variante representativa: cada combinación
// tiene su propio precio) o sin variantes.
function varianteRepresentativa<V extends { id: string; price: Prisma.Decimal; isDefault: boolean; stock: { quantity: number }[] }>(
  variants: V[],
  tieneOpciones: boolean,
): V | undefined {
  if (tieneOpciones || variants.length === 0) return undefined;
  return variants.find((v) => v.isDefault) ?? variants.find((v) => v.stock.some((s) => s.quantity > 0)) ?? variants[0];
}

// Stock opcional en la VIDRERIA (business.mode = SHOWCASE): una variante con showStock=false es una que el negocio no
// cargó, así que no se maneja inventario de ella. Para que TODO lo que depende del stock (qué productos se listan, cuál es
// la variante representativa, "en stock", "últimas unidades", qué combinaciones se tachan) la trate como disponible sin
// tocar cada cuenta, se le pone un stock "sin límite" y sin mínimo, y se marca `stockVisible: false` para que la ficha no
// escriba ninguna cantidad. En una tienda con checkout no hace nada: el stock siempre es real y se ve.
const STOCK_SIN_CARGAR = 1_000_000;
export function stockDeVidriera<V extends { showStock: boolean; stock: { quantity: number; stockMin: number }[] }>(
  v: V,
  vidriera: boolean,
): V & { stockVisible: boolean } {
  if (!vidriera || v.showStock) return { ...v, stockVisible: true };
  return { ...v, stockVisible: false, stock: [{ quantity: STOCK_SIN_CARGAR, stockMin: 0 }] };
}

// (RBT-613) Aplica el resultado de un descuento AUTOMÁTICO (si hay) al par
// price/comparePrice que el resto del storefront ya sabe mostrar (tachado +
// badge de "oferta" — ver `enOferta`/`toProducto()` en el frontend). Sin
// descuento, devuelve exactamente lo mismo que ya se calculaba — cero cambio
// para un negocio sin descuentos automáticos.
//
// Con descuento, el nuevo `price` es el ya rebajado, y el `comparePrice`
// pasa a ser el mayor entre el que el dueño haya cargado a mano y el precio
// SIN descontar — así "antes $X" nunca miente para abajo, prefiriendo el
// precio de lista manual del dueño cuando es más alto.
function aplicarDescuento(
  price: number,
  comparePrice: number | null,
  desc?: { amount: number },
): { price: number; comparePrice: number | null } {
  if (!desc || desc.amount <= 0) return { price, comparePrice };
  const nuevoPrice = Math.round((price - desc.amount) * 100) / 100;
  const nuevoComparePrice = Math.max(comparePrice ?? 0, price);
  return { price: nuevoPrice, comparePrice: nuevoComparePrice };
}

@Injectable()
export class StorefrontService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mercadopago: MercadopagoService,
    private readonly discounts: DiscountsService,
    private readonly metaPixel: MetaPixelService,
  ) {}

  // Mercado Pago solo está REALMENTE disponible si el negocio activó el
  // toggle Y conectó su cuenta de verdad (OAuth) — el toggle solo no alcanza
  // (ver ConfigGeneral.tsx, se puede activar el toggle sin conectar todavía).
  async isMercadopagoAvailable(businessId: string, acceptsMercadopago: boolean): Promise<boolean> {
    if (!acceptsMercadopago) return false;
    const { connected } = await this.mercadopago.getStatus(businessId);
    return connected;
  }

  // Mismo patrón usado 5+ veces en auth.service.ts: el slug de la URL nunca
  // trae businessId ni pasa por AuthGuard (rutas @Public()), así que cada
  // método público lo resuelve acá.
  private async resolveBusiness(slug: string) {
    const business = await this.prisma.business.findUnique({ where: { subdomain: slug } });
    // deletedAt no nulo = borrado definitivo simulado (RBT — ciclo de vida de
    // suscripciones, 2026-09): 404 igual que si no existiera — las filas
    // siguen en la base, pero el storefront lo trata como si no existiera
    // más. Único punto de resolución del slug (ver comentario de arriba), así
    // que este chequeo cubre TODO el storefront público de una vez.
    if (!business || business.deletedAt) throw NOT_FOUND();
    return business;
  }

  // Catálogo público: solo de una tienda publicada y no pausada (auditoría
  // interna 10/09, ítem api.storefront). El frontend ya muestra "tienda
  // pausada / no disponible" leyendo getConfig() —que sigue respondiendo para
  // eso—, pero la API servía igual productos, precios, stock, categorías y
  // cupones de las tiendas nunca publicadas (162 al 10/09) o suspendidas.
  // Seguimiento de pedidos, arrepentimiento y checkout NO pasan por acá: el
  // cliente de una tienda pausada tiene que poder seguir su pedido o
  // arrepentirse, y el checkout ya tiene su propio assertBusinessOperativo().
  private async resolveTiendaAbierta(slug: string) {
    const business = await this.resolveBusiness(slug);
    if (!business.isActive || business.isPaused) throw NOT_FOUND();
    return business;
  }

  // Único método público de resolución — lo usa StorefrontController.checkout()
  // para verificar que el negocio del slug de la URL es el MISMO que el del
  // token del cliente (defensa en profundidad: un token de otra tienda no
  // tiene que poder crear pedidos acá aunque el slug resuelva bien).
  async resolveBusinessId(slug: string): Promise<string> {
    return (await this.resolveBusiness(slug)).id;
  }

  // Dominio PROPIO (CustomDomain, Configuración → Dominios) → slug del
  // negocio. A diferencia de resolveBusiness()/resolveBusinessId() (que
  // resuelven por subdominio *.orbita.site, siempre disponible en el
  // hostname sin consultar nada), un dominio propio no tiene forma de
  // derivarse del hostname solo — hace falta esta consulta. La usa
  // middleware.ts del frontend (fetch desde el Edge) para poder reescribir
  // "tefaltacalleok.com/" → "/tienda/tefaltacalle" igual que ya hace con
  // los subdominios (bug encontrado 2026-09-02: sin esto, un dominio propio
  // ya vinculado y con DNS bien configurado mostraba la landing de Órbita
  // en vez de la tienda, porque el middleware nunca llegaba a resolver el
  // slug).
  async resolveSlugByDomain(domain: string): Promise<string | null> {
    const custom = await this.prisma.customDomain.findUnique({
      where: { domain: domain.toLowerCase() },
      select: { business: { select: { subdomain: true } } },
    });
    return custom?.business.subdomain ?? null;
  }

  // Registra una visita a la tienda (tanto desde subdominio como desde dominio propio).
  // Tolera fallos silenciosamente para no interrumpir al visitante si hay un error transitorio.
  async recordVisit(slug: string, dto: { domain?: string; path?: string }): Promise<{ ok: boolean }> {
    try {
      const business = await this.prisma.business.findUnique({
        where: { subdomain: slug },
        select: { id: true, subdomain: true, deletedAt: true },
      });
      if (!business || business.deletedAt) {
        return { ok: false };
      }

      const rawDomain = (dto.domain || '').toLowerCase().trim();
      const isPlatform =
        !rawDomain ||
        rawDomain.endsWith('.orbita.site') ||
        rawDomain.endsWith('.orbita.local') ||
        rawDomain === 'localhost' ||
        rawDomain === '127.0.0.1' ||
        rawDomain.endsWith('.vercel.app');

      let isCustom = false;
      if (rawDomain && !isPlatform) {
        isCustom = true;
      }

      const domainToStore = rawDomain || `${business.subdomain}.orbita.site`;
      const cleanPath = (dto.path || '/').slice(0, 255);

      await this.prisma.storeVisit.create({
        data: {
          businessId: business.id,
          domain: domainToStore.slice(0, 255),
          isCustom,
          path: cleanPath,
        },
      });

      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  // Suma una vista del día (de Argentina) a la ficha de un producto publicado.
  // Un solo INSERT … ON CONFLICT: atómico aunque lleguen dos vistas a la vez, y
  // una fila por producto y día (ver ProductViewDaily en el schema). Igual que
  // recordVisit, tolera fallos en silencio: contar no puede romper la tienda.
  async recordProductView(slug: string, productId: string): Promise<{ ok: boolean }> {
    try {
      if (!/^[0-9a-f-]{36}$/i.test(productId)) return { ok: false };
      const producto = await this.prisma.product.findFirst({
        where: {
          id: productId,
          deletedAt: null,
          status: { not: 'DRAFT' },
          business: { subdomain: slug, deletedAt: null },
        },
        select: { id: true, businessId: true },
      });
      if (!producto) return { ok: false };
      const dia = fechaArgentina(new Date());
      await this.prisma.$executeRaw`
        INSERT INTO product_views_daily (business_id, product_id, day, views)
        VALUES (${producto.businessId}, ${producto.id}, ${dia}::date, 1)
        ON CONFLICT (product_id, day) DO UPDATE SET views = product_views_daily.views + 1`;
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  // La MISMA sucursal contra la que OrdersService.create() valida stock al
  // comprar (la principal del negocio — el checkout público no manda
  // branch_id). Antes el storefront sumaba el stock de TODAS las sucursales
  // para decidir qué mostrar, mientras que comprar solo miraba esta — con más
  // de una sucursal, un producto podía verse disponible acá y rechazarse al
  // pagar. Se centraliza acá para que lo que se muestra y lo que se valida
  // sean siempre el mismo número.
  //
  // Cuál es la principal lo decide `buscarSucursalPrincipal()` y nada más
  // (hallazgo `sucursal-principal-doble`): acá antes era "la más antigua por
  // createdAt" mientras el panel cargaba el stock en la marcada `isDefault`,
  // así que con la principal reasignada la tienda vendía contra una sucursal
  // vacía y mostraba "sin stock" productos que sí tenían.
  private async sucursalDeVenta(businessId: string): Promise<{ id: string }> {
    const branch = await buscarSucursalPrincipal(this.prisma, businessId);
    if (!branch) throw new NotFoundException('Este negocio todavía no tiene una sucursal configurada');
    return branch;
  }

  // Para validar server-side el método de pago elegido en el checkout — igual
  // criterio que con precios/stock: nunca se confía en lo que mande el
  // cliente sobre qué está habilitado.
  async getPaymentConfig(businessId: string) {
    const config = await this.prisma.businessConfig.findUnique({ where: { businessId } });
    if (!config) throw new NotFoundException('Configuración de pagos no encontrada');
    return config;
  }

  // Costo de envío REAL que se cobra en el pedido — se calcula acá (no se
  // confía en ningún monto que mande el cliente, mismo criterio que precios
  // y stock). Solo aplica a envío a domicilio: retiro en local nunca tiene
  // costo de envío.
  //
  // El costo SIEMPRE es por transportista (`carrierShippingCosts`) — no hay
  // costo general de respaldo: si el transportista elegido no tiene uno
  // cargado, no hay costo de envío (undefined, no 0 — 0 significaría "envío
  // gratis" explícito, que es distinto de "no configuré nada para este").
  // "Envío gratis desde" se compara contra el subtotal de la compra (suma de
  // precio × cantidad de cada renglón, ANTES de descuentos — mismo criterio
  // que usan la mayoría de las tiendas: "en compras desde $X", no "después
  // de aplicar tu cupón").
  async resolveShippingCost(
    businessId: string,
    esEnvioADomicilio: boolean,
    carrier: string | undefined,
    items: { variantId: string; quantity: number }[],
    pago: { freeShippingFrom: Prisma.Decimal | null; carrierShippingCosts: unknown },
  ): Promise<number | undefined> {
    if (!esEnvioADomicilio) return undefined;

    const costosPorTransportista = (pago.carrierShippingCosts as Record<string, number> | null) ?? {};
    const costoBase = carrier != null ? costosPorTransportista[carrier] : undefined;
    if (costoBase == null) return undefined;

    if (pago.freeShippingFrom == null) return costoBase;

    const variantes = await this.prisma.productVariant.findMany({
      where: { id: { in: items.map((it) => it.variantId) } },
      select: { id: true, price: true },
    });
    const precioDe = new Map(variantes.map((v) => [v.id, Number(v.price)]));
    const subtotalAprox = items.reduce((acc, it) => acc + (precioDe.get(it.variantId) ?? 0) * it.quantity, 0);

    return subtotalAprox >= Number(pago.freeShippingFrom) ? 0 : costoBase;
  }

  // OrdersService.create() (pensado originalmente para el panel, donde el
  // dueño/staff podía mandar cualquier shippingAddressId de buena fe) no
  // valida de quién es la dirección — expuesto ahora al checkout público, un
  // cliente mal intencionado podría mandar el id de la dirección de OTRO
  // cliente. Se valida acá antes de llamar a create().
  async assertAddressBelongsToCustomer(addressId: string, customerId: string) {
    const address = await this.prisma.address.findFirst({ where: { id: addressId, customerId } });
    if (!address) throw new NotFoundException('Esa dirección no existe o no te pertenece');
  }

  // Defensa en profundidad para el checkout: el storefront (frontend) ya
  // deja de mostrarse por completo mientras la tienda está pausada o nunca
  // se publicó (ver forceSSR.ts + TiendaPausada.tsx), pero eso no evita que
  // alguien le pegue directo a la API. Nunca se puede crear un pedido en una
  // tienda que el dueño pausó o que todavía no publicó.
  async assertBusinessOperativo(businessId: string) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { isPaused: true, isActive: true },
    });
    if (!business) throw NOT_FOUND();
    if (business.isPaused) throw new UnprocessableEntityException('Esta tienda está pausada temporalmente, no se pueden hacer pedidos ahora.');
    if (!business.isActive) throw NOT_FOUND();
  }

  // ── Config (branding + apariencia + contacto) ───────────────────────────

  /** Traslados: con la página en pausa por decisión del dueño, el pasajero igual ve cómo llamarlo. Suspendida o dada de baja, no. */
  private async laPausoElDueno(business: { id: string; cancelledAt: Date | null }): Promise<boolean> {
    if (business.cancelledAt) return false;
    const [suspendida, sub] = await Promise.all([
      suspendidoPorPlataforma(this.prisma, business.id),
      this.prisma.subscription.findUnique({ where: { businessId: business.id }, select: { status: true } }),
    ]);
    return !suspendida && sub?.status !== 'SUSPENDED' && sub?.status !== 'CANCELLED';
  }

  async getConfig(slug: string) {
    const business = await this.resolveBusiness(slug);

    const [appearance, contact, pickupBranch, metaPixelId, googleAds, idiomas, contactoEnPausa] = await Promise.all([
      this.prisma.storefrontConfig.findUnique({ where: { businessId: business.id } }),
      this.prisma.businessConfig.findUnique({ where: { businessId: business.id } }),
      // Solo se usa si "Retiro en local" está activo — la sucursal principal
      // es la única dirección de retiro que el negocio tiene hoy (no hay
      // todavía UI para elegir sucursal en el checkout). Es a propósito la
      // MISMA que sucursalDeVenta(): se retira donde está el stock que se
      // vendió. Antes esto era "la default entre las activas, si no cualquier
      // activa", un tercer criterio que con la principal desactivada mandaba
      // al comprador a retirar a una sucursal que no había vendido nada.
      this.prisma.branch.findFirst({
        where: whereSucursalPrincipal(business.id),
        select: { name: true, address: true },
      }),
      // El píxel de Meta del dueño (Difusión → Anuncios, paquete Avanzado): la tienda lo carga en el navegador. No es un
      // secreto (viaja en cada pedido del píxel). Si falla, la tienda anda igual, sin píxel.
      this.metaPixel.pixelPublico(business.id, business.isDemo).catch(() => null),
      // La conversión de Google Ads del dueño (solo Traslados, ver src/contactos). Mismo criterio: si falla, sin medir.
      business.industry === 'turismo' && !business.isDemo
        ? this.prisma.googleAdsTag.findUnique({ where: { businessId: business.id }, select: { conversionId: true, label: true } }).catch(() => null)
        : null,
      business.industry === 'turismo' && !business.isDemo ? idiomasDelSitio(this.prisma, business.id).catch(() => []) : [],
      business.industry === 'turismo' && business.isPaused ? this.laPausoElDueno(business).catch(() => false) : false,
    ]);

    return {
      business: {
        metaPixelId,
        googleAds,
        // Además del español (solo Traslados con Avanzado, ver src/idiomas).
        idiomas,
        id: business.id,
        name: business.name,
        subdomain: business.subdomain,
        mode: business.mode,
        isActive: business.isActive,
        isPaused: business.isPaused,
        ...(contactoEnPausa && { contactoEnPausa }),
        // El rubro: con "alquileres", el sitio muestra las reservas en vez de la
        // tienda (apps/web, pages/tienda/[slug]). Ya es público en el directorio.
        industry: business.industry,
        subrubros: business.subrubros,
        // Turnos: dónde atiende. El sitio de un negocio de Turnos muestra cómo
        // llegar al local (o que atiende a domicilio); la dirección es la de la
        // sucursal principal y sale solo si atiende en un local, nunca la de un
        // negocio que trabaja solo a domicilio (puede ser la casa de alguien).
        ...(business.industry === 'turnos'
          ? {
              operatesPhysical: business.operatesPhysical,
              operatesOnline: business.operatesOnline,
              direccion: business.operatesPhysical ? (pickupBranch?.address ?? null) : null,
            }
          : {}),
      },
      appearance: appearance
        ? {
            storeName: appearance.storeName,
            tagline: appearance.tagline,
            logoUrl: appearance.logoUrl,
            faviconUrl: appearance.faviconUrl,
            colorPrimary: appearance.colorPrimary,
            colorSecondary: appearance.colorSecondary,
            colorAccent: appearance.colorAccent,
            colorBackground: appearance.colorBackground,
            colorMode: appearance.colorMode,
            fontFamily: appearance.fontFamily,
            fontFamilyBody: appearance.fontFamilyBody,
            fontScale: appearance.fontScale ? Number(appearance.fontScale) : null,
            headerLayout: appearance.headerLayout,
            gridLayout: appearance.gridLayout,
            // null = 'pills', el estilo de siempre (ver SeccionCategorias en
            // Inicio.tsx) — no se normaliza acá para no inventarle un valor
            // guardado a un negocio que nunca tocó la opción.
            categoryLayout: appearance.categoryLayout,
            // [] = automático — el storefront resuelve qué mostrar según el
            // estilo (ver resolverCategorias() en Inicio.tsx): todas las
            // activas para índice, las primeras N con foto para mosaico/
            // tarjetas. Con contenido, son ids elegidos a mano en el panel.
            categoryIds: appearance.categoryIds,
            cardRadius: appearance.cardRadius,
            homeTemplate: appearance.homeTemplate,
            homeTemplateData: appearance.homeTemplateData ?? null,
            heroSlides: appearance.heroSlides ?? [],
            headerLinks: appearance.headerLinks ?? [],
            showReviews: appearance.showRating,
            showNewBadge: appearance.showNewBadge,
            showWhatsapp: appearance.showWhatsapp,
            showLowStock: appearance.showLowStock,
            showOfferBadge: appearance.showOfferBadge,
            showSearch: appearance.showSearch,
            showCategoriesSection: appearance.showCategoriesSection,
            showFooter: appearance.showFooter,
            showSocialFooter: appearance.showSocialFooter,
            showAnnouncementBar: appearance.showAnnouncementBar,
            announcementScroll: appearance.announcementScroll,
            showStatsBar: appearance.showStatsBar,
            showParallaxBanner: appearance.showParallaxBanner,
            showBrands: appearance.showBrands,
            showVideo: appearance.showVideo,
            showFeaturedSection: appearance.showFeaturedSection,
            showNewArrivalsSection: appearance.showNewArrivalsSection,
            showRecommendedSection: appearance.showRecommendedSection,
            showBestSellersSection: appearance.showBestSellersSection,
            shippingText: appearance.shippingText,
            whatsappText: appearance.whatsappText,
            statsBar: appearance.statsBar ?? [],
            parallaxImageUrl: appearance.parallaxImageUrl,
            parallaxTitle: appearance.parallaxTitle,
            parallaxSubtitle: appearance.parallaxSubtitle,
            parallaxCtaText: appearance.parallaxCtaText,
            parallaxCtaLink: appearance.parallaxCtaLink,
            brandsTitle: appearance.brandsTitle,
            // [] y no null, mismo criterio que statsBar/heroSlides: el
            // storefront pregunta por `.length`, no tiene que defenderse
            // además del null de una tienda que nunca cargó ninguna.
            brands: appearance.brands ?? [],
            videoTitle: appearance.videoTitle,
            videoSubtitle: appearance.videoSubtitle,
            videoUrl: appearance.videoUrl,
            videoPosterUrl: appearance.videoPosterUrl,
            // null = 'cine'; [] = la tienda usa el `videoUrl` de siempre
            // como único video (ver SeccionVideos.tsx en apps/web).
            videoLayout: appearance.videoLayout,
            videos: appearance.videos ?? [],
            // null = 'clasico' — ver WhatsappBanner.tsx en apps/web.
            whatsappLayout: appearance.whatsappLayout,
          }
        : null,
      contact: contact
        ? {
            whatsapp: contact.whatsapp,
            email: contact.email,
            scheduleText: contact.scheduleText,
            // Para los legales de la tienda (hallazgo `legales-sin-cuit`).
            cuit: contact.cuit,
            legalName: contact.legalName,
            instagram: contact.instagram,
            tiktok: contact.tiktok,
            facebook: contact.facebook,
          }
        : null,
      // `acceptsMercadopago` es el toggle crudo (se puede prender sin haber
      // conectado la cuenta todavía, ver ConfigGeneral.tsx); `mercadopagoAvailable`
      // además exige la conexión OAuth real — es lo que el checkout usa para
      // decidir si mostrar el botón (Fase 8, antes no había forma de cobrar
      // así que ni se exponía).
      payment: contact
        ? {
            acceptsMercadopago: contact.acceptsMercadopago,
            // La demo pública no tiene cuenta de MP conectada: el botón se
            // muestra igual y el pago lo simula el navegador (apps/web,
            // lib/demo/recursos/checkout.ts). El checkout real lo corta DemoGuard.
            mercadopagoAvailable: business.isDemo
              ? contact.acceptsMercadopago
              : await this.isMercadopagoAvailable(business.id, contact.acceptsMercadopago),
            acceptsCash: contact.acceptsCash,
            acceptsTransfer: contact.acceptsTransfer,
            acceptsPickup: contact.acceptsPickup,
            transferAlias: contact.acceptsTransfer ? contact.transferAlias : null,
            // CBU/titular son opcionales incluso con transferencia activa (un
            // negocio puede seguir operando solo con alias) — mismo criterio
            // que transferAlias: se esconden si la transferencia no está
            // activa, para no filtrar datos bancarios de un medio de pago
            // que la tienda no está ofreciendo en este momento.
            transferCbu: contact.acceptsTransfer ? contact.transferCbu : null,
            transferHolder: contact.acceptsTransfer ? contact.transferHolder : null,
            transferBank: contact.acceptsTransfer ? contact.transferBank : null,
            cashDiscountPercent: contact.acceptsCash && contact.cashDiscountPercent != null
              ? Number(contact.cashDiscountPercent)
              : null,
            // RBT-692 — mismo criterio que cashDiscountPercent: solo se
            // expone si el medio correspondiente está activo, para que el
            // frontend no tenga que volver a chequear el toggle.
            mercadopagoDiscountPercent: contact.acceptsMercadopago && contact.mercadopagoDiscountPercent != null
              ? Number(contact.mercadopagoDiscountPercent)
              : null,
            // transferDiscountPercent cuelga de acceptsTransfer, que hoy es
            // "Coordinar por WhatsApp" (no transferencia bancaria).
            transferDiscountPercent: contact.acceptsTransfer && contact.transferDiscountPercent != null
              ? Number(contact.transferDiscountPercent)
              : null,
            // RBT-691 — alícuota de IVA del negocio. `null` cuando el dueño
            // activó "Deshabilitar IVA" (ivaDisabled) — el frontend ya trata
            // ivaRate:null como "no mostrar la leyenda" (mismo criterio que
            // el resto de los campos condicionados a un toggle acá arriba).
            ivaRate: contact.ivaDisabled ? null : Number(contact.ivaRate),
            // En Traslados es la ciudad base (Configuración → Mi negocio): no depende del retiro en el local, que ahí no existe.
            pickupAddress: (contact.acceptsPickup || business.industry === 'turismo') && pickupBranch?.address ? pickupBranch.address : null,
            // Nombre del local de retiro (antes solo se exponía la dirección,
            // pero mostrarla sin decir DE QUÉ local es quedaba huérfano en el
            // storefront si el negocio tiene un nombre de fantasía distinto
            // al de la tienda).
            pickupBranchName: contact.acceptsPickup && pickupBranch ? pickupBranch.name : null,
            pickupPaymentMethods: contact.acceptsPickup ? contact.pickupPaymentMethods : [],
            acceptsCoordinateLater: contact.acceptsCoordinateLater,
            // Postventa: qué puede pedir el cliente al devolver/cancelar un
            // pedido (ver ReturnsService/CancellationsService) — la
            // aprobación del negocio sigue siendo obligatoria siempre, esto
            // solo dice qué opciones de reembolso existen.
            returnsEnabled: contact.returnsEnabled,
            returnsCreditNoteEnabled: contact.returnsCreditNoteEnabled,
            returnsMpRefundEnabled: contact.returnsMpRefundEnabled,
            cancellationsEnabled: contact.cancellationsEnabled,
            cancellationsCreditNoteEnabled: contact.cancellationsCreditNoteEnabled,
            cancellationsMpRefundEnabled: contact.cancellationsMpRefundEnabled,
            // Cartelito "Cambios" de la ficha de producto — null = el
            // frontend cae a su propio default ("30 días gratis"), no se
            // resuelve acá para no atarlo a un texto fijo del backend.
            returnsWindowText: contact.returnsWindowText,
            checkoutPhoneMode: (contact.checkoutPhoneMode as 'REQUIRED' | 'OPTIONAL' | 'HIDDEN') ?? 'REQUIRED',
          }
        : null,
      // Campos vacíos se mandan tal cual (null) — el criterio de "si no está
      // cargado, no se muestra ni se calcula nada" lo aplica el frontend.
      shipping: contact
        ? {
            freeShippingFrom: contact.freeShippingFrom != null ? Number(contact.freeShippingFrom) : null,
            shippingPolicy: contact.shippingPolicy,
            // Cartelito "Envíos" de la ficha de producto — mismo criterio que
            // returnsWindowText de arriba: null = el frontend cae a su
            // propio default ("24-72 hs").
            shippingEstimateText: contact.shippingEstimateText,
            // Vacío = todos habilitados (retrocompatible, ver BusinessConfig).
            enabledCarriers: contact.enabledCarriers ?? [],
            // Costo de envío por transportista — el checkout lo usa para
            // mostrar/calcular el total real según cuál se elija. Sin costo
            // general de respaldo: un transportista sin costo acá no calcula
            // envío.
            carrierShippingCosts: (contact.carrierShippingCosts as Record<string, number> | null) ?? {},
          }
        : null,
    };
  }

  // ── Productos ────────────────────────────────────────────────────────────

  // El storefront público muestra PUBLISHED y OUT_OF_STOCK (que un producto
  // esté sin stock es información útil para el comprador, no algo que
  // esconder) — oculta solo DRAFT y soft-deleted. Ver PENDIENTES.md.
  async listProducts(slug: string, query: StorefrontProductsQueryDto) {
    const business = await this.resolveTiendaAbierta(slug);
    const branch = await this.sucursalDeVenta(business.id);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    // ?discountCode= (cupón) / ?discountId= (descuento) — mismas validaciones
    // de vigencia que exclusiveDiscount()/discountLanding(). Alcance "ticket"
    // no filtra nada (aplica a toda la compra): el 404 de la validación
    // arriba ya cubre un código/id inválido, acá solo se resuelve a qué
    // productos apunta si el alcance es producto/categoría.
    let alcanceDescuento: Prisma.ProductWhereInput | null = null;
    if (query.discountCode || query.discountId) {
      const d = query.discountCode
        ? await this.resolverDescuentoVigente(business.id, query.discountCode)
        : await this.resolverDescuentoVigentePorId(business.id, query.discountId!);
      if (d.scope === 'PRODUCT') {
        alcanceDescuento = { id: { in: d.products.map((p) => p.productId) } };
      } else if (d.scope === 'CATEGORY') {
        alcanceDescuento = { categoryId: { in: d.categories.map((c) => c.categoryId) } };
      }
      // scope === 'TICKET': sin filtro adicional, queda null.
    }

    // "id1,id2,..." — filtro de categoría multi-select (ver DTO). Con un solo
    // id queda igual que antes (categoryId: id); con varios, un IN.
    const categoryIds = query.categoryId
      ? query.categoryId.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    const where: Prisma.ProductWhereInput = {
      businessId: business.id,
      deletedAt: null,
      status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] },
      ...(alcanceDescuento ?? {}),
      ...(categoryIds.length === 1
        ? { categoryId: categoryIds[0] }
        : categoryIds.length > 1
          ? { categoryId: { in: categoryIds } }
          : {}),
      ...(query.featured ? { isFeatured: true } : {}),
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' as const } } : {}),
      // OJO: minPrice/maxPrice tienen que ir en el MISMO objeto `basePrice`
      // — dos spreads separados con la misma clave (uno con `gte`, otro con
      // `lte`) se pisan entre sí (el segundo gana), perdiendo el primer
      // filtro en silencio. Confirmado con datos reales antes de este fix.
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            basePrice: {
              ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
              ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
            },
          }
        : {}),
    };

    // A diferencia de antes, acá no se pagina en la consulta: "en oferta"
    // (comparar comparePrice contra basePrice, dos columnas de la misma fila)
    // y "más vendidos" (ordenar por un agregado externo a Product) no se
    // pueden resolver en un solo WHERE/ORDER BY de Prisma sin SQL crudo. Se
    // trae el conjunto completo que matchea los filtros "baratos" (categoría/
    // búsqueda/precio/estado) y se filtra/ordena/pagina en memoria — mismo
    // criterio de trade-off que ya usa ReportsService.products() para catálogos
    // de este tamaño (un negocio chico/mediano, no miles de productos).
    const candidatosBrutos = await this.prisma.product.findMany({
      where,
      include: {
        category: { select: { name: true } },
        // `name`/`isVisual`/`position`/`values` de más: antes esto solo
        // traía el id (hacía falta únicamente para saber si el producto
        // tiene opciones, ver precioRepresentativo() más abajo) — ahora
        // además arma `variantOptions` para la card del catálogo (colores
        // con foto + talles, ver más abajo).
        options: {
          select: { id: true, name: true, isVisual: true, position: true, values: { select: { id: true, value: true }, orderBy: { position: 'asc' } } },
          orderBy: { position: 'asc' },
        },
        // isActive: true — una variante desactivada ("combinación no
        // ofrecida") no debe contar como si tuviera stock. `stock` se filtra
        // a la MISMA sucursal que valida el checkout (ver sucursalDeVenta) en
        // vez de sumar todas — antes una tienda con stock repartido en varias
        // sucursales podía mostrar "hay stock" acá y rechazar la compra.
        variants: {
          where: { isActive: true, deletedAt: null },
          // Orden determinístico — sin esto, precioRepresentativo() (y el
          // "variants[0]" que usa el frontend para el agregado directo de un
          // producto sin opciones) dependían del orden que Postgres decidiera
          // devolver, no garantizado. Con más de una variante "sin opciones"
          // por algún dato corrupto (ver Jira), la más vieja es la real.
          orderBy: { createdAt: 'asc' },
          select: {
            id: true, price: true, isDefault: true, showStock: true,
            stock: { where: { branchId: branch.id }, select: { quantity: true, stockMin: true } },
            // Para el filtro por talle/color/etc. (ver optionValues del DTO,
            // más abajo) — qué ProductOptionValue trae CADA variante.
            optionValues: { select: { optionValueId: true } },
          },
        },
        images: { select: { url: true, isPrimary: true, optionValueId: true }, orderBy: { position: 'asc' } },
      },
      orderBy: categoryIds.length === 1
        ? [{ position: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }]
        : { createdAt: 'desc' },
    });
    const vidriera = business.mode === 'SHOWCASE';
    // Un producto "por pedido" se trata como en la vidriera: disponible, sin cantidad ni "Sin stock". Lo que cambia es que no se compra.
    const candidatos = candidatosBrutos.map((p) => ({ ...p, variants: p.variants.map((v) => stockDeVidriera(v, vidriera || p.byOrder)) }));

    // (RBT-613) Descuentos automáticos para toda la página candidata, en UNA
    // sola pasada — mismo criterio de "negocio chico, no miles de productos"
    // que ya justifica traer todo sin paginar acá arriba. Un producto CON
    // opciones se evalúa a nivel padre (con basePrice — es lo que muestra la
    // card, "desde $X"); solo matchean ahí descuentos de alcance
    // PRODUCT/productLevel:'padre' o CATEGORY, nunca los de una variante
    // puntual (gap documentado en Jira — mover el "desde" sin mover el precio
    // real sería mentir). Sin opciones, se evalúa la MISMA variante
    // representativa que ya elige precioRepresentativo(), así que precio
    // mostrado y precio descontado son siempre consistentes.
    const claveDescuento = (p: (typeof candidatos)[number]): string =>
      p.options.length > 0 ? `p:${p.id}` : (varianteRepresentativa(p.variants, false)?.id ?? `p:${p.id}`);
    const itemsDescuento = candidatos.map((p) => ({
      variantId: claveDescuento(p),
      productId: p.id,
      categoryId: p.categoryId,
      unitPrice: precioRepresentativo(p.basePrice, p.variants, p.options.length > 0),
    }));
    const descuentosPorClave = await this.discounts.descuentosDeItems(business.id, itemsDescuento);
    const promoLabelsPorClave = await this.discounts.promoLabelsDeItems(business.id, itemsDescuento);

    // Un producto sin NINGUNA variante con stock no se lista en el catálogo
    // público — decisión 2026-08-13: mostrarlo llevaba a cards con los dos
    // botones de compra activos que después no agregaban nada (variante sin
    // stock). Esto es SIEMPRE, no solo cuando `query.inStock` lo pide — ese
    // filtro queda como estaba (ahora redundante) para no tocar el contrato
    // del catálogo con el checkbox "Solo con stock" del cliente. Un producto
    // con ALGUNAS variantes sin stock sigue listándose igual — esas se tachan
    // en el detalle (ver ProductoDetalle.tsx), acá no hay forma de saber cuál
    // eligió el cliente todavía.
    let filtrados = candidatos.filter((p) => p.variants.some((v) => v.stock.some((s) => s.quantity > 0)));
    if (query.onSale) {
      filtrados = filtrados.filter((p) =>
        (p.comparePrice !== null && Number(p.comparePrice) > Number(p.basePrice)) || descuentosPorClave.has(claveDescuento(p)),
      );
    }
    if (query.inStock) {
      filtrados = filtrados.filter((p) => p.variants.some((v) => v.stock.some((s) => s.quantity > 0)));
    }

    // Filtro por marca (característica "Marca", ver marcaDeSpecs). Las marcas
    // disponibles se arman ANTES de aplicarlo, con el mismo criterio que las
    // facetas de variantes de abajo: elegir "Creed" no hace desaparecer el
    // resto de las marcas del costado. Se aplica antes que las variantes, así
    // los conteos de "Contenido"/"Talle" ya son los de esa marca.
    const normalizarMarca = (s: string) => s.trim().toLowerCase();
    const marcasDisponibles = new Map<string, { value: string; count: number }>();
    for (const p of filtrados) {
      const marca = marcaDeSpecs(p.specs);
      if (!marca) continue;
      const k = normalizarMarca(marca);
      const e = marcasDisponibles.get(k);
      if (e) e.count++;
      else marcasDisponibles.set(k, { value: marca, count: 1 });
    }
    const availableBrands = [...marcasDisponibles.values()].sort((a, b) => a.value.localeCompare(b.value, 'es'));
    if (query.brand) {
      const elegidas = new Set(query.brand.split(',').map(normalizarMarca).filter(Boolean));
      if (elegidas.size > 0) {
        filtrados = filtrados.filter((p) => {
          const marca = marcaDeSpecs(p.specs);
          return !!marca && elegidas.has(normalizarMarca(marca));
        });
      }
    }

    // Filtro genérico por variación (talle, color, o cualquier otra que el
    // negocio haya definido — ver optionValues del DTO). optionValueIds que
    // trae ALGUNA variante con stock del producto — de ahí sale tanto el
    // listado de facetas disponibles como el filtro en sí.
    const cubiertosDe = (p: (typeof candidatos)[number]) =>
      new Set(p.variants.filter((v) => v.stock.some((s) => s.quantity > 0)).flatMap((v) => v.optionValues.map((ov) => ov.optionValueId)));

    // ProductOption es POR PRODUCTO — dos productos con una opción llamada
    // "Talle" son DOS filas distintas (dos ids distintos), no una
    // compartida. Sin normalizar por NOMBRE (bug real, encontrado probando
    // en vivo: el sidebar mostraba una sección "TALLE" por cada producto),
    // agrupar por `o.id` daba una faceta por producto en vez de una sola
    // "Talle" para todo el catálogo. Mismo criterio para los VALORES: "M" de
    // un producto y "M" de otro son dos ProductOptionValue.id distintos,
    // se funden acá por texto normalizado.
    const normalizar = (s: string) => s.trim().toLowerCase();

    // Facetas disponibles para el sidebar del catálogo — se arman ANTES de
    // aplicar el filtro de optionValues (con lo que ya pasó categoría/
    // búsqueda/precio/oferta/stock), no después: así elegir "Talle: M" no
    // hace desaparecer el resto de los talles/colores del sidebar, solo
    // reduce qué productos se ven — mismo criterio de UX que cualquier
    // filtro a facetas (Mercado Libre, Shopify, etc.). El "id" de cada
    // valor que se manda al frontend es una lista CSV de todos los
    // ProductOptionValue.id reales que representa (uno por producto que
    // tenga ese mismo "M") — el frontend lo trata como un id opaco, elegirlo
    // filtra por cualquiera de esos ids reales.
    const facetas = new Map<string, { name: string; values: Map<string, { value: string; ids: Set<string>; count: number }> }>();
    for (const p of filtrados) {
      const cubiertos = cubiertosDe(p);
      for (const o of p.options) {
        const nombreClave = normalizar(o.name);
        for (const v of o.values) {
          if (!cubiertos.has(v.id)) continue;
          if (!facetas.has(nombreClave)) facetas.set(nombreClave, { name: o.name, values: new Map() });
          const grupo = facetas.get(nombreClave)!.values;
          const valorClave = normalizar(v.value);
          if (!grupo.has(valorClave)) grupo.set(valorClave, { value: v.value, ids: new Set(), count: 0 });
          const entrada = grupo.get(valorClave)!;
          if (!entrada.ids.has(v.id)) { entrada.ids.add(v.id); entrada.count++; }
        }
      }
    }
    const availableOptions = [...facetas.entries()].map(([nombreClave, { name, values }]) => ({
      id: nombreClave,
      name,
      values: [...values.values()].map(({ value, ids, count }) => ({ id: [...ids].join(','), value, count })),
    }));

    // "id1,id2,..." de ProductOptionValue (cada checkbox del frontend ya
    // manda TODOS los ids reales que representa, ver arriba) — se agrupan
    // acá por NOMBRE DE OPCIÓN normalizado (no por optionId — mismo motivo
    // que arriba): dos talles elegidos son un OR entre sí (mostrar M O L),
    // pero talle Y color elegidos a la vez son un AND (tiene que tener
    // ambos, cada uno en ALGUNA variante con stock — no necesariamente la
    // MISMA variante). El mapeo valor→nombre sale de `candidatos` (todo id
    // elegible ya está ahí), sin pegarle a la base de nuevo.
    if (query.optionValues) {
      const seleccionados = query.optionValues.split(',').map((s) => s.trim()).filter(Boolean);
      const valorANombreOpcion = new Map<string, string>();
      for (const p of candidatos) for (const o of p.options) for (const v of o.values) valorANombreOpcion.set(v.id, normalizar(o.name));
      const gruposSeleccionados = new Map<string, Set<string>>();
      for (const id of seleccionados) {
        const nombreClave = valorANombreOpcion.get(id);
        if (!nombreClave) continue; // id que no corresponde a ningún valor real de este negocio
        if (!gruposSeleccionados.has(nombreClave)) gruposSeleccionados.set(nombreClave, new Set());
        gruposSeleccionados.get(nombreClave)!.add(id);
      }
      filtrados = filtrados.filter((p) => {
        const cubiertos = cubiertosDe(p);
        return [...gruposSeleccionados.values()].every((grupo) => [...grupo].some((id) => cubiertos.has(id)));
      });
    }

    // Toggle "Insignia de stock bajo" (showLowStock, Apariencia). Nunca se
    // expone la cantidad exacta acá — solo si ALGUNA variante que todavía
    // tiene stock está en (o por debajo de) su umbral de alerta
    // (VariantStock.stockMin, el mismo que ya usa el panel para avisar).
    const esBajoStock = (v: { stock: { quantity: number; stockMin: number }[] }) => {
      const qty = v.stock.reduce((s, r) => s + r.quantity, 0);
      const min = v.stock.reduce((s, r) => s + r.stockMin, 0);
      return qty > 0 && qty <= min;
    };

    // "Más vendidos": unidades totales históricas por producto (sin ventana de
    // tiempo — el storefront no tiene selector de rango como el reporte del
    // panel). Se agrupa OrderItem por variante y se sube a producto, mismo
    // patrón que ReportsService.products().
    let unidadesPorProducto: Map<string, number> | null = null;
    if (query.sort === 'bestselling') {
      const items = await this.prisma.orderItem.findMany({
        where: { isConcept: false, order: { businessId: business.id, deletedAt: null, status: { not: 'CANCELLED' } } },
        select: { quantity: true, variant: { select: { productId: true } } },
      });
      unidadesPorProducto = new Map();
      for (const it of items) {
        const key = it.variant.productId;
        unidadesPorProducto.set(key, (unidadesPorProducto.get(key) ?? 0) + it.quantity);
      }
      if (query.soldOnly) filtrados = filtrados.filter((p) => (unidadesPorProducto!.get(p.id) ?? 0) > 0);
    }

    // "Recomendados" del home: lo que los clientes reseñaron (reseñas
    // visibles, las ocultadas por el dueño no cuentan) o lo que está en
    // oferta — mismo criterio de oferta que `onSale` de arriba. Las reseñas
    // de Órbita son solo texto, sin estrellas: "más reseñado" es la señal
    // más honesta que hay de "a la gente le gustó".
    let resenasPorProducto: Map<string, number> | null = null;
    const enOferta = (p: (typeof candidatos)[number]) =>
      (p.comparePrice !== null && Number(p.comparePrice) > Number(p.basePrice)) || descuentosPorClave.has(claveDescuento(p));
    if (query.sort === 'recommended') {
      const grupos = await this.prisma.review.groupBy({
        by: ['productId'],
        where: { businessId: business.id, status: 'VISIBLE' },
        _count: { _all: true },
      });
      resenasPorProducto = new Map(grupos.map((g) => [g.productId, g._count._all]));
      filtrados = filtrados.filter((p) => (resenasPorProducto!.get(p.id) ?? 0) > 0 || enOferta(p));
    }

    const ordenados = filtrados.slice().sort((a, b) => {
      if (query.sort === 'precio-asc') return Number(a.basePrice) - Number(b.basePrice);
      if (query.sort === 'precio-desc') return Number(b.basePrice) - Number(a.basePrice);
      if (query.sort === 'bestselling') return (unidadesPorProducto!.get(b.id) ?? 0) - (unidadesPorProducto!.get(a.id) ?? 0);
      if (query.sort === 'recommended') {
        const porResenas = (resenasPorProducto!.get(b.id) ?? 0) - (resenasPorProducto!.get(a.id) ?? 0);
        return porResenas !== 0 ? porResenas : Number(enOferta(b)) - Number(enOferta(a));
      }
      return 0; // 'relevancia' (default): se queda con el orden del WHERE (position asc, createdAt desc si hay una categoría; si no, createdAt desc)
    });

    const total = ordenados.length;
    const pageItems = ordenados.slice((page - 1) * limit, (page - 1) * limit + limit);

    return {
      data: pageItems.map((p) => {
        const { price, comparePrice } = aplicarDescuento(
          precioRepresentativo(p.basePrice, p.variants, p.options.length > 0),
          p.comparePrice ? Number(p.comparePrice) : null,
          descuentosPorClave.get(claveDescuento(p)),
        );
        // Variantes para la card del catálogo (ver ProductCard.tsx): hasta
        // DOS tipos de opción (Color, Talle, etc. — en el orden en que el
        // vendedor las definió), cada uno con TODOS sus valores (sin tope
        // ahí — "máximo 2" es sobre cuántos TIPOS se muestran, no sobre
        // cuántos colores/talles tiene cada uno). Solo la opción "visual"
        // (ej. Color) trae `imageUrl` por valor — el resto (ej. Talle) no
        // tiene foto asociada, se muestra como texto en la card. `imageUrl`
        // puede ser null en la visual si el vendedor no le tagueó una foto a
        // ese valor puntual: el frontend cae a un degradé, mismo criterio
        // que el detalle de producto (ProductoDetalle.tsx).
        const variantOptions = p.options.slice(0, 2).map((o) => ({
          name: o.name,
          isVisual: o.isVisual,
          values: o.values.map((v) => ({
            value: v.value,
            imageUrl: o.isVisual ? (p.images.find((im) => im.optionValueId === v.id)?.url ?? null) : null,
          })),
        }));
        // Techo del rango de precio para la card ("De $X a $Y" — ver
        // ProductCard.tsx). Sin descuento aplicado a propósito: `price` de
        // arriba ya es el piso, potencialmente rebajado por un descuento
        // automático de alcance producto/categoría (mismo monto para toda la
        // variedad, no por variante puntual — ver comentario de itemsDescuento
        // más arriba); descontarle el mismo $ fijo al techo asumiría que un
        // descuento por PORCENTAJE vale igual en dólares arriba que abajo del
        // rango, lo cual no es cierto. Se compara contra el precio SIN
        // descontar (`p.basePrice`, el piso real) para no marcar un "rango"
        // falso cuando todas las variantes cuestan lo mismo y lo único que
        // bajó fue el descuento del piso.
        const priceTo =
          p.options.length > 0 && p.variants.length > 0
            ? Math.max(...p.variants.map((v) => Number(v.price)))
            : null;
        return {
          id: p.id,
          name: p.name,
          description: p.description,
          categoryId: p.categoryId,
          categoryName: p.category?.name ?? null,
          price,
          comparePrice,
          priceTo: priceTo !== null && priceTo > Number(p.basePrice) ? priceTo : null,
          imageUrl: pickPrimaryImageUrl(p.images),
          images: orderedImageUrls(p.images),
          variantOptions,
          isFeatured: p.isFeatured,
          // true = "se hace por pedido": se ve en la tienda pero solo se consulta por WhatsApp (sin carrito ni compra).
          byOrder: p.byOrder,
          inStock: p.variants.some((v) => v.stock.some((s) => s.quantity > 0)),
          lowStock: p.variants.some(esBajoStock),
          promoLabel: promoLabelsPorClave.get(claveDescuento(p))?.label ?? null,
          // Vencimiento del descuento REAL que se le está aplicando a este
          // producto — de ahí sale el "termina en 2d 4h" de la card (ver
          // ProductCard.tsx). null = no hay descuento, o lo hay pero sin fecha
          // de fin. Sale del descuento en sí, así que no puede prometer una
          // urgencia que no existe.
          offerEndsAt: descuentosPorClave.get(claveDescuento(p))?.endDate ?? null,
          createdAt: p.createdAt.toISOString(),
        };
      }),
      total,
      page,
      limit,
      availableOptions,
      availableBrands,
    };
  }

  /**
   * Link corto de un producto (`/p/<código>`, los primeros 8 caracteres de su id): para ponerlo en el texto de una
   * publicación de Instagram, donde un enlace largo con un UUID no se puede tocar y es feo de copiar. Devuelve el
   * id completo para que la tienda redirija a la ficha. Solo productos visibles de ESTA tienda.
   */
  async resolverLinkCorto(slug: string, codigo: string): Promise<{ id: string }> {
    if (!/^[0-9a-f]{8}$/i.test(codigo)) throw new NotFoundException('Producto no encontrado');
    const business = await this.resolveTiendaAbierta(slug);
    const product = await this.prisma.product.findFirst({
      where: { businessId: business.id, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] }, id: { startsWith: codigo.toLowerCase() } },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Producto no encontrado');
    return { id: product.id };
  }

  async getProduct(slug: string, id: string) {
    const business = await this.resolveTiendaAbierta(slug);
    const branch = await this.sucursalDeVenta(business.id);

    const productoBruto = await this.prisma.product.findFirst({
      where: { id, businessId: business.id, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } },
      include: {
        category: { select: { id: true, name: true } },
        productTags: { include: { tag: true } },
        options: { include: { values: { orderBy: { position: 'asc' } } }, orderBy: { position: 'asc' } },
        variants: {
          where: { isActive: true, deletedAt: null },
          // Orden determinístico — ver el mismo comentario en listProducts().
          orderBy: { createdAt: 'asc' },
          include: {
            optionValues: { include: { optionValue: true } },
            // Misma sucursal que valida el checkout — ver sucursalDeVenta().
            stock: { where: { branchId: branch.id }, select: { quantity: true, stockMin: true } },
          },
        },
        images: { orderBy: { position: 'asc' } },
      },
    });
    if (!productoBruto) throw new NotFoundException('Producto no encontrado');
    const vidriera = business.mode === 'SHOWCASE';
    const product = { ...productoBruto, variants: productoBruto.variants.map((v) => stockDeVidriera(v, vidriera || productoBruto.byOrder)) };

    // (RBT-613) Un ítem por CADA variante activa (no solo la representativa —
    // el cliente puede elegir cualquiera) más el ítem sintético a nivel padre
    // si el producto tiene opciones (mismo criterio que listProducts()). Así
    // agregar al carrito desde acá, la card o el picker de variante siempre
    // lleva el precio ya descontado.
    const tieneOpciones = product.options.length > 0;
    const itemsDescuento = [
      ...(tieneOpciones
        ? [{ variantId: `p:${product.id}`, productId: product.id, categoryId: product.categoryId, unitPrice: Number(product.basePrice) }]
        : []),
      ...product.variants.map((v) => ({
        variantId: v.id, productId: product.id, categoryId: product.categoryId, unitPrice: Number(v.price),
      })),
    ];
    const descuentosPorVariante = await this.discounts.descuentosDeItems(business.id, itemsDescuento);
    const promoLabelsPorVariante = await this.discounts.promoLabelsDeItems(business.id, itemsDescuento);

    const claveCabecera = tieneOpciones ? `p:${product.id}` : varianteRepresentativa(product.variants, false)?.id;
    const { price, comparePrice } = aplicarDescuento(
      precioRepresentativo(product.basePrice, product.variants, tieneOpciones),
      product.comparePrice ? Number(product.comparePrice) : null,
      claveCabecera ? descuentosPorVariante.get(claveCabecera) : undefined,
    );
    const promo = claveCabecera ? promoLabelsPorVariante.get(claveCabecera) : undefined;
    // "A qué corresponde" (RBT-675, varias promos activas a la vez): con
    // alcance CATEGORY, la categoría que matcheó en el detalle de UN
    // producto es siempre la propia (itemMatchesDiscount ya lo confirmó) —
    // no hace falta ninguna consulta nueva, category.name ya está cargado.
    // Con alcance PRODUCT, en cambio, los OTROS productos elegidos por la
    // tienda son finitos y curados a mano — vale la pena resolverlos y
    // mandarlos con nombre/foto para que el cliente los pueda ver/linkear
    // ("este 2x1 también incluye a...") en vez de dejarlo adivinar.
    let promoInfo: StorefrontPromoInfo | null = null;
    if (promo) {
      if (promo.scope === 'CATEGORY') {
        promoInfo = {
          label: promo.label, llevaCantidad: promo.llevaCantidad, pagaCantidad: promo.pagaCantidad,
          scope: 'CATEGORY', categoryName: product.category?.name ?? null, otherProducts: [],
        };
      } else {
        const otrosIds = promo.productIds.filter((pid) => pid !== product.id);
        const otros = otrosIds.length
          ? await this.prisma.product.findMany({
              where: { id: { in: otrosIds }, businessId: business.id, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } },
              select: { id: true, name: true, images: { where: { isPrimary: true }, take: 1, select: { url: true } } },
            })
          : [];
        promoInfo = {
          label: promo.label, llevaCantidad: promo.llevaCantidad, pagaCantidad: promo.pagaCantidad,
          scope: 'PRODUCT', categoryName: null,
          otherProducts: otros.map((p) => ({ id: p.id, name: p.name, imageUrl: p.images[0]?.url ?? null })),
        };
      }
    }

    return {
      id: product.id,
      name: product.name,
      description: product.description,
      categoryId: product.categoryId,
      categoryName: product.category?.name ?? null,
      // true = "se hace por pedido": la ficha no deja comprar ni agregar al carrito, solo consultar por WhatsApp.
      byOrder: product.byOrder,
      // Sin `cost`: es información privada de margen, no debe salir por una
      // ruta pública. Ver decisión documentada en PENDIENTES.md.
      price,
      comparePrice,
      // `promoLabel` se mantiene (el badge "2x1" de la foto, mismo criterio
      // que el catálogo); `promo` es la explicación rica que arma la sección
      // debajo del precio (ver ProductoDetalle.tsx).
      promoLabel: promo?.label ?? null,
      promo: promoInfo,
      isFeatured: product.isFeatured,
      specs: normalizarSpecs(product.specs),
      videoUrl: product.videoUrl,
      // Videos alternados con texto, debajo de Características (ver
      // ContenidoFicha en ProductoDetalle.tsx). [] = la ficha como siempre.
      contentBlocks: normalizarBloques(product.contentBlocks),
      tags: product.productTags.map((pt) => ({ id: pt.tag.id, name: pt.tag.name })),
      options: product.options.map((o) => ({
        id: o.id,
        name: o.name,
        position: o.position,
        isVisual: o.isVisual,
        values: o.values.map((v) => ({ id: v.id, value: v.value, position: v.position })),
      })),
      variants: product.variants.map((v) => {
        // Una sola fila posible acá: stock ya viene filtrado a UNA sucursal
        // (@@unique([variantId, branchId])).
        const qty = v.stock[0]?.quantity ?? 0;
        const min = v.stock[0]?.stockMin ?? 0;
        const precioVariante = aplicarDescuento(
          Number(v.price),
          v.comparePrice ? Number(v.comparePrice) : null,
          descuentosPorVariante.get(v.id),
        );
        return {
          id: v.id,
          sku: v.sku,
          price: precioVariante.price,
          comparePrice: precioVariante.comparePrice,
          isDefault: v.isDefault,
          optionValues: v.optionValues.map((ov) => ({ optionValueId: ov.optionValueId, value: ov.optionValue.value })),
          inStock: qty > 0,
          // false = el negocio (vidriera) no cargó el stock: la ficha no escribe ninguna cantidad ni "Sin stock".
          stockVisible: v.stockVisible,
          // lowStock usa el mismo umbral (stockMin) que ya alerta en el panel
          // — toggle "Insignia de stock bajo" de Apariencia.
          lowStock: qty > 0 && qty <= min,
          // El número EXACTO de stock solo se ve acotado a MAX_QTY_PUBLICO —
          // nunca el inventario completo de la tienda. Con poco stock (que es
          // justo cuando el comprador lo necesita) da el número real; con
          // mucho, se topea. Sirve además de límite por línea de pedido.
          maxQty: Math.min(qty, MAX_QTY_PUBLICO),
        };
      }),
      images: product.images.map((img) => ({
        url: img.url,
        position: img.position,
        isPrimary: img.isPrimary,
        optionValueId: img.optionValueId,
        hasAiBackground: img.hasAiBackground,
      })),
    };
  }

  // ── Carrito: revalidar contra la base antes de pagar ───────────────────────
  // El carrito del cliente vive en localStorage y puede tener semanas — nada
  // lo revalidaba nunca. Este endpoint le dice al frontend, por cada línea,
  // si sigue siendo comprable y con qué precio/stock REAL, para que el
  // carrito pueda avisar (producto borrado, variante desactivada, sin stock,
  // menos stock del pedido) antes de que el comprador se entere recién al
  // pagar con el 422 de OrdersService.create().
  //
  // El precio nunca se compara acá contra lo que mande el cliente (no se le
  // pide, ni se confiaría si lo mandara) — el frontend compara el `precio`
  // que YA tiene guardado contra el que devuelve esto, y avisa si cambió.
  async validateCart(
    slug: string,
    items: { variantId: string; quantity: number }[],
    opts: { couponCode?: string; customerId?: string } = {},
  ) {
    const business = await this.resolveTiendaAbierta(slug);
    const branch = await this.sucursalDeVenta(business.id);

    const variantIds = [...new Set(items.map((it) => it.variantId))];
    const variants = await this.prisma.productVariant.findMany({
      where: { id: { in: variantIds }, isActive: true, deletedAt: null, product: { businessId: business.id, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } } },
      include: {
        // Las imágenes son del PRODUCTO (con un optionValueId opcional que
        // las liga a un valor puntual, ej. "Negro") — la variante en sí no
        // tiene fotos propias. `categoryId` hace falta para matchear
        // descuentos automáticos de alcance CATEGORY (RBT-613).
        product: {
          select: {
            name: true, categoryId: true,
            images: { select: { url: true, isPrimary: true, optionValueId: true }, orderBy: { position: 'asc' } },
          },
        },
        optionValues: { include: { optionValue: true } },
        stock: { where: { branchId: branch.id }, select: { quantity: true } },
      },
    });
    const porId = new Map(variants.map((v) => [v.id, v]));

    // (RBT-613) Descuentos automáticos con las cantidades REALES del carrito
    // — a diferencia de listProducts()/getProduct() (quantity:1 por ítem),
    // acá sí importa el alcance TICKET (necesita un subtotal de verdad). Solo
    // con los ítems que existen de verdad: un variantId inventado o de un
    // producto borrado no puede llegar a resolverItemsDelCarrito() (que
    // rompe si no encuentra alguno) — sigue cayendo en NO_DISPONIBLE abajo.
    const itemsValidos = items.filter((it) => porId.has(it.variantId));
    const evaluado = await this.discounts.evaluarCarritoAutomatico(business.id, itemsValidos, {
      code: opts.couponCode,
      customerId: opts.customerId,
    });
    const descuentoPorVariante = new Map(evaluado.itemDiscounts.map((d) => [d.variantId, d]));

    const resultado = items.map((it) => {
      const v = porId.get(it.variantId);
      if (!v) {
        return {
          variantId: it.variantId, ok: false, motivo: 'NO_DISPONIBLE' as const,
          nombre: null, variante: null, precio: null, precioAnt: null, maxQty: 0, imgUrl: null,
          promoLabel: null, promoId: null,
        };
      }

      const qty = v.stock[0]?.quantity ?? 0;
      const maxQty = Math.min(qty, MAX_QTY_PUBLICO);
      const motivo = qty === 0 ? ('SIN_STOCK' as const) : qty < it.quantity ? ('STOCK_INSUFICIENTE' as const) : undefined;

      // Imagen: si algún valor de opción de ESTA variante (ej. "Negro") tiene
      // foto propia, esa; si no, la principal general del producto — mismo
      // criterio de fallback que pickPrimaryImageUrl ya usa en el resto del
      // storefront.
      const idsOpcion = new Set(v.optionValues.map((ov) => ov.optionValueId));
      const fotoDeVariante = v.product.images.find((img) => img.optionValueId && idsOpcion.has(img.optionValueId));
      const imgUrl = fotoDeVariante?.url ?? pickPrimaryImageUrl(v.product.images);

      // El monto que devuelve evaluateCart() es por TODO el renglón (precio ×
      // cantidad) — acá se muestra un precio por UNIDAD, así que se divide de
      // vuelta. Puede desviar hasta ~1 centavo del monto real que cobra el
      // pedido (que opera sobre el total del renglón, no por unidad) — la
      // fuente de verdad del cobro sigue siendo OrdersService.create().
      const descLinea = descuentoPorVariante.get(v.id);
      const { price: precio, comparePrice: precioAnt } = aplicarDescuento(
        Number(v.price),
        v.comparePrice ? Number(v.comparePrice) : null,
        descLinea ? { amount: descLinea.amount / it.quantity } : undefined,
      );

      // "2x1 aplicado"/"3x2 aplicado" (RBT-675, chip del carrito/checkout) —
      // a diferencia del resto de la línea (que ya viaja descontada en
      // `precio`, sea cual sea el tipo de descuento), esto se manda aparte y
      // gateado a `type === 'BUY_X_PAY_Y'` a propósito: el chip es específico
      // de esa promo, no un "hay descuento" genérico (eso ya lo dice
      // precioAnt).
      const esBuyXPayY = descLinea?.type === 'BUY_X_PAY_Y';

      return {
        variantId: v.id,
        ok: motivo === undefined,
        motivo,
        nombre: v.product.name,
        variante: v.optionValues.length > 0 ? v.optionValues.map((ov) => ov.optionValue.value).join(' / ') : null,
        precio,
        precioAnt,
        maxQty,
        imgUrl,
        promoLabel: esBuyXPayY ? descLinea!.discountName : null,
        promoId: esBuyXPayY ? descLinea!.discountId : null,
      };
    });

    return {
      items: resultado,
      ticketDiscount: evaluado.ticketDiscount
        ? {
            nombre: evaluado.ticketDiscount.discountName,
            monto: evaluado.ticketDiscount.amount,
            // Tasa que produjo `monto` — ver TicketDiscountResult.
            esPorcentaje: evaluado.ticketDiscount.type === 'PERCENT_TICKET',
            valor: evaluado.ticketDiscount.value,
          }
        : null,
      // Estado del cupón tipeado (si vino uno en `opts.couponCode`) — permite
      // mostrar "cupón inválido: <motivo>" apenas se escribe el código, sin
      // esperar a que el cliente confirme la compra para enterarse.
      coupon: evaluado.cupon,
    };
  }

  // ── Categorías ───────────────────────────────────────────────────────────

  async listCategories(slug: string) {
    const business = await this.resolveTiendaAbierta(slug);

    const categories = await this.prisma.category.findMany({
      where: { businessId: business.id, isActive: true },
      orderBy: { position: 'asc' },
      include: { _count: { select: { products: { where: { deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } } } } } },
    });

    // Una categoría madre casi nunca tiene productos propios (viven en las
    // hijas), así que filtrar solo por conteo la sacaba de la lista y el
    // storefront veía todas las subcategorías como raíces. Se conservan los
    // ancestros de toda categoría con productos; su `productCount` sigue siendo
    // el propio (0), el front decide cómo mostrarlas.
    const porId = new Map(categories.map((c) => [c.id, c]));
    const visibles = new Set(categories.filter((c) => (c._count?.products ?? 0) > 0).map((c) => c.id));
    for (const id of [...visibles]) {
      let padreId = porId.get(id)?.parentId ?? null;
      while (padreId && !visibles.has(padreId) && porId.has(padreId)) {
        visibles.add(padreId);
        padreId = porId.get(padreId)!.parentId;
      }
    }

    return categories
      .filter((c) => visibles.has(c.id))
      .map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        icon: c.icon,
        color: c.color,
        imageUrl: c.imageUrl,
        parentId: c.parentId,
        productCount: c._count.products,
      }));
  }

  // ── SEO público: qué le dice la tienda a Google ─────────────────────────────
  // El frontend arma el <head>, el sitemap y el robots.txt de cada tienda, pero
  // dos datos solo los sabe el backend: si la tienda corresponde que aparezca
  // en Google, y con qué dominio (el propio, si lo tiene).

  /**
   * ¿Debe aparecer en Google, y bajo qué dominio?
   *
   * `indexable` es verdadero solo con una tienda publicada y en línea, que no
   * sea la demo y tenga al menos un producto a la venta: una tienda vacía o en
   * pausa en el índice es una página sin nada que ofrecer, y la demo no es de
   * ningún comerciante. Se sigue pudiendo entrar a todas; solo se le pide a
   * Google que no las indexe.
   *
   * `primaryDomain` es el dominio propio ACTIVO (con DNS verificado y, desde
   * que "Activo" exige HTTPS, con certificado funcionando): ese es el que el
   * dueño quiere posicionar, y al que apuntan los canonical. Sin uno, la
   * tienda se queda con su subdominio de Órbita.
   */
  async getSeo(slug: string) {
    return this.seoDe(await this.resolveBusiness(slug));
  }

  private async seoDe(business: { id: string; isActive: boolean; isPaused: boolean; isDemo: boolean; hiddenFromSearch: boolean }) {
    // `hiddenFromSearch` es la moderación del equipo de Órbita: la tienda sigue
    // en línea y vendiendo, pero no se le pide a Google que la muestre.
    const abierta = business.isActive && !business.isPaused && !business.isDemo && !business.hiddenFromSearch;
    const [producto, dominios] = await Promise.all([
      abierta
        ? this.prisma.product.findFirst({
            where: { businessId: business.id, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } },
            select: { id: true },
          })
        : Promise.resolve(null),
      this.prisma.customDomain.findMany({
        where: { businessId: business.id, status: 'ACTIVE', dnsVerified: true },
        select: { domain: true, gscVerificationToken: true },
        orderBy: { createdAt: 'asc' }, // si hubiera más de uno, siempre el mismo primero
      }),
    ]);
    return {
      indexable: abierta && !!producto,
      primaryDomain: dominios[0]?.domain ?? null,
      // Search Console (ver search-console/): el contenido de la etiqueta <meta
      // name="google-site-verification"> que la portada del dominio propio tiene que
      // mostrar para que Google lo dé por verificado. Es público por naturaleza (va en el HTML).
      googleSiteVerification: dominios.map((d) => d.gscVerificationToken).filter((t): t is string => !!t),
    };
  }

  /**
   * El directorio público de tiendas (orbita.site/tiendas): las tiendas que
   * Órbita muestra como suyas, con el dominio al que hay que mandar al visitante.
   *
   * Es la forma de que una tienda nueva llegue sola a Google: el sitemap y el
   * robots.txt de cada tienda solo los lee Google DESPUÉS de haber llegado al
   * sitio, y llegar requiere un link desde algún lado. Esta lista es ese link, y
   * se arma sola: una tienda aparece cuando cumple los requisitos y deja de
   * aparecer si se pausa o se suspende.
   *
   * Es más exigente que `indexable` a propósito. Cada tienda de acá queda
   * enlazada desde orbita.site, y un directorio automático es lo primero que
   * usaría quien quiera abusar de la plataforma (tiendas falsas, marcas ajenas,
   * enlaces de SEO): por eso se pide una tienda con cara de tienda y se deja
   * pasar un tiempo antes de mostrarla.
   *   · publicada, en línea, no demo y no oculta por moderación (igual que `indexable`);
   *   · al menos DIRECTORIO_MIN_PRODUCTOS productos a la venta, cada uno con foto
   *     y precio mayor a cero (en Traslados el precio no se exige: «a consultar» es lo
   *     normal, y sin esto esos negocios nunca quedaban enlazados);
   *   · y que esos productos tengan más de DIRECTORIO_ESPERA_HORAS horas: da
   *     tiempo a que alguien del equipo vea una alta sospechosa antes de que
   *     aparezca enlazada.
   * Para Google la tienda sigue apareciendo por su cuenta (sitemap y robots).
   *
   * `domain` es el dominio propio ACTIVO, si lo tiene; si no, queda en null y el
   * frontend arma el subdominio de Órbita.
   *
   * Las tiendas se buscan en dos pasos (primero cuáles cumplen, después sus
   * datos): "tener 3 productos así" no se puede decir en un filtro simple. Con
   * miles de tiendas habría que pasarlo a una consulta propia.
   */
  async getDirectory(pagina = 1, porPagina = TIENDAS_POR_PAGINA, ahora = new Date()) {
    const antesDe = new Date(ahora.getTime() - DIRECTORIO_ESPERA_HORAS * 3_600_000);
    const grupos = await this.prisma.product.groupBy({
      by: ['businessId'],
      where: {
        deletedAt: null,
        status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] },
        OR: [
          { basePrice: { gt: 0 } },
          { business: { industry: { equals: 'turismo', mode: 'insensitive' } } },
        ],
        images: { some: {} },
        createdAt: { lte: antesDe },
        business: { isActive: true, isPaused: false, isDemo: false, hiddenFromSearch: false, deletedAt: null },
      },
      having: { id: { _count: { gte: DIRECTORIO_MIN_PRODUCTOS } } },
    });
    const ids = grupos.map((g) => g.businessId);
    if (ids.length === 0) return { total: 0, page: pagina, perPage: porPagina, stores: [] };

    const filas = await this.prisma.business.findMany({
      where: { id: { in: ids } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }], // orden estable: la misma tienda no salta de página
      skip: (pagina - 1) * porPagina,
      take: porPagina,
      select: {
        name: true,
        subdomain: true,
        storefrontConfig: { select: { storeName: true, tagline: true, logoUrl: true } },
        customDomains: {
          where: { status: 'ACTIVE', dnsVerified: true },
          select: { domain: true },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
      },
    });
    return {
      total: ids.length,
      page: pagina,
      perPage: porPagina,
      stores: filas.map((b) => ({
        name: b.storefrontConfig?.storeName?.trim() || b.name,
        subdomain: b.subdomain,
        domain: b.customDomains[0]?.domain ?? null,
        description: b.storefrontConfig?.tagline?.trim() || null,
        logoUrl: b.storefrontConfig?.logoUrl ?? null,
      })),
    };
  }

  /**
   * Lo que va al sitemap.xml de la tienda: sus categorías con productos y sus
   * productos a la venta, con la fecha de la última modificación. Una tienda
   * que no debe indexarse devuelve las listas vacías.
   *
   * Dos categorías con el mismo slug (una "remeras" en Hombre y otra en Mujer,
   * el slug es único por padre) se dejan afuera: la ruta /catalogo/:slug no
   * sabría cuál mostrar, y es mejor no listar una URL ambigua que listarla mal.
   */
  async getSitemap(slug: string) {
    const business = await this.resolveBusiness(slug);
    // El sitemap no necesita los tokens de verificación de Google: solo si indexa y bajo qué dominio.
    const { indexable, primaryDomain } = await this.seoDe(business);
    const seo = { indexable, primaryDomain };
    if (!seo.indexable) return { ...seo, categories: [], products: [] };

    const publicos = { deletedAt: null, status: { in: ['PUBLISHED' as const, 'OUT_OF_STOCK' as const] } };
    const [categorias, productos] = await Promise.all([
      this.prisma.category.findMany({
        where: { businessId: business.id, isActive: true },
        select: { slug: true, updatedAt: true, _count: { select: { products: { where: publicos } } } },
      }),
      this.prisma.product.findMany({
        where: { businessId: business.id, ...publicos },
        select: { id: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: MAX_URLS_SITEMAP,
      }),
    ]);
    const repetidos = new Set(categorias.map((c) => c.slug).filter((s, i, todos) => todos.indexOf(s) !== i));
    return {
      ...seo,
      categories: categorias
        .filter((c) => c._count.products > 0 && !repetidos.has(c.slug))
        .map((c) => ({ slug: c.slug, updatedAt: c.updatedAt.toISOString() })),
      products: productos.map((p) => ({ id: p.id, updatedAt: p.updatedAt.toISOString() })),
    };
  }

  // ── Cupones públicos (RBT-615/616 — vista del cliente) ─────────────────────
  // Los que el cliente puede copiar y aplicar en el checkout. Solo cupones
  // (code != null) PÚBLICOS (isPrivate = false — los privados se acceden por
  // link/código directo, no se listan), activos, vigentes y no agotados. No se
  // exponen datos internos (usesConsumed, límites, createdBy): solo lo que el
  // comprador necesita para decidir usarlo.
  async listCoupons(slug: string) {
    const business = await this.resolveTiendaAbierta(slug);
    const now = new Date();

    const rows = await this.prisma.discount.findMany({
      where: {
        businessId: business.id,
        code: { not: null },
        deletedAt: null,
        isActive: true,
        isPrivate: false,
        startDate: { lte: now },
        OR: [{ endDate: null }, { endDate: { gte: now } }],
      },
      include: { categories: true },
      orderBy: { createdAt: 'desc' },
    });

    // Agotados: comparar dos columnas (usesConsumed vs maxUsesTotal) no es
    // trivial en el where de Prisma, se filtra en memoria (mismo criterio que
    // discounts.service.evaluate()).
    const vigentes = rows.filter((d) => d.maxUsesTotal == null || d.usesConsumed < d.maxUsesTotal);

    // Nombres de las categorías alcanzadas (cupones scope=CATEGORY). Se traen
    // aparte porque DiscountCategory no tiene relación directa a Category.
    const categoryIds = [...new Set(vigentes.flatMap((d) => d.categories.map((c) => c.categoryId)))];
    const nombrePorCategoria = new Map<string, string>();
    if (categoryIds.length) {
      const cats = await this.prisma.category.findMany({
        where: { id: { in: categoryIds }, businessId: business.id },
        select: { id: true, name: true },
      });
      for (const c of cats) nombrePorCategoria.set(c.id, c.name);
    }

    return vigentes.map((d) => ({
      code: d.code!,
      name: d.name,
      type: d.type,
      value: Number(d.value),
      minAmount: d.minAmount != null ? Number(d.minAmount) : null,
      endDate: d.endDate ? d.endDate.toISOString() : null,
      categories: d.categories
        .map((c) => nombrePorCategoria.get(c.categoryId))
        .filter((n): n is string => !!n),
    }));
  }

  // Validaciones de vigencia compartidas entre exclusiveDiscount() (cupón, vía
  // código), discountLanding() (descuento, vía id) y listProducts() con
  // ?discountCode/?discountId — mismo criterio que
  // DiscountsService.validateCoupon() usa en el checkout.
  private async resolverDescuentoVigentePorWhere(where: Prisma.DiscountWhereInput, entidad: 'Cupón' | 'Descuento') {
    const now = new Date();
    const d = await this.prisma.discount.findFirst({
      where,
      include: { categories: true, products: true },
    });
    if (!d) throw new NotFoundException(`${entidad} no encontrado`);
    if (!d.isActive) throw new NotFoundException(`Este ${entidad.toLowerCase()} ya no está disponible`);
    if (d.startDate > now) throw new NotFoundException(`Este ${entidad.toLowerCase()} todavía no está vigente`);
    if (d.endDate && d.endDate < now) throw new NotFoundException(`Este ${entidad.toLowerCase()} ya expiró`);
    if (d.maxUsesTotal != null && d.usesConsumed >= d.maxUsesTotal) throw new NotFoundException(`Este ${entidad.toLowerCase()} agotó sus usos disponibles`);
    return d;
  }

  // Cupón — por código (el cliente lo tipea o llega en la URL del link).
  private resolverDescuentoVigente(businessId: string, code: string) {
    // Sin distinguir mayúsculas, igual que al validar el carrito (auditoría
    // interna 10/09, ítem api.coupons).
    return this.resolverDescuentoVigentePorWhere({ businessId, code: { equals: code.trim(), mode: 'insensitive' }, deletedAt: null }, 'Cupón');
  }

  // Descuento — por id (nunca por código: un descuento siempre tiene
  // `code: null`, ver DiscountsService). Un id adivinado no resuelve nada:
  // hace falta que el dueño lo haya hecho público de alguna de las dos formas.
  //
  //   - `linkActive` — el "link compartible" de Descuentos, que es para lo que
  //     nació este resolver.
  //   - `countdownConfig` — el descuento que gestiona la oferta relámpago
  //     (paquete Avanzado). No tiene ni necesita link compartible:
  //     ya se está anunciando en la tienda con su cuenta regresiva, y sus
  //     productos aparecen en el catálogo con el precio descontado y el
  //     "Termina en 2d 4h". Es lo que le permite a la sección de la portada
  //     (CountdownOfertaSection.tsx) pedir "los productos de esta promo" con
  //     ?discountId=, sin un endpoint nuevo que repita todo el armado de cards.
  private resolverDescuentoVigentePorId(businessId: string, id: string) {
    return this.resolverDescuentoVigentePorWhere(
      {
        businessId,
        id,
        code: null,
        deletedAt: null,
        OR: [{ linkActive: true }, { countdownConfig: { isNot: null } }],
      },
      'Descuento',
    );
  }

  // Resuelve un código puntual por link directo — a diferencia de
  // listCoupons() no filtra por isPrivate: el sentido de un link exclusivo es
  // justamente llegar a un cupón que NO aparece en el listado general de
  // /cupones (isPrivate:true), pero un link a un cupón público también tiene
  // que funcionar igual. Sin carrito acá todavía, así que no corre
  // evaluateCart(): esta pantalla solo muestra el cupón, el descuento real se
  // calcula recién al aplicarlo.
  async exclusiveDiscount(slug: string, code: string) {
    const business = await this.resolveTiendaAbierta(slug);
    const d = await this.resolverDescuentoVigente(business.id, code);

    const nombrePorCategoria = new Map<string, string>();
    if (d.categories.length) {
      const cats = await this.prisma.category.findMany({
        where: { id: { in: d.categories.map((c) => c.categoryId) }, businessId: business.id },
        select: { id: true, name: true },
      });
      for (const c of cats) nombrePorCategoria.set(c.id, c.name);
    }

    return {
      code: d.code!,
      name: d.name,
      type: d.type,
      value: Number(d.value),
      // Alcance — el frontend lo usa para decidir si tiene sentido pedir
      // /products?discountCode=... (producto/categoría) o mandar directo al
      // catálogo general (ticket: aplica a toda la compra, sin productos
      // puntuales que filtrar).
      scope: d.scope,
      minAmount: d.minAmount != null ? Number(d.minAmount) : null,
      endDate: d.endDate ? d.endDate.toISOString() : null,
      categories: d.categories.map((c) => nombrePorCategoria.get(c.categoryId)).filter((n): n is string => !!n),
    };
  }

  // Resuelve un DESCUENTO (no cupón — code siempre null) por link directo,
  // identificado por id. A diferencia de exclusiveDiscount() no hay código
  // para copiar/aplicar: el descuento es automático, el link solo sirve para
  // navegar directo a los productos alcanzados (ver listProducts con
  // ?discountId=). Sin destino configurable como el cupón — el alcance del
  // descuento YA define a dónde lleva.
  async discountLanding(slug: string, id: string) {
    const business = await this.resolveTiendaAbierta(slug);
    const d = await this.resolverDescuentoVigentePorId(business.id, id);

    const nombrePorCategoria = new Map<string, string>();
    if (d.categories.length) {
      const cats = await this.prisma.category.findMany({
        where: { id: { in: d.categories.map((c) => c.categoryId) }, businessId: business.id },
        select: { id: true, name: true },
      });
      for (const c of cats) nombrePorCategoria.set(c.id, c.name);
    }

    return {
      id: d.id,
      name: d.name,
      type: d.type,
      value: Number(d.value),
      scope: d.scope,
      minAmount: d.minAmount != null ? Number(d.minAmount) : null,
      endDate: d.endDate ? d.endDate.toISOString() : null,
      categories: d.categories.map((c) => nombrePorCategoria.get(c.categoryId)).filter((n): n is string => !!n),
    };
  }
}
