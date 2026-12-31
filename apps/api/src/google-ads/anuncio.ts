// Un anuncio de búsqueda de Google para un destino: qué textos acepta Google, un borrador sin IA y el pedido que lo crea.
import { BadRequestException } from '@nestjs/common';

export const MAX_TITULO = 30;
export const MAX_DESCRIPCION = 90;
export const TITULOS = { min: 3, max: 15 };
export const DESCRIPCIONES = { min: 2, max: 4 };
export const PALABRAS = { min: 1, max: 20 };
const MAX_PALABRA = 80;
const MAX_TERMINOS = 10;

export interface TextosDelAnuncio { titulos: string[]; descripciones: string[]; palabras: string[] }

const unaLinea = (t: string) => t.replace(/\s+/g, ' ').trim();
/** Google rechaza las palabras clave con signos. */
const limpiarPalabra = (p: string) => unaLinea(p.replace(/[^\p{L}\p{N}\s'&-]/gu, ' ')).toLowerCase();
const sinRepetir = (xs: string[]) => {
  const vistos = new Set<string>();
  return xs.filter((x) => { const k = x.toLowerCase(); return x !== '' && !vistos.has(k) && !!vistos.add(k); });
};

/** Google no deja poner el teléfono en el texto. */
const tieneTelefono = (t: string) => /\d(?:[\s().-]*\d){6,}/.test(t);

const sirveTitulo = (t: string) => t.length <= MAX_TITULO && !/[!¡]/.test(t) && !tieneTelefono(t);
const sirveDescripcion = (t: string) => t.length <= MAX_DESCRIPCION && !tieneTelefono(t);
const sirvePalabra = (p: string) => p.length <= MAX_PALABRA && p.split(' ').length <= MAX_TERMINOS;

/** Lo que mandó el dueño, prolijo. Si algo no lo va a aceptar Google, lo dice nombrando el texto. */
export function revisarTextos(t: TextosDelAnuncio): TextosDelAnuncio {
  const titulos = sinRepetir(t.titulos.map(unaLinea));
  const descripciones = sinRepetir(t.descripciones.map(unaLinea));
  const palabras = sinRepetir(t.palabras.map(limpiarPalabra));
  const mal = (texto: string, por: string): never => { throw new BadRequestException(`«${texto}»: ${por}`); };
  for (const x of titulos) {
    if (x.length > MAX_TITULO) mal(x, `un título puede tener hasta ${MAX_TITULO} caracteres.`);
    if (/[!¡]/.test(x)) mal(x, 'Google no acepta signos de exclamación en los títulos.');
  }
  for (const x of descripciones) if (x.length > MAX_DESCRIPCION) mal(x, `una descripción puede tener hasta ${MAX_DESCRIPCION} caracteres.`);
  for (const x of [...titulos, ...descripciones]) if (tieneTelefono(x)) mal(x, 'Google no acepta teléfonos en el texto. Tu número ya está en la página.');
  for (const x of palabras) if (!sirvePalabra(x)) mal(x, `una búsqueda puede tener hasta ${MAX_TERMINOS} palabras.`);
  if (titulos.length < TITULOS.min) throw new BadRequestException(`Hacen falta al menos ${TITULOS.min} títulos distintos.`);
  if (descripciones.length < DESCRIPCIONES.min) throw new BadRequestException(`Hacen falta al menos ${DESCRIPCIONES.min} descripciones distintas.`);
  if (palabras.length < PALABRAS.min) throw new BadRequestException('Escribí al menos una búsqueda.');
  return { titulos: titulos.slice(0, TITULOS.max), descripciones: descripciones.slice(0, DESCRIPCIONES.max), palabras: palabras.slice(0, PALABRAS.max) };
}

export interface DatosDelAnuncio { destino: string; negocio: string; ciudad: string | null }

/** «Traslado a X», salvo que el nombre ya diga qué es: la misma regla que el título de su página (tituloDestino, en la web). */
const comoViaje = (destino: string) => (/^(traslado|transfer|remis|taxi|viaje|excursi[oó]n|tour|city|paseo|circuito|paquete)\b/i.test(destino) ? destino : `Traslado a ${destino}`);

/** El borrador de fábrica: solo cosas ciertas para cualquier negocio. Es lo que queda si la IA no contesta. */
export function borradorBase({ destino, negocio, ciudad }: DatosDelAnuncio): TextosDelAnuncio {
  // «Cataratas del Iguazú, lado argentino»: nadie busca lo que va después de la coma.
  const corto = unaLinea(destino.split(/[,(]| - /)[0]) || unaLinea(destino);
  const viaje = comoViaje(corto);
  const titulos = [viaje, corto, `Remis a ${corto}`, negocio, ciudad ? `Traslados en ${ciudad}` : '', 'Pedí el precio por WhatsApp', 'Coordiná tu traslado', 'Te buscamos donde estés'];
  const palabras = viaje === corto ? [corto, ...(ciudad ? [`${corto} ${ciudad}`] : [])] : ['traslado a', 'remis a', 'taxi a', 'transfer a', 'como ir a'].map((x) => `${x} ${corto}`);
  const buenas = sinRepetir([...palabras, ...(ciudad ? [`traslados en ${ciudad}`, `remis ${ciudad}`] : [])].map(limpiarPalabra)).filter(sirvePalabra);
  return {
    titulos: sinRepetir(titulos.map(unaLinea)).filter(sirveTitulo),
    descripciones: ['Contanos de dónde salís, qué día y cuántos son. Te pasamos el precio por WhatsApp.', 'Mirá el recorrido y en qué vehículo viajás. Escribinos o llamanos para coordinar.'],
    palabras: buenas.length > 0 ? buenas : ['traslados turisticos'],
  };
}

const lista = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : []);
const numeros = (t: string) => t.match(/\d+/g) ?? [];

/**
 * Lo que devolvió la IA, sin lo que Google rechazaría ni los números que no salen del nombre del destino: un precio o una
 * promesa inventada en un anuncio la paga el dueño. Si queda corto, se completa con el borrador de fábrica.
 */
export function leerBorradorDeAnuncio(crudo: string, datos: DatosDelAnuncio): TextosDelAnuncio {
  const base = borradorBase(datos);
  let x: Record<string, unknown> = {};
  try { x = (JSON.parse(crudo.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')) as Record<string, unknown>) ?? {}; } catch { /* queda el de fábrica */ }
  const permitidos = new Set(numeros(datos.destino));
  const sinInventos = (t: string) => !/[$%]/.test(t) && numeros(t).every((n) => permitidos.has(n));
  const juntar = (de: unknown, sirve: (t: string) => boolean, limpiar: (t: string) => string, propios: string[], max: number) =>
    sinRepetir([...lista(de).map(limpiar).filter((t) => sirve(t) && sinInventos(t)), ...propios]).slice(0, max);
  return {
    titulos: juntar(x.titulos, sirveTitulo, unaLinea, base.titulos, 8),
    descripciones: juntar(x.descripciones, sirveDescripcion, unaLinea, base.descripciones, DESCRIPCIONES.min + 1),
    palabras: juntar(x.palabras, sirvePalabra, limpiarPalabra, base.palabras, 12),
  };
}

export const PROMPT_ANUNCIO = `Escribís anuncios de búsqueda de Google para un negocio de traslados de Argentina (un remisero, un taxista o una agencia chica). Te paso un destino y los datos que cargó el dueño.

- Español rioplatense, de vos ("pedí", "coordiná"), con todas las tildes. Frases cortas y concretas.
- titulos: 8, distintos entre sí, de hasta 30 caracteres cada uno contando los espacios. Al menos 3 nombran el destino. Sin signos de exclamación.
- descripciones: 3, de hasta 90 caracteres cada una contando los espacios.
- palabras: 10 búsquedas que haría en Google alguien que necesita ese viaje, en minúscula, de 2 a 6 palabras. Nada de búsquedas de quien no va a contratar (trabajo, mapa, colectivo, gratis).
- Usá solo lo que está en los datos. No inventes precios, descuentos, horarios, puntualidad, seguridad, disponibilidad ni que son los mejores.
- Sin números, precios ni teléfonos, sin emojis y sin palabras enteras en mayúscula.

Devolvé solo un JSON: {"titulos": ["..."], "descripciones": ["..."], "palabras": ["..."]}`;

export interface AnuncioNuevo extends TextosDelAnuncio {
  customerId: string;
  /** Tiene que ser único en la cuenta: así un reintento no crea dos anuncios que cobran. */
  nombre: string;
  url: string;
  presupuestoDiario: number;
  /** Ids de geoTargetConstants. */
  lugares: string[];
}

export const aMicros = (monto: number): string => String(Math.round(monto * 100) * 10_000);

/** Las operaciones que crean la campaña entera. Los ids negativos son provisorios: Google los cambia por los reales. */
export function operacionesDeAnuncio(a: AnuncioNuevo): Record<string, unknown>[] {
  const c = `customers/${a.customerId}`;
  const presupuesto = `${c}/campaignBudgets/-1`, campania = `${c}/campaigns/-2`, grupo = `${c}/adGroups/-3`;
  return [
    { campaignBudgetOperation: { create: { resourceName: presupuesto, name: a.nombre, amountMicros: aMicros(a.presupuestoDiario), deliveryMethod: 'STANDARD', explicitlyShared: false } } },
    {
      campaignOperation: {
        create: {
          resourceName: campania, name: a.nombre, status: 'ENABLED', advertisingChannelType: 'SEARCH', campaignBudget: presupuesto,
          // Que consiga la mayor cantidad de clics con ese presupuesto.
          targetSpend: {},
          // Solo la búsqueda de Google: en los sitios asociados y en Display se va la plata en clics que no buscan un traslado.
          networkSettings: { targetGoogleSearch: true, targetSearchNetwork: false, targetContentNetwork: false, targetPartnerSearchNetwork: false },
          // También a quien busca sobre el lugar sin estar ahí: el turista que planea el viaje.
          geoTargetTypeSetting: { positiveGeoTargetType: 'PRESENCE_OR_INTEREST' },
          containsEuPoliticalAdvertising: 'DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING',
        },
      },
    },
    ...a.lugares.map((id) => ({ campaignCriterionOperation: { create: { campaign: campania, location: { geoTargetConstant: `geoTargetConstants/${id}` } } } })),
    { adGroupOperation: { create: { resourceName: grupo, campaign: campania, name: a.nombre, status: 'ENABLED', type: 'SEARCH_STANDARD' } } },
    ...a.palabras.map((text) => ({ adGroupCriterionOperation: { create: { adGroup: grupo, status: 'ENABLED', keyword: { text, matchType: 'PHRASE' } } } })),
    {
      adGroupAdOperation: {
        create: {
          adGroup: grupo, status: 'ENABLED',
          ad: { finalUrls: [a.url], responsiveSearchAd: { headlines: a.titulos.map((text) => ({ text })), descriptions: a.descripciones.map((text) => ({ text })) } },
        },
      },
    },
  ];
}
