import type { PrismaClient } from '@prisma/client';

// Consejos para mejorar los detalles de la tienda (fotos, descripciones, logo, banner, categorías, promos). Los pidió un dueño
// el 18/12/2026 ("estaría bueno que mandes consejos para ir mejorando cada detalle de la página"). Salen en el reporte de los
// lunes ("Para mejorar tu tienda") y cuando el dueño le pregunta a Orbi por WhatsApp "¿cómo mejoro mi tienda?".
//
// Reglas fijas y no IA, igual que los consejos de ventas del reporte (consejosPara): son gratis, no inventan y el dueño
// entiende de dónde salen. Van de lo que más pesa en una venta (que haya productos, que tengan foto) a lo más general.

export interface ProductoRevisado {
  nombre: string;
  fotos: number;
  descripcion: string | null;
  categoriaId: string | null;
}

export interface DatosDeLaTienda {
  productos: ProductoRevisado[];
  tieneLogo: boolean;
  /** Al menos un slide propio de la portada con foto. Sin eso, la tienda arma unos de color con las categorías. */
  bannerConFoto: boolean;
  categorias: number;
  promosActivas: number;
  tieneInstagram: boolean;
  /** Turismo es una página de destinos: no aplican categorías, promos ni "cuántos productos". */
  esTurismo: boolean;
}

/** Una descripción más corta que esto no dice nada ("Remera", "lindo"). */
const DESCRIPCION_MINIMA = 20;
const POCOS_PRODUCTOS = 8;
/** Con esta cantidad de productos sin ordenar, conviene separarlos en categorías. */
const PRODUCTOS_PARA_CATEGORIAS = 8;

const comillas = (n: string) => `«${n.trim()}»`;

/** "«A»", "«A» y «B»", "«A», «B» y 3 más". */
function cuales(nombres: string[]): string {
  if (nombres.length === 1) return comillas(nombres[0]);
  if (nombres.length === 2) return `${comillas(nombres[0])} y ${comillas(nombres[1])}`;
  const resto = nombres.length - 2;
  return `${comillas(nombres[0])}, ${comillas(nombres[1])} y ${resto} más`;
}

export function mejorasPara(d: DatosDeLaTienda, max = 3): string[] {
  const que = d.esTurismo ? 'destinos' : 'productos';
  const panel = d.esTurismo ? 'Destinos' : 'Catálogo';
  const sitio = d.esTurismo ? 'página' : 'tienda';
  if (d.productos.length === 0) {
    return [`Todavía no tenés ${que} publicados. Es lo primero: con algunos cargados la ${sitio} ya se puede compartir.`];
  }
  const mejoras: string[] = [];

  const sinFoto = d.productos.filter((p) => p.fotos === 0);
  if (sinFoto.length) {
    const verbo = sinFoto.length === 1 ? 'no tiene' : 'no tienen';
    mejoras.push(`${cuales(sinFoto.map((p) => p.nombre))} ${verbo} foto. Sin foto casi nadie ${d.esTurismo ? 'consulta' : 'compra'}: subile una desde ${panel} en el panel.`);
  }

  const unaFoto = d.productos.filter((p) => p.fotos === 1);
  // Una sola foto en un par de productos es normal; se avisa cuando es lo común en la tienda.
  if (unaFoto.length >= 3 && unaFoto.length * 2 >= d.productos.length) {
    mejoras.push(
      `${cuales(unaFoto.map((p) => p.nombre))} tienen una sola foto. Sumá 2 o 3 más (${d.esTurismo ? 'del lugar, del camino, de tus pasajeros' : 'de cerca, de costado, en uso'}): ayudan a decidir sin tener que preguntarte.`,
    );
  }

  const sinDescripcion = d.productos.filter((p) => (p.descripcion ?? '').trim().length < DESCRIPCION_MINIMA);
  if (sinDescripcion.length) {
    const verbo = sinDescripcion.length === 1 ? 'no tiene' : 'no tienen';
    mejoras.push(
      `${cuales(sinDescripcion.map((p) => p.nombre))} ${verbo} descripción. Contá ${d.esTurismo ? 'qué incluye, cuánto dura y desde dónde salís' : 'medidas, material o talles'}: es lo primero que te preguntan por mensaje.`,
    );
  }

  if (!d.tieneLogo) {
    mejoras.push(`Tu ${sitio} no tiene logo. Subilo en ${d.esTurismo ? 'Configuración' : 'Configuración → Apariencia'}: se ve arriba de todo y en la pestaña del navegador.`);
  }

  if (!d.bannerConFoto && !d.esTurismo) {
    mejoras.push('La portada no tiene una foto tuya en el banner. Poné una de tus productos en Configuración → Apariencia: es lo primero que ve quien entra.');
  }

  if (!d.esTurismo) {
    const sinCategoria = d.productos.filter((p) => !p.categoriaId).length;
    if (d.productos.length >= PRODUCTOS_PARA_CATEGORIAS && (d.categorias <= 1 || sinCategoria * 2 >= d.productos.length)) {
      mejoras.push('Tus productos están casi todos juntos. Separalos en categorías (en Categorías del panel) así encuentran rápido lo que buscan.');
    }
    if (d.productos.length < POCOS_PRODUCTOS) {
      mejoras.push(`Tenés ${d.productos.length} ${d.productos.length === 1 ? 'producto' : 'productos'}. Con más variedad la tienda se ve más completa y la gente vuelve a mirar.`);
    }
    if (d.promosActivas === 0) {
      mejoras.push('No tenés ninguna promo activa. Un descuento o un cupón por unos días (en Descuentos) es una buena excusa para compartir la tienda.');
    }
  }

  if (!d.tieneInstagram) {
    mejoras.push(`Sumá tu Instagram en ${d.esTurismo ? 'Configuración' : 'Configuración → Redes'}: aparece al pie de la ${sitio} y da confianza ver que hay alguien detrás.`);
  }

  return mejoras.slice(0, max);
}

