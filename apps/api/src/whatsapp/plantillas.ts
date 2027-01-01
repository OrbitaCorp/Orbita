// Las plantillas de mensajes que Órbita crea en la cuenta de WhatsApp Business
// de cada negocio. WhatsApp solo deja escribirle a alguien que no escribió en
// las últimas 24 h con una plantilla que Meta aprobó antes: el recordatorio de
// una reserva es eso.
//
// Una por módulo, porque el botón lleva a la ruta de "mi reserva" de cada uno
// (RUTA_MI_RESERVA) y el texto dice qué se reservó. El link va al subdominio
// de Órbita del negocio, como los emails: la parte fija de la dirección queda
// en la plantilla y el enlace personal de la reserva es la variable.
//
// Reglas de Meta que esto cumple: nombre en minúsculas y guiones bajos; las
// variables no van al principio ni al final del texto; cada una lleva su
// ejemplo; y un valor no puede tener saltos de línea, tabulaciones ni más de
// cuatro espacios seguidos (limpiarParametro).
import { CANCELAR_PEDIDO, CONFIRMAR_PEDIDO, idDelPedido } from './whatsapp-dueno-pedidos';
import type { ReservaModulo } from '@prisma/client';
import { RUTA_MI_RESERVA } from '../reservas/reservas-avisos.service';

export const IDIOMA = 'es_AR';

const QUE: Record<ReservaModulo, string> = { TURNOS: 'turno', ALQUILERES: 'reserva', GIMNASIO: 'clase' };

/** El nombre de la plantilla de recordatorio de un módulo, en Meta. */
export const nombreRecordatorio = (modulo: ReservaModulo) => `orbita_recordatorio_${QUE[modulo]}`;

const cuerpo = (modulo: ReservaModulo) =>
  `Hola {{1}}, te recordamos tu ${QUE[modulo]} en {{2}}: {{3}}. Si no podés ir, cancelalo o cambialo desde el botón, así el lugar le queda a otra persona.`;

const baseDelLink = (subdominio: string, modulo: ReservaModulo) => `https://${subdominio}.orbita.site${RUTA_MI_RESERVA[modulo]}/`;

/** Lo que se manda a Meta para crear la plantilla de recordatorio en la cuenta de un negocio. */
export function plantillaRecordatorio(modulo: ReservaModulo, subdominio: string) {
  return {
    name: nombreRecordatorio(modulo),
    language: IDIOMA,
    category: 'UTILITY',
    components: [
      { type: 'BODY', text: cuerpo(modulo), example: { body_text: [['Ana', 'Barbería Norte', 'Corte con Martín, viernes 4 de diciembre a las 10:00']] } },
      { type: 'BUTTONS', buttons: [{ type: 'URL', text: `Ver mi ${QUE[modulo]}`, url: `${baseDelLink(subdominio, modulo)}{{1}}`, example: [`${baseDelLink(subdominio, modulo)}Ab3x9KqLmNoPqRsTuVwXyZ0123456789`] }] },
    ],
  };
}

// ─── "Te toca volver" (Avanzado de Turnos) ───────────────────────────────────
// Pasado el tiempo que el negocio dijo para un servicio (pestañas, uñas, un
// corte), al cliente le llega esto. Fuera de las 24 h hace falta plantilla, y es
// de MARKETING para Meta (invita a volver a comprar): la cobra más cara que una
// de UTILITY, y la persona puede silenciar al negocio. El botón lleva a la
// página de reservas; si contesta, el chat le llega al negocio (o a Orbi, que
// en plan Centro le da el turno ahí mismo).

/** El nombre de la plantilla de "te toca volver", en Meta. */
export const NOMBRE_VOLVER = 'orbita_volver_visita';
/** La primera decía "desde tu último {{3}}", que queda mal con "limpieza". Mismas variables, en el mismo orden: quien ya la
 *  tenía aprobada la sigue usando hasta que Meta apruebe la nueva (whatsapp-recordatorios). */
export const NOMBRE_VOLVER_ANTERIOR = 'orbita_volver_turno';

const CUERPO_VOLVER =
  'Hola {{1}}, ya hace {{2}} de tu última visita ({{3}}) a {{4}}. ¿Reservamos la próxima? Elegí el día desde el botón o respondé este mensaje.';

