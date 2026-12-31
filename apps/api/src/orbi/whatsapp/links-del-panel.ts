import { linkDelPanel } from '../../common/utils/links-de-la-tienda';
import { SECCIONES_DEL_PANEL, VISTAS_DE_CONFIGURACION } from '../navegacion/secciones';

// Los links directos a cada pantalla del panel, para que Orbi los pase por WhatsApp en vez de explicar el menú (pedido de
// Mateo, 24/12/2026). Quien lo abre sin haber entrado pasa por el login y cae en esa pantalla (apps/web, volverAlPanel.ts).

const PANTALLAS_DE_TIENDA: Record<string, string> = {
  pedidos: 'Pedidos', catalogo: 'Productos', categorias: 'Categorías', clientes: 'Clientes', reportes: 'Reportes', descuentos: 'Descuentos', cupones: 'Cupones',
  mensajes: 'Mensajes, e Instagram y WhatsApp de la tienda', difusion: 'Difusión', avanzado: 'Avanzado', perfil: 'Mi perfil y contraseña',
  'configuracion?vista=negocio': 'Datos del negocio', 'configuracion?vista=contacto': 'Contacto', 'configuracion?vista=pagos': 'Cómo cobra y Mercado Pago',
  'configuracion?vista=envios': 'Envíos', 'configuracion?vista=redes': 'Redes', 'configuracion?vista=postventa': 'Cambios y devoluciones',
  'configuracion?vista=apariencia': 'Apariencia: logo, colores, textos y fotos', 'configuracion?vista=equipo': 'Equipo',
  'configuracion?vista=notificaciones': 'Notificaciones', 'configuracion?vista=dominios': 'Dominio propio', 'configuracion?vista=suscripcion': 'Suscripción',
  'configuracion?vista=peligro': 'Pausar la tienda',
};
const PANTALLAS_DE_TURISMO: Record<string, string> = {
  catalogo: 'Destinos', vehiculos: 'Vehículos: la flota con fotos y cuántos entran', blog: 'Blog: notas para viajeros, con borradores de Orbi', 'configuracion?vista=apariencia': 'Mi Página: portada, colores, textos y fotos', testimonios: 'Testimonios', configuracion: 'Configuración', perfil: 'Mi perfil y contraseña',
};
export const PANTALLAS_CON_LINK = { tienda: PANTALLAS_DE_TIENDA, turismo: PANTALLAS_DE_TURISMO };

/** La parte del contexto con los links. */
export function linksDelPanelParaElPrompt(subdomain: string, turismo: boolean): string {
  const lista = Object.entries(turismo ? PANTALLAS_DE_TURISMO : PANTALLAS_DE_TIENDA).map(([ruta, nombre]) => `${ruta} (${nombre})`);
  return [
    `- LINKS DEL PANEL: siempre que lo mandes al panel o le expliques dónde se hace algo, pasale el link directo de esa pantalla, entero y solo en su renglón: ${linkDelPanel(subdomain, '/admin/ventas/')} seguido de una de estas: ${lista.join(', ')}.`,
    '  Si un tema del manual trae irA, su path va igual, después del dominio. Si no entró al panel, el link le pide el usuario y lo deja en esa pantalla. No inventes otras direcciones.',
  ].join('\n');
}

function existe(seccion: string, query: string): boolean {
  if (!(SECCIONES_DEL_PANEL as readonly string[]).includes(seccion)) return false;
  const vista = new URLSearchParams(query).get('vista');
  return seccion !== 'configuracion' || !vista || (VISTAS_DE_CONFIGURACION as readonly string[]).includes(vista);
}

/**
 * Lo que escribió la IA, con los links del panel bien: completa las rutas sueltas ("/admin/ventas/pedidos"), pone el
 * subdominio de ESTA tienda y manda al inicio del panel las que apuntan a una pantalla que no existe.
 */
export function corregirLinksDelPanel(texto: string, subdomain: string): string {
  return texto.replace(/(?:https?:\/\/[a-z0-9.-]*orbita\.site|(?<![\w./-]))\/admin\/ventas\/([a-z-]*)((?:\?[\w=&%-]*)?)/gi, (_todo, seccion: string, query: string) =>
    linkDelPanel(subdomain, existe(seccion, query) ? `/admin/ventas/${seccion}${query}` : '/panel'),
  );
}