/** El mensaje de WhatsApp cuando el dueño pregunta cómo mejorar su tienda. */
export function mensajeDeMejoras(mejoras: string[], esTraslados = false): string {
  if (mejoras.length === 0) {
    if (esTraslados) return 'Tu página está muy completa: fotos, descripciones y logo. Lo que más suma ahora es compartirla: el link en tus estados de WhatsApp y en la bio de Instagram.';
    return 'Tu tienda está muy completa: fotos, descripciones, logo, banner y promos. Lo que más suma ahora es compartirla: el link en tus estados de WhatsApp y en la bio de Instagram.';
  }
  const lista = mejoras.map((m, i) => `${i + 1}. ${m}`).join('\n\n');
  return `Te paso lo que más le sumaría a tu ${esTraslados ? 'página' : 'tienda'} hoy:\n\n${lista}\n\nCuando lo hagas, preguntame de nuevo y te digo lo que sigue.`;
}

// "¿Cómo mejoro mi tienda?", "dame consejos para la página", "qué le falta a mi tienda", "tips para vender más".
const PIDE_CONSEJO = /\b(consejos?|tips?|sugerencias?|recomendaci[oó]n(?:es)?|recomend[aá]s|mejorar|mejoro|mejoramos|mejoras?|le falta|qu[eé] (?:me )?falta|qu[eé] (?:puedo|podr[ií]a) (?:cambiar|mejorar|hacer))\b/i;
const DE_LA_TIENDA = /\b(tienda|p[aá]gina|cat[aá]logo|web|negocio|vender|ventas|venda)\b/i;
// "Mejorá la foto de X", "mejorar el precio", "cambiá la descripción": son pedidos de un cambio, los atiende Orbi.
const ES_UN_CAMBIO = /\b(foto|precio|stock|descripci[oó]n|producto|nombre|talle|color|cup[oó]n|descuento|promo)\s+(?:de|del|a|al)\b/i;

export const esPedidoDeConsejos = (t: string): boolean => {
  const texto = t.trim();
  return texto.length > 0 && texto.length <= 200 && PIDE_CONSEJO.test(texto) && DE_LA_TIENDA.test(texto) && !ES_UN_CAMBIO.test(texto);
};

type ConPrisma = Pick<PrismaClient, 'product' | 'storefrontConfig' | 'category' | 'discount' | 'businessConfig' | 'business'>;

function slidesConFoto(slides: unknown): boolean {
  return Array.isArray(slides) && slides.some((s) => !!s && typeof s === 'object' && typeof (s as { img?: unknown }).img === 'string' && !!(s as { img: string }).img.trim());
}

/** Lee lo que hace falta para las reglas. Los productos a la vista: publicados o sin stock, sin los borrados. */
export async function revisarTienda(prisma: ConPrisma, businessId: string, ahora = new Date()): Promise<DatosDeLaTienda> {
  const [productos, apariencia, categorias, promosActivas, config, negocio] = await Promise.all([
    prisma.product.findMany({
      where: { businessId, deletedAt: null, status: { in: ['PUBLISHED', 'OUT_OF_STOCK'] } },
      select: { name: true, description: true, categoryId: true, _count: { select: { images: true } } },
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      take: 500,
    }),
    prisma.storefrontConfig.findFirst({ where: { businessId }, select: { logoUrl: true, heroSlides: true } }),
    prisma.category.count({ where: { businessId, isActive: true } }),
    prisma.discount.count({
      where: { businessId, isActive: true, deletedAt: null, startDate: { lte: ahora }, OR: [{ endDate: null }, { endDate: { gt: ahora } }] },
    }),
    prisma.businessConfig.findFirst({ where: { businessId }, select: { instagram: true } }),
    prisma.business.findFirst({ where: { id: businessId }, select: { industry: true } }),
  ]);
  return {
    productos: productos.map((p) => ({ nombre: p.name, fotos: p._count.images, descripcion: p.description, categoriaId: p.categoryId })),
    tieneLogo: !!apariencia?.logoUrl?.trim(),
    bannerConFoto: slidesConFoto(apariencia?.heroSlides),
    categorias,
    promosActivas,
    tieneInstagram: !!config?.instagram?.trim(),
    esTurismo: (negocio?.industry ?? '').toLowerCase() === 'turismo',
  };
}
