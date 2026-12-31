import { createHmac, timingSafeEqual } from 'crypto';
import type { PrismaClient } from '@prisma/client';
import { SELECT_DIRECCION_DE_LA_TIENDA, linkDelPanel, linksDeLaTienda } from '../common/utils/links-de-la-tienda';
import { rutaDelPanel } from '../orbi/navegacion/ruta';
import { moduloDe } from '../platform/modulos-negocio';
import { vigenteDeTurnos } from '../subscriptions/limites-turnos';
import { mejorasConDetalle, revisarTienda, sumoSuInstagram, type DatosDeLaTienda, type Mejora } from './mejoras-de-la-tienda';

// «Analizá mi página» (pedido de Mateo, 31/12/2026): el dueño toca el botón del seguimiento, o lo escribe, y Orbi le dice qué está
// bien, qué le mejoraría y cómo hacer que lo vea más gente. Lo contesta solo: no pasa por una persona del equipo.
//
// Por WhatsApp va un mensaje corto con un link, y el análisis se lee en orbita.site/analisis/<token> (apps/web), con el link para
// cambiar cada cosa. Se arma cada vez que se abre: lo que ya cambió deja de aparecer.
//
// Suma a la revisión de los lunes (mejoras-de-la-tienda.ts) lo que se nota al entrar a la página. También son reglas fijas y no IA:
// es gratis, sale al instante y solo dice lo que está en la base.

export interface DatosDelAnalisis extends DatosDeLaTienda {
  /** Los carteles de la portada, en orden. */
  carteles: { titulo: string; foto: string | null }[];
  /** Productos con un precio tachado: también son ofertas. */
  enOferta: number;
  nombresDeCategorias: { id: string; nombre: string }[];
  /** Tiene carrito pero no se le puede pagar con tarjeta ni con Mercado Pago. */
  sinPagoOnline: boolean;
}

/** Lo que muestra la página. Copia en apps/web/src/modules/analisis/tipos.ts: si cambia acá, cambia allá. */
export interface AnalisisDeLaPagina {
  negocio: { nombre: string; logoUrl: string | null; foto: string | null; url: string };
  bien: string[];
  mejoras: {
    titulo: string;
    detalle: string;
    /** La pantalla del panel donde se cambia. */
    link: string;
    /** De qué habla, para mostrarlo: productos, o los carteles de la portada (`foto` null: es lo que falta). */
    muestras: { nombre: string; foto: string | null }[];
  }[];
  /** Con el Avanzado (o en prueba), los cambios también los hace Orbi por el chat. */
  conOrbi: boolean;
}

type LoAnalizado = { bien: string[]; mejoras: MejoraConMuestras[] };
type MejoraConMuestras = Pick<Mejora, 'titulo' | 'detalle' | 'donde'> & { muestras?: { nombre: string; foto: string | null }[] };

const MAX_MEJORAS = 6;
const MAX_MUESTRAS = 4;
/** Con más productos "mal ubicados" que esto, es la forma en que ordena su catálogo y no un descuido. */
const MAX_MAL_UBICADOS = 3;

const comillas = (t: string) => `«${t.trim()}»`;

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

function deLaPortada(d: DatosDelAnalisis): MejoraConMuestras[] {
  const sinFoto = d.carteles.filter((c) => !c.foto);
  // Sin ninguna foto ya lo dice la revisión general; acá, los que quedaron vacíos al lado de uno que sí tiene.
  if (!sinFoto.length || sinFoto.length === d.carteles.length) return [];
  const uno = sinFoto.length === 1;
  const oferta = d.promosActivas === 0 && d.enOferta === 0 && sinFoto.map((c) => c.titulo).find((t) => /ofertas?|descuentos?|promos?/i.test(t));
  return [{
    titulo: 'Completá los carteles de la portada',
    detalle: `Van pasando ${d.carteles.length} y ${uno ? 'uno no tiene' : `${sinFoto.length} no tienen`} foto. ${uno ? 'Ponele una o sacalo' : 'Ponele una a cada uno o sacalos'}.` +
      (oferta ? ` Y hoy no tenés ofertas cargadas, así que ${comillas(oferta)} no lleva a nada.` : ''),
    donde: ['configuracion', 'apariencia'],
    muestras: d.carteles.map((c, i) => ({ nombre: c.titulo || `Cartel ${i + 1}`, foto: c.foto })),
  }];
}

