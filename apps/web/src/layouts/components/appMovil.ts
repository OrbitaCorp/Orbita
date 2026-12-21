// Reglas del panel "como app" en el celular (≤768 px): qué pestaña de la barra
// de abajo está activa, en qué pantallas se ve la barra y adónde lleva la flecha
// de volver del encabezado. Módulo puro (sin React) para poder probarlo solo.
//
// La barra tiene cinco lugares: Inicio, Productos, Crear (+), Pedidos y Más.
// Todo lo que no es Inicio, Productos ni Pedidos cuelga de Más.
//
// La barra se ve en las pantallas de lista o de entrada (las "raíces"). En las
// de detalle, en los formularios y en Configuración no: ahí manda la acción de
// la pantalla (Guardar, Crear producto, Cobrar) y la flecha de volver.

export type PestanaApp = 'inicio' | 'productos' | 'pedidos' | 'mas'

export const MEDIA_APP = '(max-width: 768px)'

/** Pestaña de la barra que corresponde a la pantalla. */
export function pestanaDe(seccion: string): PestanaApp {
    if (seccion === 'dashboard') return 'inicio'
    if (seccion === 'catalogo' || seccion === 'categorias') return 'productos'
    if (seccion === 'pedidos') return 'pedidos'
    return 'mas'
}

// Vistas que son listas o tableros (no formularios ni detalle) de cada sección.
// '' es la pantalla sin `?vista=`.
const VISTAS_CON_BARRA: Record<string, string[]> = {
    dashboard: [''],
    catalogo: [''],
    categorias: [''],
    pedidos: ['', 'historial', 'devoluciones', 'notas', 'cancelaciones'],
    clientes: [''],
    reportes: ['', 'ventas', 'productos', 'clientes'],
    descuentos: ['', 'metricas'],
    cupones: [''],
    mensajes: ['', 'plantillas'],
    difusion: ['', 'instagram', 'mensajes', 'publicaciones', 'sugeridas', 'calendario', 'comentarios', 'estadisticas', 'anuncios'],
    avanzado: [''],
    manual: [''],
    mas: [''],
}

/** ¿Se dibuja la barra de abajo en esta pantalla? */
export function conBarra(seccion: string, vista: string, query: Record<string, unknown> = {}): boolean {
    // Una conversación abierta ocupa toda la pantalla (como en WhatsApp).
    if (seccion === 'mensajes' && query.conv) return false
    return VISTAS_CON_BARRA[seccion]?.includes(vista) ?? false
}

/** ¿Es la pantalla de entrada de una pestaña? Ahí no hay flecha de volver. */
export function esRaiz(seccion: string, vista: string): boolean {
    return !vista && (seccion === 'dashboard' || seccion === 'catalogo' || seccion === 'pedidos' || seccion === 'mas')
}

/**
 * Adónde vuelve la flecha del encabezado: sección y vista del "padre".
 * null = raíz de pestaña (sin flecha).
 */
export function destinoDeVolver(seccion: string, vista: string, query: Record<string, unknown> = {}): { seccion: string; vista?: string } | null {
    if (esRaiz(seccion, vista)) return null
    switch (seccion) {
        case 'catalogo':
        case 'categorias':
            return { seccion: 'catalogo' }
        case 'pedidos':
            return { seccion: 'pedidos' }
        case 'clientes':
        case 'reportes':
        case 'difusion':
        case 'avanzado':
            return vista ? { seccion } : { seccion: 'mas' }
        case 'mensajes':
            return vista || query.conv ? { seccion: 'mensajes' } : { seccion: 'mas' }
        case 'descuentos':
            return vista ? { seccion: 'descuentos' } : { seccion: 'mas' }
        case 'cupones':
            return vista ? { seccion: 'cupones' } : { seccion: 'descuentos' }
        case 'orbi':
            return { seccion: 'dashboard' }
        default:
            return { seccion: 'mas' }
    }
}

const TITULOS_CONFIG: Record<string, string> = {
    '': 'Datos del negocio', general: 'Datos del negocio', negocio: 'Datos del negocio',
    contacto: 'Contacto', pagos: 'Pagos', envios: 'Envíos', redes: 'Redes sociales',
    postventa: 'Cancelaciones y devoluciones', peligro: 'Zona peligrosa', apariencia: 'Apariencia',
    equipo: 'Equipo', notificaciones: 'Notificaciones', suscripcion: 'Suscripción',
    dominios: 'Dominio', soporte: 'Soporte', actividad: 'Registro de actividad',
}

const TITULOS_PEDIDOS: Record<string, string> = {
    detalle: 'Pedido', nuevo: 'Nueva venta', historial: 'Historial de pedidos',
    devoluciones: 'Cancelaciones y devoluciones', notas: 'Notas de crédito', cancelaciones: 'Cancelaciones',
}

/** Título del encabezado en el celular, o null para usar el de siempre. */
export function tituloMovil(seccion: string, vista: string, query: Record<string, unknown> = {}): string | null {
    if (seccion === 'configuracion') return TITULOS_CONFIG[vista] ?? 'Configuración'
    if (seccion === 'pedidos' && vista) return TITULOS_PEDIDOS[vista] ?? null
    if (seccion === 'catalogo' && vista === 'nuevo') return query.editar ? 'Editar producto' : 'Nuevo producto'
    if (seccion === 'catalogo') return 'Productos'
    if (seccion === 'categorias') return 'Categorías'
    if (seccion === 'clientes' && vista === 'detalle') return 'Cliente'
    if (seccion === 'avanzado') return 'Avanzado'
    if (seccion === 'mas') return 'Más'
    if (seccion === 'orbi') return 'Orbi'
    return null
}
