// Documentos legales del storefront: Términos y Condiciones de Compra,
// Política de Privacidad y Política de Cookies, de cada Comercio hacia sus clientes.
//
// El TEXTO es el de las plantillas que dejó Ale en docs/legales/ (08/09/2026),
// tal cual — acá no se redacta nada: solo se completan las variables
// {{ }} con los datos que ya tiene cada tienda (nombre, razón social y CUIT, email, WhatsApp,
// medios de pago, envíos). Si alguna vez hay que cambiar una palabra del
// texto, se cambia en la plantilla de docs/legales/ Y acá, y se corre la
// fecha de actualización.
//
// Lo que las plantillas marcaban como "nota interna" o como ejemplo entre
// paréntesis no se publica: era guía para nosotros, no texto para el cliente.
//
// Variable con dato opcional:
//   - {{cuit_comercio}}: el CUIT de Configuración → Contacto (11 dígitos, se
//     muestra con guiones), junto con la razón social. Si el Comercio no lo
//     cargó, la frase ", CUIT …" se omite. Con razón social distinta del
//     nombre, ella es el titular y el nombre comercial va entre paréntesis.
//
// Variables que la plantilla pide y hoy la tienda NO tiene como dato:
//   - {{finalidad_marketing_opcional}}: no hay opt-in de marketing → el
//     punto se omite (la plantilla ya decía que va solo si está habilitado).
//   - {{politica_de_cambios_comercial}}: no hay campo propio → va un texto
//     neutro que remite al contacto del Comercio, sin inventar plazos.

import { esRubroTurismo } from '@/modules/turismo/tipos'
import { armarLegalTraslados } from './legalesTraslados'
import type { StorefrontConfigResponse } from './api'

export type TipoDocumentoLegal = 'terminos' | 'privacidad' | 'cookies'

export type BloqueLegal =
  | { tipo: 'parrafo'; texto: string }
  | { tipo: 'lista'; items: string[] }

export type SeccionLegal = { titulo: string; bloques: BloqueLegal[] }

export type DocumentoLegal = {
  titulo: string
  actualizado: string
  secciones: SeccionLegal[]
}

// Fecha de la versión del texto (no de la visita): cambia cuando cambia la
// plantilla.
export const FECHA_ACTUALIZACION_LEGALES = '8 de septiembre de 2026'

// La Política de Cookies es posterior a las plantillas de docs/legales/: el texto lo
// redactó el equipo de producto a partir de lo que la tienda realmente guarda en el
// navegador (ver lib/cookies/consentimiento.ts). Si cambia qué se guarda, se cambia
// acá y se corre esta fecha (y la versión del consentimiento, para volver a preguntar).
export const FECHA_COOKIES = '30 de septiembre de 2026'

// Lo que se completa en las plantillas. Se arma con `datosLegalesDe()` a
// partir de la config pública de la tienda; se expone para poder probarlo.
export type DatosLegales = {
  nombreComercio: string
  // Razón social (Configuración → Contacto), null si no la cargó.
  razonSocial: string | null
  // Con guiones, listo para mostrar; null si no lo cargó.
  cuit: string | null
  email: string | null
  // "WhatsApp +54 9 11 …", "Instagram @tienda", o null si no hay ninguno.
  canalAlternativo: string | null
  mediosDePago: string
  politicaEnvios: string
  // La tienda usa su propio píxel de Meta (Difusión → Anuncios, lib/analytics/pixelTienda.ts).
  conPixelMeta: boolean
  // Un sitio de Traslados que mide sus anuncios de Google (lib/analytics/googleAds.ts).
  conGoogleAds: boolean
  // Traslados: una página informativa, sin compras, que cuenta los toques en Llamar y WhatsApp (modules/turismo/contactos.ts).
  traslados: boolean
}

const CARRIERS: Record<string, string> = {
  CORREO_ARGENTINO: 'Correo Argentino',
  OCA: 'OCA',
  ANDREANI: 'Andreani',
  VIA_CARGO: 'Vía Cargo',
  DELIVERY_APP: 'delivery local',
  OTRO: 'otros transportistas',
}

