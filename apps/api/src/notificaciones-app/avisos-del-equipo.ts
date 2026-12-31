// Qué dice, a quién le llega, cuánto molesta y adónde lleva cada notificación
// del equipo de Órbita. Lógica pura: se prueba sin base ni red
// (test/unit/notificaciones-equipo.unit-spec.ts).
//
// La app de celular (apps/mobile) es del equipo: muestra el superadmin. No es un
// canal de los negocios: esos avisos (un pedido, una reserva) siguen yendo a la
// campana del panel y al mail del negocio.
//
// La lista sale de «Notificaciones para la app de Órbita», los 37 avisos que
// pidieron los socios (27/12/2026): el número de cada uno está en
// EVENTOS_DEL_EQUIPO. Sus reglas:
//
//   - Tres niveles. Urgente suena siempre, normal suena de día (de 22 a 8
//     aparece sin sonar) y silencioso solo aparece.
//   - Cada aviso le llega a quien puede abrir la pantalla a la que lleva: los
//     mismos roles que el menú del superadmin (apps/web, SuperAdminDashboard.tsx,
//     navDelRol). Lo de plata, solo a los socios (SUPERADMIN).
//   - Marketing no ve el WhatsApp de Órbita (29/12/2026): lo que pasa en una
//     charla de ese canal no le llega, aunque el evento sí sea de su rol cuando
//     la charla es de Instagram (rolesDelAviso).
//   - Cada persona apaga los tipos que no quiere, y puede ocultar los montos y
//     los mensajes («Notificaciones», al pie del menú del superadmin).
//   - Los repetidos se juntan: «5 mensajes nuevos» en lugar de cinco avisos.
//
// Un aviso nuevo se suma a EVENTOS_DEL_EQUIPO y se dispara con
// NotificacionesEquipoService.avisar(). Cómo escribirlo está en AvisoAlEquipo.

import { createHash } from 'crypto';
import type { RolDePlataforma } from '../common/decorators/platform-role.decorator';
import { diaYHoraArgentina } from '../common/utils/hora-argentina';

/**
 * Los canales de Android (los crea la app, apps/mobile/src/notificaciones/aviso.ts).
 * Cada persona puede silenciar uno desde los ajustes del teléfono sin perder los
 * otros. Si un aviso llega con un canal que la app no creó, Android no lo
 * muestra: estos tres nombres no cambian.
 */
export type CanalDelEquipo = 'soporte' | 'negocios' | 'avisos';

/** Cuánto molesta: urgente suena siempre, normal suena de día, silencioso solo aparece. */
export type NivelDeAviso = 'urgente' | 'normal' | 'silencioso';

/**
 * Lo que cada persona prende o apaga. En iPhone no hay canales como en Android, así que se elige acá, para los dos.
 * El nombre es lo que se guarda (tabla avisos_equipo_apagados): cambiarlo le vuelve a prender ese aviso a quien lo apagó.
 */
export type TipoDeAviso = 'personas' | 'whatsapp' | 'soporte' | 'altas' | 'ventas' | 'pagos' | 'resolver' | 'sistema' | 'resumenes';

/** Cómo se muestra cada tipo en el superadmin, en este orden. */
export const TIPOS_DE_AVISO: Readonly<Record<TipoDeAviso, { nombre: string; detalle: string }>> = {
  personas: { nombre: 'Conversaciones por responder', detalle: 'Alguien pide hablar con una persona, Orbi no pudo responderle o sigue esperando, por WhatsApp o Instagram.' },
  whatsapp: { nombre: 'Mensajes de WhatsApp', detalle: 'Alguien inicia una conversación o vuelve a escribir, aunque le responda Orbi.' },
  soporte: { nombre: 'Consultas de soporte', detalle: 'Las nuevas, las respuestas de los negocios y las que siguen sin responder.' },
  altas: { nombre: 'Negocios nuevos', detalle: 'Alguien se registró y creó su negocio.' },
  ventas: { nombre: 'Ventas y captación', detalle: 'Un interesado, el resultado de la captación y los problemas con el número o las plantillas.' },
  pagos: { nombre: 'Pagos y suscripciones', detalle: 'Un pago recibido o rechazado, una suscripción vencida, un negocio suspendido o una cancelación.' },
  resolver: { nombre: 'Requieren una acción', detalle: 'Un cobro, un dominio o un CUIT que espera a alguien del equipo.' },
  sistema: { nombre: 'Fallas y seguridad', detalle: 'Un servicio caído o desconectado, Orbi sin responder, el gasto del mes o un ingreso desde un dispositivo nuevo.' },
  resumenes: { nombre: 'Resúmenes', detalle: 'El del día, el de la semana y el del mes.' },
};