function loQueEstaBien(d: DatosDelAnalisis): string[] {
  const n = d.productos.length;
  const descriptos = d.productos.filter((p) => (p.descripcion ?? '').trim().length >= 20).length;
  return [
    n >= 8 && `Ya tenés ${n} ${d.esTurismo ? 'destinos' : 'productos'} publicados`,
    d.bannerConFoto && 'La portada tiene una foto tuya',
    !d.esTurismo && d.categorias > 1 && 'Está ordenada por categorías',
    n > 0 && descriptos * 10 >= n * 8 && 'Casi todo tiene su descripción',
    d.tieneLogo && 'Tiene tu logo',
  ].filter((x): x is string => !!x);
}

const conMuestras = ({ productos, ...m }: Mejora): MejoraConMuestras => ({ ...m, muestras: productos?.map((p) => ({ nombre: p.nombre, foto: p.foto ?? null })) });

export function analizarTienda(d: DatosDelAnalisis): LoAnalizado {
  // Sin nada cargado, lo demás no importa todavía.
  if (d.productos.length === 0) return { bien: [], mejoras: mejorasConDetalle(d).map(conMuestras) };
  const mejoras: MejoraConMuestras[] = [
    ...deLaPortada(d),
    ...mejorasConDetalle(d).slice(0, 4).map(conMuestras),
    ...malUbicados(d).slice(0, 1).map((m): MejoraConMuestras => ({
      titulo: 'Cambiá un producto de categoría',
      detalle: `${comillas(m.producto)} está en ${comillas(m.esta)}. Quizás conviene pasarlo a ${comillas(m.iria)}, así lo encuentran más rápido.`,
      donde: ['catalogo'],
      muestras: d.productos.filter((p) => p.nombre === m.producto).slice(0, 1).map((p) => ({ nombre: p.nombre, foto: p.foto ?? null })),
    })),
    ...(d.sinPagoOnline ? [{
      titulo: 'Cobrá con tarjeta',
      detalle: 'Hoy no te pueden pagar con tarjeta. Si conectás Mercado Pago, pagan en el momento y no tenés que esperar el comprobante.',
      donde: ['configuracion', 'pagos'] as [string, string],
    }] : []),
  ];
  return { bien: loQueEstaBien(d), mejoras: mejoras.slice(0, MAX_MEJORAS) };
}

/** Turnos, Alquileres y Gimnasio no tienen productos: se mira lo que sí hay. */
export function analizarReservas(d: { cargados: number; esTurnos: boolean; tieneLogo: boolean; tieneInstagram: boolean }): LoAnalizado {
  const que = d.esTurnos ? (d.cargados === 1 ? 'agenda' : 'agendas') : d.cargados === 1 ? 'espacio' : 'espacios';
  return {
    bien: [d.cargados > 0 && `Ya tenés ${d.cargados} ${que} para reservar`, d.tieneLogo && 'Tiene tu logo', d.tieneInstagram && 'Sumaste tu Instagram'].filter((x): x is string => !!x),
    mejoras: [
      ...(d.cargados === 0 ? [{ titulo: `Cargá tu primer${d.esTurnos ? 'a agenda' : ' espacio'}`, detalle: 'Es lo primero: sin eso no te pueden reservar.' }] : []),
      ...(d.tieneLogo ? [] : [{ titulo: 'Subí tu logo', detalle: 'Se ve arriba de todo y ayuda a que te reconozcan.' }]),
      { titulo: 'Revisá las fotos', detalle: `${d.esTurnos ? 'Del lugar y de tus trabajos' : 'Del lugar, de día y con buena luz'}: es lo que más mira quien todavía no te conoce.` },
      { titulo: 'Revisá los precios', detalle: 'Que cada opción diga cuánto sale y qué incluye: es lo primero que te preguntan por mensaje.' },
      ...(d.tieneInstagram ? [] : [{ titulo: 'Sumá tu Instagram', detalle: 'Da confianza ver que hay alguien detrás.' }]),
    ].map((m) => ({ ...m, donde: [''] as [string] })),
  };
}

