// Los documentos legales de un sitio de Traslados. Los de una tienda (legales.ts, plantillas de docs/legales/) hablan de
// compras, envíos y carrito, y acá no hay nada de eso: la página muestra los destinos y el viaje se acuerda por teléfono o
// WhatsApp.
//
// OJO: este texto lo redactó el equipo de producto a partir de lo que la página hace de verdad; no salió de una plantilla
// de Ale como los otros. Si cambia qué se guarda o qué se puede hacer en la página, se cambia acá y se corre la fecha.
import { conCuit, contacto, type DatosLegales, type DocumentoLegal, type TipoDocumentoLegal } from './legales'

export const FECHA_LEGALES_TRASLADOS = '28 de diciembre de 2026'

const p = (texto: string) => ({ tipo: 'parrafo' as const, texto })
const lista = (...items: string[]) => ({ tipo: 'lista' as const, items })
const SOLO_NECESARIAS = 'Si en el aviso de cookies elegís "Solo necesarias" (o apagás "Publicidad" en "Personalizar"), no se carga.'

function terminos(d: DatosLegales): DocumentoLegal {
  return {
    titulo: `Términos y Condiciones — ${d.nombreComercio}`,
    actualizado: FECHA_LEGALES_TRASLADOS,
    secciones: [
      { titulo: '1. Quiénes somos', bloques: [
        p(`Esta página es de ${conCuit(d)} (en adelante, "nosotros"), y funciona sobre la plataforma tecnológica Órbita.`),
        p(`Órbita es exclusivamente el proveedor de la tecnología de esta página: no presta los traslados ni interviene en lo que acordemos. El servicio lo presta ${d.nombreComercio}.`),
      ] },
      { titulo: '2. Para qué sirve esta página', bloques: [
        p('Acá mostramos los destinos a los que vamos, nuestros vehículos y cómo contactarnos. En esta página no se compra, no se paga ni queda reservado ningún viaje: para eso hablamos por teléfono o WhatsApp.'),
      ] },
      { titulo: '3. Precios', bloques: [
        p('Los precios publicados están en pesos argentinos y son de referencia. El precio de tu viaje te lo confirmamos antes de que lo aceptes, según la fecha, el horario, el recorrido, cuántos viajan y el equipaje.'),
        p('Si un destino no tiene precio publicado, es porque se cotiza en cada caso: consultanos.'),
      ] },
      { titulo: '4. Cómo se acuerda un viaje', bloques: [
        p('El viaje queda acordado cuando confirmamos con vos el día, la hora, el lugar de salida, el destino, cuántos viajan, el precio y la forma de pago. Consultarnos no te obliga a contratar.'),
      ] },
      { titulo: '5. Cambios y cancelaciones', bloques: [
        p(contacto(d, 'Si necesitás cambiar o cancelar un viaje, avisanos cuanto antes: podés escribirnos')),
        p('Las condiciones de cambio y cancelación te las informamos al acordar el viaje. Nada de lo que dice esta página limita los derechos que te da la Ley N.º 24.240 de Defensa del Consumidor.'),
      ] },
      { titulo: '6. Testimonios', bloques: [
        p('Los testimonios los escriben pasajeros y los revisamos antes de publicarlos. Si dejaste uno y querés que lo saquemos, pedínoslo.'),
      ] },
      { titulo: '7. Datos personales', bloques: [p('El tratamiento de tus datos personales se rige por nuestra Política de Privacidad.')] },
      { titulo: '8. Ley aplicable', bloques: [p('Estas condiciones se rigen por las leyes de la República Argentina, en particular por la Ley N.º 24.240 de Defensa del Consumidor.')] },
      { titulo: '9. Contacto', bloques: [p(contacto(d, 'Ante cualquier consulta, podés escribirnos'))] },
    ],
  }
}

function privacidad(d: DatosLegales): DocumentoLegal {
  return {
    titulo: `Política de Privacidad de ${d.nombreComercio}`,
    actualizado: FECHA_LEGALES_TRASLADOS,
    secciones: [
      { titulo: '1. Quién es responsable de tus datos', bloques: [
        p(`Esta página es de ${conCuit(d)}${d.email ? `, con contacto en ${d.email}` : ''} (en adelante, "nosotros"). Somos los responsables del tratamiento de los datos personales que nos dejás, conforme a la Ley N.º 25.326 de Protección de Datos Personales.`),
        p('La página funciona sobre la plataforma tecnológica Órbita, que aloja y procesa estos datos por nuestra cuenta y orden, en su carácter de encargado del tratamiento.'),
      ] },
      { titulo: '2. Qué datos recibimos', bloques: [
        p('Podés mirar toda la página sin crear una cuenta ni dejarnos tus datos. Los recibimos solo en estos casos:'),
        lista(
          'Si nos llamás o nos escribís: tu teléfono y lo que nos cuentes para organizar el viaje. Esa conversación pasa por teléfono o por WhatsApp, no por esta página.',
          'Si dejás un testimonio: el nombre que pongas, de dónde sos y el viaje que hiciste (si lo indicás), tu puntaje y tu texto. Si lo publicamos, se ve en la página.',
        ),
        p('Esta página no te pide datos de tarjetas ni de cuentas bancarias.'),
      ] },
      { titulo: '3. Para qué usamos tus datos', bloques: [
        lista('Responder tu consulta y organizar tu viaje.', 'Mostrar tu testimonio, si lo dejaste.'),
        p('No vendemos tus datos ni los compartimos con terceros ajenos al servicio, salvo con los proveedores necesarios para prestarlo (por ejemplo, la plataforma Órbita, que aloja la página).'),
        ...(d.conGoogleAds ? [p('Para saber qué anuncios nuestros en Google traen contactos, cuando tocás Llamar o WhatsApp le avisamos a Google que hubo un contacto. No le pasamos tu nombre, tu teléfono ni lo que nos escribas. Está explicado en la Política de Cookies.')] : []),
      ] },
      { titulo: '4. Tus derechos', bloques: [
        p(contacto(d, 'Tenés derecho a acceder, rectificar, actualizar o solicitar la supresión de tus datos personales. Podés ejercer estos derechos escribiendo')),
        p('La Agencia de Acceso a la Información Pública (AAIP) es el Órgano de Control de la Ley N.º 25.326 y tiene la atribución de atender denuncias y reclamos vinculados al tratamiento de tus datos personales.'),
      ] },
      { titulo: '5. Conservación de los datos', bloques: [p('Conservamos tus datos mientras sea necesario para cumplir con la finalidad para la que los recibimos y con las obligaciones legales o fiscales que nos resulten aplicables.')] },
      { titulo: '6. Contacto', bloques: [p(contacto(d, 'Ante cualquier consulta sobre esta política o sobre tus datos personales, podés escribirnos'))] },
    ],
  }
}