/** Lo que se manda a Meta para crear la plantilla de "te toca volver" en la cuenta de un negocio. */
export function plantillaVolver(subdominio: string) {
  return {
    name: NOMBRE_VOLVER,
    language: IDIOMA,
    category: 'MARKETING',
    components: [
      { type: 'BODY', text: CUERPO_VOLVER, example: { body_text: [['Ana', '3 semanas', 'service de extensiones', 'Estudio Pestañas']] } },
      { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Reservar mi turno', url: `https://${subdominio}.orbita.site/reserva` }] },
    ],
  };
}

/** Los componentes del mensaje de "te toca volver" (el botón no lleva variable). */
export function componentesVolver(v: { nombre: string; tiempo: string; servicio: string; negocio: string }) {
  return [{ type: 'body', parameters: [v.nombre, v.tiempo, v.servicio, v.negocio].map((text) => ({ type: 'text', text: limpiarParametro(text) })) }];
}

/** Un valor para una variable: sin saltos de línea ni tabulaciones, sin espacios de más y no vacío. */
export const limpiarParametro = (s: string, porDefecto = '-') => s.replace(/[\n\r\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 300) || porDefecto;

// ─── Recordatorio con botones (Turnos) ───────────────────────────────────────
// La misma idea, con tres respuestas rápidas en lugar del link: "Confirmo", "Cambiar horario" y "Cancelar turno". Cada
// botón lleva el id de la reserva (se pone al mandarla), así el toque llega al webhook como una opción "t:…" y la contesta
// la reserva con botones (orbi/atencion/turnos-botones.ts), sin IA y aunque el negocio no tenga a Orbi. Sin link: con
// cuatro botones WhatsApp esconde dos detrás de "Ver todas las opciones". Es otra plantilla (otro nombre), así los negocios
// que ya tenían la de antes la siguen usando hasta que Meta apruebe esta (que se pide sola: whatsapp-recordatorios).

/** Los módulos con recordatorio con botones: los que tienen reserva con botones por WhatsApp. */
export const tieneRecordatorioConBotones = (modulo: ReservaModulo) => modulo === 'TURNOS';

export const nombreRecordatorioConBotones = (modulo: ReservaModulo) => `${nombreRecordatorio(modulo)}_botones`;

/** Las respuestas del recordatorio con botones, en orden: el id de la opción (t:<acción>:<reserva>) y el texto. */
export const BOTONES_RECORDATORIO: readonly { accion: 'a' | 'r' | 'c'; texto: string }[] = [
  { accion: 'a', texto: 'Confirmo' },
  { accion: 'r', texto: 'Cambiar horario' },
  { accion: 'c', texto: 'Cancelar turno' },
];

export function plantillaRecordatorioConBotones(modulo: ReservaModulo) {
  return {
    name: nombreRecordatorioConBotones(modulo),
    language: IDIOMA,
    category: 'UTILITY',
    components: [
      {
        type: 'BODY',
        text: `Hola {{1}}, te recordamos tu ${QUE[modulo]} en {{2}}: {{3}}. Si no podés ir, cambialo o cancelalo desde acá, así el lugar le queda a otra persona.`,
        example: { body_text: [['Ana', 'Barbería Norte', 'Corte con Martín, viernes 4 de diciembre a las 10:00']] },
      },
      { type: 'BUTTONS', buttons: BOTONES_RECORDATORIO.map((b) => ({ type: 'QUICK_REPLY', text: b.texto })) },
    ],
  };
}

/** Los componentes del recordatorio con botones: los datos y, en cada botón, la acción con el id de la reserva. */
export function componentesRecordatorioConBotones(v: { nombre: string; negocio: string; queYCuando: string; reservaId: string }) {
  return [
    { type: 'body', parameters: [v.nombre, v.negocio, v.queYCuando].map((text) => ({ type: 'text', text: limpiarParametro(text) })) },
    ...BOTONES_RECORDATORIO.map((b, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload: `t:${b.accion}:${v.reservaId}` }] })),
  ];
}

/** Los componentes del mensaje que se manda con la plantilla de recordatorio. */
export function componentesRecordatorio(v: { nombre: string; negocio: string; queYCuando: string; token: string }) {
  return [
    { type: 'body', parameters: [v.nombre, v.negocio, v.queYCuando].map((text) => ({ type: 'text', text: limpiarParametro(text) })) },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: v.token }] },
  ];
}

