import type { LinksDeLaTienda } from '../common/utils/links-de-la-tienda';

// "Me pasás el link del catálogo", "pasame el link de mi tienda", "¿cuál es la url de mi página?": el dueño quiere la dirección
// para compartirla. Se contesta sin IA, con la dirección real de la tienda (dominio propio o subdominio), así no hay forma de que
// Orbi la invente ni de que le explique el menú del panel (pasó el 18/12 con una tienda: le contestó "entrá a Ir a la tienda").

const PALABRA_LINK = /\b(links?|l[ií]nks?|enlaces?|url|direcci[oó]n\s+(?:web|de\s+internet)|p[aá]gina\s+web)\b/i;
const DE_QUE = /\b(tienda|cat[aá]logo|p[aá]gina|web|sitio|negocio|shop)\b/i;
// Otros links que no son la dirección de la tienda: los de pago, el del panel, el del dominio, la plantilla, las opiniones…
const OTRO_LINK =
  /\b(pag(?:o|ar|ue)|cobr\w*|mercado\s*pago|mp|panel|admin\w*|acceso|entrar|ingres\w*|login|contrase[nñ]a|clave|dominio|plantillas?|planilla|excel|opin\w*|rese[nñ]\w*|testimonios?|cambi\w*|reserv\w*|turnos?|pedidos?|seguimiento|suscripci[oó]n|plan)\b/i;

// "El link del Instagram de la tienda" es otro link; "el link de la tienda para ponerlo en Instagram", no.
const LINK_DE_UNA_RED = /\b(?:links?|enlaces?|url)\s+(?:de\s+|del\s+)?(?:mi\s+|la\s+|el\s+)?(?:instagram|insta|facebook|face|tiktok)\b/i;

export const esPedidoDelLink = (t: string): boolean => {
  const texto = t.trim();
  return texto.length > 0 && texto.length <= 160 && PALABRA_LINK.test(texto) && DE_QUE.test(texto) && !OTRO_LINK.test(texto) && !LINK_DE_UNA_RED.test(texto);
};

export function mensajeDelLink(p: { links: LinksDeLaTienda; esTurismo: boolean; publicada: boolean; pausada: boolean }): string {
  const lugar = p.esTurismo ? 'página' : 'tienda';
  const partes = p.esTurismo
    ? [`Este es el link de tu página 👇\n${p.links.portada}`]
    : [`Este es el link de tu catálogo 👇\n${p.links.catalogo}`, `Y la portada de tu tienda: ${p.links.portada}`];
  if (!p.publicada) partes.push(`Ojo: tu ${lugar} todavía no está publicada: hasta que toques *Publicar tienda* en el Inicio del panel, nadie más la puede ver.`);
  else if (p.pausada) partes.push(`Ojo: tu ${lugar} está pausada, así que nadie la puede ver hasta que la reactives desde el panel (Configuración → Zona peligrosa → *Reactivar tienda*).`);
  return partes.join('\n\n');
}
