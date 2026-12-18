import type { Recorrido } from '@/modules/ventas/panel/ayuda/recorridos'
import type { Tramo } from '@/modules/ventas/panel/ayuda/primerosPasos'
import type { Sugerencia } from '@/modules/ventas/panel/ayuda/sugerencias'

export type PasoGuiaTurismo = 'destino' | 'apariencia'

export const NOMBRES_DE_PASOS_TURISMO = ['Destino', 'Mi Página'] as const

export const DESTINO_DEL_PASO_TURISMO: Record<PasoGuiaTurismo, { seccion: string; query?: Record<string, string> }> = {
    destino: { seccion: 'catalogo' },
    apariencia: { seccion: 'configuracion', query: { vista: 'apariencia' } },
}

export const COPY_PASO_TURISMO: Record<PasoGuiaTurismo, {
    numero: number
    titulo: string
    texto: string
    boton: string
    despues: string
}> = {
    destino: {
        numero: 1,
        titulo: 'Cargá tu primer destino o traslado',
        texto: 'Sumá un viaje, excursión o traslado con sus fotos (por ejemplo, "Cataratas Argentinas" o "Traslado Aeropuerto"). Podés poner tarifa estimada o consulta por WhatsApp.',
        boton: 'Cargar destino',
        despues: 'Más tarde',
    },
    apariencia: {
        numero: 2,
        titulo: '¡Destino cargado! Ahora elegí tu diseño',
        texto: 'En Mi Página tenés 10 plantillas pensadas para turismo y traslados. Probalas en vivo con vista previa, subí tu foto de portada y personalizá tu historia.',
        boton: 'Elegir mi plantilla',
        despues: 'Ahora no',
    },
}

export const COPY_CIERRE_TURISMO = {
    titulo: '¡Tu página de Turismo está lista!',
    texto: 'Esto es lo que vas a usar todos los días desde el menú:',
    puntos: [
        { nombre: 'Destinos', texto: 'Cargá traslados, excursiones y paquetes con fotos y tarifa estimada o consulta por WhatsApp.' },
        { nombre: 'Testimonios', texto: 'Compartí tu link para que tus pasajeros dejen reseñas y publicalas en un clic.' },
        { nombre: 'Mi Página', texto: 'Elegí entre las 10 plantillas de turismo, editá tu portada, historia y cotizador.' },
        { nombre: 'Configuración', texto: 'Tu número de WhatsApp, dominio propio, suscripción y soporte.' },
    ],
    boton: 'Conocer a Orbi',
    despues: 'Terminar',
} as const

export const RECORRIDO_ORBI_TURISMO: Recorrido = {
    titulo: 'Orbi',
    pasos: [
        {
            donde: { ayuda: 'orbi' },
            titulo: '¿Dudas? Escribile a Orbi',
            texto: 'Desde acá o por WhatsApp podés cargar destinos con fotos, cambiar entre las 10 plantillas y moderar testimonios.',
        },
    ],
}

export function textoDeTiraTurismo(
    paso: PasoGuiaTurismo,
    { conCambios = false }: { conCambios?: boolean } = {},
): string {
    if (paso === 'destino') {
        return 'Paso 1 de 2 · Tocá "Nuevo destino" para cargar fotos, descripción y tarifa o consulta por WhatsApp.'
    }
    return conCambios
        ? 'Paso 2 de 2 · ¿Te gusta cómo queda? Tocá "Guardar cambios" para publicar tu diseño.'
        : 'Paso 2 de 2 · Elegí una de las 10 plantillas de Turismo o probá su vista previa en vivo.'
}

export type VistaPrimerosPasosTurismo =
    | { tipo: 'nada' }
    | { tipo: 'modal'; paso: PasoGuiaTurismo }
    | { tipo: 'tira'; paso: PasoGuiaTurismo; texto: string }
    | { tipo: 'cierre' }
    | { tipo: 'orbi' }
    | { tipo: 'correo' }

export interface EntradaPrimerosPasosTurismo {
    cumplidas: readonly string[] | null
    seccion: string
    vista?: string
    pospuesto: boolean
    enCurso: boolean
    tramo: Tramo
    conCambios?: boolean
}

export function decidirPrimerosPasosTurismo(e: EntradaPrimerosPasosTurismo): VistaPrimerosPasosTurismo {
    if (!e.cumplidas) return { tipo: 'nada' }
    const tieneDestino = e.cumplidas.includes('producto')
    if (!tieneDestino) {
        if (e.seccion === 'catalogo') {
            return { tipo: 'tira', paso: 'destino', texto: textoDeTiraTurismo('destino') }
        }
        if (e.seccion === 'dashboard' && !e.pospuesto) {
            return { tipo: 'modal', paso: 'destino' }
        }
        return { tipo: 'nada' }
    }
    if (!e.enCurso) return { tipo: 'nada' }
    if (e.tramo !== 'apariencia') {
        return e.seccion === 'dashboard' ? { tipo: e.tramo } : { tipo: 'nada' }
    }
    if (e.seccion === 'configuracion' && e.vista === 'apariencia') {
        return {
            tipo: 'tira',
            paso: 'apariencia',
            texto: textoDeTiraTurismo('apariencia', { conCambios: e.conCambios }),
        }
    }
    if (e.seccion === 'dashboard' || e.seccion === 'catalogo') {
        return { tipo: 'modal', paso: 'apariencia' }
    }
    return { tipo: 'nada' }
}

