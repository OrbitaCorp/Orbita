import type { Recorrido } from '@/modules/ventas/panel/ayuda/recorridos'
import type { Tramo } from '@/modules/ventas/panel/ayuda/primerosPasos'
import type { Sugerencia } from '@/modules/ventas/panel/ayuda/sugerencias'
import { GOOGLE_ADS_ABIERTO } from '../googleAds'
import { SUMA_AVANZADO_TRASLADOS } from '../planes'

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
        texto: 'En Mi Página tenés 10 plantillas. Probalas en vivo con vista previa, subí tu foto de portada y personalizá tu historia.',
        boton: 'Elegir mi plantilla',
        despues: 'Ahora no',
    },
}

export const COPY_CIERRE_TURISMO = {
    titulo: '¡Tu página está lista!',
    texto: 'Esto es lo que vas a usar todos los días desde el menú:',
    puntos: [
        { nombre: 'Destinos', texto: 'Cargá traslados, excursiones y paquetes con fotos y tarifa estimada o consulta por WhatsApp.' },
        { nombre: 'Vehículos', texto: 'Mostrá en qué viajan: fotos, cuántos entran y si tiene aire.' },
        { nombre: 'Mensajes', texto: 'Los WhatsApp de tus pasajeros en tu panel. Con el Avanzado, Orbi les contesta por vos.' },
        { nombre: 'Testimonios', texto: 'Compartí tu link para que tus pasajeros dejen reseñas y publicalas en un clic.' },
        { nombre: 'Blog', texto: 'Escribí notas para viajeros, con un borrador de Orbi si querés.' },
        ...(GOOGLE_ADS_ABIERTO ? [{ nombre: 'Google Ads', texto: 'Anunciá un destino en Google sin salir de tu panel (plan Avanzado).' }] : []),
        { nombre: 'Mi Página', texto: 'Elegí entre las 10 plantillas, editá tu portada, historia y cotizador.' },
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
            texto: 'Te ayuda con tus textos y tus dudas. Con el plan Avanzado, también carga destinos y vehículos por WhatsApp y les contesta a tus pasajeros.',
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
        : 'Paso 2 de 2 · Elegí una de las 10 plantillas o probá su vista previa en vivo.'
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
        titulo: 'tu panel',
        pasos: [
            {
                titulo: 'Tu resumen',
                texto: 'Acá ves tus destinos publicados, testimonios pendientes de aprobar, tu plantilla activa y los links para compartir tu página.',
            },
            {
                titulo: 'Cuántos te contactaron',
                texto: 'Contamos quién tocó Llamar o WhatsApp en tu página, desde qué destino y si vino de un anuncio de Google.',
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
                titulo: 'Sumá los datos del viaje',
                texto: 'Distancia, tiempo, qué incluye y qué saber antes de viajar. Es lo que más preguntan, y lo que dejes vacío no se muestra.',
                opcional: true,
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
    vehiculos: {
        titulo: 'Vehículos',
        pasos: [
            {
                donde: { ayuda: 'turismo-nuevo-vehiculo' },
                titulo: 'Agregá tu vehículo',
                texto: 'Con una foto, el modelo y cuántos pasajeros entran alcanza. Aparece en tu página y en cada destino.',
            },
        ],
    },
    mensajes: {
        titulo: 'Mensajes',
        pasos: [
            {
                titulo: 'Los WhatsApp de tus pasajeros',
                texto: 'Conectás tu WhatsApp Business y sus mensajes llegan también acá, para contestar desde la computadora o el celular.',
            },
            {
                titulo: 'Orbi contesta mientras manejás',
                texto: 'Con el plan Avanzado responde por tus destinos, precios y vehículos, y te pasa el viaje para que lo confirmes vos.',
                opcional: true,
            },
        ],
    },
    'google-ads': {
        titulo: 'Google Ads',
        pasos: [
            {
                titulo: 'Conectá tu cuenta',
                texto: 'Los anuncios se los pagás directo a Google, con tu tarjeta. Desde acá los creás, los pausás y ves qué te dejaron.',
            },
            {
                donde: { ayuda: 'turismo-nuevo-anuncio' },
                titulo: 'Anunciá un destino',
                texto: 'Elegís el destino, dónde se ve y cuánto gastar por día. Orbi escribe el texto y vos lo revisás antes de publicar. Si sacás el destino, el anuncio se pausa solo.',
                opcional: true,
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
    blog: {
        titulo: 'Blog',
        pasos: [
            {
                donde: { ayuda: 'turismo-nueva-nota' },
                titulo: 'Contá lo que siempre te preguntan',
                texto: 'Cómo llegar, qué llevar, cuánto se tarda. Cada nota es otra página que Google puede mostrar.',
            },
            {
                titulo: 'Orbi te hace el borrador',
                texto: 'Decile el tema y escribe la nota. Lo que no sabe te lo deja marcado para que lo completes antes de publicar.',
                opcional: true,
            },
        ],
    },
    'configuracion/apariencia': {
        titulo: 'Mi Página',
        pasos: [
            {
                donde: { ayuda: 'turismo-plantillas' },
                titulo: '10 plantillas incluidas',
                texto: 'Tocá cualquiera de las 10 plantillas incluidas para aplicarla o abrí la vista previa en vivo antes de publicar.',
            },
            {
                titulo: 'Portada, historia y cotizador',
                texto: 'Subí tu propia foto de portada, personalizá "Sobre nosotros" y ajustá los mensajes del cotizador por WhatsApp.',
            },
            {
                titulo: 'En inglés y portugués',
                texto: 'Con el plan Avanzado prendés los idiomas acá mismo y tu página se traduce sola. Lo que cambies después, también.',
                opcional: true,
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
                texto: 'Tocá cualquiera de las 10 plantillas o usá su vista previa en vivo para ver cómo queda tu página.',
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
            {
                titulo: 'Si hacés anuncios en Google',
                texto: 'Abajo de todo podés pegar el código de conversión de Google Ads. Es opcional: tus contactos se cuentan igual.',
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
                texto: `Acá ves qué plan tenés, cuándo se renueva y qué suma el Avanzado: ${SUMA_AVANZADO_TRASLADOS}.`,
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