/**
 * El número para WhatsApp de un teléfono de Argentina como lo carga la gente:
 * 549 + código de área + número. Si no se puede saber cuál es (sin código de
 * área, con el 15 en el medio, de otro país), null: mejor no mandar que
 * escribirle a otro. Lo mismo que hace el panel (modules/turnos/datos/mensajes.ts).
 */
export function numeroWhatsApp(telefono?: string | null): string | null {
  const d = (telefono ?? '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('549')) return d;
  if (d.length === 12 && d.startsWith('54') && d[2] !== '9') return `549${d.slice(2)}`;
  const local = d.startsWith('0') ? d.slice(1) : d;
  if (local.length === 10 && !local.startsWith('54')) return `549${local}`;
  return null;
}

/** Los estados de Meta en los que la plantilla todavía puede cambiar (se vuelve a preguntar). */
export const EN_REVISION: readonly string[] = ['PENDING', 'IN_APPEAL', 'PENDING_DELETION'];

// ── Traslados ───────────────────────────────────────────────────────────────
// El reporte y el aviso de la prueba tienen su versión para Traslados: no vende productos ni tiene una tienda. Mientras
// Meta no las apruebe, a esos negocios les sale la de siempre. Textos aprobados por Mateo el 29/12/2026: se le piden a
// Meta solas, con el primer disparo de cada 5 minutos en producción.

// ── Reporte semanal del dueño ──────────────────────────────────────────────
// Esta NO va en la cuenta de cada negocio: sale del WhatsApp de la EMPRESA
// (el número de Órbita, ver marketing/whatsapp-ventas) hacia el celular de cada
// dueño, los lunes, con el link a su reporte (WeeklyReportsService). Categoría
// UTILITY porque es información de su cuenta, no una promoción: si Meta la
// pasa a MARKETING, cada mensaje cuesta más del doble.

export const NOMBRE_REPORTE_SEMANAL = 'orbita_reporte_semanal';
export const NOMBRE_REPORTE_SEMANAL_TRASLADOS = 'orbita_reporte_semanal_traslados';
export const NOMBRE_REPORTE_SEMANAL_POS = 'orbita_reporte_semanal_pos';

/** Una por módulo: lo que se ve en el reporte y el ejemplo que pide Meta. */
const REPORTE_SEMANAL = {
  tienda: { nombre: NOMBRE_REPORTE_SEMANAL, queVe: 'lo que más miraron, lo que más se vendió', ejemplo: ['Nébula Moda', 'vendiste $120.000 en 6 pedidos y entraron 340 personas a tu tienda'] },
  traslados: { nombre: NOMBRE_REPORTE_SEMANAL_TRASLADOS, queVe: 'qué destinos miraron más', ejemplo: ['Traslados del Sur', 'entraron 48 personas a tu página y tocaron Llamar o WhatsApp 9 veces'] },
  pos: { nombre: NOMBRE_REPORTE_SEMANAL_POS, queVe: 'cuánto ganaste, qué se vendió más', ejemplo: ['Kiosco Sol', 'vendiste $1.250.000 en 412 ventas'] },
} as const;
export type ReporteDe = keyof typeof REPORTE_SEMANAL;

/** Lo que se manda a Meta para crear la plantilla del reporte semanal. `web`: la base del link, sin barra final. */
export function plantillaReporteSemanal(web: string, de: ReporteDe = 'tienda') {
  const { nombre, queVe, ejemplo } = REPORTE_SEMANAL[de];
  return {
    name: nombre,
    language: IDIOMA,
    category: 'UTILITY',
    components: [
      { type: 'BODY', text: `Hola, ya está el resumen de la semana de {{1}}: {{2}}. Tocá el botón para ver ${queVe} y qué conviene hacer esta semana.`, example: { body_text: [[...ejemplo]] } },
      { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Ver mi reporte', url: `${web}/reporte/{{1}}`, example: [`${web}/reporte/Ab3x9KqLmNoPqRsTuVwXyZ0123456789AbCdEfGhIj`] }] },
    ],
  };
}

// ── Terminó la prueba gratis ───────────────────────────────────────────────
// Para quien creó su tienda por WhatsApp: UN solo mensaje, el día que se le terminan los días gratis, desde el número de
// la EMPRESA (los avisos previos van por email: decisión del usuario, 11/12/2026, por costo). Los botones son respuestas
// rápidas: Meta los devuelve como texto y los atiende Orbi (marketing/whatsapp-ventas/alta/pago.ts). UTILITY, igual que
// el reporte: dentro de las 24 h de un mensaje del dueño no tiene costo.

export const NOMBRE_PRUEBA_VENCIDA = 'orbita_prueba_vencida';
export const NOMBRE_PRUEBA_VENCIDA_TRASLADOS = 'orbita_prueba_vencida_traslados';

const cuerpoPruebaVencida = (negocio: string, hasta: string, traslados = false) =>
  `Hola, terminaron los días gratis de ${traslados ? 'tu página de traslados' : 'tu tienda'} ${negocio}. Sigue online hasta el ${hasta}; después queda en pausa, sin que se borre nada. ¿Querés activar el plan para que siga funcionando?`;

/** Lo que se manda a Meta para crear la plantilla. Los títulos de los botones salen de alta/pago.ts. */
export function plantillaPruebaVencida(botones: string[], traslados = false) {
  return {
    name: traslados ? NOMBRE_PRUEBA_VENCIDA_TRASLADOS : NOMBRE_PRUEBA_VENCIDA,
    language: IDIOMA,
    category: 'UTILITY',
    components: [
      { type: 'BODY', text: cuerpoPruebaVencida('{{1}}', '{{2}}', traslados), example: { body_text: [[traslados ? 'Traslados del Sur' : 'Nébula Moda', '9 de enero']] } },
      { type: 'BUTTONS', buttons: botones.map((text) => ({ type: 'QUICK_REPLY', text })) },
    ],
  };
}

/** Los componentes del mensaje, y el mismo texto para dejarlo guardado en la charla. */
export function mensajePruebaVencida(v: { negocio: string; hasta: string; traslados?: boolean }) {
  const valores = [v.negocio, v.hasta].map((x) => limpiarParametro(x));
  return {
    componentes: [{ type: 'body', parameters: valores.map((text) => ({ type: 'text', text })) }],
    texto: cuerpoPruebaVencida(valores[0], valores[1], v.traslados),
  };
}

// ── Vence el plan: "Pagar ahora" ────────────────────────────────────────────
// A cada dueño que tiene que pagar a mano (prueba gratis, cortesía o suscripción sin débito automático), una vez por
// vencimiento, desde el número de la EMPRESA (29/12/2026). El botón abre su link de pago, que no pide iniciar sesión. Dice
// "con vencimiento el" para que se entienda igual el día antes y al día siguiente, y no dice "tienda": también le llega a
// un negocio de Turnos. Lo manda marketing/whatsapp-ventas/aviso-pago.service.ts.

export const NOMBRE_PAGAR_PLAN = 'orbita_pagar_plan';
export const BOTON_PAGAR_AHORA = 'Pagar ahora';

const cuerpoPagarPlan = (negocio: string, vence: string, hasta: string) =>
  `Hola, te escribimos de Órbita por el plan de ${negocio}, con vencimiento el ${vence}. Para que siga funcionando sin cortes, tocá el botón: elegís el plan y pagás con Mercado Pago, sin iniciar sesión.\n\nSi no lo pagás, sigue online hasta el ${hasta} y después queda en pausa, sin que se borre nada.`;

export function plantillaPagarPlan(web: string) {
  return {
    name: NOMBRE_PAGAR_PLAN,
    language: IDIOMA,
    category: 'UTILITY',
    components: [
      { type: 'BODY', text: cuerpoPagarPlan('{{1}}', '{{2}}', '{{3}}'), example: { body_text: [['Nébula Moda', '2 de enero', '9 de enero']] } },
      { type: 'BUTTONS', buttons: [{ type: 'URL', text: BOTON_PAGAR_AHORA, url: `${web}/activar/{{1}}`, example: [`${web}/activar/Ab3x9KqLmNoPqRsTuVwXyZ.0123456789AbCdEf`] }] },
    ],
  };
}

/** `link`: el de SubscriptionsService.linkDeActivacion. En la plantilla la dirección es fija y solo cambia el final. */
export function mensajePagarPlan(v: { negocio: string; vence: string; hasta: string; link: string }) {
  const valores = [v.negocio, v.vence, v.hasta].map((x) => limpiarParametro(x));
  return {
    componentes: [
      { type: 'body', parameters: valores.map((text) => ({ type: 'text', text })) },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: v.link.split('/activar/')[1] }] },
    ],
    texto: cuerpoPagarPlan(valores[0], valores[1], valores[2]),
  };
}

