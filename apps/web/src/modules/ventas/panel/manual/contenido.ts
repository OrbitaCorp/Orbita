// ─── Manual de uso · TODO el contenido ───────────────────────────────────────
//
// Fuente única del manual: el shell (Manual.tsx) no tiene ni una línea de
// texto, solo dibuja esto. Así, cuando una pantalla cambia, se corrige acá y
// listo — igual que tutoriales/copy.ts, que es el hermano corto de este
// archivo (el tutorial guía una acción; el manual explica la pantalla entera).
//
// El contenido está escrito contra lo que el panel REALMENTE hace hoy: cada
// label, estado y botón que se nombra acá existe con ese nombre en el código
// (Dashboard.tsx, PedidoLista.tsx, ProductoLista.tsx, ConfigGeneral.tsx,
// Sidebar.tsx, Avanzado.tsx, LinkCompartibleModal.tsx, etc.). Si se
// renombra algo en una pantalla, se renombra acá también.
//
// Dos marcas en el texto, y nada más (las resuelve TextoRico en piezas.tsx):
//   **negrita**         para la palabra que importa del renglón.
//   [[Publicar tienda]] para el NOMBRE DE UN BOTÓN o acción concreta de la
//                       pantalla: se dibuja como un chip que se parece al
//                       botón real, así el lector lo reconoce de un vistazo.
//                       Solo para botones y acciones — los estados
//                       ("publicado"), los nombres de sección
//                       ("Configuración → Pagos"), los interruptores y los
//                       ejemplos van en texto plano o entre comillas.

import {
    Rocket, Compass, LayoutDashboard, ShoppingBag, Users, Package, MessageSquare,
    Tag, BarChart3, Settings, Sparkles, UserCircle, LifeBuoy, Megaphone, Receipt,
} from 'lucide-react'
import type { ComponentType, CSSProperties } from 'react'
import type { IlustracionId } from './ilustraciones'

type IconType = ComponentType<{ size?: number; strokeWidth?: number; color?: string; style?: CSSProperties }>

/** Link profundo a una pantalla del panel. `seccion` es la del catch-all
 *  /admin/{moduloPadre}/{seccion} (ver AdminSeccionShell.tsx). */
export interface Destino {
    label: string
    seccion: string
    query?: Record<string, string>
}

// El vocabulario de bloques es el mismo para el manual de cada módulo nuevo: vive en lib/manual
// (así un módulo escribe el suyo sin importar a Tienda) y se reexporta acá para lo de Tienda.
export type { Bloque } from '@/lib/manual/bloques'
import type { Bloque } from '@/lib/manual/bloques'

export interface Tema {
    id: string
    titulo: string
    /** Solo para el índice de Orbi (la persona no la ve): cómo lo preguntaría
     *  alguien cuando el título solo no alcanza. "Historial" no le dice a un
     *  modelo que ahí están "los pedidos viejos que ya se cerraron". Una por
     *  tema que lo necesite, no una por tema: cada una suma tokens a CADA
     *  mensaje del chat. */
    pista?: string
    bloques: Bloque[]
    /** Esquema de la pantalla. Solo en los temas donde la FORMA de la
     *  pantalla es parte de la explicación — no uno por tema, que convierte
     *  el manual en un álbum de figuritas. */
    ilustracion?: IlustracionId
    /** Botón "Ir a…" al pie del tema. */
    ir?: Destino
}

export interface Capitulo {
    id: string
    titulo: string
    /** Una frase: de qué va el capítulo. Se lee en el índice y en la portada. */
    resumen: string
    Icon: IconType
    /** Esquema de la pantalla del capítulo, arriba de todo. */
    ilustracion?: IlustracionId
    ir?: Destino
    temas: Tema[]
}