export const RECORRIDOS_TURISMO: Record<string, Recorrido> = {
    dashboard: {
        titulo: 'tu Panel de Turismo',
        pasos: [
            {
                titulo: 'Tu resumen de Turismo',
                texto: 'Acá ves tus destinos publicados, testimonios pendientes de aprobar, tu plantilla activa y los links para compartir tu página.',
            },
            {
                titulo: 'Todo conectado a tu WhatsApp',
                texto: 'Cada pasajero que consulte por un traslado o excursión te escribe directo a tu WhatsApp sin intermediarios.',
                opcional: true,
            },
        ],
    },
    catalogo: {
        titulo: 'Destinos y traslados',
        pasos: [
            {
                donde: { ayuda: 'turismo-nuevo-destino' },
                titulo: 'Cargá un destino o traslado',
                texto: 'Subí varias fotos reales, elegí la zona y definí una tarifa estimada o dejalo en "Consultar por WhatsApp".',
            },
            {
                titulo: 'Ordená por zona',
                texto: 'Podés agrupar tus viajes por zona o tipo de servicio y pausar o editar cualquiera en un toque.',
                opcional: true,
            },
        ],
    },
    categorias: {
        titulo: 'Zonas y categorías',
        pasos: [
            {
                titulo: 'Organizá tus viajes',
                texto: 'Creá zonas o tipos de servicio (por ejemplo: Aeropuerto, Cataratas, City Tour) para que el pasajero filtre fácil.',
            },
        ],
    },
    testimonios: {
        titulo: 'Testimonios',
        pasos: [
            {
                titulo: 'Moderá opiniones reales',
                texto: 'Las reseñas de tus pasajeros llegan como pendientes. Publicalas en tu página u ocultalas con un toque.',
            },
            {
                donde: { ayuda: 'turismo-copiar-opinar' },
                titulo: 'Pedí más testimonios',
                texto: 'Copiá este enlace o mandalo por WhatsApp al terminar un traslado para que opinen sin registrarse.',
                opcional: true,
            },
        ],
    },
    'configuracion/apariencia': {
        titulo: 'Mi Página',
        pasos: [
            {
                donde: { ayuda: 'turismo-plantillas' },
                titulo: '10 plantillas de Turismo',
                texto: 'Tocá cualquiera de las 10 plantillas incluidas para aplicarla o abrí la vista previa en vivo antes de publicar.',
            },
            {
                titulo: 'Portada, historia y cotizador',
                texto: 'Subí tu propia foto de portada, personalizá "Sobre nosotros" y ajustá los mensajes del cotizador por WhatsApp.',
            },
            {
                donde: { boton: 'Guardar cambios' },
                titulo: 'Guardá tus textos y fotos',
                texto: 'Si editaste portada, historia o diferenciales, tocá "Guardar cambios" para publicarlos al instante.',
                opcional: true,
            },
        ],
    },
    'configuracion/apariencia/plantilla': {
        titulo: 'elegir tu plantilla',
        pregunta: '¿Querés ver cómo elegir tu plantilla?',
        pasos: [
            {
                donde: { ayuda: 'turismo-plantillas' },
                titulo: 'Probá los 10 diseños',
                texto: 'Tocá cualquiera de las 10 plantillas de Turismo o usá su vista previa en vivo para ver cómo queda tu página.',
            },
            {
                titulo: 'Publicá y volvé al Inicio',
                texto: 'Al elegir una plantilla se aplica al instante. Si además editás textos o portada, tocá "Guardar cambios".',
            },
        ],
    },
    'configuracion/negocio': {
        titulo: 'Mi negocio y WhatsApp',
        pasos: [
            {
                titulo: 'Tu WhatsApp de consultas',
                texto: 'El número que cargues acá recibe todas las consultas del cotizador, de los destinos y de los botones de contacto.',
            },
            {
                donde: { boton: 'Guardar cambios' },
                titulo: 'Guardá los cambios',
                texto: 'Confirmá con este botón cuando actualices tu nombre, ciudad base o número de WhatsApp.',
                opcional: true,
            },
        ],
    },
    'configuracion/dominios': {
        titulo: 'Dominio',
        pasos: [
            {
                titulo: 'Tu dirección web',
                texto: 'Tu página ya funciona en tu subdominio .orbita.site. Desde acá también podés conectar tu propio dominio.',
            },
        ],
    },
    'configuracion/suscripcion': {
        titulo: 'tu Suscripción',
        pasos: [
            {
                titulo: 'Tu plan',
                texto: 'Consultá tus días de prueba gratis, tu tarifa de lanzamiento y el estado de tu suscripción.',
            },
        ],
    },
    'configuracion/soporte': {
        titulo: 'Soporte',
        pasos: [
            {
                titulo: 'Escribinos directo',
                texto: 'Si necesitás ajustar algo de tu página o tenés alguna duda, mandanos tu consulta desde acá.',
            },
        ],
    },
    perfil: {
        titulo: 'Mi perfil',
        pasos: [
            {
                titulo: 'Verificá tu correo',
                texto: 'Confirmá tu email para poder recuperar tu cuenta si alguna vez olvidás tu contraseña.',
            },
            {
                titulo: 'Tu cuenta',
                texto: 'También podés cambiar tu contraseña y alternar entre modo claro y modo oscuro.',
                opcional: true,
            },
        ],
    },
}

export function recorridoTurismoDe(clave: string): Recorrido | null {
    return RECORRIDOS_TURISMO[clave] ?? null
}

export const SUGERENCIAS_TURISMO: readonly Sugerencia[] = [
    { id: 'apariencia', accion: 'elegir una plantilla en Mi Página', seccion: 'configuracion', vista: 'apariencia' },
    { id: 'dominio', accion: 'conectar tu propio dominio web', seccion: 'configuracion', vista: 'dominios' },
]