// ── Aviso a los dueños: la tienda se maneja por WhatsApp ───────────────────
// Un envío único (14/12/2026) desde el número de la EMPRESA a cada dueño de tienda, para contarle que puede escribirle a
// Orbi por ahí. Sale solo cuando Meta lo aprueba (whatsapp-ventas.service, avisoListoParaSalir). MARKETING porque es
// una novedad, no información de su cuenta: si se declara UTILITY, Meta la recategoriza igual.

export const NOMBRE_AVISO_TIENDA_POR_WHATSAPP = 'orbita_tienda_por_whatsapp';
/** El botón: al tocarlo vuelve como texto y abre las 24 h para contestarle (whatsapp.service, atenderDuenoPorOrbita). */
export const BOTON_AVISO_QUE_PUEDO_HACER = 'Ver qué puedo hacer';

const cuerpoAvisoTiendaPorWhatsapp = (tienda: string) =>
  `Hola, te escribimos de Órbita. Desde hoy podés manejar tu tienda ${tienda} escribiéndole a Orbi por este mismo WhatsApp, como le escribirías a un empleado. Le mandás una foto y carga el producto, y también cambia precios y stock, crea descuentos, te muestra pedidos y ventas y te pasa el link para pagar tu plan. Antes de cambiar algo te lo muestra para que lo confirmes.\n\nSi encontrás algún error o tenés una idea, contáselo acá mismo así lo mejoramos.`;

