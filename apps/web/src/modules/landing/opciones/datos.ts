// Los seis tipos de negocio de Órbita, con las palabras de quien los atiende. Lo usan las tres opciones de portada
// (/landing-opciones): cambia cómo se cuenta, no lo que se promete.
//
// Cada frase sale del manual del módulo (modules/<modulo>/manual.ts, turismo/planes.ts) y se ve en los videos. Lo que el
// producto no hace, no va: ni clientes, ni cifras, ni Booking, ni pagar la clase desde el sitio del gimnasio.
//
// Los videos son pantallas reales con negocios inventados. Se graban con ~/orbita-videos/landing-modulos (grabar.mjs).
import type { Modulo } from '@/modules/onboarding/alta/modelo'

export type IdNegocio = Modulo
export type FormatoClip = 'celu' | 'compu'

export interface ClipDe {
    /** Sin la extensión ni el formato: public/landing-modulos/<archivo>-<formato>.mp4 */
    archivo: string
    /** Quién mira esa pantalla: el rótulo de la pestaña. */
    rotulo: string
    /** Qué pasa en el video, para quien no lo ve. */
    describe: string
}

export interface Negocio {
    id: IdNegocio
    /** Cómo se lo nombra suelto: «Gimnasio». */
    nombre: string
    /** Con el artículo: «un gimnasio». Completa «Tengo …». */
    un: string
    /** Como lo busca quien lo tiene: nadie dice «punto de venta», dice «kiosco». Va en los botones para elegir. */
    comun: string
    /** Su color, el de su letrero y el de las letras. `claro`: sobre la pared va texto blanco. */
    color: { pared: string; letrero: string; letra: string; claro?: boolean }
    para: string
    /** El negocio inventado que se ve en los videos. */
    muestra: string
    clips: [ClipDe, ClipDe]
    /** Lo que resuelve, en concreto. */
    trae: { titulo: string; texto: string }[]
    /** Lo que se manda por WhatsApp cuando todavía no se puede crear solo. */
    mensaje: string
    crear: string
    alta: string
}