function listar(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`
}

const fmtPesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`

export function datosLegalesDe(config: StorefrontConfigResponse): DatosLegales {
  const nombreComercio = config.appearance?.storeName || config.business.name
  const email = config.contact?.email?.trim() || null
  const razonSocial = config.contact?.legalName?.trim() || null
  const digitosCuit = config.contact?.cuit?.replace(/\D/g, '') ?? ''
  const cuit = digitosCuit.length === 11 ? `${digitosCuit.slice(0, 2)}-${digitosCuit.slice(2, 10)}-${digitosCuit.slice(10)}` : null

  const wpp = config.contact?.whatsapp?.trim()
  const ig = config.contact?.instagram?.trim()
  const canalAlternativo = wpp
    ? `WhatsApp (${wpp})`
    : ig
      ? `Instagram (${ig.startsWith('@') || ig.startsWith('http') ? ig : `@${ig}`})`
      : null

  const pago = config.payment
  const medios: string[] = []
  if (pago?.acceptsMercadopago) medios.push('Mercado Pago')
  if (pago?.acceptsTransfer) medios.push('transferencia bancaria')
  if (pago?.acceptsCash) medios.push(pago.acceptsPickup ? 'efectivo con retiro en el local' : 'efectivo')
  const mediosDePago = medios.length ? listar(medios) : 'los medios de pago indicados al finalizar la compra'

  // Envíos: si el Comercio escribió su política, va la suya; si no, se arma
  // con lo que tiene configurado (transportistas, envío gratis, retiro).
  const envio = config.shipping
  let politicaEnvios = envio?.shippingPolicy?.trim() || ''
  if (!politicaEnvios) {
    const partes: string[] = []
    const carriers = (envio?.enabledCarriers ?? []).map((c) => CARRIERS[c] ?? c)
    if (carriers.length) partes.push(`Realizamos envíos a través de ${listar(carriers)}.`)
    if (envio?.freeShippingFrom != null && envio.freeShippingFrom > 0) partes.push(`El envío es gratis en compras desde ${fmtPesos(envio.freeShippingFrom)}.`)
    if (pago?.acceptsPickup) partes.push(pago.pickupAddress ? `También podés retirar tu compra sin cargo en ${pago.pickupAddress}.` : 'También podés retirar tu compra sin cargo en nuestro local.')
    partes.push('El costo y el tiempo estimado de entrega se informan al finalizar la compra, antes de confirmar el pedido.')
    politicaEnvios = partes.join(' ')
  }

  const conPixelMeta = !!config.business.metaPixelId
  const conGoogleAds = !!config.business.googleAds
  const traslados = esRubroTurismo(config.business.industry)

  return { nombreComercio, razonSocial, cuit, email, canalAlternativo, mediosDePago, politicaEnvios, conPixelMeta, conGoogleAds, traslados }
}

// "{{nombre_comercio}}, CUIT {{cuit_comercio}}" → sin CUIT queda solo el nombre.
// Con razón social distinta del nombre: "Zapatos Lorena S.R.L. (Zapatos Lorena), CUIT 30-…".
export const conCuit = (d: DatosLegales) => {
  const titular = d.razonSocial && d.razonSocial !== d.nombreComercio ? `${d.razonSocial} (${d.nombreComercio})` : d.nombreComercio
  return d.cuit ? `${titular}, CUIT ${d.cuit}` : titular
}

// "…escribirnos a {{email}} o a través de {{canal}}." con los dos opcionales.
export function contacto(d: DatosLegales, prefijo: string): string {
  if (d.email && d.canalAlternativo) return `${prefijo} a ${d.email} o a través de ${d.canalAlternativo}.`
  if (d.email) return `${prefijo} a ${d.email}.`
  if (d.canalAlternativo) return `${prefijo} a través de ${d.canalAlternativo}.`
  return `${prefijo} por los canales de contacto de esta ${d.traslados ? 'página' : 'tienda'}.`
}

export function armarTerminos(d: DatosLegales): DocumentoLegal {
  return {
    titulo: `Términos y Condiciones de Compra — ${d.nombreComercio}`,
    actualizado: FECHA_ACTUALIZACION_LEGALES,
    secciones: [
      {
        titulo: '1. Quiénes son las partes',
        bloques: [
          { tipo: 'parrafo', texto: `Esta tienda es operada por ${conCuit(d)} (en adelante, "el Comercio", "nosotros"), a través de la plataforma tecnológica Órbita. Al realizar una compra en esta tienda, aceptás estos Términos y Condiciones de Compra.` },
          { tipo: 'parrafo', texto: `Órbita es exclusivamente el proveedor de la tecnología sobre la que funciona esta tienda. La venta de los productos ofrecidos aquí es realizada directamente por ${d.nombreComercio}, quien es el único responsable frente a vos como comprador.` },
        ],
      },
      {
        titulo: '2. Precios',
        bloques: [
          { tipo: 'parrafo', texto: 'Los precios exhibidos en esta tienda están expresados en pesos argentinos e incluyen los impuestos nacionales correspondientes. Junto al precio final, se indica el precio sin impuestos nacionales conforme a la normativa vigente de exhibición de precios.' },
          { tipo: 'parrafo', texto: 'Los precios pueden ser modificados sin previo aviso, pero el precio válido para tu compra es el que figuraba al momento de confirmar el pedido.' },
        ],
      },
      {
        titulo: '3. Medios de pago',
        bloques: [{ tipo: 'parrafo', texto: `Esta tienda acepta los siguientes medios de pago: ${d.mediosDePago}.` }],
      },
      {
        titulo: '4. Proceso de compra',
        bloques: [{ tipo: 'parrafo', texto: 'Tu pedido se considera confirmado una vez que recibís la confirmación correspondiente por parte del Comercio. El Comercio podrá actualizar el estado de tu pedido (pendiente, confirmado, enviado, entregado, etc.), y recibirás una notificación ante cada cambio de estado.' }],
      },
      {
        titulo: '5. Envíos',
        bloques: [{ tipo: 'parrafo', texto: d.politicaEnvios }],
      },
      {
        titulo: '6. Derecho de arrepentimiento',
        bloques: [
          { tipo: 'parrafo', texto: 'Si realizaste tu compra a distancia (a través de esta tienda online), tenés derecho a revocar la aceptación de tu compra dentro de los 10 (diez) días corridos desde que recibiste el producto, sin necesidad de justificar tu decisión y sin costo alguno, conforme al artículo 34 de la Ley N.º 24.240 y a la normativa vigente sobre botón de arrepentimiento.' },
          { tipo: 'parrafo', texto: 'Para ejercer este derecho, podés usar el botón de "Arrepentimiento / Devolución" disponible en esta tienda. Al enviar tu solicitud, vas a recibir un número de trámite de forma inmediata.' },
          { tipo: 'lista', items: [
            'No es necesario que te registres ni realices ningún trámite adicional para usar este derecho.',
            'Los gastos de devolución del producto corren por cuenta del Comercio.',
            'Tenés derecho a que se te reintegre el dinero abonado. El Comercio puede ofrecerte una nota de crédito como alternativa, pero vos podés rechazarla y pedir el reintegro de tu dinero.',
            'Si tu pedido ya fue despachado al momento de tu solicitud, el reintegro se procesará una vez que el Comercio recupere el producto (ya sea porque se intercepta el envío o porque lo devolvés tras recibirlo).',
          ] },
        ],
      },
      {
        titulo: '7. Garantía legal por defectos',
        bloques: [
          { tipo: 'parrafo', texto: 'Si el producto que recibiste presenta un defecto de fabricación, contás con la garantía legal establecida por la Ley N.º 24.240, con una vigencia mínima de 6 (seis) meses desde la entrega. Podés solicitarla a través del mismo botón de "Arrepentimiento / Devolución", indicando el motivo correspondiente.' },
          { tipo: 'parrafo', texto: 'Ante un defecto confirmado, tenés derecho a elegir entre:' },
          { tipo: 'lista', items: [
            'La reparación del producto sin cargo.',
            'Su cambio por otro de idénticas características.',
            'La devolución del dinero abonado.',
          ] },
          { tipo: 'parrafo', texto: 'Los gastos que demande la garantía corren por cuenta del Comercio.' },
        ],
      },
      {
        titulo: '8. Cambios y devoluciones por otros motivos',
        bloques: [{ tipo: 'parrafo', texto: contacto(d, 'Para cambios por otros motivos (por ejemplo, talle o color), fuera del plazo de arrepentimiento y sin defecto, comunicate con el Comercio para coordinarlos') }],
      },
      {
        titulo: '9. Datos personales',
        bloques: [{ tipo: 'parrafo', texto: 'El tratamiento de tus datos personales al comprar en esta tienda se rige por nuestra Política de Privacidad.' }],
      },
      {
        titulo: '10. Ley aplicable',
        bloques: [{ tipo: 'parrafo', texto: 'Estas condiciones se rigen por las leyes de la República Argentina, en particular por la Ley N.º 24.240 de Defensa del Consumidor.' }],
      },
      {
        titulo: '11. Contacto',
        bloques: [{ tipo: 'parrafo', texto: contacto(d, 'Ante cualquier consulta, podés escribirnos') }],
      },
    ],
  }
}

export function armarPrivacidad(d: DatosLegales): DocumentoLegal {
  return {
    titulo: `Política de Privacidad de ${d.nombreComercio}`,
    actualizado: FECHA_ACTUALIZACION_LEGALES,
    secciones: [
      {
        titulo: '1. Quién es responsable de tus datos',
        bloques: [
          { tipo: 'parrafo', texto: `Esta tienda es operada por ${conCuit(d)}${d.email ? `, con contacto en ${d.email}` : ''} (en adelante, "nosotros", "el Comercio"). Somos los responsables del tratamiento de los datos personales que nos brindás al comprar o interactuar con esta tienda, conforme a la Ley N.º 25.326 de Protección de Datos Personales.` },
          { tipo: 'parrafo', texto: 'Esta tienda funciona sobre la plataforma tecnológica Órbita, que aloja y procesa estos datos por nuestra cuenta y orden, en su carácter de encargado del tratamiento.' },
        ],
      },
      {
        titulo: '2. Qué datos recolectamos',
        bloques: [
          { tipo: 'parrafo', texto: 'Cuando comprás o te contactás con nosotros a través de esta tienda, podemos recolectar:' },
          { tipo: 'lista', items: [
            'Nombre y apellido.',
            'Dirección de entrega.',
            'Teléfono y/o email de contacto.',
            'Historial de pedidos y compras.',
            'Datos de facturación, cuando corresponda.',
          ] },
          { tipo: 'parrafo', texto: 'No recolectamos ni almacenamos los datos completos de tu tarjeta de crédito o débito. El pago se procesa directamente a través de Mercado Pago (u otro medio de pago habilitado en esta tienda), conforme a sus propios términos y medidas de seguridad.' },
        ],
      },
      {
        titulo: '3. Para qué usamos tus datos',
        bloques: [
          { tipo: 'lista', items: [
            'Procesar y gestionar tu pedido (confirmación, envío, facturación).',
            'Comunicarnos con vos sobre el estado de tu compra.',
            'Atender consultas, reclamos, devoluciones o solicitudes de garantía.',
          ] },
          { tipo: 'parrafo', texto: 'No compartimos tus datos con terceros ajenos a la operación de esta tienda, salvo con los proveedores necesarios para prestar el servicio (por ejemplo, la plataforma Órbita que aloja la tienda, el servicio de pago, y la empresa de envíos cuando corresponda).' },
          ...(d.conPixelMeta ? [{ tipo: 'parrafo' as const, texto: 'Para medir nuestros anuncios en Instagram y Facebook, cuando comprás le avisamos a Meta Platforms el monto y los productos de la compra, junto con tu email, tu teléfono y tu nombre convertidos en un código irreversible (no viajan legibles), para que Meta pueda relacionar la compra con un anuncio. Si en el aviso de cookies elegís "Solo necesarias", no le avisamos nada de tus compras en esta tienda.' }] : []),
        ],
      },
      {
        titulo: '4. Tus derechos',
        bloques: [
          { tipo: 'parrafo', texto: contacto(d, 'Tenés derecho a acceder, rectificar, actualizar o solicitar la supresión de tus datos personales. Podés ejercer estos derechos escribiendo') },
          { tipo: 'parrafo', texto: 'La Agencia de Acceso a la Información Pública (AAIP) es el Órgano de Control de la Ley N.º 25.326 y tiene la atribución de atender denuncias y reclamos vinculados al tratamiento de tus datos personales.' },
        ],
      },
      {
        titulo: '5. Conservación de los datos',
        bloques: [{ tipo: 'parrafo', texto: 'Conservamos tus datos mientras sea necesario para cumplir con la finalidad para la que fueron recolectados y con las obligaciones legales o fiscales que nos resulten aplicables.' }],
      },
      {
        titulo: '6. Contacto',
        bloques: [{ tipo: 'parrafo', texto: contacto(d, 'Ante cualquier consulta sobre esta política o sobre tus datos personales, podés escribirnos') }],
      },
    ],
  }
}

export function armarCookies(d: DatosLegales): DocumentoLegal {
  return {
    titulo: `Política de Cookies de ${d.nombreComercio}`,
    actualizado: FECHA_COOKIES,
    secciones: [
      {
        titulo: '1. Qué son las cookies',
        bloques: [
          { tipo: 'parrafo', texto: 'Las cookies son pequeños archivos que un sitio web guarda en tu navegador. Junto con ellas, los sitios usan otras tecnologías parecidas (como el almacenamiento local del navegador) para recordar cosas: quién sos, qué tenés en el carrito o cómo preferís ver la página. En esta política las llamamos, en conjunto, "cookies".' },
          { tipo: 'parrafo', texto: `Esta tienda, operada por ${conCuit(d)}, funciona sobre la plataforma Órbita, que es quien las guarda por nuestra cuenta.` },
        ],
      },
      {
        titulo: '2. Cookies necesarias',
        bloques: [
          { tipo: 'parrafo', texto: 'Hacen que la tienda funcione y no se pueden desactivar, porque sin ellas no podrías comprar. No se usan para publicidad.' },
          { tipo: 'lista', items: [
            'Sesión de tu cuenta (orbita_refresh_customer): solo se crea si iniciás sesión. Te mantiene conectado por hasta 30 días y se borra al cerrar sesión. Es una cookie protegida: los scripts de la página no pueden leerla, solo viaja por conexiones seguras y no se envía desde otros sitios.',
            'Carrito y cupón: qué productos agregaste y el código de descuento que aplicaste, para que no se pierdan si recargás o cerrás la página.',
            'Datos del pedido en curso: lo que completaste en el checkout y el email con el que hiciste el pedido, mientras la pestaña sigue abierta.',
            'Preferencias: si elegiste el modo claro u oscuro, si ya viste un anuncio o un juego con premio de la tienda y tu elección en el aviso de cookies.',
          ] },
        ],
      },
      {
        titulo: '3. Cookies de estadísticas',
        bloques: [
          { tipo: 'parrafo', texto: `Contamos cuántas personas visitan la tienda y qué páginas miran, para que el Comercio sepa qué funciona.${d.conPixelMeta || d.conGoogleAds ? '' : ' Es lo único opcional que usamos:'}` },
          { tipo: 'lista', items: [
            'En tu navegador se guarda una marca (orbita_v_…) que dura mientras la pestaña esté abierta, para contar una sola visita por sesión y no una por cada página.',
            'En el servidor se registra la visita con estos datos: la tienda, el dominio y la página visitada, y la fecha y hora. No se guarda tu dirección IP ni ningún dato que te identifique.',
          ] },
          { tipo: 'parrafo', texto: 'Si en el aviso de cookies elegís "Solo necesarias", tu visita no se cuenta. Podés cambiar de idea cuando quieras desde "Preferencias de cookies", al pie de la tienda.' },
        ],
      },
      d.conPixelMeta || d.conGoogleAds
        ? {
            titulo: '4. Cookies de publicidad',
            bloques: [
              ...(d.conGoogleAds ? [
                { tipo: 'parrafo' as const, texto: 'Usamos la medición de Google Ads para saber cuáles de nuestros anuncios en Google traen contactos. Google guarda en tu navegador sus cookies (las que empiezan con _gcl) con el anuncio que te trajo y, si tocás Llamar o WhatsApp, le avisamos que hubo un contacto. No le pasamos tu nombre, tu teléfono ni lo que nos escribas, y no lo usamos para mostrarte anuncios después.' },
                { tipo: 'parrafo' as const, texto: 'Google trata estos datos según su propia política de privacidad. Si en el aviso de cookies elegís "Solo necesarias" (o apagás "Publicidad" en "Personalizar"), no se carga.' },
              ] : []),
              ...(d.conPixelMeta ? [
              { tipo: 'parrafo' as const, texto: 'Usamos el píxel de Meta (la empresa de Instagram y Facebook) para saber qué nos traen nuestros anuncios y mostrárselos a personas con intereses parecidos a los de quienes nos compran:' },
              { tipo: 'lista' as const, items: [
                'En tu navegador, Meta guarda sus cookies (_fbp y, si llegaste desde un anuncio, _fbc).',
                'Le contamos a Meta las páginas que visitás, los productos que mirás, lo que agregás al carrito, cuándo empezás a comprar y tus compras (monto y productos).',
                'Cuando comprás, además se lo avisamos desde nuestro servidor con tu email, tu teléfono y tu nombre convertidos en un código irreversible, junto con tu dirección IP y tu navegador, para que Meta pueda relacionarlo con un anuncio.',
              ] },
              { tipo: 'parrafo' as const, texto: 'Meta trata estos datos según su propia política de privacidad. Si en el aviso de cookies elegís "Solo necesarias" (o apagás "Publicidad" en "Personalizar"), no se carga el píxel y no le avisamos nada de tus compras.' },
              ] : []),
            ],
          }
        : {
            titulo: '4. Lo que no usamos',
            bloques: [{ tipo: 'parrafo', texto: 'Esta tienda no usa cookies de publicidad, no arma perfiles sobre lo que hacés y no te sigue por otros sitios.' }],
          },
      {
        titulo: '5. Servicios de terceros',
        bloques: [
          { tipo: 'parrafo', texto: 'Al usar ciertas funciones salís de esta tienda o se cargan contenidos de otras empresas, que pueden guardar sus propias cookies y las tratan según sus políticas:' },
          { tipo: 'lista', items: [
            'Mercado Pago: cuando elegís pagar con este medio, completás el pago en su sitio.',
            'Google: si la tienda te permite ingresar con tu cuenta de Google, o si su diseño usa tipografías de Google Fonts (Google recibe tu dirección IP para entregarlas).',
            'YouTube o Vimeo: si la tienda incluye videos de estos servicios, pueden guardar cookies al reproducirlos.',
            'WhatsApp y redes sociales: al tocar sus enlaces salís de la tienda hacia esas aplicaciones.',
          ] },
        ],
      },
      {
        titulo: '6. Cómo cambiar tu elección',
        bloques: [
          { tipo: 'parrafo', texto: 'Podés modificar tus preferencias en cualquier momento desde "Preferencias de cookies", al pie de la tienda. También podés borrar o bloquear las cookies desde la configuración de tu navegador; si bloqueás las necesarias, partes de la tienda (iniciar sesión, el carrito) van a dejar de funcionar.' },
        ],
      },
      {
        titulo: '7. Cambios y contacto',
        bloques: [
          { tipo: 'parrafo', texto: 'Si cambia qué cookies usamos o para qué, actualizamos esta política y volvemos a preguntarte tu elección.' },
          { tipo: 'parrafo', texto: contacto(d, 'Ante cualquier consulta sobre esta política, podés escribirnos') },
        ],
      },
    ],
  }
}

export function armarDocumentoLegal(tipo: TipoDocumentoLegal, config: StorefrontConfigResponse): DocumentoLegal {
  const d = datosLegalesDe(config)
  if (d.traslados) return armarLegalTraslados(tipo, d)
  if (tipo === 'terminos') return armarTerminos(d)
  return tipo === 'cookies' ? armarCookies(d) : armarPrivacidad(d)
}