export function plantillaAvisoTiendaPorWhatsapp() {
  return {
    name: NOMBRE_AVISO_TIENDA_POR_WHATSAPP,
    language: IDIOMA,
    category: 'MARKETING',
    components: [
      { type: 'BODY', text: cuerpoAvisoTiendaPorWhatsapp('{{1}}'), example: { body_text: [['Nébula Moda']] } },
      { type: 'BUTTONS', buttons: [{ type: 'QUICK_REPLY', text: BOTON_AVISO_QUE_PUEDO_HACER }] },
    ],
  };
}

/** Los componentes del aviso, y el texto tal como le llega (para mostrarlo antes de enviar). */
export function mensajeAvisoTiendaPorWhatsapp(tienda: string) {
  const valor = limpiarParametro(tienda);
  return { componentes: [{ type: 'body', parameters: [{ type: 'text', text: valor }] }], texto: cuerpoAvisoTiendaPorWhatsapp(valor) };
}

/** Los componentes del mensaje del reporte semanal. */
export function componentesReporteSemanal(v: { negocio: string; resumen: string; token: string }) {
  return [
    { type: 'body', parameters: [v.negocio, v.resumen].map((text) => ({ type: 'text', text: limpiarParametro(text) })) },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: v.token }] },
  ];
}

// ── Pedido nuevo: aviso al dueño ───────────────────────────────────────────
// Orbi le avisa al dueño, desde el número de la EMPRESA, que entró un pedido en su tienda (19/12/2026; plan Avanzado). Dos
// plantillas porque lo que tiene que hacer es distinto: con envío, preparar y mandar; con retiro, separar y esperar. UTILITY:
// es información de su cuenta, y dentro de las 24 h de un mensaje del dueño no tiene costo. La dirección del cliente no va
// en el mensaje: se ve en el panel. Lo manda marketing/whatsapp-ventas/aviso-pedido.service.ts.

export type EntregaDelPedido = 'DELIVERY' | 'PICKUP';

export const NOMBRE_PEDIDO_NUEVO: Record<EntregaDelPedido, string> = {
  DELIVERY: 'orbita_pedido_envio',
  PICKUP: 'orbita_pedido_retiro',
};