export const NEGOCIOS: Record<IdNegocio, Negocio> = {
    tienda: {
        id: 'tienda', nombre: 'Tienda', un: 'una tienda', comun: 'Tienda', color: { pared: '#f7a9c4', letrero: '#0b1230', letra: '#ffffff' },
        para: 'Ropa, calzado, electrónica, regalos, juguetes',
        muestra: 'Nébula Moda',
        clips: [
            { archivo: 'tienda-a', rotulo: 'Tu cliente', describe: 'En el celular, una clienta recorre el catálogo de una tienda de ropa, elige el talle 38 y agrega el pantalón al carrito.' },
            { archivo: 'tienda-b', rotulo: 'Vos', describe: 'El panel de la tienda: los pedidos para confirmar, el stock que se está por acabar y las ventas de la semana.' },
        ],
        trae: [
            { titulo: 'Cobrás en tu cuenta', texto: 'Mercado Pago, transferencia o efectivo. Órbita no cobra comisión por venta.' },
            { titulo: 'Un enlace para tu Instagram', texto: 'Lo ponés en la bio y lo mandás cuando te preguntan el precio.' },
            { titulo: 'El precio, a la vista', texto: 'Catálogo con fotos, talles, colores y lo que queda de cada uno.' },
        ],
        mensaje: 'Hola! Quiero crear mi tienda', crear: 'Crear mi tienda', alta: '/onboarding/rubro?modulo=tienda',
    },
    traslados: {
        id: 'traslados', nombre: 'Traslados y agencia', un: 'un servicio de traslados', comun: 'Traslados y agencia', color: { pared: '#79b8ff', letrero: '#ffffff', letra: '#12328a' },
        para: 'Agencias chicas, remises, excursiones, aeropuerto',
        muestra: 'Traslados del Iguazú',
        clips: [
            { archivo: 'traslados-a', rotulo: 'Tu pasajero', describe: 'En el celular, un pasajero mira los destinos de una agencia de traslados, con foto y precio, y los botones de Llamar y WhatsApp siempre abajo.' },
            { archivo: 'traslados-b', rotulo: 'Vos', describe: 'El panel de la agencia: los destinos publicados y cuántas personas tocaron Llamar o WhatsApp en los últimos 30 días.' },
        ],
        trae: [
            { titulo: 'Una página por destino', texto: 'Con fotos, precio, cuánto se tarda y qué incluye. Tu anuncio puede llevar justo ahí.' },
            { titulo: 'Orbi contesta mientras manejás', texto: 'En tu WhatsApp, en español, inglés o portugués, y tu página también se traduce. Viene con el plan Avanzado.' },
            { titulo: 'Tus vans y lo que dicen de vos', texto: 'Mostrás en qué viajan y los testimonios de tus pasajeros.' },
        ],
        mensaje: 'Hola! Hago traslados y quiero saber cómo funciona Órbita', crear: 'Crear mi página', alta: '/onboarding/rubro?modulo=traslados',
    },
    turnos: {
        id: 'turnos', nombre: 'Turnos', un: 'un negocio con turnos', comun: 'Peluquería o consultorio', color: { pared: '#0f4a46', letrero: '#f3dfb2', letra: '#0f3a37', claro: true },
        para: 'Peluquerías, barberías, estética, consultorios',
        muestra: 'Estudio Norte',
        clips: [
            { archivo: 'turnos-a', rotulo: 'Tu cliente', describe: 'En el celular, un cliente de una barbería elige corte y barba, elige al barbero, el día y la hora, deja su nombre y el turno queda confirmado.' },
            { archivo: 'turnos-b', rotulo: 'Vos', describe: 'El panel de la barbería: los turnos de hoy, quién está en el sillón y la agenda de cada barbero.' },
        ],
        trae: [
            { titulo: 'Seña y recordatorio', texto: 'Pedís una seña con Mercado Pago y sale solo un recordatorio por mail antes del turno.' },
            { titulo: 'Mandás tu link y listo', texto: 'El que te escribe reserva desde ahí. Al que te llama lo anotás vos en la misma agenda.' },
            { titulo: 'A cada uno, lo suyo', texto: 'La agenda y la plata separadas por persona del equipo.' },
        ],
        mensaje: 'Hola! Tengo un negocio que trabaja con turnos y quiero que me avisen cuando abra en Órbita', crear: 'Crear mi agenda', alta: '/onboarding/rubro?modulo=turnos',
    },
    gimnasio: {
        id: 'gimnasio', nombre: 'Gimnasio', un: 'un gimnasio', comun: 'Gimnasio', color: { pared: '#ff7d57', letrero: '#0b1230', letra: '#ffd23f' },
        para: 'Gimnasios, crossfit, pilates, yoga, danza',
        muestra: 'Box Norte',
        clips: [
            { archivo: 'gimnasio-a', rotulo: 'Tu alumno', describe: 'En el celular, un alumno mira las clases del lunes: la de las siete está completa y se anota en la de las ocho y media, que tiene cinco lugares.' },
            { archivo: 'gimnasio-c', rotulo: 'Vos', describe: 'El panel del gimnasio: 104 alumnos, cuántos están al día y, con nombre y fecha, a quiénes se les vence el plan esta semana.' },
        ],
        trae: [
            { titulo: 'Clases con cupo', texto: 'Cada uno reserva su lugar. Si se llena hay lista de espera: cuando alguien cancela, entra el primero.' },
            { titulo: 'Los planes como los cobrás', texto: 'Clase de prueba, clase suelta, packs o membresía por mes.' },
            { titulo: 'A quién se le vence la cuota', texto: 'Los planes vencidos y los que vencen esta semana, con nombre y teléfono.' },
        ],
        mensaje: 'Hola! Tengo un gimnasio y quiero que me avisen cuando abra en Órbita', crear: 'Crear mi gimnasio', alta: '/onboarding/rubro?modulo=gimnasio',
    },
    alquileres: {
        id: 'alquileres', nombre: 'Alquileres', un: 'canchas o cabañas', comun: 'Canchas o cabañas', color: { pared: '#7fd694', letrero: '#0d5b34', letra: '#ffffff' },
        para: 'Canchas, salones de fiesta, quinchos, cabañas, cocheras',
        muestra: 'Complejo La Cancha',
        clips: [
            { archivo: 'alquileres-a', rotulo: 'Tu cliente', describe: 'En el celular, alguien elige una cancha techada, ve qué horas quedan libres y cuánto sale antes de reservar.' },
            { archivo: 'alquileres-b', rotulo: 'Vos', describe: 'El panel de un complejo de canchas: a las 17 llega Juan a la Cancha 1, qué horas quedan libres y quién debe.' },
        ],
        trae: [
            { titulo: 'Por hora, por noche o por evento', texto: 'Canchas, cabañas, salones, quinchos. También cocheras y deptos por mes.' },
            { titulo: 'Quién llega y quién te debe', texto: 'Es lo primero que ves al abrir el panel, con el botón para cobrar al lado.' },
            { titulo: 'El turno fijo se carga una vez', texto: 'Los de todos los jueves quedan anotados. Si una fecha no vienen, liberás solo esa.' },
        ],
        mensaje: 'Hola! Alquilo canchas, salones o cabañas y quiero que me avisen cuando abra en Órbita', crear: 'Crear mi espacio', alta: '/onboarding/rubro?modulo=alquileres',
    },
    pos: {
        id: 'pos', nombre: 'Punto de venta', un: 'un kiosco o almacén', comun: 'Kiosco o almacén', color: { pared: '#ffcb3d', letrero: '#d7263d', letra: '#ffffff' },
        para: 'Kioscos, almacenes, panaderías, carnicerías, ferreterías',
        muestra: 'Kiosco La Esquina',
        clips: [
            { archivo: 'pos-a', rotulo: 'Cobrás', describe: 'En la caja de un kiosco se cargan una gaseosa, dos alfajores y unas papas, el cliente paga con veinte mil y la pantalla dice cuánto darle de vuelto.' },
            { archivo: 'pos-b', rotulo: 'Cerrás', describe: 'La lista de quienes deben, con cuánto cada uno. Después se cuenta el efectivo del cajón y la pantalla dice que está justo.' },
        ],
        trae: [
            { titulo: 'El fiado, con nombre', texto: 'Quién te debe y cuánto, sin buscar en la libreta.' },
            { titulo: 'Sabés si falta plata', texto: 'Contás el cajón y te dice si está justo, si falta o si sobra.' },
            { titulo: 'Se corta internet y seguís', texto: 'Vendés igual y se sube solo cuando vuelve. El QR de Mercado Pago sí necesita señal.' },
        ],
        mensaje: 'Hola! Tengo un comercio con mostrador y quiero que me avisen cuando abra el punto de venta de Órbita', crear: 'Crear mi caja', alta: '/onboarding/rubro?modulo=pos',
    },
}

