import type { PrismaClient } from '@prisma/client';
import { linkDelPanel } from '../common/utils/links-de-la-tienda';
import { moduloDe } from '../platform/modulos-negocio';
import { vigenteDeTurnos } from '../subscriptions/limites-turnos';
import { mejorasPara, revisarTienda, type DatosDeLaTienda } from './mejoras-de-la-tienda';

// «Analizá mi página» (pedido de Mateo, 31/12/2026): el dueño toca el botón del seguimiento, o lo escribe, y Orbi le dice qué está
// bien, qué le mejoraría y cómo hacer que lo vea más gente. Lo contesta solo: no pasa por una persona del equipo.
//
// Suma a la revisión de los lunes (mejoras-de-la-tienda.ts) lo que se nota al entrar a la página. También son reglas fijas y no IA:
// es gratis, sale al instante y solo dice lo que está en la base.

export interface DatosDelAnalisis extends DatosDeLaTienda {
  /** Los carteles de la portada, en orden. */
  carteles: { titulo: string; conFoto: boolean }[];
  /** Productos con un precio tachado: también son ofertas. */
  enOferta: number;
  nombresDeCategorias: { id: string; nombre: string }[];
  /** Tiene carrito pero no se le puede pagar con tarjeta ni con Mercado Pago. */
  sinPagoOnline: boolean;
  /** Con el Avanzado (o en prueba), Orbi hace los cambios por el chat. Si no, el link de su panel. */
  panel: string | null;
}

const MAX_MEJORAS = 5;
/** Con más productos "mal ubicados" que esto, es la forma en que ordena su catálogo y no un descuido. */
const MAX_MAL_UBICADOS = 3;

const comillas = (t: string) => `«${t.trim()}»`;
const enumerar = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

const CONECTORES = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'con', 'para', 'en']);
/** Las palabras que importan, sin acentos ni plural: «Relojes de pared» → reloj, pared. */
const palabras = (t: string): string[] =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/)
    .filter((p) => p && !CONECTORES.has(p))
    .map((p) => (p.length > 4 ? p.replace(/(es|s)$/, '') : p));

/** «Relojes personalizados» cargado en «Árboles de la vida» cuando existe «Relojes». */
export function malUbicados(d: Pick<DatosDelAnalisis, 'productos' | 'nombresDeCategorias'>): { producto: string; esta: string; iria: string }[] {
  const r: { producto: string; esta: string; iria: string }[] = [];
  for (const p of d.productos) {
    const suya = d.nombresDeCategorias.find((c) => c.id === p.categoriaId);
    const nombre = palabras(p.nombre);
    if (!suya || !nombre.length || palabras(suya.nombre)[0] === nombre[0]) continue;
    const mejor = d.nombresDeCategorias.find((c) => {
      const cat = palabras(c.nombre);
      return c.id !== suya.id && cat[0] === nombre[0] && cat.every((x) => nombre.includes(x));
    });
    if (mejor) r.push({ producto: p.nombre, esta: suya.nombre, iria: mejor.nombre });
  }
  return r.length <= MAX_MAL_UBICADOS ? r : [];
}

function deLaPortada(d: DatosDelAnalisis): string[] {
  const sinFoto = d.carteles.filter((c) => !c.conFoto);
  // Sin ninguna foto ya lo dice la revisión general; acá, los que quedaron vacíos al lado de uno que sí tiene.
  if (!sinFoto.length || sinFoto.length === d.carteles.length) return [];
  const nombres = sinFoto.map((c) => c.titulo).filter(Boolean);
  const cuales = nombres.length ? ` (${enumerar(nombres.map(comillas))})` : '';
  const uno = sinFoto.length === 1;
  const oferta = d.promosActivas === 0 && d.enOferta === 0 && nombres.find((t) => /ofertas?|descuentos?|promos?/i.test(t));
  return [
    `En la portada van pasando ${d.carteles.length} carteles y ${uno ? 'uno está' : `${sinFoto.length} están`} sin foto${cuales}. ` +
      `${uno ? 'Ponele una foto o sacalo' : 'Ponele una foto a cada uno o sacalos'}: se cambian en Configuración → Apariencia.` +
      (oferta ? ` Y hoy no tenés ofertas cargadas, así que ${comillas(oferta)} no lleva a nada.` : ''),
  ];
}