const TODOS: readonly RolDePlataforma[] = ['SUPERADMIN', 'OPERATOR', 'MARKETING'];
// Lo que toca plata o accesos es de los socios (el mismo corte que PlatformAdminGuard).
const SOCIOS: readonly RolDePlataforma[] = ['SUPERADMIN'];
// Los que ven Soporte y Orbi en el menú.
const OPERACIONES: readonly RolDePlataforma[] = ['SUPERADMIN', 'OPERATOR'];
// Los que ven el WhatsApp y la captación de Órbita (WhatsappVentasController). Desde el 29/12/2026, solo los socios:
// marketing ve cómo es el recorrido (Plantillas) y la lista de Leads, no quién escribe ni cómo le va a cada envío.
const COMERCIAL: readonly RolDePlataforma[] = ['SUPERADMIN'];
// Los que no ven el WhatsApp de Órbita aunque les lleguen las conversaciones por responder: las de Instagram sí, las
// de WhatsApp no (rolesDelAviso).
const SIN_WHATSAPP: readonly string[] = ['MARKETING'];

interface DatosDelEvento {
  /** Con qué se apaga. null: no se apaga (la prueba la pide quien toca el botón). */
  tipo: TipoDeAviso | null;
  nivel: NivelDeAviso;
  canal: CanalDelEquipo;
  /** Quién lo recibe: los roles que pueden abrir la pantalla a la que lleva. */
  roles: readonly RolDePlataforma[];
  /** La pantalla del superadmin que abre al tocarlo. Con el negocio a mano, quien puede va directo a su ficha (rutaDelAviso). */
  ruta: string;
}