// ── El link y el mensaje ─────────────────────────────────────────────────────
//
// El token es el id del negocio firmado (JWT_SECRET), como el de /activar: no se guarda y no vence. Solo deja leer el análisis,
// que habla de lo que ya se ve en la página. Termina en hexadecimal porque WhatsApp corta del link un «-» o un «_» final.

type Config = { get(clave: string): unknown };

function firma(id: string, config: Config): string {
  const secreto = config.get('JWT_SECRET');
  if (typeof secreto !== 'string' || !secreto) throw new Error('Falta JWT_SECRET');
  return createHmac('sha256', secreto).update(`analisis-de-la-pagina:${id}`).digest('hex').slice(0, 24);
}

export function linkDelAnalisis(businessId: string, config: Config): string {
  const web = String(config.get('FRONTEND_URL') ?? 'http://localhost:3001').replace(/\/+$/, '');
  return `${web}/analisis/${Buffer.from(businessId.replace(/-/g, ''), 'hex').toString('base64url')}${firma(businessId, config)}`;
}

export function negocioDelAnalisis(token: string, config: Config): string | null {
  if (!/^[\w-]{22}[0-9a-f]{24}$/.test(token)) return null;
  const id = Buffer.from(token.slice(0, 22), 'base64url').toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  return timingSafeEqual(Buffer.from(token.slice(22)), Buffer.from(firma(id, config))) ? id : null;
}

/** Lo que Orbi manda por WhatsApp. No invita a que conteste el equipo (Mateo, 31/12/2026): lo que quiera cambiar lo resuelve Orbi o su panel. */
export function mensajeDelAnalisis(o: { mejoras: number; conOrbi: boolean; link: string }): string {
  const cosas = o.mejoras === 1 ? 'una cosa para mejorar' : `${o.mejoras} cosas para mejorar`;
  return [
    `¡Listo, ya miré tu página! 👀 ${o.mejoras ? `Te dejé acá ${cosas} y cómo llegar a más gente` : 'Está muy completa. Te dejé acá cómo hacer que la vea más gente'}:\n${o.link}`,
    ...(o.conOrbi ? ['Si querés cambiar algo, escribilo por acá y te ayudo en el momento.'] : o.mejoras ? ['Cada cosa tiene el link para cambiarla en tu panel.'] : []),
  ].join('\n\n');
}

const PIDE_ANALISIS = /\b(anali[zc](?:a|á|as|ás|ar|en|ame|áme|ala|enla|arla|e|é)|revis(?:a|á|ar|en|ame|áme)|mir(?:a|á|en|ame|áme))(?:\s+(?:mi|la|esta|nuestra))?\s+(?:p[aá]gina|web|tienda)(?=[\s.!?,]|$)/i;

/** "Analizá mi página", escrito en vez de tocado. */
export const pideAnalisisDeLaPagina = (t: string | undefined): boolean => {
  const texto = (t ?? '').trim();
  return texto.length > 0 && texto.length <= 80 && PIDE_ANALISIS.test(texto);
};

type ConPrisma = Pick<PrismaClient, 'product' | 'storefrontConfig' | 'category' | 'discount' | 'businessConfig' | 'business' | 'businessAddon' | 'subscription'>;