function loQueEstaBien(d: DatosDelAnalisis): string[] {
  const que = d.esTurismo ? 'destinos' : 'productos';
  const n = d.productos.length;
  const descriptos = d.productos.filter((p) => (p.descripcion ?? '').trim().length >= 20).length;
  return [
    n >= 8 && `ya tenés ${n} ${que} publicados`,
    d.bannerConFoto && 'la portada tiene una foto tuya',
    !d.esTurismo && d.categorias > 1 && 'está ordenado por categorías',
    n > 0 && descriptos * 10 >= n * 8 && 'casi todo tiene su descripción',
    d.tieneLogo && 'pusiste tu logo',
  ].filter((x): x is string => !!x).slice(0, 3);
}

const MAS_GENTE = [
  '• Poné el link en la biografía de Instagram y en tus estados de WhatsApp.',
  '• Hacé publicidad en Instagram: elegí la publicación que más gustó, tocá *Promocionar* y que lleve a tu página. Con poca plata y 4 o 5 días ya ves si entra más gente. Necesitás la cuenta profesional, que es gratis.',
].join('\n');

// El cierre no invita a que conteste el equipo (Mateo, 31/12/2026): lo que quiera cambiar lo resuelve Orbi o su panel.
const cierre = (panel: string | null): string =>
  `${panel ? `Todo esto se cambia desde tu panel:\n${panel}\n\n` : 'Si querés cambiar algo, escribilo por acá y te ayudo en el momento. '}Cuando termines, escribime *analizá mi página* y la miro de nuevo.`;

function armar(bien: string[], mejoras: string[], panel: string | null): string {
  return [
    '¡Listo, ya miré tu página! 👀',
    ...(bien.length ? [`*Lo que está bien:* ${enumerar(bien)}.`] : []),
    ...(mejoras.length
      ? [`*Lo que le mejoraría:*\n\n${mejoras.map((m, i) => `${i + 1}. ${m}`).join('\n\n')}`]
      : ['No le cambiaría nada importante: está muy completa. Lo que más suma ahora es que la vea más gente.']),
    `*Para que te conozca más gente:*\n${MAS_GENTE}`,
    cierre(panel),
  ].join('\n\n');
}

export function mensajeDelAnalisis(d: DatosDelAnalisis): string {
  // Sin nada cargado, lo demás no importa todavía.
  if (d.productos.length === 0) return armar([], mejorasPara(d), d.panel);
  const mejoras = [
    ...deLaPortada(d),
    ...mejorasPara(d, 3),
    ...malUbicados(d).slice(0, 1).map((m) => `${comillas(m.producto)} está en ${comillas(m.esta)}. Quizás conviene pasarlo a ${comillas(m.iria)}, así lo encuentran más rápido.`),
    ...(d.sinPagoOnline ? ['Hoy no te pueden pagar con tarjeta. Si conectás Mercado Pago (en Configuración → Pagos), pagan en el momento y no tenés que esperar el comprobante.'] : []),
  ];
  return armar(loQueEstaBien(d), mejoras.slice(0, MAX_MEJORAS), d.panel);
}

/** Turnos, Alquileres y Gimnasio no tienen productos: se mira lo que sí hay. */
export function mensajeDelAnalisisDeReservas(d: { cargados: number; esTurnos: boolean; tieneLogo: boolean; tieneInstagram: boolean; panel: string | null }): string {
  const que = d.esTurnos ? (d.cargados === 1 ? 'agenda' : 'agendas') : d.cargados === 1 ? 'espacio' : 'espacios';
  const bien = [d.cargados > 0 && `ya tenés ${d.cargados} ${que} para reservar`, d.tieneLogo && 'pusiste tu logo', d.tieneInstagram && 'sumaste tu Instagram'].filter((x): x is string => !!x);
  const mejoras = [
    ...(d.cargados === 0 ? [`Todavía no cargaste ${d.esTurnos ? 'ninguna agenda' : 'ningún espacio'}. Es lo primero: sin eso no te pueden reservar.`] : []),
    ...(d.tieneLogo ? [] : ['Tu página no tiene logo. Se ve arriba de todo y ayuda a que te reconozcan.']),
    `Revisá las fotos: ${d.esTurnos ? 'del lugar y de tus trabajos' : 'del lugar, de día y con buena luz'}. Es lo que más mira quien todavía no te conoce.`,
    'Fijate que cada opción tenga su precio y qué incluye: es lo primero que te preguntan por mensaje.',
    ...(d.tieneInstagram ? [] : ['Sumá tu Instagram: da confianza ver que hay alguien detrás.']),
  ];
  return armar(bien, mejoras, d.panel);
}

