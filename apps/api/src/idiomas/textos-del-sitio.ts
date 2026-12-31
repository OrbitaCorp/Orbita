// Qué escribió el dueño que se ve en su página de Traslados: es lo que hay que traducir. Lo fijo de la página (botones,
// títulos de sección) lo traduce la web con su propio diccionario.

/** De cada sección de «Mi Página», los campos que son texto para el visitante. Nombres de personas y de autos no se traducen. */
const CAMPOS_DE_SECCION: Record<string, string[]> = {
  turismoHero: ['etiqueta', 'titulo', 'subtitulo', 'cta'],
  turismoSobreMi: ['titulo', 'subtitulo', 'texto', 'badge'],
  turismoCotizador: ['titulo'],
  turismoDiferenciales: ['t0', 't1', 't2', 't3', 'd0', 'd1', 'd2', 'd3'],
  turismoChoferes: ['titulo', 'subtitulo'],
};
const CAMPOS_DE_LISTA: [RegExp, string[]][] = [
  [/^turismoChofer_\d+$/, ['descripcion', 'idiomas']],
  [/^turismoVehiculo_\d+$/, ['detalle']],
];
/** Más que esto no es un texto de la página: es un error de carga. */
const LARGO_MAXIMO = 6000;

export interface ContenidoDelSitio {
  tagline?: string | null;
  scheduleText?: string | null;
  heroSlides?: unknown;
  homeTemplateData?: unknown;
  zonas: string[];
  destinos: { name: string; description: string | null; specs: unknown }[];
}

const objeto = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

/** Sin repetidos. Primero lo de la portada, que es lo primero que se ve si la traducción queda a medias. */
export function textosDelSitio(c: ContenidoDelSitio): string[] {
  const textos: unknown[] = [];
  const secciones = objeto(objeto(c.homeTemplateData).secciones);
  for (const [seccion, campos] of Object.entries(CAMPOS_DE_SECCION)) for (const campo of campos) textos.push(objeto(secciones[seccion])[campo]);
  const slide = objeto(Array.isArray(c.heroSlides) ? c.heroSlides[0] : null);
  textos.push(slide.titulo, slide.subtitulo, slide.cta, c.tagline, ...c.zonas, ...c.destinos.map((d) => d.name));
  for (const [nombre, seccion] of Object.entries(secciones)) {
    const campos = CAMPOS_DE_LISTA.find(([re]) => re.test(nombre))?.[1] ?? [];
    for (const campo of campos) textos.push(objeto(seccion)[campo]);
  }
  for (const d of c.destinos) {
    textos.push(d.description);
    for (const s of Array.isArray(d.specs) ? d.specs : []) textos.push(objeto(s).label, objeto(s).value);
  }
  textos.push(c.scheduleText);
  const limpios = textos
    .filter((t): t is string => typeof t === 'string')
    .map((t) => t.trim())
    // Un número solo («18») o un link no se traducen.
    .filter((t) => t.length <= LARGO_MAXIMO && /\p{L}{2}/u.test(t) && !/^https?:\S+$/.test(t));
  return [...new Set(limpios)];
}