/** Mira la página de ese negocio. null: no existe o se dio de baja. */
export async function analizarPagina(prisma: ConPrisma, businessId: string): Promise<AnalisisDeLaPagina | null> {
  const [negocio, apariencia, config] = await Promise.all([
    prisma.business.findFirst({
      where: { id: businessId, deletedAt: null },
      select: { name: true, mode: true, ...SELECT_DIRECCION_DE_LA_TIENDA, reservasConfig: { select: { modulo: true } }, instagramConnection: { select: { status: true } }, _count: { select: { reservasRecursos: { where: { eliminadoEn: null } } } } },
    }),
    prisma.storefrontConfig.findFirst({ where: { businessId }, select: { logoUrl: true, heroSlides: true } }),
    prisma.businessConfig.findFirst({ where: { businessId }, select: { instagram: true, acceptsMercadopago: true, acceptsCard: true } }),
  ]);
  if (!negocio) return null;
  const modulo = moduloDe(negocio.reservasConfig);
  const deReservas = modulo !== 'TIENDA' && modulo !== 'POS';
  const conOrbi = modulo === 'TURNOS'
    ? !!(await vigenteDeTurnos(prisma, businessId))?.avanzado
    : modulo === 'TIENDA' && !!(await prisma.businessAddon.findFirst({
        where: { businessId, type: 'ADVANCED', isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, select: { id: true },
      }));
  const slides = Array.isArray(apariencia?.heroSlides) ? (apariencia.heroSlides as { titulo?: unknown; img?: unknown }[]) : [];
  const carteles = slides.filter((s) => !!s && typeof s === 'object').map((s) => ({
    titulo: typeof s.titulo === 'string' ? s.titulo.replace(/\s+/g, ' ').trim() : '', foto: typeof s.img === 'string' && s.img.trim() ? s.img.trim() : null,
  }));

  let analizado: LoAnalizado;
  if (deReservas) {
    analizado = analizarReservas({
      cargados: negocio._count.reservasRecursos, esTurnos: modulo === 'TURNOS', tieneLogo: !!apariencia?.logoUrl?.trim(), tieneInstagram: sumoSuInstagram(config, negocio.instagramConnection),
    });
  } else {
    const [datos, categorias, enOferta] = await Promise.all([
      revisarTienda(prisma, businessId),
      prisma.category.findMany({ where: { businessId, isActive: true }, select: { id: true, name: true } }),
      prisma.product.count({ where: { businessId, deletedAt: null, status: 'PUBLISHED', comparePrice: { not: null } } }),
    ]);
    analizado = analizarTienda({
      ...datos, carteles, enOferta,
      nombresDeCategorias: categorias.map((c) => ({ id: c.id, nombre: c.name })),
      sinPagoOnline: !datos.esTurismo && negocio.mode === 'FULL' && !!config && !config.acceptsMercadopago && !config.acceptsCard,
    });
  }
  return {
    negocio: { nombre: negocio.name, logoUrl: apariencia?.logoUrl?.trim() || null, foto: carteles.find((c) => c.foto)?.foto ?? null, url: linksDeLaTienda(negocio).portada },
    bien: analizado.bien,
    mejoras: analizado.mejoras.map((m) => ({
      titulo: m.titulo, detalle: m.detalle,
      link: linkDelPanel(negocio.subdomain, deReservas ? '/panel' : rutaDelPanel(...m.donde)),
      muestras: (m.muestras ?? []).slice(0, MAX_MUESTRAS),
    })),
    conOrbi,
  };
}

/** Lo que se le contesta por WhatsApp a quien pide el análisis. */
export async function contestarElAnalisis(prisma: ConPrisma, config: Config, businessId: string): Promise<string> {
  const a = await analizarPagina(prisma, businessId);
  if (!a) throw new Error('El negocio no existe');
  return mensajeDelAnalisis({ mejoras: a.mejoras.length, conOrbi: a.conOrbi, link: linkDelAnalisis(businessId, config) });
}