// El número es el del PDF de los socios. Del 33 al 37 (contestar desde el aviso, quién tomó cada charla) no están: piden
// cambios en la app o datos que todavía no se juntan.
export const EVENTOS_DEL_EQUIPO = {
  // ── Consulta humana ──
  // 1, 2 y 3. Alguien pide hablar con una persona: por WhatsApp, el dueño de una tienda por WhatsApp, o por Instagram.
  consulta_humana: { tipo: 'personas', nivel: 'normal', canal: 'soporte', roles: TODOS, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },
  // 4. Orbi no supo qué contestar y dejó la charla para nosotros.
  orbi_no_supo: { tipo: 'personas', nivel: 'normal', canal: 'soporte', roles: TODOS, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },
  // 5. Alguien volvió a escribir en una charla que ya estaba en nuestras manos.
  volvio_a_escribir: { tipo: 'personas', nivel: 'normal', canal: 'soporte', roles: TODOS, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },
  // Aparte del PDF, pedido por Ale: alguien le escribió al WhatsApp de Órbita. No es uno por mensaje (whatsapp-ventas/aviso-al-telefono.ts).
  whatsapp_mensaje: { tipo: 'whatsapp', nivel: 'normal', canal: 'soporte', roles: COMERCIAL, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },

  // ── Soporte ──
  // 6. Un negocio abrió una consulta (desde su panel, desde la web pública o por WhatsApp).
  soporte_consulta: { tipo: 'soporte', nivel: 'normal', canal: 'soporte', roles: OPERACIONES, ruta: '/superadmin?seccion=soporte' },
  // 7. Un negocio respondió en una consulta abierta.
  soporte_respuesta: { tipo: 'soporte', nivel: 'normal', canal: 'soporte', roles: OPERACIONES, ruta: '/superadmin?seccion=soporte' },

  // ── Clientes nuevos ──
  // 8. Se registró alguien: la cuenta y su negocio nacen juntos. Dice de dónde vino.
  negocio_nuevo: { tipo: 'altas', nivel: 'normal', canal: 'negocios', roles: TODOS, ruta: '/superadmin?seccion=negocios' },

  // ── Plata ──
  // 9. Un cobro que no se resolvió solo: un alta pagada que quedó sin cuenta, dos suscripciones, un débito que no se cortó.
  cobro_para_revisar: { tipo: 'resolver', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=negocios' },
  // 10. Entra un pago, con el plan, el monto y si es el primero.
  pago_recibido: { tipo: 'pagos', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=negocios' },
  // 11. Se rechaza un pago.
  pago_rechazado: { tipo: 'pagos', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=negocios' },
  // Aparte del PDF, pedido por Ale: a un negocio se le terminó el período y no pagó. Sale a la mañana (vigilancia/vencidas.ts).
  suscripcion_vencida: { tipo: 'pagos', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=negocios' },
  // 12. Un cliente queda suspendido por falta de pago.
  negocio_suspendido: { tipo: 'pagos', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=negocios' },
  // 13. Un negocio cancela su suscripción, con el motivo si lo dejó.
  negocio_baja: { tipo: 'pagos', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=negocios' },
  // Aparte del PDF: un dominio que un negocio pagó y no quedó andando, y un CUIT que espera que lo habiliten para facturar.
  dominio_para_revisar: { tipo: 'resolver', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=dominios' },
  cuit_para_habilitar: { tipo: 'resolver', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=negocios' },

  // ── Atención ──
  // 14. Una persona espera respuesta nuestra hace más de 30 minutos. Se repite a las 2 horas.
  espera_respuesta: { tipo: 'personas', nivel: 'normal', canal: 'soporte', roles: TODOS, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },
  // 15. Una consulta de soporte pasa más de 4 horas sin respuesta.
  soporte_sin_responder: { tipo: 'soporte', nivel: 'normal', canal: 'soporte', roles: OPERACIONES, ruta: '/superadmin?seccion=soporte' },
  // 16. Están por cumplirse las 24 horas de WhatsApp y todavía no contestamos.
  whatsapp_por_vencer: { tipo: 'personas', nivel: 'normal', canal: 'soporte', roles: TODOS, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },

  // ── Ventas y captación ──
  // 17. Un interesado pide precio, quiere la muestra o quiere crear su tienda.
  interesado: { tipo: 'ventas', nivel: 'normal', canal: 'soporte', roles: COMERCIAL, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },
  // 18. Terminó un lote de captación.
  captacion_lote: { tipo: 'ventas', nivel: 'silencioso', canal: 'avisos', roles: COMERCIAL, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },
  // 19. La captación se frenó sola, con el motivo.
  captacion_frenada: { tipo: 'ventas', nivel: 'normal', canal: 'avisos', roles: COMERCIAL, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },
  // 20. Meta rechazó una plantilla.
  plantilla_rechazada: { tipo: 'ventas', nivel: 'normal', canal: 'avisos', roles: COMERCIAL, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },
  // 21. Meta bajó la calidad de nuestro número.
  calidad_del_numero: { tipo: 'ventas', nivel: 'normal', canal: 'avisos', roles: COMERCIAL, ruta: '/superadmin?seccion=marketing&canal=whatsapp' },

  // ── Sistema ──
  // 22. Se cayó la API o la web, y otro cuando vuelve.
  orbita_caida: { tipo: 'sistema', nivel: 'urgente', canal: 'avisos', roles: OPERACIONES, ruta: '/superadmin' },
  orbita_volvio: { tipo: 'sistema', nivel: 'normal', canal: 'avisos', roles: OPERACIONES, ruta: '/superadmin' },
  // 23. Orbi dejó de responder o se quedó sin cupo.
  orbi_apagado: { tipo: 'sistema', nivel: 'urgente', canal: 'avisos', roles: OPERACIONES, ruta: '/superadmin?seccion=orbi' },
  // 24. Falló una tarea automática (los cobros, el reporte semanal).
  tarea_fallida: { tipo: 'sistema', nivel: 'normal', canal: 'avisos', roles: OPERACIONES, ruta: '/superadmin' },
  // 25. Se cortó la conexión de nuestro WhatsApp, Instagram o Mercado Pago.
  conexion_cortada: { tipo: 'sistema', nivel: 'urgente', canal: 'avisos', roles: OPERACIONES, ruta: '/superadmin?seccion=marketing' },
  // 26. El gasto del mes llegó al 50% o al 80% del presupuesto, y al 100%, que es cuando la API se frena sola.
  gasto_del_mes: { tipo: 'sistema', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=costos' },
  gasto_al_tope: { tipo: 'sistema', nivel: 'urgente', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=costos' },
  // 27. Alguien inició sesión en el superadmin desde un dispositivo nuevo.
  ingreso_nuevo: { tipo: 'sistema', nivel: 'urgente', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin?seccion=admins' },

  // ── Resúmenes ──
  // 28. Todos los días a las 9: lo que quedó pendiente.
  resumen_pendientes: { tipo: 'resumenes', nivel: 'normal', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin' },
  // 29. Todos los días a las 21: cómo cerró el día.
  resumen_del_dia: { tipo: 'resumenes', nivel: 'silencioso', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin' },
  // 30. Los lunes: la semana comparada con la anterior.
  resumen_semanal: { tipo: 'resumenes', nivel: 'silencioso', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin' },
  // 31. El 1 de cada mes: ingresos, gastos, clientes activos por rubro y las metas.
  resumen_mensual: { tipo: 'resumenes', nivel: 'silencioso', canal: 'avisos', roles: SOCIOS, ruta: '/superadmin' },
  // 32. Orbi, por semana: cuántas charlas resolvió solo, cuántas nos pasó y qué no supo contestar.
  resumen_orbi: { tipo: 'resumenes', nivel: 'silencioso', canal: 'avisos', roles: OPERACIONES, ruta: '/superadmin?seccion=orbi' },

  // «Probar en este teléfono», desde el superadmin. Suena a cualquier hora: la está esperando quien tocó el botón.
  prueba: { tipo: null, nivel: 'urgente', canal: 'avisos', roles: TODOS, ruta: '/superadmin' },
} as const satisfies Record<string, DatosDelEvento>;

export type EventoDelEquipo = keyof typeof EVENTOS_DEL_EQUIPO;

/** Los datos de un evento, con el mismo tipo para todos. */
export const datosDelEvento = (evento: EventoDelEquipo): DatosDelEvento => EVENTOS_DEL_EQUIPO[evento];

/** Si a alguien con ese rol le corresponde el aviso. Un rol desconocido no recibe nada. */
export function leCorrespondeAlRol(rol: string | null | undefined, evento: EventoDelEquipo): boolean {
  return !!rol && (datosDelEvento(evento).roles as readonly string[]).includes(rol);
}

/** De qué canal es la charla de un aviso, si es de una: lo dice `en.canal` (deLaCharla, en whatsapp-ventas/aviso-al-telefono.ts). */
const esDeWhatsapp = (en: AvisoAlEquipo['en']) => String(en?.canal ?? '').toLowerCase() === 'whatsapp';

/**
 * Los roles que reciben ESTE aviso: los del evento y, si es de una charla de WhatsApp, sin los que no ven ese canal.
 * Es lo que usa el envío; el evento solo no alcanza, porque «piden hablar con una persona» sale por WhatsApp y por
 * Instagram.
 */
export function rolesDelAviso(aviso: Pick<AvisoAlEquipo, 'evento' | 'en'>): RolDePlataforma[] {
  const { roles } = datosDelEvento(aviso.evento);
  return esDeWhatsapp(aviso.en) ? roles.filter((r) => !SIN_WHATSAPP.includes(r)) : [...roles];
}

/**
 * Si un aviso que ya está en el historial de alguien se le sigue mostrando: el evento le corresponde a su rol y no
 * lleva a una charla de WhatsApp que ya no puede abrir. `ir` es la pantalla que guardó el aviso. Un evento que ya no
 * existe se muestra como siempre: no hay con qué decidir.
 */
export function sigueALaVista(rol: string | null | undefined, evento: string, ir: string): boolean {
  if (!(evento in EVENTOS_DEL_EQUIPO)) return true;
  if (!leCorrespondeAlRol(rol, evento as EventoDelEquipo)) return false;
  const canal = new URLSearchParams(ir.split('?')[1] ?? '').get('canal');
  return !(canal?.toLowerCase() === 'whatsapp' && SIN_WHATSAPP.includes(rol ?? ''));
}

/** Los tipos de aviso que puede recibir alguien con ese rol, en el orden en que se muestran. */
export function tiposDelRol(rol: string | null | undefined): TipoDeAviso[] {
  const eventos = Object.keys(EVENTOS_DEL_EQUIPO) as EventoDelEquipo[];
  return (Object.keys(TIPOS_DE_AVISO) as TipoDeAviso[]).filter((tipo) =>
    eventos.some((e) => datosDelEvento(e).tipo === tipo && leCorrespondeAlRol(rol, e)),
  );
}

/** Cuánto se recuerda que un aviso ya salió. Es también lo más que se puede pedir en `esperaMs`. */
export const VIDA_DEL_REGISTRO_MS = 90 * 24 * 60 * 60_000;

/**
 * Un aviso. El nivel, a quién le llega y la pantalla salen del evento; acá va lo de este caso.
 *
 * El texto se lee con el teléfono bloqueado. Todos se escriben igual:
 *   - El título dice qué pasó y con quién, en una línea: el iPhone corta cerca de los 40 caracteres. Si es sobre un
 *     negocio, «Qué pasó: Negocio» (el nombre, al final, es lo que se puede cortar).
 *   - El cuerpo suma el dato que falta y, si hay algo que hacer, qué. Frases cortas, con punto, sin jerga ni signos de
 *     exclamación. «Conversación», «responder» y «pago», no «charla», «contestar» ni «plata».
 * Lo que escribió alguien va con citar() (queda entre « ») y los montos con fmtPesos() (quedan con $): así se les tapan a
 * quienes eligieron no verlos. Los correos, los teléfonos y las contraseñas se tapan solos, para todos.
 */
export interface AvisoAlEquipo {
  evento: EventoDelEquipo;
  titulo: string;
  cuerpo: string;
  /** El negocio, si lo que hay que mirar está en su ficha: quien puede abrirla va directo ahí. */
  negocioId?: string;
  /** El lugar justo adentro de la pantalla: `{ charla: id }`, `{ consulta: 42 }`, `{ canal: 'instagram' }`. Va en la dirección. */
  en?: Readonly<Record<string, string | number>>;
  /**
   * De qué se trata: una charla, una consulta, un negocio. En el iPhone, un aviso nuevo del mismo asunto reemplaza al
   * anterior en vez de sumarse a la lista (y si Expo entrega dos veces el mismo, se ve uno).
   */
  asunto?: string;
  /**
   * Cuánto tiene que haber pasado desde el último aviso de este evento con ese asunto para que salga otro (hasta
   * VIDA_DEL_REGISTRO_MS). Sin esto no se lleva la cuenta: sale siempre.
   */
  esperaMs?: number;
  /**
   * Qué se está juntando («mensajes nuevos»). Con esto, lo que llega antes de que pase la espera no se pierde: el aviso
   * que ya está en el teléfono se actualiza sin sonar («5 mensajes nuevos»). Sin esto, no sale nada hasta que pase.
   */
  agrupa?: string;
  /**
   * Una clave que no se repite nunca: `espera-30:<charla>:<mensaje>`, `resumen:2026-12-28`. Es para lo que se revisa cada
   * tanto (una tarea que corre cada diez minutos, dos corridas a la vez): sale una sola vez, haya o no `asunto`.
   */
  unaVez?: string;
  /** El id de quien lo hizo, si fue alguien del equipo desde el superadmin: ya lo sabe, así que a esa persona no le llega. */
  salvo?: string;
}

/** A quién se le manda: su teléfono, el rol, que decide a qué pantalla puede ir, y si eligió no ver montos ni mensajes. */
export interface Destinatario {
  token: string;
  plataforma?: string | null;
  rol?: string | null;
  oculta?: boolean;
}

/** Un mensaje para el servicio de Expo (https://docs.expo.dev/push-notifications/sending-notifications/). */
export interface MensajeAlEquipo {
  to: string;
  title: string;
  body: string;
  /** `ir`: la pantalla del superadmin. La app solo abre lo que empieza con /superadmin (apps/mobile, aviso.ts). */
  data: { ir: string; evento: EventoDelEquipo };
  /** Sin esto, en el iPhone llega callado. Android usa el sonido de su canal. */
  sound?: 'default';
  channelId: CanalDelEquipo;
  priority: 'high';
  ttl: number;
  // ── Solo iPhone ──
  /** 'passive': va a la lista sin sonar ni prender la pantalla. */
  interruptionLevel?: 'active' | 'passive';
  /** Los del mismo tipo se apilan juntos. */
  threadId?: TipoDeAviso;
  /** Uno nuevo con la misma clave reemplaza al que ya se muestra. Apple acepta hasta 64 bytes. */
  collapseId?: string;
}

/** Una consulta de hace tres días ya no es una novedad: si el teléfono estuvo apagado más que eso, no llega. */
const VIDA_DEL_AVISO_S = 3 * 24 * 60 * 60;
const LARGO_DEL_TITULO = 100;
const LARGO_DEL_CUERPO = 240;

export const recortar = (texto: string, largo: number): string => {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length > largo ? `${limpio.slice(0, largo - 1).trimEnd()}…` : limpio;
};

/** Lo que escribió alguien, entre « » y corto. */
export const citar = (texto: string, largo = 140): string => `«${recortar(texto.slice(0, 1000).replace(/[«»]/g, ''), largo)}»`;

/**
 * Cómo nombrar a alguien en un aviso. Un contacto sin nombre queda guardado con su teléfono (WhatsApp) o como «Instagram»
 * y el final de su id: esos no se muestran.
 */
export function nombreParaElAviso(nombre: string | null | undefined, sinNombre = 'alguien'): string {
  return nombre && /\p{L}/u.test(nombre) && !/^Instagram \w{1,4}$/.test(nombre.trim()) ? recortar(nombre, 40) : sinNombre;
}

/**
 * Lo que se ve con el teléfono bloqueado no lleva datos de nadie: los correos, los números largos (un teléfono, un
 * documento, un CBU) y las contraseñas que alguien escribe se tapan. Quien necesite el dato lo ve en la pantalla que
 * abre el aviso.
 */
export function taparDatos(texto: string): string {
  return texto
    .slice(0, 1000)
    .replace(/[^\s@<>«»"'(),;:]+@[^\s@<>«»"'(),;:]+/g, '•••')
    .replace(/(contraseña|contrasena|clave|password|c[oó]digo|pin|token)(\s*(?:es|:|=)\s*)[^\s«»]+/gi, '$1$2•••')
    .replace(/\+?\(?\d(?:[\s.()-]{0,3}\d){7,}/g, '•••');
}

/** Para quien eligió no ver montos ni mensajes: sin lo que va entre « » ni la plata. */
export function sinMontosNiMensajes(texto: string): string {
  return texto
    .replace(/«[^»]*(?:»|$)/g, '•••')
    .replace(/(?:US|AR)?\$\s?\d[\d.,]*(?<![.,])|\bUSD\s?\d[\d.,]*(?<![.,])/g, '$•••');
}

const SOLO_TAPADO = /^[\s•.,;:]*$/;

/** El título y el cuerpo como se muestran. `oculta`: la persona eligió no ver montos ni mensajes. */
export function textoDelAviso(aviso: Pick<AvisoAlEquipo, 'titulo' | 'cuerpo'>, oculta = false): { titulo: string; cuerpo: string } {
  const titulo = taparDatos(aviso.titulo);
  const cuerpo = taparDatos(aviso.cuerpo);
  if (!oculta) return { titulo: recortar(titulo, LARGO_DEL_TITULO), cuerpo: recortar(cuerpo, LARGO_DEL_CUERPO) };
  const tapado = sinMontosNiMensajes(cuerpo);
  return {
    titulo: recortar(sinMontosNiMensajes(titulo), LARGO_DEL_TITULO),
    cuerpo: SOLO_TAPADO.test(tapado) ? 'Abrí la app para verlo.' : recortar(tapado, LARGO_DEL_CUERPO),
  };
}

/** De 22 a 8, hora argentina: suena solo lo urgente. */
export function esHoraDeDescanso(ahora: Date): boolean {
  const { hhmm } = diaYHoraArgentina(ahora);
  return hhmm >= '22:00' || hhmm < '08:00';
}

/** Si el aviso suena o solo aparece. */
export function suena(evento: EventoDelEquipo, ahora: Date): boolean {
  const { nivel } = datosDelEvento(evento);
  return nivel === 'urgente' || (nivel === 'normal' && !esHoraDeDescanso(ahora));
}

const claveDeApple = (asunto: string) => (Buffer.byteLength(asunto) <= 64 ? asunto : createHash('sha256').update(asunto).digest('hex'));

/** Lo más largo que la app y la web aceptan abrir (apps/mobile, aviso.ts; apps/web, lib/app/destino.ts). */
const LARGO_DE_LA_RUTA = 300;

/**
 * La pantalla que abre el aviso para alguien con ese rol: la ficha del negocio, si el aviso trae uno y esa persona la
 * puede ver (marketing no: BusinessDetailPage.tsx); si no, la sección, en el lugar que diga `en`.
 */
export function rutaDelAviso(aviso: Pick<AvisoAlEquipo, 'evento' | 'negocioId' | 'en'>, rol: string | null | undefined): string {
  const veLaFicha = rol === 'SUPERADMIN' || rol === 'OPERATOR';
  if (veLaFicha && aviso.negocioId && /^[A-Za-z0-9-]{1,64}$/.test(aviso.negocioId)) return `/superadmin/negocios/${aviso.negocioId}`;
  const { ruta } = datosDelEvento(aviso.evento);
  if (!aviso.en) return ruta;
  const [pantalla, busqueda = ''] = ruta.split('?');
  const lugar = new URLSearchParams(busqueda);
  for (const [clave, valor] of Object.entries(aviso.en)) {
    // Letras, números y guiones: lo que la app y la web dejan pasar sin discutir.
    if (/^[a-z]{1,20}$/.test(clave) && /^[A-Za-z0-9_-]{1,64}$/.test(String(valor))) lugar.set(clave, String(valor));
  }
  const completa = `${pantalla}?${lugar.toString()}`;
  return completa.length <= LARGO_DE_LA_RUTA ? completa : ruta;
}

/** `callado`: actualiza sin sonar el aviso que ya está en el teléfono (los que se juntan, ver `agrupa`). */
export function armarMensajeAlEquipo(destino: Destinatario, aviso: AvisoAlEquipo, ahora = new Date(), callado = false): MensajeAlEquipo {
  const datos = datosDelEvento(aviso.evento);
  const { titulo, cuerpo } = textoDelAviso(aviso, destino.oculta);
  const mensaje: MensajeAlEquipo = {
    to: destino.token,
    title: titulo,
    body: cuerpo,
    data: { ir: rutaDelAviso(aviso, destino.rol), evento: aviso.evento },
    sound: 'default',
    channelId: datos.canal,
    priority: 'high',
    ttl: VIDA_DEL_AVISO_S,
  };
  if (destino.plataforma !== 'ios') return mensaje;

  const conSonido = !callado && suena(aviso.evento, ahora);
  if (!conSonido) delete mensaje.sound;
  return {
    ...mensaje,
    interruptionLevel: conSonido ? 'active' : 'passive',
    ...(datos.tipo ? { threadId: datos.tipo } : {}),
    ...(aviso.asunto ? { collapseId: claveDeApple(aviso.asunto) } : {}),
  };
}
