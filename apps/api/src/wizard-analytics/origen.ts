// De dónde llegó una visita a orbita.site (pedido de Mateo, 14/12/2026: saber cuánta gente trae el reel promocionado
// de Instagram, en el Superadmin → Wizard, sin depender de entrar a Meta).
//
// El front manda en el evento `landing_view` las señales crudas que tiene a mano (origenVisita.ts): los utm_* del
// link, si vino con fbclid/gclid (los que pegan Meta y Google a sus clics), el sitio de donde venía (como palabra) y
// si se abrió dentro de la app de Instagram o de Facebook (por el user agent). Acá se traducen a una categoría.
// Se clasifica al leer, no al guardar: si mañana cambia el criterio, cambia para todo el historial.
//
// Cómo distinguir el anuncio del resto: Meta no marca solo un clic pago. Lo seguro es ponerle al link del anuncio
// `utm_medium=paid` (o `anuncio`, `cpc`, `ads`); sin eso, un clic del anuncio y uno del link de la bio se ven iguales
// (los dos llegan desde la app de Instagram con fbclid) y caen en «Instagram».

export type Origen =
  | 'anuncio_instagram'
  | 'anuncio_facebook'
  | 'anuncio_google'
  | 'anuncio_otro'
  | 'instagram'
  | 'facebook'
  | 'google'
  | 'whatsapp'
  | 'otro_sitio'
  | 'directo';

export const ETIQUETA_ORIGEN: Record<Origen, string> = {
  anuncio_instagram: 'Anuncio de Instagram',
  anuncio_facebook: 'Anuncio de Facebook',
  anuncio_google: 'Anuncio de Google',
  anuncio_otro: 'Otro anuncio',
  instagram: 'Instagram',
  facebook: 'Facebook',
  google: 'Google',
  whatsapp: 'WhatsApp',
  otro_sitio: 'Otro sitio',
  directo: 'Directo o sin dato',
};

/** Lo que guarda `landing_view` en `meta` (todo opcional: puede faltar cualquiera). */
export interface SenalesDeOrigen {
  utmSource?: unknown;
  utmMedium?: unknown;
  utmCampaign?: unknown;
  fbclid?: unknown;
  gclid?: unknown;
  // El sitio anterior, YA traducido por el front a una palabra (instagram, facebook, google, whatsapp, orbita, otro):
  // un dominio no sobrevive a la redacción del meta (redact.ts lo cambia por [url]).
  ref?: unknown;
  app?: unknown; // 'instagram' | 'facebook' si se abrió adentro de esa app
}

/**
 * Las señales que llegan con el alta (PendingWizardDto.origen), para que el aviso de «Negocio nuevo» diga de dónde vino.
 * Es un pedido público: quedan solo las conocidas, cortas, y lo que venga mal se descarta en vez de frenar el alta.
 */
export function senalesDelAlta(v: unknown): SenalesDeOrigen | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const crudas = v as Record<string, unknown>;
  const limpias: SenalesDeOrigen = {};
  for (const clave of ['utmSource', 'utmMedium', 'ref', 'app'] as const) {
    const valor = crudas[clave];
    if (typeof valor === 'string' && valor.trim()) limpias[clave] = valor.trim().slice(0, 40);
  }
  for (const clave of ['fbclid', 'gclid'] as const) if (crudas[clave] === true) limpias[clave] = true;
  return Object.keys(limpias).length > 0 ? limpias : undefined;
}

const PAGO = /^(paid|pago|cpc|ppc|ads?|anuncio|promo|promocion|paid_social|paidsocial)$/;
const texto = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

function red(v: string): 'instagram' | 'facebook' | 'google' | 'whatsapp' | null {
  if (!v) return null;
  if (/(^|\.)instagram\.com$|^ig$|instagram/.test(v)) return 'instagram';
  if (/(^|\.)(facebook|fb)\.com$|^fb$|facebook|^meta$/.test(v)) return 'facebook';
  if (/(^|\.)google\.[a-z.]+$|^google$/.test(v)) return 'google';
  if (/whatsapp|(^|\.)wa\.me$|^wa$/.test(v)) return 'whatsapp';
  return null;
}

export function clasificarOrigen(m: SenalesDeOrigen | null | undefined): Origen {
  if (!m) return 'directo';
  const fuente = texto(m.utmSource);
  const medio = texto(m.utmMedium);
  const ref = texto(m.ref);
  const app = texto(m.app);

  // 1. Un anuncio, cuando el link lo dice (utm_medium) o trae el gclid de Google Ads.
  if (PAGO.test(medio)) {
    const r = red(fuente) ?? red(app) ?? red(ref);
    if (r === 'instagram') return 'anuncio_instagram';
    if (r === 'facebook') return 'anuncio_facebook';
    if (r === 'google') return 'anuncio_google';
    return 'anuncio_otro';
  }
  if (m.gclid === true) return 'anuncio_google';

  // 2. Una red, por lo que diga el utm_source, la app donde se abrió o el sitio anterior.
  const r = red(fuente) ?? red(app) ?? red(ref);
  if (r) return r;
  // Meta pega el fbclid a los clics de Instagram y de Facebook: sin más datos no se sabe cuál de las dos.
  if (m.fbclid === true) return 'instagram';

  // 3. Venía de otra página que no es Órbita.
  if (ref && ref !== 'orbita') return 'otro_sitio';
  if (fuente) return 'otro_sitio';
  return 'directo';
}