export const CAPITULOS: Capitulo[] = [

// ═══════════════════════════════════════════════════════════════════════════
// 1 · Arranque
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'arranque', titulo: 'Arranque', Icon: Rocket, ilustracion: 'panel-tienda',
    resumen: 'Qué es el panel, qué es tu tienda, y los siete pasos para salir a vender.',
    temas: [
        {
            id: 'panel-y-tienda', titulo: 'El panel y tu tienda son dos cosas distintas',
            bloques: [
                { tipo: 'parrafo', texto: 'Órbita te da **dos pantallas**, y conviene tenerlas separadas en la cabeza desde el día uno.' },
                { tipo: 'campos', items: [
                    { label: 'El panel (acá)', texto: 'Tu trastienda. Entrás con tu usuario y contraseña, y es donde cargás productos, atendés pedidos, respondés mensajes y mirás tus números. No lo ve nadie más que vos y tu equipo.' },
                    { label: 'La tienda', texto: 'Lo que ve tu cliente: la portada, el catálogo, el carrito y el checkout. Vive en tu dirección web y es pública.' },
                ] },
                { tipo: 'parrafo', texto: 'Todo lo que tocás en el panel se refleja en la tienda **al instante**: no hay que publicar cambios uno por uno. Para verla como la ve un cliente, abrí tu avatar arriba a la derecha y tocá [[Ir a la tienda]].' },
                { tipo: 'nota', variante: 'aviso', texto: 'La única excepción es la primera vez: hasta que no toques [[Publicar tienda]] en el Inicio, tu tienda no está online y nadie te puede comprar.' },
            ],
        },
        {
            id: 'siete-pasos', titulo: 'Los siete pasos para salir a vender',
            bloques: [
                { tipo: 'parrafo', texto: 'Este es el camino corto, en orden. Cada paso tiene su capítulo propio más abajo con el detalle completo.' },
                { tipo: 'pasos', items: [
                    { titulo: 'Confirmá tu email', texto: 'Mi perfil → te mandamos un código de 6 números y lo pegás ahí. Es lo que nos deja devolverte la cuenta si alguna vez perdés el acceso. Tenés 7 días desde que creaste la tienda.' },
                    { titulo: 'Completá los datos del negocio', texto: 'Configuración → Negocio: nombre, rubro y dirección. Es lo que ven tus clientes y lo que usa el envío para calcular distancias.' },
                    { titulo: 'Elegí cómo cobrás', texto: 'Configuración → Pagos: efectivo, transferencia o Mercado Pago. Conectar Mercado Pago ([[Conectar cuenta]]) es opcional, pero conviene si querés que paguen con tarjeta desde la tienda. Son dos minutos y lo podés hacer más adelante.' },
                    { titulo: 'Armá tus categorías', texto: 'Productos → Categorías. Con 2 a 6 alcanza. Hacelo ANTES del primer producto, así cada uno nace en su lugar y no queda todo en "Sin categoría".' },
                    { titulo: 'Cargá tu primer producto', texto: 'Productos → [[Crear producto]]: fotos, precio, stock y categoría. Es el paso que hace que la tienda exista.' },
                    { titulo: 'Definí cómo entregás', texto: 'Configuración → Envíos: envío a domicilio, retiro en el local, o los dos, con sus costos y zonas.' },
                    { titulo: 'Publicá la tienda', texto: 'Inicio → botón [[Publicar tienda]], arriba a la derecha. Ahí recién estás online.' },
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'La primera vez que entrás al panel te guiamos en tres pasos: crear tu primera categoría, crear tu primer producto y elegir una plantilla en **Configuración → Apariencia**. Cuando guardás la plantilla, volvés al Inicio: ahí te contamos qué más podés hacer y te mostramos dónde está Orbi para cuando tengas dudas. Si en los dos primeros pasos preferís seguir por tu cuenta, tocá "Más tarde": no te lo vuelve a pedir hasta el día siguiente. La plantilla también la podés saltear, con "Ahora no".' },
            ],
            ir: { label: 'Ir al Inicio', seccion: 'dashboard' },
        },
        {
            id: 'publicar', titulo: 'Publicar la tienda',
            bloques: [
                { tipo: 'parrafo', texto: 'El botón vive arriba a la derecha del **Inicio**. Mientras diga [[Publicar tienda]], tu tienda está apagada: podés cargar todo tranquilo sin que nadie vea un catálogo a medio armar.' },
                { tipo: 'parrafo', texto: 'Cuando lo tocás, pasa a decir [[✓ Tienda online]] y tu dirección web empieza a responder. Podés seguir editando todo lo que quieras después: publicar no congela nada.' },
                { tipo: 'nota', variante: 'dato', texto: 'Tu tienda ya tiene su dirección de Órbita desde el primer día y funciona perfecto. Comprar un dominio propio (tunegocio.com) es opcional y se hace desde Configuración → Dominios.' },
            ],
            ir: { label: 'Ir al Inicio', seccion: 'dashboard' },
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 2 · Moverte por el panel
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'navegacion', titulo: 'Moverte por el panel', Icon: Compass, ilustracion: 'layout-panel',
    resumen: 'El menú de la izquierda, la barra de arriba, el panel en el celular y por qué no todos ven lo mismo.',
    temas: [
        {
            id: 'menu-lateral', titulo: 'El menú de la izquierda',
            bloques: [
                { tipo: 'parrafo', texto: 'Es la navegación principal. Cada módulo se despliega y muestra sus sub-secciones — Pedidos, por ejemplo, abre Lista, Historial, Cancelaciones y devoluciones, y Nuevo +.' },
                { tipo: 'lista', items: [
                    'Arriba de todo, el **selector de espacio**: tu negocio y su rubro.',
                    'Abajo, el **buscador del menú**: escribís y te muestra pedidos, clientes, productos y secciones que coinciden, sin salir de ahí.',
                    'El ícono de **colapsar**, arriba a la derecha del menú, lo achica a una franja de íconos para ganar pantalla.',
                    'Los **puntitos y números** al lado de un módulo son cosas que te esperan: mensajes sin leer, por ejemplo.',
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'En el celular no hay menú lateral: el panel se maneja como una app, con la barra de abajo (ver El panel en el celular).' },
            ],
        },
        {
            id: 'barra-superior', titulo: 'La barra de arriba',
            bloques: [
                { tipo: 'parrafo', texto: 'Te sigue por todo el panel, estés en la pantalla que estés.' },
                { tipo: 'campos', items: [
                    { label: 'Búsqueda global', texto: 'Encontrá un pedido por número, un cliente por nombre o email, un producto, o una sección del panel. Escribís y los resultados aparecen en vivo.' },
                    { label: 'Campana', texto: 'Junta lo que pasó mientras no estabas: pedidos nuevos, pagos acreditados, stock crítico, avisos del sistema. El número es lo que falta leer. Qué llega acá y qué llega por mail se elige en Configuración → Notificaciones.' },
                    { label: 'Modo oscuro', texto: 'Un toque y el panel entero cambia de claro a oscuro. Queda guardado en tu cuenta, así que te sigue a cualquier dispositivo.' },
                    { label: 'Orbi AI', texto: 'El asistente, al lado de la búsqueda: el botón con la mascota, que toma la forma de la pantalla en la que estás. Le preguntás por tus números, por un pedido, o cómo se hace algo, y contesta con datos de TU negocio.' },
                    { label: 'Tu avatar', texto: 'El círculo con tus iniciales, a la derecha de todo: tu nombre y tu rol, Mi perfil, [[Ir a la tienda]] para verla como cliente, y Cerrar sesión.' },
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'En el celular la barra de arriba es más corta: el nombre de tu tienda (o la flecha para volver y el nombre de la pantalla), Orbi, Mensajes y la campana. El modo oscuro, tu perfil y cerrar sesión están en Más.' },
            ],
        },
        {
            id: 'celular', titulo: 'El panel en el celular',
            bloques: [
                { tipo: 'parrafo', texto: 'En el celular el panel funciona como una app: abajo hay una barra fija con cinco lugares y no hace falta abrir ningún menú.' },
                { tipo: 'campos', items: [
                    { label: 'Inicio', texto: 'Lo que tenés que atender hoy, tus números y los últimos pedidos.' },
                    { label: 'Productos', texto: 'Tu catálogo, con el buscador, los filtros y las categorías.' },
                    { label: 'Crear', texto: 'El botón grande del medio. Abre ¿Qué querés crear?: Producto (lo más usado, con una foto, nombre y precio alcanza), [[Venta en mostrador]], [[Pedido manual]], Descuento, Cupón, Categoría e [[Importar Excel]]. Cada uno te lleva directo a su formulario.' },
                    { label: 'Pedidos', texto: 'Los pedidos por estado. El número sobre el ícono son los pedidos que esperan que los confirmes.' },
                    { label: 'Más', texto: 'Todo lo demás, agrupado: Ventas (Clientes, Mensajes, Descuentos y cupones, Reportes), Hacé crecer tu tienda (Difusión en Instagram, Avanzado), Tu tienda (Apariencia, Pagos, Envíos, Dominio, Cancelaciones y devoluciones), Tu negocio (Datos del negocio, Contacto, Redes sociales, Equipo, Notificaciones, Registro de actividad) y Cuenta y ayuda (Suscripción, Manual del panel, Soporte). Arriba tiene tu perfil y un buscador; abajo, tus otros espacios, el modo oscuro, [[Ver mi tienda]], cerrar sesión y la zona peligrosa.' },
                ] },
                { tipo: 'parrafo', texto: 'Al entrar a una pantalla de adentro (un pedido, un formulario, una opción de Configuración) la barra de abajo se esconde para dejarle lugar a la acción de esa pantalla, y arriba aparece la flecha para volver.' },
                { tipo: 'nota', variante: 'tip', texto: 'Si no encontrás algo, en Más tocá ¿No lo encontrás? y preguntale a Orbi: te lleva a la pantalla.' },
            ],
        },
        {
            id: 'permisos', titulo: 'Por qué tu equipo no ve lo mismo que vos',
            bloques: [
                { tipo: 'parrafo', texto: 'El panel se adapta al rol de cada persona: **nada visible que no se pueda usar**. Si invitaste a alguien como Empleado, hay módulos enteros que directamente no le aparecen en el menú.' },
                { tipo: 'parrafo', texto: 'Así que si un compañero te dice "a mí no me figura Descuentos", no es un error: es su rol. Los roles se manejan en Configuración → Equipo.' },
            ],
            ir: { label: 'Ir a Equipo', seccion: 'configuracion', query: { vista: 'equipo' } },
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 3 · Inicio (Dashboard)
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'inicio', titulo: 'Inicio', Icon: LayoutDashboard, ilustracion: 'kpis',
    resumen: 'Los cinco números grandes, las alertas, el gráfico de la semana y el top de productos.',
    ir: { label: 'Ir al Inicio', seccion: 'dashboard' },
    temas: [
        {
            id: 'periodo', titulo: 'Elegir el período',
            bloques: [
                { tipo: 'parrafo', texto: 'Arriba de todo hay una tira de botones: **Hoy, Semana, Mes** y **Personalizado**. Todo lo que ves abajo — los números, el gráfico, el top, las alertas — responde a ese período.' },
                { tipo: 'parrafo', texto: '[[Personalizado]] abre un calendario donde elegís un desde y un hasta a mano. Sirve para mirar una fecha puntual: un fin de semana largo, el día de una promo, el mes pasado completo.' },
                { tipo: 'nota', variante: 'dato', texto: 'Cada número se compara SIEMPRE contra el período anterior del mismo largo. Si estás mirando 7 días, la flechita verde o roja compara contra los 7 días previos.' },
            ],
        },
        {
            id: 'kpis', titulo: 'Los cinco números grandes, uno por uno',
            bloques: [
                { tipo: 'parrafo', texto: 'Son la fila de tarjetas de arriba. Cada una muestra el valor del período elegido y, abajo, cuánto subió o bajó respecto del anterior.' },
                { tipo: 'campos', items: [
                    { label: 'Ganancias', texto: 'Lo que te quedó de lo vendido en el período: **ingresos de tus productos − lo que te costaron − las devoluciones ya aprobadas**. Ya tiene en cuenta los descuentos que diste y no cuenta el envío. Usa el campo **Costo** de cada producto (el costo de hoy), así que **solo cuenta los productos que tienen el costo cargado**: si hay ventas de productos sin costo, abajo del número te avisa qué parte de lo vendido está incluida, y para sumar el resto tenés que cargar el costo en Productos. Puede dar negativo si devolviste más de lo que ganaste.' },
                    { label: 'Pedidos', texto: 'Cuántas compras entraron. Si hay pedidos esperando, abajo del número te avisa cuántos están pendientes.' },
                    { label: 'Ticket promedio', texto: 'Cuánto gasta en promedio cada compra (lo facturado dividido la cantidad de pedidos). Es el número que mirás cuando querés que cada cliente se lleve más: si sube, las promos por monto mínimo o los 2x1 están funcionando.' },
                    { label: 'Clientes nuevos', texto: 'Cuántas personas te compraron por primera vez en el período. Mide si estás llegando a gente nueva o vendiéndole siempre a los mismos.' },
                    { label: 'Comisión MP', texto: 'Cuánto se llevó Mercado Pago de tus cobros en el período. Acá el color está al revés a propósito: que SUBA es malo, así que sube en rojo. Mercado Pago no cobra un porcentaje fijo — varía según el medio de pago y las cuotas —, por eso este número se calcula sobre los cobros reales.' },
                ] },
            ],
        },
        {
            id: 'alertas', titulo: 'Alertas: lo que hay que resolver hoy', ilustracion: 'alertas',
            bloques: [
                { tipo: 'parrafo', texto: 'Debajo de los números aparece una tira de alertas **solo si hay algo que resolver**. Si tu negocio está al día, no aparece nada: no es una sección vacía esperándote, es un aviso.' },
                { tipo: 'campos', items: [
                    { label: 'Pedidos que necesitan tu atención', texto: 'Compras pendientes: hay que confirmar el pago y moverlas a preparación.' },
                    { label: 'Pedidos sin atender +2hs', texto: 'Entraron hace más de dos horas y siguen sin tocarse. Es la alerta más urgente de todas.' },
                    { label: 'Productos con stock crítico', texto: 'Llegaron al mínimo que definiste en el producto. Te lleva a Productos para reponer.' },
                    { label: 'Pagos por confirmar', texto: 'Transferencias o pagos coordinados que todavía no validaste.' },
                ] },
                { tipo: 'parrafo', texto: 'Cada alerta tiene su botón [[Ir →]] que te deja parado en la pantalla donde se resuelve. Y si ya las viste todas, [[Limpiar todas]] las saca de la vista hasta que vuelva a pasar algo.' },
            ],
            ir: { label: 'Ir a Pedidos', seccion: 'pedidos' },
        },
        {
            id: 'whatsapp-de-orbita', titulo: 'Manejar la tienda por WhatsApp',
            bloques: [
                { tipo: 'parrafo', texto: 'Debajo de las alertas puede aparecer la tarjeta **Manejá tu tienda por WhatsApp** (la ven el propietario y los administradores). Es una función del **plan Avanzado**, incluida en los días de prueba: con el plan Base, la tarjeta y el ícono te preguntan si sabías que se puede, te cuentan qué trae y te llevan a Suscripción con [[Ver qué incluye]] o [[Ver plan Avanzado]], y si le escribís igual, Orbi te explica que es del Avanzado (pagar el plan, hablar con una persona y avisar de un error por ese chat andan siempre). No hace falta vincular nada: escribile al WhatsApp de Órbita desde el celular que cargaste en tu tienda y Orbi te reconoce solo. Con [[Abrir el chat]] vas directo a la charla, y desde cualquier pantalla también con el **ícono de WhatsApp** de la barra de arriba (en el celular, desde Más). Para manejarla desde otro celular (el de un socio, un empleado u otro tuyo, hasta 5) tocá [[Sumar otro número]]: te muestra un código de un solo uso que vence a los 15 minutos, lo mandás desde ese celular con [[Abrir WhatsApp]] (o [[Copiar mensaje]] y lo pegás) y en unos segundos queda sumado.' },
                { tipo: 'campos', items: [
                    { label: 'Cargar un producto', texto: 'Le mandás una foto y Orbi te propone el nombre, la categoría y la descripción; vos le decís el precio y cuántos tenés. Si ya sabés cómo lo querés, escribilo con la foto ("remera lisa, 15 mil, tengo 4"): lo que decís vos vale más que lo que vio. Te muestra el resumen con [[Publicar]], [[Guardar borrador]] y [[Cambiar]]. También entran talles y colores (hasta 2 opciones, con stock, precio y costo de cada combinación), el costo, un precio anterior y la ficha técnica: el resumen te ofrece lo que falta, sin obligarte.' },
                    { label: 'Varios productos por foto', texto: 'Le mandás hasta 10 fotos juntas, una por producto. Orbi te pregunta si son del mismo producto o uno por foto, te pasa la lista numerada con lo que reconoció y le contestás los precios ("1: 25 mil, tengo 3"). Antes de crearlos te muestra todo. Si venís cargando de a uno, te avisa una vez que se puede así; si preferís seguir de a uno, no insiste.' },
                    { label: 'Imagen para publicar', texto: 'Solo si se lo pedís ("haceme una imagen para publicar con el precio", "ponele fondo de madera"): Orbi cambia el fondo, saca la mano que sostiene el producto y te manda la imagen con el nombre, el precio y la dirección de tu tienda. La podés usar en tu tienda (sin el precio escrito), pedir otra o sacarle el precio. Como la inteligencia artificial vuelve a dibujar el producto, mirala bien antes de publicarla. Hasta 10 por día. Si no la pedís, tu foto queda como la mandaste.' },
                    { label: 'Fotos', texto: 'Si con la foto escribís el color ("la roja") o "principal", Orbi la pone donde va; si no, te pregunta. Para cambiar o sumar fotos de un producto que ya está cargado, mandalas con el nombre del producto ("fotos nuevas de la remera lisa"): te muestra qué va a hacer con [[Confirmar]] y [[Cancelar]].' },
                    { label: 'Cambiar lo que ya existe', texto: 'Precio, stock, descripción, publicar u ocultar un producto (también de un talle o color puntual), borrarlo o sacarle una foto; cambiar los precios de muchos productos a la vez (por porcentaje, multiplicando, sumando un monto o poniendo un precio fijo, con redondeo), de una categoría, de varios productos o de todo; crear descuentos y cupones, pausarlos o activarlos, y cambiar el estado de un pedido. Cada cambio te llega con [[Confirmar]] y [[Cancelar]]: nada se hace sin que lo toques.' },
                    { label: 'Consultar', texto: 'Ventas de hoy o del mes, lo más vendido, pedidos pendientes y clientes, con los mismos números que el panel.' },
                    { label: 'Importar muchos productos', texto: 'Le mandás el Excel de la plantilla de Productos → Importar (o un .csv), o pegás las filas copiadas de la planilla. Te muestra cuántos productos leyó y los errores, y los crea al tocar [[Importar]]. Hasta 300 por vez.' },
                ] },
                { tipo: 'parrafo', texto: 'Orbi actúa con los permisos de quien generó el código (desde el celular de la tienda, con los del propietario): si a ese usuario le falta un permiso (por ejemplo, gestionar descuentos), por WhatsApp tampoco lo puede hacer. Si tenés más de una tienda vinculada al mismo número, escribí "cambiar de tienda" para elegir cuál manejás. Lo que no se puede por WhatsApp (el diseño de la tienda, el equipo, los cobros) te lo dice y te indica en qué parte del panel se hace.' },
                { tipo: 'parrafo', texto: 'Por ese mismo chat podés pagar el plan: escribí "quiero pagar" y Orbi te manda un link para elegir Base o Avanzado y pagar con Mercado Pago, sin entrar al panel. Y si encontrás un error o tenés una idea para mejorar Órbita, contáselo a Orbi ahí mismo: queda anotado para el equipo de Órbita con un número de consulta.' },
            ],
        },
        {
            id: 'grafico-semana', titulo: 'Ventas de la semana',
            bloques: [
                { tipo: 'parrafo', texto: 'El gráfico de línea del medio: cuánto vendiste cada día. Sirve para ver tu ritmo real — qué días tirás y qué días se te muere el negocio — y para decidir cuándo conviene lanzar una promo.' },
                { tipo: 'parrafo', texto: 'El ícono de expandir, arriba a la derecha de la tarjeta, lo abre grande en una ventana aparte.' },
            ],
        },
        {
            id: 'top', titulo: 'Top: productos, categorías y canal',
            bloques: [
                { tipo: 'parrafo', texto: 'Al lado del gráfico hay una tarjeta con tres pestañas.' },
                { tipo: 'campos', items: [
                    { label: 'Productos', texto: 'Lo más vendido del período, con su barra de participación. Lo que aparece acá es lo que conviene tener siempre con stock y destacado en la portada.' },
                    { label: 'Categorías', texto: 'Lo mismo pero agrupado por categoría: te dice qué rubro tuyo tracciona de verdad.' },
                    { label: 'Canal', texto: 'Una torta que separa las ventas que entraron solas por la tienda online de las que cargaste vos a mano (mostrador, WhatsApp). Es la forma de medir cuánto te está aportando la tienda además de lo de siempre.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'Si el período elegido no tuvo ventas, cada pestaña te lo dice en vez de mostrar un gráfico vacío.' },
            ],
        },
        {
            id: 'metricas-avanzadas', titulo: 'Métricas avanzadas: ganancia, conversión y cuándo te compran',
            bloques: [
                { tipo: 'parrafo', texto: 'Debajo del gráfico y el top hay una barra [[Métricas avanzadas]]. Está cerrada: tocala y se despliega (queda abierta la próxima vez que entres). Se calcula con el mismo período que elegiste arriba y cada número se compara contra el período anterior.' },
                { tipo: 'parrafo', texto: 'Cada métrica tiene un ícono de exclamación: pasale el mouse por encima (o tocalo en el celular) y te explica qué mide, cómo se calcula y qué NO incluye.' },
                { tipo: 'campos', items: [
                    { label: 'Ganancia estimada', texto: 'Lo que te queda de lo vendido después de restar lo que te costó la mercadería: ingresos de productos menos costo. Ya considera los descuentos y cupones, pero no resta envíos, comisiones de cobro, devoluciones ni gastos fijos. Usa el costo actual de cada producto y solo cuenta los que tienen el costo cargado.' },
                    { label: 'Margen', texto: 'Qué parte de lo que cobrás por tus productos es ganancia: ganancia estimada dividida por los ingresos.' },
                    { label: 'Ganancia potencial del stock', texto: 'Lo que ganarías si vendieras hoy todo el stock a los precios actuales. Es la misma «Ganancia estimada» que ves en Productos y no depende del período.' },
                    { label: 'Conversión', texto: 'De cada 100 visitas a la tienda, cuántas terminaron en un pedido. No cuenta los pedidos cargados a mano.' },
                    { label: 'Cancelación', texto: 'Qué porcentaje de los pedidos terminó cancelado. Acá que SUBA es malo.' },
                    { label: 'Clientes que vuelven', texto: 'De los que compraron en el período, cuántos ya te habían comprado antes.' },
                    { label: 'Unidades por pedido', texto: 'Cuántos productos lleva en promedio cada pedido.' },
                    { label: 'Devoluciones', texto: 'La plata devuelta en el período por devoluciones aprobadas y qué porcentaje es de las ventas.' },
                    { label: 'Descuentos otorgados', texto: 'El total de descuentos y cupones aplicados en los pedidos del período.' },
                ] },
                { tipo: 'parrafo', texto: 'Abajo hay cuatro gráficos: ventas y ganancia (por hora, por día o por semana según el largo del período), cuándo te compran (por hora del día o por día de la semana), clientes nuevos contra los que vuelven, y la rentabilidad de cada categoría.' },
                { tipo: 'parrafo', texto: 'Al final de la barra aparece «Cómo te encuentran en Google»: cuánta gente llegó a tu tienda desde una búsqueda de Google en el período elegido, comparado con el período anterior.' },
                { tipo: 'campos', items: [
                    { label: 'Visitas desde Google', texto: 'Cuántas veces alguien tocó el resultado de tu tienda en una búsqueda de Google y entró.' },
                    { label: 'Veces que apareciste', texto: 'Cuántas veces tu tienda se mostró en los resultados de una búsqueda, aunque la persona no la tocara.' },
                    { label: 'Clics sobre apariciones', texto: 'De cada 100 veces que apareciste, cuántas te tocaron. Si es alto, el título y la descripción de tu tienda convencen.' },
                    { label: 'Posición media', texto: 'En qué lugar aparecés en promedio en los resultados: el 1 es el primero y el 10 cierra la primera página. Acá menos es mejor.' },
                    { label: 'Qué buscan para llegar a vos', texto: 'Las palabras que escribió la gente cuando apareció tu tienda. Google oculta las búsquedas poco frecuentes, por eso la lista puede ser corta.' },
                    { label: 'Páginas que más aparecen', texto: 'Las páginas de tu tienda que más mostró Google y cuántas visitas trajo cada una.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'Google publica estos datos con 2 o 3 días de demora, y una tienda nueva puede tardar semanas en aparecer. Si tenés dominio propio y dice que se está conectando, suele quedar listo en un día. No hay nada que configurar: la conexión con Google es automática.' },
                { tipo: 'nota', variante: 'tip', texto: 'Para aparecer más en Google ayuda tener una descripción en cada producto, buenas fotos, y completar la descripción del pie de página de tu tienda: es lo primero que Google muestra de tu portada.' },
                { tipo: 'nota', variante: 'tip', texto: 'Si la ganancia sale "—" o dice que se calculó sobre una parte de lo vendido, es porque faltan productos con el costo cargado. Se carga al crear o editar el producto, en el campo Costo.' },
            ],
        },
        {
            id: 'actividad', titulo: 'Actividad reciente',
            bloques: [
                { tipo: 'parrafo', texto: 'La lista de abajo: los últimos pedidos, con número, cliente, qué compró, monto y estado. Clickeás cualquier fila y caés directo en el detalle de ese pedido.' },
                { tipo: 'parrafo', texto: '[[Ver todos →]] te lleva a la lista completa de Pedidos.' },
            ],
            ir: { label: 'Ir a Pedidos', seccion: 'pedidos' },
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 4 · Pedidos
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'pedidos', titulo: 'Pedidos', Icon: ShoppingBag, ilustracion: 'pedidos',
    resumen: 'El día a día: estados, confirmar pagos, ventas manuales, historial y devoluciones.',
    ir: { label: 'Ir a Pedidos', seccion: 'pedidos' },
    temas: [
        {
            id: 'estados', titulo: 'Los estados y sus pestañas',
            bloques: [
                { tipo: 'parrafo', texto: 'Arriba de la lista hay siete pestañas con el contador real de cada una. Un pedido va avanzando de una a la otra a medida que pasa de verdad, y eso es lo que ve tu cliente en su cuenta.' },
                { tipo: 'estados', items: [
                    { label: 'Pendientes', color: '#F59E0B', texto: 'Entró la compra pero todavía no confirmaste el pago. Acá es donde empieza tu trabajo.' },
                    { label: 'Confirmados', color: '#10B981', texto: 'El pago está y el pedido es tuyo para preparar.' },
                    { label: 'En prep.', color: '#8B5CF6', texto: 'Lo estás armando.' },
                    { label: 'Enviados', color: '#3B82F6', texto: 'Salió para el cliente.' },
                    { label: 'Entregados', color: '#94A3B8', texto: 'Llegó. El ciclo se cerró. Las ventas de mostrador ya cobradas entran directo acá.' },
                    { label: 'Cancelados', color: '#EF4444', texto: 'No se concretó. Quedan registrados, no desaparecen.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: '**El stock se descuenta recién cuando confirmás el pedido**, tanto con envío como con retiro en el local. Mientras está pendiente no se reserva nada: si alguien deja un pedido enorme o de broma, tus productos siguen a la venta. Lo cancelás y listo. Los pagados con Mercado Pago se confirman solos al acreditarse el pago.' },
                { tipo: 'nota', variante: 'dato', texto: 'Un pedido con **retiro en el local** no pasa por En preparación ni Enviado: va de Pendiente a Confirmado y, cuando el cliente lo pasa a buscar, lo marcás como **Retirado** (botón **Marcar como retirado**). Queda en la pestaña Entregados.' },
                { tipo: 'nota', variante: 'tip', texto: 'En el celular las pestañas se convierten en una tira de chips que se desliza con el dedo.' },
            ],
        },
        {
            id: 'detalle-pedido', titulo: 'Abrir un pedido',
            bloques: [
                { tipo: 'parrafo', texto: 'Clickeás la fila y se abre el detalle: los productos con sus cantidades, el total, los datos del cliente, cómo pagó y cómo lo recibe.' },
                { tipo: 'parrafo', texto: 'Desde ahí lo movés al estado que corresponde. Cada cambio queda registrado y, según lo que hayas configurado en Notificaciones, dispara el aviso al cliente.' },
                { tipo: 'parrafo', texto: '**Sacar un pedido de la lista**: en cada fila hay un ícono de papelera ([[Eliminar]]) y, si tildás varios pedidos, aparece [[Eliminar]] en la barra de arriba. Te pide confirmación y el pedido deja de verse en la lista y en los reportes. **No se borra de forma definitiva** (queda guardado y registrado), pero tampoco se devuelve el stock ni se anula ningún cobro: es para ordenar la pantalla, por ejemplo para limpiar pedidos de prueba. Si ya lo habías confirmado y querés que vuelva el stock, cancelalo antes de eliminarlo.' },
                { tipo: 'nota', variante: 'dato', texto: 'Si el pago fue con Mercado Pago, en el detalle ves la comisión que se llevó esa venta puntual. Ese mismo número, sumado por período, es el KPI "Comisión MP" del Inicio.' },
            ],
        },
        {
            id: 'nuevo-pedido', titulo: 'Cargar una venta a mano',
            bloques: [
                { tipo: 'parrafo', texto: 'El botón [[Nuevo pedido]] sirve para todo lo que vendés por fuera de la tienda: mostrador, WhatsApp, Instagram, un pedido por teléfono.' },
                { tipo: 'pasos', items: [
                    { titulo: 'Buscá los productos', texto: 'Escribís en el buscador, elegís y ponés cantidades. Para achicar el catálogo podés filtrar por **categoría** y por **estado** (publicados, borradores o sin stock); con [[Limpiar]] volvés a verlos todos. Usa tu catálogo real, así que descuenta stock igual que una venta online.' },
                    { titulo: 'Cargá el cliente, o no', texto: 'Arriba del cliente elegís [[Venta y cliente]] o [[Solo la venta]]. Con **Solo la venta** no cargás a nadie: la venta queda a nombre de "Consumidor final", no se guarda en Clientes ni se le avisa a nadie (la pantalla recuerda tu última elección). Con **Venta y cliente**, si ya existe lo encontrás en el buscador; si no, tocás [[Cargar un comprador a mano]] y escribís su nombre, y si querés su email: con el email queda guardado en tu lista de Clientes y le llega el detalle.' },
                    { titulo: 'Elegí cómo se cobró y cerrá la venta', texto: 'Y el pedido entra a tus números como cualquier otro.' },
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'Cargar las ventas de mostrador acá es lo que hace que el Inicio te muestre tu negocio COMPLETO y no solo la parte online. También es lo que alimenta la pestaña "Canal" del top.' },
            ],
            ir: { label: 'Crear un pedido', seccion: 'pedidos', query: { vista: 'nuevo' } },
        },
        {
            id: 'lote-exportar', titulo: 'Trabajar en lote y exportar',
            bloques: [
                { tipo: 'lista', items: [
                    'Tildá varios pedidos de la lista y **confirmalos de una**: si te entraron diez transferencias juntas, no hay que abrir diez pantallas.',
                    'El **filtro por fecha** y la búsqueda achican la lista antes de operar.',
                    '**Exportar a CSV** baja lo que estás viendo, con los filtros aplicados. Se abre en Excel o Google Sheets: sirve para la contadora, para cruzar con tu caja, o para guardarte un cierre de mes.',
                ] },
            ],
        },
        {
            id: 'historial', titulo: 'Historial',
            pista: 'los pedidos viejos: ya cerrados, entregados o cancelados',
            bloques: [
                { tipo: 'parrafo', texto: 'La lista viva muestra lo que está en juego. El **Historial** es el archivo completo: todo lo que pasó, con su fecha y su estado final, para consultar hacia atrás sin que te estorbe en el día a día.' },
            ],
            ir: { label: 'Ver el historial', seccion: 'pedidos', query: { vista: 'historial' } },
        },
        {
            id: 'postventa', titulo: 'Cancelaciones, devoluciones y notas de crédito',
            bloques: [
                { tipo: 'parrafo', texto: 'Viven en la sub-sección **Cancelaciones y devoluciones** de este mismo módulo, cada una con sus pestañas por estado.' },
                { tipo: 'campos', items: [
                    { label: 'Cancelaciones', texto: 'Cuando un cliente pide cancelar un pedido que ya estaba confirmado. Vos aprobás o rechazás.' },
                    { label: 'Devoluciones', texto: 'Cuando ya recibió el producto y quiere devolverlo. Mismo circuito: entra el pedido, lo revisás, lo resolvés.' },
                    { label: 'Notas de crédito', texto: 'Si en vez de devolver la plata preferís dejarle saldo a favor para su próxima compra, se emite una nota de crédito y el cliente la usa en el checkout.' },
                ] },
                { tipo: 'nota', variante: 'aviso', texto: 'Qué puede pedir tu cliente y con qué tipo de reembolso lo definís vos en Configuración → Cancelaciones y devoluciones. Aprobar cada caso puntual sigue siendo decisión tuya, siempre.' },
                { tipo: 'parrafo', texto: 'Las devoluciones aprobadas se le restan al KPI **Ganancias** del Inicio: por eso esa tarjeta dice "neta de costos y devoluciones".' },
            ],
            ir: { label: 'Ver devoluciones', seccion: 'pedidos', query: { vista: 'devoluciones' } },
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 5 · Clientes
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'clientes', titulo: 'Clientes', Icon: Users, ilustracion: 'clientes',
    resumen: 'La base que se arma sola con cada venta, y cómo escribirles.',
    ir: { label: 'Ir a Clientes', seccion: 'clientes' },
    temas: [
        {
            id: 'lista-clientes', titulo: 'La lista y lo que dice de cada uno',
            bloques: [
                { tipo: 'parrafo', texto: 'Acá no hay que cargar nada: **la base se llena sola** con cada venta, sea de la tienda o cargada a mano. Por cada persona vas a ver:' },
                { tipo: 'campos', items: [
                    { label: 'Pedidos', texto: 'Cuántas veces te compró. Distingue de un vistazo al que vino una vez del que ya es cliente.' },
                    { label: 'Total gastado', texto: 'Cuánta plata dejó en tu negocio desde el día uno.' },
                    { label: 'Ticket promedio', texto: 'Cuánto gasta por compra. El que compra seguido pero poco necesita otra promo que el que compra una vez y fuerte.' },
                    { label: 'Última compra', texto: 'Cuándo fue la última vez. Es tu lista de "a quién hay que despertar".' },
                ] },
                { tipo: 'parrafo', texto: 'La flechita de cada fila despliega sus últimos pedidos sin salir de la lista, y desde ahí entrás a [[Ver perfil completo →]].' },
                { tipo: 'nota', variante: 'dato', texto: 'Quien solo te escribe por WhatsApp o Instagram **no aparece en Clientes** ni suma a los números del negocio: sus chats viven en la bandeja de mensajes. Pasa a ser cliente cuando te compra.' },
            ],
        },
        {
            id: 'escribirles', titulo: 'Escribirles por email',
            bloques: [
                { tipo: 'campos', items: [
                    { label: 'El sobre de cada fila', texto: 'Le escribe a esa persona sola.' },
                    { label: 'Email masivo', texto: 'Le escribe a **toda la lista que estés viendo**, con los filtros aplicados. Ahí está la gracia: filtrás primero (por ejemplo, los que no compran hace tiempo) y después escribís, en vez de mandarle lo mismo a todos.' },
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'Combinalo con un cupón: creás el cupón, filtrás la lista, y les mandás el código en el mismo mail. Eso se mide después en Descuentos → Rendimiento.' },
            ],
        },
        {
            id: 'exportar-clientes', titulo: 'Exportar la base',
            bloques: [
                { tipo: 'parrafo', texto: '[[Exportar]] baja toda tu base en CSV, con los datos de contacto. Es tuya: la abrís en Excel, la subís a una herramienta de mailing, la guardás de respaldo.' },
                { tipo: 'nota', variante: 'aviso', texto: 'Son datos personales de gente real. Tratá el archivo con el mismo cuidado que tratarías una agenda de clientes en papel.' },
            ],
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 6 · Productos
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'productos', titulo: 'Productos', Icon: Package, ilustracion: 'productos',
    resumen: 'Tu catálogo: alta de productos, fotos, variantes, stock y categorías.',
    ir: { label: 'Ir a Productos', seccion: 'catalogo' },
    temas: [
        {
            id: 'numeros-catalogo', titulo: 'Los seis números de arriba',
            bloques: [
                { tipo: 'campos', items: [
                    { label: 'Total', texto: 'Cuántos productos tenés cargados, publicados o no.' },
                    { label: 'Publicados', texto: 'Los que tu cliente ve en la tienda ahora mismo.' },
                    { label: 'Sin stock', texto: 'Se quedaron en cero. Es tu lista de reposición.' },
                    { label: 'No publicados', texto: 'Todo lo que NO está publicado: los borradores de verdad más los que se quedaron sin stock.' },
                    { label: 'Valor de inventario', texto: 'Cuánta plata tenés invertida en la mercadería que hay en stock: el costo de cada producto por sus unidades disponibles. Solo suma los productos que tienen el costo cargado.' },
                    { label: 'Ganancia estimada', texto: 'Lo que ganarías si vendieras todo el stock que tenés hoy a los precios actuales: el precio de venta menos el costo de cada producto, por sus unidades disponibles. Es una estimación (no descuenta envíos, comisiones ni descuentos) y solo cuenta los productos con stock que tienen el costo cargado; si hay productos sin costo, el ícono de exclamación te avisa cuántos.' },
                ] },
            ],
        },
        {
            id: 'crear-producto', titulo: 'Crear un producto',
            bloques: [
                { tipo: 'parrafo', texto: 'El botón [[Crear producto]] abre el alta. Lo importante, en orden:' },
                { tipo: 'pasos', items: [
                    { titulo: 'Nombre', texto: 'Cómo lo busca tu cliente, no cómo lo llamás vos internamente.' },
                    { titulo: 'Fotos', texto: 'Lo que más vende. La primera es la que se ve en el catálogo; el resto, al abrir el producto.' },
                    { titulo: 'Precio', texto: 'El que ve el cliente.' },
                    { titulo: 'Stock', texto: 'Cuántas unidades tenés. Se descuenta solo con cada venta, incluidas las que cargás a mano.' },
                    { titulo: 'Categoría', texto: 'Dónde vive dentro de tu catálogo.' },
                    { titulo: 'Publicado o borrador', texto: 'Borrador lo deja invisible hasta que esté listo.' },
                ] },
                { tipo: 'parrafo', texto: 'Mientras cargás, la vista previa muestra cómo queda el producto en tu tienda. En el celular está oculta: tocá [[Ver vista previa]] (arriba del formulario) para abrirla.' },
                { tipo: 'nota', variante: 'tip', texto: 'Escribí el nombre y tocá [[Redactar con Orbi]]: te escribe la descripción y te sugiere categoría y etiquetas al toque. Después la editás si querés — es un punto de partida, no una imposición.' },
            ],
            ir: { label: 'Crear un producto', seccion: 'catalogo', query: { vista: 'nuevo' } },
        },
        {
            id: 'importar-excel', titulo: 'Importar muchos productos desde Excel',
            bloques: [
                { tipo: 'parrafo', texto: 'Si tenés que cargar decenas o cientos de productos, no hace falta ir uno por uno. En Productos, el botón [[Importar Excel]] abre un asistente de cuatro pasos: Archivo, Revisión, Importar y Fotos.' },
                { tipo: 'pasos', items: [
                    { titulo: 'Descargá la plantilla', texto: 'Con [[Descargar plantilla]] bajás un Excel con las columnas que espera el sistema (las mismas de "Crear producto"), tus categorías como lista desplegable y cuatro filas de ejemplo en gris que no se importan.' },
                    { titulo: 'Completala', texto: 'Una fila por producto: nombre, categoría, precio, costo, stock, descripción y estado. Si tiene variantes, escribís el nombre de la variante (por ejemplo Color) y sus valores separados por coma (Rojo, Azul, Negro); con dos variantes se arman solas todas las combinaciones. El SKU se genera solo.' },
                    { titulo: 'Subila y revisá', texto: 'Arrastrás o elegís el archivo y ves la revisión: qué se va a crear, qué categorías nuevas aparecen y, si hay errores, en qué fila y columna están. Con errores no se importa nada: los corregís en el Excel y lo volvés a subir con [[Subir otro archivo]].' },
                    { titulo: 'Importá y sumá fotos', texto: 'Al confirmar se crean las categorías que faltaban y los productos. Al final podés ir cargando las fotos de cada uno sin salir del asistente, o tocar [[Seguir después]] y hacerlo desde cada producto.' },
                    { titulo: 'Usá las fotos sugeridas', texto: 'Con el **paquete Avanzado**, en el paso Fotos cada producto sin fotos trae una **foto sugerida de la web**, buscada por su nombre y su categoría. Con [[Usar esta foto]] queda guardada en tu tienda como una foto más; con [[Ver otras]] elegís entre otras opciones, y con [[Descartar]] la sacás y subís la tuya. Para ir más rápido, [[Usar las sugeridas de esta página]] guarda de una vez la sugerida de todos los productos de la página que todavía no tienen fotos.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'Las fotos sugeridas se buscan por nombre, así que alguna puede no ser la del producto: revisalas antes de publicar. Nada se guarda hasta que tocás usar. Cada tienda tiene hasta 300 búsquedas de fotos por día; si se terminan, al día siguiente se renuevan y mientras tanto podés subir las tuyas.' },
                { tipo: 'nota', variante: 'dato', texto: 'Si dejás el Estado vacío, el producto queda en Borrador: así podés importar todo, ponerle fotos y publicarlo cuando esté listo. Para que un producto salga Publicado tiene que tener stock.' },
                { tipo: 'nota', variante: 'tip', texto: 'Si un nombre se repite en el archivo, el asistente lo marca como error: si son variantes del mismo producto, van en una sola fila con los valores separados por coma.' },
            ],
            ir: { label: 'Ir a Productos', seccion: 'catalogo' },
        },
        {
            id: 'ficha-tecnica', titulo: 'Ficha técnica: las características del producto',
            bloques: [
                { tipo: 'parrafo', texto: 'Al cargar o editar un producto hay un interruptor **"Especificaciones técnicas"**, apagado por defecto. Sirve para lo que se compra mirando datos — tecnología, electrodomésticos, herramientas — y necesita ver "RAM: 8GB", "Pantalla: 6.5\"" antes de decidir.' },
                { tipo: 'parrafo', texto: 'Cada fila es un par **etiqueta / valor** (por ejemplo "Procesador" → "Snapdragon 665"). Se van agregando con [[Agregar especificación]], en el orden en que querés que aparezcan.' },
                { tipo: 'parrafo', texto: 'En la tienda se ven en una sección propia, **"Características"**, debajo de los botones de compra y a todo el ancho: completas y en dos columnas, sin importar cuántas cargues.' },
                { tipo: 'nota', variante: 'tip', texto: 'Si no cargás ninguna, la sección de Características directamente no aparece en la tienda: no hay nada genérico que rellenar de más.' },
            ],
        },
        {
            id: 'variantes', titulo: 'Variantes y stock',
            bloques: [
                { tipo: 'parrafo', texto: 'Si el mismo producto viene en talles o colores, se cargan como **variantes**: es un solo producto en la tienda, con sus opciones adentro, y cada variante lleva su propio stock.' },
                { tipo: 'parrafo', texto: 'Cuando tocás un talle o color, su combinación arranca con **1 de stock** (si lo cargás es porque tenés al menos uno): si tenés más, lo corregís. En una vidriera digital arranca vacío.' },
                { tipo: 'parrafo', texto: 'Cada combinación puede tener su **propio precio y su propio costo**: por ejemplo, si repusiste un talle y esta vez te salió más caro. Todas arrancan con el precio y el costo de arriba; cambiás solo la que sea distinta. El costo vacío usa el de arriba. Con dos variantes (por ejemplo Talle y Color) la tabla arranca en **Solo stock**: para ver el precio y el costo de cada una, elegí **Precio, costo y stock**. El costo de cada combinación es el que usan el margen, la ganancia y el valor de inventario.' },
                { tipo: 'parrafo', texto: 'El **orden de los valores** (S, M, L…) es el que ven tus clientes en la tienda. Para cambiarlo no hace falta borrar y volver a cargar: arrastrá cada valor a su lugar (en el celular, mantenelo apretado un instante y movelo). Con el teclado, usá las flechas izquierda y derecha.' },
                { tipo: 'parrafo', texto: 'También podés definir un **stock mínimo**: cuando un producto baja de ahí, dispara la alerta de "stock crítico" en el Inicio y, si lo activaste, el aviso por la campana o por mail.' },
                { tipo: 'parrafo', texto: 'Si tu tienda es una **vidriera digital** (sin carrito ni compra online), el **stock es opcional**: si lo dejás vacío, la ficha del producto no muestra unidades, ni "Sin stock", ni "Últimas unidades", y el producto se puede publicar igual. Si escribís una cantidad, se ve en la ficha. Es lo mismo en la importación por Excel (celda de stock vacía) y en la edición rápida de stock.' },
                { tipo: 'parrafo', texto: 'Si vendés productos **que se hacen por pedido** (no tienen stock), tildá **Se hace por pedido** al lado del stock del producto. El stock se desactiva y el producto se muestra en tu tienda igual, pero no se puede comprar ni agregar al carrito: en la ficha el cliente solo ve el botón de **Consultar por WhatsApp**. Esos productos no entran en las alertas de stock crítico ni en el inventario. Si más adelante querés venderlo con stock normal, destildá la casilla y cargá el stock.' },
            ],
        },
        {
            id: 'stock-rapido', titulo: 'Editar el stock rápido, sin abrir el producto',
            bloques: [
                { tipo: 'parrafo', texto: 'En la lista de Productos (grilla, tabla o las cards del celular), el número de stock tiene un subrayado punteado: es clickeable. Tocalo y se abre una ventana chica para actualizarlo ahí mismo, sin entrar al editor completo.' },
                { tipo: 'parrafo', texto: 'Si el producto tiene **variantes**, la ventana lista cada una con su propio campo — no hay un stock único para pisar, cada combinación mantiene el suyo.' },
                { tipo: 'nota', variante: 'dato', texto: 'El cambio queda guardado igual que si lo hubieras editado desde el producto completo: afecta al mismo stock que ven el Inicio, los Reportes y la tienda.' },
            ],
        },
        {
            id: 'estados-producto', titulo: 'En qué estado está cada producto',
            bloques: [
                { tipo: 'estados', items: [
                    { label: 'Publicado', color: '#10B981', texto: 'Visible y comprable en tu tienda.' },
                    { label: 'Borrador', color: '#64748B', texto: 'Cargado pero invisible. Para lo que estás preparando.' },
                    { label: 'Sin stock', color: '#F59E0B', texto: 'Se quedó en cero. Pesa más que "publicado": aunque esté publicado, si no hay stock el cliente no lo puede comprar.' },
                ] },
                { tipo: 'parrafo', texto: 'Los filtros de arriba de la lista te dejan ver solo uno de estos grupos, buscar por nombre y ordenar la lista.' },
            ],
        },
        {
            id: 'categorias', titulo: 'Categorías',
            bloques: [
                { tipo: 'parrafo', texto: 'Es el árbol con el que tu cliente navega la tienda. Se arman con [[Nueva categoría]], admiten subcategorías, y cada una lleva su ícono y su color.' },
                { tipo: 'nota', variante: 'tip', texto: 'Menos es más: 2 a 6 categorías bien pensadas se navegan mejor que veinte. Siempre podés abrir subcategorías después, cuando el catálogo crezca.' },
            ],
            ir: { label: 'Ir a Categorías', seccion: 'categorias' },
        },
        {
            id: 'exportar-catalogo', titulo: 'Exportar el catálogo',
            bloques: [
                { tipo: 'parrafo', texto: '[[Exportar Excel]] baja el catálogo en .xlsx, con una fila por cada variante (cada talle, color o tamaño con su precio). Si filtraste la lista, baja solo lo filtrado. Sirve para revisar precios en planilla, pasarle la lista a alguien, tener un respaldo o cambiar los precios de todo junto.' },
            ],
        },
        {
            id: 'actualizar-precios', titulo: 'Cambiar muchos precios a la vez',
            bloques: [
                { tipo: 'parrafo', texto: 'Para actualizar los precios de todo el catálogo juntos (por ejemplo, cuando cambia la cotización), no hace falta entrar producto por producto. En Productos, tocá [[Actualizar precios]].' },
                { tipo: 'pasos', items: [
                    { titulo: 'Bajá el Excel', texto: 'Tocá [[Descargar Excel]]: trae tus productos con una fila por variante.' },
                    { titulo: 'Cambiá los precios', texto: 'En el Excel cambiá solo la columna Precio. La columna Código no se toca: es la que dice qué producto es.' },
                    { titulo: 'Subilo', texto: 'Volvé a [[Actualizar precios]] y tocá [[Subir Excel con precios nuevos]].' },
                    { titulo: 'Revisá y guardá', texto: 'Antes de guardar se ve la lista de cambios. Arriba aparecen los precios que se duplican o caen a la mitad, por si se coló un cero de más o de menos. Al guardar, los precios nuevos ya se ven en la tienda.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'Solo cambia precios. El stock del Excel no se toca: es el de cuando lo bajaste, y si entre medio vendiste algo, pisarlo deshacería esas ventas. El stock se ajusta desde Inventario.' },
            ],
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 7 · Mensajes
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'mensajes', titulo: 'Mensajes', Icon: MessageSquare, ilustracion: 'chat',
    resumen: 'El chat con tus clientes, con el contexto de sus pedidos a mano.',
    ir: { label: 'Ir a Mensajes', seccion: 'mensajes' },
    temas: [
        {
            id: 'bandeja', titulo: 'La bandeja',
            bloques: [
                { tipo: 'parrafo', texto: 'Tus clientes te escriben desde la tienda y todo cae acá. A la izquierda la lista de conversaciones, con los no leídos marcados; a la derecha, el chat abierto.' },
                { tipo: 'parrafo', texto: 'Cuando hay algo sin leer, aparece un punto rojo en **Mensajes** en el menú de la izquierda: no hace falta entrar a chequear.' },
                { tipo: 'parrafo', texto: 'Arriba hay dos opciones y al elegir una cambia la bandeja de abajo; **las dos bandejas no se mezclan**. Al entrar a Mensajes se abre **WhatsApp**, que es la principal (si WhatsApp todavía no está disponible para tu negocio, se abre Mensajes locales). Mientras no lo conectaste, ahí ves un video de cómo funciona y, al lado, cómo conectarlo. **Mensajes locales** son los mensajes del sistema: lo que te escriben tus clientes desde el chat de tu tienda online (el cliente los ve y recibe tus respuestas en su perfil de la tienda). **WhatsApp** son los chats de tu número de WhatsApp Business, con el mismo aspecto que WhatsApp Web: lista de chats con buscador y filtros (Todos, No leídos, Archivados) a la izquierda, y el chat con sus burbujas, tildes y barra para escribir a la derecha. Si una persona te escribe por los dos canales, aparece en las dos bandejas, y en cada una se ve solo lo de ese canal; lo pendiente de una no se apaga al abrir la otra.' },
                { tipo: 'parrafo', texto: 'Para usar WhatsApp, elegí **WhatsApp** y tocá [[Conectar cuenta de WhatsApp Business]]. Se abre una ventana de Meta (la empresa dueña de WhatsApp): iniciás sesión con Facebook, conectás el número de tu app WhatsApp Business (escaneás con el celular el código QR que muestra la ventana, así que conviene hacerlo desde la computadora) y elegís si querés traer el historial de tus chats. Al terminar, la ventana se cierra sola y tus chats aparecen en la pantalla. Tu app WhatsApp Business del celular **sigue funcionando igual**: lo que escribas ahí también se ve en Órbita, y lo que respondas desde Órbita le llega a tu cliente. Hace falta una cuenta de Facebook con acceso a tu negocio y la app WhatsApp Business actualizada (el WhatsApp personal no sirve). Si el navegador bloquea la ventana, permitila para esta página.' },
                { tipo: 'parrafo', texto: 'En WhatsApp se pueden **mandar y ver fotos**. Las fotos que te mandan tus clientes (o que mandás vos desde el celular) se ven dentro del chat y, tocándolas, se abren en grande. Para mandar una, usá el botón de la imagen al lado del campo de escribir: elegís una foto JPG, PNG o WebP de hasta 10 MB, se ve una vista previa y lo que escribas abajo va de pie de foto. Los audios, los videos y los documentos no se pueden ver ni mandar desde Órbita: aparecen como una etiqueta en el chat (por ejemplo, Audio) y los abrís desde la app del celular.' },
                { tipo: 'parrafo', texto: '**Orbi en WhatsApp** (función del paquete Avanzado): Orbi puede atender a tus clientes por vos. Les cuenta qué productos tenés, precios, ofertas, cupones y promos 2x1 o 3x2 vigentes, talles y stock, formas de pago, envíos, retiro, cambios y en qué estado está su pedido, siempre con los datos reales de tu tienda; no inventa, no promete descuentos ni toma pedidos por el chat (para comprar les manda el link) y nunca comparte datos bancarios ni de otros clientes. Ante un reclamo, un problema de pago o cualquier duda, **te pasa el chat** y deja de contestar. Para configurarlo, abrí los tres puntitos de la lista de chats y elegí [[Orbi en WhatsApp]] (también aparece como botón en la pantalla de inicio del chat): ahí lo prendés con el interruptor general, elegís si atiende **solo los chats que vos actives** (lo recomendado) o **todos**, le dejás indicaciones (tono, promociones del mes) y ves cuánto llevás gastado del **cupo del mes**, con la posibilidad de ponerte un tope propio más bajo. Si el cupo se agota, Orbi se calla y te lo avisa en los chats.' },
                { tipo: 'parrafo', texto: 'En **Orbi en WhatsApp** elegís **cómo atiende** Orbi: **Conversación** (contesta todo con inteligencia artificial), **Menú y conversación** (cuando alguien escribe por primera vez, o saluda, le manda un saludo con un menú de opciones —catálogo, pedidos, promos, envíos y pagos, horarios, hablar con alguien— y después conversa con IA) o **Solo menú** (contesta únicamente con el menú y respuestas fijas armadas con los datos de tu tienda: no usa IA, así que no gasta cupo y sigue funcionando aunque se agote). El menú se manda como **Lista** (un botón que abre hasta 10 opciones) o como **Botones** (hasta 3 a la vista). Podés cambiar el saludo, apagar, renombrar y reordenar las opciones, y sumar las tuyas con [[Agregar una opción propia]] (por ejemplo Mayoristas), con el texto fijo que contesta Orbi. Mientras escribís ves una vista previa de cómo le llega al cliente, y los cambios del menú se guardan con [[Guardar cambios]]. Si WhatsApp no deja mostrar el menú con botones, Orbi lo manda igual como una lista numerada y el cliente responde con el número.' },
                { tipo: 'parrafo', texto: '**Orbi puede tomar pedidos**: con el interruptor [[Orbi puede tomar pedidos]] (en Conversación y en Menú y conversación; en Solo menú no) Orbi, cuando un cliente quiere comprar, averigua qué productos, cuántos y con qué talle o color, y arma el pedido con los **precios y el stock reales de tu tienda**. Le muestra un resumen con los botones **Confirmar pedido** y **Cambiar** (o responde "sí" / "cambiar"); recién cuando confirma se crea el pedido, que queda **pendiente** con "Coordinar por WhatsApp" como medio de pago, y el chat queda marcado para que lo cierres vos. Orbi nunca cobra, no pide datos de pago ni dirección: el pago y la entrega los coordina tu equipo por el mismo chat. Necesita que tu tienda venda online y tenga activado "Coordinar por WhatsApp" en Configuración → Pagos; podés poner un tope de unidades y de monto por pedido (si alguien pide más, Orbi no arma el pedido y te pasa el chat). El pedido aparece en Pedidos como cualquier otro, con una nota que dice que lo tomó Orbi.' },
                { tipo: 'parrafo', texto: '**Fotos de productos**: cuando un cliente pide ver un producto, o cuando ayuda a decidir, Orbi le manda la foto del producto con su nombre (hasta 3 fotos por respuesta; si pide un color puntual, manda la foto de ese color si la cargaste). Usa las fotos que ya tenés en el catálogo, no hay que configurar nada y no tiene costo de IA. Cada foto cuenta como un mensaje más de WhatsApp y aparece en el chat marcada como de Orbi.' },
                { tipo: 'parrafo', texto: '**Cargar productos desde tu WhatsApp**: al final de esta pantalla vinculás tus otros números de WhatsApp (hasta 5: tu celular personal, el de un socio o el de un empleado) para escribirle al WhatsApp del negocio y cargar productos. **Hace falta otro número** además del del negocio, porque WhatsApp no deja que un número se escriba a sí mismo; si tenés uno solo, cargá los productos con el formulario de Productos. Para vincular uno tocá [[Vincular un número]]: te muestra un código de un solo uso (vence a los 15 minutos) y lo mandás por WhatsApp, desde el número que querés vincular, al WhatsApp del negocio; en unos segundos aparece en la lista. Con [[Quitar]] lo desvinculás. Lo que escribe uno de esos números no se mezcla con tus clientes: no aparece en Mensajes y Orbi no lo atiende como a un cliente. **Cómo se carga un producto**: desde un número vinculado le mandás al WhatsApp del negocio las fotos (hasta 10) y un mensaje, por ejemplo "zapatillas Nike 45 mil, calzado, tengo 3". Orbi arma el producto, te pregunta lo que falte (precio, categoría, stock) y escribe la descripción con lo que le contaste, sin inventar nada. Cuando está completo te muestra un resumen con los botones **Publicar**, **Guardar borrador** y **Cambiar**; recién al tocar uno se crea el producto, con las mismas validaciones del formulario de Productos. Si el producto se hace por pedido no pide stock. Por ahora no carga productos con variantes (talles o colores): esos se cargan desde Productos. Es una función del paquete Avanzado y gasta del cupo de Orbi en WhatsApp.' },
                { tipo: 'parrafo', texto: '**Avisos por email**: cuando Orbi te pasa un chat te llega un email (y una notificación en la campana) con el motivo, el último mensaje del cliente y el link para abrir el chat; y cuando deja un pedido pendiente te llega otro, distinto, con el detalle del pedido. Los dos se pueden apagar o dejar solo en el panel desde Configuración → Notificaciones.' },
                { tipo: 'parrafo', texto: 'Dentro de cada chat, el botón [[Activar Orbi]] hace que Orbi conteste ahí (y pasa a decir Orbi atiende; tocándolo de nuevo lo apagás). Sus respuestas se distinguen con la etiqueta Orbi. **Cuando escribís vos en un chat** (desde el panel o desde el celular), Orbi se calla en ese chat y no vuelve solo: queda un aviso con el botón [[Reactivar Orbi]] para cuando quieras que siga. Lo mismo si Orbi te pasó el chat: lo ves marcado como Necesita atención hasta que lo reactives. Así nunca se pisan tus respuestas con las suyas. Orbi no lee audios, videos ni documentos: les pide que escriban su consulta.' },
                { tipo: 'nota', variante: 'aviso', texto: 'Tené en cuenta lo que impone Meta: los chats de grupos no se traen a Órbita; al conectar se desvinculan WhatsApp Web y Desktop; algunas funciones de la app (mensajes temporales, de ver una vez y listas de difusión) quedan desactivadas para los chats individuales; y si pasan unas dos semanas sin abrir la app en el celular, Meta corta la conexión. Podés responder dentro de las 24 horas del último mensaje del cliente; pasado ese plazo el chat se lee pero no se responde hasta que el cliente escriba de nuevo, y el propio chat lo avisa. Con los tres puntitos de la lista de chats administrás o desconectás la cuenta.' },
                { tipo: 'nota', variante: 'tip', texto: 'Los mensajes directos de Instagram no están en esta bandeja: se atienden en **Difusión → Mensajes**, con una bandeja parecida a la de Instagram. Ahí también se conecta la cuenta.' },
            ],
        },
        {
            id: 'chat', titulo: 'Responder',
            bloques: [
                { tipo: 'lista', items: [
                    'Escribí **#** para mencionar un pedido dentro del mensaje: queda linkeado y los dos saben exactamente de cuál están hablando.',
                    'Desde el chat entrás al **perfil del cliente** o al **pedido** que están discutiendo, sin perder la conversación.',
                    'Cuando el tema se cerró, **archivás** la conversación y te queda la bandeja limpia. No se borra: se guarda.',
                ] },
            ],
        },
        {
            id: 'plantillas', titulo: 'Plantillas de respuesta',
            bloques: [
                { tipo: 'parrafo', texto: 'Lo que te preguntan siempre — "¿hacen envíos?", "¿cuándo llega?", "¿tenés talle M?" — lo dejás escrito una vez y lo mandás con un toque desde el chat.' },
                { tipo: 'nota', variante: 'tip', texto: 'Es la mejora más grande por menos trabajo de todo el módulo. Con cinco plantillas te sacás de encima la mitad de los mensajes del día.' },
            ],
            ir: { label: 'Ir a Plantillas', seccion: 'mensajes', query: { vista: 'plantillas' } },
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// DIFUSIÓN
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'difusion', titulo: 'Difusión', Icon: Megaphone,
    resumen: 'Mostrar tu negocio en Instagram: conectar tu cuenta, responder mensajes y comentarios, publicar y programar, ver estadísticas, y conectar tu píxel de Meta para tus anuncios.',
    ir: { label: 'Ir a Difusión', seccion: 'difusion' },
    temas: [
        {
            id: 'instagram-conexion', titulo: 'Conectar tu Instagram',
            bloques: [
                { tipo: 'parrafo', texto: 'En el módulo **Difusión** del menú lateral conectás la cuenta profesional de Instagram de tu negocio. Una vez conectada podés responder tus mensajes directos, publicar, responder comentarios y ver estadísticas, todo desde Difusión.' },
                { tipo: 'parrafo', texto: 'Tocá [[Conectar Instagram]] y después [[Conectar con Instagram]] para iniciar sesión con tu cuenta profesional (de empresa o de creador) y autorizar a Órbita. Si ya tenés la sesión abierta en el navegador, no te pide la contraseña.' },
                { tipo: 'parrafo', texto: 'Mientras no hayas conectado, todas las pantallas de **Difusión** muestran un video de cómo funciona y, al lado, lo que vas a poder hacer; la ventana de conexión se abre sola al entrar para que conectes tu cuenta en un paso.' },
                { tipo: 'nota', variante: 'tip', texto: 'Al conectar desde Difusión se piden de una vez todos los permisos: mensajes, publicar, comentarios y estadísticas. Si tu conexión es vieja y le falta alguno, la pantalla que lo necesita te muestra [[Autorizar]] para darlo.' },
            ],
            ir: { label: 'Ir a Difusión', seccion: 'difusion' },
        },
        {
            id: 'tablero-difusion', titulo: 'El tablero de Difusión',
            bloques: [
                { tipo: 'parrafo', texto: 'Con Instagram conectado, la primera pantalla de **Difusión** es un tablero con tres bloques: **Tu semana** (alcance, interacciones y seguidores, comparados con la semana anterior), **Para atender** (los mensajes sin leer y los comentarios sin responder, con un toque vas directo a cada uno) y **Para publicar** (el acceso a las publicaciones **sugeridas por Orbi**, cuántas tenés programadas o en borrador, un aviso si hace rato que no publicás, y los productos de tu tienda que todavía no mostraste, ordenados por lo que más se vendió este último mes, cada uno con su botón **Publicar**).' },
                { tipo: 'nota', variante: 'tip', texto: 'Cada bloque se carga por separado: si a tu conexión le falta un permiso, ese bloque no aparece y los demás siguen funcionando.' },
            ],
            ir: { label: 'Ir a Difusión', seccion: 'difusion' },
        },
        {
            id: 'mensajes-instagram', titulo: 'Responder los mensajes de Instagram',
            bloques: [
                { tipo: 'parrafo', texto: 'En **Difusión → Mensajes** están los mensajes directos que te escriben por Instagram, con el aspecto de la bandeja de la app: la lista de conversaciones a la izquierda y el chat a la derecha. Se actualiza sola. Los mensajes de Instagram no aparecen en el módulo Mensajes.' },
                { tipo: 'nota', variante: 'dato', texto: 'Al conectar la cuenta, Órbita **trae tus charlas recientes** de Instagram: hasta 50 conversaciones, cada una con sus **últimos 20 mensajes** (es lo que Instagram deja leer). Aparecen en un par de minutos, ya marcadas como leídas, y ni Orbi ni las respuestas automáticas les contestan. Las solicitudes de mensaje que no tuvieron actividad en los últimos 30 días no se pueden traer.' },
                { tipo: 'lista', items: [
                    'Con **Sin leer** ves solo las conversaciones que todavía no abriste, y con el buscador encontrás a alguien por su nombre.',
                    'Respondés con texto, con una foto (el botón de la imagen al lado del campo) o con las dos cosas: salen como dos mensajes, igual que en Instagram. Las fotos que te mandan los clientes se ven en el chat.',
                    'Con [[Sugerir con Orbi]] (arriba del campo de texto) Orbi propone dos respuestas según la conversación: elegís una, queda en el campo y la podés editar antes de mandar. Nunca manda nada solo.',
                    'Con el rayo ([[Respuestas rápidas]]) elegís una de tus plantillas de Mensajes, con el nombre de la persona y el de tu tienda ya completados. Con el carrito ([[Mandar un producto]]) le mandás la foto de un producto de tu tienda y, aparte, su nombre, precio y el enlace para comprarlo: en los mensajes directos los enlaces sí se pueden tocar.',
                    'El botón [[Cliente]] abre un panel con los datos de la persona, cuántos pedidos tiene y cuánto gastó. Desde ahí tocás [[Crear pedido]] (arranca con esa persona ya elegida) o [[Ver cliente]]. Si ya te había comprado con otro nombre o email, [[Unir con un cliente]] junta los dos historiales en uno solo (no se puede deshacer).',
                    'Con la ruedita de arriba de la lista ([[Respuestas automáticas]]) prendés un mensaje de **bienvenida** (sale una sola vez, cuando alguien te escribe por primera vez) y uno de **ausencia** (sale fuera de tu horario de atención, como mucho una vez cada 12 horas por persona). Orbi nunca contesta solo a un mensaje viejo ni al que escribiste vos.',
                    'Instagram solo permite responder dentro de las **24 horas** del último mensaje del cliente. El chat te dice hasta qué hora podés; pasado ese plazo la conversación se puede leer pero no responder, hasta que el cliente escriba de nuevo.',
                ] },
                { tipo: 'parrafo', texto: '**Orbi en Instagram** (función del paquete Avanzado): Orbi puede contestar tus mensajes directos por vos, igual que en WhatsApp. Les cuenta qué productos tenés, precios, ofertas, cupones y promos vigentes, talles y stock, formas de pago, envíos, retiro, cambios y en qué estado está su pedido, siempre con los datos reales de tu tienda; no inventa ni promete descuentos, y nunca comparte datos bancarios ni de otros clientes. Si se lo pedís, les manda la foto de un producto. Ante un reclamo, un problema de pago o cualquier duda, **te pasa la charla** y deja de contestar. Lo configurás con el botón [[Orbi en Instagram]] de arriba de la lista: lo prendés con el interruptor general, elegís si contesta **solo en las charlas que vos actives** (lo recomendado) o en **todas**, le dejás indicaciones (tono, promociones del mes) y ves cuánto llevás del **cupo del mes**, que es el mismo de Orbi en WhatsApp (podés ponerle a Instagram un tope propio más bajo). En Instagram no hay menú de opciones: Orbi conversa.' },
                { tipo: 'parrafo', texto: '**Orbi puede tomar pedidos** también por Instagram: con ese interruptor, cuando alguien quiere comprar Orbi arma el pedido con los precios y el stock reales, le muestra un resumen con los botones **Confirmar pedido** y **Cambiar** (o responde "sí" / "cambiar"), y recién cuando confirma se crea el pedido, **pendiente**, para que vos coordines el pago y la entrega por la misma charla. Orbi nunca cobra ni pide datos de pago. Necesita que tu tienda venda online y tenga activado "Coordinar por WhatsApp" en Configuración → Pagos, y podés ponerle un tope de unidades y de monto por pedido. Como el cliente de Instagram no deja teléfono ni email, el pedido queda a su nombre y lo seguís por la charla, **dentro de las 24 horas** de su último mensaje.' },
                { tipo: 'parrafo', texto: 'En cada charla, el botón [[Activar Orbi]] hace que Orbi conteste ahí (pasa a decir Orbi atiende; tocándolo de nuevo lo apagás). Sus mensajes llevan **Orbi** al lado de la hora. **Cuando escribís vos** (desde acá o desde la app de Instagram), Orbi se calla en esa charla y no vuelve solo: arriba del campo de texto queda el aviso con [[Reactivar Orbi]]. Lo mismo si Orbi te pasó la charla: en la lista la ves con **Necesita atención** hasta que lo reactives. Mientras Orbi atiende una charla no salen la bienvenida ni el mensaje de ausencia, porque contesta Orbi.' },
                { tipo: 'nota', variante: 'tip', texto: 'Cuando hay mensajes sin leer, **Difusión** muestra el número en el menú de la izquierda.' },
            ],
            ir: { label: 'Ir a Mensajes de Instagram', seccion: 'difusion', query: { vista: 'mensajes' } },
        },
        {
            id: 'publicar-instagram', titulo: 'Publicar en Instagram',
            bloques: [
                { tipo: 'parrafo', texto: 'En **Difusión → Publicaciones** subís a tu Instagram una foto, un carrusel de hasta 10 fotos y videos, o un video, con un texto. Hace falta tener Instagram conectado con el permiso de publicar: si conectaste desde Difusión, ya se pidió en el mismo momento.' },
                { tipo: 'pasos', items: [
                    { titulo: 'Qué vas a publicar', texto: 'Podés partir de un producto de tu tienda (entran sus fotos y elegís cuáles usar), subir fotos y videos de tu computadora, o mezclar las dos cosas. Con más de un elemento se publica un carrusel: el primero es la portada y se reordenan con las flechas.' },
                    { titulo: 'Escribí el texto', texto: 'Con un producto arranca con un texto sugerido (nombre, descripción, precio y un cierre que manda a tu link de la bio); sin producto lo escribís vos, o lo dejás vacío. Con [[Escribir con Orbi]] Orbi te propone tres versiones (cercana, vendedora y breve) y hashtags: elegís una con **Usar este texto** y la editás. Instagram admite hasta 2.200 caracteres.' },
                    { titulo: 'Mirá la vista previa y elegí cuándo', texto: 'La vista previa muestra el carrusel como se va a ver. En el paso 3 elegís [[Publicar ahora]] o [[Programar]]: con la segunda fijás día y hora, y Órbita la publica sola a esa hora, aunque no tengas el panel abierto (te sugiere los horarios en que más reaccionan tus seguidores). El botón de abajo dice [[Publicar en Instagram]] o [[Programar publicación]] y te pedimos confirmar antes de subirlo. Nada se publica sin esa confirmación.' },
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'Las fotos se publican sobre fondo blanco, en formato cuadrado o vertical (lo elegís arriba de la vista previa). Un video solo se publica como reel. Los videos pueden tardar unos minutos en procesarse: el avance se ve en pantalla y queda en el historial. Instagram no convierte los enlaces del texto en botones: poné el link de tu tienda en la biografía.' },
                { tipo: 'nota', variante: 'aviso', texto: 'Archivos admitidos: fotos JPG, PNG o WebP de hasta 10 MB y videos MP4 o MOV de hasta 50 MB.' },
                { tipo: 'lista', items: [
                    'Con [[Guardar borrador]] dejás una publicación a medias (incluso sin fotos todavía) y la seguís después desde la pestaña **Borradores**, con [[Seguir]].',
                    'Abajo del compositor, **Programadas** muestra lo que va a salir solo: podés [[Editar]] una, [[Pasar a borrador]] o cancelarla. **Publicadas** guarda el historial, y con [[Usar como base]] tomás el producto y el texto de una anterior para armar otra.',
                    'Los textos sugeridos de un producto terminan con un cierre que manda a tu link de la bio y con hashtags armados con el nombre del producto, su categoría y tu tienda.',
                ] },
            ],
            ir: { label: 'Ir a Publicaciones', seccion: 'difusion', query: { vista: 'publicaciones' } },
        },
        {
            id: 'sugeridas-orbi', titulo: 'Publicaciones sugeridas por Orbi',
            bloques: [
                { tipo: 'parrafo', texto: 'En **Difusión → Sugeridas por Orbi** encontrás hasta 3 publicaciones ya armadas: el producto, las fotos, el texto con hashtags y el día y la hora en que conviene publicarlas. Orbi se apoya en tus ventas del último mes (productos que se vendieron y todavía no mostraste), en el formato que mejor le funciona a tu cuenta (foto o carrusel) y en el momento en que más reaccionan tus seguidores. Arriba te explica en qué se basó.' },
                { tipo: 'lista', items: [
                    '[[Programar]] la deja lista para salir sola a la hora sugerida (la podés cambiar antes de confirmar).',
                    '[[Revisar y editar]] la abre en el compositor de Publicaciones para cambiar fotos, texto o la hora.',
                    '[[Guardar borrador]] la guarda para después. [[Otras ideas]] pide un nuevo juego de sugerencias.',
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'Orbi nunca publica nada solo: vos decidís. Si tu cuenta tiene menos de 8 publicaciones, arma las sugerencias solo con tus ventas y tu catálogo, y te lo avisa.' },
            ],
            ir: { label: 'Ir a Sugeridas por Orbi', seccion: 'difusion', query: { vista: 'sugeridas' } },
        },
        {
            id: 'calendario-instagram', titulo: 'El calendario de publicaciones',
            bloques: [
                { tipo: 'parrafo', texto: 'En **Difusión → Calendario** ves, mes por mes, lo que ya publicaste desde Órbita (en sólido) y lo que está programado (con borde punteado). Tocá una publicación para ver su detalle; si todavía no salió, podés [[Editar]] la publicación. Si tocás el **+** de un día libre, se abre el compositor con ese día y la mejor hora ya elegidos.' },
                { tipo: 'nota', variante: 'tip', texto: 'Si tu cuenta tiene suficientes publicaciones, los días en que más reaccionan tus seguidores aparecen marcados con una estrella. En el celular el calendario se ve como una lista por día.' },
            ],
            ir: { label: 'Ir al Calendario', seccion: 'difusion', query: { vista: 'calendario' } },
        },
        {
            id: 'comentarios-instagram', titulo: 'Responder los comentarios de Instagram',
            bloques: [
                { tipo: 'parrafo', texto: 'En **Difusión → Comentarios** ves los comentarios de tus últimas publicaciones, agrupados por publicación, y los respondés sin salir de Órbita. Se leen al abrir la pantalla: si querés ver lo último, tocá [[Actualizar]]. Arriba, los filtros **Todos**, **Sin responder** (lo pendiente) y **Ocultos** te ayudan a no perder ninguno. Con [[Moderación]] elegís palabras o frases: los comentarios que las tengan se ocultan solos (cada pocos minutos y cada vez que abrís la pantalla), y los ves en **Ocultos** por si querés volver a mostrarlos.' },
                { tipo: 'lista', items: [
                    'Con [[Sugerir con Orbi]], dentro de la respuesta, Orbi propone dos textos: elegís uno y lo editás antes de mandarlo.',
                    'Tocá **Responder**, escribí y confirmá con [[Responder]]: la respuesta aparece debajo del comentario, a la vista de todos en Instagram.',
                    'Con **Ocultar** sacás un comentario de la vista pública; quien lo escribió lo sigue viendo. Se puede deshacer con **Volver a mostrar**.',
                    'Borrar comentarios no se ofrece desde Órbita: no tiene vuelta atrás. Si hace falta, se hace desde la app de Instagram.',
                ] },
            ],
            ir: { label: 'Ir a Comentarios', seccion: 'difusion', query: { vista: 'comentarios' } },
        },
        {
            id: 'estadisticas-instagram', titulo: 'Ver las estadísticas de Instagram',
            bloques: [
                { tipo: 'parrafo', texto: 'En **Difusión → Estadísticas** ves cuánta gente alcanzó tu cuenta y reaccionó a lo que publicás en los últimos 7 o 28 días, y cuáles fueron tus publicaciones con más movimiento.' },
                { tipo: 'parrafo', texto: 'Cada número se compara con el período anterior de la misma duración (por ejemplo, los 7 días de antes), para que veas si vas mejorando. Con [[Explicámelo]] Orbi te cuenta en palabras simples qué significan tus números y te sugiere qué probar. Más abajo, **Qué te funciona mejor** muestra tus mejores días y horarios para publicar, qué formato (foto, carrusel, reel) tiene más interacciones, y tus últimas publicaciones una al lado de la otra. Hace falta tener al menos 8 publicaciones para sacar conclusiones.' },
                { tipo: 'campos', items: [
                    { label: 'Alcance', texto: 'Cuentas distintas que vieron tu contenido.' },
                    { label: 'Visualizaciones', texto: 'Veces que se vio tu contenido, aunque sea la misma cuenta.' },
                    { label: 'Interacciones', texto: 'Me gusta, comentarios, guardados y compartidos.' },
                    { label: 'Visitas al perfil', texto: 'Veces que entraron a tu perfil.' },
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'Instagram puede demorar hasta 48 horas en actualizar los números, y algunos datos no aparecen en cuentas con pocos seguidores: lo que falta se muestra como "—", no como un cero.' },
            ],
            ir: { label: 'Ir a Estadísticas', seccion: 'difusion', query: { vista: 'estadisticas' } },
        },
        {
            id: 'pixel-meta', titulo: 'El píxel de Meta de tu tienda (anuncios)',
            bloques: [
                { tipo: 'parrafo', texto: 'En **Difusión → Anuncios** conectás tu **píxel de Meta** (función del paquete Avanzado). Con él, tu tienda le cuenta a Meta quién la visita, qué productos mira, qué agrega al carrito, quién empieza a comprar y cada compra: así tus anuncios de Instagram y Facebook llegan a gente parecida a tus clientes y en el Administrador de anuncios ves cuántas ventas trajo cada uno. No hace falta tener Instagram conectado.' },
                { tipo: 'pasos', items: [
                    { titulo: 'Cargá el número del píxel', texto: 'Escribí el número de tu píxel (en Meta se llama «conjunto de datos»; son solo números) y tocá [[Guardar]]. Lo encontrás en el Administrador de eventos de Meta, con la cuenta con la que hacés tus anuncios: [[¿Dónde lo encuentro?]] te muestra los pasos. Desde ese momento corre en tu tienda (en tu subdominio y en tu dominio propio).' },
                    { titulo: 'Sumá las ventas avisadas desde Órbita (recomendado)', texto: 'Con el píxel cargado aparece **Ventas avisadas desde Órbita**: pegá la clave de la API de Conversiones que generás en el Administrador de eventos ([[¿Cómo la genero?]]) y tocá [[Guardar]]. Órbita la prueba con Meta antes de guardarla y la guarda cifrada. Desde ahí, cada venta se le avisa a Meta también desde Órbita (con Mercado Pago, cuando se aprueba el pago; y las que cierra Orbi por chat), así cuentan las que el navegador pierde. Meta junta los dos avisos de la misma compra y la cuenta una sola vez.' },
                ] },
                { tipo: 'parrafo', texto: 'La pantalla te muestra cuándo recibió Meta datos de tu tienda por última vez y cuántas ventas se avisaron en los últimos 30 días. Si la clave deja de funcionar, te lo dice ahí mismo: generá una nueva y cargala con [[Cambiar clave]]. Con [[Cambiar]] ponés otro píxel (la clave del anterior se borra) y con [[Quitar]] lo sacás.' },
                { tipo: 'nota', variante: 'dato', texto: 'El píxel corre solo en tu tienda: nunca en el panel, en la vista previa de Apariencia ni en la demo. Cuando tu tienda tiene píxel, el aviso de cookies suma la opción **Publicidad**: quien elige «Solo necesarias» no se mide ni se avisa su compra, y las políticas de cookies y de privacidad de tu tienda lo explican solas.' },
                { tipo: 'nota', variante: 'aviso', texto: 'Con el plan Base la pantalla te cuenta qué es y te lleva a [[Ver Avanzado]]. Si dejás Avanzado, el píxel deja de correr pero queda guardado: vuelve a funcionar al activarlo de nuevo.' },
            ],
            ir: { label: 'Ir a Anuncios', seccion: 'difusion', query: { vista: 'anuncios' } },
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 8 · Descuentos y cupones
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'descuentos', titulo: 'Descuentos y cupones', Icon: Tag, ilustracion: 'cupon',
    resumen: 'Promos que se aplican solas, códigos para el checkout, cómo compartirlos y cómo medirlos.',
    ir: { label: 'Ir a Descuentos', seccion: 'descuentos' },
    temas: [
        {
            id: 'diferencia', titulo: 'Descuento o cupón: cuál va',
            bloques: [
                { tipo: 'campos', items: [
                    { label: 'Descuento', texto: 'Se aplica **solo**, sin que el cliente haga nada, cuando se cumple la condición que pusiste. Es la promo de vidriera: "20% en camperas", "2x1 en remeras".' },
                    { label: 'Cupón', texto: 'Es un **código** que el cliente escribe en el checkout. Sirve para lo dirigido: un descuento para tus seguidores de Instagram, uno para que vuelva un cliente dormido, uno para compensar un problema con un pedido.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'Los dos viven en este módulo, en pestañas distintas, y los dos se comparten por link y se miden en Rendimiento.' },
            ],
        },
        {
            id: 'tipos-descuento', titulo: 'Los tipos de descuento',
            bloques: [
                { tipo: 'campos', items: [
                    { label: 'Porcentaje sobre producto', texto: 'Un % en los productos o categorías que elijas. La promo clásica.' },
                    { label: 'Monto fijo sobre producto', texto: '"$2.000 menos" en productos elegidos. Se entiende más rápido que un porcentaje cuando el número es grande.' },
                    { label: 'Porcentaje sobre el ticket', texto: 'Un % sobre el total de la compra. Con un monto mínimo, es la forma directa de subir el ticket promedio.' },
                    { label: 'Monto fijo sobre el ticket', texto: 'Una rebaja fija sobre el total.' },
                    { label: 'Llevá X, pagá Y', texto: 'El 2x1 y el 3x2 de toda la vida: se arma solo en el carrito, sin código.' },
                    { label: 'Comprá X, obtenés Z', texto: 'Compra un producto y se lleva otro gratis, con % o con monto fijo. Sirve para mover algo que no rota o para hacer probar un producto nuevo.' },
                    { label: 'Por volumen', texto: 'Escalas: de 3 a 5 unidades tanto, de 6 en adelante más. Para mayoristas o productos de consumo.' },
                    { label: 'Oferta relámpago', texto: 'Un % que termina a una hora exacta y se muestra en tu portada con un reloj en cuenta regresiva. Elegís cómo se ve (cartel con productos, reloj grande, tablero de números, un producto protagonista, reloj en cada producto, tira o marquesina) y sus colores, con una vista previa al lado. Requiere el paquete Avanzado.' },
                ] },
            ],
        },
        {
            id: 'alcance-condiciones', titulo: 'Alcance, condiciones y vigencia',
            bloques: [
                { tipo: 'parrafo', texto: 'Cualquiera sea el tipo, un descuento se define con tres cosas más:' },
                { tipo: 'campos', items: [
                    { label: 'Alcance', texto: 'A qué le pega: a **productos** puntuales, a una **categoría** entera, o al **ticket** completo.' },
                    { label: 'Condición', texto: 'Qué tiene que pasar para que se active: una cantidad mínima de unidades o un monto mínimo de compra.' },
                    { label: 'Vigencia', texto: 'Desde cuándo y hasta cuándo. Podés dejarlo sin vencimiento, o afinarlo a **días de la semana y franja horaria** — por ejemplo, un descuento que corre solo los martes de 14 a 18.' },
                ] },
                { tipo: 'parrafo', texto: 'También podés ponerle un **límite de usos** total, y una **prioridad** para cuando dos promos podrían pisarse: la de prioridad más alta es la que gana.' },
            ],
        },
        {
            id: 'cupones', titulo: 'Cupones: el código y sus límites',
            bloques: [
                { tipo: 'parrafo', texto: 'Un cupón es un código más un descuento (porcentaje o monto fijo, sobre producto o sobre el ticket). Lo que lo hace distinto son sus controles:' },
                { tipo: 'campos', items: [
                    { label: 'Código', texto: 'Lo que escribe el cliente. Corto y fácil de dictar funciona mejor que uno largo.' },
                    { label: 'Usos máximos totales', texto: 'Cuántas veces se puede canjear en total. Vacío es ilimitado.' },
                    { label: 'Usos por cliente', texto: 'Para que una misma persona no lo use diez veces.' },
                    { label: 'Monto mínimo', texto: 'Recién se puede usar a partir de cierta compra.' },
                    { label: 'Privado', texto: 'No aparece listado en la tienda: solo lo canjea quien conoce el código. Es la opción para un cupón que le mandás a una persona o a un grupo puntual.' },
                    { label: 'Vigencia', texto: 'Desde cuándo y hasta cuándo, o sin vencimiento.' },
                ] },
                { tipo: 'parrafo', texto: 'En el listado, cada cupón muestra su estado:' },
                { tipo: 'estados', items: [
                    { label: 'Activo', color: '#10B981', texto: 'Se puede canjear ahora.' },
                    { label: 'Programado', color: '#3B82F6', texto: 'Ya está creado pero todavía no arrancó su fecha de inicio.' },
                    { label: 'Inactivo', color: '#64748B', texto: 'Lo apagaste vos. Se vuelve a prender cuando quieras.' },
                    { label: 'Expirado', color: '#94A3B8', texto: 'Se le pasó la fecha.' },
                    { label: 'Agotado', color: '#F59E0B', texto: 'Llegó a su límite de usos.' },
                ] },
                { tipo: 'parrafo', texto: 'Desde el menú de tres puntitos de cada fila: activar, desactivar, **duplicar** (para armar uno nuevo parecido sin empezar de cero), editar, eliminar y **Compartir**.' },
            ],
            ir: { label: 'Ir a Cupones', seccion: 'cupones' },
        },
        {
            id: 'compartir', titulo: 'Compartir un cupón: link y envío por email', ilustracion: 'compartir',
            bloques: [
                { tipo: 'parrafo', texto: 'Esta es la parte que más se aprovecha poco. En el menú de tres puntitos de cualquier cupón, [[Compartir]] abre una ventana con dos formas de hacerlo llegar.' },
                { tipo: 'campos', titulo: '1 · El link', items: [
                    { label: 'URL del link', texto: 'Una dirección propia del cupón. El que la abre entra a tu tienda **con el descuento ya aplicado**: no tiene que acordarse del código ni tipearlo. El botón [[Copiar]] te la deja en el portapapeles para pegarla en Instagram, en un story, en WhatsApp o donde quieras.' },
                    { label: 'Activo / Inactivo', texto: 'El link tiene su propio interruptor, aparte del cupón. Si está inactivo, tocá [[Activar link]] y queda funcionando. Apagarlo después corta el link sin tener que dar de baja el cupón.' },
                ] },
                { tipo: 'campos', titulo: '2 · Enviar por email', items: [
                    { label: 'Email del destinatario', texto: 'Ponés la dirección — **una casilla de Gmail, de Outlook, la que sea**, no hace falta que la persona sea cliente registrado tuyo — y Órbita le manda el mail.' },
                    { label: 'Nombre (opcional)', texto: 'Si lo cargás, el mail lo saluda por su nombre.' },
                    { label: 'Enviar', texto: 'Listo. El mail sale con el valor del cupón, el saludo y un botón que lleva directo a tu tienda con el descuento puesto.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'El mail lo arma y lo manda Órbita: no se abre tu Gmail ni hace falta que configures nada. Vos solo escribís la dirección.' },
                { tipo: 'nota', variante: 'tip', texto: 'Para mandarle el mismo cupón a MUCHA gente de una, no uses esta ventana una por una: creá el cupón, andá a Clientes, filtrá la lista que querés y usá [[Email masivo]] con el código adentro.' },
                { tipo: 'parrafo', texto: 'Los descuentos también se comparten por link, con la misma ventana, salvo los que aplican sobre el ticket completo: esos no tienen una página propia a la que llevar.' },
            ],
            ir: { label: 'Ir a Cupones', seccion: 'cupones' },
        },
        {
            id: 'rendimiento', titulo: 'Rendimiento: qué promo funcionó',
            bloques: [
                { tipo: 'parrafo', texto: 'La pestaña **Rendimiento** contesta la única pregunta que importa después de lanzar algo: ¿sirvió? Cuántas veces se usó cada promo, cuánta plata movió y cuánto descuento regalaste.' },
                { tipo: 'nota', variante: 'tip', texto: 'Miralo junto al Ticket promedio del Inicio. Una promo que se usa mucho pero te baja el ticket promedio te está haciendo trabajar más para ganar lo mismo.' },
            ],
            ir: { label: 'Ver Rendimiento', seccion: 'descuentos', query: { vista: 'metricas' } },
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 9 · Reportes
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'reportes', titulo: 'Reportes', Icon: BarChart3, ilustracion: 'reportes',
    resumen: 'Cinco miradas largas de tu negocio, por el período que elijas.',
    ir: { label: 'Ir a Reportes', seccion: 'reportes' },
    temas: [
        {
            id: 'las-cinco-pestanas', titulo: 'Las cinco pestañas',
            bloques: [
                { tipo: 'parrafo', texto: 'El Inicio te dice cómo venís hoy. Los Reportes te dicen cómo viene el negocio. Cada pestaña se filtra por el período que elijas.' },
                { tipo: 'campos', items: [
                    { label: 'Ventas', texto: 'Tu facturación en el tiempo, con su evolución. Es el reporte del cierre de mes.' },
                    { label: 'Productos', texto: 'Qué se vende de verdad y qué está ahí sin moverse. Lo que no aparece nunca es plata parada. Muestra también la ganancia estimada de lo vendido y la potencial del stock, y la ganancia de cada producto más vendido (los que no tienen el costo cargado no la muestran).' },
                    { label: 'Clientes', texto: 'Quiénes compran, cuánto y cada cuánto. Separa al que vuelve del que compró una sola vez.' },
                    { label: 'Inventario', texto: 'Cómo está parado tu stock: qué se está por acabar y cuánta plata tenés en mercadería.' },
                    { label: 'Pagos', texto: 'Por dónde te pagan y **cuánto te queda después de comisiones**. Es el reporte que más sorprende la primera vez que se mira.' },
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'Los reportes de Productos y de Clientes también se abren directo desde el menú de la izquierda, adentro de Productos y de Clientes.' },
            ],
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 10 · Configuración
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'configuracion', titulo: 'Configuración', Icon: Settings, ilustracion: 'config',
    resumen: 'Todo lo que hace funcionar la tienda: datos, pagos, envíos, apariencia, equipo y tu plan.',
    ir: { label: 'Ir a Configuración', seccion: 'configuracion' },
    temas: [
        {
            id: 'como-se-navega', titulo: 'Cómo se navega',
            bloques: [
                { tipo: 'parrafo', texto: 'Las pantallas de Configuración están en el **menú de la izquierda**, debajo de Configuración: al entrar se despliegan Suscripción, Negocio, Contacto, Pagos, Envíos y el resto. Cada una es una pantalla distinta, y cada una se guarda por separado con su botón [[Guardar cambios]]. Apariencia, que es la más larga, trae además un índice propio al costado para saltar de una sección a otra.' },
            ],
        },
        {
            id: 'cfg-negocio', titulo: 'Negocio',
            bloques: [
                { tipo: 'parrafo', texto: 'Nombre, rubro y dirección del local, con mapa para marcar el punto exacto. Es lo que ven tus clientes y lo que usa el sistema de envíos para calcular distancias.' },
            ],
            ir: { label: 'Abrir Negocio', seccion: 'configuracion', query: { vista: 'negocio' } },
        },
        {
            id: 'cfg-contacto', titulo: 'Contacto',
            bloques: [
                { tipo: 'parrafo', texto: 'WhatsApp, email y horarios de atención. Es por donde te escribe el que está por comprar y todavía tiene una duda — el canal que más ventas salva.' },
            ],
            ir: { label: 'Abrir Contacto', seccion: 'configuracion', query: { vista: 'contacto' } },
        },
        {
            id: 'cfg-pagos', titulo: 'Pagos',
            bloques: [
                { tipo: 'parrafo', texto: 'Qué medios de pago acepta tu tienda.' },
                { tipo: 'campos', items: [
                    { label: 'Mercado Pago', texto: 'Pagos online con tarjeta, débito y cuotas. Se conecta con [[Conectar cuenta]]: te lleva a Mercado Pago, autorizás, y volvés. Es opcional: sin Mercado Pago igual podés cobrar por transferencia o en efectivo; lo que no vas a tener es el pago con tarjeta desde la tienda.' },
                    { label: 'Coordinar por WhatsApp', texto: 'El cliente cierra la compra y vos arreglás el pago por WhatsApp. Opcionalmente podés cargar **alias, nombre del titular y entidad** (banco o billetera): se los mostramos en el checkout y al confirmar la compra, así no tenés que pasárselos por chat. Si paga antes de que lo contactes, la tienda le avisa que te envíe el comprobante por WhatsApp. Si no cargás ninguno de los tres, no se le muestra ningún dato bancario.' },
                    { label: 'Retiro en local', texto: 'Si lo activás, el cliente puede retirar. Ahí se habilitan los medios de pago que aceptás en el mostrador: efectivo, débito, crédito o Mercado Pago.' },
                    { label: 'Descuento por pagar con Mercado Pago', texto: 'Un % opcional para empujar el pago online.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'Mercado Pago te cobra una comisión por cada cobro, y no es un % fijo: cambia según el medio de pago y las cuotas. La ves en el detalle de cada pedido y sumada por período en el Inicio.' },
                { tipo: 'nota', variante: 'aviso', texto: 'Si activás "Retiro en local" pero no cargaste la dirección, la tienda le avisa al cliente que se la vas a pasar por WhatsApp. Conviene cargarla en Negocio.' },
            ],
            ir: { label: 'Abrir Pagos', seccion: 'configuracion', query: { vista: 'pagos' } },
        },
        {
            id: 'cfg-envios', titulo: 'Envíos',
            bloques: [
                { tipo: 'parrafo', texto: 'Cómo entregás y cuánto cobrás. Elegís qué transportes ofrecés de verdad — **Correo Argentino, OCA, Andreani, Vía Cargo, delivery local (moto o app), u otro a coordinar** — y le ponés un costo a cada uno.' },
                { tipo: 'parrafo', texto: 'También podés definir un **umbral de envío gratis**: a partir de cierto monto, no se cobra. Es de las formas más simples de subir el ticket promedio.' },
            ],
            ir: { label: 'Abrir Envíos', seccion: 'configuracion', query: { vista: 'envios' } },
        },
        {
            id: 'cfg-redes', titulo: 'Redes sociales',
            bloques: [
                { tipo: 'parrafo', texto: 'Instagram, TikTok y Facebook. Se muestran en tu tienda: el que te compró una vez te sigue, y el que te sigue vuelve.' },
            ],
            ir: { label: 'Abrir Redes sociales', seccion: 'configuracion', query: { vista: 'redes' } },
        },
        {
            id: 'cfg-dominios', titulo: 'Dominios',
            bloques: [
                { tipo: 'parrafo', texto: 'Tu tienda ya tiene su dirección de Órbita y funciona igual. Si querés la tuya propia (tunegocio.com), acá la **comprás desde el panel** o **conectás una que ya tengas**.' },
                { tipo: 'parrafo', texto: 'Si la comprás acá no tocás nada más. Si ya la tenías en otro lado (Hostinger, GoDaddy, NIC), escribila en "Vincular un dominio que ya tenés", tocá [[Vincular]] y cargá en el panel de DNS de donde la compraste los registros que te mostramos: dos de tipo A para el dominio y un CNAME para el www.' },
                { tipo: 'nota', variante: 'aviso', texto: 'Si en ese panel ya hay registros con los mismos nombres (típico: un ALIAS o un A de la página de estacionamiento), borralos antes de cargar los nuestros: no se pueden tener los dos.' },
                { tipo: 'parrafo', texto: 'El estado se actualiza solo cada pocos segundos, pero también podés tocar [[Verificar]]. Primero queda en "Pendiente" o "Verificando" hasta que el DNS apunta a Órbita, y después hasta que se emite el certificado HTTPS (hasta media hora). Recién cuando figura como "Activo" y el SSL como "activo" la dirección funciona con candado.' },
            ],
            ir: { label: 'Abrir Dominios', seccion: 'configuracion', query: { vista: 'dominios' } },
        },
        {
            id: 'cfg-postventa', titulo: 'Cancelaciones y devoluciones',
            bloques: [
                { tipo: 'parrafo', texto: 'Acá definís las reglas: si aceptás devoluciones y cancelaciones, y con qué tipo de reembolso — **nota de crédito**, **plata de vuelta por Mercado Pago**, o los dos.' },
                { tipo: 'parrafo', texto: 'Lo que elijas es lo que tu cliente puede pedir desde la tienda. Aprobar cada caso puntual sigue siendo tuyo, y se hace en Pedidos.' },
            ],
            ir: { label: 'Abrir Cancelaciones y devoluciones', seccion: 'configuracion', query: { vista: 'postventa' } },
        },
        {
            id: 'cfg-apariencia', titulo: 'Apariencia',
            bloques: [
                { tipo: 'parrafo', texto: 'Cómo se ve tu tienda. Es la pantalla más larga de Configuración, y se divide en secciones:' },
                { tipo: 'lista', items: [
                    '**Plantillas por defecto**: combinaciones ya armadas de todo lo de esta pantalla (colores, modo claro u oscuro, tipografías, header, estilo del nombre o logo, diseño de los sliders, grilla, categorías, anuncio, WhatsApp y video). Tocás una y se completan esos controles de una; después podés cambiar cualquiera. No toca tus textos, fotos, logo ni lo que tenés prendido o apagado, y no se publica hasta que guardás. Las que traen el slider con imagen centrada la usan solo en los slides con foto sin fondo (PNG): los slides con una foto común quedan a imagen completa. **Clásica** es la apariencia con la que arranca toda tienda nueva.',
                    '**Plantillas premium**: en la misma sección, portadas con un diseño propio. Tocás una, se abre su demo (en computadora y en celular) y con [[Usarla en mi tienda]] la activás ahí mismo. Base, Carbón y Bloque dicen **Gratis**: las usa cualquier plan. El resto viene con el paquete Avanzado; sin el paquete, la demo te avisa y te ofrece ver los planes.',
                    '**Identidad de marca**: logo y favicon.',
                    '**Sliders del hero**: el carrusel de arriba de tu portada. Si no cargás ninguno, tu tienda muestra hasta tres automáticos, uno por categoría, con un texto genérico y un fondo de color; no se editan, y desaparecen apenas cargás el primero tuyo. En cada slide con imagen completa elegís en **Posición del texto** dónde van el título y el botón (nueve lugares: arriba, al medio o abajo, a la izquierda, al centro o a la derecha); el velo oscuro se acomoda solo del lado del texto.',
                    '**Paleta de colores** y **Tipografía**: los colores y la letra de toda tu tienda, incluida la escala de texto.',
                    '**Diseño y layout**: cómo se acomoda el contenido.',
                    '**Banner con efecto parallax** y **Video en tu tienda**: las piezas grandes de la portada.',
                    '**Marcas con las que trabajás**: los logos de tus proveedores o marcas.',
                    '**¿Qué ven tus clientes?**: qué secciones se muestran y cuáles no.',
                    '**Textos de tu tienda**: los títulos y frases de la portada.',
                    '**Barra de estadísticas** y **Pie de página**.',
                ] },
                { tipo: 'campos', titulo: 'Cómo ver lo que cambiás', items: [
                    { label: 'En la computadora', texto: 'Tu tienda aparece al lado del formulario, y se ve en vivo. Cuando tocás un campo (o entrás a una sección), la vista previa se desplaza hasta esa parte de la tienda y la marca un momento: así sabés qué estás cambiando. A la izquierda hay un índice para saltar entre secciones.' },
                    { label: 'En el celular', texto: 'Las secciones están plegadas: tocás una y se abre (de a una). La tienda no entra al lado del formulario, así que abajo hay una barra fija con [[Ver mi tienda]]: abre tu tienda a pantalla completa, justo en la parte que estabas editando. Para seguir editando, cerrala con la X.' },
                    { label: 'Guardar', texto: 'Los cambios quedan sin publicar hasta que tocás [[Guardar cambios]]. En el celular el botón está en la misma barra de abajo, junto a [[Descartar]], que vuelve todo a lo que ya estaba publicado.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'Algunos ajustes no tienen una parte propia que marcar en la portada: los colores, la tipografía y el tamaño del texto cambian toda la tienda, así que la vista previa solo te lleva al inicio. Y las opiniones de clientes se ven en la ficha de cada producto, no en la portada.' },
                { tipo: 'nota', variante: 'dato', texto: 'Con una plantilla premium activa, los colores, las letras y el diseño de la portada los pone ella. Apariencia te muestra cuál está en uso y, abajo, el editor de su contenido (hero, header, textos y pie). Con [[Volver a la apariencia clásica]] tu tienda vuelve al home de siempre, sin perder nada.' },
            ],
            ir: { label: 'Abrir Apariencia', seccion: 'configuracion', query: { vista: 'apariencia' } },
        },
        {
            id: 'cfg-equipo', titulo: 'Equipo',
            bloques: [
                { tipo: 'parrafo', texto: 'Invitás gente por email y cada uno entra con su propio usuario. Le llega un mail con la invitación.' },
                { tipo: 'campos', items: [
                    { label: 'Propietario', texto: 'Acceso total al panel, incluida la configuración, el equipo y el plan.' },
                    { label: 'Empleado', texto: 'Acceso al trabajo del día a día, sin las secciones sensibles del negocio. Le aparecen menos módulos en el menú, y eso está bien.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'Cada persona tiene su propia contraseña, y las credenciales son exclusivas de este negocio.' },
            ],
            ir: { label: 'Abrir Equipo', seccion: 'configuracion', query: { vista: 'equipo' } },
        },
        {
            id: 'cfg-notificaciones', titulo: 'Notificaciones',
            bloques: [
                { tipo: 'parrafo', texto: 'Una grilla donde elegís, evento por evento, si querés el aviso **en el panel** (la campana), **por email** (a tu correo y al de tu equipo), los dos, o ninguno.' },
                { tipo: 'campos', titulo: 'Ventas', items: [
                    { label: 'Nuevo pedido', texto: 'Cada vez que entra un pedido nuevo.' },
                    { label: 'Pedidos nuevos por WhatsApp', texto: 'Un interruptor aparte, debajo de la grilla, prendido de entrada. Es del **plan Avanzado** (también durante los días gratis). Cuando un cliente compra en la tienda, Orbi le escribe al dueño desde el WhatsApp de Órbita con el número de pedido, quién compró, el total, los productos y si es **con envío a domicilio** o **para retirar en el local**, y un botón que abre el pedido en el panel. Si el pedido está pendiente, trae además los botones **Confirmar pedido** y **Cancelar pedido**: confirmás desde el chat (se descuenta el stock y al cliente le llega el correo) y después lo vas pasando de estado con los botones que siguen. Al cancelar, elegís si al cliente le avisamos por correo o no. Y si el pedido es muy distinto de los de siempre (mucho más grande, varios seguidos en pocos minutos, o de alguien con otros pedidos sin confirmar), Orbi te lo dice para que le escribas antes de confirmarlo. Llega al **WhatsApp de atención** de la tienda (Configuración → General → Contacto) o, si ese no sirve, al último número desde el que el dueño le escribió a Orbi. Si el cliente paga con Mercado Pago, avisa cuando el pago se aprueba. No avisa por las ventas cargadas a mano en el panel.' },
                    { label: 'Pago confirmado', texto: 'Se acreditó un pago que estaba pendiente.' },
                    { label: 'Pedido cancelado', texto: 'Un pedido se canceló.' },
                    { label: 'Cancelación pedida', texto: 'Un cliente pidió cancelar un pedido ya confirmado.' },
                    { label: 'Devolución', texto: 'Un cliente inició una devolución.' },
                ] },
                { tipo: 'campos', titulo: 'Orbi en WhatsApp e Instagram', items: [
                    { label: 'Un chat necesita atención', texto: 'Orbi te pasó un chat de WhatsApp o de Instagram: un reclamo, una duda que no pudo resolver o alguien que pidió hablar con una persona. Te llega por la campana **y por email** (a lo sumo uno por chat cada 30 minutos), con el motivo, el último mensaje y el link al chat.' },
                    { label: 'Pedido pendiente de Orbi', texto: 'Orbi tomó un pedido por WhatsApp o por Instagram y quedó pendiente: falta coordinar el pago y la entrega. También te llega por la campana **y por email**. Si es de Instagram, el aviso te recuerda que solo podés escribirle dentro de las 24 horas de su último mensaje.' },
                ] },
                { tipo: 'campos', titulo: 'Stock y clientes', items: [
                    { label: 'Stock crítico', texto: 'Un producto llegó a su stock mínimo.' },
                    { label: 'Cliente nuevo', texto: 'Se registró un cliente nuevo.' },
                ] },
                { tipo: 'campos', titulo: 'Resúmenes', items: [
                    { label: 'Resumen diario', texto: 'Cómo cerró el día, todas las noches.' },
                    { label: 'Reporte semanal', texto: 'Los números de la semana, los lunes.' },
                    { label: 'Reporte semanal por WhatsApp', texto: 'Un interruptor aparte, debajo de la grilla, prendido de entrada. Los lunes Órbita le escribe al **WhatsApp de atención** de la tienda (el que se carga en Configuración → General → Contacto) con cuánto vendió y cuánta gente entró, y un botón que abre el reporte completo: lo que más miraron, lo que más se vendió, lo que miran y no compran, lo que se quedó sin stock y dos o tres consejos para la semana. Si la tienda no cargó ese número, o el número es el mismo que tiene conectado a Orbi, el reporte le llega por email. El link dura 90 días y lo puede abrir cualquiera que lo tenga.' },
                ] },
                { tipo: 'nota', variante: 'tip', texto: 'Si recién arrancás, dejá "Nuevo pedido" por mail: es el aviso que no querés perderte. El resto lo vas afinando cuando el volumen crezca.' },
            ],
            ir: { label: 'Abrir Notificaciones', seccion: 'configuracion', query: { vista: 'notificaciones' } },
        },
        {
            id: 'cfg-actividad', titulo: 'Registro de actividad',
            bloques: [
                { tipo: 'parrafo', texto: 'Quién hizo qué y cuándo. Si trabajás con equipo, es donde se contesta "¿quién cambió este precio?" sin tener que preguntarle a nadie.' },
            ],
            ir: { label: 'Abrir Registro de actividad', seccion: 'configuracion', query: { vista: 'actividad' } },
        },
        {
            id: 'cfg-suscripcion', titulo: 'Suscripción',
            bloques: [
                { tipo: 'parrafo', texto: 'Qué plan tenés, qué incluye, cuándo se renueva y cómo cambiarlo. Acá también se activa el **paquete Avanzado**, que se paga aparte de la suscripción mensual.' },
                { tipo: 'parrafo', texto: 'Empezás con **25 días gratis**, sin tarjeta, tanto si creaste tu espacio en la web como por WhatsApp (o con el **primer mes** pago, si preferiste pagarlo al registrarte). Antes de que termine te avisamos por mail, y desde acá elegís el plan (mensual, semestral o anual) y tocás [[Pagar]] para abonar en Mercado Pago. Podés pagar con **cualquier cuenta de Mercado Pago** (no tiene que tener el mismo email con el que entrás a Órbita) o sin cuenta, con una tarjeta de crédito o débito. Si entraste con un **precio congelado**, esta pantalla te dice cuánto pagás por mes y cuántos cobros a ese precio te quedan; vale para el plan mensual y después pasás al precio de lista.' },
                { tipo: 'parrafo', texto: 'Cada plan muestra el precio por mes para comparar y, debajo, **lo que se cobra de verdad**: el semestral se paga entero cada 6 meses y el anual una vez por año (por ejemplo, $ 156.000 por año). Arriba del botón [[Pagar]] dice **Vas a pagar** con el monto exacto que vas a abonar en Mercado Pago, con el código de descuento o el precio congelado ya aplicados. El código vale solo para ese cobro, y el precio congelado solo para el plan mensual: si elegís semestral o anual, pagás el precio de lista.' },
            ],
            ir: { label: 'Abrir Suscripción', seccion: 'configuracion', query: { vista: 'suscripcion' } },
        },
        {
            id: 'cfg-soporte', titulo: 'Soporte',
            bloques: [
                { tipo: 'parrafo', texto: 'Cómo escribirnos cuando algo no cierra. Lo puede usar cualquiera que tenga acceso al panel, no solo el propietario.' },
            ],
            ir: { label: 'Abrir Soporte', seccion: 'configuracion', query: { vista: 'soporte' } },
        },
        {
            id: 'cfg-peligro', titulo: 'Zona peligrosa',
            bloques: [
                { tipo: 'parrafo', texto: 'Lo que cambia la tienda entera. Está separada del resto y con avisos claros justamente para que nadie la toque de pasada. La ve quien tiene el permiso **Editar configuración**, pero las tres acciones las hace solo el propietario.' },
                { tipo: 'lista', items: [
                    '**Pausar tienda**: nadie la ve ni te compra hasta que la reactivás. Tus datos, productos y pedidos quedan intactos, y vos seguís entrando al panel. Mientras está pausada, el mismo lugar dice **Reactivar tienda**.',
                    '**Pasar a vidriera digital**: la tienda queda como catálogo, sin carrito ni pago online; tus clientes te consultan por WhatsApp. Se vuelve con **Pasar a tienda online completa**. No se puede si tenés pedidos online sin resolver. En la vidriera el menú deja de mostrar lo que solo sirve con checkout: **Cupones** y **Cancelaciones y devoluciones** de Configuración. Al volver a la tienda online completa reaparecen. **Mensajes** y **Difusión** siguen: conectás WhatsApp e Instagram, respondés desde la bandeja y Orbi puede contestar las consultas; lo que no hace en una vidriera es tomar pedidos, la compra la cerrás vos.',
                    '**Eliminar espacio**: la tienda se pausa al instante y tenés 60 días para arrepentirte con **Reactivar espacio**. Pasado ese plazo se borra todo y no hay vuelta atrás.',
                ] },
                { tipo: 'nota', variante: 'aviso', texto: 'Antes de tocar algo de acá, abrí el "¿Qué pasa si…?" de cada opción: te explica exactamente qué cambia y qué se pierde.' },
            ],
            ir: { label: 'Abrir Zona peligrosa', seccion: 'configuracion', query: { vista: 'peligro' } },
        },
    ],
},

{
    id: 'facturacion', titulo: 'Facturas', Icon: Receipt,
    resumen: 'Factura electrónica de ARCA con tu CUIT, desde cada pedido. Es opcional.',
    ir: { label: 'Ir a Facturas', seccion: 'facturacion' },
    temas: [
        {
            id: 'fac-activar', titulo: 'Activar la facturación con ARCA',
            pista: 'factura electrónica, AFIP, CAE, punto de venta, delegar',
            bloques: [
                { tipo: 'parrafo', texto: 'Con esto emitís facturas A, B o C con tu CUIT sin entrar a la página de ARCA. El módulo Facturas aparece en el menú solo cuando el servicio está habilitado: si no lo ves, todavía no está disponible.' },
                { tipo: 'lista', items: [
                    'Tocá [[Quiero facturar]].',
                    'En ARCA, creá el punto de venta para web services **con el número que muestra la pantalla** (con clave fiscal nivel 3).',
                    'En ARCA, delegá "Facturación Electrónica" al CUIT de Órbita que muestra la pantalla.',
                    'Completá tus datos fiscales y tocá [[Guardar datos]].',
                    'Cuando Órbita acepta la delegación en ARCA y tu punto de venta figura ahí, tu CUIT **se habilita solo** y te llega un correo. Puede demorar unas horas. Con [[Probar conexión con ARCA]] ves si falta algo.',
                ] },
            ],
        },
        {
            id: 'fac-emitir', titulo: 'Emitir, anular y descargar facturas',
            pista: 'facturar un pedido, nota de crédito, PDF, factura pendiente',
            bloques: [
                { tipo: 'parrafo', texto: 'Se factura desde el detalle del pedido: tocá [[Facturar]], elegí a nombre de quién y confirmá con [[Emitir factura]]. La letra la elige Órbita según tu condición y la del comprador. Nunca se factura sola.' },
                { tipo: 'parrafo', texto: 'Con [[Descargar PDF]] bajás la factura con su CAE y su código QR. Para anularla usá [[Anular con nota de crédito]]: es por el total y no se puede deshacer.' },
                { tipo: 'parrafo', texto: 'Si ARCA no responde, la factura queda pendiente: tocá [[Reintentar]] más tarde y no se duplica. Todo lo emitido está en Facturas, y desde ahí también se anula.' },
            ],
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 11 · Avanzado
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'avanzado', titulo: 'Avanzado', Icon: Sparkles, ilustracion: 'avanzado',
    resumen: 'El paquete pago aparte: juegos con premio, anuncios, 2x1, plantillas de portada y prueba social.',
    ir: { label: 'Ir a Avanzado', seccion: 'avanzado' },
    temas: [
        {
            id: 'que-es-avanzado', titulo: 'Qué es el paquete Avanzado',
            bloques: [
                { tipo: 'parrafo', texto: 'Es un paquete de herramientas que **se paga aparte de tu suscripción mensual**. Si todavía no lo tenés, vas a ver las tarjetas con un candado y un botón [[Ver qué incluye]] que te lleva a Suscripción.' },
                { tipo: 'parrafo', texto: 'Configurar estas funciones es decisión del propietario: a un Empleado no le aparece el módulo.' },
            ],
        },
        {
            id: 'funciones-avanzado', titulo: 'Qué trae',
            bloques: [
                { tipo: 'campos', items: [
                    { label: 'Juegos con premio', texto: 'Mini-juegos de habilidad (encestar, meter un gol, y para Navidad **Papá Noel**, que suelta el regalo en la chimenea). Vos definís cuánto descuento se gana por acierto y el tope. El descuento se crea solo, sin pasar por el módulo de Descuentos. Cada juego puede tener una **temática** (Navidad, San Valentín, Halloween y otras de temporada, o estilos como Papel o Pizarra) y aparecer como ventana, panel al costado u hoja desde abajo. Papá Noel no elige temática: ya tiene su propio dibujo navideño. La **vista previa** se juega de verdad antes de lanzarlo: no gasta premios ni queda registrada.' },
                    { label: 'Modales de anuncios', texto: 'Avisos que aparecen en tu tienda: una bienvenida con descuento, un anuncio de temporada. Elegís el **formato** (barra flotante, ventana, foto y texto, tarjeta en la esquina, cinta, hoja inferior, cupón, pantalla completa o pestaña lateral), los colores o una temática, y una foto opcional, con una vista previa en computadora y celular.' },
                    { label: '2x1 y 3x2', texto: 'La promo "llevá X, pagá Y" aplicada sola en el carrito, sin código, con un cartel en la tarjeta del producto.' },
                    { label: 'Plantillas de Home', texto: 'Diseños alternativos para la **portada** de tu tienda. El resto — catálogo, checkout, perfil — queda igual. Se prueban con [[Ver cómo queda]] antes de aplicar. Los colores y la tipografía son de la plantilla y no se cambian; lo que se muestra lo decidís vos. Con la plantilla puesta, en la pestaña **Contenido** prendés y apagás las filas de productos (Destacados, Nuevos ingresos, Recomendados, Top ventas), la sección de categorías, el anuncio de arriba, la barra de búsqueda, el WhatsApp, las opiniones de clientes y los cartelitos de las tarjetas (Nuevo, Oferta con el porcentaje y Últimas unidades), y cargás el banner parallax, las marcas y el video. Una fila sin productos no aparece aunque esté prendida. Tres de ellas (Base, Carbón y Bloque) son gratis con cualquier plan: se activan desde Configuración → Apariencia → Plantillas por defecto, igual que las demás si tenés el paquete.' },
                    { label: 'Tu tienda por WhatsApp', texto: 'Le escribís a Orbi al WhatsApp de Órbita y te carga productos desde una foto, arma la imagen para publicar, cambia precios y stock y te cuenta tus ventas. El detalle está en Inicio → Manejar la tienda por WhatsApp.' },
                    { label: 'Prueba social', texto: 'Notificaciones tipo "Fulano compró tal producto", armadas con pedidos **reales** de tu tienda. Nunca con datos inventados.' },
                    { label: 'Oferta relámpago', texto: 'Un descuento que dura poco y se muestra en tu tienda con un reloj en cuenta regresiva. Se arma desde Descuentos, como cualquier otro, ahí mismo se elige su diseño, y se prende o apaga desde acá.' },
                ] },
            ],
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 12 · Tu cuenta
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'cuenta', titulo: 'Tu cuenta', Icon: UserCircle, ilustracion: 'perfil',
    resumen: 'Mi perfil, confirmar el email, cambiar la contraseña y ver la tienda como cliente.',
    ir: { label: 'Ir a Mi perfil', seccion: 'perfil' },
    temas: [
        {
            id: 'mi-perfil', titulo: 'Mi perfil',
            bloques: [
                { tipo: 'parrafo', texto: 'Se abre desde tu avatar, arriba a la derecha. Ahí están tus datos, el tema claro u oscuro y tu contraseña.' },
                { tipo: 'campos', items: [
                    { label: 'Confirmar tu email', texto: 'Tocás [[Enviarme el código]], te llega uno de 6 números y lo pegás. Es lo que nos deja devolverte la cuenta si perdés el acceso. Tenés 7 días desde que creaste la tienda.' },
                    { label: 'Cambiar la contraseña', texto: 'Desde la misma pantalla, sin pasar por "olvidé mi contraseña".' },
                    { label: 'Tema', texto: 'Claro u oscuro. Queda guardado en tu cuenta, no en el navegador: te sigue a cualquier dispositivo.' },
                ] },
            ],
            ir: { label: 'Ir a Mi perfil', seccion: 'perfil' },
        },
        {
            id: 'espacios', titulo: 'Más de un negocio con la misma cuenta',
            bloques: [
                { tipo: 'parrafo', texto: 'Si tenés dos negocios, no necesitás dos emails: los dos quedan en la misma cuenta, con la misma contraseña. Cada uno es un espacio aparte, con su dirección, sus datos, su equipo y su plan.' },
                { tipo: 'campos', items: [
                    { label: 'Sumar otro', texto: 'En el menú de tu avatar tocá [[Crear otro espacio]] (en el celular está en Más). Cuando llegues a Tu cuenta, poné el mismo email y tu contraseña de siempre. La prueba gratis es una por rubro: si ya la usaste en una tienda, otra tienda se paga desde el primer mes.' },
                    { label: 'Pasar de uno a otro', texto: 'En el mismo menú, debajo de **Cambiar de espacio**, están tus otros negocios: tocás uno y entrás, sin volver a poner la contraseña.' },
                    { label: 'Al iniciar sesión', texto: 'Si tenés más de un espacio, primero te preguntamos a cuál querés entrar.' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'Si cambiás la contraseña en uno, cambia en todos. Si en uno de tus negocios entrás con otra contraseña, o cambiaste el email, ese no aparece en la lista: se entra aparte.' },
            ],
        },
        {
            id: 'ver-tienda', titulo: 'Ver tu tienda como cliente',
            bloques: [
                { tipo: 'parrafo', texto: 'En el mismo menú del avatar, [[Ir a la tienda]] te abre el storefront tal cual lo ve un comprador. Es el chequeo que conviene hacer cada vez que tocás precios, fotos o apariencia.' },
            ],
        },
    ],
},

// ═══════════════════════════════════════════════════════════════════════════
// 13 · Si te trabás
// ═══════════════════════════════════════════════════════════════════════════
{
    id: 'ayuda', titulo: 'Si te trabás', Icon: LifeBuoy, ilustracion: 'orbi',
    resumen: 'Orbi, los tutoriales de cada módulo y cómo escribirnos.',
    temas: [
        {
            id: 'orbi', titulo: 'Preguntale a Orbi',
            pista: 'el cupo de Orbi del mes: cuánto se usó, cuánto usó cada persona y los topes',
            bloques: [
                { tipo: 'parrafo', texto: 'Se abre desde cualquier pantalla del panel con el botón **Orbi AI** de la barra de arriba (al lado de la búsqueda) o con **Orbi AI** al pie del menú de la izquierda.' },
                { tipo: 'parrafo', texto: 'No es un buscador de ayuda genérica: contesta con los datos de **tu** negocio. "¿Cuánto vendí esta semana?", "¿qué pedidos tengo pendientes?", "¿cómo creo un cupón?" son todas preguntas válidas.' },
                { tipo: 'parrafo', texto: 'Contesta sobre Órbita y sobre tu negocio: cómo se hace algo en el panel, tus ventas, productos, pedidos, clientes y promos, y textos para vender, como la descripción de un producto, una promo o un mensaje para un cliente. Lo que no tiene que ver con tu negocio (recetas, tareas del colegio, noticias, salud, política) no lo contesta.' },
                { tipo: 'parrafo', texto: 'Orbi tiene un **cupo por mes**. Cuando se usó la mitad, aparece una barra finita debajo del título del chat; desde el 80% también dice en texto cuánto va, siempre en porcentaje. Muestra el cupo que se está por terminar primero: el del negocio o, si el dueño te puso un tope, tu parte.' },
                { tipo: 'pasos', items: [
                    { titulo: 'Abrí el uso del equipo', texto: 'Lo ven el dueño y los administradores. Con Orbi abierto, tocá [[Expandir a página]] y, en la columna de conversaciones, [[Uso del equipo]]. En pantallas angostas está en el desplegable del título del chat.' },
                    { titulo: 'Mirá cuánto se usó', texto: 'Arriba, en **Uso de Orbi**, está el porcentaje del negocio en el mes. En **Equipo**, cada persona con el porcentaje que usó y su tope.' },
                    { titulo: 'Repartí el cupo', texto: 'Solo el dueño: en la columna Tope de cada persona elegí Sin tope, 25%, 50%, 75% u Otro (un número entero entre 10 y 100, y después [[Aplicar]]). Con tope, el porcentaje de esa persona se cuenta sobre su parte.' },
                    { titulo: 'Revisá lo que hizo Orbi', texto: 'En **Lo que hizo Orbi** están los cambios que Orbi aplicó en los últimos 30 días: fecha, quién se lo pidió, qué hizo y si quedó Hecho o Falló. Para volver al chat, [[Volver a la conversación]].' },
                ] },
                { tipo: 'nota', variante: 'dato', texto: 'No se muestran las conversaciones: cada persona ve solo las suyas.' },
            ],
        },
        {
            id: 'tutorial', titulo: 'Los tutoriales de cada módulo',
            bloques: [
                { tipo: 'parrafo', texto: 'La primera vez que entrás a un módulo (Productos, Pedidos, Clientes…) te preguntamos si querés ver cómo funciona. Si tocás "Ver tutorial", elegís cómo verlo: "Video" (un video corto con voz, en YouTube; si la pantalla tiene varios, elegís cuál) o "Recorrido guiado", sobre la pantalla misma: un paso por vez, con la parte señalada nítida y el resto difuminado, y una explicación de dos renglones de qué es y cómo se hace. Con "Ahora no" o "Omitir" lo salteás sin perder nada.' },
                { tipo: 'parrafo', texto: 'El botón "Ver tutorial" está siempre arriba a la derecha (en el celular, arriba del contenido de la pantalla), así que podés volver a verlo cuando quieras. Las pantallas que todavía no tienen video muestran la opción "Video" apagada.' },
                { tipo: 'parrafo', texto: 'El tutorial de cada módulo no te mueve de pantalla ni hace nada por vos: solo señala y explica. Cada módulo lo ofrece una sola vez en cada dispositivo, y el detalle completo de todo está en este manual.' },
                { tipo: 'parrafo', texto: 'De vez en cuando, además, te preguntamos si ya sabés hacer algo que todavía no hiciste (por ejemplo, crear un descuento). Si contestás que sí, no te lo volvemos a preguntar; si contestás que no, te mostramos el tutorial. Lo que ya hiciste nunca se sugiere.' },
            ],
            ir: { label: 'Ir al Inicio', seccion: 'dashboard' },
        },
        {
            id: 'escribinos', titulo: 'Escribinos',
            bloques: [
                { tipo: 'parrafo', texto: 'Si algo no cierra, en **Configuración → Soporte** está el canal para contarnos qué pasó. Lo puede usar cualquiera de tu equipo con acceso al panel.' },
            ],
            ir: { label: 'Abrir Soporte', seccion: 'configuracion', query: { vista: 'soporte' } },
        },
    ],
},

]

/** Total de temas: lo usa la portada del manual ("N temas, M capítulos"). */
export const TOTAL_TEMAS = CAPITULOS.reduce((n, c) => n + c.temas.length, 0)

/** Texto plano de un tema — para el buscador del índice (y el de Soporte).
 *  Sin las marcas de negrita ni de botón: buscar "publicar tienda" tiene que
 *  matchear aunque en el texto esté escrito [[Publicar tienda]]. */
export function textoPlano(tema: Tema): string {
    const partes: string[] = [tema.titulo]
    for (const b of tema.bloques) {
        if (b.tipo === 'parrafo' || b.tipo === 'nota') partes.push(b.texto)
        else if (b.tipo === 'lista') partes.push(...b.items)
        else if (b.tipo === 'pasos') partes.push(...b.items.map(i => `${i.titulo} ${i.texto}`))
        else if (b.tipo === 'campos') partes.push(b.titulo ?? '', ...b.items.map(i => `${i.label} ${i.texto}`))
        else if (b.tipo === 'estados') partes.push(...b.items.map(i => `${i.label} ${i.texto}`))
    }
    return partes.join(' ').replace(/\*\*|\[\[|\]\]/g, '')
}
