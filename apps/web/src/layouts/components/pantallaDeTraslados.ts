// Cómo se llama cada pantalla del panel de Traslados, con las palabras del menú (MODULOS_TURISMO en Sidebar.tsx). Va con
// cada nota del cuadro de comentarios, así quien las lee sabe de qué pantalla hablan.
const PANTALLAS: Record<string, string> = {
    dashboard: 'Inicio', catalogo: 'Destinos', categorias: 'Zonas / Categorías', vehiculos: 'Vehículos', mensajes: 'Mensajes',
    testimonios: 'Testimonios', blog: 'Blog', 'google-ads': 'Google Ads', configuracion: 'Mi negocio y WhatsApp', manual: 'Manual', mas: 'Más',
}
const DE_CONFIGURACION: Record<string, string> = { apariencia: 'Mi Página', dominios: 'Dominio', suscripcion: 'Suscripción', soporte: 'Soporte' }

export function pantallaDeTraslados(seccion: string, vista = ''): string {
    return (seccion === 'configuracion' && DE_CONFIGURACION[vista]) || PANTALLAS[seccion] || 'Panel'
}