const PIDE_ANALISIS = /\b(anali[zc](?:a|á|as|ás|ar|en|ame|áme|ala|enla|arla|e|é)|revis(?:a|á|ar|en|ame|áme)|mir(?:a|á|en|ame|áme))(?:\s+(?:mi|la|esta|nuestra))?\s+(?:p[aá]gina|web|tienda)(?=[\s.!?,]|$)/i;

/** "Analizá mi página", escrito en vez de tocado. */
export const pideAnalisisDeLaPagina = (t: string | undefined): boolean => {
  const texto = (t ?? '').trim();
  return texto.length > 0 && texto.length <= 80 && PIDE_ANALISIS.test(texto);
};

type ConPrisma = Pick<PrismaClient, 'product' | 'storefrontConfig' | 'category' | 'discount' | 'businessConfig' | 'business' | 'businessAddon' | 'subscription'>;

/** Mira la página de ese negocio y arma lo que Orbi le contesta. */
export async function analizarPagina(prisma: ConPrisma, businessId: string): Promise<string> {
  const [negocio, apariencia, config] = await Promise.all([
    prisma.business.findFirst({ where: { id: businessId }, select: { mode: true, subdomain: true, reservasConfig: { select: { modulo: true } }, _count: { select: { reservasRecursos: { where: { eliminadoEn: null } } } } } }),
    prisma.storefrontConfig.findFirst({ where: { businessId }, select: { logoUrl: true, heroSlides: true } }),
    prisma.businessConfig.findFirst({ where: { businessId }, select: { instagram: true, acceptsMercadopago: true, acceptsCard: true } }),
  ]);
  const modulo = moduloDe(negocio?.reservasConfig ?? []);
  const conOrbi = modulo === 'TURNOS'
    ? !!(await vigenteDeTurnos(prisma, businessId))?.avanzado
    : modulo === 'TIENDA' && !!(await prisma.businessAddon.findFirst({
        where: { businessId, type: 'ADVANCED', isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, select: { id: true },
      }));
  const panel = conOrbi || !negocio ? null : linkDelPanel(negocio.subdomain, '/panel');
  if (modulo !== 'TIENDA' && modulo !== 'POS') {
    return mensajeDelAnalisisDeReservas({
      cargados: negocio?._count.reservasRecursos ?? 0, esTurnos: modulo === 'TURNOS', tieneLogo: !!apariencia?.logoUrl?.trim(), tieneInstagram: !!config?.instagram?.trim(), panel,
    });
  }
  const [datos, categorias, enOferta] = await Promise.all([
    revisarTienda(prisma, businessId),
    prisma.category.findMany({ where: { businessId, isActive: true }, select: { id: true, name: true } }),
    prisma.product.count({ where: { businessId, deletedAt: null, status: 'PUBLISHED', comparePrice: { not: null } } }),
  ]);
  const slides = Array.isArray(apariencia?.heroSlides) ? (apariencia.heroSlides as { titulo?: unknown; img?: unknown }[]) : [];
  return mensajeDelAnalisis({
    ...datos,
    carteles: slides.filter((s) => !!s && typeof s === 'object').map((s) => ({
      titulo: typeof s.titulo === 'string' ? s.titulo.replace(/\s+/g, ' ').trim() : '', conFoto: typeof s.img === 'string' && !!s.img.trim(),
    })),
    enOferta,
    nombresDeCategorias: categorias.map((c) => ({ id: c.id, nombre: c.name })),
    sinPagoOnline: !datos.esTurismo && negocio?.mode === 'FULL' && !!config && !config.acceptsMercadopago && !config.acceptsCard,
    panel,
  });
}