/** La vidriera en chico, para elegir: el primer cuadro del video, recortado (5 a 8 KB). */
export const rutaMini = (archivo: string) => `/landing-modulos/${archivo}-mini.webp`

/** Ruta del video y de su portada. */
export const rutaClip = (archivo: string, formato: FormatoClip) => ({ video: `/landing-modulos/${archivo}-${formato}.mp4`, portada: `/landing-modulos/${archivo}-${formato}.webp` })

/** «Tienda y Traslados»: la lista con la «y» antes del último. */
export const enumerar = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

/** Las preguntas de las tres opciones. `abiertos` y `cerrados`: los nombres, según lo que esté prendido en el superadmin. */
export function preguntas(abiertos: string[], cerrados: string[], diasGratis: number): { pregunta: string; respuesta: string }[] {
    return [
        {
            pregunta: '¿Qué puedo crear hoy?',
            respuesta: cerrados.length
                ? `${enumerar(abiertos)}. Los otros todavía no: ${enumerar(cerrados)}. Los videos muestran las pantallas de verdad, con negocios inventados. No tenemos una fecha para darte: escribinos y te avisamos cuando esté el tuyo.`
                : `Los seis: ${enumerar(abiertos)}.`,
        },
        { pregunta: '¿Tengo que pagar para empezar?', respuesta: `No. Tenés ${diasGratis} días gratis, sin tarjeta. Antes de que terminen te avisamos por mail. Si querés seguir, elegís el plan desde tu panel; si no, queda en pausa y no se borra nada.` },
        { pregunta: '¿Órbita cobra comisión?', respuesta: 'No. La plata va a tu cuenta y Órbita no se queda con nada. Si cobrás con Mercado Pago, lo que cobra Mercado Pago va aparte.' },
        { pregunta: '¿Cuánto trabajo es empezar?', respuesta: 'Contestás unas preguntas sobre tu negocio y la página queda armada. Después cargás lo tuyo: en una tienda, la foto, el precio y los talles de cada producto. Se hace desde el celular y no hay nada que instalar.' },
        { pregunta: '¿Tengo que dejar Instagram o WhatsApp?', respuesta: 'No. Seguís igual: ponés tu enlace en la bio y lo mandás cuando te preguntan.' },
        { pregunta: '¿Qué pasa si quiero dejarlo?', respuesta: 'Cancelás desde tu panel cuando quieras, sin penalidad ni permanencia.' },
    ]
}
