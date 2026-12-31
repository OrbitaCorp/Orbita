// Los textos de orbita.site tal como vienen de fábrica. Es la ÚNICA copia: la
// landing los lee de acá (por useSitio) y el editor del superadmin los muestra
// como punto de partida. Lo que el equipo cambia se guarda aparte, encima de
// esto (ver ContenidoGuardado en tipos.ts): corregir un texto acá se ve en el
// sitio salvo que desde el editor lo hayan pisado a propósito.
//
// Lo que NO está acá (las funciones con sus clips, los pasos, la comparativa,
// los rubros, los planes) sigue en cada componente: depende del producto y de
// archivos del repo (videos, precios), no es texto suelto.

import { SECCIONES_EN_PRUEBA } from './tipos'
import type { Contenido, IdSeccion, IdSeccionConEncabezado, TextoSeccion } from './tipos'

export const ORDEN_POR_DEFECTO: IdSeccion[] = ['acercate', 'whatsapp', 'modulos', 'como-funciona', 'demo', 'orbita', 'comparativa', 'rubros', 'avanzado', 'precios', 'faq', 'cierre']

const SECCIONES_POR_DEFECTO: Record<IdSeccionConEncabezado, TextoSeccion> = {
    // En prueba (SECCIONES_EN_PRUEBA): siete negocios por dentro (landing/acercate).
    acercate: {
        eyebrow: 'Tu negocio, de cerca',
        titulo: 'Acercate',
        resalte: 'y manejalo un rato.',
        bajada: 'Siete negocios de una misma ciudad. Entrá al que se parece al tuyo y resolvé lo que tiene pendiente.',
    },
    // La otra puerta para crear la tienda: charlando con Orbi (v2/PorWhatsapp.tsx).
    whatsapp: {
        eyebrow: 'También por WhatsApp',
        titulo: '¿Preferís escribir?',
        resalte: 'Armala por WhatsApp.',
        bajada: 'Le escribís a Orbi, nuestro asistente, y te crea la tienda en la charla. Con el plan Avanzado, que es el de los días gratis, también la manejás desde ahí mismo. Y siempre tenés tu panel.',
    },
    modulos: {
        eyebrow: 'Qué incluye',
        titulo: 'Todo tu negocio,',
        resalte: 'en un solo panel.',
        bajada: 'Mirá cómo se usa: son pantallas reales de una tienda de prueba.',
    },
    'como-funciona': {
        eyebrow: 'Cómo funciona',
        titulo: 'Tu tienda,',
        resalte: 'lista en cuatro pasos.',
        bajada: 'Sin instalar nada, sin contratar a nadie y sin tener que entender de tecnología.',
    },
    demo: {
        eyebrow: 'Demo',
        titulo: 'Mirala funcionando',
        resalte: 'antes de crear la tuya.',
        bajada: 'Una tienda de verdad, con pedidos, clientes y reportes. Entrá como cliente o como dueño: sin cuenta y sin tarjeta.',
    },
    orbita: {
        eyebrow: 'Tu negocio en el centro',
        titulo: 'Todo gira',
        resalte: 'alrededor de lo que vendés.',
        bajada: 'Catálogo, ventas, stock, pedidos, clientes y reportes no son programas sueltos: son el mismo negocio mirado desde distintos lados.',
    },
    comparativa: {
        eyebrow: 'Antes y después',
        titulo: 'Lo mismo que ya hacés,',
        resalte: 'pero más simple.',
        bajada: 'Es el mismo proceso de vender y gestionar tu negocio, pero sin la parte manual que se pierde o se olvida.',
    },
    rubros: {
        eyebrow: 'Qué vendés',
        titulo: 'No es un molde genérico:',
        resalte: 'el panel se arma según lo que vendés.',
        bajada: 'Elegís tu rubro al empezar y Órbita configura las variantes, el control de stock y la ficha de producto que ese negocio necesita.',
    },
    avanzado: {
        eyebrow: 'Paquete avanzado',
        titulo: 'Para cuando quieras',
        resalte: 'el siguiente nivel.',
        bajada: 'Un paquete opcional con las herramientas que empujan la conversión. Así se ve en tu tienda y en tu panel:',
    },
    precios: {
        eyebrow: 'Precio',
        titulo: 'Un plan',
        resalte: 'para cada momento de tu negocio.',
        bajada: 'Mismo panel, mismas funciones, sin comisiones por venta. Elegí si querés el paquete Avanzado desde el arranque o no.',
    },
    faq: {
        eyebrow: 'Preguntas',
        titulo: 'Lo que',
        resalte: 'todos preguntan.',
        bajada: '',
    },
}