const CUERPO_PEDIDO_NUEVO: Record<EntregaDelPedido, string> = {
  DELIVERY:
    'Hola, entró un pedido nuevo en {{1}}, con envío a domicilio. Es el #{{2}}, de {{3}}, por {{4}}: {{5}}. Tocá el botón para ver la dirección y confirmarlo.',
  PICKUP:
    'Hola, entró un pedido nuevo en {{1}}, para retirar en el local. Es el #{{2}}, de {{3}}, por {{4}}: {{5}}. Tocá el botón para verlo y confirmarlo.',
};

/**
 * Lo que se manda a Meta para crear la plantilla. El botón va a una dirección corta de la web que lleva al pedido en el
 * panel (apps/web/next.config.ts, /ver-pedido): la variable tiene que ser el final del link, sin barras ni "?".
 */
export function plantillaPedidoNuevo(entrega: EntregaDelPedido, web: string) {
  return {
    name: NOMBRE_PEDIDO_NUEVO[entrega],
    language: IDIOMA,
    category: 'UTILITY',
    components: [
      { type: 'BODY', text: CUERPO_PEDIDO_NUEVO[entrega], example: { body_text: [['Nébula Moda', '1042', 'Ana', '$38.500', '2 × Remera básica, 1 × Gorra']] } },
      {
        type: 'BUTTONS',
        buttons: [{ type: 'URL', text: 'Ver pedido', url: `${web}/ver-pedido/{{1}}`, example: [`${web}/ver-pedido/7d1f3c52-0b1e-4c1a-9a53-2f6f0e8b4a11_c2a9e0d4-5b77-4e0e-8f3d-91b6a7c5d320`] }],
      },
    ],
  };
}

// Desde el 24/12/2026, el mismo aviso con botones: "Confirmar pedido" y "Cancelar pedido" se resuelven en el chat
// (whatsapp-dueno-pedidos.ts) y "Ver pedido" sigue abriendo el panel. Es otra plantilla (otro nombre): mientras Meta la revisa
// sale la de arriba, que también queda para los pedidos que ya entran confirmados (pagados con Mercado Pago).

export const NOMBRE_PEDIDO_CON_BOTONES: Record<EntregaDelPedido, string> = {
  DELIVERY: 'orbita_pedido_envio_botones',
  PICKUP: 'orbita_pedido_retiro_botones',
};

export function plantillaPedidoConBotones(entrega: EntregaDelPedido, web: string) {
  const como = entrega === 'DELIVERY' ? 'con envío a domicilio' : 'para retirar en el local';
  return {
    name: NOMBRE_PEDIDO_CON_BOTONES[entrega],
    language: IDIOMA,
    category: 'UTILITY',
    components: [
      {
        type: 'BODY',
        text: `Hola, entró un pedido nuevo en {{1}}, ${como}. Es el #{{2}}, de {{3}}, por {{4}}: {{5}}. Está pendiente: el stock se descuenta recién cuando lo confirmás.`,
        example: { body_text: [['Nébula Moda', '1042', 'Ana', '$38.500', '2 × Remera básica, 1 × Gorra']] },
      },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: CONFIRMAR_PEDIDO },
          { type: 'QUICK_REPLY', text: CANCELAR_PEDIDO },
          { type: 'URL', text: 'Ver pedido', url: `${web}/ver-pedido/{{1}}`, example: [`${web}/ver-pedido/7d1f3c52-0b1e-4c1a-9a53-2f6f0e8b4a11_c2a9e0d4-5b77-4e0e-8f3d-91b6a7c5d320`] },
        ],
      },
    ],
  };
}

export function componentesPedidoConBotones(v: Parameters<typeof componentesPedidoNuevo>[0]) {
  const [cuerpo, link] = componentesPedidoNuevo(v);
  return [
    cuerpo,
    ...(['ok', 'no'] as const).map((accion, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload: idDelPedido(accion, v.orderId) }] })),
    { ...link, index: '2' },
  ];
}

export function componentesPedidoNuevo(v: { tienda: string; numero: number; cliente: string; total: string; productos: string; businessId: string; orderId: string }) {
  return [
    { type: 'body', parameters: [v.tienda, String(v.numero), v.cliente.slice(0, 60), v.total, v.productos].map((text) => ({ type: 'text', text: limpiarParametro(text) })) },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: `${v.businessId}_${v.orderId}` }] },
  ];
}
