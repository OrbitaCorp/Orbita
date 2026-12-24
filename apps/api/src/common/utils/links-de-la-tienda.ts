// La dirección pública de una tienda, para pasársela al dueño (por WhatsApp, en el contexto de Orbi): su dominio propio activo
// si tiene uno, y si no <subdominio>.orbita.site. El catálogo es /catalogo en los dos: el middleware de apps/web reescribe el
// host (subdominio o dominio propio) a /tienda/<slug>/catalogo.
//
// Pedido de Mateo (18/12/2026): un dueño le pidió a Orbi "el link del catálogo" y Orbi le explicó el menú del panel en vez de
// pasarle la dirección.

/** Lo que hay que leer del negocio para armar sus links (el mismo criterio que el reporte semanal: un dominio ACTIVE). */
export const SELECT_DIRECCION_DE_LA_TIENDA = {
  subdomain: true,
  customDomains: { where: { status: 'ACTIVE' }, select: { domain: true }, orderBy: { createdAt: 'asc' }, take: 1 },
} as const;

export interface LinksDeLaTienda {
  /** La portada: https://<dominio>. */
  portada: string;
  /** Todos los productos: https://<dominio>/catalogo. */
  catalogo: string;
}

/** Un dominio guardado como "zapatoslorena.com" (sin protocolo); por las dudas se limpia si vino con https:// o con barra. */
function limpiarDominio(d: string | null | undefined): string | null {
  const limpio = (d ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return limpio || null;
}

export function linksDeLaTienda(p: { subdomain: string; customDomains?: { domain: string }[] | null }): LinksDeLaTienda {
  const host = limpiarDominio(p.customDomains?.[0]?.domain) ?? `${p.subdomain}.orbita.site`;
  const portada = `https://${host}`;
  return { portada, catalogo: `${portada}/catalogo` };
}

/**
 * Un link directo a una pantalla del panel del dueño (rutaDelPanel). Va por el subdominio y no por el dominio propio, que es
 * donde llega la sesión. Quien lo abre sin haber entrado pasa por el login y vuelve a esa pantalla (apps/web, volverAlPanel.ts).
 */
export const linkDelPanel = (subdomain: string, ruta: string): string => `https://${subdomain}.orbita.site${ruta}`;