export const CONTENIDO_POR_DEFECTO: Contenido = {
    hero: {
        insignia: 'Tienda, stock y clientes en un solo lugar',
        titulo: 'Tu negocio,',
        resalte: 'en órbita.',
        bajada: 'Tu tienda online con catálogo, stock y pedidos, sin comisiones por venta y con tu propio dominio.',
        cta: 'Crear tu espacio',
        ctaDemo: 'Probá la demo',
        rubros: 'Pensado para negocios como el tuyo',
    },
    secciones: SECCIONES_POR_DEFECTO,
    cierre: {
        titulo: 'Tu negocio ya está listo.',
        resalte: 'Falta ponerlo en órbita.',
        bajada: 'Creá tu espacio, cargá lo que vendés y empezá a recibir pedidos hoy mismo.',
        cta: 'Crear tu espacio',
    },
    faq: [
        {
            pregunta: '¿Necesito saber de tecnología?',
            respuesta: 'No. Elegís tu rubro, cargás tus productos o servicios y tu tienda queda publicada. No hay nada que instalar ni servidores que configurar.',
        },
        {
            pregunta: '¿Tengo que pagar para empezar?',
            respuesta: 'No. Tenés 25 días gratis, sin tarjeta, tanto si creás tu espacio en la web como por WhatsApp. Antes de que terminen te avisamos por mail; si querés seguir, elegís el plan y lo pagás desde tu panel. Si no, la tienda queda en pausa, sin que se borre nada.',
        },
        {
            pregunta: '¿Puedo crear mi tienda por WhatsApp?',
            respuesta: 'Sí. Le escribís a Orbi, te hace unas pocas preguntas y te deja la tienda online. Tenés 25 días gratis, sin tarjeta, y antes de que terminen te avisamos por mail cómo seguir. Esos días son con el plan Avanzado, que incluye manejar la tienda desde el mismo chat: cargar productos, cambiar precios y consultar tus ventas. Al panel entrás cuando quieras, con cualquier plan.',
        },
        {
            pregunta: '¿Órbita se queda con una parte de mis ventas?',
            respuesta: 'No. La comisión por venta es 0%: cobrás vos, en tu cuenta de Mercado Pago. Lo único que pagás es la suscripción del panel.',
        },
        {
            pregunta: '¿Puedo usar mi propio dominio?',
            respuesta: 'Sí. Podés conectar un dominio que ya tengas, sin importar dónde lo hayas comprado, o comprar uno nuevo desde el panel y queda vinculado solo.',
        },
        {
            pregunta: '¿Y si doy turnos o tengo un gimnasio?',
            respuesta: 'Hoy Órbita resuelve tiendas con productos y stock. Turnos y agenda (gimnasios incluido) es lo próximo que llega: cuando esté, tu cuenta lo va a tener sin que migres nada.',
        },
        {
            pregunta: '¿Puedo vender productos con talles, números de serie o por peso?',
            respuesta: 'Sí. Al elegir tu rubro, el panel se configura para eso: variantes por talle y color, control por número de serie o IMEI, o venta por metro, kilo y litro, según lo que vendas.',
        },
        {
            pregunta: '¿Qué pasa si quiero dejarlo?',
            respuesta: 'Cancelás cuando quieras desde tu panel, sin penalidad ni permanencia: se corta el débito y no se te vuelve a cobrar.',
        },
    ],
    seo: {
        titulo: 'Órbita — Tu tienda online sin comisiones por venta',
        descripcion: 'Tu tienda online con catálogo, stock y pedidos, sin comisiones por venta y con tu propio dominio. Todo en un solo lugar.',
    },
    orden: ORDEN_POR_DEFECTO,
    ocultas: [...SECCIONES_EN_PRUEBA],
    prendidas: [],
}

// ── Para el editor ───────────────────────────────────────────────────────────

/** Cómo se llama cada sección en el editor y qué es, para quien no la ubica por el nombre. */
export const NOMBRE_DE_SECCION: Record<IdSeccion, { nombre: string; que: string }> = {
    acercate: { nombre: 'Acercate', que: 'En prueba: una ciudad con siete negocios que se manejan por dentro' },
    whatsapp: { nombre: 'Por WhatsApp', que: 'Crear la tienda charlando con Orbi, con ejemplos de la charla' },
    modulos: { nombre: 'Qué incluye', que: 'Las funciones, con sus videos cortos' },
    'como-funciona': { nombre: 'Cómo funciona', que: 'Los cuatro pasos del alta' },
    demo: { nombre: 'Demo', que: 'Las dos entradas a la demo: tienda y panel' },
    orbita: { nombre: 'Tu negocio en el centro', que: 'El planeta interactivo con las áreas del negocio' },
    comparativa: { nombre: 'Comparativa', que: 'Antes y después de usar Órbita' },
    rubros: { nombre: 'Qué vendés', que: 'Cómo se adapta el panel a cada rubro' },
    avanzado: { nombre: 'Paquete Avanzado', que: 'Las herramientas del paquete opcional' },
    precios: { nombre: 'Precio', que: 'Los planes y la campaña vigente' },
    faq: { nombre: 'Preguntas frecuentes', que: 'Las preguntas y el contacto' },
    cierre: { nombre: 'Cierre', que: 'La última llamada a crear la cuenta' },
}

/** Topes de largo. Los usa normalizar.ts (corta) y el editor (cuenta y limita). */
export const LIMITES = {
    insignia: 48,
    titulo: 60,
    resalte: 70,
    bajada: 260,
    boton: 28,
    eyebrow: 40,
    rubros: 60,
    pregunta: 140,
    respuesta: 600,
    preguntas: 12,
    seoTitulo: 70,
    seoDescripcion: 180,
    anuncio: 140,
    enlaceTexto: 30,
    enlaceUrl: 300,
    etiquetaCuenta: 30,
    nombreTematica: 60,
} as const

/**
 * Los links del menú que apuntan a una sección: si la sección se oculta, el link
 * también (un ancla a algo que no está no hace nada al tocarla).
 */
export const SECCION_DE_ANCLA: Record<string, IdSeccion> = {
    '#modulos': 'modulos',
    '#como-funciona': 'como-funciona',
    '#demo': 'demo',
    '#orbita': 'orbita',
    '#comparativa': 'comparativa',
    '#rubros': 'rubros',
    '#avanzado': 'avanzado',
    '#precios': 'precios',
    '#faq': 'faq',
}
