// GENERADO — no editar a mano.
//
// Sale del manual del panel de Tienda (apps/web/src/modules/ventas/panel/manual/contenido.ts),
// de los primeros pasos (tutoriales/copy.ts), de los permisos del menú
// (apps/web/src/layouts/components/permisosDelMenu.ts) y del manual de cada módulo nuevo
// (apps/web/src/modules/<módulo>/manual.ts), que va aparte en `modulos`. Para regenerarlo:
//   cd apps/web && pnpm manual:generar
// apps/web/src/modules/orbi/manual/artefacto.test.ts falla en CI si quedó viejo.

import type { ManualGenerado } from './manual.types';

export const MANUAL_GENERADO: ManualGenerado = {
  "version": "82cd51f8e5251651",
  "temas": [
    {
      "id": "panel-y-tienda",
      "capitulo": "Arranque",
      "titulo": "El panel y tu tienda son dos cosas distintas",
      "texto": "Órbita te da dos pantallas, y conviene tenerlas separadas en la cabeza desde el día uno.\n\n- El panel (acá): Tu trastienda. Entrás con tu usuario y contraseña, y es donde cargás productos, atendés pedidos, respondés mensajes y mirás tus números. No lo ve nadie más que vos y tu equipo.\n- La tienda: Lo que ve tu cliente: la portada, el catálogo, el carrito y el checkout. Vive en tu dirección web y es pública.\n\nTodo lo que tocás en el panel se refleja en la tienda al instante: no hay que publicar cambios uno por uno. Para verla como la ve un cliente, abrí tu avatar arriba a la derecha y tocá \"Ir a la tienda\".\n\nOjo: La única excepción es la primera vez: hasta que no toques \"Publicar tienda\" en el Inicio, tu tienda no está online y nadie te puede comprar."
    },
    {
      "id": "siete-pasos",
      "capitulo": "Arranque",
      "titulo": "Los siete pasos para salir a vender",
      "texto": "Este es el camino corto, en orden. Cada paso tiene su capítulo propio más abajo con el detalle completo.\n\n1. Confirmá tu email: Mi perfil → te mandamos un código de 6 números y lo pegás ahí. Es lo que nos deja devolverte la cuenta si alguna vez perdés el acceso. Tenés 7 días desde que creaste la tienda.\n2. Completá los datos del negocio: Configuración → Negocio: nombre, rubro y dirección. Es lo que ven tus clientes y lo que usa el envío para calcular distancias.\n3. Elegí cómo cobrás: Configuración → Pagos: efectivo, transferencia o Mercado Pago. Conectar Mercado Pago (\"Conectar cuenta\") es opcional, pero conviene si querés que paguen con tarjeta desde la tienda. Son dos minutos y lo podés hacer más adelante.\n4. Armá tus categorías: Productos → Categorías. Con 2 a 6 alcanza. Hacelo ANTES del primer producto, así cada uno nace en su lugar y no queda todo en \"Sin categoría\".\n5. Cargá tu primer producto: Productos → \"Crear producto\": fotos, precio, stock y categoría. Es el paso que hace que la tienda exista.\n6. Definí cómo entregás: Configuración → Envíos: envío a domicilio, retiro en el local, o los dos, con sus costos y zonas.\n7. Publicá la tienda: Inicio → botón \"Publicar tienda\", arriba a la derecha. Ahí recién estás online.\n\nConsejo: La primera vez que entrás al panel te guiamos en tres pasos: crear tu primera categoría, crear tu primer producto y elegir una plantilla en Configuración → Apariencia. Cuando guardás la plantilla, volvés al Inicio: ahí te contamos qué más podés hacer y te mostramos dónde está Orbi para cuando tengas dudas. Si en los dos primeros pasos preferís seguir por tu cuenta, tocá \"Más tarde\": no te lo vuelve a pedir hasta el día siguiente. La plantilla también la podés saltear, con \"Ahora no\".",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "publicar",
      "capitulo": "Arranque",
      "titulo": "Publicar la tienda",
      "texto": "El botón vive arriba a la derecha del Inicio. Mientras diga \"Publicar tienda\", tu tienda está apagada: podés cargar todo tranquilo sin que nadie vea un catálogo a medio armar.\n\nCuando lo tocás, pasa a decir \"✓ Tienda online\" y tu dirección web empieza a responder. Podés seguir editando todo lo que quieras después: publicar no congela nada.\n\nDato: Tu tienda ya tiene su dirección de Órbita desde el primer día y funciona perfecto. Comprar un dominio propio (tunegocio.com) es opcional y se hace desde Configuración → Dominios.",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "menu-lateral",
      "capitulo": "Moverte por el panel",
      "titulo": "El menú de la izquierda",
      "texto": "Es la navegación principal. Cada módulo se despliega y muestra sus sub-secciones — Pedidos, por ejemplo, abre Lista, Historial, Cancelaciones y devoluciones, y Nuevo +.\n\n- Arriba de todo, el selector de espacio: tu negocio y su rubro.\n- Abajo, el buscador del menú: escribís y te muestra pedidos, clientes, productos y secciones que coinciden, sin salir de ahí.\n- El ícono de colapsar, arriba a la derecha del menú, lo achica a una franja de íconos para ganar pantalla.\n- Los puntitos y números al lado de un módulo son cosas que te esperan: mensajes sin leer, por ejemplo.\n\nConsejo: En el celular no hay menú lateral: el panel se maneja como una app, con la barra de abajo (ver El panel en el celular)."
    },
    {
      "id": "barra-superior",
      "capitulo": "Moverte por el panel",
      "titulo": "La barra de arriba",
      "texto": "Te sigue por todo el panel, estés en la pantalla que estés.\n\n- Búsqueda global: Encontrá un pedido por número, un cliente por nombre o email, un producto, o una sección del panel. Escribís y los resultados aparecen en vivo.\n- Campana: Junta lo que pasó mientras no estabas: pedidos nuevos, pagos acreditados, stock crítico, avisos del sistema. El número es lo que falta leer. Qué llega acá y qué llega por mail se elige en Configuración → Notificaciones.\n- Modo oscuro: Un toque y el panel entero cambia de claro a oscuro. Queda guardado en tu cuenta, así que te sigue a cualquier dispositivo.\n- Orbi AI: El asistente, al lado de la búsqueda: el botón con la mascota, que toma la forma de la pantalla en la que estás. Le preguntás por tus números, por un pedido, o cómo se hace algo, y contesta con datos de TU negocio.\n- Tu avatar: El círculo con tus iniciales, a la derecha de todo: tu nombre y tu rol, Mi perfil, \"Ir a la tienda\" para verla como cliente, y Cerrar sesión.\n\nConsejo: En el celular la barra de arriba es más corta: el nombre de tu tienda (o la flecha para volver y el nombre de la pantalla), Orbi, Mensajes y la campana. El modo oscuro, tu perfil y cerrar sesión están en Más."
    },
    {
      "id": "celular",
      "capitulo": "Moverte por el panel",
      "titulo": "El panel en el celular",
      "texto": "En el celular el panel funciona como una app: abajo hay una barra fija con cinco lugares y no hace falta abrir ningún menú.\n\n- Inicio: Lo que tenés que atender hoy, tus números y los últimos pedidos.\n- Productos: Tu catálogo, con el buscador, los filtros y las categorías.\n- Crear: El botón grande del medio. Abre ¿Qué querés crear?: Producto (lo más usado, con una foto, nombre y precio alcanza), \"Venta en mostrador\", \"Pedido manual\", Descuento, Cupón, Categoría e \"Importar Excel\". Cada uno te lleva directo a su formulario.\n- Pedidos: Los pedidos por estado. El número sobre el ícono son los pedidos que esperan que los confirmes.\n- Más: Todo lo demás, agrupado: Ventas (Clientes, Mensajes, Descuentos y cupones, Reportes), Hacé crecer tu tienda (Difusión en Instagram, Avanzado), Tu tienda (Apariencia, Pagos, Envíos, Dominio, Cancelaciones y devoluciones), Tu negocio (Datos del negocio, Contacto, Redes sociales, Equipo, Notificaciones, Registro de actividad) y Cuenta y ayuda (Suscripción, Manual del panel, Soporte). Arriba tiene tu perfil y un buscador; abajo, tus otros espacios, el modo oscuro, \"Ver mi tienda\", cerrar sesión y la zona peligrosa.\n\nAl entrar a una pantalla de adentro (un pedido, un formulario, una opción de Configuración) la barra de abajo se esconde para dejarle lugar a la acción de esa pantalla, y arriba aparece la flecha para volver.\n\nConsejo: Si no encontrás algo, en Más tocá ¿No lo encontrás? y preguntale a Orbi: te lleva a la pantalla."
    },
    {
      "id": "permisos",
      "capitulo": "Moverte por el panel",
      "titulo": "Por qué tu equipo no ve lo mismo que vos",
      "texto": "El panel se adapta al rol de cada persona: nada visible que no se pueda usar. Si invitaste a alguien como Empleado, hay módulos enteros que directamente no le aparecen en el menú.\n\nAsí que si un compañero te dice \"a mí no me figura Descuentos\", no es un error: es su rol. Los roles se manejan en Configuración → Equipo.",
      "destino": {
        "seccion": "configuracion",
        "vista": "equipo",
        "label": "Ir a Equipo"
      }
    },
    {
      "id": "periodo",
      "capitulo": "Inicio",
      "titulo": "Elegir el período",
      "texto": "Arriba de todo hay una tira de botones: Hoy, Semana, Mes y Personalizado. Todo lo que ves abajo — los números, el gráfico, el top, las alertas — responde a ese período.\n\n\"Personalizado\" abre un calendario donde elegís un desde y un hasta a mano. Sirve para mirar una fecha puntual: un fin de semana largo, el día de una promo, el mes pasado completo.\n\nDato: Cada número se compara SIEMPRE contra el período anterior del mismo largo. Si estás mirando 7 días, la flechita verde o roja compara contra los 7 días previos.",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "kpis",
      "capitulo": "Inicio",
      "titulo": "Los cinco números grandes, uno por uno",
      "texto": "Son la fila de tarjetas de arriba. Cada una muestra el valor del período elegido y, abajo, cuánto subió o bajó respecto del anterior.\n\n- Ganancias: Lo que te quedó de lo vendido en el período: ingresos de tus productos − lo que te costaron − las devoluciones ya aprobadas. Ya tiene en cuenta los descuentos que diste y no cuenta el envío. Usa el campo Costo de cada producto (el costo de hoy), así que solo cuenta los productos que tienen el costo cargado: si hay ventas de productos sin costo, abajo del número te avisa qué parte de lo vendido está incluida, y para sumar el resto tenés que cargar el costo en Productos. Puede dar negativo si devolviste más de lo que ganaste.\n- Pedidos: Cuántas compras entraron. Si hay pedidos esperando, abajo del número te avisa cuántos están pendientes.\n- Ticket promedio: Cuánto gasta en promedio cada compra (lo facturado dividido la cantidad de pedidos). Es el número que mirás cuando querés que cada cliente se lleve más: si sube, las promos por monto mínimo o los 2x1 están funcionando.\n- Clientes nuevos: Cuántas personas te compraron por primera vez en el período. Mide si estás llegando a gente nueva o vendiéndole siempre a los mismos.\n- Comisión MP: Cuánto se llevó Mercado Pago de tus cobros en el período. Acá el color está al revés a propósito: que SUBA es malo, así que sube en rojo. Mercado Pago no cobra un porcentaje fijo — varía según el medio de pago y las cuotas —, por eso este número se calcula sobre los cobros reales.",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "alertas",
      "capitulo": "Inicio",
      "titulo": "Alertas: lo que hay que resolver hoy",
      "texto": "Debajo de los números aparece una tira de alertas solo si hay algo que resolver. Si tu negocio está al día, no aparece nada: no es una sección vacía esperándote, es un aviso.\n\n- Pedidos que necesitan tu atención: Compras pendientes: hay que confirmar el pago y moverlas a preparación.\n- Pedidos sin atender +2hs: Entraron hace más de dos horas y siguen sin tocarse. Es la alerta más urgente de todas.\n- Productos con stock crítico: Llegaron al mínimo que definiste en el producto. Te lleva a Productos para reponer.\n- Pagos por confirmar: Transferencias o pagos coordinados que todavía no validaste.\n\nCada alerta tiene su botón \"Ir →\" que te deja parado en la pantalla donde se resuelve. Y si ya las viste todas, \"Limpiar todas\" las saca de la vista hasta que vuelva a pasar algo.",
      "destino": {
        "seccion": "pedidos",
        "label": "Ir a Pedidos"
      }
    },
    {
      "id": "whatsapp-de-orbita",
      "capitulo": "Inicio",
      "titulo": "Manejar la tienda por WhatsApp",
      "texto": "Debajo de las alertas puede aparecer la tarjeta Manejá tu tienda por WhatsApp (la ven el propietario y los administradores). Es una función del plan Avanzado, incluida en los días de prueba: con el plan Base, la tarjeta y el ícono te preguntan si sabías que se puede, te cuentan qué trae y te llevan a Suscripción con \"Ver qué incluye\" o \"Ver plan Avanzado\", y si le escribís igual, Orbi te explica que es del Avanzado (pagar el plan, hablar con una persona y avisar de un error por ese chat andan siempre). No hace falta vincular nada: escribile al WhatsApp de Órbita desde el celular que cargaste en tu tienda y Orbi te reconoce solo. Con \"Abrir el chat\" vas directo a la charla, y desde cualquier pantalla también con el ícono de WhatsApp de la barra de arriba (en el celular, desde Más). Para manejarla desde otro celular (el de un socio, un empleado u otro tuyo, hasta 5) tocá \"Sumar otro número\": te muestra un código de un solo uso que vence a los 15 minutos, lo mandás desde ese celular con \"Abrir WhatsApp\" (o \"Copiar mensaje\" y lo pegás) y en unos segundos queda sumado.\n\n- Cargar un producto: Le mandás una foto y Orbi te propone el nombre, la categoría y la descripción; vos le decís el precio y cuántos tenés. Si ya sabés cómo lo querés, escribilo con la foto (\"remera lisa, 15 mil, tengo 4\"): lo que decís vos vale más que lo que vio. Te muestra el resumen con \"Publicar\", \"Guardar borrador\" y \"Cambiar\". También entran talles y colores (hasta 2 opciones, con stock, precio y costo de cada combinación), el costo, un precio anterior y la ficha técnica: el resumen te ofrece lo que falta, sin obligarte.\n- Varios productos por foto: Le mandás hasta 10 fotos juntas, una por producto. Orbi te pregunta si son del mismo producto o uno por foto, te pasa la lista numerada con lo que reconoció y le contestás los precios (\"1: 25 mil, tengo 3\"). Antes de crearlos te muestra todo. Si venís cargando de a uno, te avisa una vez que se puede así; si preferís seguir de a uno, no insiste.\n- Imagen para publicar: Solo si se lo pedís (\"haceme una imagen para publicar con el precio\", \"ponele fondo de madera\"): Orbi cambia el fondo, saca la mano que sostiene el producto y te manda la imagen con el nombre, el precio y la dirección de tu tienda. La podés usar en tu tienda (sin el precio escrito), pedir otra o sacarle el precio. Como la inteligencia artificial vuelve a dibujar el producto, mirala bien antes de publicarla. Hasta 10 por día. Si no la pedís, tu foto queda como la mandaste.\n- Fotos: Si con la foto escribís el color (\"la roja\") o \"principal\", Orbi la pone donde va; si no, te pregunta. Para cambiar o sumar fotos de un producto que ya está cargado, mandalas con el nombre del producto (\"fotos nuevas de la remera lisa\"): te muestra qué va a hacer con \"Confirmar\" y \"Cancelar\".\n- Cambiar lo que ya existe: Precio, stock, descripción, publicar u ocultar un producto (también de un talle o color puntual), borrarlo o sacarle una foto; cambiar los precios de muchos productos a la vez (por porcentaje, multiplicando, sumando un monto o poniendo un precio fijo, con redondeo), de una categoría, de varios productos o de todo; crear descuentos y cupones, pausarlos o activarlos, y cambiar el estado de un pedido. Cada cambio te llega con \"Confirmar\" y \"Cancelar\": nada se hace sin que lo toques.\n- Consultar: Ventas de hoy o del mes, lo más vendido, pedidos pendientes y clientes, con los mismos números que el panel.\n- Importar muchos productos: Le mandás el Excel de la plantilla de Productos → Importar (o un .csv), o pegás las filas copiadas de la planilla. Te muestra cuántos productos leyó y los errores, y los crea al tocar \"Importar\". Hasta 300 por vez.\n\nOrbi actúa con los permisos de quien generó el código (desde el celular de la tienda, con los del propietario): si a ese usuario le falta un permiso (por ejemplo, gestionar descuentos), por WhatsApp tampoco lo puede hacer. Si tenés más de una tienda vinculada al mismo número, escribí \"cambiar de tienda\" para elegir cuál manejás. Lo que no se puede por WhatsApp (el diseño de la tienda, el equipo, los cobros) te lo dice y te indica en qué parte del panel se hace.\n\nPor ese mismo chat podés pagar el plan: escribí \"quiero pagar\" y Orbi te manda un link para elegir Base o Avanzado y pagar con Mercado Pago, sin entrar al panel. Y si encontrás un error o tenés una idea para mejorar Órbita, contáselo a Orbi ahí mismo: queda anotado para el equipo de Órbita con un número de consulta.",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "grafico-semana",
      "capitulo": "Inicio",
      "titulo": "Ventas de la semana",
      "texto": "El gráfico de línea del medio: cuánto vendiste cada día. Sirve para ver tu ritmo real — qué días tirás y qué días se te muere el negocio — y para decidir cuándo conviene lanzar una promo.\n\nEl ícono de expandir, arriba a la derecha de la tarjeta, lo abre grande en una ventana aparte.",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "top",
      "capitulo": "Inicio",
      "titulo": "Top: productos, categorías y canal",
      "texto": "Al lado del gráfico hay una tarjeta con tres pestañas.\n\n- Productos: Lo más vendido del período, con su barra de participación. Lo que aparece acá es lo que conviene tener siempre con stock y destacado en la portada.\n- Categorías: Lo mismo pero agrupado por categoría: te dice qué rubro tuyo tracciona de verdad.\n- Canal: Una torta que separa las ventas que entraron solas por la tienda online de las que cargaste vos a mano (mostrador, WhatsApp). Es la forma de medir cuánto te está aportando la tienda además de lo de siempre.\n\nDato: Si el período elegido no tuvo ventas, cada pestaña te lo dice en vez de mostrar un gráfico vacío.",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "metricas-avanzadas",
      "capitulo": "Inicio",
      "titulo": "Métricas avanzadas: ganancia, conversión y cuándo te compran",
      "texto": "Debajo del gráfico y el top hay una barra \"Métricas avanzadas\". Está cerrada: tocala y se despliega (queda abierta la próxima vez que entres). Se calcula con el mismo período que elegiste arriba y cada número se compara contra el período anterior.\n\nCada métrica tiene un ícono de exclamación: pasale el mouse por encima (o tocalo en el celular) y te explica qué mide, cómo se calcula y qué NO incluye.\n\n- Ganancia estimada: Lo que te queda de lo vendido después de restar lo que te costó la mercadería: ingresos de productos menos costo. Ya considera los descuentos y cupones, pero no resta envíos, comisiones de cobro, devoluciones ni gastos fijos. Usa el costo actual de cada producto y solo cuenta los que tienen el costo cargado.\n- Margen: Qué parte de lo que cobrás por tus productos es ganancia: ganancia estimada dividida por los ingresos.\n- Ganancia potencial del stock: Lo que ganarías si vendieras hoy todo el stock a los precios actuales. Es la misma «Ganancia estimada» que ves en Productos y no depende del período.\n- Conversión: De cada 100 visitas a la tienda, cuántas terminaron en un pedido. No cuenta los pedidos cargados a mano.\n- Cancelación: Qué porcentaje de los pedidos terminó cancelado. Acá que SUBA es malo.\n- Clientes que vuelven: De los que compraron en el período, cuántos ya te habían comprado antes.\n- Unidades por pedido: Cuántos productos lleva en promedio cada pedido.\n- Devoluciones: La plata devuelta en el período por devoluciones aprobadas y qué porcentaje es de las ventas.\n- Descuentos otorgados: El total de descuentos y cupones aplicados en los pedidos del período.\n\nAbajo hay cuatro gráficos: ventas y ganancia (por hora, por día o por semana según el largo del período), cuándo te compran (por hora del día o por día de la semana), clientes nuevos contra los que vuelven, y la rentabilidad de cada categoría.\n\nAl final de la barra aparece «Cómo te encuentran en Google»: cuánta gente llegó a tu tienda desde una búsqueda de Google en el período elegido, comparado con el período anterior.\n\n- Visitas desde Google: Cuántas veces alguien tocó el resultado de tu tienda en una búsqueda de Google y entró.\n- Veces que apareciste: Cuántas veces tu tienda se mostró en los resultados de una búsqueda, aunque la persona no la tocara.\n- Clics sobre apariciones: De cada 100 veces que apareciste, cuántas te tocaron. Si es alto, el título y la descripción de tu tienda convencen.\n- Posición media: En qué lugar aparecés en promedio en los resultados: el 1 es el primero y el 10 cierra la primera página. Acá menos es mejor.\n- Qué buscan para llegar a vos: Las palabras que escribió la gente cuando apareció tu tienda. Google oculta las búsquedas poco frecuentes, por eso la lista puede ser corta.\n- Páginas que más aparecen: Las páginas de tu tienda que más mostró Google y cuántas visitas trajo cada una.\n\nDato: Google publica estos datos con 2 o 3 días de demora, y una tienda nueva puede tardar semanas en aparecer. Si tenés dominio propio y dice que se está conectando, suele quedar listo en un día. No hay nada que configurar: la conexión con Google es automática.\n\nConsejo: Para aparecer más en Google ayuda tener una descripción en cada producto, buenas fotos, y completar la descripción del pie de página de tu tienda: es lo primero que Google muestra de tu portada.\n\nConsejo: Si la ganancia sale \"—\" o dice que se calculó sobre una parte de lo vendido, es porque faltan productos con el costo cargado. Se carga al crear o editar el producto, en el campo Costo.",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "actividad",
      "capitulo": "Inicio",
      "titulo": "Actividad reciente",
      "texto": "La lista de abajo: los últimos pedidos, con número, cliente, qué compró, monto y estado. Clickeás cualquier fila y caés directo en el detalle de ese pedido.\n\n\"Ver todos →\" te lleva a la lista completa de Pedidos.",
      "destino": {
        "seccion": "pedidos",
        "label": "Ir a Pedidos"
      }
    },
    {
      "id": "estados",
      "capitulo": "Pedidos",
      "titulo": "Los estados y sus pestañas",
      "texto": "Arriba de la lista hay siete pestañas con el contador real de cada una. Un pedido va avanzando de una a la otra a medida que pasa de verdad, y eso es lo que ve tu cliente en su cuenta.\n\n- Pendientes: Entró la compra pero todavía no confirmaste el pago. Acá es donde empieza tu trabajo.\n- Confirmados: El pago está y el pedido es tuyo para preparar.\n- En prep.: Lo estás armando.\n- Enviados: Salió para el cliente.\n- Entregados: Llegó. El ciclo se cerró. Las ventas de mostrador ya cobradas entran directo acá.\n- Cancelados: No se concretó. Quedan registrados, no desaparecen.\n\nDato: El stock se descuenta recién cuando confirmás el pedido, tanto con envío como con retiro en el local. Mientras está pendiente no se reserva nada: si alguien deja un pedido enorme o de broma, tus productos siguen a la venta. Lo cancelás y listo. Los pagados con Mercado Pago se confirman solos al acreditarse el pago.\n\nDato: Un pedido con retiro en el local no pasa por En preparación ni Enviado: va de Pendiente a Confirmado y, cuando el cliente lo pasa a buscar, lo marcás como Retirado (botón Marcar como retirado). Queda en la pestaña Entregados.\n\nConsejo: En el celular las pestañas se convierten en una tira de chips que se desliza con el dedo.",
      "destino": {
        "seccion": "pedidos",
        "label": "Ir a Pedidos"
      }
    },
    {
      "id": "detalle-pedido",
      "capitulo": "Pedidos",
      "titulo": "Abrir un pedido",
      "texto": "Clickeás la fila y se abre el detalle: los productos con sus cantidades, el total, los datos del cliente, cómo pagó y cómo lo recibe.\n\nDesde ahí lo movés al estado que corresponde. Cada cambio queda registrado y, según lo que hayas configurado en Notificaciones, dispara el aviso al cliente.\n\nSacar un pedido de la lista: en cada fila hay un ícono de papelera (\"Eliminar\") y, si tildás varios pedidos, aparece \"Eliminar\" en la barra de arriba. Te pide confirmación y el pedido deja de verse en la lista y en los reportes. No se borra de forma definitiva (queda guardado y registrado), pero tampoco se devuelve el stock ni se anula ningún cobro: es para ordenar la pantalla, por ejemplo para limpiar pedidos de prueba. Si ya lo habías confirmado y querés que vuelva el stock, cancelalo antes de eliminarlo.\n\nDato: Si el pago fue con Mercado Pago, en el detalle ves la comisión que se llevó esa venta puntual. Ese mismo número, sumado por período, es el KPI \"Comisión MP\" del Inicio.",
      "destino": {
        "seccion": "pedidos",
        "label": "Ir a Pedidos"
      }
    },
    {
      "id": "nuevo-pedido",
      "capitulo": "Pedidos",
      "titulo": "Cargar una venta a mano",
      "texto": "El botón \"Nuevo pedido\" sirve para todo lo que vendés por fuera de la tienda: mostrador, WhatsApp, Instagram, un pedido por teléfono.\n\n1. Buscá los productos: Escribís en el buscador, elegís y ponés cantidades. Para achicar el catálogo podés filtrar por categoría y por estado (publicados, borradores o sin stock); con \"Limpiar\" volvés a verlos todos. Usa tu catálogo real, así que descuenta stock igual que una venta online.\n2. Cargá el cliente, o no: Arriba del cliente elegís \"Venta y cliente\" o \"Solo la venta\". Con Solo la venta no cargás a nadie: la venta queda a nombre de \"Consumidor final\", no se guarda en Clientes ni se le avisa a nadie (la pantalla recuerda tu última elección). Con Venta y cliente, si ya existe lo encontrás en el buscador; si no, tocás \"Cargar un comprador a mano\" y escribís su nombre, y si querés su email: con el email queda guardado en tu lista de Clientes y le llega el detalle.\n3. Elegí cómo se cobró y cerrá la venta: Y el pedido entra a tus números como cualquier otro.\n\nConsejo: Cargar las ventas de mostrador acá es lo que hace que el Inicio te muestre tu negocio COMPLETO y no solo la parte online. También es lo que alimenta la pestaña \"Canal\" del top.",
      "destino": {
        "seccion": "pedidos",
        "vista": "nuevo",
        "label": "Crear un pedido"
      }
    },
    {
      "id": "lote-exportar",
      "capitulo": "Pedidos",
      "titulo": "Trabajar en lote y exportar",
      "texto": "- Tildá varios pedidos de la lista y confirmalos de una: si te entraron diez transferencias juntas, no hay que abrir diez pantallas.\n- El filtro por fecha y la búsqueda achican la lista antes de operar.\n- Exportar a CSV baja lo que estás viendo, con los filtros aplicados. Se abre en Excel o Google Sheets: sirve para la contadora, para cruzar con tu caja, o para guardarte un cierre de mes.",
      "destino": {
        "seccion": "pedidos",
        "label": "Ir a Pedidos"
      }
    },
    {
      "id": "historial",
      "capitulo": "Pedidos",
      "titulo": "Historial",
      "pista": "los pedidos viejos: ya cerrados, entregados o cancelados",
      "texto": "La lista viva muestra lo que está en juego. El Historial es el archivo completo: todo lo que pasó, con su fecha y su estado final, para consultar hacia atrás sin que te estorbe en el día a día.",
      "destino": {
        "seccion": "pedidos",
        "vista": "historial",
        "label": "Ver el historial"
      }
    },
    {
      "id": "postventa",
      "capitulo": "Pedidos",
      "titulo": "Cancelaciones, devoluciones y notas de crédito",
      "texto": "Viven en la sub-sección Cancelaciones y devoluciones de este mismo módulo, cada una con sus pestañas por estado.\n\n- Cancelaciones: Cuando un cliente pide cancelar un pedido que ya estaba confirmado. Vos aprobás o rechazás.\n- Devoluciones: Cuando ya recibió el producto y quiere devolverlo. Mismo circuito: entra el pedido, lo revisás, lo resolvés.\n- Notas de crédito: Si en vez de devolver la plata preferís dejarle saldo a favor para su próxima compra, se emite una nota de crédito y el cliente la usa en el checkout.\n\nOjo: Qué puede pedir tu cliente y con qué tipo de reembolso lo definís vos en Configuración → Cancelaciones y devoluciones. Aprobar cada caso puntual sigue siendo decisión tuya, siempre.\n\nLas devoluciones aprobadas se le restan al KPI Ganancias del Inicio: por eso esa tarjeta dice \"neta de costos y devoluciones\".",
      "destino": {
        "seccion": "pedidos",
        "vista": "devoluciones",
        "label": "Ver devoluciones"
      }
    },
    {
      "id": "lista-clientes",
      "capitulo": "Clientes",
      "titulo": "La lista y lo que dice de cada uno",
      "texto": "Acá no hay que cargar nada: la base se llena sola con cada venta, sea de la tienda o cargada a mano. Por cada persona vas a ver:\n\n- Pedidos: Cuántas veces te compró. Distingue de un vistazo al que vino una vez del que ya es cliente.\n- Total gastado: Cuánta plata dejó en tu negocio desde el día uno.\n- Ticket promedio: Cuánto gasta por compra. El que compra seguido pero poco necesita otra promo que el que compra una vez y fuerte.\n- Última compra: Cuándo fue la última vez. Es tu lista de \"a quién hay que despertar\".\n\nLa flechita de cada fila despliega sus últimos pedidos sin salir de la lista, y desde ahí entrás a \"Ver perfil completo →\".\n\nDato: Quien solo te escribe por WhatsApp o Instagram no aparece en Clientes ni suma a los números del negocio: sus chats viven en la bandeja de mensajes. Pasa a ser cliente cuando te compra.",
      "destino": {
        "seccion": "clientes",
        "label": "Ir a Clientes"
      }
    },
    {
      "id": "escribirles",
      "capitulo": "Clientes",
      "titulo": "Escribirles por email",
      "texto": "- El sobre de cada fila: Le escribe a esa persona sola.\n- Email masivo: Le escribe a toda la lista que estés viendo, con los filtros aplicados. Ahí está la gracia: filtrás primero (por ejemplo, los que no compran hace tiempo) y después escribís, en vez de mandarle lo mismo a todos.\n\nConsejo: Combinalo con un cupón: creás el cupón, filtrás la lista, y les mandás el código en el mismo mail. Eso se mide después en Descuentos → Rendimiento.",
      "destino": {
        "seccion": "clientes",
        "label": "Ir a Clientes"
      }
    },
    {
      "id": "exportar-clientes",
      "capitulo": "Clientes",
      "titulo": "Exportar la base",
      "texto": "\"Exportar\" baja toda tu base en CSV, con los datos de contacto. Es tuya: la abrís en Excel, la subís a una herramienta de mailing, la guardás de respaldo.\n\nOjo: Son datos personales de gente real. Tratá el archivo con el mismo cuidado que tratarías una agenda de clientes en papel.",
      "destino": {
        "seccion": "clientes",
        "label": "Ir a Clientes"
      }
    },
    {
      "id": "numeros-catalogo",
      "capitulo": "Productos",
      "titulo": "Los seis números de arriba",
      "texto": "- Total: Cuántos productos tenés cargados, publicados o no.\n- Publicados: Los que tu cliente ve en la tienda ahora mismo.\n- Sin stock: Se quedaron en cero. Es tu lista de reposición.\n- No publicados: Todo lo que NO está publicado: los borradores de verdad más los que se quedaron sin stock.\n- Valor de inventario: Cuánta plata tenés invertida en la mercadería que hay en stock: el costo de cada producto por sus unidades disponibles. Solo suma los productos que tienen el costo cargado.\n- Ganancia estimada: Lo que ganarías si vendieras todo el stock que tenés hoy a los precios actuales: el precio de venta menos el costo de cada producto, por sus unidades disponibles. Es una estimación (no descuenta envíos, comisiones ni descuentos) y solo cuenta los productos con stock que tienen el costo cargado; si hay productos sin costo, el ícono de exclamación te avisa cuántos.",
      "destino": {
        "seccion": "catalogo",
        "label": "Ir a Productos"
      }
    },
    {
      "id": "crear-producto",
      "capitulo": "Productos",
      "titulo": "Crear un producto",
      "texto": "El botón \"Crear producto\" abre el alta. Lo importante, en orden:\n\n1. Nombre: Cómo lo busca tu cliente, no cómo lo llamás vos internamente.\n2. Fotos: Lo que más vende. La primera es la que se ve en el catálogo; el resto, al abrir el producto.\n3. Precio: El que ve el cliente.\n4. Stock: Cuántas unidades tenés. Se descuenta solo con cada venta, incluidas las que cargás a mano.\n5. Categoría: Dónde vive dentro de tu catálogo.\n6. Publicado o borrador: Borrador lo deja invisible hasta que esté listo.\n\nMientras cargás, la vista previa muestra cómo queda el producto en tu tienda. En el celular está oculta: tocá \"Ver vista previa\" (arriba del formulario) para abrirla.\n\nConsejo: Escribí el nombre y tocá \"Redactar con Orbi\": te escribe la descripción y te sugiere categoría y etiquetas al toque. Después la editás si querés — es un punto de partida, no una imposición.",
      "destino": {
        "seccion": "catalogo",
        "vista": "nuevo",
        "label": "Crear un producto"
      }
    },
    {
      "id": "importar-excel",
      "capitulo": "Productos",
      "titulo": "Importar muchos productos desde Excel",
      "texto": "Si tenés que cargar decenas o cientos de productos, no hace falta ir uno por uno. En Productos, el botón \"Importar Excel\" abre un asistente de cuatro pasos: Archivo, Revisión, Importar y Fotos.\n\n1. Descargá la plantilla: Con \"Descargar plantilla\" bajás un Excel con las columnas que espera el sistema (las mismas de \"Crear producto\"), tus categorías como lista desplegable y cuatro filas de ejemplo en gris que no se importan.\n2. Completala: Una fila por producto: nombre, categoría, precio, costo, stock, descripción y estado. Si tiene variantes, escribís el nombre de la variante (por ejemplo Color) y sus valores separados por coma (Rojo, Azul, Negro); con dos variantes se arman solas todas las combinaciones. El SKU se genera solo.\n3. Subila y revisá: Arrastrás o elegís el archivo y ves la revisión: qué se va a crear, qué categorías nuevas aparecen y, si hay errores, en qué fila y columna están. Con errores no se importa nada: los corregís en el Excel y lo volvés a subir con \"Subir otro archivo\".\n4. Importá y sumá fotos: Al confirmar se crean las categorías que faltaban y los productos. Al final podés ir cargando las fotos de cada uno sin salir del asistente, o tocar \"Seguir después\" y hacerlo desde cada producto.\n5. Usá las fotos sugeridas: Con el paquete Avanzado, en el paso Fotos cada producto sin fotos trae una foto sugerida de la web, buscada por su nombre y su categoría. Con \"Usar esta foto\" queda guardada en tu tienda como una foto más; con \"Ver otras\" elegís entre otras opciones, y con \"Descartar\" la sacás y subís la tuya. Para ir más rápido, \"Usar las sugeridas de esta página\" guarda de una vez la sugerida de todos los productos de la página que todavía no tienen fotos.\n\nDato: Las fotos sugeridas se buscan por nombre, así que alguna puede no ser la del producto: revisalas antes de publicar. Nada se guarda hasta que tocás usar. Cada tienda tiene hasta 300 búsquedas de fotos por día; si se terminan, al día siguiente se renuevan y mientras tanto podés subir las tuyas.\n\nDato: Si dejás el Estado vacío, el producto queda en Borrador: así podés importar todo, ponerle fotos y publicarlo cuando esté listo. Para que un producto salga Publicado tiene que tener stock.\n\nConsejo: Si un nombre se repite en el archivo, el asistente lo marca como error: si son variantes del mismo producto, van en una sola fila con los valores separados por coma.",
      "destino": {
        "seccion": "catalogo",
        "label": "Ir a Productos"
      }
    },
    {
      "id": "ficha-tecnica",
      "capitulo": "Productos",
      "titulo": "Ficha técnica: las características del producto",
      "texto": "Al cargar o editar un producto hay un interruptor \"Especificaciones técnicas\", apagado por defecto. Sirve para lo que se compra mirando datos — tecnología, electrodomésticos, herramientas — y necesita ver \"RAM: 8GB\", \"Pantalla: 6.5\"\" antes de decidir.\n\nCada fila es un par etiqueta / valor (por ejemplo \"Procesador\" → \"Snapdragon 665\"). Se van agregando con \"Agregar especificación\", en el orden en que querés que aparezcan.\n\nEn la tienda se ven en una sección propia, \"Características\", debajo de los botones de compra y a todo el ancho: completas y en dos columnas, sin importar cuántas cargues.\n\nConsejo: Si no cargás ninguna, la sección de Características directamente no aparece en la tienda: no hay nada genérico que rellenar de más.",
      "destino": {
        "seccion": "catalogo",
        "label": "Ir a Productos"
      }
    },
    {
      "id": "variantes",
      "capitulo": "Productos",
      "titulo": "Variantes y stock",
      "texto": "Si el mismo producto viene en talles o colores, se cargan como variantes: es un solo producto en la tienda, con sus opciones adentro, y cada variante lleva su propio stock.\n\nCuando tocás un talle o color, su combinación arranca con 1 de stock (si lo cargás es porque tenés al menos uno): si tenés más, lo corregís. En una vidriera digital arranca vacío.\n\nCada combinación puede tener su propio precio y su propio costo: por ejemplo, si repusiste un talle y esta vez te salió más caro. Todas arrancan con el precio y el costo de arriba; cambiás solo la que sea distinta. El costo vacío usa el de arriba. Con dos variantes (por ejemplo Talle y Color) la tabla arranca en Solo stock: para ver el precio y el costo de cada una, elegí Precio, costo y stock. El costo de cada combinación es el que usan el margen, la ganancia y el valor de inventario.\n\nEl orden de los valores (S, M, L…) es el que ven tus clientes en la tienda. Para cambiarlo no hace falta borrar y volver a cargar: arrastrá cada valor a su lugar (en el celular, mantenelo apretado un instante y movelo). Con el teclado, usá las flechas izquierda y derecha.\n\nTambién podés definir un stock mínimo: cuando un producto baja de ahí, dispara la alerta de \"stock crítico\" en el Inicio y, si lo activaste, el aviso por la campana o por mail.\n\nSi tu tienda es una vidriera digital (sin carrito ni compra online), el stock es opcional: si lo dejás vacío, la ficha del producto no muestra unidades, ni \"Sin stock\", ni \"Últimas unidades\", y el producto se puede publicar igual. Si escribís una cantidad, se ve en la ficha. Es lo mismo en la importación por Excel (celda de stock vacía) y en la edición rápida de stock.\n\nSi vendés productos que se hacen por pedido (no tienen stock), tildá Se hace por pedido al lado del stock del producto. El stock se desactiva y el producto se muestra en tu tienda igual, pero no se puede comprar ni agregar al carrito: en la ficha el cliente solo ve el botón de Consultar por WhatsApp. Esos productos no entran en las alertas de stock crítico ni en el inventario. Si más adelante querés venderlo con stock normal, destildá la casilla y cargá el stock.",
      "destino": {
        "seccion": "catalogo",
        "label": "Ir a Productos"
      }
    },
    {
      "id": "stock-rapido",
      "capitulo": "Productos",
      "titulo": "Editar el stock rápido, sin abrir el producto",
      "texto": "En la lista de Productos (grilla, tabla o las cards del celular), el número de stock tiene un subrayado punteado: es clickeable. Tocalo y se abre una ventana chica para actualizarlo ahí mismo, sin entrar al editor completo.\n\nSi el producto tiene variantes, la ventana lista cada una con su propio campo — no hay un stock único para pisar, cada combinación mantiene el suyo.\n\nDato: El cambio queda guardado igual que si lo hubieras editado desde el producto completo: afecta al mismo stock que ven el Inicio, los Reportes y la tienda.",
      "destino": {
        "seccion": "catalogo",
        "label": "Ir a Productos"
      }
    },
    {
      "id": "estados-producto",
      "capitulo": "Productos",
      "titulo": "En qué estado está cada producto",
      "texto": "- Publicado: Visible y comprable en tu tienda.\n- Borrador: Cargado pero invisible. Para lo que estás preparando.\n- Sin stock: Se quedó en cero. Pesa más que \"publicado\": aunque esté publicado, si no hay stock el cliente no lo puede comprar.\n\nLos filtros de arriba de la lista te dejan ver solo uno de estos grupos, buscar por nombre y ordenar la lista.",
      "destino": {
        "seccion": "catalogo",
        "label": "Ir a Productos"
      }
    },
    {
      "id": "categorias",
      "capitulo": "Productos",
      "titulo": "Categorías",
      "texto": "Es el árbol con el que tu cliente navega la tienda. Se arman con \"Nueva categoría\", admiten subcategorías, y cada una lleva su ícono y su color.\n\nConsejo: Menos es más: 2 a 6 categorías bien pensadas se navegan mejor que veinte. Siempre podés abrir subcategorías después, cuando el catálogo crezca.",
      "destino": {
        "seccion": "categorias",
        "label": "Ir a Categorías"
      }
    },
    {
      "id": "exportar-catalogo",
      "capitulo": "Productos",
      "titulo": "Exportar el catálogo",
      "texto": "\"Exportar Excel\" baja el catálogo en .xlsx, con una fila por cada variante (cada talle, color o tamaño con su precio). Si filtraste la lista, baja solo lo filtrado. Sirve para revisar precios en planilla, pasarle la lista a alguien, tener un respaldo o cambiar los precios de todo junto.",
      "destino": {
        "seccion": "catalogo",
        "label": "Ir a Productos"
      }
    },
    {
      "id": "actualizar-precios",
      "capitulo": "Productos",
      "titulo": "Cambiar muchos precios a la vez",
      "texto": "Para actualizar los precios de todo el catálogo juntos (por ejemplo, cuando cambia la cotización), no hace falta entrar producto por producto. En Productos, tocá \"Actualizar precios\".\n\n1. Bajá el Excel: Tocá \"Descargar Excel\": trae tus productos con una fila por variante.\n2. Cambiá los precios: En el Excel cambiá solo la columna Precio. La columna Código no se toca: es la que dice qué producto es.\n3. Subilo: Volvé a \"Actualizar precios\" y tocá \"Subir Excel con precios nuevos\".\n4. Revisá y guardá: Antes de guardar se ve la lista de cambios. Arriba aparecen los precios que se duplican o caen a la mitad, por si se coló un cero de más o de menos. Al guardar, los precios nuevos ya se ven en la tienda.\n\nDato: Solo cambia precios. El stock del Excel no se toca: es el de cuando lo bajaste, y si entre medio vendiste algo, pisarlo deshacería esas ventas. El stock se ajusta desde Inventario.",
      "destino": {
        "seccion": "catalogo",
        "label": "Ir a Productos"
      }
    },
    {
      "id": "bandeja",
      "capitulo": "Mensajes",
      "titulo": "La bandeja",
      "texto": "Tus clientes te escriben desde la tienda y todo cae acá. A la izquierda la lista de conversaciones, con los no leídos marcados; a la derecha, el chat abierto.\n\nCuando hay algo sin leer, aparece un punto rojo en Mensajes en el menú de la izquierda: no hace falta entrar a chequear.\n\nArriba hay dos opciones y al elegir una cambia la bandeja de abajo; las dos bandejas no se mezclan. Al entrar a Mensajes se abre WhatsApp, que es la principal (si WhatsApp todavía no está disponible para tu negocio, se abre Mensajes locales). Mientras no lo conectaste, ahí ves un video de cómo funciona y, al lado, cómo conectarlo. Mensajes locales son los mensajes del sistema: lo que te escriben tus clientes desde el chat de tu tienda online (el cliente los ve y recibe tus respuestas en su perfil de la tienda). WhatsApp son los chats de tu número de WhatsApp Business, con el mismo aspecto que WhatsApp Web: lista de chats con buscador y filtros (Todos, No leídos, Archivados) a la izquierda, y el chat con sus burbujas, tildes y barra para escribir a la derecha. Si una persona te escribe por los dos canales, aparece en las dos bandejas, y en cada una se ve solo lo de ese canal; lo pendiente de una no se apaga al abrir la otra.\n\nPara usar WhatsApp, elegí WhatsApp y tocá \"Conectar cuenta de WhatsApp Business\". Se abre una ventana de Meta (la empresa dueña de WhatsApp): iniciás sesión con Facebook, conectás el número de tu app WhatsApp Business (escaneás con el celular el código QR que muestra la ventana, así que conviene hacerlo desde la computadora) y elegís si querés traer el historial de tus chats. Al terminar, la ventana se cierra sola y tus chats aparecen en la pantalla. Tu app WhatsApp Business del celular sigue funcionando igual: lo que escribas ahí también se ve en Órbita, y lo que respondas desde Órbita le llega a tu cliente. Hace falta una cuenta de Facebook con acceso a tu negocio y la app WhatsApp Business actualizada (el WhatsApp personal no sirve). Si el navegador bloquea la ventana, permitila para esta página.\n\nEn WhatsApp se pueden mandar y ver fotos. Las fotos que te mandan tus clientes (o que mandás vos desde el celular) se ven dentro del chat y, tocándolas, se abren en grande. Para mandar una, usá el botón de la imagen al lado del campo de escribir: elegís una foto JPG, PNG o WebP de hasta 10 MB, se ve una vista previa y lo que escribas abajo va de pie de foto. Los audios, los videos y los documentos no se pueden ver ni mandar desde Órbita: aparecen como una etiqueta en el chat (por ejemplo, Audio) y los abrís desde la app del celular.\n\nOrbi en WhatsApp (función del paquete Avanzado): Orbi puede atender a tus clientes por vos. Les cuenta qué productos tenés, precios, ofertas, cupones y promos 2x1 o 3x2 vigentes, talles y stock, formas de pago, envíos, retiro, cambios y en qué estado está su pedido, siempre con los datos reales de tu tienda; no inventa, no promete descuentos ni toma pedidos por el chat (para comprar les manda el link) y nunca comparte datos bancarios ni de otros clientes. Ante un reclamo, un problema de pago o cualquier duda, te pasa el chat y deja de contestar. Para configurarlo, abrí los tres puntitos de la lista de chats y elegí \"Orbi en WhatsApp\" (también aparece como botón en la pantalla de inicio del chat): ahí lo prendés con el interruptor general, elegís si atiende solo los chats que vos actives (lo recomendado) o todos, le dejás indicaciones (tono, promociones del mes) y ves cuánto llevás gastado del cupo del mes, con la posibilidad de ponerte un tope propio más bajo. Si el cupo se agota, Orbi se calla y te lo avisa en los chats.\n\nEn Orbi en WhatsApp elegís cómo atiende Orbi: Conversación (contesta todo con inteligencia artificial), Menú y conversación (cuando alguien escribe por primera vez, o saluda, le manda un saludo con un menú de opciones —catálogo, pedidos, promos, envíos y pagos, horarios, hablar con alguien— y después conversa con IA) o Solo menú (contesta únicamente con el menú y respuestas fijas armadas con los datos de tu tienda: no usa IA, así que no gasta cupo y sigue funcionando aunque se agote). El menú se manda como Lista (un botón que abre hasta 10 opciones) o como Botones (hasta 3 a la vista). Podés cambiar el saludo, apagar, renombrar y reordenar las opciones, y sumar las tuyas con \"Agregar una opción propia\" (por ejemplo Mayoristas), con el texto fijo que contesta Orbi. Mientras escribís ves una vista previa de cómo le llega al cliente, y los cambios del menú se guardan con \"Guardar cambios\". Si WhatsApp no deja mostrar el menú con botones, Orbi lo manda igual como una lista numerada y el cliente responde con el número.\n\nOrbi puede tomar pedidos: con el interruptor \"Orbi puede tomar pedidos\" (en Conversación y en Menú y conversación; en Solo menú no) Orbi, cuando un cliente quiere comprar, averigua qué productos, cuántos y con qué talle o color, y arma el pedido con los precios y el stock reales de tu tienda. Le muestra un resumen con los botones Confirmar pedido y Cambiar (o responde \"sí\" / \"cambiar\"); recién cuando confirma se crea el pedido, que queda pendiente con \"Coordinar por WhatsApp\" como medio de pago, y el chat queda marcado para que lo cierres vos. Orbi nunca cobra, no pide datos de pago ni dirección: el pago y la entrega los coordina tu equipo por el mismo chat. Necesita que tu tienda venda online y tenga activado \"Coordinar por WhatsApp\" en Configuración → Pagos; podés poner un tope de unidades y de monto por pedido (si alguien pide más, Orbi no arma el pedido y te pasa el chat). El pedido aparece en Pedidos como cualquier otro, con una nota que dice que lo tomó Orbi.\n\nFotos de productos: cuando un cliente pide ver un producto, o cuando ayuda a decidir, Orbi le manda la foto del producto con su nombre (hasta 3 fotos por respuesta; si pide un color puntual, manda la foto de ese color si la cargaste). Usa las fotos que ya tenés en el catálogo, no hay que configurar nada y no tiene costo de IA. Cada foto cuenta como un mensaje más de WhatsApp y aparece en el chat marcada como de Orbi.\n\nCargar productos desde tu WhatsApp: al final de esta pantalla vinculás tus otros números de WhatsApp (hasta 5: tu celular personal, el de un socio o el de un empleado) para escribirle al WhatsApp del negocio y cargar productos. Hace falta otro número además del del negocio, porque WhatsApp no deja que un número se escriba a sí mismo; si tenés uno solo, cargá los productos con el formulario de Productos. Para vincular uno tocá \"Vincular un número\": te muestra un código de un solo uso (vence a los 15 minutos) y lo mandás por WhatsApp, desde el número que querés vincular, al WhatsApp del negocio; en unos segundos aparece en la lista. Con \"Quitar\" lo desvinculás. Lo que escribe uno de esos números no se mezcla con tus clientes: no aparece en Mensajes y Orbi no lo atiende como a un cliente. Cómo se carga un producto: desde un número vinculado le mandás al WhatsApp del negocio las fotos (hasta 10) y un mensaje, por ejemplo \"zapatillas Nike 45 mil, calzado, tengo 3\". Orbi arma el producto, te pregunta lo que falte (precio, categoría, stock) y escribe la descripción con lo que le contaste, sin inventar nada. Cuando está completo te muestra un resumen con los botones Publicar, Guardar borrador y Cambiar; recién al tocar uno se crea el producto, con las mismas validaciones del formulario de Productos. Si el producto se hace por pedido no pide stock. Por ahora no carga productos con variantes (talles o colores): esos se cargan desde Productos. Es una función del paquete Avanzado y gasta del cupo de Orbi en WhatsApp.\n\nAvisos por email: cuando Orbi te pasa un chat te llega un email (y una notificación en la campana) con el motivo, el último mensaje del cliente y el link para abrir el chat; y cuando deja un pedido pendiente te llega otro, distinto, con el detalle del pedido. Los dos se pueden apagar o dejar solo en el panel desde Configuración → Notificaciones.\n\nDentro de cada chat, el botón \"Activar Orbi\" hace que Orbi conteste ahí (y pasa a decir Orbi atiende; tocándolo de nuevo lo apagás). Sus respuestas se distinguen con la etiqueta Orbi. Cuando escribís vos en un chat (desde el panel o desde el celular), Orbi se calla en ese chat y no vuelve solo: queda un aviso con el botón \"Reactivar Orbi\" para cuando quieras que siga. Lo mismo si Orbi te pasó el chat: lo ves marcado como Necesita atención hasta que lo reactives. Así nunca se pisan tus respuestas con las suyas. Orbi no lee audios, videos ni documentos: les pide que escriban su consulta.\n\nOjo: Tené en cuenta lo que impone Meta: los chats de grupos no se traen a Órbita; al conectar se desvinculan WhatsApp Web y Desktop; algunas funciones de la app (mensajes temporales, de ver una vez y listas de difusión) quedan desactivadas para los chats individuales; y si pasan unas dos semanas sin abrir la app en el celular, Meta corta la conexión. Podés responder dentro de las 24 horas del último mensaje del cliente; pasado ese plazo el chat se lee pero no se responde hasta que el cliente escriba de nuevo, y el propio chat lo avisa. Con los tres puntitos de la lista de chats administrás o desconectás la cuenta.\n\nConsejo: Los mensajes directos de Instagram no están en esta bandeja: se atienden en Difusión → Mensajes, con una bandeja parecida a la de Instagram. Ahí también se conecta la cuenta.",
      "destino": {
        "seccion": "mensajes",
        "label": "Ir a Mensajes"
      }
    },
    {
      "id": "chat",
      "capitulo": "Mensajes",
      "titulo": "Responder",
      "texto": "- Escribí # para mencionar un pedido dentro del mensaje: queda linkeado y los dos saben exactamente de cuál están hablando.\n- Desde el chat entrás al perfil del cliente o al pedido que están discutiendo, sin perder la conversación.\n- Cuando el tema se cerró, archivás la conversación y te queda la bandeja limpia. No se borra: se guarda.",
      "destino": {
        "seccion": "mensajes",
        "label": "Ir a Mensajes"
      }
    },
    {
      "id": "plantillas",
      "capitulo": "Mensajes",
      "titulo": "Plantillas de respuesta",
      "texto": "Lo que te preguntan siempre — \"¿hacen envíos?\", \"¿cuándo llega?\", \"¿tenés talle M?\" — lo dejás escrito una vez y lo mandás con un toque desde el chat.\n\nConsejo: Es la mejora más grande por menos trabajo de todo el módulo. Con cinco plantillas te sacás de encima la mitad de los mensajes del día.",
      "destino": {
        "seccion": "mensajes",
        "vista": "plantillas",
        "label": "Ir a Plantillas"
      }
    },
    {
      "id": "instagram-conexion",
      "capitulo": "Difusión",
      "titulo": "Conectar tu Instagram",
      "texto": "En el módulo Difusión del menú lateral conectás la cuenta profesional de Instagram de tu negocio. Una vez conectada podés responder tus mensajes directos, publicar, responder comentarios y ver estadísticas, todo desde Difusión.\n\nTocá \"Conectar Instagram\" y después \"Conectar con Instagram\" para iniciar sesión con tu cuenta profesional (de empresa o de creador) y autorizar a Órbita. Si ya tenés la sesión abierta en el navegador, no te pide la contraseña.\n\nMientras no hayas conectado, todas las pantallas de Difusión muestran un video de cómo funciona y, al lado, lo que vas a poder hacer; la ventana de conexión se abre sola al entrar para que conectes tu cuenta en un paso.\n\nConsejo: Al conectar desde Difusión se piden de una vez todos los permisos: mensajes, publicar, comentarios y estadísticas. Si tu conexión es vieja y le falta alguno, la pantalla que lo necesita te muestra \"Autorizar\" para darlo.",
      "destino": {
        "seccion": "difusion",
        "label": "Ir a Difusión"
      }
    },
    {
      "id": "tablero-difusion",
      "capitulo": "Difusión",
      "titulo": "El tablero de Difusión",
      "texto": "Con Instagram conectado, la primera pantalla de Difusión es un tablero con tres bloques: Tu semana (alcance, interacciones y seguidores, comparados con la semana anterior), Para atender (los mensajes sin leer y los comentarios sin responder, con un toque vas directo a cada uno) y Para publicar (el acceso a las publicaciones sugeridas por Orbi, cuántas tenés programadas o en borrador, un aviso si hace rato que no publicás, y los productos de tu tienda que todavía no mostraste, ordenados por lo que más se vendió este último mes, cada uno con su botón Publicar).\n\nConsejo: Cada bloque se carga por separado: si a tu conexión le falta un permiso, ese bloque no aparece y los demás siguen funcionando.",
      "destino": {
        "seccion": "difusion",
        "label": "Ir a Difusión"
      }
    },
    {
      "id": "mensajes-instagram",
      "capitulo": "Difusión",
      "titulo": "Responder los mensajes de Instagram",
      "texto": "En Difusión → Mensajes están los mensajes directos que te escriben por Instagram, con el aspecto de la bandeja de la app: la lista de conversaciones a la izquierda y el chat a la derecha. Se actualiza sola. Los mensajes de Instagram no aparecen en el módulo Mensajes.\n\nDato: Al conectar la cuenta, Órbita trae tus charlas recientes de Instagram: hasta 50 conversaciones, cada una con sus últimos 20 mensajes (es lo que Instagram deja leer). Aparecen en un par de minutos, ya marcadas como leídas, y ni Orbi ni las respuestas automáticas les contestan. Las solicitudes de mensaje que no tuvieron actividad en los últimos 30 días no se pueden traer.\n\n- Con Sin leer ves solo las conversaciones que todavía no abriste, y con el buscador encontrás a alguien por su nombre.\n- Respondés con texto, con una foto (el botón de la imagen al lado del campo) o con las dos cosas: salen como dos mensajes, igual que en Instagram. Las fotos que te mandan los clientes se ven en el chat.\n- Con \"Sugerir con Orbi\" (arriba del campo de texto) Orbi propone dos respuestas según la conversación: elegís una, queda en el campo y la podés editar antes de mandar. Nunca manda nada solo.\n- Con el rayo (\"Respuestas rápidas\") elegís una de tus plantillas de Mensajes, con el nombre de la persona y el de tu tienda ya completados. Con el carrito (\"Mandar un producto\") le mandás la foto de un producto de tu tienda y, aparte, su nombre, precio y el enlace para comprarlo: en los mensajes directos los enlaces sí se pueden tocar.\n- El botón \"Cliente\" abre un panel con los datos de la persona, cuántos pedidos tiene y cuánto gastó. Desde ahí tocás \"Crear pedido\" (arranca con esa persona ya elegida) o \"Ver cliente\". Si ya te había comprado con otro nombre o email, \"Unir con un cliente\" junta los dos historiales en uno solo (no se puede deshacer).\n- Con la ruedita de arriba de la lista (\"Respuestas automáticas\") prendés un mensaje de bienvenida (sale una sola vez, cuando alguien te escribe por primera vez) y uno de ausencia (sale fuera de tu horario de atención, como mucho una vez cada 12 horas por persona). Orbi nunca contesta solo a un mensaje viejo ni al que escribiste vos.\n- Instagram solo permite responder dentro de las 24 horas del último mensaje del cliente. El chat te dice hasta qué hora podés; pasado ese plazo la conversación se puede leer pero no responder, hasta que el cliente escriba de nuevo.\n\nOrbi en Instagram (función del paquete Avanzado): Orbi puede contestar tus mensajes directos por vos, igual que en WhatsApp. Les cuenta qué productos tenés, precios, ofertas, cupones y promos vigentes, talles y stock, formas de pago, envíos, retiro, cambios y en qué estado está su pedido, siempre con los datos reales de tu tienda; no inventa ni promete descuentos, y nunca comparte datos bancarios ni de otros clientes. Si se lo pedís, les manda la foto de un producto. Ante un reclamo, un problema de pago o cualquier duda, te pasa la charla y deja de contestar. Lo configurás con el botón \"Orbi en Instagram\" de arriba de la lista: lo prendés con el interruptor general, elegís si contesta solo en las charlas que vos actives (lo recomendado) o en todas, le dejás indicaciones (tono, promociones del mes) y ves cuánto llevás del cupo del mes, que es el mismo de Orbi en WhatsApp (podés ponerle a Instagram un tope propio más bajo). En Instagram no hay menú de opciones: Orbi conversa.\n\nOrbi puede tomar pedidos también por Instagram: con ese interruptor, cuando alguien quiere comprar Orbi arma el pedido con los precios y el stock reales, le muestra un resumen con los botones Confirmar pedido y Cambiar (o responde \"sí\" / \"cambiar\"), y recién cuando confirma se crea el pedido, pendiente, para que vos coordines el pago y la entrega por la misma charla. Orbi nunca cobra ni pide datos de pago. Necesita que tu tienda venda online y tenga activado \"Coordinar por WhatsApp\" en Configuración → Pagos, y podés ponerle un tope de unidades y de monto por pedido. Como el cliente de Instagram no deja teléfono ni email, el pedido queda a su nombre y lo seguís por la charla, dentro de las 24 horas de su último mensaje.\n\nEn cada charla, el botón \"Activar Orbi\" hace que Orbi conteste ahí (pasa a decir Orbi atiende; tocándolo de nuevo lo apagás). Sus mensajes llevan Orbi al lado de la hora. Cuando escribís vos (desde acá o desde la app de Instagram), Orbi se calla en esa charla y no vuelve solo: arriba del campo de texto queda el aviso con \"Reactivar Orbi\". Lo mismo si Orbi te pasó la charla: en la lista la ves con Necesita atención hasta que lo reactives. Mientras Orbi atiende una charla no salen la bienvenida ni el mensaje de ausencia, porque contesta Orbi.\n\nConsejo: Cuando hay mensajes sin leer, Difusión muestra el número en el menú de la izquierda.",
      "destino": {
        "seccion": "difusion",
        "vista": "mensajes",
        "label": "Ir a Mensajes de Instagram"
      }
    },
    {
      "id": "publicar-instagram",
      "capitulo": "Difusión",
      "titulo": "Publicar en Instagram",
      "texto": "En Difusión → Publicaciones subís a tu Instagram una foto, un carrusel de hasta 10 fotos y videos, o un video, con un texto. Hace falta tener Instagram conectado con el permiso de publicar: si conectaste desde Difusión, ya se pidió en el mismo momento.\n\n1. Qué vas a publicar: Podés partir de un producto de tu tienda (entran sus fotos y elegís cuáles usar), subir fotos y videos de tu computadora, o mezclar las dos cosas. Con más de un elemento se publica un carrusel: el primero es la portada y se reordenan con las flechas.\n2. Escribí el texto: Con un producto arranca con un texto sugerido (nombre, descripción, precio y un cierre que manda a tu link de la bio); sin producto lo escribís vos, o lo dejás vacío. Con \"Escribir con Orbi\" Orbi te propone tres versiones (cercana, vendedora y breve) y hashtags: elegís una con Usar este texto y la editás. Instagram admite hasta 2.200 caracteres.\n3. Mirá la vista previa y elegí cuándo: La vista previa muestra el carrusel como se va a ver. En el paso 3 elegís \"Publicar ahora\" o \"Programar\": con la segunda fijás día y hora, y Órbita la publica sola a esa hora, aunque no tengas el panel abierto (te sugiere los horarios en que más reaccionan tus seguidores). El botón de abajo dice \"Publicar en Instagram\" o \"Programar publicación\" y te pedimos confirmar antes de subirlo. Nada se publica sin esa confirmación.\n\nConsejo: Las fotos se publican sobre fondo blanco, en formato cuadrado o vertical (lo elegís arriba de la vista previa). Un video solo se publica como reel. Los videos pueden tardar unos minutos en procesarse: el avance se ve en pantalla y queda en el historial. Instagram no convierte los enlaces del texto en botones: poné el link de tu tienda en la biografía.\n\nOjo: Archivos admitidos: fotos JPG, PNG o WebP de hasta 10 MB y videos MP4 o MOV de hasta 50 MB.\n\n- Con \"Guardar borrador\" dejás una publicación a medias (incluso sin fotos todavía) y la seguís después desde la pestaña Borradores, con \"Seguir\".\n- Abajo del compositor, Programadas muestra lo que va a salir solo: podés \"Editar\" una, \"Pasar a borrador\" o cancelarla. Publicadas guarda el historial, y con \"Usar como base\" tomás el producto y el texto de una anterior para armar otra.\n- Los textos sugeridos de un producto terminan con un cierre que manda a tu link de la bio y con hashtags armados con el nombre del producto, su categoría y tu tienda.",
      "destino": {
        "seccion": "difusion",
        "vista": "publicaciones",
        "label": "Ir a Publicaciones"
      }
    },
    {
      "id": "sugeridas-orbi",
      "capitulo": "Difusión",
      "titulo": "Publicaciones sugeridas por Orbi",
      "texto": "En Difusión → Sugeridas por Orbi encontrás hasta 3 publicaciones ya armadas: el producto, las fotos, el texto con hashtags y el día y la hora en que conviene publicarlas. Orbi se apoya en tus ventas del último mes (productos que se vendieron y todavía no mostraste), en el formato que mejor le funciona a tu cuenta (foto o carrusel) y en el momento en que más reaccionan tus seguidores. Arriba te explica en qué se basó.\n\n- \"Programar\" la deja lista para salir sola a la hora sugerida (la podés cambiar antes de confirmar).\n- \"Revisar y editar\" la abre en el compositor de Publicaciones para cambiar fotos, texto o la hora.\n- \"Guardar borrador\" la guarda para después. \"Otras ideas\" pide un nuevo juego de sugerencias.\n\nConsejo: Orbi nunca publica nada solo: vos decidís. Si tu cuenta tiene menos de 8 publicaciones, arma las sugerencias solo con tus ventas y tu catálogo, y te lo avisa.",
      "destino": {
        "seccion": "difusion",
        "vista": "sugeridas",
        "label": "Ir a Sugeridas por Orbi"
      }
    },
    {
      "id": "calendario-instagram",
      "capitulo": "Difusión",
      "titulo": "El calendario de publicaciones",
      "texto": "En Difusión → Calendario ves, mes por mes, lo que ya publicaste desde Órbita (en sólido) y lo que está programado (con borde punteado). Tocá una publicación para ver su detalle; si todavía no salió, podés \"Editar\" la publicación. Si tocás el + de un día libre, se abre el compositor con ese día y la mejor hora ya elegidos.\n\nConsejo: Si tu cuenta tiene suficientes publicaciones, los días en que más reaccionan tus seguidores aparecen marcados con una estrella. En el celular el calendario se ve como una lista por día.",
      "destino": {
        "seccion": "difusion",
        "vista": "calendario",
        "label": "Ir al Calendario"
      }
    },
    {
      "id": "comentarios-instagram",
      "capitulo": "Difusión",
      "titulo": "Responder los comentarios de Instagram",
      "texto": "En Difusión → Comentarios ves los comentarios de tus últimas publicaciones, agrupados por publicación, y los respondés sin salir de Órbita. Se leen al abrir la pantalla: si querés ver lo último, tocá \"Actualizar\". Arriba, los filtros Todos, Sin responder (lo pendiente) y Ocultos te ayudan a no perder ninguno. Con \"Moderación\" elegís palabras o frases: los comentarios que las tengan se ocultan solos (cada pocos minutos y cada vez que abrís la pantalla), y los ves en Ocultos por si querés volver a mostrarlos.\n\n- Con \"Sugerir con Orbi\", dentro de la respuesta, Orbi propone dos textos: elegís uno y lo editás antes de mandarlo.\n- Tocá Responder, escribí y confirmá con \"Responder\": la respuesta aparece debajo del comentario, a la vista de todos en Instagram.\n- Con Ocultar sacás un comentario de la vista pública; quien lo escribió lo sigue viendo. Se puede deshacer con Volver a mostrar.\n- Borrar comentarios no se ofrece desde Órbita: no tiene vuelta atrás. Si hace falta, se hace desde la app de Instagram.",
      "destino": {
        "seccion": "difusion",
        "vista": "comentarios",
        "label": "Ir a Comentarios"
      }
    },
    {
      "id": "estadisticas-instagram",
      "capitulo": "Difusión",
      "titulo": "Ver las estadísticas de Instagram",
      "texto": "En Difusión → Estadísticas ves cuánta gente alcanzó tu cuenta y reaccionó a lo que publicás en los últimos 7 o 28 días, y cuáles fueron tus publicaciones con más movimiento.\n\nCada número se compara con el período anterior de la misma duración (por ejemplo, los 7 días de antes), para que veas si vas mejorando. Con \"Explicámelo\" Orbi te cuenta en palabras simples qué significan tus números y te sugiere qué probar. Más abajo, Qué te funciona mejor muestra tus mejores días y horarios para publicar, qué formato (foto, carrusel, reel) tiene más interacciones, y tus últimas publicaciones una al lado de la otra. Hace falta tener al menos 8 publicaciones para sacar conclusiones.\n\n- Alcance: Cuentas distintas que vieron tu contenido.\n- Visualizaciones: Veces que se vio tu contenido, aunque sea la misma cuenta.\n- Interacciones: Me gusta, comentarios, guardados y compartidos.\n- Visitas al perfil: Veces que entraron a tu perfil.\n\nConsejo: Instagram puede demorar hasta 48 horas en actualizar los números, y algunos datos no aparecen en cuentas con pocos seguidores: lo que falta se muestra como \"—\", no como un cero.",
      "destino": {
        "seccion": "difusion",
        "vista": "estadisticas",
        "label": "Ir a Estadísticas"
      }
    },
    {
      "id": "pixel-meta",
      "capitulo": "Difusión",
      "titulo": "El píxel de Meta de tu tienda (anuncios)",
      "texto": "En Difusión → Anuncios conectás tu píxel de Meta (función del paquete Avanzado). Con él, tu tienda le cuenta a Meta quién la visita, qué productos mira, qué agrega al carrito, quién empieza a comprar y cada compra: así tus anuncios de Instagram y Facebook llegan a gente parecida a tus clientes y en el Administrador de anuncios ves cuántas ventas trajo cada uno. No hace falta tener Instagram conectado.\n\n1. Cargá el número del píxel: Escribí el número de tu píxel (en Meta se llama «conjunto de datos»; son solo números) y tocá \"Guardar\". Lo encontrás en el Administrador de eventos de Meta, con la cuenta con la que hacés tus anuncios: \"¿Dónde lo encuentro?\" te muestra los pasos. Desde ese momento corre en tu tienda (en tu subdominio y en tu dominio propio).\n2. Sumá las ventas avisadas desde Órbita (recomendado): Con el píxel cargado aparece Ventas avisadas desde Órbita: pegá la clave de la API de Conversiones que generás en el Administrador de eventos (\"¿Cómo la genero?\") y tocá \"Guardar\". Órbita la prueba con Meta antes de guardarla y la guarda cifrada. Desde ahí, cada venta se le avisa a Meta también desde Órbita (con Mercado Pago, cuando se aprueba el pago; y las que cierra Orbi por chat), así cuentan las que el navegador pierde. Meta junta los dos avisos de la misma compra y la cuenta una sola vez.\n\nLa pantalla te muestra cuándo recibió Meta datos de tu tienda por última vez y cuántas ventas se avisaron en los últimos 30 días. Si la clave deja de funcionar, te lo dice ahí mismo: generá una nueva y cargala con \"Cambiar clave\". Con \"Cambiar\" ponés otro píxel (la clave del anterior se borra) y con \"Quitar\" lo sacás.\n\nDato: El píxel corre solo en tu tienda: nunca en el panel, en la vista previa de Apariencia ni en la demo. Cuando tu tienda tiene píxel, el aviso de cookies suma la opción Publicidad: quien elige «Solo necesarias» no se mide ni se avisa su compra, y las políticas de cookies y de privacidad de tu tienda lo explican solas.\n\nOjo: Con el plan Base la pantalla te cuenta qué es y te lleva a \"Ver Avanzado\". Si dejás Avanzado, el píxel deja de correr pero queda guardado: vuelve a funcionar al activarlo de nuevo.",
      "destino": {
        "seccion": "difusion",
        "vista": "anuncios",
        "label": "Ir a Anuncios"
      }
    },
    {
      "id": "diferencia",
      "capitulo": "Descuentos y cupones",
      "titulo": "Descuento o cupón: cuál va",
      "texto": "- Descuento: Se aplica solo, sin que el cliente haga nada, cuando se cumple la condición que pusiste. Es la promo de vidriera: \"20% en camperas\", \"2x1 en remeras\".\n- Cupón: Es un código que el cliente escribe en el checkout. Sirve para lo dirigido: un descuento para tus seguidores de Instagram, uno para que vuelva un cliente dormido, uno para compensar un problema con un pedido.\n\nDato: Los dos viven en este módulo, en pestañas distintas, y los dos se comparten por link y se miden en Rendimiento.",
      "destino": {
        "seccion": "descuentos",
        "label": "Ir a Descuentos"
      }
    },
    {
      "id": "tipos-descuento",
      "capitulo": "Descuentos y cupones",
      "titulo": "Los tipos de descuento",
      "texto": "- Porcentaje sobre producto: Un % en los productos o categorías que elijas. La promo clásica.\n- Monto fijo sobre producto: \"$2.000 menos\" en productos elegidos. Se entiende más rápido que un porcentaje cuando el número es grande.\n- Porcentaje sobre el ticket: Un % sobre el total de la compra. Con un monto mínimo, es la forma directa de subir el ticket promedio.\n- Monto fijo sobre el ticket: Una rebaja fija sobre el total.\n- Llevá X, pagá Y: El 2x1 y el 3x2 de toda la vida: se arma solo en el carrito, sin código.\n- Comprá X, obtenés Z: Compra un producto y se lleva otro gratis, con % o con monto fijo. Sirve para mover algo que no rota o para hacer probar un producto nuevo.\n- Por volumen: Escalas: de 3 a 5 unidades tanto, de 6 en adelante más. Para mayoristas o productos de consumo.\n- Oferta relámpago: Un % que termina a una hora exacta y se muestra en tu portada con un reloj en cuenta regresiva. Elegís cómo se ve (cartel con productos, reloj grande, tablero de números, un producto protagonista, reloj en cada producto, tira o marquesina) y sus colores, con una vista previa al lado. Requiere el paquete Avanzado.",
      "destino": {
        "seccion": "descuentos",
        "label": "Ir a Descuentos"
      }
    },
    {
      "id": "alcance-condiciones",
      "capitulo": "Descuentos y cupones",
      "titulo": "Alcance, condiciones y vigencia",
      "texto": "Cualquiera sea el tipo, un descuento se define con tres cosas más:\n\n- Alcance: A qué le pega: a productos puntuales, a una categoría entera, o al ticket completo.\n- Condición: Qué tiene que pasar para que se active: una cantidad mínima de unidades o un monto mínimo de compra.\n- Vigencia: Desde cuándo y hasta cuándo. Podés dejarlo sin vencimiento, o afinarlo a días de la semana y franja horaria — por ejemplo, un descuento que corre solo los martes de 14 a 18.\n\nTambién podés ponerle un límite de usos total, y una prioridad para cuando dos promos podrían pisarse: la de prioridad más alta es la que gana.",
      "destino": {
        "seccion": "descuentos",
        "label": "Ir a Descuentos"
      }
    },
    {
      "id": "cupones",
      "capitulo": "Descuentos y cupones",
      "titulo": "Cupones: el código y sus límites",
      "texto": "Un cupón es un código más un descuento (porcentaje o monto fijo, sobre producto o sobre el ticket). Lo que lo hace distinto son sus controles:\n\n- Código: Lo que escribe el cliente. Corto y fácil de dictar funciona mejor que uno largo.\n- Usos máximos totales: Cuántas veces se puede canjear en total. Vacío es ilimitado.\n- Usos por cliente: Para que una misma persona no lo use diez veces.\n- Monto mínimo: Recién se puede usar a partir de cierta compra.\n- Privado: No aparece listado en la tienda: solo lo canjea quien conoce el código. Es la opción para un cupón que le mandás a una persona o a un grupo puntual.\n- Vigencia: Desde cuándo y hasta cuándo, o sin vencimiento.\n\nEn el listado, cada cupón muestra su estado:\n\n- Activo: Se puede canjear ahora.\n- Programado: Ya está creado pero todavía no arrancó su fecha de inicio.\n- Inactivo: Lo apagaste vos. Se vuelve a prender cuando quieras.\n- Expirado: Se le pasó la fecha.\n- Agotado: Llegó a su límite de usos.\n\nDesde el menú de tres puntitos de cada fila: activar, desactivar, duplicar (para armar uno nuevo parecido sin empezar de cero), editar, eliminar y Compartir.",
      "destino": {
        "seccion": "cupones",
        "label": "Ir a Cupones"
      }
    },
    {
      "id": "compartir",
      "capitulo": "Descuentos y cupones",
      "titulo": "Compartir un cupón: link y envío por email",
      "texto": "Esta es la parte que más se aprovecha poco. En el menú de tres puntitos de cualquier cupón, \"Compartir\" abre una ventana con dos formas de hacerlo llegar.\n\n1 · El link:\n- URL del link: Una dirección propia del cupón. El que la abre entra a tu tienda con el descuento ya aplicado: no tiene que acordarse del código ni tipearlo. El botón \"Copiar\" te la deja en el portapapeles para pegarla en Instagram, en un story, en WhatsApp o donde quieras.\n- Activo / Inactivo: El link tiene su propio interruptor, aparte del cupón. Si está inactivo, tocá \"Activar link\" y queda funcionando. Apagarlo después corta el link sin tener que dar de baja el cupón.\n\n2 · Enviar por email:\n- Email del destinatario: Ponés la dirección — una casilla de Gmail, de Outlook, la que sea, no hace falta que la persona sea cliente registrado tuyo — y Órbita le manda el mail.\n- Nombre (opcional): Si lo cargás, el mail lo saluda por su nombre.\n- Enviar: Listo. El mail sale con el valor del cupón, el saludo y un botón que lleva directo a tu tienda con el descuento puesto.\n\nDato: El mail lo arma y lo manda Órbita: no se abre tu Gmail ni hace falta que configures nada. Vos solo escribís la dirección.\n\nConsejo: Para mandarle el mismo cupón a MUCHA gente de una, no uses esta ventana una por una: creá el cupón, andá a Clientes, filtrá la lista que querés y usá \"Email masivo\" con el código adentro.\n\nLos descuentos también se comparten por link, con la misma ventana, salvo los que aplican sobre el ticket completo: esos no tienen una página propia a la que llevar.",
      "destino": {
        "seccion": "cupones",
        "label": "Ir a Cupones"
      }
    },
    {
      "id": "rendimiento",
      "capitulo": "Descuentos y cupones",
      "titulo": "Rendimiento: qué promo funcionó",
      "texto": "La pestaña Rendimiento contesta la única pregunta que importa después de lanzar algo: ¿sirvió? Cuántas veces se usó cada promo, cuánta plata movió y cuánto descuento regalaste.\n\nConsejo: Miralo junto al Ticket promedio del Inicio. Una promo que se usa mucho pero te baja el ticket promedio te está haciendo trabajar más para ganar lo mismo.",
      "destino": {
        "seccion": "descuentos",
        "vista": "metricas",
        "label": "Ver Rendimiento"
      }
    },
    {
      "id": "las-cinco-pestanas",
      "capitulo": "Reportes",
      "titulo": "Las cinco pestañas",
      "texto": "El Inicio te dice cómo venís hoy. Los Reportes te dicen cómo viene el negocio. Cada pestaña se filtra por el período que elijas.\n\n- Ventas: Tu facturación en el tiempo, con su evolución. Es el reporte del cierre de mes.\n- Productos: Qué se vende de verdad y qué está ahí sin moverse. Lo que no aparece nunca es plata parada. Muestra también la ganancia estimada de lo vendido y la potencial del stock, y la ganancia de cada producto más vendido (los que no tienen el costo cargado no la muestran).\n- Clientes: Quiénes compran, cuánto y cada cuánto. Separa al que vuelve del que compró una sola vez.\n- Inventario: Cómo está parado tu stock: qué se está por acabar y cuánta plata tenés en mercadería.\n- Pagos: Por dónde te pagan y cuánto te queda después de comisiones. Es el reporte que más sorprende la primera vez que se mira.\n\nConsejo: Los reportes de Productos y de Clientes también se abren directo desde el menú de la izquierda, adentro de Productos y de Clientes.",
      "destino": {
        "seccion": "reportes",
        "label": "Ir a Reportes"
      }
    },
    {
      "id": "como-se-navega",
      "capitulo": "Configuración",
      "titulo": "Cómo se navega",
      "texto": "Las pantallas de Configuración están en el menú de la izquierda, debajo de Configuración: al entrar se despliegan Suscripción, Negocio, Contacto, Pagos, Envíos y el resto. Cada una es una pantalla distinta, y cada una se guarda por separado con su botón \"Guardar cambios\". Apariencia, que es la más larga, trae además un índice propio al costado para saltar de una sección a otra.",
      "destino": {
        "seccion": "configuracion",
        "label": "Ir a Configuración"
      }
    },
    {
      "id": "cfg-negocio",
      "capitulo": "Configuración",
      "titulo": "Negocio",
      "texto": "Nombre, rubro y dirección del local, con mapa para marcar el punto exacto. Es lo que ven tus clientes y lo que usa el sistema de envíos para calcular distancias.",
      "destino": {
        "seccion": "configuracion",
        "vista": "negocio",
        "label": "Abrir Negocio"
      }
    },
    {
      "id": "cfg-contacto",
      "capitulo": "Configuración",
      "titulo": "Contacto",
      "texto": "WhatsApp, email y horarios de atención. Es por donde te escribe el que está por comprar y todavía tiene una duda — el canal que más ventas salva.",
      "destino": {
        "seccion": "configuracion",
        "vista": "contacto",
        "label": "Abrir Contacto"
      }
    },
    {
      "id": "cfg-pagos",
      "capitulo": "Configuración",
      "titulo": "Pagos",
      "texto": "Qué medios de pago acepta tu tienda.\n\n- Mercado Pago: Pagos online con tarjeta, débito y cuotas. Se conecta con \"Conectar cuenta\": te lleva a Mercado Pago, autorizás, y volvés. Es opcional: sin Mercado Pago igual podés cobrar por transferencia o en efectivo; lo que no vas a tener es el pago con tarjeta desde la tienda.\n- Coordinar por WhatsApp: El cliente cierra la compra y vos arreglás el pago por WhatsApp. Opcionalmente podés cargar alias, nombre del titular y entidad (banco o billetera): se los mostramos en el checkout y al confirmar la compra, así no tenés que pasárselos por chat. Si paga antes de que lo contactes, la tienda le avisa que te envíe el comprobante por WhatsApp. Si no cargás ninguno de los tres, no se le muestra ningún dato bancario.\n- Retiro en local: Si lo activás, el cliente puede retirar. Ahí se habilitan los medios de pago que aceptás en el mostrador: efectivo, débito, crédito o Mercado Pago.\n- Descuento por pagar con Mercado Pago: Un % opcional para empujar el pago online.\n\nDato: Mercado Pago te cobra una comisión por cada cobro, y no es un % fijo: cambia según el medio de pago y las cuotas. La ves en el detalle de cada pedido y sumada por período en el Inicio.\n\nOjo: Si activás \"Retiro en local\" pero no cargaste la dirección, la tienda le avisa al cliente que se la vas a pasar por WhatsApp. Conviene cargarla en Negocio.",
      "destino": {
        "seccion": "configuracion",
        "vista": "pagos",
        "label": "Abrir Pagos"
      }
    },
    {
      "id": "cfg-envios",
      "capitulo": "Configuración",
      "titulo": "Envíos",
      "texto": "Cómo entregás y cuánto cobrás. Elegís qué transportes ofrecés de verdad — Correo Argentino, OCA, Andreani, Vía Cargo, delivery local (moto o app), u otro a coordinar — y le ponés un costo a cada uno.\n\nTambién podés definir un umbral de envío gratis: a partir de cierto monto, no se cobra. Es de las formas más simples de subir el ticket promedio.",
      "destino": {
        "seccion": "configuracion",
        "vista": "envios",
        "label": "Abrir Envíos"
      }
    },
    {
      "id": "cfg-redes",
      "capitulo": "Configuración",
      "titulo": "Redes sociales",
      "texto": "Instagram, TikTok y Facebook. Se muestran en tu tienda: el que te compró una vez te sigue, y el que te sigue vuelve.",
      "destino": {
        "seccion": "configuracion",
        "vista": "redes",
        "label": "Abrir Redes sociales"
      }
    },
    {
      "id": "cfg-dominios",
      "capitulo": "Configuración",
      "titulo": "Dominios",
      "texto": "Tu tienda ya tiene su dirección de Órbita y funciona igual. Si querés la tuya propia (tunegocio.com), acá la comprás desde el panel o conectás una que ya tengas.\n\nSi la comprás acá no tocás nada más. Si ya la tenías en otro lado (Hostinger, GoDaddy, NIC), escribila en \"Vincular un dominio que ya tenés\", tocá \"Vincular\" y cargá en el panel de DNS de donde la compraste los registros que te mostramos: dos de tipo A para el dominio y un CNAME para el www.\n\nOjo: Si en ese panel ya hay registros con los mismos nombres (típico: un ALIAS o un A de la página de estacionamiento), borralos antes de cargar los nuestros: no se pueden tener los dos.\n\nEl estado se actualiza solo cada pocos segundos, pero también podés tocar \"Verificar\". Primero queda en \"Pendiente\" o \"Verificando\" hasta que el DNS apunta a Órbita, y después hasta que se emite el certificado HTTPS (hasta media hora). Recién cuando figura como \"Activo\" y el SSL como \"activo\" la dirección funciona con candado.",
      "destino": {
        "seccion": "configuracion",
        "vista": "dominios",
        "label": "Abrir Dominios"
      }
    },
    {
      "id": "cfg-postventa",
      "capitulo": "Configuración",
      "titulo": "Cancelaciones y devoluciones",
      "texto": "Acá definís las reglas: si aceptás devoluciones y cancelaciones, y con qué tipo de reembolso — nota de crédito, plata de vuelta por Mercado Pago, o los dos.\n\nLo que elijas es lo que tu cliente puede pedir desde la tienda. Aprobar cada caso puntual sigue siendo tuyo, y se hace en Pedidos.",
      "destino": {
        "seccion": "configuracion",
        "vista": "postventa",
        "label": "Abrir Cancelaciones y devoluciones"
      }
    },
    {
      "id": "cfg-apariencia",
      "capitulo": "Configuración",
      "titulo": "Apariencia",
      "texto": "Cómo se ve tu tienda. Es la pantalla más larga de Configuración, y se divide en secciones:\n\n- Plantillas por defecto: combinaciones ya armadas de todo lo de esta pantalla (colores, modo claro u oscuro, tipografías, header, estilo del nombre o logo, diseño de los sliders, grilla, categorías, anuncio, WhatsApp y video). Tocás una y se completan esos controles de una; después podés cambiar cualquiera. No toca tus textos, fotos, logo ni lo que tenés prendido o apagado, y no se publica hasta que guardás. Las que traen el slider con imagen centrada la usan solo en los slides con foto sin fondo (PNG): los slides con una foto común quedan a imagen completa. Clásica es la apariencia con la que arranca toda tienda nueva.\n- Plantillas premium: en la misma sección, portadas con un diseño propio. Tocás una, se abre su demo (en computadora y en celular) y con \"Usarla en mi tienda\" la activás ahí mismo. Base, Carbón y Bloque dicen Gratis: las usa cualquier plan. El resto viene con el paquete Avanzado; sin el paquete, la demo te avisa y te ofrece ver los planes.\n- Identidad de marca: logo y favicon.\n- Sliders del hero: el carrusel de arriba de tu portada. Si no cargás ninguno, tu tienda muestra hasta tres automáticos, uno por categoría, con un texto genérico y un fondo de color; no se editan, y desaparecen apenas cargás el primero tuyo. En cada slide con imagen completa elegís en Posición del texto dónde van el título y el botón (nueve lugares: arriba, al medio o abajo, a la izquierda, al centro o a la derecha); el velo oscuro se acomoda solo del lado del texto.\n- Paleta de colores y Tipografía: los colores y la letra de toda tu tienda, incluida la escala de texto.\n- Diseño y layout: cómo se acomoda el contenido.\n- Banner con efecto parallax y Video en tu tienda: las piezas grandes de la portada.\n- Marcas con las que trabajás: los logos de tus proveedores o marcas.\n- ¿Qué ven tus clientes?: qué secciones se muestran y cuáles no.\n- Textos de tu tienda: los títulos y frases de la portada.\n- Barra de estadísticas y Pie de página.\n\nCómo ver lo que cambiás:\n- En la computadora: Tu tienda aparece al lado del formulario, y se ve en vivo. Cuando tocás un campo (o entrás a una sección), la vista previa se desplaza hasta esa parte de la tienda y la marca un momento: así sabés qué estás cambiando. A la izquierda hay un índice para saltar entre secciones.\n- En el celular: Las secciones están plegadas: tocás una y se abre (de a una). La tienda no entra al lado del formulario, así que abajo hay una barra fija con \"Ver mi tienda\": abre tu tienda a pantalla completa, justo en la parte que estabas editando. Para seguir editando, cerrala con la X.\n- Guardar: Los cambios quedan sin publicar hasta que tocás \"Guardar cambios\". En el celular el botón está en la misma barra de abajo, junto a \"Descartar\", que vuelve todo a lo que ya estaba publicado.\n\nDato: Algunos ajustes no tienen una parte propia que marcar en la portada: los colores, la tipografía y el tamaño del texto cambian toda la tienda, así que la vista previa solo te lleva al inicio. Y las opiniones de clientes se ven en la ficha de cada producto, no en la portada.\n\nDato: Con una plantilla premium activa, los colores, las letras y el diseño de la portada los pone ella. Apariencia te muestra cuál está en uso y, abajo, el editor de su contenido (hero, header, textos y pie). Con \"Volver a la apariencia clásica\" tu tienda vuelve al home de siempre, sin perder nada.",
      "destino": {
        "seccion": "configuracion",
        "vista": "apariencia",
        "label": "Abrir Apariencia"
      }
    },
    {
      "id": "cfg-equipo",
      "capitulo": "Configuración",
      "titulo": "Equipo",
      "texto": "Invitás gente por email y cada uno entra con su propio usuario. Le llega un mail con la invitación.\n\n- Propietario: Acceso total al panel, incluida la configuración, el equipo y el plan.\n- Empleado: Acceso al trabajo del día a día, sin las secciones sensibles del negocio. Le aparecen menos módulos en el menú, y eso está bien.\n\nDato: Cada persona tiene su propia contraseña, y las credenciales son exclusivas de este negocio.",
      "destino": {
        "seccion": "configuracion",
        "vista": "equipo",
        "label": "Abrir Equipo"
      }
    },
    {
      "id": "cfg-notificaciones",
      "capitulo": "Configuración",
      "titulo": "Notificaciones",
      "texto": "Una grilla donde elegís, evento por evento, si querés el aviso en el panel (la campana), por email (a tu correo y al de tu equipo), los dos, o ninguno.\n\nVentas:\n- Nuevo pedido: Cada vez que entra un pedido nuevo.\n- Pedidos nuevos por WhatsApp: Un interruptor aparte, debajo de la grilla, prendido de entrada. Es del plan Avanzado (también durante los días gratis). Cuando un cliente compra en la tienda, Orbi le escribe al dueño desde el WhatsApp de Órbita con el número de pedido, quién compró, el total, los productos y si es con envío a domicilio o para retirar en el local, y un botón que abre el pedido en el panel. Si el pedido está pendiente, trae además los botones Confirmar pedido y Cancelar pedido: confirmás desde el chat (se descuenta el stock y al cliente le llega el correo) y después lo vas pasando de estado con los botones que siguen. Al cancelar, elegís si al cliente le avisamos por correo o no. Y si el pedido es muy distinto de los de siempre (mucho más grande, varios seguidos en pocos minutos, o de alguien con otros pedidos sin confirmar), Orbi te lo dice para que le escribas antes de confirmarlo. Llega al WhatsApp de atención de la tienda (Configuración → General → Contacto) o, si ese no sirve, al último número desde el que el dueño le escribió a Orbi. Si el cliente paga con Mercado Pago, avisa cuando el pago se aprueba. No avisa por las ventas cargadas a mano en el panel.\n- Pago confirmado: Se acreditó un pago que estaba pendiente.\n- Pedido cancelado: Un pedido se canceló.\n- Cancelación pedida: Un cliente pidió cancelar un pedido ya confirmado.\n- Devolución: Un cliente inició una devolución.\n\nOrbi en WhatsApp e Instagram:\n- Un chat necesita atención: Orbi te pasó un chat de WhatsApp o de Instagram: un reclamo, una duda que no pudo resolver o alguien que pidió hablar con una persona. Te llega por la campana y por email (a lo sumo uno por chat cada 30 minutos), con el motivo, el último mensaje y el link al chat.\n- Pedido pendiente de Orbi: Orbi tomó un pedido por WhatsApp o por Instagram y quedó pendiente: falta coordinar el pago y la entrega. También te llega por la campana y por email. Si es de Instagram, el aviso te recuerda que solo podés escribirle dentro de las 24 horas de su último mensaje.\n\nStock y clientes:\n- Stock crítico: Un producto llegó a su stock mínimo.\n- Cliente nuevo: Se registró un cliente nuevo.\n\nResúmenes:\n- Resumen diario: Cómo cerró el día, todas las noches.\n- Reporte semanal: Los números de la semana, los lunes.\n- Reporte semanal por WhatsApp: Un interruptor aparte, debajo de la grilla, prendido de entrada. Los lunes Órbita le escribe al WhatsApp de atención de la tienda (el que se carga en Configuración → General → Contacto) con cuánto vendió y cuánta gente entró, y un botón que abre el reporte completo: lo que más miraron, lo que más se vendió, lo que miran y no compran, lo que se quedó sin stock y dos o tres consejos para la semana. Si la tienda no cargó ese número, o el número es el mismo que tiene conectado a Orbi, el reporte le llega por email. El link dura 90 días y lo puede abrir cualquiera que lo tenga.\n\nConsejo: Si recién arrancás, dejá \"Nuevo pedido\" por mail: es el aviso que no querés perderte. El resto lo vas afinando cuando el volumen crezca.",
      "destino": {
        "seccion": "configuracion",
        "vista": "notificaciones",
        "label": "Abrir Notificaciones"
      }
    },
    {
      "id": "cfg-actividad",
      "capitulo": "Configuración",
      "titulo": "Registro de actividad",
      "texto": "Quién hizo qué y cuándo. Si trabajás con equipo, es donde se contesta \"¿quién cambió este precio?\" sin tener que preguntarle a nadie.",
      "destino": {
        "seccion": "configuracion",
        "vista": "actividad",
        "label": "Abrir Registro de actividad"
      }
    },
    {
      "id": "cfg-suscripcion",
      "capitulo": "Configuración",
      "titulo": "Suscripción",
      "texto": "Qué plan tenés, qué incluye, cuándo se renueva y cómo cambiarlo. Acá también se activa el paquete Avanzado, que se paga aparte de la suscripción mensual.\n\nEmpezás con 25 días gratis, sin tarjeta, tanto si creaste tu espacio en la web como por WhatsApp (o con el primer mes pago, si preferiste pagarlo al registrarte). Antes de que termine te avisamos por mail, y desde acá elegís el plan (mensual, semestral o anual) y tocás \"Pagar\" para abonar en Mercado Pago. Podés pagar con cualquier cuenta de Mercado Pago (no tiene que tener el mismo email con el que entrás a Órbita) o sin cuenta, con una tarjeta de crédito o débito. Si entraste con un precio congelado, esta pantalla te dice cuánto pagás por mes y cuántos cobros a ese precio te quedan; vale para el plan mensual y después pasás al precio de lista.\n\nCada plan muestra el precio por mes para comparar y, debajo, lo que se cobra de verdad: el semestral se paga entero cada 6 meses y el anual una vez por año (por ejemplo, $ 156.000 por año). Arriba del botón \"Pagar\" dice Vas a pagar con el monto exacto que vas a abonar en Mercado Pago, con el código de descuento o el precio congelado ya aplicados. El código vale solo para ese cobro, y el precio congelado solo para el plan mensual: si elegís semestral o anual, pagás el precio de lista.",
      "destino": {
        "seccion": "configuracion",
        "vista": "suscripcion",
        "label": "Abrir Suscripción"
      }
    },
    {
      "id": "cfg-soporte",
      "capitulo": "Configuración",
      "titulo": "Soporte",
      "texto": "Cómo escribirnos cuando algo no cierra. Lo puede usar cualquiera que tenga acceso al panel, no solo el propietario.",
      "destino": {
        "seccion": "configuracion",
        "vista": "soporte",
        "label": "Abrir Soporte"
      }
    },
    {
      "id": "cfg-peligro",
      "capitulo": "Configuración",
      "titulo": "Zona peligrosa",
      "texto": "Lo que cambia la tienda entera. Está separada del resto y con avisos claros justamente para que nadie la toque de pasada. La ve quien tiene el permiso Editar configuración, pero las tres acciones las hace solo el propietario.\n\n- Pausar tienda: nadie la ve ni te compra hasta que la reactivás. Tus datos, productos y pedidos quedan intactos, y vos seguís entrando al panel. Mientras está pausada, el mismo lugar dice Reactivar tienda.\n- Pasar a vidriera digital: la tienda queda como catálogo, sin carrito ni pago online; tus clientes te consultan por WhatsApp. Se vuelve con Pasar a tienda online completa. No se puede si tenés pedidos online sin resolver. En la vidriera el menú deja de mostrar lo que solo sirve con checkout: Cupones y Cancelaciones y devoluciones de Configuración. Al volver a la tienda online completa reaparecen. Mensajes y Difusión siguen: conectás WhatsApp e Instagram, respondés desde la bandeja y Orbi puede contestar las consultas; lo que no hace en una vidriera es tomar pedidos, la compra la cerrás vos.\n- Eliminar espacio: la tienda se pausa al instante y tenés 60 días para arrepentirte con Reactivar espacio. Pasado ese plazo se borra todo y no hay vuelta atrás.\n\nOjo: Antes de tocar algo de acá, abrí el \"¿Qué pasa si…?\" de cada opción: te explica exactamente qué cambia y qué se pierde.",
      "destino": {
        "seccion": "configuracion",
        "vista": "peligro",
        "label": "Abrir Zona peligrosa"
      }
    },
    {
      "id": "fac-activar",
      "capitulo": "Facturas",
      "titulo": "Activar la facturación con ARCA",
      "pista": "factura electrónica, AFIP, CAE, punto de venta, delegar",
      "texto": "Con esto emitís facturas A, B o C con tu CUIT sin entrar a la página de ARCA. El módulo Facturas aparece en el menú solo cuando el servicio está habilitado: si no lo ves, todavía no está disponible.\n\n- Tocá \"Quiero facturar\".\n- En ARCA, creá el punto de venta para web services con el número que muestra la pantalla (con clave fiscal nivel 3).\n- En ARCA, delegá \"Facturación Electrónica\" al CUIT de Órbita que muestra la pantalla.\n- Completá tus datos fiscales y tocá \"Guardar datos\".\n- Cuando Órbita acepta la delegación en ARCA y tu punto de venta figura ahí, tu CUIT se habilita solo y te llega un correo. Puede demorar unas horas. Con \"Probar conexión con ARCA\" ves si falta algo.",
      "destino": {
        "seccion": "facturacion",
        "label": "Ir a Facturas"
      }
    },
    {
      "id": "fac-emitir",
      "capitulo": "Facturas",
      "titulo": "Emitir, anular y descargar facturas",
      "pista": "facturar un pedido, nota de crédito, PDF, factura pendiente",
      "texto": "Se factura desde el detalle del pedido: tocá \"Facturar\", elegí a nombre de quién y confirmá con \"Emitir factura\". La letra la elige Órbita según tu condición y la del comprador. Nunca se factura sola.\n\nCon \"Descargar PDF\" bajás la factura con su CAE y su código QR. Para anularla usá \"Anular con nota de crédito\": es por el total y no se puede deshacer.\n\nSi ARCA no responde, la factura queda pendiente: tocá \"Reintentar\" más tarde y no se duplica. Todo lo emitido está en Facturas, y desde ahí también se anula.",
      "destino": {
        "seccion": "facturacion",
        "label": "Ir a Facturas"
      }
    },
    {
      "id": "que-es-avanzado",
      "capitulo": "Avanzado",
      "titulo": "Qué es el paquete Avanzado",
      "texto": "Es un paquete de herramientas que se paga aparte de tu suscripción mensual. Si todavía no lo tenés, vas a ver las tarjetas con un candado y un botón \"Ver qué incluye\" que te lleva a Suscripción.\n\nConfigurar estas funciones es decisión del propietario: a un Empleado no le aparece el módulo.",
      "destino": {
        "seccion": "avanzado",
        "label": "Ir a Avanzado"
      }
    },
    {
      "id": "funciones-avanzado",
      "capitulo": "Avanzado",
      "titulo": "Qué trae",
      "texto": "- Juegos con premio: Mini-juegos de habilidad (encestar, meter un gol, y para Navidad Papá Noel, que suelta el regalo en la chimenea). Vos definís cuánto descuento se gana por acierto y el tope. El descuento se crea solo, sin pasar por el módulo de Descuentos. Cada juego puede tener una temática (Navidad, San Valentín, Halloween y otras de temporada, o estilos como Papel o Pizarra) y aparecer como ventana, panel al costado u hoja desde abajo. Papá Noel no elige temática: ya tiene su propio dibujo navideño. La vista previa se juega de verdad antes de lanzarlo: no gasta premios ni queda registrada.\n- Modales de anuncios: Avisos que aparecen en tu tienda: una bienvenida con descuento, un anuncio de temporada. Elegís el formato (barra flotante, ventana, foto y texto, tarjeta en la esquina, cinta, hoja inferior, cupón, pantalla completa o pestaña lateral), los colores o una temática, y una foto opcional, con una vista previa en computadora y celular.\n- 2x1 y 3x2: La promo \"llevá X, pagá Y\" aplicada sola en el carrito, sin código, con un cartel en la tarjeta del producto.\n- Plantillas de Home: Diseños alternativos para la portada de tu tienda. El resto — catálogo, checkout, perfil — queda igual. Se prueban con \"Ver cómo queda\" antes de aplicar. Los colores y la tipografía son de la plantilla y no se cambian; lo que se muestra lo decidís vos. Con la plantilla puesta, en la pestaña Contenido prendés y apagás las filas de productos (Destacados, Nuevos ingresos, Recomendados, Top ventas), la sección de categorías, el anuncio de arriba, la barra de búsqueda, el WhatsApp, las opiniones de clientes y los cartelitos de las tarjetas (Nuevo, Oferta con el porcentaje y Últimas unidades), y cargás el banner parallax, las marcas y el video. Una fila sin productos no aparece aunque esté prendida. Tres de ellas (Base, Carbón y Bloque) son gratis con cualquier plan: se activan desde Configuración → Apariencia → Plantillas por defecto, igual que las demás si tenés el paquete.\n- Tu tienda por WhatsApp: Le escribís a Orbi al WhatsApp de Órbita y te carga productos desde una foto, arma la imagen para publicar, cambia precios y stock y te cuenta tus ventas. El detalle está en Inicio → Manejar la tienda por WhatsApp.\n- Prueba social: Notificaciones tipo \"Fulano compró tal producto\", armadas con pedidos reales de tu tienda. Nunca con datos inventados.\n- Oferta relámpago: Un descuento que dura poco y se muestra en tu tienda con un reloj en cuenta regresiva. Se arma desde Descuentos, como cualquier otro, ahí mismo se elige su diseño, y se prende o apaga desde acá.",
      "destino": {
        "seccion": "avanzado",
        "label": "Ir a Avanzado"
      }
    },
    {
      "id": "mi-perfil",
      "capitulo": "Tu cuenta",
      "titulo": "Mi perfil",
      "texto": "Se abre desde tu avatar, arriba a la derecha. Ahí están tus datos, el tema claro u oscuro y tu contraseña.\n\n- Confirmar tu email: Tocás \"Enviarme el código\", te llega uno de 6 números y lo pegás. Es lo que nos deja devolverte la cuenta si perdés el acceso. Tenés 7 días desde que creaste la tienda.\n- Cambiar la contraseña: Desde la misma pantalla, sin pasar por \"olvidé mi contraseña\".\n- Tema: Claro u oscuro. Queda guardado en tu cuenta, no en el navegador: te sigue a cualquier dispositivo.",
      "destino": {
        "seccion": "perfil",
        "label": "Ir a Mi perfil"
      }
    },
    {
      "id": "espacios",
      "capitulo": "Tu cuenta",
      "titulo": "Más de un negocio con la misma cuenta",
      "texto": "Si tenés dos negocios, no necesitás dos emails: los dos quedan en la misma cuenta, con la misma contraseña. Cada uno es un espacio aparte, con su dirección, sus datos, su equipo y su plan.\n\n- Sumar otro: En el menú de tu avatar tocá \"Crear otro espacio\" (en el celular está en Más). Cuando llegues a Tu cuenta, poné el mismo email y tu contraseña de siempre. La prueba gratis es una por rubro: si ya la usaste en una tienda, otra tienda se paga desde el primer mes.\n- Pasar de uno a otro: En el mismo menú, debajo de Cambiar de espacio, están tus otros negocios: tocás uno y entrás, sin volver a poner la contraseña.\n- Al iniciar sesión: Si tenés más de un espacio, primero te preguntamos a cuál querés entrar.\n\nDato: Si cambiás la contraseña en uno, cambia en todos. Si en uno de tus negocios entrás con otra contraseña, o cambiaste el email, ese no aparece en la lista: se entra aparte.",
      "destino": {
        "seccion": "perfil",
        "label": "Ir a Mi perfil"
      }
    },
    {
      "id": "ver-tienda",
      "capitulo": "Tu cuenta",
      "titulo": "Ver tu tienda como cliente",
      "texto": "En el mismo menú del avatar, \"Ir a la tienda\" te abre el storefront tal cual lo ve un comprador. Es el chequeo que conviene hacer cada vez que tocás precios, fotos o apariencia.",
      "destino": {
        "seccion": "perfil",
        "label": "Ir a Mi perfil"
      }
    },
    {
      "id": "orbi",
      "capitulo": "Si te trabás",
      "titulo": "Preguntale a Orbi",
      "pista": "el cupo de Orbi del mes: cuánto se usó, cuánto usó cada persona y los topes",
      "texto": "Se abre desde cualquier pantalla del panel con el botón Orbi AI de la barra de arriba (al lado de la búsqueda) o con Orbi AI al pie del menú de la izquierda.\n\nNo es un buscador de ayuda genérica: contesta con los datos de tu negocio. \"¿Cuánto vendí esta semana?\", \"¿qué pedidos tengo pendientes?\", \"¿cómo creo un cupón?\" son todas preguntas válidas.\n\nContesta sobre Órbita y sobre tu negocio: cómo se hace algo en el panel, tus ventas, productos, pedidos, clientes y promos, y textos para vender, como la descripción de un producto, una promo o un mensaje para un cliente. Lo que no tiene que ver con tu negocio (recetas, tareas del colegio, noticias, salud, política) no lo contesta.\n\nOrbi tiene un cupo por mes. Cuando se usó la mitad, aparece una barra finita debajo del título del chat; desde el 80% también dice en texto cuánto va, siempre en porcentaje. Muestra el cupo que se está por terminar primero: el del negocio o, si el dueño te puso un tope, tu parte.\n\n1. Abrí el uso del equipo: Lo ven el dueño y los administradores. Con Orbi abierto, tocá \"Expandir a página\" y, en la columna de conversaciones, \"Uso del equipo\". En pantallas angostas está en el desplegable del título del chat.\n2. Mirá cuánto se usó: Arriba, en Uso de Orbi, está el porcentaje del negocio en el mes. En Equipo, cada persona con el porcentaje que usó y su tope.\n3. Repartí el cupo: Solo el dueño: en la columna Tope de cada persona elegí Sin tope, 25%, 50%, 75% u Otro (un número entero entre 10 y 100, y después \"Aplicar\"). Con tope, el porcentaje de esa persona se cuenta sobre su parte.\n4. Revisá lo que hizo Orbi: En Lo que hizo Orbi están los cambios que Orbi aplicó en los últimos 30 días: fecha, quién se lo pidió, qué hizo y si quedó Hecho o Falló. Para volver al chat, \"Volver a la conversación\".\n\nDato: No se muestran las conversaciones: cada persona ve solo las suyas."
    },
    {
      "id": "tutorial",
      "capitulo": "Si te trabás",
      "titulo": "Los tutoriales de cada módulo",
      "texto": "La primera vez que entrás a un módulo (Productos, Pedidos, Clientes…) te preguntamos si querés ver cómo funciona. Si tocás \"Ver tutorial\", elegís cómo verlo: \"Video\" (un video corto con voz, en YouTube; si la pantalla tiene varios, elegís cuál) o \"Recorrido guiado\", sobre la pantalla misma: un paso por vez, con la parte señalada nítida y el resto difuminado, y una explicación de dos renglones de qué es y cómo se hace. Con \"Ahora no\" o \"Omitir\" lo salteás sin perder nada.\n\nEl botón \"Ver tutorial\" está siempre arriba a la derecha (en el celular, arriba del contenido de la pantalla), así que podés volver a verlo cuando quieras. Las pantallas que todavía no tienen video muestran la opción \"Video\" apagada.\n\nEl tutorial de cada módulo no te mueve de pantalla ni hace nada por vos: solo señala y explica. Cada módulo lo ofrece una sola vez en cada dispositivo, y el detalle completo de todo está en este manual.\n\nDe vez en cuando, además, te preguntamos si ya sabés hacer algo que todavía no hiciste (por ejemplo, crear un descuento). Si contestás que sí, no te lo volvemos a preguntar; si contestás que no, te mostramos el tutorial. Lo que ya hiciste nunca se sugiere.",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "escribinos",
      "capitulo": "Si te trabás",
      "titulo": "Escribinos",
      "texto": "Si algo no cierra, en Configuración → Soporte está el canal para contarnos qué pasó. Lo puede usar cualquiera de tu equipo con acceso al panel.",
      "destino": {
        "seccion": "configuracion",
        "vista": "soporte",
        "label": "Abrir Soporte"
      }
    }
  ],
  "primerosPasos": [
    {
      "id": "verificar-email",
      "titulo": "Confirmá tu email",
      "etapa": 1,
      "destino": {
        "seccion": "perfil",
        "label": "Ir a Mi perfil"
      }
    },
    {
      "id": "negocio",
      "titulo": "Completá los datos del negocio",
      "etapa": 1,
      "destino": {
        "seccion": "configuracion",
        "vista": "negocio",
        "label": "Ir a Configuración"
      }
    },
    {
      "id": "mp",
      "titulo": "Conectá Mercado Pago (opcional)",
      "etapa": 1,
      "destino": {
        "seccion": "configuracion",
        "vista": "pagos",
        "label": "Ir a Pagos"
      }
    },
    {
      "id": "categorias",
      "titulo": "Creá tus primeras categorías",
      "etapa": 1,
      "destino": {
        "seccion": "categorias",
        "label": "Ir a Categorías"
      }
    },
    {
      "id": "producto",
      "titulo": "Creá tu primer producto",
      "etapa": 1,
      "destino": {
        "seccion": "catalogo",
        "vista": "nuevo",
        "label": "Crear producto"
      }
    },
    {
      "id": "envios",
      "titulo": "Definí cómo entregás",
      "etapa": 1,
      "destino": {
        "seccion": "configuracion",
        "vista": "envios",
        "label": "Ir a Envíos"
      }
    },
    {
      "id": "publicar",
      "titulo": "Publicá la tienda",
      "etapa": 1,
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "pedidos",
      "titulo": "Cargá tu primer pedido",
      "etapa": 2,
      "grupo": "Tu día a día",
      "destino": {
        "seccion": "pedidos",
        "vista": "nuevo",
        "label": "Nuevo pedido"
      }
    },
    {
      "id": "estados",
      "titulo": "Llevá un pedido hasta \"Entregado\"",
      "etapa": 2,
      "grupo": "Tu día a día",
      "destino": {
        "seccion": "pedidos",
        "label": "Ir a Pedidos"
      }
    },
    {
      "id": "clientes",
      "titulo": "Conocé tu base de clientes",
      "etapa": 2,
      "grupo": "Tu día a día",
      "destino": {
        "seccion": "clientes",
        "label": "Ir a Clientes"
      }
    },
    {
      "id": "plantillas",
      "titulo": "Armá tus plantillas de respuesta",
      "etapa": 2,
      "grupo": "Tu día a día",
      "destino": {
        "seccion": "mensajes",
        "vista": "plantillas",
        "label": "Ir a Plantillas"
      }
    },
    {
      "id": "herramientas",
      "titulo": "Usá la barra de arriba",
      "etapa": 2,
      "grupo": "Tu día a día",
      "destino": {
        "seccion": "dashboard",
        "label": "Ir al Inicio"
      }
    },
    {
      "id": "apariencia",
      "titulo": "Personalizá cómo se ve tu tienda",
      "etapa": 2,
      "grupo": "La cara de tu tienda",
      "destino": {
        "seccion": "configuracion",
        "vista": "apariencia",
        "label": "Ir a Apariencia"
      }
    },
    {
      "id": "contacto",
      "titulo": "Cargá tus datos de contacto",
      "etapa": 2,
      "grupo": "La cara de tu tienda",
      "destino": {
        "seccion": "configuracion",
        "vista": "contacto",
        "label": "Ir a Contacto"
      }
    },
    {
      "id": "redes",
      "titulo": "Sumá tus redes sociales",
      "etapa": 2,
      "grupo": "La cara de tu tienda",
      "destino": {
        "seccion": "configuracion",
        "vista": "redes",
        "label": "Ir a Redes sociales"
      }
    },
    {
      "id": "descuentos",
      "titulo": "Creá tu primer descuento o cupón",
      "etapa": 2,
      "grupo": "La cara de tu tienda",
      "destino": {
        "seccion": "descuentos",
        "label": "Ir a Descuentos"
      }
    },
    {
      "id": "dominio",
      "titulo": "Poné tu dirección propia",
      "etapa": 2,
      "grupo": "La cara de tu tienda",
      "destino": {
        "seccion": "configuracion",
        "vista": "dominios",
        "label": "Ir a Dominios"
      }
    },
    {
      "id": "equipo",
      "titulo": "Invitá a alguien de tu equipo",
      "etapa": 2,
      "grupo": "Tu negocio",
      "destino": {
        "seccion": "configuracion",
        "vista": "equipo",
        "label": "Ir a Equipo"
      }
    },
    {
      "id": "notificaciones",
      "titulo": "Elegí qué avisos recibís",
      "etapa": 2,
      "grupo": "Tu negocio",
      "destino": {
        "seccion": "configuracion",
        "vista": "notificaciones",
        "label": "Ir a Notificaciones"
      }
    },
    {
      "id": "postventa",
      "titulo": "Definí cambios y devoluciones",
      "etapa": 2,
      "grupo": "Tu negocio",
      "destino": {
        "seccion": "configuracion",
        "vista": "postventa",
        "label": "Ir a Cancelaciones"
      }
    },
    {
      "id": "reportes",
      "titulo": "Mirá tus reportes",
      "etapa": 2,
      "grupo": "Tu negocio",
      "destino": {
        "seccion": "reportes",
        "label": "Ir a Reportes"
      }
    },
    {
      "id": "plan",
      "titulo": "Conocé tu plan",
      "etapa": 2,
      "grupo": "Tu negocio",
      "destino": {
        "seccion": "configuracion",
        "vista": "suscripcion",
        "label": "Ir a Suscripción"
      }
    }
  ],
  "modulosDelMenu": [
    {
      "id": "dashboard",
      "label": "Inicio",
      "permisos": [
        "reports.dashboard"
      ]
    },
    {
      "id": "pedidos",
      "label": "Pedidos",
      "permisos": [
        "orders.view"
      ]
    },
    {
      "id": "facturacion",
      "label": "Facturas",
      "permisos": [
        "orders.view"
      ]
    },
    {
      "id": "clientes",
      "label": "Clientes",
      "permisos": [
        "customers.view"
      ]
    },
    {
      "id": "productos",
      "label": "Productos",
      "permisos": [
        "catalog.view",
        "inventory.view"
      ]
    },
    {
      "id": "mensajes",
      "label": "Mensajes",
      "permisos": [
        "messages.view"
      ]
    },
    {
      "id": "difusion",
      "label": "Difusión",
      "permisos": [
        "advanced.manage"
      ]
    },
    {
      "id": "descuentos",
      "label": "Descuentos",
      "permisos": [
        "discounts.view",
        "discounts.manage"
      ]
    },
    {
      "id": "config",
      "label": "Configuración",
      "permisos": [
        "config.edit",
        "config.team.view",
        "config.team.manage",
        "config.audit.view",
        "config.domains.manage"
      ]
    },
    {
      "id": "avanzado",
      "label": "Avanzado",
      "permisos": [
        "advanced.manage"
      ]
    },
    {
      "id": "manual",
      "label": "Manual",
      "permisos": []
    }
  ],
  "modulos": [
    {
      "modulo": "turnos",
      "nombre": "Turnos",
      "temas": [
        {
          "id": "turnos.secciones",
          "capitulo": "El panel de Turnos",
          "titulo": "Las secciones del panel",
          "pista": "dónde está cada cosa, el menú de la izquierda",
          "texto": "En la computadora, todo está en la barra de la izquierda, agrupado en Hoy, Negocio y Reservas, más Configuración y Avanzado.\n\n- Resumen: Cómo viene el día: los turnos, la ocupación, los huecos libres y lo que falta confirmar.\n- Agenda: Los turnos por día, semana o mes, con quién atiende cada uno. También la lista de espera.\n- Clientes o Pacientes: Cada persona que reservó, con sus visitas, lo que gastó y su historial.\n- Servicios: Lo que se ofrece, con su duración y su precio.\n- Equipo: Quién trabaja en el negocio, su agenda, su rol y cómo cobra.\n- Espacios: Solo en los negocios que agendan por sala, cabina o equipo (no por profesional): cada espacio es una columna de la agenda.\n- Ganancias: Lo facturado y cobrado, y la liquidación de cada persona del equipo.\n- Facturas: La factura electrónica de ARCA con el CUIT del negocio. Aparece solo si el servicio está habilitado.\n- Reglas de reserva: Cuándo se puede reservar, la confirmación, la seña y las cancelaciones.\n- Recordatorios y mensajes: El recordatorio automático, el WhatsApp del negocio y los mensajes para cada turno.\n- Pagos: Las señas que faltan cobrar, y el cobro online de la seña con Mercado Pago.\n- Configuración: Datos del negocio, Horarios, Apariencia, Dominio y Suscripción.\n\nArriba está el buscador de turnos y clientes, y la campanita con lo que necesita atención: turnos por confirmar y turnos nuevos.\n\nDato: En Avanzado están Tarjeta de fidelidad, Regla para quien falta, Te toca volver y Catálogo online; según el rubro aparecen todas o algunas. La regla para quien falta va en todos los planes. Las demás, y Orbi contestando tu WhatsApp, son del paquete Avanzado, que se suma a cualquier plan desde Configuración → Suscripción (Centro y la prueba gratis ya lo traen). Vender paquetes de sesiones, cobrar abonos mensuales y poner precios por horario todavía no se puede."
        },
        {
          "id": "turnos.en-el-celular",
          "capitulo": "El panel de Turnos",
          "titulo": "El panel en el celular",
          "pista": "usar el panel desde el teléfono, el botón más, dónde está la configuración en el celular, cerrar sesión, modo oscuro, cambiar de negocio",
          "texto": "En el celular el panel se usa como una app, con una barra abajo: Resumen, Agenda, el botón +, Clientes (o Pacientes) y Más. Quien no ve los clientes tiene ahí otra de sus secciones.\n\n- El botón +: Crea lo que elijas: un turno, un cliente, un servicio, un gasto, alguien del equipo o un espacio. Muestra solo lo que tu rol y tu plan permiten. Desde la Agenda, el turno arranca con el día que estás mirando.\n- Más: El buscador y todas las demás secciones: servicios, equipo, ganancias, reservas, configuración y Avanzado. También cambiar de espacio, el modo oscuro, ver tu página, ver el panel como alguien del equipo y cerrar sesión.\n- Volver: Con la flecha de arriba a la izquierda, o con el botón atrás del teléfono.\n\nDato: En las pantallas de configuración la barra no está, para que el botón de guardar quede a mano. Con la flecha volvés a Más."
        },
        {
          "id": "turnos.primeros-pasos",
          "capitulo": "El panel de Turnos",
          "titulo": "Los primeros pasos",
          "pista": "por dónde empiezo, recién creé mi negocio, tutorial, guía",
          "texto": "La primera vez que el dueño entra al panel, una guía lo lleva de a un paso: revisar los servicios y precios, sumar al equipo (o cargar las cabinas, consultorios o equipos, según el rubro), elegir cómo se ve su página y agendar el primer turno. Quien eligió el plan Independiente no tiene el paso del equipo.\n\nCada paso se abre desde el Resumen y, ya en su pantalla, una franja arriba dice qué tocar. Más tarde la calla por un día y Ahora no saltea ese paso. Al final muestra las secciones que más se usan, el link de reservas para copiar y cómo escribirle a Orbi por WhatsApp.\n\nDato: Aparece solo en un negocio nuevo, sin turnos ni clientes cargados. La ven el dueño y los administradores."
        },
        {
          "id": "turnos.tutoriales",
          "capitulo": "El panel de Turnos",
          "titulo": "El tutorial de cada sección",
          "pista": "ver tutorial, cómo funciona esta pantalla, no entiendo una sección, volver a ver la explicación",
          "texto": "La primera vez que entrás a una sección, un aviso te pregunta si querés ver cómo funciona. Si tocás \"Ver tutorial\", señala lo importante de la pantalla y lo explica en pocos pasos. Con \"Ahora no\" se cierra y no vuelve a preguntar.\n\nLos formularios también tienen el suyo: crear un servicio, dar un turno, agregar a alguien a tu lista, invitar al equipo o anotar un gasto.\n\nConsejo: Para verlo de nuevo, tocá \"Ver tutorial\": está arriba en cada sección, y en la cabecera de cada formulario."
        },
        {
          "id": "turnos.que-ve-cada-uno",
          "capitulo": "El panel de Turnos",
          "titulo": "Qué ve cada persona del equipo",
          "pista": "permisos, por qué alguien no ve una sección, ver el panel como otro",
          "texto": "Cada persona ve solo lo que le permite su rol. El dueño ve todo. Alguien que solo atiende ve Mi agenda, sus clientes y Mis ganancias, y no ve los números de teléfono si su rol no lo permite.\n\nPara ver el panel como lo ve alguien, en Equipo tocá \"Ver su panel\" al lado de esa persona o de un rol. Arriba aparece una franja que dice como quién estás mirando, y \"Volver a mi panel\" te devuelve al tuyo.\n\nDato: Los roles y sus permisos se arman en Equipo → Roles y permisos."
        },
        {
          "id": "turnos.resumen",
          "capitulo": "El panel de Turnos",
          "titulo": "El Resumen del día",
          "pista": "indicadores, ocupación, ingresos estimados, huecos libres para ofrecer",
          "texto": "Es la primera pantalla. Arriba dice cuántos turnos hay hoy y si alguno falta confirmar: tocándolo se abre para confirmarlo o mandarle un recordatorio.\n\n- Turnos hoy: Los turnos del día.\n- Ocupación: El tiempo tomado sobre el horario de atención de cada agenda.\n- Ausencias: Los que no vinieron.\n- Ingresos estimados: Lo que valen los turnos según el precio de cada servicio. Lo cobrado de verdad está en Ganancias.\n\nMás abajo están los próximos turnos, los huecos para ofrecer (los ratos libres de acá al cierre en cada agenda) y la semana contra la pasada. \"Compartir\" arma un mensaje con esos huecos y el link de reservas para mandarlo por WhatsApp o copiarlo.\n\nDato: El Resumen se actualiza solo cada dos minutos mientras está abierto, y al volver a la pestaña: así entra lo que se reservó desde el sitio. Si no pudo traer los números, tocá \"Reintentar\"."
        },
        {
          "id": "turnos.ver-la-agenda",
          "capitulo": "Agenda",
          "titulo": "Ver la agenda",
          "pista": "día, semana, mes, turnos de otro día, de otra persona",
          "texto": "Arriba elegís cómo verla: \"Día\", \"Semana\" o \"Mes\". Las flechas pasan al anterior o al siguiente y \"Hoy\" vuelve al día de hoy. En el día, cada agenda (cada profesional o cada espacio) es una columna.\n\nCada turno dice la hora, el cliente y el servicio, con el color de su estado. Tocalo para abrirlo. Los días y horarios cerrados se ven grisados, igual que los días especiales y las vacaciones cargados en Horarios.\n\nEn la compu, el día, la semana y el mes se pueden ver de cuatro formas. La elegís en Ver como, en la barra de arriba: vale para las tres vistas y queda guardada. Si no entran los cuatro nombres se ven los íconos, y el nombre aparece al pasar el mouse. En todas, la agenda ocupa la pantalla entera.\n\n- Columnas: Las horas a la izquierda y una columna por agenda (en la semana, una por día). En el mes se llama Calendario. Es la que viene elegida. Un turno se arrastra a otra hora, a otro día o a otra persona, y tocar un horario libre da uno nuevo.\n- Tablero: Con quién está cada uno ahora y quién sigue, el día en una línea, lo que falta confirmar y los lugares libres. En el día, un turno se arrastra por la línea a otra hora o a otra persona. En la semana, una tarjeta por día, y se arrastra de un día a otro; en el mes, una por semana con cuántos turnos hay cada día.\n- Libreta: La mañana y la tarde en dos hojas, un renglón por turno, con Confirmar o Atendido al lado cuando corresponde. En la semana va día por día, y se arrastra de un día a otro; en el mes, un renglón por día.\n- Por estado: Los que faltan confirmar, los confirmados, a quién están atendiendo y los atendidos. Se pasa al estado que sigue con un toque o arrastrándolo a otra columna. Al arrastrar aparecen abajo No vino y Cancelar el turno, que pregunta antes.\n\nPara resolver varios de una vez, Confirmar los… confirma juntos los que esperan (en Por estado y en el Tablero) y Marcar atendidos los… cierra los que ya pasaron (en Por estado). Antes de hacerlo te pregunta.\n\nCon la Agenda abierta, los turnos que entran desde tu página o desde WhatsApp aparecen solos (se fija cada dos minutos). Los que faltan confirmar de cualquier día están juntos en el botón Por confirmar de la barra, que dice cuántos son: al tocarlo se abre la lista al costado, con \"Confirmar\" al lado de cada uno.\n\nEn la semana y en el mes, tocar un día del Tablero (o de la Libreta del mes) lo abre. Con más de una agenda, arriba elegís si ver a Todos o a uno.\n\nDato: Ver como está también en Clientes, Servicios, Equipo, Espacios y Ganancias. Cada persona elige la suya, y se recuerda en ese navegador. En el celular no aparece.\n\nConsejo: En el día y en la semana, tocar un horario libre abre el turno nuevo con el día, la hora y la agenda ya elegidos. Y un turno se puede arrastrar para moverlo."
        },
        {
          "id": "turnos.dar-un-turno",
          "capitulo": "Agenda",
          "titulo": "Dar un turno a mano",
          "pista": "agendar, reservar por alguien que llamó o escribió, cliente nuevo",
          "texto": "1. Abrí el turno nuevo: Tocá \"Nuevo turno\" (en la Agenda o en el Resumen; en el celular, el + de abajo y después Turno), o un horario libre de la agenda, en la vista del día o de la semana.\n2. Elegí para quién es: Escribí el nombre o el teléfono para buscarlo en tu lista. Si viene por primera vez, tocá Agregar a \"…\" y cargá su nombre, su teléfono y, si querés, su email: se suma a tu lista.\n3. Elegí el servicio, el día y el horario: El formulario abre en el primer día con lugar, y solo muestra los horarios en que entra ese servicio entero. Si hay más de una agenda, elegí también con quién o dónde.\n4. Sumá una nota, si hace falta: Tocá \"Agregar una nota\". Es opcional, y solo la ve tu equipo. Después se cambia desde el turno.\n5. Agendalo: Tocá \"Agendar turno\". El turno aparece en la agenda, ya confirmado.\n\nSi alguien vino sin turno, tocá \"Ya vino, sin turno\" debajo de los horarios: elegís a qué hora fue, hoy o hasta seis días atrás, y \"Anotar que vino\". Queda atendido y se abre para que le cobres.\n\nDato: Quien atiende con un rol que solo ve su agenda da turnos solo en la suya."
        },
        {
          "id": "turnos.estados",
          "capitulo": "Agenda",
          "titulo": "Los estados de un turno",
          "pista": "pendiente, por confirmar, confirmado, atendido, ausente, cancelado",
          "texto": "- Pendiente: Reservó, pero el negocio todavía no lo aceptó. Pasa cuando en Reglas de reserva la confirmación es \"La reviso yo\".\n- Confirmado: El turno está en pie.\n- Atendido: Vino y se lo atendió: cuenta para lo facturado.\n- Ausente: No vino.\n- Cancelado: Se canceló: el horario quedó libre."
        },
        {
          "id": "turnos.que-hacer-con-un-turno",
          "capitulo": "Agenda",
          "titulo": "Confirmar, atender o marcar ausente",
          "pista": "aceptar un turno, cerrar el turno, no vino",
          "texto": "Al abrir un turno, abajo están las acciones. Cambian según el momento:\n\n- Confirmar turno: Aparece mientras está pendiente y todavía no pasó. \"Confirmar turno\" lo acepta y le avisa por email, si dejó uno.\n- Marcar atendido: Aparece cuando el turno ya empezó. \"Marcar atendido\" lo pasa a atendido.\n- Ausente: También desde que empezó. \"Ausente\" lo marca como que no vino y el horario vuelve a quedar libre.\n- Mandar recordatorio: En un turno confirmado que todavía no llegó, \"Mandar recordatorio\" abre el mensaje de WhatsApp armado (ver Recordatorios y mensajes).\n\nSi marcaste mal, abrí el turno y tocá Deshacer «Atendido» o Deshacer «Ausente»: vuelve a estar confirmado. Uno ya facturado no se deshace, y un ausente tampoco si en su lugar ya hay otro turno.\n\nCuando el turno ya está atendido, ausente o cancelado, el botón de abajo es \"Agendar otro turno\", con la misma persona ya elegida.\n\nDato: Más abajo están los datos del cliente. Historial se abre al tocarlo: cuándo se reservó, se confirmó, se movió o se canceló, y quién lo hizo."
        },
        {
          "id": "turnos.mover-o-cancelar",
          "capitulo": "Agenda",
          "titulo": "Mover o cancelar un turno",
          "pista": "reprogramar, cambiar el horario, cambiar de día, arrastrar, pasar a otra persona",
          "texto": "Lo más rápido es arrastrarlo en la Agenda: en el día, a otra hora o a la columna de otra persona o espacio; en la semana, a otra hora o a otro día; en el mes, a otro día. En el celular, mantené el dedo apretado sobre el turno y después movelo. Al soltarlo, confirmá con \"Mover turno\".\n\nTambién se mueve desde el turno:\n\n1. Abrí el turno: Desde la Agenda, el Resumen o la ficha del cliente.\n2. Tocá Mover: Tocá \"Mover\". Aparecen los días y los horarios libres en que entra el turno entero. Si hay más de una agenda, arriba elegís con quién. \"Más días\" muestra hasta dos meses.\n3. Elegí día y horario: El botón de abajo dice adónde va (por ejemplo, Mover a mañana, a las 10:30). Tocalo para moverlo. \"Dejarlo como está\" vuelve sin cambiar nada.\n\nPara cancelarlo, tocá \"Cancelar turno\" y confirmá con \"Sí, cancelar\". Arriba dice si a la persona le llega el aviso por email o si tenés que avisarle vos. \"Volver\" lo deja como estaba.\n\nSi ya había pagado algo, elegís qué pasa con esa plata: \"Cancelar y devolver\" o \"Cancelar sin devolver\". El email que le llega dice lo mismo. La devolución la hacés vos.\n\nOjo: Cancelar no se deshace: el horario queda libre para otra persona. Si fue un error, hay que darle el turno de nuevo."
        },
        {
          "id": "turnos.cambiar-el-servicio",
          "capitulo": "Agenda",
          "titulo": "Cambiar el servicio de un turno",
          "pista": "reservó corte y quiere corte y barba, agregar algo al turno, otro servicio",
          "texto": "Abrí el turno y tocá \"Cambiar el servicio\". Elegí el nuevo y confirmá con \"Cambiar servicio\": el turno sigue a la misma hora, con el precio y la duración del servicio nuevo.\n\nSi el nuevo dura más y se pisa con el turno que sigue, o termina después del cierre, no se puede elegir. Primero mové uno de los dos.\n\nDato: Si ya había pagado la seña, no se le pide más. Si tiene una membresía o le toca el premio de la tarjeta, se vuelve a calcular con el servicio nuevo.\n\nOjo: Hacelo antes de marcarlo Atendido: después ya no se puede cambiar."
        },
        {
          "id": "turnos.precio-de-un-turno",
          "capitulo": "Agenda",
          "titulo": "Hacerle un descuento a un turno",
          "pista": "cambiar el precio de un turno, descuento, cobrarle menos, cobrarle más",
          "texto": "Abrí el turno y tocá \"Cambiar el precio\". Escribí el nuevo, o tocá un descuento (10, 20 o 50% menos), y \"Guardar el precio\". Cambia solo ese turno: el servicio sigue igual.\n\nDato: No puede quedar por debajo de lo que ya pagó, y uno facturado no se cambia. Lo puede hacer quien maneja los precios de los servicios."
        },
        {
          "id": "turnos.sena-de-un-turno",
          "capitulo": "Agenda",
          "titulo": "Cobrar un turno o su seña",
          "pista": "me pagó, cobrar, efectivo, transferencia, tarjeta, me pagó la seña, seña pendiente, cargué mal un cobro",
          "texto": "1. Abrí el turno: Dice cuánto pagó y cuánto falta. Tocá Cobrar $… o, si el negocio pide seña, Registrar la seña de $….\n2. Elegí cómo pagó: Viene puesto lo que falta: si te pagó una parte, cambiá el monto. Elegí efectivo, transferencia, tarjeta, Mercado Pago u otro.\n3. Guardalo: Tocá \"Registrar cobro\". Suma a lo cobrado en Ganancias.\n\nLos cobros quedan listados en el turno. Si cargaste uno mal, \"Deshacer\" lo saca y lo cargás de nuevo. Los que entraron por Mercado Pago online no se deshacen desde acá.\n\nLas señas que faltan están todas juntas en Pagos, con \"Registrar\" al lado.\n\nDato: Si prendiste el cobro online en Pagos, la seña que pagan con Mercado Pago se registra sola. Si no, se coordina con cada persona."
        },
        {
          "id": "turnos.cerrar-un-rato",
          "capitulo": "Agenda",
          "titulo": "Cerrar un rato la agenda",
          "pista": "salgo antes, vacaciones de un empleado, bloquear un horario, me voy al médico, día libre de una persona",
          "texto": "1. Abrilo: En la Agenda, tocá \"Cerrar un rato\".\n2. Elegí de quién y cuándo: A Todos o a una sola persona o espacio, desde qué día hasta cuál, y si son Unas horas o Todo el día.\n3. Guardalo: Tocá \"Cerrar ese horario\". Deja de poder reservarse en el momento.\n\nLos turnos que ya estaban dados ahí no se cancelan: el panel te dice cuántos quedaron, para que los muevas o los canceles.\n\nAbajo, en esa misma ventana, está lo que ya cerraste. \"Abrir\" lo vuelve a ofrecer."
        },
        {
          "id": "turnos.lista-de-espera",
          "capitulo": "Agenda",
          "titulo": "La lista de espera",
          "pista": "alguien espera un lugar, darle el lugar",
          "texto": "Cuando alguien espera un lugar, en la barra de la Agenda aparece el botón Lista de espera, con cuántos son. Al tocarlo ves a cada uno, con el día y el horario que busca.\n\nSi se libera exactamente ese horario (mismo inicio y mismo fin), el lugar pasa solo al primero que esperaba. Si se libera otro rato en que entra, tocá \"Darle el lugar\": el panel mira si entra y le da el turno. El aviso dice si le llegó el email o si tenés que avisarle vos.\n\n\"Quitar\" lo saca de la lista."
        },
        {
          "id": "turnos.lista-de-clientes",
          "capitulo": "Clientes o pacientes",
          "titulo": "La lista de clientes",
          "pista": "buscar a alguien, frecuentes, nuevos, cuánto gastó",
          "texto": "Están todas las personas que alguna vez reservaron, con sus visitas, su última visita y lo que gastaron. Se buscan por nombre o teléfono, y el filtro separa Frecuentes y Nuevos.\n\nEn renglones van agrupadas: quienes vienen hoy, quienes hace más de un mes que no vienen, y las demás. En Ver como se cambia a tarjetas (Tablero) o a una lista por orden alfabético (Libreta).\n\nTocá a alguien para abrir su ficha: su próximo turno, su historial completo (también los turnos de hace años), las veces que faltó, y los botones \"WhatsApp\" y \"Agendar turno\".\n\nDato: Una persona se reconoce por su teléfono o, si no lo dejó, por su email: si reserva siempre con el mismo, todo queda en una sola ficha.\n\nOjo: \"Agregar\" suma a alguien aunque todavía no tenga turno. Dos personas con el mismo nombre se distinguen por su teléfono o su email.\n\nPara corregir su nombre, su teléfono o su email, abrí su ficha y tocá \"Editar sus datos\": también se corrigen en sus turnos. Si esa persona tiene cuenta en tu página, su email se cambia desde esa cuenta."
        },
        {
          "id": "turnos.unir-fichas",
          "capitulo": "Clientes o pacientes",
          "titulo": "Unir dos fichas de la misma persona",
          "pista": "cliente repetido, reservó con dos teléfonos, separar fichas",
          "texto": "Si la misma persona reservó con dos teléfonos, o una vez con el email y otra con el teléfono, aparece dos veces. Se juntan así:\n\n1. Abrí la ficha que querés que quede: Desde Clientes.\n2. Tocá Unir con otra ficha: Tocá \"Unir con otra ficha\" y buscá la otra por nombre o teléfono.\n3. Confirmá: Elegila y tocá \"Unir\". La otra deja de aparecer en la lista: sus visitas, sus ausencias, lo gastado y su historial pasan a la ficha abierta.\n\nLa ficha muestra abajo las Fichas unidas. \"Separar\" deja cada una como estaba.\n\nDato: Solo lo puede hacer quien ve todos los clientes y puede dar turnos."
        },
        {
          "id": "turnos.crear-servicio",
          "capitulo": "Servicios",
          "titulo": "Crear o cambiar un servicio",
          "pista": "agregar un servicio, cambiar el precio, la duración",
          "texto": "1. Abrí el formulario: Tocá \"Nuevo servicio\", o \"Editar\" en uno que ya existe.\n2. Completá: El nombre (así lo ven tus clientes al reservar), la duración y el precio. Si está incluido en un abono o no se cobra, dejá el precio en 0.\n3. Decí quién lo hace: Si son varios, marcá en Quién lo hace (o Dónde se hace) solo a quienes hacen ese servicio. Al reservar no se ofrece con los demás.\n4. Elegí quién lo reserva: Se reserva online lo muestra en tu página de reservas; Solo lo agendás vos lo deja solo para dar desde el panel.\n5. Guardalo: Tocá \"Crear servicio\" o \"Guardar cambios\"."
        },
        {
          "id": "turnos.cambiar-precios",
          "capitulo": "Servicios",
          "titulo": "Subir varios precios juntos",
          "pista": "aumentar los precios, porcentaje, inflación, actualizar la lista",
          "texto": "En Servicios, tocá \"Cambiar precios\" y poné el porcentaje. Cada servicio muestra cómo queda, redondeado; destildá los que no quieras tocar y confirmá con \"Guardar los precios\".\n\nDato: Los turnos que ya estaban dados quedan con el precio que tenían."
        },
        {
          "id": "turnos.pausar-servicio",
          "capitulo": "Servicios",
          "titulo": "Pausar o borrar un servicio",
          "pista": "dejar de ofrecer un servicio por un tiempo, eliminarlo",
          "texto": "\"Pausar\" lo saca de la página de reservas sin perderlo, y \"Reanudar\" lo vuelve a ofrecer. \"Eliminar servicio\" (dentro de Editar) lo borra.\n\nOjo: El único servicio activo no se puede pausar: sin él no habría nada para reservar. Creá otro antes."
        },
        {
          "id": "turnos.sumar-persona",
          "capitulo": "Equipo y espacios",
          "titulo": "Sumar a alguien al equipo",
          "pista": "agregar un profesional, un empleado, invitar",
          "texto": "1. Abrí el formulario: En Equipo, tocá \"Invitar miembro\".\n2. Completá sus datos: Nombre completo y email.\n3. Elegí su rol: De eso depende qué ve cuando entra al panel; abajo dice para qué es. Si su rol atiende turnos, entra con su agenda, en los días y el horario del negocio.\n4. Invitalo: Tocá \"Enviar invitación\". Le llega un email con el acceso y una contraseña temporal, que también podés copiar. Su agenda aparece como una columna más.\n5. Ajustá su agenda y cómo cobra: Desde la pantalla que sigue, \"Agenda y pago\" abre su ficha: sus días y su horario, dónde atiende y cómo cobra (comisión, sueldo fijo, sueldo más comisión o alquiler, y cada cuánto se le liquida, que es lo que usa Ganancias). Guardalo con \"Guardar cambios\", o tocá \"Listo\" para dejarlo como entró.\n\nOjo: Entra al panel con su usuario y ve solo lo que su rol le permite. Si cambiás su rol o lo sacás del equipo, su cuenta cambia también. El email con el que entra no se cambia desde su ficha. Las invitaciones las manda el dueño del negocio.\n\nDato: El equipo es de los planes Equipo y Centro. En Independiente, que es para quien atiende solo, esta pantalla muestra tu ficha y \"Ver planes\" para pasarte.\n\nPara cambiar sus datos, tocá \"Editar\". \"Sacar del equipo\" lo quita y borra su agenda. Si tiene turnos por delante, primero hay que pasárselos a otra persona: en su ficha, Pasar a… los mueve todos juntos, a la misma hora. La única persona que atiende no se puede sacar."
        },
        {
          "id": "turnos.roles",
          "capitulo": "Equipo y espacios",
          "titulo": "Roles y permisos",
          "pista": "qué puede ver o hacer cada uno, crear un rol",
          "texto": "En Equipo, \"Roles y permisos\" lista los roles: para qué es cada uno y quién lo tiene. Un rol se edita y vale para todos los que lo tienen.\n\n1. Creá el rol: Tocá \"Crear un rol\", ponele un nombre y, si querés, para qué es.\n2. Elegí desde dónde empezar: De cero (solo ve su agenda) o copiando uno que ya existe.\n3. Prendé lo que puede: Cada permiso dice si no lo ve, si ve solo lo suyo o si ve todo.\n4. Guardalo: Tocá \"Crear rol\". Ya se lo podés dar a alguien.\n\nDato: Los roles son de los planes Equipo y Centro.\n\nDato: Quien maneja el equipo sin ser el dueño solo puede dar permisos que su propio rol tiene.\n\nDato: Un rol no se puede eliminar mientras alguien lo tenga: primero pasá a esas personas a otro."
        },
        {
          "id": "turnos.espacios",
          "capitulo": "Equipo y espacios",
          "titulo": "Espacios: salas, cabinas o equipos",
          "pista": "agregar una cabina, un consultorio, una sala",
          "texto": "Está en los negocios que agendan por espacio. Cada espacio tiene su columna en la agenda. \"Agregar\" suma uno (con su nombre y un tipo que se muestra debajo), \"Editar\" lo cambia y \"Eliminar\" lo borra.\n\nDato: La agenda necesita al menos un espacio: el último no se puede eliminar.\n\nDato: Cada espacio cuenta como una agenda del plan: 1 en Independiente, hasta 5 en Equipo y hasta 15 en Centro. Al llegar al tope aparece \"Ver planes\"."
        },
        {
          "id": "turnos.ver-ganancias",
          "capitulo": "Ganancias",
          "titulo": "Ver lo facturado y lo cobrado",
          "pista": "cuánto ganó el negocio, cuánto se le debe a cada uno",
          "texto": "Arriba elegís el período: Hoy, Esta semana, Este mes o Mes pasado.\n\n- Facturado: Lo que valen los turnos atendidos.\n- Cobrado: Lo que se registró como pagado en esos turnos, también las señas.\n- Para el equipo: Lo que le corresponde a cada persona según cómo cobra.\n\nDebajo, una fila por persona: cómo cobra, sus turnos, lo que facturó, lo que le corresponde y si está al día o tiene algo pendiente (a quien nunca le registraste un pago se le cuenta desde que empezó). Tocala para ver su liquidación.\n\nEn Ver como, Tablero muestra lo facturado con su gráfico y una tarjeta por persona, y Libreta pone de un lado lo que entró y del otro lo que es del equipo. La forma que elijas vale también para los gastos y las métricas.\n\nQuien todavía no tiene cargado cómo cobra figura Sin definir: no se le liquida nada hasta que lo cargues. Lo cargás desde su liquidación, con \"Definir cómo cobra\", o desde Equipo.\n\nDato: En el plan Independiente no hay con quién repartir: ves lo facturado, lo cobrado, el promedio por turno y la lista de lo que atendiste.\n\nDato: Lo cobrado es lo registrado en Órbita: lo que se cobró en el local y no se marcó no aparece."
        },
        {
          "id": "turnos.liquidar",
          "capitulo": "Ganancias",
          "titulo": "Pagarle a alguien del equipo",
          "pista": "liquidar, marcar como pagado, deshacer un pago, alquiler",
          "texto": "1. Abrí su liquidación: Tocá a la persona en Ganancias. Se ve la cuenta renglón por renglón y los turnos que la componen.\n2. Registrá el pago: Tocá Marcar como pagado · $…. Queda al día hasta hoy y lo pendiente vuelve a cero.\n\nSi le diste adelantos, se restan solos: la liquidación muestra cuánto le corresponde, cuánto ya le adelantaste y lo que queda por pagarle. Un adelanto que no entra entero queda para la próxima.\n\nSi la persona alquila el lugar, es al revés: ella le paga al negocio, y el botón es Registrar cobro · $….\n\nAbajo de la liquidación está la lista de pagos hechos, del más nuevo al más viejo. Si el último se registró por error, \"Deshacer\" lo borra y lo que cubría vuelve a figurar como pendiente. Solo se puede deshacer el último.\n\n\"Cambiar cómo cobra\" cambia su forma de pago, y \"Avisarle\" arma un mensaje con su liquidación para mandarle por WhatsApp.\n\nDato: Quien solo ve lo suyo ve Mis ganancias: su liquidación, sus pagos y sus adelantos, sin poder registrar ni deshacer pagos."
        },
        {
          "id": "turnos.gastos-y-adelantos",
          "capitulo": "Ganancias",
          "titulo": "Anotar gastos y adelantos",
          "pista": "alquiler, insumos, luz, vale, adelanto de sueldo, cuánto queda limpio, gastos del barbero",
          "texto": "En Ganancias, la parte Gastos junta lo que sale: tocá para anotar uno, con su monto, la fecha y en qué fue. Arriba ves lo que queda de verdad: lo del negocio menos los gastos.\n\nCon equipo podés elegir Gasto del negocio o Adelanto. El adelanto es para una persona y se descuenta solo de su próximo pago.\n\nCada persona del equipo, desde su cuenta, anota sus propios gastos (herramientas, viajes, monotributo) y ve cuánto le queda limpio. Eso es solo suyo: no se resta de lo que gana el negocio.\n\nOjo: Un adelanto que ya se descontó en un pago no se puede borrar. Si estuvo mal, primero hay que deshacer ese pago."
        },
        {
          "id": "turnos.metricas",
          "capitulo": "Ganancias",
          "titulo": "Métricas del negocio y de cada persona",
          "pista": "ocupación, promedio por turno, clientes que vuelven, ausencias, servicio más pedido, comparar el equipo",
          "texto": "En Ganancias, la parte Métricas muestra cómo viene el período y lo compara con la misma cantidad de días del anterior.\n\n- Promedio por turno: Lo facturado dividido por los turnos atendidos.\n- Ocupación: Qué parte del horario de atención estuvo tomada.\n- Clientes que vuelven: De los que vinieron en el período, cuántos ya habían venido o vinieron más de una vez.\n- Ausencias: Los que no vinieron, y qué parte son de los turnos que tenían que venir.\n\nDebajo están lo facturado por día y lo que más se pide. El dueño elige De quién ver los números y compara al equipo lado a lado; quien solo ve lo suyo ve los propios."
        },
        {
          "id": "turnos.activar-facturas",
          "capitulo": "Ganancias",
          "titulo": "Activar la factura electrónica (ARCA)",
          "pista": "facturar, AFIP, ARCA, CAE, punto de venta, monotributo, delegar, IVA",
          "texto": "En Facturas activás la factura electrónica: facturas A, B o C con tu CUIT, sin entrar a la página de ARCA. Es opcional y la sección aparece solo cuando el servicio está habilitado: si no la ves, todavía no está disponible.\n\n- Tocá \"Quiero facturar\".\n- En ARCA, creá un punto de venta para web services (con clave fiscal nivel 3).\n- En ARCA, delegá \"Facturación Electrónica\" al CUIT de Órbita que muestra la pantalla.\n- Completá tus datos fiscales y tocá \"Guardar datos\". Si sos responsable inscripto, elegí también el IVA de tus servicios: 21%, 10,5% o exento. Si no sabés cuál te corresponde, preguntale a tu contador.\n- El equipo de Órbita revisa la delegación y habilita tu CUIT. Después, con \"Probar conexión con ARCA\" ves si falta algo."
        },
        {
          "id": "turnos.facturar-un-turno",
          "capitulo": "Ganancias",
          "titulo": "Facturar un turno, anular y descargar el PDF",
          "pista": "hacer una factura, nota de crédito, PDF, factura pendiente, factura A, consumidor final",
          "texto": "Abrí un turno ya atendido y tocá \"Facturar\". Elegí a nombre de quién y confirmá con \"Emitir factura\": sale por el precio del turno. La letra la elige Órbita según tu condición y la del comprador. Nunca se factura sola, y lo puede hacer quien tiene permiso para cobrar.\n\nCon \"Descargar PDF\" bajás la factura con su CAE y su código QR. Para anularla usá \"Anular con nota de crédito\": es por el total y no se puede deshacer.\n\nSi ARCA no responde, la factura queda pendiente: tocá \"Reintentar\" más tarde y no se duplica. Todo lo emitido está en Facturas, y desde ahí también se anula."
        },
        {
          "id": "turnos.reglas",
          "capitulo": "Reservas",
          "titulo": "Reglas de reserva",
          "pista": "anticipación, confirmar a mano, pedir seña, política de cancelación, flexible, firme",
          "texto": "Arriba elegís cómo querés trabajar: Flexible, Equilibrado o Firme. Cada uno trae su seña, su plazo para cancelar o cambiar, cuánto esperás a quien llega tarde y cómo se confirma el turno. No toca las demás reglas.\n\nEn Ajustá lo que quieras está cada regla con lo que vale hoy. Tocá una para cambiarla: elegís un valor de la lista o escribís el tuyo en Otro. Si lo que queda no coincide con un estilo, figura como A tu manera.\n\n- Horarios: La anticipación mínima, hasta cuánto antes se ve la agenda, cada cuánto se ofrecen horarios y el margen entre turnos.\n- Confirmación: Automática, o La reviso yo: el turno queda pendiente hasta que lo aceptás desde la agenda.\n- Seña: Pedir seña para reservar: un porcentaje del precio o un monto fijo. Se cobra online si lo prendés en Pagos; si no, se coordina y se registra ahí.\n- Cancelaciones: Hasta cuándo se cancela sin cargo, si se puede cambiar el turno de día y cuántas veces, qué pasa con la seña y la tolerancia si alguien llega tarde.\n- Lista de espera: Si un horario está lleno, se anotan. Si alguien cancela, el primero que esperaba se queda con el lugar.\n\nAbajo, Lo que leen tus clientes es tu política ya escrita: \"Copiar el texto\" la copia para pegarla en WhatsApp, Instagram o un cartel. Arriba, Ver como cliente muestra cómo queda la reserva.\n\nLos cambios se guardan con \"Guardar cambios\" en la barra de abajo, y \"Descartar\" vuelve a lo guardado. Valen para las reservas nuevas."
        },
        {
          "id": "turnos.recordatorio-automatico",
          "capitulo": "Reservas",
          "titulo": "El recordatorio automático",
          "pista": "avisar antes del turno, que no falten, recordatorio por email o WhatsApp",
          "texto": "Recordatorios y mensajes se ve como un chat: cada globo es un mensaje, en el orden en que llegan. El que dice “horas antes” es el Recordatorio automático: le llega solo a cada persona antes de su turno confirmado, con el link para cancelar o cambiar.\n\n- No sale: No se manda nada.\n- Por email: Gratis, a quien dejó su email al reservar.\n- Por WhatsApp: Desde el número del negocio. Hace falta tener WhatsApp Business conectado (más abajo en la misma pantalla), y Meta cobra cada mensaje a la cuenta del negocio. A quien no tiene un celular que se pueda usar le llega por email.\n\nTocá el globo para elegir cómo sale y cuánto antes: un valor de la lista o las horas que escribas, hasta 72. El texto de este mensaje es fijo. Se guarda con \"Guardar cambios\".\n\nDato: Por WhatsApp, el mensaje lo tiene que aprobar Meta: la pantalla dice si ya está aprobado. Mientras tanto, o si Meta lo pausa, sale por email."
        },
        {
          "id": "turnos.que-avisa-orbita",
          "capitulo": "Reservas",
          "titulo": "Qué correos manda Órbita y cómo apagarlos",
          "pista": "emails automáticos, avisos al dueño, avisos al barbero, muchos correos, turno sin confirmar, resumen de la semana, turnos de hoy, gracias por venir",
          "texto": "En Recordatorios y mensajes, al costado del chat (abajo en el celular), están los correos que salen solos, sin costo, agrupados según quién los recibe. Tocá uno para prenderlo o apagarlo: se guarda en el momento.\n\n- A tus clientes, siempre: Cuando reservan, cuando se confirma, cuando cambia el horario, cuando se cancela, cuando les toca un lugar de la lista de espera, cuando pagan la seña con Mercado Pago y, una sola vez, si la seña no entró. Si faltan 2 horas y nadie les confirmó el turno, les decimos que se comuniquen antes de ir. Estos no se apagan. La confirmación y el recordatorio llevan tu dirección con el mapa y un link para guardar el turno en Google Calendar: la dirección se carga en Configuración, en los datos del negocio.\n- A tus clientes, si querés: Gracias por venir, al día siguiente, con el link para sacar otro turno. Te esperábamos, a quien faltó: viene apagado. Si ese mensaje ya sale solo por tu WhatsApp, no se repite por correo.\n- A vos: Por confirmar, cancelados y cambiados es lo que necesita que hagas algo: si un turno pasa 3 horas sin confirmar, te lo recordamos. Turnos ya confirmados son los que entran confirmados y las señas que te pagan: si tenés muchos por día, podés apagar solo ese. Además, los turnos de hoy a las 7 de la mañana y, los lunes, cómo fue la semana.\n- A tu equipo: A cada persona, solo lo suyo: los turnos de su agenda, sus turnos de hoy, los pagos y adelantos que le registrás en Ganancias y su semana.\n\nDato: Al equipo le llegan recién cuando entró con su cuenta (Equipo → invitar). Al email escrito en una ficha sin cuenta no se le manda nada.\n\nDato: Quien tiene la app en el celular recibe también una notificación de cada turno. Si su rol solo ve su agenda, le llegan únicamente los suyos."
        },
        {
          "id": "turnos.costo-de-whatsapp",
          "capitulo": "Reservas",
          "titulo": "Cuánto cuestan los recordatorios por WhatsApp",
          "pista": "precio por mensaje, cobro de Meta, cuánto se gasta por mes, mensajes gratis",
          "texto": "Los mensajes que salen solos desde tu WhatsApp Business los cobra Meta, en dólares, a la tarjeta que cargás en tu cuenta de Meta. Órbita no te cobra los mensajes.\n\nEn Recordatorios y mensajes está el precio de cada uno. Cuánto sería por mes abre una tabla, de 100 a 1.000 recordatorios. Meta puede cambiar los precios: el dato final está en su cuenta.\n\nDato: El recordatorio por email es gratis, y los mensajes que mandás vos desde tu WhatsApp con un toque tampoco los cobra Meta."
        },
        {
          "id": "turnos.manejar-por-whatsapp",
          "capitulo": "Reservas",
          "titulo": "Manejar tu negocio por WhatsApp",
          "pista": "escribirle a Orbi, el lunes no trabajo, cerrar un día, cambiar un precio, varios negocios con el mismo celular",
          "texto": "Le escribís a Orbi al WhatsApp de Órbita desde el celular que cargaste en tu negocio y te reconoce solo. El número está en Recordatorios y mensajes, en Manejá tu agenda por WhatsApp. Tus clientes no ven esa charla.\n\n- Preguntarle: Qué turnos hay hoy o el viernes, qué horarios quedan libres, cuánto se facturó y qué servicios hay.\n- Cerrar o abrir la agenda: «El lunes no trabajo» cierra el día, entero o en un rato, para todos o para una persona. Si ya había turnos, te avisa cuántos: no los cancela solo.\n- Turnos: Anotar uno, moverlo, cancelarlo o marcar que vino o que faltó.\n- Servicios y plata: Cambiar un precio o la duración, sumar un servicio, anotar un gasto o un adelanto.\n\nAntes de cambiar algo te muestra qué va a hacer y espera que toques Confirmar.\n\nSi con el mismo celular tenés más de un negocio, Orbi te pregunta con cuál seguir. También podés nombrarlo («en la barbería, el lunes no trabajo») o escribirle «cambiar de negocio».\n\nDato: Es del Avanzado y también anda en los días de prueba. Lo usan el dueño y los administradores; otro celular se suma con el código de Sumar otro número."
        },
        {
          "id": "turnos.whatsapp-y-orbi",
          "capitulo": "Reservas",
          "titulo": "Conectar WhatsApp y que Orbi conteste",
          "pista": "WhatsApp Business, número del negocio, respuestas automáticas",
          "texto": "1. Conectá el número: En Recordatorios y mensajes, en WhatsApp Business, tocá \"Conectar con Meta\". Conviene hacerlo desde la computadora, con el celular a mano: iniciás sesión con Facebook, escribís el número de tu app WhatsApp Business, elegís tu negocio y escaneás con el celular el código QR que muestra la ventana de Meta (te llega un mensaje de Facebook Business para hacerlo). Te pregunta si querés compartir tus chats anteriores: lo elegís vos. Ahí mismo hay un video corto con lo que se puede hacer y estos pasos. La app del celular sigue funcionando igual.\n2. Prendé a Orbi, si querés: Con el número conectado aparece Orbi en WhatsApp: contesta con los servicios, los precios y los horarios libres, y saca el turno él mismo. Es del Avanzado, que se suma a cualquier plan; Centro ya lo trae.\n3. Dale indicaciones: Opcional: escribí cómo querés que conteste y tocá \"Guardar indicaciones\".\n\nTodo lo que escribe Orbi se ve en la app WhatsApp Business. Para desconectar el número, \"Desconectar\"."
        },
        {
          "id": "turnos.orbi-saca-turnos",
          "capitulo": "Reservas",
          "titulo": "Orbi saca turnos por WhatsApp",
          "pista": "que Orbi agende, reservar por WhatsApp, audios, notas de voz, cancelar por WhatsApp",
          "texto": "Con Orbi prendido, Orbi no solo ofrece horarios: saca el turno. Pregunta el servicio, el día, el horario (y con quién, si atienden varios) y el nombre y apellido. Antes de reservar siempre confirma los datos y el precio, y solo reserva si la persona dice que sí.\n\nEl turno sigue tus Reglas de reserva, igual que el sitio: si confirmás a mano queda Por confirmar; si cobrás la seña con Mercado Pago, Orbi le manda el link para pagarla; si no, le dice que la seña se coordina con vos. Queda en la agenda con el teléfono de WhatsApp de la persona.\n\nOrbi también muestra, cambia o cancela los turnos que esa persona sacó por WhatsApp desde su mismo número, con los plazos de tus reglas. Si ya pasó el plazo, no lo hace: deja de contestar en ese chat y te avisa para que lo resuelvas vos.\n\nDato: Orbi entiende notas de voz de hasta 2 o 3 minutos: las pasa a texto y contesta como si se lo hubieran escrito. En la bandeja se ven escritas, con un micrófono adelante."
        },
        {
          "id": "turnos.mensajes-whatsapp",
          "capitulo": "Reservas",
          "titulo": "Los mensajes de WhatsApp de cada turno",
          "pista": "escribirle a un cliente, pedir que confirme, gracias por venir, cambiar el texto",
          "texto": "Hay un mensaje armado para cada estado del turno: Pedir que confirme, Recordatorio, Gracias por venir, No vino y Turno cancelado. Desde el detalle de un turno, el botón de WhatsApp abre tu WhatsApp con el mensaje que corresponde, listo para mandar.\n\n1. Abrí el mensaje: En Recordatorios y mensajes, tocá el globo del que querés cambiar.\n2. Escribilo a tu manera: Tocá un dato (el nombre, la hora, el servicio, el link) para sumarlo donde está el cursor. El globo muestra cómo queda.\n3. Guardalo: Tocá \"Guardar cambios\". \"Volver al texto sugerido\" recupera el original.\n\nDato: Así los mandás vos desde tu WhatsApp, con un toque: no pasan por Meta y andan con cualquier WhatsApp, conectado o no."
        },
        {
          "id": "turnos.mensajes-que-salen-solos",
          "capitulo": "Reservas",
          "titulo": "Que los mensajes de después del turno salgan solos",
          "pista": "mensajes automáticos, gracias por venir automático, revisión de Meta, plantilla aprobada",
          "texto": "Con WhatsApp Business conectado, Gracias por venir, No vino y Turno cancelado pueden salir solos: cuando marcás el turno como atendido, cuando marcás que no vino o cuando se cancela. Salen de 9 a 21 h, una vez por turno.\n\n1. Mandalo a revisión: Abrí el mensaje, escribilo como quieras y tocá \"Enviar a revisión de Meta\". Meta revisa cada texto antes de dejarlo salir solo: suele tardar unos minutos, a veces un día.\n2. Prendelo: En Cómo sale, elegí Sale solo. Debajo dice cómo va: en revisión, aprobado o rechazado.\n\nOjo: Si cambiás el texto, hay que mandarlo a revisión otra vez. Mientras Meta revisa el nuevo, sale el que ya tenías aprobado; si no había ninguno aprobado, no sale nada solo. Pedir que confirme y Recordatorio no salen solos: para eso está el recordatorio automático."
        },
        {
          "id": "turnos.senas",
          "capitulo": "Reservas",
          "titulo": "Las señas por cobrar",
          "pista": "quién debe la seña, cobrar señas",
          "texto": "En Pagos están las señas de los próximos turnos que todavía no se pagaron. La fecha abre el turno y \"Registrar\" la marca como pagada.\n\nSi el negocio no pide seña, la pantalla lo dice y \"Pedir seña desde Reglas de reserva\" lleva a configurarla.\n\nDato: Para cobrarla online, en Cobro online tocá \"Conectar Mercado Pago\" y prendé Cobrar la seña online. La plata va directo a tu cuenta."
        },
        {
          "id": "turnos.tarjeta-de-fidelidad",
          "capitulo": "Avanzado",
          "titulo": "La tarjeta de fidelidad",
          "pista": "tarjeta de sellos, el séptimo corte gratis, premio por volver, fidelizar",
          "texto": "En Avanzado → Tarjeta de fidelidad con Con sellos, elegís qué turno es el de regalo (por ejemplo El 7.º, o cualquier otro número), si sale gratis o con descuento y qué servicios suman. Al costado ves la tarjeta como la ve la persona. Cuando esté a tu gusto, tocá \"Encender\": queda guardada y encendida. Lo que cambies después se guarda con \"Guardar cambios\".\n\nCada turno que marcás como Atendido es un sello. Con la tarjeta llena, el próximo turno que reserve sale con el premio solo, sin que nadie tenga que acordarse; si pedís seña, baja en la misma proporción. La persona ve su tarjeta en el link de su turno.\n\nDato: No está en los rubros de salud, salvo medicina alternativa. La tarjeta es de la persona, no del dispositivo: se reconoce por el teléfono o el email con que reserva, igual que su ficha en Clientes. Las faltas y los turnos cancelados no suman."
        },
        {
          "id": "turnos.puntos-y-premios",
          "capitulo": "Avanzado",
          "titulo": "Puntos y premios",
          "pista": "sumar puntos, canjear premios, programa de puntos, puntos que vencen, regalar un producto",
          "texto": "Es el otro modo de la tarjeta de fidelidad: en lugar de sellos, cada turno da puntos y la persona los cambia por premios. Se usa uno o el otro. Está en barbería, peluquería, uñas, pestañas y cejas, depilación, estética, spa, estilistas, electroestética y medicina alternativa, con el Avanzado.\n\n1. Elegí Con puntos: En Avanzado → Tarjeta de fidelidad, en ¿Cómo premiás?\n2. Decí cuántos puntos da un turno: Uno solo para todos o, si querés, otra cantidad en cada servicio. Con 0, ese servicio no suma.\n3. Cargá los premios: Con \"Agregar premio\", o con \"Traer del catálogo\" si ya tenés productos ahí. Al lado ves cuántos turnos hacen falta para cada uno.\n4. Elegí la bienvenida y el vencimiento: Los puntos pueden vencer a los 6 meses, al año o nunca. Un mes antes de que venzan sale un correo a quien dejó su email.\n5. Encendela: Tocá \"Encender\", arriba. Queda guardada como la ves.\n\nLos puntos se suman solos cuando marcás el turno como Atendido. Para dar un premio, abrí la ficha de la persona en Clientes y tocá \"Canjear\": ahí también están sus movimientos y, con \"Sumar o restar\", lo que corregís a mano, siempre con un motivo. La persona ve su saldo y los premios en el link de su turno.\n\nDato: Canjea quien puede dar turnos; sumar o restar a mano, solo quien puede cambiar la configuración. Los turnos atendidos antes de prenderlo no dan puntos, y quien no dejó teléfono ni email no tiene ficha, así que no suma."
        },
        {
          "id": "turnos.membresias",
          "capitulo": "Avanzado",
          "titulo": "Membresías: que paguen por mes",
          "pista": "membresía, abono mensual, pagar por mes, plan de cortes, cobrar una membresía por alias, quién no pagó la membresía, renovar, vencimiento",
          "texto": "En Avanzado → Membresías armás una o varias: la persona paga una vez por mes y sus turnos ya están incluidos. No está en tatuajes, y en salud va solo en algunos rubros, como kinesiología.\n\n1. Armala: Con \"Agregar\" sumás una: su nombre, el precio por mes y, en ¿Qué incluye?, qué servicios entran y cuántas veces (o sin límite). Podés contar cada servicio aparte con \"Incluir algo más\".\n2. Ajustala si querés: En Días, horarios y extras elegís qué días y a qué hora vale, con quién, si lo que no usa pasa al mes siguiente y si hay descuento en lo demás.\n3. Decí cómo te la pagan: En ¿Cómo te la pagan? escribís tu alias o lo que arregles. Mercado Pago es opcional: solo si lo tenés conectado y lo dejás prendido.\n4. Encendela: Tocá \"Encender\", arriba. Si las mostrás en tu página, las piden desde ahí.\n\nPara dársela a alguien, abrí su ficha en Clientes y tocá \"Darle una\". Cada vez que te paga, tocá \"Registrar pago\": cuánto, cómo (transferencia, efectivo, tarjeta, Mercado Pago u otro), qué día y por cuántos meses. Si te equivocaste, \"Deshacer\" saca ese pago. Ahí también se pone en pausa con \"Pausar\", se sigue con \"Retomar\" y se termina con \"Dar de baja\".\n\nEn Clientes, el filtro Con membresía muestra quién la tiene, hasta cuándo y quién tiene que pagar. En Ganancias, lo que entró por membresías va aparte de los turnos.\n\nCuando reserva un turno que entra en su membresía, sale sin cargo y sin seña, y ve cuántos le quedan. Si lo cancela, lo recupera. Unos días antes de que venza le llega un correo, si dejó su email.\n\nDato: Si cambiás el precio o lo que incluye, vale desde el próximo pago de cada uno. Todavía no hay débito automático: cada mes se paga y se anota."
        },
        {
          "id": "turnos.qr-del-mostrador",
          "capitulo": "Avanzado",
          "titulo": "El QR del mostrador",
          "pista": "cartel con QR, código QR fijo, canjear puntos en el local, vine sin turno, orden de llegada, reseñas de Google, pedir reseña",
          "texto": "En Avanzado → QR del mostrador bajás un cartel con \"Descargar cartel\" (o \"Solo el QR\") y lo dejás a la vista. El QR es siempre el mismo: lo imprimís una vez. Tocá \"Encender\" para que funcione.\n\nQuien lo escanea con la cámara, sin bajar nada, ve sus puntos y su membresía, avisa que vino sin turno, te deja una reseña en Google o reserva.\n\nLo que pide te aparece en Resumen y en Agenda, en Esperan tu respuesta, con un número: es el mismo que la persona ve en su celular. Escanear no suma ni descuenta nada, eso pasa cuando lo aceptás:\n\n- Quiere ver lo suyo y no dejó email: fijate que el número sea el de su celular y tocá \"Sí, es\".\n- Quiere un premio: con \"Entregar\" se le descuentan los puntos; con \"Rechazar\" queda todo como estaba.\n- Vino sin turno: \"Darle un turno\" te abre uno a su nombre, y \"Ya lo atendí\" lo anota como atendido.\n- Pidió una membresía: \"Anotar el pago\" la deja activa.\n\nPara las reseñas, pegá una sola vez tu enlace en ¿Dónde te dejan una reseña? Lo encontrás en la app de Google Maps, en tu negocio, en Pedir reseñas. También se lo mostramos en el link de su turno después de atenderlo.\n\nOjo: No des puntos ni premios por una reseña: Google no lo permite y las puede borrar."
        },
        {
          "id": "turnos.regla-para-quien-falta",
          "capitulo": "Avanzado",
          "titulo": "La regla para quien falta",
          "pista": "clientes que faltan sin avisar, ausentes, pedir seña, bloquear reservas",
          "texto": "En Avanzado → Regla para quien falta: a quien faltó sin avisar (un turno marcado Ausente), el próximo turno que reserve por tu página le queda Por confirmar y con la seña que elijas (30%, 50%, todo u otro porcentaje). Con las faltas que pongas de tope, la página ya no le toma el turno y le pide que te escriba.\n\nDato: Las faltas se cuentan desde la última vez que vino: si volvés a atenderlo, arranca de cero. Los turnos que das vos desde el panel no cambian."
        },
        {
          "id": "turnos.te-toca-volver",
          "capitulo": "Avanzado",
          "titulo": "Te toca volver: el aviso por WhatsApp",
          "pista": "mantenimiento, service de pestañas, recordar que vuelva, cuándo debe venir de nuevo",
          "texto": "En Avanzado → Te toca volver tocás cada servicio y elegís cada cuánto conviene volver (por ejemplo, el service de pestañas cada 3 semanas). \"Usar sugeridos\" completa los tiempos típicos y después los ajustás. Con \"Encender\" queda guardado y encendido.\n\nCuando se cumple ese tiempo y la persona no volvió ni tiene otro turno, le llega un WhatsApp con el botón para reservar. Sale solo, de 10 a 20 h y una vez por visita. En la misma pantalla está la lista de a quiénes les toca hoy, con \"Escribirle\" para mandarle un mensaje vos.\n\nOjo: Con tu WhatsApp conectado, al encender la función se pide a Meta el mensaje (o con \"Crear el mensaje\"); Meta lo revisa una vez y hasta que lo aprueba no sale ningún aviso. Si no conectaste WhatsApp, le llega por correo a quien dejó su email."
        },
        {
          "id": "turnos.catalogo-online",
          "capitulo": "Avanzado",
          "titulo": "El catálogo online",
          "pista": "vender productos, mostrar productos en la página, pomadas, esmaltes, catálogo",
          "texto": "En Avanzado → Catálogo online mostrás en tu página de reservas los productos que vendés en el local (por ejemplo, pomadas o aceite para barba). Podés \"Empezar con ejemplos\" de tu rubro y cambiarlos, o \"Empezar de cero\".\n\nPara sumar uno completá nombre y precio (la foto, la descripción y la categoría son opcionales; la foto se carga con \"Subir foto\") y tocá \"Agregar producto\". Tocá uno de la lista para cambiarlo, moverlo con \"Subirlo\" o \"Bajarlo\", o sacarlo con \"Borrarlo\". Si se te acabó, elegí \"Se terminó\" y deja de verse. Con \"Encender\", arriba, el catálogo aparece en tu página; lo que cambies después llega al tocar \"Guardar cambios\".\n\nTus clientes ven cada producto con el botón \"Pedirlo por WhatsApp\", que les arma el mensaje con el producto y el precio, y la aclaración de que lo retiran en el local o se lo llevan en su próximo turno. No hay carrito ni cobro online.\n\nSi Orbi contesta tu WhatsApp, también conoce esos productos: dice cuáles hay y cuánto salen, y cuando alguien quiere uno te pasa el chat para que lo separes.\n\nDato: Si tu negocio no tiene WhatsApp cargado en los datos del negocio, el botón no aparece. No está en consulta médica, centro médico, clínica, psicología ni fonoaudiología; en los demás rubros de salud va solo con productos de venta libre, sin medicamentos."
        },
        {
          "id": "turnos.datos-del-negocio",
          "capitulo": "Configuración",
          "titulo": "Los datos del negocio, el link y el QR",
          "pista": "cambiar el nombre, la dirección, el WhatsApp o el logo, compartir el link de reservas, QR para el mostrador",
          "texto": "En Configuración → Datos del negocio están el nombre, la descripción, el logo, la dirección, el WhatsApp, el email y el Instagram. Es lo que se ve en tu página de reservas.\n\nPara el logo, tocá \"Subir logo\" y elegí la imagen. Los cambios quedan al tocar \"Guardar cambios\"; \"Descartar\" vuelve a lo último guardado.\n\nArriba está tu link de reservas: \"Copiar link\" lo copia para compartirlo, y \"Ver QR\" muestra el código para el mostrador, que se baja con \"Descargar PNG\".\n\nSi todavía no confirmaste el email de tu cuenta, ahí mismo aparece el aviso para pedir el código y confirmarlo.\n\nDato: Si atendés solo a domicilio, dejá la dirección vacía."
        },
        {
          "id": "turnos.apariencia",
          "capitulo": "Configuración",
          "titulo": "Cómo se ve la página de reservas",
          "pista": "cambiar el diseño, los colores, la letra, la foto de portada, la plantilla",
          "texto": "En Configuración → Apariencia elegís la plantilla y, debajo, los Colores, la Tipografía, los Bordes y botones y la Portada. La vista previa muestra cada cambio antes de guardarlo.\n\nNada cambia en tu página hasta que tocás \"Guardar cambios\".\n\nDato: El nombre, la descripción y el logo no se cambian acá: salen de Datos del negocio."
        },
        {
          "id": "turnos.dominio-y-suscripcion",
          "capitulo": "Configuración",
          "titulo": "El dominio y la suscripción",
          "pista": "usar mi propio dominio, pagar Órbita, ver mi plan, cambiar de plan, sumar agendas, cuentas del equipo, contratar el Avanzado, sacar el Avanzado, cuánto sale Orbi",
          "texto": "En Configuración → Dominio ves la dirección de tu página y podés conectar un dominio propio (por ejemplo, uno de NIC Argentina).\n\nEn Configuración → Suscripción ves tu plan de Órbita, cuánto pagás por mes, lo que usás y tus pagos. Ahí también cambiás de plan y lo activás con débito automático de Mercado Pago.\n\nAbajo de todo, \"Dar de baja\" corta el débito y tu página deja de verse. Los turnos ya dados no se cancelan solos. Durante 60 días, \"Recuperar mi negocio\" lo deja como estaba; después se borra.\n\nEl plan es según cuántos atiendan:\n\n- Independiente: una agenda, solo tu cuenta.\n- Equipo: hasta 5 agendas y una cuenta para cada uno.\n- Centro: hasta 15 agendas y 15 cuentas, con el Avanzado incluido.\n\nLos tres incluyen la seña con Mercado Pago, la lista de espera y la regla para quien falta.\n\nEl Avanzado se suma a Independiente o a Equipo por un monto fijo por mes, que ves en la tarjeta Avanzado de Suscripción: Orbi contesta tu WhatsApp y saca turnos, y corren Te toca volver, la tarjeta de fidelidad y el catálogo. Ahí mismo lo sumás o tocás \"Sacar el Avanzado\". Si lo sacás, lo que configuraste queda guardado.\n\nDato: Durante la prueba gratis tenés todo, con el Avanzado incluido, y en esa tarjeta ves lo que hizo: los mensajes que contestó Orbi y los turnos que sacó. Si no lo sumás, se apaga al terminar la prueba. Si lo que armaste no entra en el plan que elegiste, para activarlo elegí uno más grande o desactivá lo que no uses."
        },
        {
          "id": "turnos.horarios",
          "capitulo": "Configuración",
          "titulo": "El horario de atención",
          "pista": "cambiar el horario, qué días abro, horario de mañana y tarde",
          "texto": "En Configuración → Horarios elegís El mismo todos los días o Un horario por día, los días que abrís y el horario de cada uno (mañana y tarde, si cortás al mediodía). \"Copiar a los demás días\" repite un horario en todos los que abrís.\n\nSe guarda con \"Guardar cambios\": la agenda y la reserva del sitio usan el horario nuevo enseguida.\n\nDato: Cada persona o espacio puede tener un horario propio, dentro del del negocio: se elige en Equipo o en Espacios."
        },
        {
          "id": "turnos.dias-especiales",
          "capitulo": "Configuración",
          "titulo": "Feriados, días especiales y vacaciones",
          "pista": "cerrar un día, feriado, horario distinto un día, me voy de vacaciones",
          "texto": "Consejo: Esto cierra todo el negocio. Para una sola persona o unas horas, usá Cerrar un rato en la Agenda.\n\nEn Horarios, en Días especiales y feriados, tocá \"Agregar día\", elegí la fecha y si ese día está Cerrado o tiene Otro horario. \"Quitar\" lo borra.\n\nPara cerrar varios días seguidos sin tocar el horario de siempre, tocá \"Me voy de vacaciones\" y elegí desde cuándo hasta cuándo.\n\nDato: Esos días dejan de poder reservarse en el sitio y se ven cerrados en la agenda. Los turnos que ya estaban dados no se cancelan solos: movelos o cancelalos desde la agenda."
        },
        {
          "id": "turnos.reservar-desde-el-sitio",
          "capitulo": "El sitio de reservas",
          "titulo": "Cómo reserva un cliente desde el sitio",
          "pista": "reservar online, los pasos de la reserva, sin registrarse",
          "texto": "En la página del negocio, \"Reservar turno\" abre la reserva. No hace falta registrarse.\n\n1. El servicio: Elige qué se quiere hacer. El precio que ve es el final.\n2. Con quién o dónde: Si hay más de una agenda, elige con quién atenderse o \"Cualquiera disponible\", que es la opción con más horarios.\n3. Día y horario: Solo se ofrecen los horarios libres en que entra el servicio, según el horario del negocio y las reglas de reserva.\n4. Sus datos: Nombre y apellido, celular y, si quiere, email (ahí le llegan la confirmación y el link para cambiar el turno). Si entró con su cuenta, el nombre y el email ya están escritos.\n5. Confirmar: Toca \"Confirmar reserva\".\n\nAl terminar ve su turno Confirmado, o Por confirmar si el negocio confirma a mano, con un QR y los botones \"Ver mi turno\", \"Agregar al calendario\", \"Cómo llegar\" y \"Compartir por WhatsApp\". En el panel el turno aparece en la agenda.\n\nDato: Si el negocio pide seña y cobra online, al terminar aparece Pagar la seña con Mercado Pago (también en el link del turno). Si no, el sitio dice que se coordina con el negocio."
        },
        {
          "id": "turnos.cambiar-o-cancelar-desde-el-sitio",
          "capitulo": "El sitio de reservas",
          "titulo": "Cómo cambia o cancela su turno un cliente",
          "pista": "el cliente quiere reprogramar o cancelar, el link del turno",
          "texto": "Con el link de su turno (está en el email de confirmación y en \"Ver mi turno\") la persona ve su turno y puede:\n\n- Cambiar el horario: \"Cambiar el horario\", elige otro día y hora libres y toca \"Cambiar\".\n- Cancelar: \"Cancelar el turno\" y \"Sí, cancelar\". El horario queda libre.\n\nDato: Solo puede hacerlo dentro del plazo y las veces que permiten las Reglas de reserva. Fuera de eso, tiene que escribirle al negocio."
        },
        {
          "id": "turnos.mis-turnos",
          "capitulo": "El sitio de reservas",
          "titulo": "Mis turnos: la cuenta del cliente",
          "pista": "el cliente quiere ver todos sus turnos, cuenta, iniciar sesión",
          "texto": "En \"Mis turnos\" el cliente entra con su cuenta del sitio (la misma de la tienda del negocio) y ve sus turnos Próximos y Anteriores.\n\nUn turno queda en su cuenta si lo reservó con la sesión abierta, o si lo guarda desde su link con \"Guardar en Mis turnos\" (o \"Ingresar y guardar en Mis turnos\" si todavía no entró).\n\nDato: Los turnos que da el negocio a mano no aparecen solos en su cuenta: se guardan desde el link del turno, que le llega por email."
        }
      ]
    },
    {
      "modulo": "gimnasio",
      "nombre": "Gimnasio",
      "temas": [
        {
          "id": "gimnasio.secciones",
          "capitulo": "El panel de Gimnasio",
          "titulo": "Las secciones del panel",
          "pista": "dónde está cada cosa del gimnasio",
          "texto": "Todo está en la barra de la izquierda, agrupado en Hoy, Negocio y Reservas, más Calendarios y Configuración.\n\n- Clases: Las clases de cada día con quién viene, el check-in y la lista de espera, y la grilla semanal.\n- Alumnos o socios: Cada persona con su plan, cuándo vence y su asistencia.\n- Ingresos: Lo que entró por planes y clases sueltas, mes contra mes.\n- Equipo: Quién da cada actividad y su color en la grilla.\n- Actividades y salas: Lo que se dicta, con su duración y su cupo, y dónde.\n- Planes y precios: Clase de prueba, clase suelta, packs y membresías.\n- Reglas de reserva: Hasta cuántos días antes se reserva y hasta cuándo se cancela.\n- Días sin clases: Feriados, vacaciones o cierres.\n- Recordatorios y mensajes: Los mensajes que les llegan a los alumnos.\n- Pagos: Cómo cobra el negocio.\n- Calendarios (.ics): La grilla en Google Calendar y los cierres de otro calendario.\n- Configuración: Los datos del negocio y los horarios.\n\nArriba a la derecha está la campanita: avisa las clases de hoy con gente esperando lugar, las que ya están completas, los planes que vencen en los próximos días y las clases de la grilla que quedaron sin profe. Cada aviso lleva directo a la clase o a la ficha.\n\nDato: Clases, Alumnos o socios, Planes y precios, Días sin clases y los Horarios (en Configuración) ya guardan en el sistema de reservas del negocio. Mientras se conecta el resto, una franja arriba avisa cuando una sección todavía no guarda: lo que se cambie ahí no queda guardado."
        },
        {
          "id": "gimnasio.datos-viejos",
          "capitulo": "El panel de Gimnasio",
          "titulo": "Si el panel avisa que no pudo actualizar",
          "pista": "se cortó internet, los datos están viejos, no carga",
          "texto": "El panel se actualiza solo: cada minuto vuelve a leer el día que estás mirando, así lo que alguien reserva desde el sitio aparece sin tocar nada.\n\nSi arriba aparece una franja que dice No pudimos actualizar los datos, la última lectura falló (se cortó la conexión o el servidor no contestó) y lo que ves puede estar viejo. Tocá \"Actualizar\" antes de seguir.\n\nDato: Mientras el panel guarda un cambio, la pantalla queda un momento sin poder tocarse: es para que no se anote o se libere algo sobre datos viejos."
        },
        {
          "id": "gimnasio.clases-del-dia",
          "capitulo": "Clases",
          "titulo": "Las clases del día",
          "pista": "ver quién viene hoy o otro día",
          "texto": "En Clases, con \"Día\" elegido, arriba está la tira de días: tocás uno para ver sus clases, las flechas pasan de semana y \"Hoy\" vuelve al día de hoy. Un puntito abajo de un día quiere decir que ese día alguien espera lugar.\n\nCada clase dice su hora, la actividad, el profe, la sala y una barra con los lugares tomados. Al costado puede tener En curso, cuántos están en espera o, si ya pasó, cuántos vinieron. Tocás la clase para abrirla.\n\nConsejo: Para ver la semana entera como se repite, tocá \"Grilla semanal\"."
        },
        {
          "id": "gimnasio.anotar",
          "capitulo": "Clases",
          "titulo": "Anotar a alguien en una clase",
          "pista": "reservar un lugar a mano, para alguien nuevo o para varias personas, con su plan o cobrando aparte",
          "texto": "1. Abrí la clase: Desde Clases, tocá la clase del día que corresponda.\n2. Elegí a la persona: En \"Anotar\", elegí a un alumno o socio de la lista, o \"Alguien nuevo…\" y cargá su nombre y su celular con el código de área: con el celular se la reconoce la próxima vez. Si dos personas se llaman igual, la lista muestra el celular de cada una.\n3. Elegí cuántos lugares: Si viene con amigas o amigos, en \"Lugares\" elegís cuántos ocupa (hasta los que quedan).\n4. Mirá cómo paga: En \"Cómo paga\" el panel ya propone lo que corresponde: con su plan, si tiene uno que cubre esa clase (dice cuál y, si es un pack, cuántas clases le quedan); si no, se cobra aparte, con el precio de la clase suelta. Si todavía no usó su clase de prueba, también se puede elegir.\n5. Anotala: Tocá \"Anotar\". Aparece en la lista de anotados de esa clase, y el aviso dice cómo quedó su plan o cuánto se le cobra.\n\nOjo: Si tiene un plan y esa clase no se la cubre (venció, no le quedan clases en el pack o ya usó las de esa semana), el panel dice por qué antes de anotarla: se puede igual, cobrándole la clase aparte.\n\nDato: Una membresía cubre un solo lugar por clase: si viene con alguien, anotá a esa persona por separado para que use su plan.\n\nDato: Si la clase se llenó mientras la mirabas (alguien reservó desde el sitio), el panel avisa que no queda lugar y muestra la clase como está."
        },
        {
          "id": "gimnasio.como-paga",
          "capitulo": "Clases",
          "titulo": "Cómo paga cada lugar",
          "pista": "con su plan, se cobra aparte, clase de prueba, sin definir, corregir cómo pagó una clase",
          "texto": "En la lista de anotados de una clase, al lado de cada persona, un botón dice cómo paga ese lugar: Con su plan, Aparte o Prueba.\n\n- Con su plan: Se le descuenta una clase del pack, o cuenta entre las de esa semana de su membresía.\n- Se cobra aparte: No toca su plan: se le cobra la clase suelta, una por cada lugar.\n- Clase de prueba: Gratis, una sola vez por persona y para un solo lugar.\n\n1. Tocá el botón de su fila: El que dice cómo paga hoy ese lugar.\n2. Elegí: En \"Cómo paga\" aparecen solo las opciones que esa persona puede usar; si su plan no cubre la clase, abajo dice por qué.\n3. Guardá: Tocá \"Guardar\". \"Volver\" cierra sin cambiar nada.\n\nEn el sistema de reservas del negocio, si el botón dice \"Sin definir\" falta decirlo: pasa con quien reservó desde el sitio y con quien pasó solo de la lista de espera. Tocalo y elegí cómo paga.\n\nOjo: Quien reserva desde el sitio queda en la ficha que ya tenga su celular o su email, sin que nadie verifique que sea la misma persona. Por eso, si elegís \"Con su plan\" para un lugar del sitio, el panel te lo recuerda: antes de usar el plan, fijate que sea esa persona.\n\nDato: Si un lugar deja de pagarse con el plan, o se libera, la clase que se había descontado del pack le vuelve sola."
        },
        {
          "id": "gimnasio.lista-de-espera",
          "capitulo": "Clases",
          "titulo": "La lista de espera",
          "pista": "clase llena, cómo pasa el que espera",
          "texto": "Con la clase llena, el botón dice \"A la lista de espera\": la persona queda esperando, en el orden en que llegó, y el panel avisa en qué lugar de la lista quedó.\n\nCuando alguien libera su lugar, el primero de la lista pasa solo y queda anotado; el aviso dice quién pasó. Si aparece un lugar sin que nadie cancele (por ejemplo, le subiste el cupo a la clase), tocá \"Darle el lugar\" al lado de quien quieras.\n\nPara sacar a alguien de la lista, tocá la cruz al lado de su nombre y confirmá con \"Sacar de la lista\": pierde su lugar en la fila y, si después quiere volver, entra al final. \"Volver\" lo deja como estaba.\n\nDato: En un día marcado sin clases, o en una clase que ya empezó, no se le da el lugar a nadie y nadie pasa solo de la lista. A una clase que ya empezó tampoco se suma nadie a la espera.\n\nDato: Si el negocio no usa lista de espera, una clase llena se ve completa y no se anota a nadie más.\n\nDato: A la lista de espera se entra sin decir cómo paga. En el sistema de reservas del negocio, quien pasa queda con su lugar sin definir: decí cómo paga desde su fila, en la lista de anotados."
        },
        {
          "id": "gimnasio.liberar-lugar",
          "capitulo": "Clases",
          "titulo": "Liberar un lugar",
          "pista": "sacar a alguien de una clase, cancelar su lugar",
          "texto": "1. Abrí la clase: Desde Clases, tocá la clase del día que corresponda.\n2. Tocá la cruz: Está al lado del nombre de la persona. El panel pregunta antes de hacer nada.\n3. Confirmá: Tocá \"Liberar el lugar\". Si había gente esperando (y la clase todavía no empezó), el primero de la lista lo toma en el acto y el aviso dice quién pasó. \"Volver\" cierra sin liberar nada.\n\nOjo: En el sistema de reservas del negocio, liberar un lugar no se puede deshacer: la reserva queda cancelada y, si la persona dejó su email, le llega el aviso. Si fue un error, hay que anotarla de nuevo.\n\nDato: Una clase que ya terminó no libera lugares: ahí se marca la asistencia."
        },
        {
          "id": "gimnasio.asistencia",
          "capitulo": "Clases",
          "titulo": "Check-in y faltas",
          "pista": "marcar presente, quién vino, quién faltó",
          "texto": "Cuando se abre el check-in, al lado de cada anotado aparece \"Check-in\": lo tocás cuando la persona llega y queda como que vino. Cuando la clase terminó, también aparece \"Faltó\" para quien no vino.\n\n- Cuándo se abre el check-in: En el sistema de reservas del negocio, cuando empieza la clase. En la vista previa, unos minutos antes (los de Reglas de reserva).\n- Corregir: En el sistema de reservas del negocio, presente y ausente se marcan una vez y quedan así. En la vista previa se puede pasar de uno al otro.\n\nArriba de la lista, en una clase que ya pasó, se ve cuántos vinieron y cuántos faltaron."
        },
        {
          "id": "gimnasio.grilla-semanal",
          "capitulo": "La grilla semanal",
          "titulo": "Crear y cambiar las clases de la semana",
          "pista": "agregar una clase nueva, cambiar el horario, el cupo, el profe o la sala",
          "texto": "En Clases, \"Grilla semanal\" muestra una columna por día con sus clases: hora, actividad, profe, cupo y qué tan llena estuvo en las últimas cuatro semanas.\n\n1. Nueva: Tocá \"Nueva clase\" arriba, o \"Clase\" al pie del día que quieras.\n2. Completala: Actividad, día, hora, profe, sala y cupo (cuántos lugares tiene; si se pasa, el resto queda en lista de espera).\n3. Guardá: Tocá \"Guardar\": se repite todas las semanas el mismo día y a la misma hora, y se ve en el sitio al instante.\n\nEn el sistema de reservas del negocio, si la actividad, el profe o la sala todavía no existen se escriben ahí mismo: en Actividad elegí \"Actividad nueva…\" y poné su nombre y su duración; en Profe, \"Alguien nuevo…\"; en Sala, \"Sala nueva…\". Quedan en la lista para las próximas clases.\n\nDato: El formulario queda abierto hasta que la clase se guardó. Si el sistema rechaza el cambio (se pisa con otra clase, tiene lugares tomados), lo dice y lo que cargaste no se pierde.\n\nPara cambiar una, tocala en la grilla, cambiá lo que haga falta y tocá \"Guardar\". Para sacarla, \"Quitar\". \"Cancelar\" cierra sin guardar.\n\n- Dos clases no pueden pisarse en la misma sala, y la clase tiene que caer dentro del horario del negocio (se cambia en Configuración → Horarios).\n- El cupo no puede bajar de los lugares que ya están tomados en una fecha que viene: el panel dice qué día.\n- Una clase con lugares reservados por delante no cambia de día, de hora ni de duración, y no se quita: primero hay que liberar esos lugares (o esperar a que pasen)."
        },
        {
          "id": "gimnasio.lista-de-alumnos",
          "capitulo": "Alumnos o socios",
          "titulo": "La lista y los vencimientos",
          "pista": "ver quién está al día, a quién se le vence el plan, buscar a alguien",
          "texto": "En Alumnos (o Socios, según el rubro) está cada persona con su plan, cuándo vence, lo que le queda y su asistencia de los últimos 30 días. Los que vencen en los próximos 7 días van primero: son a quienes conviene avisarles esta semana.\n\n- Al día: Tiene un plan que vale hoy (también quien vence en los próximos 7 días).\n- Vencen en 7 días: Su plan vence esta semana. Si hay alguno, una franja arriba dice quiénes son.\n- Vencidos: El plan venció o al pack no le quedan clases.\n- Sin plan: Vino de prueba, paga la clase suelta o todavía no tiene plan.\n\nLos mismos cuatro grupos están como filtros arriba de la lista, junto a un buscador por nombre o teléfono (el celular se encuentra escrito como sea: con o sin espacios ni guiones). Para abrir la ficha de alguien, tocá \"Ver\" en su fila.\n\nDato: En el sistema de reservas del negocio también aparece quien reservó una clase sin ser alumno todavía (por ejemplo, desde el sitio): figura sin plan hasta que se le asigne uno."
        },
        {
          "id": "gimnasio.sumar-alumno",
          "capitulo": "Alumnos o socios",
          "titulo": "Sumar a alguien",
          "pista": "dar de alta un alumno o socio nuevo, anotar a alguien en el mostrador",
          "texto": "1. Abrí el formulario: En Alumnos (o Socios), con el botón de arriba a la derecha: dice \"Sumar\" y cómo se llama a quien viene en tu rubro.\n2. Cargá sus datos: Nombre y apellido, y el celular con código de área. El email es opcional.\n3. Elegí el plan: Un pack o una membresía, o \"Sin plan por ahora\" para asignárselo después.\n4. Guardá: Tocá \"Sumar\". El aviso dice con qué plan quedó y hasta cuándo vale. \"Cancelar\" cierra sin sumar a nadie.\n\nDato: El formulario queda abierto hasta que se guardó: si algo falla, lo que cargaste no se pierde. Con el celular se la reconoce después, cuando reserva desde el sitio."
        },
        {
          "id": "gimnasio.asignar-plan",
          "capitulo": "Alumnos o socios",
          "titulo": "Asignar, renovar o quitar un plan",
          "pista": "renovar la membresía, vender un pack, cambiar de plan, sacar un plan cargado por error",
          "texto": "1. Abrí su ficha: En Alumnos (o Socios), tocá \"Ver\" en su fila.\n2. Elegí el plan: En \"Asignar un plan\" (o \"Renovar o cambiar\", si ya tiene uno): un pack o una membresía de los que cargaste en Planes y precios y se siguen vendiendo (uno apagado ahí ya no se asigna).\n3. Guardá: Tocá \"Asignar\", o \"Renovar\" si es el mismo plan que ya tiene. El aviso dice hasta cuándo vale.\n\nEn el sistema de reservas del negocio, lo que pasa depende de lo que ya tenga:\n\n- Renovar la misma membresía antes de que venza: La nueva arranca al día siguiente de que termina la que tiene: no pierde días.\n- Pasar a otra membresía: La nueva arranca hoy y reemplaza a la anterior.\n- Sumar un pack: Convive con lo que tenga. Cuando más de un plan cubre una clase, se usa primero el que vence antes.\n\nQuien tiene más de un plan los ve en su ficha en una lista, cada uno con hasta cuándo vale y lo que le queda.\n\nPara sacar un plan asignado por error, tocá \"Quitar este plan\" (o \"Quitar\" al lado del plan, si tiene varios) y confirmá con \"Quitar el plan\": deja de valer desde ese momento, y los lugares que ya reservó con ese plan siguen reservados. \"Volver\" cierra sin quitar nada.\n\nMás abajo, la ficha muestra cuánto vino y cuánto faltó en los últimos 30 días y sus últimas clases, cada una con cómo se pagó.\n\nOjo: Asignar o renovar un plan no cobra nada: el cobro se registra aparte."
        },
        {
          "id": "gimnasio.ingresos",
          "capitulo": "Ingresos",
          "titulo": "Qué muestra Ingresos",
          "pista": "cuánto vendí este mes, ventas, ocupación, comparar con el mes pasado",
          "texto": "En Hoy → Ingresos elegís el período arriba a la derecha: \"Este mes\", \"Mes pasado\" o \"Últimos 3 meses\". Cada número se compara con el período anterior del mismo largo: a mitad de mes, lo que va del mes contra el mismo tramo del mes pasado.\n\n- Ingresos: Lo vendido en planes (cada plan cuenta el día en que arranca, con el precio que tenía al asignarlo) y en clases cobradas aparte.\n- Al día: Cuántos alumnos o socios tienen hoy un plan que vale, y cuánto cambió desde que arrancó el período.\n- Vencen en 7 días: A quiénes conviene avisarles esta semana para que renueven.\n- Ocupación: Lugares tomados sobre el cupo, en las clases del período que ya terminaron. Los días sin clases no cuentan.\n\nAbajo están lo vendido semana por semana, qué plan aporta más, la ocupación de cada actividad y la asistencia por día de la semana (dónde se falta más: ahí conviene el recordatorio). En las barras de cada semana, tocá una columna para ver su monto.\n\nDato: En el sistema de reservas del negocio, Ingresos cuenta los planes que cada alumno tiene hoy (y el último de quien no tiene ninguno) y las clases cobradas aparte. Los planes que ya vencieron y se reemplazaron por otro todavía no se ven: el historial completo de ventas llega más adelante.\n\nOjo: Ingresos no cobra nada: los cobros se registran aparte."
        },
        {
          "id": "gimnasio.planes-y-precios",
          "capitulo": "Planes y precios",
          "titulo": "Cargar y cambiar los planes",
          "pista": "crear un pack o una membresía, cambiar un precio, dejar de vender un plan",
          "texto": "En Negocio → Planes y precios hay cuatro tipos: la clase de prueba (gratis, una vez por persona), la clase suelta, los packs de clases y las membresías.\n\n1. Si todavía no hay ninguno: Tocá \"Usar los planes sugeridos\" para arrancar con los que suele tener tu rubro, y cambiales el nombre y el precio.\n2. Sumá los que falten: Con \"Membresía\" o \"Pack\". La clase suelta y la de prueba son una de cada una: si falta alguna, aparecen también \"Clase suelta\" y \"Clase de prueba\".\n3. Completá cada plan: El nombre y el precio. En un pack, cuántas clases trae y por cuántos días vale; en una membresía, cuántas clases por semana (o libre) y la vigencia.\n4. Guardá: Tocá \"Guardar cambios\" en la barra de abajo. \"Descartar\" vuelve a lo que estaba guardado.\n\n- Se ofrece en el sitio: Apagado, un pack o una membresía no se vende más; quien ya lo tiene lo sigue usando hasta que venza. La clase suelta o la de prueba apagadas no aparecen en el sitio, pero desde el panel se sigue pudiendo anotar con ellas.\n- Quitar un plan: Con \"Quitar\" sale de la lista al guardar. Quien ya lo tiene lo sigue usando hasta que venza. La clase de prueba no se quita: se apaga.\n- Cuántos lo tienen: Cada pack y cada membresía dice cuántos alumnos o socios lo tienen hoy.\n\nDato: En el sistema de reservas del negocio, cada persona guarda su plan como era cuando se lo asignaron: cambiarle el precio o las clases a un plan vale para los que se asignen desde ahora, no para los que ya están dados.\n\nOjo: Un plan sin nombre no se guarda: la barra de abajo lo avisa."
        },
        {
          "id": "gimnasio.feriados",
          "capitulo": "Días sin clases",
          "titulo": "Cargar un feriado o unas vacaciones",
          "pista": "cerrar un día, feriado, vacaciones, mantenimiento",
          "texto": "1. Abrí la sección: Reservas → Días sin clases.\n2. Cargá los días: Tocá \"Agregar días\", elegí desde y hasta qué día (los dos incluidos) y escribí el motivo: se muestra en el sitio ese día.\n3. Guardá: Tocá \"Agregar\". Esos días no se puede reservar y en Clases se ven sin clases.\n\nOjo: Lo que ya estaba reservado esos días no se cancela solo. El formulario avisa cuántas reservas hay antes de guardar y, al guardar, cuántas quedaron adentro.\n\nDespués, cada día sin clases que todavía tiene reservas lo dice en su fila (\"3 reservas siguen en pie\"). Tocá \"Ver el día\" para ir a ese día en Clases: ahí se ven las clases que quedaron con gente, para avisarles y liberar sus lugares.\n\nPara volver a abrir esos días, tocá \"Quitar\" al lado del que cargaste. Los que vienen de un calendario externo se quitan desde Calendarios."
        },
        {
          "id": "gimnasio.equipo",
          "capitulo": "Equipo, actividades y salas",
          "titulo": "El equipo",
          "pista": "sumar un profe, coach o instructora, cambiarle el color, dar de baja a alguien",
          "texto": "En Negocio → Equipo está cada persona que da clases, con su color en la grilla, las actividades que da y cuántas clases tiene por semana.\n\n1. Sumá a alguien: Con el botón de arriba a la derecha: dice \"Sumar\" y cómo se llama en tu rubro quien da las clases (profe, coach, instructora…).\n2. Completá sus datos: El nombre, el email (opcional: con él le llega la invitación para entrar al panel desde el celular), las actividades que da y su color en la grilla.\n3. Guardá: Tocá \"Sumar e invitar\". Para cambiar a alguien, \"Editar\" en su tarjeta y después \"Guardar\". \"Cancelar\" cierra sin cambiar nada.\n\nPara que deje de dar clases, tocá \"Dar de baja\" en su tarjeta y confirmá: sus clases quedan en la grilla sin profe (se ven así en el panel y en el sitio) hasta que les asignes a otra persona desde la grilla semanal. La campanita avisa las clases que quedaron sin profe.\n\nDato: En el sistema de reservas del negocio, quien da las clases se suma al cargar una clase: en Profe elegí \"Alguien nuevo…\". Esta sección todavía no guarda allá."
        },
        {
          "id": "gimnasio.actividades-y-salas",
          "capitulo": "Equipo, actividades y salas",
          "titulo": "Actividades y salas",
          "pista": "agregar una actividad, cambiar la duración o el cupo, agregar, renombrar o quitar una sala",
          "texto": "En Negocio → Actividades y salas cargás lo que se dicta, con su duración y su cupo (los de cada clase nueva: en la grilla se ajustan clase por clase), y las salas donde se dan las clases.\n\n1. Sumá lo que falte: Tocá \"Agregar\" en Actividades o en Salas y completá la fila nueva.\n2. Guardá: Tocá \"Guardar cambios\" en la barra de abajo. \"Descartar\" vuelve a lo que estaba guardado.\n\n- Si renombrás una sala, sus clases la siguen con el nombre nuevo. Si la quitás, sus clases pasan a la primera sala.\n- Al quitar una actividad, sus clases salen de la grilla.\n- Una actividad con lugares reservados por delante no se quita ni cambia de duración: primero hay que liberar esos lugares (o esperar a que pasen).\n- Nada puede quedar pisándose en una misma sala: si un cambio lo provocaría, la barra de abajo dice qué clases y no deja guardar.\n\nQuién da cada actividad se elige en Equipo: \"Ir a Equipo\".\n\nDato: En el sistema de reservas del negocio, las actividades y las salas salen de las clases: se escriben al cargar una clase, con \"Actividad nueva…\" y \"Sala nueva…\". Esta sección todavía no guarda allá."
        },
        {
          "id": "gimnasio.reglas-de-reserva",
          "capitulo": "Reglas, mensajes y pagos",
          "titulo": "Reglas de reserva",
          "pista": "hasta cuántos días antes se reserva, hasta cuándo se cancela, cuándo se abre el check-in",
          "texto": "En Reservas → Reglas de reserva elegís hasta cuántos días adelante se puede reservar (\"Se reserva hasta\"), hasta cuántas horas antes se cancela sin perder la clase (\"Cancelación sin cargo\") y desde cuándo se hace check-in (\"Check-in desde\"). Valen para el sitio y para el panel. Guardá con \"Guardar cambios\".\n\nAbajo, \"Lo que pasa solo\" resume lo que hace el sistema sin configurar nada: la lista de espera, el pack que se descuenta al reservar, la clase de prueba una vez por persona y el tope semanal de la membresía.\n\nDato: En el sistema de reservas del negocio, el check-in se abre cuando empieza la clase, y esta sección todavía no guarda allá: muestra las reglas que tiene el negocio."
        },
        {
          "id": "gimnasio.recordatorios-y-mensajes",
          "capitulo": "Reglas, mensajes y pagos",
          "titulo": "Recordatorios y mensajes",
          "pista": "mensaje de WhatsApp, recordatorio de clase, aviso de vencimiento, cambiar el texto de un mensaje",
          "texto": "En Reservas → Recordatorios y mensajes están los cuatro mensajes que les llegan por WhatsApp: reserva confirmada, recordatorio de clase, se liberó un lugar (para quien pasó de la lista de espera) y plan por vencer. Cada uno se prende o se apaga con su llave.\n\n1. Abrí el mensaje: Tocá su título: aparecen el texto, cuándo sale (en el recordatorio y en el aviso de vencimiento) y una vista previa de cómo llega al teléfono.\n2. Cambiá el texto: Las palabras entre llaves ({nombre}, {clase}, {fecha}…) se completan solas: tocá una para sumarla donde está el cursor. \"Volver al texto sugerido\" deshace los cambios de ese mensaje.\n3. Probalo y guardá: \"Enviarme una prueba\" lo manda a tu WhatsApp. Guardá con \"Guardar cambios\".\n\nOjo: Por ahora el envío es de prueba: todavía no sale ningún mensaje de verdad."
        },
        {
          "id": "gimnasio.pagos",
          "capitulo": "Reglas, mensajes y pagos",
          "titulo": "Pagos",
          "pista": "efectivo, transferencia, alias, CBU, Mercado Pago, días de gracia, renovación de la membresía",
          "texto": "En Reservas → Pagos elegís cómo te pagan: en el mostrador (efectivo y transferencia, con el alias, el titular y el CBU, que se muestran en el sitio y en la confirmación) y, con Mercado Pago, online al reservar.\n\n1. Mercado Pago: \"Conectar Mercado Pago\" lo conecta y prende \"Cobrar online al reservar\"; \"Desconectar\" lo saca. Eso se guarda en el momento.\n2. El mostrador y las membresías: Prendé efectivo o transferencia, completá los datos y elegí qué pasa cuando vence una membresía: quién registra la renovación, los días de gracia y si las reservas de quien venció se mantienen o se liberan. Guardá con \"Guardar cambios\".\n\nOjo: Con la transferencia prendida, el CBU tiene que tener 22 números: si no, la barra de abajo no deja guardar.\n\nDato: Por ahora conectar Mercado Pago es de prueba y los cobros del mostrador se registran aparte. \"Ver mensaje\" lleva al aviso de vencimiento, en Recordatorios y mensajes."
        },
        {
          "id": "gimnasio.calendarios",
          "capitulo": "Calendarios y configuración",
          "titulo": "Calendarios (.ics)",
          "pista": "Google Calendar, exportar la grilla, importar un calendario, cierres de otro calendario",
          "texto": "En Calendarios (.ics), \"Descargar calendario (.ics)\" baja las clases de las próximas cuatro semanas (sin los días sin clases) para cargarlas en Google Calendar o en el celular de cada profe.\n\n1. Importar un calendario: Pegá la URL .ics de un calendario externo (la que da Google Calendar), ponele un nombre y tocá \"Importar\": los días que trae quedan sin clases.\n2. Quitarlo: \"Quitar\" al lado del calendario lo desconecta y se lleva sus días sin clases.\n\nOjo: No hay sincronización en vivo con Google Calendar: por ahora importar es de prueba y trae dos días de ejemplo."
        },
        {
          "id": "gimnasio.datos-del-negocio",
          "capitulo": "Calendarios y configuración",
          "titulo": "Datos del negocio",
          "pista": "cambiar el nombre, la descripción, el teléfono o la dirección del negocio",
          "texto": "En Configuración → Datos del negocio están el nombre, la descripción corta, el teléfono, la ciudad y la dirección (aparecen en tu sitio y en cada confirmación) y tu nombre como se ve en el panel. Guardá con \"Guardar cambios\"; \"Descartar\" vuelve a lo guardado.\n\nDato: En el sistema de reservas del negocio, esta pestaña todavía no guarda: la franja de arriba lo avisa."
        },
        {
          "id": "gimnasio.horarios",
          "capitulo": "Calendarios y configuración",
          "titulo": "Horarios",
          "pista": "qué días abre, a qué hora abre y cierra, abrir los sábados, clases temprano o a la noche",
          "texto": "En Configuración → Horarios marcás los días que abrís y el horario (a qué hora abre y a qué hora cierra) dentro del que se arman las clases: una clase nueva tiene que caer adentro. Se muestran en el sitio.\n\n1. Elegí los días y las horas: Tocá cada día para prenderlo o apagarlo y elegí la hora en que abre y la hora en que cierra.\n2. Guardá: Tocá \"Guardar cambios\". Hace falta al menos un día.\n\nOjo: Si el horario nuevo deja clases afuera, se avisa antes de guardar: no se mueven solas, se mueven o se quitan desde la grilla semanal.\n\nDato: En el sistema de reservas del negocio, los horarios ya se guardan: queda el mismo horario para cada día que abre."
        },
        {
          "id": "gimnasio.reservar-desde-el-sitio",
          "capitulo": "El sitio del negocio",
          "titulo": "Cómo se reserva desde el sitio",
          "pista": "qué ve el alumno, reservar online, lugar guardado, lista de espera desde el sitio",
          "texto": "El sitio del negocio muestra las clases que se pueden reservar hoy y en los próximos días, cada una con los lugares que le quedan, los planes que tienen prendido \"Se ofrece en el sitio\" y el horario. Se reserva sin registrarse.\n\n1. Elige la clase: El día y la clase. Al tocar \"Continuar\", su lugar queda guardado unos minutos mientras carga sus datos: nadie se lo lleva en el medio.\n2. Carga sus datos: Nombre y celular. El email es opcional: sirve para que le llegue la confirmación.\n3. Confirma: Con \"Confirmar reserva\" el lugar queda a su nombre y recibe un código. Si tarda más de lo que dura el lugar guardado, tiene que tomarlo de nuevo.\n\n- Cómo se paga: En el sitio no se paga ni se elige el plan. El lugar llega al panel sin definir: decí cómo paga desde su fila, en la lista de anotados de la clase.\n- Clase completa: Con la lista de espera prendida, la persona se anota ahí desde el sitio y, si alguien libera su lugar, pasa sola. Sin lista de espera, la clase se ve completa y no se puede elegir.\n- Días sin clases: Un día cargado en Días sin clases se ve cerrado en el sitio, con su motivo.\n- Hasta cuándo se reserva: Hasta los días de anticipación de las reglas del negocio (el sitio muestra, como mucho, cinco semanas). Una clase que está por empezar ya no se ofrece.\n\nDato: Tocar dos veces el botón, o reintentar después de un corte de conexión, no reserva dos lugares. Desde el sitio cada persona reserva un lugar por vez, y puede tener a lo sumo tres lugares guardados sin confirmar: así nadie deja una clase completa sin dar sus datos."
        },
        {
          "id": "gimnasio.mi-clase",
          "capitulo": "El sitio del negocio",
          "titulo": "El enlace de cada reserva (Mi clase)",
          "pista": "enlace personal, mi clase, cancelar desde el sitio, el email de la reserva, salir de la lista de espera, cambiar de clase",
          "texto": "Cada reserva hecha desde el sitio tiene su enlace personal, \"Mi clase\": llega en el email de la confirmación y aparece al terminar de reservar (\"Ver o cancelar tu lugar\"), también para quien no dejó email. Ahí la persona ve su clase, el día, la hora, la sala, el profe y su código.\n\n- Cancelar: Con \"Cancelar mi lugar\" lo libera, hasta las horas de anticipación de Reglas de reserva (\"Cancelación sin cargo\"). Después de eso, el enlace le dice que ya no se puede y le ofrece escribirte por WhatsApp.\n- Cambiar de clase: No se mueve una reserva desde el sitio: para cambiar de clase, la persona cancela su lugar y reserva otro. Desde el panel sí la podés mover vos.\n- Lista de espera: Quien se anotó en la lista de espera recibe su enlace al anotarse: ahí ve en qué lugar de la lista está y puede salir. Si se libera un lugar y pasa a tener el suyo, el enlace se lo dice.\n- Sin cuenta: El enlace es la única llave: no hace falta registrarse, y nadie llega a la reserva de otro con su nombre o su celular."
        }
      ]
    },
    {
      "modulo": "pos",
      "nombre": "Punto de venta",
      "temas": [
        {
          "id": "pos.secciones",
          "capitulo": "Empezar",
          "titulo": "Las secciones del panel",
          "pista": "dónde está cada cosa",
          "texto": "- Inicio: Cuánto vendiste hoy y a qué hora, lo que más salió y lo que hay para hacer: reponer, entregar un encargo, cobrar lo fiado. Mientras falte algo para empezar, muestra los primeros pasos.\n- Vender: La caja: se lee o se busca el producto y se cobra.\n- Ventas: Las ventas de cada día, para verlas, buscarlas, reimprimir el ticket, facturarlas o anularlas.\n- Encargos y Presupuestos: Lo que se guardó sin cobrar. Están en los rubros que los usan.\n- Caja: Abrirla, anotar la plata que entra y sale, y cerrarla contando el efectivo.\n- Clientes: Quiénes te compran, qué se llevaron y, si fiás, lo que debe cada uno y sus pagos.\n- Productos: Precios, códigos y categorías.\n- Stock: Cuánto queda de cada producto, qué hay que reponer, cuánto vale la mercadería y por qué subió o bajó.\n- Pases: La mercadería que va del depósito a un local, o entre locales. Está si tenés más de un lugar.\n- Promociones: El 2x1, el 3x2 y la segunda unidad con descuento. Está en los rubros que las usan.\n- Cupones: Los códigos que dice el cliente para que le descuenten.\n- Vencimientos, Merma y Desposte: Lo que está por vencer, lo que se pierde y los cortes de la media res. Están en los rubros que los usan.\n- Compras y Proveedores: La mercadería que entra, a quién se la comprás y cuánto le debés.\n- Gastos: El alquiler, la luz, los sueldos: lo que cuesta tener abierto.\n- Reportes: Cuánto se vendió, qué se vendió más y cuánto te quedó.\n- Facturas: La factura electrónica de ARCA, si la querés usar.\n- Equipo: Quién entra a la caja con su cuenta, y qué puede hacer.\n- Configuración: Los datos del negocio, el rubro, las funciones, las sucursales, la balanza y el ticket.\n\nLas que se usan juntas están en un mismo lugar del menú, con pestañas arriba: Vencimientos, Merma y Pases en Stock; Proveedores y Gastos en Compras; Promociones y Cupones en Productos; Facturas en Ventas.\n\nEn la computadora, los íconos de arriba a la derecha cambian cómo se ve la lista: en renglones o en tarjetas, y en Encargos y Vencimientos también en columnas. Cada persona elige la suya.\n\nDato: Cada uno ve lo que su rol le deja. Un cajero entra directo a Vender y no ve Inicio, Stock, las compras, los gastos, Reportes, Facturas, Equipo ni Configuración, salvo que se lo habilites en Equipo."
        },
        {
          "id": "pos.rubros-y-funciones",
          "capitulo": "Empezar",
          "titulo": "El rubro y las funciones",
          "pista": "cambiar de rubro, vendo dos cosas distintas, prender o apagar una función",
          "texto": "En Configuración, en Rubro y funciones, se elige uno o varios rubros. Cada uno prende las funciones que usa: un kiosco trae el fiado, por ejemplo. Al sacar un rubro se apagan solo las que nada más usaba ese.\n\nAhí mismo se elige cómo arrancan los productos al vender: \"En lista\", cómodo con lector, o \"En botones\", para lo que se toca con el dedo. Después, en Vender, cada persona elige la suya, también con fotos.\n\nCada función se prende o se apaga con su interruptor. Las que no son de tu rubro están en \"Ver las que usan otros rubros\". Los cambios se guardan con \"Guardar cambios\".\n\nDato: Apagar el fiado no borra nada: mientras alguien deba, la sección sigue en el menú para poder cobrarle."
        },
        {
          "id": "pos.cobrar-una-venta",
          "capitulo": "Vender",
          "titulo": "Cobrar una venta",
          "pista": "cómo vendo, pagar con dos medios, dar vuelto, no tengo lector, leer el código con la cámara del celular",
          "texto": "1. Cargá lo que lleva: Leé el código con el lector, o escribí parte del nombre y tocá el producto. Para llevar varios, escribí la cantidad antes: 3*gaseosa.\n2. Cobrá: Tocá \"Cobrar\", o la tecla F4. Con F2 se vuelve al buscador.\n3. Elegí cómo paga: En efectivo, poné con cuánto paga y te dice el vuelto. Si paga con dos medios, tocá \"Pagar una parte con otro medio\".\n\nLo que no está cargado se cobra con \"Otro importe\". Si se lee un código que no está, se carga ahí mismo con el nombre y el precio, y entra en la venta. Al terminar, se puede \"Imprimir ticket\" o mandarlo por WhatsApp.\n\nEn el celular o la tablet no hace falta un lector: tocá \"Leer con la cámara\", el botón que está en el buscador, y apuntá al código. Cada producto que muestra entra en la venta, uno tras otro; para sumar otro igual, se aleja y se vuelve a mostrar. Al terminar, \"Ver la venta\".\n\nCon \"En espera\" se guarda la venta a medio armar para atender a otra persona y retomarla después.\n\nDato: Sin internet se vende igual: las ventas quedan guardadas en ese dispositivo y se mandan solas cuando vuelve."
        },
        {
          "id": "pos.cobrar-con-qr",
          "capitulo": "Vender",
          "titulo": "Cobrar con QR de Mercado Pago",
          "pista": "mostrar el código en la pantalla, QR con el importe, me pagaron y no lo anoté",
          "texto": "1. Conectá tu cuenta: Una sola vez: en Configuración, en Medios de pago, entrá a QR de Mercado Pago y tocá \"Conectar Mercado Pago\". Después elegí en qué local cobrás, o escribí la dirección, y tocá \"Cobrar en este local\".\n2. Mostrá el QR: Al cobrar, elegí QR y tocá Mostrar el QR. Aparece con el importe puesto: el cliente lo escanea y paga.\n3. Esperá el pago: La caja se entera sola y cierra la venta. Si el cliente cambia de idea, tocá \"Cobrar de otra forma\".\n\nSi alguien pagó y la venta no llegó a cerrarse, el próximo cobro lo avisa: tocá \"Usarlo en esta venta\" o \"Devolverlo\".\n\nDato: El QR dura 10 minutos y necesita internet. Sin internet, o si pagan con un QR tuyo de otra billetera, se anota como siempre: con QR elegido, \"Ya pagó con otro QR\"."
        },
        {
          "id": "pos.cobrar-con-posnet",
          "capitulo": "Vender",
          "titulo": "Cobrar con el posnet de Mercado Pago",
          "pista": "Point, tarjeta, que el importe aparezca solo en el posnet, débito y crédito",
          "texto": "1. Vinculá el posnet: Prendelo, escaneá con la app de Mercado Pago el QR que muestra, y elegí la sucursal y la caja.\n2. Elegilo en la caja: En Configuración, en Medios de pago, entrá a Posnet de Mercado Pago, elegilo y tocá \"Usar en esta caja\". Si te lo pide, apagalo y volvé a prenderlo. Antes tenés que haber conectado tu cuenta, en QR de Mercado Pago.\n3. Cobrá: Elegí Débito o Crédito y tocá Mandar al posnet. El importe aparece solo en el aparato, el cliente pasa la tarjeta, y la venta se cierra sola.\n\nSi el cliente paga con otra tarjeta que la que elegiste, la venta queda anotada con la que usó. Si la rechazan, la caja te dice por qué.\n\nDato: Mientras lo usa la caja, en el posnet no se escribe el importe a mano: para volver a hacerlo, en Configuración tocá \"Dejar de usarlo\". Con un posnet de otra marca, cobrá en el aparato y anotalo en la caja con \"Ya pagó en otro posnet\" o eligiendo la tarjeta."
        },
        {
          "id": "pos.cobrar-con-payway",
          "capitulo": "Vender",
          "titulo": "Cobrar con el posnet de Payway",
          "pista": "LaPos, terminal, tarjeta, cuotas, QR en el posnet, cierre de lote, no me acreditan, que el importe aparezca solo en el posnet, clave, número de terminal",
          "texto": "1. Pedile las claves a Payway: Pediles la integración POS Integrado ECR para tu comercio. Te dan una clave pública y una secreta.\n2. Cargalas: Una sola vez: en Configuración, en Medios de pago, entrá a Posnet de Payway, poné el CUIT y las dos claves, y tocá \"Conectar Payway\".\n3. Decí cuál usa la caja: Escribí el número de terminal, que está en cualquier ticket del posnet al lado de TERM, y tocá \"Usar en esta caja\".\n4. Cobrá: Elegí Débito, Crédito o QR y tocá Mandar al posnet. Con Crédito o QR, antes se eligen las cuotas. El importe aparece solo en el aparato, el cliente pasa la tarjeta o escanea el QR, y la venta se cierra sola.\n5. Al cerrar la caja, dejalo prendido: Cuando cerrás la caja, el posnet hace su cierre de lote solo. Sin eso, Payway no te acredita los pagos. En Caja te avisa cuándo lo podés apagar.\n\nSi la caja tiene también el posnet de Mercado Pago, al elegir la tarjeta se elige en cuál cobrar. Un cobro que ya está en el posnet de Payway se cancela en el aparato, con el botón rojo.\n\nSi el cierre no salió, en Caja aparece el aviso: tocá \"Cerrarlo de nuevo\" con el posnet prendido, o \"Ya lo cerré en el posnet\" si lo hiciste ahí. Si no, se vuelve a probar solo.\n\nDato: Las devoluciones de Payway se terminan en el posnet, que puede pedir la tarjeta con la que se pagó. Para sacarlo de una caja, en Configuración tocá \"Dejar de usarlo\"."
        },
        {
          "id": "pos.cobrar-con-nave",
          "capitulo": "Vender",
          "titulo": "Cobrar con Nave Point",
          "pista": "Nave, Galicia, Naranja X, posnet, tarjeta, que el importe aparezca solo en el posnet, ID del punto de venta",
          "texto": "1. Buscá el ID en Nave: Entrá a tu cuenta de Nave, a Integraciones, y copiá el ID del punto de venta.\n2. Pegalo en la caja: Una sola vez: en Configuración, en Medios de pago, entrá a Nave Point, pegalo y tocá \"Usar en esta caja\".\n3. Cobrá: Elegí Débito o Crédito y tocá Mandar al posnet. El importe aparece solo en el Nave Point, el cliente paga, y la venta se cierra sola.\n\nSi la caja tiene más de un posnet, al elegir la tarjeta se elige en cuál cobrar. Si se corta la conexión justo al mandarlo, la caja te pide que mires el aparato: si el importe está ahí, cobrá; si no, tocá \"Cobrar de otra forma\".\n\nDato: Al anular una venta, lo que entró por Nave se devuelve solo, siempre entero. Para sacarlo de una caja, en Configuración tocá \"Dejar de usarlo\"."
        },
        {
          "id": "pos.cobrar-con-clover",
          "capitulo": "Vender",
          "titulo": "Cobrar con Clover",
          "pista": "Clover Flex, Clover Mini, Fiserv, posnet, tarjeta, que el importe aparezca solo en el aparato, Cloud Pay Display",
          "texto": "1. Preparalo: En el Clover, desde More Tools, instalá la app Cloud Pay Display, abrila y tocá Start. Tiene que quedar abierta para cobrar desde la caja.\n2. Conectá tu cuenta: Una sola vez: en Configuración, en Medios de pago, entrá a Clover, tocá \"Conectar Clover\" y entrá con tu usuario de Clover para dar el permiso.\n3. Elegí el aparato: Elegí cuál usa la caja y tocá \"Usar en esta caja\". Cada Clover va con una sola caja.\n4. Cobrá: Elegí Débito o Crédito y tocá Mandar al posnet. El importe aparece solo en el Clover, el cliente paga, y la venta se cierra sola.\n\nSi la caja tiene más de un posnet, al elegir la tarjeta se elige en cuál cobrar. Si el cliente cambia de idea, tocá \"Cobrar de otra forma\".\n\nDato: Al anular una venta, lo que entró por Clover se devuelve desde la caja, con el aparato prendido. Para sacarlo de una caja, en Configuración tocá \"Dejar de usarlo\"."
        },
        {
          "id": "pos.vender-por-peso",
          "capitulo": "Vender",
          "titulo": "Vender por kilo o por metro",
          "pista": "fiambre, carne, verdura, pan, cable, dame $5.000 de asado",
          "texto": "Al tocar algo que va por kilo o por metro, la caja pregunta cuánto. Escribí los gramos (un cuarto son 250), o lo que marca la balanza con su coma, 1,250. O tocá \"Por importe\" y poné la plata: los kilos los calcula sola. Después, \"Agregar a la venta\".\n\nCada pesada queda en su renglón. Para corregirla, tocá el peso en la venta. El stock baja en kilos o en metros y el ticket dice cuánto llevó y a cuánto.\n\nDato: Sirve con cualquier balanza, aunque no imprima. Lo que va por kilo o por metro no entra en las promociones por cantidad."
        },
        {
          "id": "pos.etiquetas-de-balanza",
          "capitulo": "Vender",
          "titulo": "Leer las etiquetas de la balanza",
          "pista": "la balanza imprime código de barras, carnicería, fiambrería",
          "texto": "Si tu balanza imprime una etiqueta con código de barras, la caja la lee y agrega el producto con su peso. No hace falta conectar la balanza a la computadora.\n\n1. Cargá los productos: Los que se pesan van \"Por kilo\", y en Número en la balanza ponés el mismo número que tienen ahí.\n2. Enseñale una etiqueta: En Configuración, en Balanza e impresora, leé una con el lector y copiá el número del producto y el peso o el importe que dice impreso. Tocá \"Aprender esta etiqueta\". Es una sola vez.\n3. Probá con otra: Leé otra en la misma casilla: te dice qué entendió. Si es lo que está impreso, tocá \"Guardar cambios\".\n\nOjo: Hay balanzas que ponen el peso en la etiqueta y otras el importe. Con el peso se cobra el precio cargado acá; con el importe, lo que dice la etiqueta. Cuando cambies un precio, cambialo también en la balanza."
        },
        {
          "id": "pos.talles-y-colores",
          "capitulo": "Vender",
          "titulo": "Vender por talle y color",
          "pista": "remera, zapatilla, elegir el talle",
          "texto": "Un producto con talles se ve una sola vez. Al tocarlo se elige cuál lleva, con lo que queda de cada uno. Si se lee la etiqueta de la prenda, entra directo."
        },
        {
          "id": "pos.cambios",
          "capitulo": "Vender",
          "titulo": "Cambiar una prenda por otra",
          "pista": "me lo trajo de vuelta, no le anduvo el talle, devolución",
          "texto": "1. Cargá lo que trae: En Vender, tocá \"Cambio\" y buscá la prenda que devuelve, o leé su etiqueta.\n2. Cargá lo que se lleva: Como en cualquier venta. Lo que trajo se descuenta solo.\n3. Cerrá la diferencia: Si falta, se cobra; si sobra, la caja dice cuánto darle.\n\nDato: Lo que trae vuelve al stock y se toma al precio de hoy."
        },
        {
          "id": "pos.numero-de-serie",
          "capitulo": "Vender",
          "titulo": "Anotar el IMEI o el número de serie",
          "pista": "garantía, celular, buscar una venta por serie",
          "texto": "En el producto, prendé Pedir el número de serie. Al venderlo, la caja lo pide: se lee de la caja con el lector o se escribe. Si no lo tenés, \"Seguir sin número\".\n\nEl número sale en el ticket. Si vuelve por la garantía, escribilo en el buscador de Ventas y aparece la venta."
        },
        {
          "id": "pos.envases",
          "capitulo": "Vender",
          "titulo": "Cobrar el envase",
          "pista": "botella retornable, cajón, trajo el envase",
          "texto": "En el producto, poné cuánto vale su Envase. Al venderlo se suma solo. Si el cliente lo trajo, tocá el envase en el renglón y deja de cobrarse."
        },
        {
          "id": "pos.mayorista",
          "capitulo": "Vender",
          "titulo": "Vender a precio mayorista",
          "pista": "revendedor, dos listas de precios",
          "texto": "Cada producto puede tener su Precio mayorista. En Vender, \"Mayorista\" pasa toda la venta a esa lista; tocándolo otra vez, vuelve. Lo que no tiene precio mayorista queda como está, y no se suman promociones."
        },
        {
          "id": "pos.encargos",
          "capitulo": "Vender",
          "titulo": "Tomar un encargo con seña",
          "pista": "torta para el sábado, pedido para otro día, seña",
          "texto": "1. Armá la venta: Cargá lo que pide, como siempre.\n2. Guardala como encargo: Tocá \"Encargo\" en lugar de cobrar. Poné a nombre de quién, el día y la hora, y la seña si deja una. Después, \"Guardar encargo\".\n3. Cobralo cuando lo retira: En Encargos, abrilo y tocá \"Cobrar\": pasa a Vender con los precios que se le dijeron y la seña ya descontada.\n\nEl papel del encargo se imprime o se manda por WhatsApp. Si se cancela, la caja pregunta si devolvés la seña.\n\nDato: La seña entra a la caja el día que la deja. El stock baja recién al cobrar el encargo."
        },
        {
          "id": "pos.presupuestos",
          "capitulo": "Vender",
          "titulo": "Hacer un presupuesto",
          "pista": "cotización, pasar precio, guardar sin cobrar",
          "texto": "Armá la venta y tocá \"Presupuesto\". Poné a nombre de quién y hasta cuándo vale, y \"Guardar presupuesto\". Se imprime o se manda por WhatsApp.\n\nCuando lo acepta, abrilo en Presupuestos y tocá \"Cobrar\": mantiene los precios que tenía, aunque los hayas cambiado."
        },
        {
          "id": "pos.usar-cupon",
          "capitulo": "Vender",
          "titulo": "Descontar con un cupón",
          "pista": "código de descuento, vino con un volante, cupón",
          "texto": "Con la venta armada, tocá \"Cupón\", escribí el código que dice el cliente y tocá \"Aplicar\". Se ve cuánto descuenta y en cuánto queda. Para sacarlo, \"Quitar cupón\".\n\nDato: Va uno por venta y se calcula al final, después de las promociones y del descuento a mano. El botón aparece si hay algún cupón activo."
        },
        {
          "id": "pos.devolver-parte",
          "capitulo": "Vender",
          "titulo": "Devolver una parte de la venta",
          "pista": "me devolvió una sola cosa, vino fallado, devolución parcial, reintegro",
          "texto": "1. Buscá la venta: En Ventas, abrila y tocá \"Devolver una parte\".\n2. Marcá qué devuelve: Elegí cada producto y cuántos. La caja calcula cuánto devolverle, con los descuentos que tuvo, y lo podés cambiar.\n3. Elegí cómo le das la plata: En efectivo sale de la caja abierta. Si la venta fue fiada, primero se descuenta de lo que debe.\n\nCon Vuelve al stock prendido se puede volver a vender. Si está roto o vencido, apagalo: queda anotado como merma.\n\nDato: Si devuelve todo, conviene \"Anular venta\". Lo que pagó con tarjeta o QR y se devuelve en parte hay que reintegrarlo por ese medio: acá queda anotado."
        },
        {
          "id": "pos.anular-venta",
          "capitulo": "Vender",
          "titulo": "Anular una venta",
          "pista": "me equivoqué al cobrar, devolver la plata",
          "texto": "En Ventas, abrí la venta y tocá \"Anular venta\". Los productos vuelven al stock, lo fiado se descuenta de la cuenta del cliente y el efectivo sale de la caja abierta. Lo que entró por Mercado Pago, con el QR de la caja o con su posnet, y lo de Nave Point y Clover se devuelve solo; lo del posnet de Payway se devuelve en el aparato, y la caja lo manda; lo demás que se pagó sin efectivo hay que devolverlo por ese medio. Algunas tarjetas se devuelven en el posnet: la caja te avisa. No se puede deshacer. Si la venta ya tiene factura, primero se anula la factura.\n\nDesde el mismo lugar se puede volver a \"Imprimir ticket\". Una venta de otro día se encuentra con el buscador: por número, cliente, producto o número de serie."
        },
        {
          "id": "pos.abrir-y-cerrar",
          "capitulo": "Caja",
          "titulo": "Abrir y cerrar la caja",
          "pista": "arqueo, me falta plata, saqué plata para pagar",
          "texto": "Se abre con \"Abrir caja\", poniendo el cambio con el que se empieza. Durante el día, \"Poner plata\" y \"Sacar plata\" anotan lo que entra y sale sin ser una venta, como un pago al proveedor.\n\nPara cerrarla, tocá \"Cerrar la caja\" y contá el efectivo, billete por billete o escribiendo el total. Recién ahí dice si está justo, si sobra o si falta. Al terminar se puede \"Imprimir el cierre\". Los de antes están en \"Ver los cierres anteriores\"."
        },
        {
          "id": "pos.varias-cajas",
          "capitulo": "Caja",
          "titulo": "Tener varias cajas",
          "pista": "dos cajeros, supermercado, caja 2",
          "texto": "1. Creá las cajas: En Configuración, en Sucursales y cajas, prendé Tengo más de una caja, escribí el nombre en Otra caja y tocá \"Sumar caja\". Después, \"Guardar cambios\".\n2. Decí cuál es cada computadora: En cada una, entrá a Caja y elegí en Este dispositivo es. Se hace una sola vez.\n\nCada caja se abre y se cierra por su lado, con su efectivo. Quien ve los reportes ve en Caja las otras que están abiertas y lo vendido entre todas."
        },
        {
          "id": "pos.sucursales",
          "capitulo": "Caja",
          "titulo": "Tener sucursales o un depósito",
          "pista": "dos locales, otro local, depósito, galpón, stock por sucursal",
          "texto": "1. Agregá el lugar: En Configuración, en Sucursales y cajas, tocá \"Agregar una sucursal o un depósito\". Si ahí solo se guarda mercadería, prendé Es un depósito.\n2. Decí dónde está cada computadora: En cada una, entrá a Caja y elegí en Este dispositivo está en. Desde ahí vende con el stock de ese lugar.\n3. Mandá la mercadería: En Pases, tocá \"Pasar mercadería\".\n\nLos productos, los precios y los clientes son los mismos en todas. El stock, las cajas y la dirección del ticket son de cada una. En Reportes se ve todo junto o una sola.\n\nPara cerrar una, tocala y elegí \"Cerrar la sucursal\" o \"Cerrar el depósito\". Antes hay que pasar su mercadería a otro lado y cerrar su caja."
        },
        {
          "id": "pos.cargar-producto",
          "capitulo": "Productos",
          "titulo": "Cargar un producto",
          "pista": "agregar mercadería, cambiar el precio, sin costo, escanear el código con el celular",
          "texto": "En Productos, tocá \"Producto nuevo\". Con el nombre y el precio alcanza; el código se lee con el lector o, en el celular, con \"Leer con la cámara\", y la categoría se elige o se escribe una nueva. Para cambiar un precio, tocá el producto. Ahí mismo se le pone la foto, que se ve al vender.\n\nPara cargar muchos seguidos, \"Carga rápida\": un renglón por producto, y al terminar uno se abre el siguiente.\n\nEn los rubros que pesan o miden, Se vende dice si va por unidad, por kilo o por metro: el precio y el stock pasan a ser de eso.\n\nEl stock es opcional: se prende con Llevar el stock y baja solo con cada venta. Cuando llega mercadería se usa \"Sumar\"; para corregirlo, \"Contar de nuevo\"."
        },
        {
          "id": "pos.importar-excel",
          "capitulo": "Productos",
          "titulo": "Cargar los productos desde un Excel",
          "pista": "lista de precios, planilla, subir muchos productos, pasar de otro sistema",
          "texto": "1. Bajá la planilla: En Productos, tocá \"Importar Excel\" y bajá la planilla para completar, o usá tu propia lista: sirve también la que te manda un proveedor, si las columnas tienen título.\n2. Completala: Hacen falta el nombre y el precio. El código, la categoría, la marca, el costo y el stock son opcionales.\n3. Subila: Arrastrá el archivo o tocá para elegirlo. Antes de guardar te muestra cuáles son nuevos, qué precio cambia y cuáles tienen un problema. Si la lista trae un solo precio, elegís si es lo que cobrás o lo que te cuesta.\n\nDato: Un producto que ya está se reconoce por el código o, si no tiene, por el nombre. Una celda vacía deja lo que había. Los talles y colores nuevos se cargan desde el producto. Con \"Bajar Excel\" te llevás todos los que tenés."
        },
        {
          "id": "pos.marcas",
          "capitulo": "Productos",
          "titulo": "Ponerles la marca",
          "pista": "filtrar por marca, qué marca se vende más",
          "texto": "En el producto, escribí la Marca. En Vender se puede buscar por ella, en Productos se filtra, y en Reportes, en Productos, se ve cuál se vende más."
        },
        {
          "id": "pos.cargar-talles",
          "capitulo": "Productos",
          "titulo": "Cargar un producto con talles y colores",
          "pista": "remera S M L, curva de talles",
          "texto": "Al cargarlo, prendé Tiene talles o colores y escribilos separados con coma: S, M, L. Si lleva stock, poné cuántos hay de cada uno.\n\nPara agregar otro más adelante, abrí el producto y tocá \"Sumar talles o colores\". Al cambiar el precio, se elige si va a todos los talles o a ese solo."
        },
        {
          "id": "pos.docena-y-bulto",
          "capitulo": "Productos",
          "titulo": "Precio por docena y por bulto",
          "pista": "medialunas, cajón, pack, caja cerrada",
          "texto": "En el producto, Las 12 juntas es lo que vale la docena, y Unidades por bulto con El bulto entero, lo que vale la caja cerrada. Al llegar a esa cantidad la caja lo cobra solo; lo que sobra va al precio de siempre.\n\nDato: No se suman con un 2x1: se aplica lo que más descuenta."
        },
        {
          "id": "pos.cambiar-precios",
          "capitulo": "Productos",
          "titulo": "Cambiar muchos precios juntos",
          "pista": "aumentar un 10%, precio del día, remarcar",
          "texto": "En Productos, tocá \"Cambiar precios\". Se escribe el nuevo al lado de cada uno, o se pone un porcentaje y se toca \"Calcular los precios nuevos\". Con menos adelante, baja. Nada cambia hasta guardar. También se pueden ver todos como planilla de precios, con los íconos de arriba a la derecha."
        },
        {
          "id": "pos.etiquetas-de-precio",
          "capitulo": "Productos",
          "titulo": "Imprimir etiquetas de precio",
          "pista": "góndola, código de barras propio, etiqueta para la prenda",
          "texto": "En Productos, tocá \"Imprimir etiquetas\" y elegí los productos o una categoría. Salen en hoja A4 para recortar o en el rollo de tickets.\n\nLo que no tiene código de barras puede tener uno propio: tocá \"Ponerles uno\". Con esa etiqueta pegada, se vende con el lector."
        },
        {
          "id": "pos.bolsa-y-suelto",
          "capitulo": "Productos",
          "titulo": "Abrir una bolsa para vender suelto",
          "pista": "alimento de perro por kilo, bolsa de 15 kilos",
          "texto": "Cargá dos productos: la bolsa, por unidad, y el suelto, por kilo. En la bolsa, en Al abrirla pasa a, elegí el suelto y poné cuántos kilos trae.\n\nCuando se termina el suelto, en Productos tocá \"Abrir bolsa\": baja una bolsa y suben sus kilos."
        },
        {
          "id": "pos.ver-stock",
          "capitulo": "Stock y compras",
          "titulo": "Ver y corregir el stock",
          "pista": "cuánto queda, qué falta reponer, inventario, por qué bajó el stock",
          "texto": "En Stock se ve cuánto queda de cada producto y cuánto vale todo lo que hay. Con Para reponer quedan los que llegaron al mínimo.\n\nTocá un producto para corregirlo: \"Sumar\" agrega lo que entró y \"Contar de nuevo\" pone lo que contaste. Abajo está cada venta, compra o merma que lo movió, con el día y quién fue."
        },
        {
          "id": "pos.anotar-compra",
          "capitulo": "Stock y compras",
          "titulo": "Anotar una compra",
          "pista": "proveedor, factura de compra, costo, le debo al proveedor",
          "texto": "En Compras, tocá \"Anotar una compra\" y cargá qué entró, cuánto y a qué costo. Al guardar sube el stock y queda el costo nuevo.\n\nSi el costo cambió, la caja dice a cuánto venderlo para ganar lo mismo: \"Usar ese precio\" lo pone.\n\nSi no está paga, apagá Ya está pagada y queda lo que le debés a cada proveedor. Cuando pagás, abrí la compra y tocá \"Anotar el pago\"."
        },
        {
          "id": "pos.devolver-al-proveedor",
          "capitulo": "Stock y compras",
          "titulo": "Devolverle mercadería al proveedor",
          "pista": "vino vencido, nota de crédito, saldo a favor, vino de más",
          "texto": "En Compras, abrí la compra, tocá \"Devolver al proveedor\" y poné cuánto vuelve de cada producto. Baja del stock y se descuenta de lo que le debés.\n\nSi ya se la habías pagado, elegí \"Queda a favor\" y se descuenta de lo que le debas de otras compras, o \"Me devolvió la plata\"."
        },
        {
          "id": "pos.pases",
          "capitulo": "Stock y compras",
          "titulo": "Pasar mercadería entre sucursales",
          "pista": "del depósito al local, mandar mercadería, transferencia de stock, remito",
          "texto": "En Pases, tocá \"Pasar mercadería\": elegí de dónde sale, a dónde va y cuánto de cada producto. Con \"Guardar el pase\" baja de un lado y sube en el otro.\n\nSi te equivocaste, abrí el pase y tocá \"Deshacer\". En Stock, al tocar un producto se ve cuánto hay en cada lugar."
        },
        {
          "id": "pos.proveedores",
          "capitulo": "Stock y compras",
          "titulo": "Llevar los proveedores",
          "pista": "a quién le compro, cuánto le debo, teléfono del distribuidor, pagarle al proveedor",
          "texto": "En Proveedores, tocá \"Proveedor nuevo\" y cargá su nombre y su teléfono. También se crea solo al anotar una compra con un nombre que no estaba.\n\nAl abrir uno se ve todo lo que le compraste y cuánto le debés. Con \"Pagarle\" anotás lo que le diste: puede ser una parte, y va cubriendo las compras más viejas.\n\nDato: El pago no saca plata de la caja. Si le pagaste con el efectivo del cajón, anotá también el retiro en Caja."
        },
        {
          "id": "pos.gastos",
          "capitulo": "Stock y compras",
          "titulo": "Anotar los gastos",
          "pista": "alquiler, luz, sueldos, impuestos, cuánto me queda",
          "texto": "En Gastos, tocá \"Anotar un gasto\", elegí en qué fue y cuánto. En Reportes se resta de la ganancia y se ve cuánto te quedó.\n\nSi lo pagaste con la plata de la caja abierta, prendé Salió del cajón: queda también como retiro y el cierre da justo.\n\nDato: La mercadería para vender no va acá: es una compra. Si la anotás como gasto, se descuenta dos veces."
        },
        {
          "id": "pos.vencimientos",
          "capitulo": "Stock y compras",
          "titulo": "Llevar los vencimientos",
          "pista": "qué vence pronto, producto vencido",
          "texto": "La fecha se carga al anotar la compra, o con \"Anotar un vencimiento\" para lo que ya tenés. Lo que se vende se descuenta solo, primero lo más viejo. Inicio avisa cuando algo vence en los próximos 15 días.\n\nAl tocar uno se puede \"Tirar lo que queda\", que baja el stock y lo anota en la merma, o sacarlo de la lista si ya no queda."
        },
        {
          "id": "pos.merma",
          "capitulo": "Stock y compras",
          "titulo": "Anotar lo que se tira",
          "pista": "se rompió, se pudrió, consumo propio, falta stock",
          "texto": "Tocá \"Anotar merma\", elegí el producto, cuánto y qué pasó. Baja del stock y queda cuánto costó, también en Reportes."
        },
        {
          "id": "pos.desposte",
          "capitulo": "Stock y compras",
          "titulo": "Anotar un desposte",
          "pista": "media res, cortes, costo del kilo de asado",
          "texto": "Tocá \"Anotar un desposte\" y poné cuánto pesó y costó la media res, y cuántos kilos salieron de cada corte. Suman al stock.\n\nEl costo se reparte según lo que vale cada corte: el lomo carga más que el osobuco. La diferencia entre lo que entró y lo que salió es hueso y grasa."
        },
        {
          "id": "pos.armar-promocion",
          "capitulo": "Promociones y cupones",
          "titulo": "Armar una promoción",
          "pista": "2x1, 3x2, segunda unidad al 50%, oferta por unos días",
          "texto": "1. Elegí de qué tipo: En Promociones, tocá \"Promoción nueva\". Con \"2x1, 3x2…\" ponés cuántas lleva y cuántas paga; con \"Segunda unidad\", qué porcentaje se descuenta en la segunda.\n2. Elegí en qué vale: Buscá los \"Productos\" o leelos con el lector, o marcá \"Categorías enteras\": ahí entran también los que cargues después.\n3. Guardala: Tocá \"Guardar\". El nombre es el que sale en el ticket; si lo dejás vacío se arma solo.\n\nLa caja la aplica sola al llegar a la cantidad, también sin internet. En Vender, cada producto con promoción lo dice al lado, y el descuento se ve en el total y en el ticket.\n\nCon Se pueden mezclar prendido, una gaseosa de cola y una de lima cuentan como dos, y el descuento va en la más barata. Apagado, tiene que llevar dos de la misma. Con Solo algunos días se le pone fecha de inicio, de fin o días de la semana.\n\nPara frenarla por un tiempo, abrila y apagá Activa. Si un producto entra en dos promociones, se aplica la que más descuenta: no se suman. El descuento hecho a mano se calcula sobre lo que queda."
        },
        {
          "id": "pos.armar-cupon",
          "capitulo": "Promociones y cupones",
          "titulo": "Armar un cupón",
          "pista": "código de descuento, volante, clientes que vuelven, 10% con el código",
          "texto": "En Cupones, tocá \"Cupón nuevo\". Poné el código, que es lo que va a decir el cliente, y si descuenta un \"Porcentaje\" o \"Pesos\".\n\nPodés ponerle una compra mínima, fechas y cuántas veces se puede usar entre todos los clientes. Para frenarlo un tiempo, abrilo y apagá Activo.\n\nDato: Si dos cajas usan el último a la vez sin internet, las dos ventas quedan hechas y la segunda lleva un aviso en Ventas."
        },
        {
          "id": "pos.fiar-y-cobrar",
          "capitulo": "Fiado",
          "titulo": "Fiar y cobrar lo que deben",
          "pista": "cuenta corriente, libreta, pago a cuenta, límite",
          "texto": "Al cobrar una venta, elegí \"Fiado\" y a quién. Si no está, se anota ahí mismo con \"Cliente nuevo\".\n\nCuando paga, abrí su cuenta en Clientes y tocá \"Anotar un pago\"; puede ser una parte. Con \"Editar\" se le pone un límite: si se pasa, la caja avisa pero deja vender.\n\nEn la misma ventana, Compras muestra todo lo que se llevó, haya pagado o no."
        },
        {
          "id": "pos.reportes",
          "capitulo": "Reportes y facturas",
          "titulo": "Ver cuánto se vendió y se ganó",
          "pista": "ganancia, lo más vendido, ventas del mes, quién vendió",
          "texto": "En Reportes elegí hoy, los últimos 7 días, este mes u otras fechas. En \"Resumen\" está lo vendido, cómo pagaron y quién vendió. Si tenés sucursales, se puede ver una sola.\n\n- Productos: Lo que más se vendió y cuánto dejó, por categoría y por marca.\n- Clientes: Quiénes compraron más y cuánto fue fiado.\n- Proveedores: Cuánto le compraste a cada uno y cuánto falta pagar.\n- Cajas: Cada caja que se cerró: si dio justa, faltó o sobró.\n- Stock: Cuánto vale la mercadería y lo que hay y no se vende.\n\nCon \"Bajar en Excel\" te llevás los números a una planilla.\n\nTe queda es la ganancia de lo vendido, menos lo que se perdió como merma y los gastos que anotaste en esas fechas.\n\nDato: La ganancia se calcula con el costo de cada producto. Lo que no tiene costo cargado no se cuenta, y ahí mismo dice cuánto es."
        },
        {
          "id": "pos.facturas",
          "capitulo": "Reportes y facturas",
          "titulo": "Facturar una venta",
          "pista": "ARCA, AFIP, factura B, factura C, monotributo, CUIT",
          "texto": "Es opcional. En Facturas se activa con tu CUIT, siguiendo los pasos que muestra la pantalla. Una vez habilitado, abrí la venta en Ventas y tocá \"Hacer factura\".\n\nPara dar marcha atrás, en la misma venta tocá \"Anular factura\": se emite la nota de crédito. Recién después se puede anular la venta."
        },
        {
          "id": "pos.sumar-cajero",
          "capitulo": "Equipo",
          "titulo": "Sumar a un cajero",
          "pista": "empleado, contraseña, que otro use la caja",
          "texto": "En Equipo, tocá \"Sumar a alguien\" y poné su nombre y su email. Le llega un correo para entrar, y además te aparece su contraseña por si no lo ve: sirve por 24 horas y al entrar elige la suya.\n\nUn cajero vende, fía y maneja la caja. No cambia precios, no ve costos y no anula ventas, salvo que se lo permitas. Tocando su nombre se le cambia el rol, se le puede dar otra contraseña con \"Darle otra contraseña\" o \"Sacar\" del equipo. De cada cambio se entera por correo, y lo que vendió queda a su nombre."
        },
        {
          "id": "pos.permisos",
          "capitulo": "Equipo",
          "titulo": "Elegir qué puede hacer cada uno",
          "pista": "que el cajero pueda hacer descuentos, que no vea la ganancia, encargado, roles",
          "texto": "En Equipo, en Qué puede hacer cada rol, tocá un rol y prendé lo que le permitís: hacer descuentos, anular y devolver, cambiar productos y precios, cargar compras, cambiar clientes o ver los reportes. Con Puede todo entra también a la configuración.\n\nPara que dos personas puedan cosas distintas, tocá \"Rol nuevo\", por ejemplo Encargado, y después elegilo al tocar el nombre de cada una."
        },
        {
          "id": "pos.mi-cuenta",
          "capitulo": "Tu cuenta y los avisos",
          "titulo": "Cambiar tu nombre, tu email o tu contraseña",
          "pista": "mi cuenta, perfil, cambiar clave, cambiar mail",
          "texto": "Tocá tu inicial, arriba a la derecha, y entrá a \"Mi cuenta\". Ahí cambiás tu nombre, que queda en cada venta que hacés, y tu email, que es con el que entrás. Para la contraseña, tocá \"Cambiar contraseña\": se cierra la sesión en los otros dispositivos."
        },
        {
          "id": "pos.avisos",
          "capitulo": "Tu cuenta y los avisos",
          "titulo": "Qué avisos llegan y cómo apagarlos",
          "pista": "correos, notificaciones, vencimientos, falta stock, caja sin cerrar, reporte semanal",
          "texto": "A la mañana te llega un solo correo con lo nuevo: cajas sin cerrar, cobros para revisar, ventas anuladas, encargos para hoy, productos por vencer y productos para reponer. Los lunes suma el fiado y lo que les debés a los proveedores. Si no hay nada nuevo, no llega.\n\nSi una caja cierra con una diferencia de $500 o más, el correo sale en el momento a quienes ven los reportes. Cada persona recibe solo lo que su rol le deja ver.\n\nPara apagar los tuyos, entrá a \"Mi cuenta\", en Qué te avisamos. Para apagarlos en todo el equipo, en Configuración, en Avisos.\n\nDato: El reporte de la semana es aparte: llega los lunes por WhatsApp al teléfono del negocio, el que está cargado en Configuración."
        }
      ]
    }
  ]
};