function cookies(d: DatosLegales): DocumentoLegal {
  return {
    titulo: `Política de Cookies de ${d.nombreComercio}`,
    actualizado: FECHA_LEGALES_TRASLADOS,
    secciones: [
      { titulo: '1. Qué son las cookies', bloques: [
        p('Las cookies son pequeños archivos que un sitio web guarda en tu navegador. Junto con ellas, los sitios usan otras tecnologías parecidas (como el almacenamiento local del navegador). En esta política las llamamos, en conjunto, "cookies".'),
        p(`Esta página, de ${conCuit(d)}, funciona sobre la plataforma Órbita, que es quien las guarda por nuestra cuenta.`),
      ] },
      { titulo: '2. Cookies necesarias', bloques: [
        p('Hacen que la página funcione y no se usan para publicidad:'),
        lista('Tu elección en el aviso de cookies, para no volver a preguntarte cada vez.', 'Tus preferencias para ver la página, si las cambiaste.'),
      ] },
      { titulo: '3. Cookies de estadísticas', bloques: [
        p('Contamos cuántas personas visitan la página, para saber qué funciona.'),
        lista(
          'En tu navegador se guarda una marca que dura mientras la pestaña esté abierta, para contar una sola visita por sesión y no una por cada página.',
          'En el servidor se registra la visita con el dominio y la página visitada, y la fecha y hora. No se guarda tu dirección IP ni ningún dato que te identifique.',
          'Si tocás Llamar o WhatsApp, sumamos uno a un contador: el botón, la página, el día y si llegaste desde un anuncio de Google. No guardamos quién fue.',
        ),
        p('Si en el aviso de cookies elegís "Solo necesarias", tu visita no se cuenta.'),
      ] },
      d.conGoogleAds || d.conPixelMeta
        ? { titulo: '4. Cookies de publicidad', bloques: [
            ...(d.conGoogleAds ? [
              p('Usamos la medición de Google Ads para saber cuáles de nuestros anuncios en Google traen contactos. Google guarda en tu navegador sus cookies (las que empiezan con _gcl) con el anuncio que te trajo y, si tocás Llamar o WhatsApp, le avisamos que hubo un contacto. No le pasamos tu nombre, tu teléfono ni lo que nos escribas, y no lo usamos para mostrarte anuncios después.'),
              p(`Google trata estos datos según su propia política de privacidad. ${SOLO_NECESARIAS}`),
            ] : []),
            ...(d.conPixelMeta ? [
              p('Usamos el píxel de Meta (la empresa de Instagram y Facebook) para saber qué nos traen nuestros anuncios. Meta guarda sus cookies en tu navegador (_fbp y, si llegaste desde un anuncio, _fbc) y recibe qué páginas de este sitio visitás.'),
              p(`Meta trata estos datos según su propia política de privacidad. ${SOLO_NECESARIAS}`),
            ] : []),
          ] }
        : { titulo: '4. Lo que no usamos', bloques: [p('Esta página no usa cookies de publicidad, no arma perfiles sobre lo que hacés y no te sigue por otros sitios.')] },
      { titulo: '5. Servicios de terceros', bloques: [
        lista(
          'Google Fonts: el diseño usa tipografías de este servicio, y Google recibe tu dirección IP para entregarlas.',
          'WhatsApp y redes sociales: al tocar sus enlaces salís de esta página hacia esas aplicaciones, que tratan tus datos según sus propias políticas.',
        ),
      ] },
      { titulo: '6. Cómo cambiar tu elección', bloques: [
        p('Podés modificar tus preferencias en cualquier momento desde "Preferencias de cookies", al pie de la página. También podés borrar o bloquear las cookies desde la configuración de tu navegador.'),
      ] },
      { titulo: '7. Cambios y contacto', bloques: [
        p('Si cambia qué cookies usamos o para qué, actualizamos esta política y volvemos a preguntarte tu elección.'),
        p(contacto(d, 'Ante cualquier consulta sobre esta política, podés escribirnos')),
      ] },
    ],
  }
}

export function armarLegalTraslados(tipo: TipoDocumentoLegal, d: DatosLegales): DocumentoLegal {
  if (tipo === 'terminos') return terminos(d)
  return tipo === 'cookies' ? cookies(d) : privacidad(d)
}
