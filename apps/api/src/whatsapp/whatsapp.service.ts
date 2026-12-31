import { pausarSiAtendiaOrbi, type MensajeEntrante } from '../orbi/atencion/estado';
import { ID_PEDIDO, leerBotonDelPedido } from './whatsapp-dueno-pedidos';
import { contestarElAnalisis, pideAnalisisDeLaPagina } from '../weekly-reports/analisis-de-la-pagina';
import { SupportService, type TipoPorWhatsapp } from '../support/support.service';
import { NO_QUEDO_ANOTADO, idDeLaPregunta, quedoAnotado } from './lo-que-nos-cuenta';
import { ACCION_LOG_SEGUIMIENTO, preguntaDe, leerBotonDelSeguimiento, respuestaDelSeguimiento, type AccionSeguimiento } from './plantillas-seguimiento';
import { codigoDeVinculo, pareceIntentoDeVinculo, WhatsappDuenosService, type MensajeDelDueno } from './whatsapp-duenos';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RUBRO_TRASLADOS } from '../onboarding/modulos-alta';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CHARLA_NUEVA_MS, quePodesHacer, rubroDelNegocio } from './whatsapp-dueno-negocios';
import { describeError } from '../common/utils/describe-error.util';
import { ConnectWhatsappDto } from './dto/connect-whatsapp.dto';
import { WhatsappRuteoService } from './whatsapp-ruteo.service';
import type { EmbeddedSignupDto } from './dto/embedded-signup.dto';
import { WhatsappMediosService } from './whatsapp-medios.service';
import { NotificacionesEquipoService } from '../notificaciones-app/notificaciones-equipo.service';
import { negocioDeLaEmpresa } from '../notificaciones-app/sistema/conexiones';
import { avisoDePlantillaRechazada } from './aviso-de-plantilla';
import type { ReservaModulo } from '@prisma/client';
import {
  BOTON_AVISO_QUE_PUEDO_HACER, EN_REVISION, IDIOMA, nombreRecordatorio, nombreRecordatorioConBotones, plantillaRecordatorio, plantillaRecordatorioConBotones,
  tieneRecordatorioConBotones,
} from './plantillas';

/** Cómo va la plantilla de recordatorio de un negocio en Meta. */
export interface EstadoPlantilla { estado: string; motivo: string | null }

// WhatsApp Business (Cloud API de Meta) dentro de la bandeja de Mensajes.
//
// No hay una bandeja aparte: un mensaje de WhatsApp entra como un Message más
// del hilo del cliente (Conversation, una por negocio+cliente), con
// channel = WHATSAPP. Así el dueño ve en un solo lugar lo que el cliente
// escribe por la tienda y por WhatsApp, y lo que responde va por el canal por
// el que el cliente le escribió por última vez (ver ConversationsService).
//
// Multi-negocio: hay UN solo webhook para toda la plataforma. Meta manda en
// cada evento el `phone_number_id` al que le escribieron, y con eso se resuelve
// a qué negocio pertenece (WhatsappConnection.phoneNumberId es único).
//
// El access_token de cada negocio se guarda cifrado con pgp_sym_encrypt, igual
// que MpCredentials: Node nunca lo cifra ni lo descifra, lo hace Postgres.

const VENTANA_MS = 24 * 60 * 60 * 1000;
// Meta 131030: el destinatario no está en la lista permitida del número de
// prueba. En Argentina pasa porque el wa_id que llega por webhook trae el 9 de
// celular (549…) y la lista permitida se carga sin él (54…).
const ERR_DESTINATARIO_NO_PERMITIDO = 131030;
// Meta 190: el token de acceso de la conexión venció o fue revocado (los de prueba de la pantalla de API duran ~24 h).
const ERR_TOKEN_INVALIDO = 190;

const ORDEN_ESTADO: Record<string, number> = { sent: 1, delivered: 2, read: 3 };
// Estado de entrega que trae el historial → el que guarda Órbita.
const ESTADO_DEL_HISTORIAL: Record<string, string> = { SENT: 'sent', DELIVERED: 'delivered', READ: 'read', PLAYED: 'read', ERROR: 'failed' };

interface WaMedia {
  /** Id de la imagen en Meta: con él se pide la dirección temporal para bajarla. */
  id?: string;
  caption?: string;
  filename?: string;
}
export interface WaMessage {
  id: string;
  from: string;
  timestamp?: string;
  type: string;
  text?: { body?: string };
  /** Un botón de respuesta rápida de una plantilla: el texto y el payload que le pusimos al mandarla. */
  button?: { text?: string; payload?: string };
  /** A qué mensaje le contesta (al tocar un botón: la plantilla que lo llevaba). */
  context?: { id?: string };
  interactive?: {
    type?: string;
    button_reply?: { id?: string; title?: string };
    list_reply?: { id?: string; title?: string };
    /** Terminó un formulario (WhatsApp Flow): lo que devolvió nuestro endpoint al cerrarlo, como JSON en texto. */
    nfm_reply?: { name?: string; body?: string; response_json?: string };
  };
  image?: WaMedia;
  video?: WaMedia;
  document?: WaMedia;
  /** Un audio o una nota de voz (`voice: true`, la que se graba manteniendo el micrófono). */
  audio?: { id?: string; mime_type?: string; voice?: boolean };
}
interface WaStatus {
  id: string;
  status: string;
  errors?: { code?: number; title?: string }[];
}
// Coexistencia (el número sigue en la app WhatsApp Business): lo que el dueño escribe desde el celular llega como "eco".
interface WaEco extends Omit<WaMessage, 'from'> {
  from?: string;
  /** El cliente al que le escribió el negocio. */
  to: string;
  revoke?: { original_message_id?: string };
  edit?: { original_message_id?: string; message?: { type?: string; text?: { body?: string } } };
}
// Historial que Meta manda una vez al conectar un número que ya estaba en la app.
interface WaHistorialMensaje extends Omit<WaMessage, 'from'> {
  from?: string;
  to?: string;
  history_context?: { status?: string };
}
interface WaHistorialBloque {
  metadata?: { phase?: number; chunk_order?: number; progress?: number };
  threads?: { id?: string; messages?: WaHistorialMensaje[] }[];
  errors?: { code?: number; title?: string }[];
}
interface WaChangeValue {
  metadata?: { phone_number_id?: string };
  contacts?: { wa_id?: string; profile?: { name?: string } }[];
  messages?: WaMessage[];
  statuses?: WaStatus[];
  message_echoes?: WaEco[];
  history?: WaHistorialBloque[];
}
export interface WaWebhookBody {
  object?: string;
  entry?: { changes?: { field?: string; value?: WaChangeValue }[] }[];
}

type ConexionDescifrada = { phone_number_id: string; waba_id: string; access_token: string };

const ETIQUETA_TIPO: Record<string, string> = {
  image: '[Imagen]',
  video: '[Video]',
  audio: '[Audio]',
  document: '[Documento]',
  sticker: '[Sticker]',
  location: '[Ubicación]',
  contacts: '[Contacto]',
  media_placeholder: '[Archivo]',
};

// Error de la Graph API. Extiende BadGatewayException para que, si nadie lo
// captura, el panel reciba un 502 con el motivo real de Meta en vez de un 500.
class GraphError extends BadGatewayException {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(`WhatsApp respondió con un error: ${message}`);
  }
}

/**
 * La opción que eligió la persona: la fila o el botón que tocó, el botón de una plantilla de Turnos (el recordatorio:
 * su payload es "t:…") o el formulario de turnos que terminó.
 */
export function opcionDelMensaje(m: WaMessage): string | undefined {
  const payload = m.type === 'button' && m.button?.payload?.startsWith('t:') ? m.button.payload : undefined;
  return m.interactive?.list_reply?.id ?? m.interactive?.button_reply?.id ?? payload ?? turnoDelFormulario(m.interactive?.nfm_reply?.response_json);
}

/**
 * El formulario de turnos (WhatsApp Flow) se cierra con el id del turno que sacó (whatsapp-flows.service.ts): se atiende
 * como la opción "t:flow:<id>", que contesta con el resumen, la seña y el link (turnos-botones.ts).
 */
function turnoDelFormulario(json: string | undefined): string | undefined {
  if (!json) return undefined;
  try {
    const r = (JSON.parse(json) as { reserva?: unknown }).reserva;
    return typeof r === 'string' && /^[0-9a-f-]{36}$/i.test(r) ? `t:flow:${r}` : undefined;
  } catch {
    return undefined;
  }
}

/** El botón "Ver qué puedo hacer" del aviso a los dueños (llega como botón de plantilla, o escrito igual). */
export function esBotonDelAviso(m: Pick<WaMessage, 'type' | 'text' | 'button'>): boolean {
  const t = (m.type === 'button' ? m.button?.text : m.type === 'text' ? m.text?.body : undefined)?.trim().toLowerCase();
  return t === BOTON_AVISO_QUE_PUEDO_HACER.toLowerCase();
}

/** Las formas en que Meta puede mandar un mismo celular argentino (con o sin el 9 tras el 54). */
export function variantesWaId(waIdCrudo: string): string[] {
  const wa = waIdCrudo.replace(/\D/g, '');
  if (!wa) return [];
  const arCon9 = /^549(\d{10})$/.exec(wa);
  if (arCon9) return [wa, `54${arCon9[1]}`];
  const arSin9 = /^54(\d{10})$/.exec(wa);
  if (arSin9) return [wa, `549${arSin9[1]}`];
  return [wa];
}

/** "Hola", "buenas tardes", "qué tal": un saludo sin pedido, que no hace falta pasarle al asistente. */
export function esSoloSaludo(m: Pick<WaMessage, 'type' | 'text'>): boolean {
  if (m.type !== 'text') return false;
  const t = (m.text?.body ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^[\u00a1\u00bf\s]+/, '');
  return /^(hola+|holis|buenas|buen dia|buenos dias|buenas tardes|buenas noches|que tal|hey)( orbi)?[\s!.,?¡¿]*$/.test(t);
}

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    // Opcional: guarda las imágenes (las que llegan y las que se mandan). Sin él, las imágenes entran como etiqueta.
    @Optional() private readonly medios?: WhatsappMediosService,
    // Opcional: el número de la empresa lo atiende Orbi de la empresa, que también se calla cuando escribe el equipo.
    @Optional() private readonly ruteo?: WhatsappRuteoService,
    // Opcional: los números del dueño (cargar productos desde su WhatsApp). Sin él, todo mensaje es de un cliente.
    @Optional() private readonly duenos?: WhatsappDuenosService,
    // Opcional: el teléfono del equipo de Órbita, si Meta rechaza una plantilla de la cuenta de la empresa.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
    // Opcional: lo que un dueño contesta a un seguimiento queda en Soporte y se avisa por correo.
    @Optional() private readonly soporte?: SupportService,
  ) {}

  private get graph(): string {
    return `https://graph.facebook.com/${this.config.get<string>('WHATSAPP_GRAPH_VERSION') ?? 'v23.0'}`;
  }

  // Se lee al usarla y no al arrancar: así el resto de la API sigue levantando
  // en un entorno donde WhatsApp todavía no está configurado.
  private get tokenKey(): string {
    const key = this.config.get<string>('WHATSAPP_TOKEN_KEY');
    if (!key) throw new ServiceUnavailableException('WhatsApp no está configurado en este entorno');
    return key;
  }

  // ── Webhook: verificación y firma ──────────────────────────────────────────

  /** GET de verificación que hace Meta al registrar el webhook. Devuelve el challenge o null. */
  verificarSuscripcion(mode?: string, token?: string, challenge?: string): string | null {
    const esperado = this.config.get<string>('WHATSAPP_VERIFY_TOKEN');
    if (!esperado || mode !== 'subscribe' || !token || !challenge) return null;
    return this.iguales(token, esperado) ? challenge : null;
  }

  /** Valida X-Hub-Signature-256 (HMAC-SHA256 del body crudo con el App Secret). */
  firmaValida(rawBody: Buffer | undefined, header: string | undefined): boolean {
    const secret = this.config.get<string>('WHATSAPP_APP_SECRET');
    if (!secret) {
      // Sin secreto no hay forma de saber que el aviso viene de Meta.
      this.logger.error('WHATSAPP_APP_SECRET no configurado: webhook rechazado');
      throw new ServiceUnavailableException('Webhook no disponible');
    }
    if (!rawBody || !header?.startsWith('sha256=')) return false;
    const esperada = createHmac('sha256', secret).update(rawBody).digest('hex');
    return this.iguales(header.slice('sha256='.length), esperada);
  }

  private iguales(a: string, b: string): boolean {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  }

  // ── Webhook: eventos ───────────────────────────────────────────────────────

  /**
   * Procesa el aviso de Meta. Devuelve los mensajes de clientes que entraron (nuevos), para que Orbi los atienda. Los que llegan
   * de un número vinculado del dueño no son de un cliente: no se guardan en la bandeja y se agregan a `delDueno`.
   */
  async procesarWebhook(body: WaWebhookBody, delDueno: MensajeDelDueno[] = []): Promise<MensajeEntrante[]> {
    const nuevos: MensajeEntrante[] = [];
    if (body.object !== 'whatsapp_business_account') return nuevos;
    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (!change.value) continue;
        const campo = change.field;
        if (campo !== 'messages' && campo !== 'smb_message_echoes' && campo !== 'history') continue;
        const phoneNumberId = change.value.metadata?.phone_number_id;
        if (!phoneNumberId) continue;
        const conexion = await this.prisma.whatsappConnection.findUnique({
          where: { phoneNumberId },
          select: { businessId: true, status: true },
        });
        if (!conexion || conexion.status !== 'ACTIVE') {
          this.logger.warn(`Evento de WhatsApp para un número sin conexión activa (${phoneNumberId})`);
          continue;
        }
        // Lo que el dueño escribe desde el celular (coexistencia).
        if (campo === 'smb_message_echoes') {
          const ecos = change.value.message_echoes ?? [];
          const contactoFallback = change.value.contacts?.[0]?.wa_id;
          if (ecos.length > 0) this.logger.log(`Eco del celular recibido (${ecos.length}) para negocio ${conexion.businessId}`);
          for (const e of ecos) {
            try {
              await this.guardarEco(conexion.businessId, e, contactoFallback);
            } catch (err) {
              this.logger.error(`No se pudo guardar el mensaje del celular ${e.id}: ${describeError(err)}`);
            }
          }
          continue;
        }
        // El historial de chats que comparte el dueño al conectar (una sola vez).
        if (campo === 'history') {
          try {
            await this.guardarHistorial(conexion.businessId, change.value.history ?? []);
          } catch (err) {
            this.logger.error(`No se pudo guardar el historial de WhatsApp: ${describeError(err)}`);
          }
          continue;
        }
        const nombres = new Map((change.value.contacts ?? []).map((c) => [c.wa_id ?? '', c.profile?.name]));
        for (const m of change.value.messages ?? []) {
          try {
            if (await this.atenderNumeroDelDueno(conexion.businessId, m, nombres.get(m.from), delDueno)) continue;
            const guardado = await this.guardarEntrante(conexion.businessId, m, nombres.get(m.from));
            if (guardado) nuevos.push(guardado);
          } catch (e) {
            // Un mensaje que falla no puede tumbar el resto ni hacer que Meta
            // reintente todo el lote: queda en el log con su id.
            this.logger.error(`No se pudo guardar el mensaje ${m.id}: ${describeError(e)}`);
          }
        }
        for (const s of change.value.statuses ?? []) {
          try {
            await this.actualizarEstado(s, conexion.businessId);
          } catch (e) {
            this.logger.error(`No se pudo actualizar el estado de ${s.id}: ${describeError(e)}`);
          }
        }
      }
    }
    return nuevos;
  }

  /**
   * ¿El mensaje es del dueño? Es de un número vinculado (se le pasa al asistente del dueño) o trae el código para vincular uno
   * (se canjea y se le contesta). Devuelve true si lo manejó: entonces no es un mensaje de cliente.
   */
  private async atenderNumeroDelDueno(businessId: string, m: WaMessage, nombrePerfil: string | undefined, delDueno: MensajeDelDueno[]): Promise<boolean> {
    if (!this.duenos) return false;
    const texto = m.type === 'text' ? m.text?.body : undefined;
    if (await this.ruteo?.duenosPorEsteNumero(businessId)) return this.atenderDuenoPorOrbita(businessId, m, nombrePerfil, delDueno);
    const vinculado = await this.duenos.deNumero(businessId, m.from);
    // En Turnos el dueño maneja su negocio por el número de Órbita. Al número de su negocio le escribe como un cliente
    // más: así puede probar cómo atiende Orbi y sacar un turno de prueba con su celular.
    if (vinculado && (await this.duenos.esDeTurnos(businessId))) return false;
    if (vinculado) {
      // Meta reintenta si no recibe el 200 a tiempo: lo ya contestado no se contesta de nuevo.
      if (pareceIntentoDeVinculo(texto)) {
        await this.responderAlNumero(businessId, m.from, 'Este número ya está vinculado ✅.', new Date()).catch((e) => this.logger.warn(`No se pudo contestar: ${describeError(e)}`));
        return true;
      }
      await this.duenos.registrarEntrada(businessId, vinculado.id);
      // Lo que dijo: el texto, el pie de la foto o el título del botón que tocó.
      const textoDelDueno = (texto ?? m.image?.caption ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '').trim();
      const opcionId = m.interactive?.list_reply?.id ?? m.interactive?.button_reply?.id;
      delDueno.push({ ...this.mensajeDelDueno(m), businessId, canalId: businessId, numero: { ...vinculado, lastInboundAt: new Date() } });
      return true;
    }
    if (!pareceIntentoDeVinculo(texto)) return false;

    const codigo = codigoDeVinculo(texto);
    const r = codigo ? await this.duenos.vincular(businessId, m.from, codigo, nombrePerfil) : null;
    const respuesta = r?.ok
      ? 'Listo, tu número quedó vinculado ✅. Desde acá vas a poder cargar productos a tu tienda.'
      : r && r.motivo === 'limite'
        ? 'Ya hay el máximo de números vinculados. Quitá uno desde Órbita para sumar este.'
        : 'Ese código no es válido o ya venció. Generá uno nuevo desde Órbita (Mensajes → WhatsApp → Cargar productos) y mandalo de nuevo.';
    await this.responderAlNumero(businessId, m.from, respuesta, new Date()).catch((e) => this.logger.warn(`No se pudo contestar el vínculo: ${describeError(e)}`));
    return true;
  }

  /**
   * El número de ÓRBITA, con "Manejar la tienda por WhatsApp" prendido: si quien escribe es dueño de alguna tienda (número
   * vinculado, o el número con que la creó por WhatsApp), lo atiende el asistente del dueño de ESA tienda; si manda
   * "VINCULAR 123456", se vincula. Cualquier otro sigue con Orbi de la empresa (ventas, alta, socios).
   */
  private async atenderDuenoPorOrbita(canalId: string, m: WaMessage, nombrePerfil: string | undefined, delDueno: MensajeDelDueno[]): Promise<boolean> {
    if (!this.duenos) return false;
    const texto = m.type === 'text' ? m.text?.body : undefined;
    const contestar = (t: string) => this.responderAlNumero(canalId, m.from, t, new Date()).catch((e) => this.logger.warn(`No se pudo contestar el vínculo: ${describeError(e)}`));
    if (pareceIntentoDeVinculo(texto)) {
      const codigo = codigoDeVinculo(texto);
      const r = codigo ? await this.duenos.vincularPorOrbita(m.from, codigo, nombrePerfil) : null;
      const tienda = r?.ok && r.businessId ? await this.prisma.business.findUnique({ where: { id: r.businessId }, select: { name: true, industry: true } }) : null;
      await contestar(
        r?.ok
          ? `Listo, tu número quedó vinculado a *${tienda?.name ?? 'tu negocio'}* ✅\n\n${quePodesHacer([{ esTurnos: tienda?.industry === 'turnos', rubro: rubroDelNegocio(tienda?.industry, null) }])}`
          : r && r.motivo === 'limite'
            ? 'Ese negocio ya tiene el máximo de números vinculados. Quitá uno desde el panel para sumar este.'
            : 'Ese código no es válido o ya venció. Generá uno nuevo desde el panel y mandalo de nuevo.',
      );
      return true;
    }
    // Si alguien del equipo intervino esta charla desde el celular o pausó la IA, Orbi no contesta ni vincula solo el
    // número: el mensaje entra al hilo común (Conversation) para que siga la persona.
    // Los botones de un pedido andan igual: no son una charla, hacen lo que dicen.
    const delPedido = leerBotonDelPedido(m.button?.payload ?? m.interactive?.button_reply?.id);
    if (!delPedido && (await this.ruteo?.estaEnManosDelEquipo(canalId, m.from))) return false;
    // Un botón de un seguimiento (superadmin → Seguimiento). Antes que nada: puede ser de un negocio dado de baja.
    const delSeguimiento = leerBotonDelSeguimiento(m.button?.payload, m.button?.text);
    if (delSeguimiento && (await this.botonDelSeguimiento(canalId, m, nombrePerfil, delSeguimiento, contestar))) return true;
    let tiendas = await this.duenos.enTiendas(m.from);
    // Ya maneja un negocio y creó otro después (una tienda y ahora una barbería): al empezar una charla se mira si hay
    // alguno nuevo con este celular. Con el botón de un pedido no hace falta: es de un negocio que ya maneja.
    if (!delPedido && tiendas.length > 0 && !tiendas.some((t) => t.lastInboundAt && Date.now() - t.lastInboundAt.getTime() < CHARLA_NUEVA_MS) && !(await this.ruteo?.esSocioDeLaEmpresa(m.from))) {
      const antes = new Set(tiendas.map((t) => t.businessId));
      const suyas = await this.duenos.vincularPorCelular(m.from, nombrePerfil);
      if (suyas.some((s) => !antes.has(s.businessId))) tiendas = await this.duenos.enTiendas(m.from);
    }
    if (tiendas.length === 0) {
      // ¿Es el celular que el dueño cargó al crear su tienda? Entonces se lo reconoce solo, sin código. Los socios de
      // Órbita no: siguen con su Orbi (si quieren manejar una tienda, la vinculan con el código).
      if (await this.ruteo?.esSocioDeLaEmpresa(m.from)) return false;
      const nuevas = await this.duenos.vincularPorCelular(m.from, nombrePerfil);
      if (nuevas.length === 0) return false;
      const nombres = nuevas.map((n) => `*${n.tienda}*`);
      const cuales = nombres.length === 1 ? `es el de ${nombres[0]}` : `es el de ${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
      tiendas = await this.duenos.enTiendas(m.from);
      if (!delPedido) await contestar(`¡Hola! Reconocí tu número: ${cuales} ✅\n\n${quePodesHacer(tiendas)}`);
      // Con un saludo alcanza la bienvenida; una foto o un pedido sigue con el asistente, como cualquier mensaje del dueño.
      if (tiendas.length === 0) return true;
      if (tiendas.length === 1 && (esSoloSaludo(m) || esBotonDelAviso(m))) {
        await this.duenos.registrarEntrada(tiendas[0].businessId, tiendas[0].id);
        return true;
      }
    } else if (esBotonDelAviso(m)) {
      // Tocó "Ver qué puedo hacer" en el aviso a los dueños (plantillas.ts): la lista, sin pasar por el asistente.
      await contestar(`${tiendas.length > 1 ? `Manejás ${tiendas.map((t) => `*${t.tienda}*`).join(', ')}. ` : ''}${quePodesHacer(tiendas)}\n\nY si encontrás un error o tenés una idea, contámelo acá: lo anoto para el equipo de Órbita.`);
      return true;
    }
    // Un botón de un pedido es de la tienda de ese pedido, aunque la última que manejó sea otra. Si no, con varios negocios:
    // el que eligió en la lista, el que nombra o el último que usó; al empezar una charla, se le pregunta.
    const mensaje = this.mensajeDelDueno(m);
    const suPedido = delPedido ? await this.prisma.order.findFirst({ where: { id: delPedido.orderId, businessId: { in: tiendas.map((x) => x.businessId) } }, select: { businessId: true } }) : null;
    const delBoton = suPedido ? tiendas.find((x) => x.businessId === suPedido.businessId) : undefined;
    const { negocio, preguntar } = delBoton
      ? { negocio: delBoton, preguntar: false }
      : await this.duenos.elegirNegocio(tiendas, { texto: mensaje.texto, opcionId: mensaje.opcionId, esBoton: m.type === 'button' });
    if (!preguntar) await this.duenos.registrarEntrada(negocio.businessId, negocio.id);
    // «Analizá mi página», escrito: se lo ofrecemos en los seguimientos, así que contesta con cualquier plan.
    if (!preguntar && pideAnalisisDeLaPagina(texto)) {
      await contestar(await this.analisisDeLaPagina(negocio.businessId));
      return true;
    }
    const { businessId, tienda: _nombre, rubro: _rubro, esTurnos, ...numero } = negocio;
    delDueno.push({
      ...mensaje, businessId, canalId, numero: { ...numero, lastInboundAt: new Date() },
      ...(esTurnos ? { esTurnos } : {}), ...(preguntar ? { preguntarNegocio: true } : {}),
      ...(tiendas.length > 1 ? { tiendas: tiendas.map((x) => ({ numeroId: x.id, businessId: x.businessId, nombre: x.tienda, rubro: x.rubro, esTurnos: x.esTurnos })) } : {}),
    });
    return true;
  }

  /**
   * Contesta el botón de un seguimiento. Ninguno le pasa la charla a una persona ni frena a Orbi: si hay algo que contar, se le
   * pregunta y lo próximo que escriba lo anota su asistente (lo-que-nos-cuenta.ts).
   */
  private async botonDelSeguimiento(
    canalId: string, m: WaMessage, nombrePerfil: string | undefined, b: { accion: AccionSeguimiento; businessId: string }, contestar: (t: string) => Promise<unknown>,
  ): Promise<boolean> {
    await this.anotarRespuestaAlSeguimiento(b.businessId, m);
    const negocio = await this.prisma.business.findUnique({ where: { id: b.businessId }, select: { subdomain: true, industry: true } });
    if (!negocio) return false;
    // Lo que mande después (la foto del producto) lo atiende el asistente de SU negocio: se lo reconoce ahora, así no le llega
    // en el medio la bienvenida de la primera vez.
    let suyas = await this.duenos!.enTiendas(m.from);
    if (!suyas.some((t) => t.businessId === b.businessId) && !(await this.ruteo?.esSocioDeLaEmpresa(m.from))) {
      await this.duenos!.vincularPorCelular(m.from, nombrePerfil);
      suyas = await this.duenos!.enTiendas(m.from);
    }
    const suya = suyas.find((t) => t.businessId === b.businessId);
    if (suya) await this.duenos!.registrarEntrada(suya.businessId, suya.id);
    if (b.accion === 'analizar') {
      await contestar(await this.analisisDeLaPagina(b.businessId));
      return true;
    }
    const texto = respuestaDelSeguimiento(b.accion, negocio.subdomain, negocio.industry === RUBRO_TRASLADOS);
    const pregunta = preguntaDe(b.accion);
    if (pregunta && suya) {
      const externalId = await contestar(texto);
      await this.duenos!.guardarPregunta(suya, canalId, texto, typeof externalId === 'string' ? externalId : null, idDeLaPregunta(pregunta));
      return true;
    }
    if (pregunta || b.accion === 'motivo') {
      // «Por el precio» ya lo dice todo. Y de quien no maneja su negocio por acá (Alquileres, Gimnasio) no se va a poder leer la
      // respuesta: se avisa ahora que tocó el botón.
      const numero = await this.anotarParaElEquipo(b.businessId, m.from, `Tocó «${m.button?.text ?? ''}» en el seguimiento.`, pregunta ?? 'salida');
      await contestar(numero === null ? NO_QUEDO_ANOTADO : pregunta ? quedoAnotado(pregunta, numero) : texto);
      return true;
    }
    await contestar(texto);
    return true;
  }

  /** Queda en Soporte del superadmin y sale el correo. null: no se pudo, y entonces no se le dice que quedó anotado. */
  private async anotarParaElEquipo(businessId: string, waId: string, texto: string, tipo: TipoPorWhatsapp): Promise<number | null> {
    try {
      return (await this.soporte?.desdeWhatsapp(businessId, waId, texto, tipo)) ?? null;
    } catch (e) {
      this.logger.warn(`No se pudo anotar lo que contó el dueño de ${businessId}: ${describeError(e)}`);
      return null;
    }
  }

  /** Qué le mejoraría Orbi a su página. Si no se pudo mirar, se lo dice: no lo deja sin respuesta. */
  private analisisDeLaPagina(businessId: string): Promise<string> {
    return contestarElAnalisis(this.prisma, this.config, businessId).catch((e) => {
      this.logger.warn(`No se pudo analizar la página de ${businessId}: ${describeError(e)}`);
      return respuestaDelSeguimiento('analizar', '');
    });
  }

  /** Qué botón tocó, en el registro de ese envío: se lee en Superadmin → Seguimiento. Que falle no le corta la respuesta. */
  private async anotarRespuestaAlSeguimiento(businessId: string, m: WaMessage): Promise<void> {
    if (!m.button?.text) return;
    try {
      const envios = await this.prisma.platformAdminLog.findMany({
        where: { action: ACCION_LOG_SEGUIMIENTO, targetType: 'business', targetId: businessId }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, details: true },
      });
      const detalle = (e: { details: unknown }) => (e.details ?? {}) as Record<string, string>;
      const envio = envios.find((e) => m.context?.id && detalle(e).externalId === m.context.id) ?? envios[0];
      if (envio) await this.prisma.platformAdminLog.update({ where: { id: envio.id }, data: { details: { ...detalle(envio), respuesta: m.button.text } } });
    } catch (e) {
      this.logger.warn(`No se pudo anotar la respuesta al seguimiento de ${businessId}: ${describeError(e)}`);
    }
  }

  /** Lo que dijo el dueño: el texto, el pie de la foto o del archivo, o el título del botón que tocó; y la foto o el archivo. */
  private mensajeDelDueno(m: WaMessage): Pick<MensajeDelDueno, 'messageId' | 'tipo' | 'texto' | 'mediaId' | 'opcionId' | 'documento'> {
    const texto = (m.text?.body ?? m.image?.caption ?? m.document?.caption ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? m.button?.text ?? '').trim();
    const dePlantilla = m.button?.payload?.startsWith(ID_PEDIDO) ? m.button.payload : undefined;
    const opcionId = m.interactive?.list_reply?.id ?? m.interactive?.button_reply?.id ?? dePlantilla;
    return {
      messageId: m.id, tipo: m.type, ...(texto ? { texto } : {}), ...(m.image?.id ? { mediaId: m.image.id } : {}), ...(opcionId ? { opcionId } : {}),
      ...(m.document?.id ? { documento: { mediaId: m.document.id, nombre: m.document.filename ?? 'archivo' } } : {}),
    };
  }

  private textoDe(m: WaMessage): string | null {
    if (m.type === 'reaction') return null; // una reacción no es un mensaje del hilo
    if (m.type === 'text') return m.text?.body?.trim() || null;
    if (m.type === 'button') return m.button?.text ?? '[Botón]';
    if (m.type === 'interactive' && m.interactive?.nfm_reply) return 'Sacó un turno con el formulario';
    if (m.type === 'interactive') return m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '[Respuesta]';
    const etiqueta = ETIQUETA_TIPO[m.type] ?? '[Mensaje no compatible]';
    const media = m.image ?? m.video ?? m.document;
    const detalle = media?.caption ?? media?.filename;
    // Las imágenes, audios y documentos todavía no se descargan: se avisa que
    // llegó algo para que el dueño lo abra desde la app de WhatsApp.
    return detalle ? `${etiqueta} ${detalle}` : etiqueta;
  }

  /**
   * Las imágenes se bajan de Meta y se guardan (la dirección que da Meta vence). Devuelve los adjuntos del mensaje:
   * vacío si no es una imagen o no se pudo bajar (el mensaje entra igual, como etiqueta).
   */
  private async adjuntosDe(businessId: string, tipo: string, imagen?: WaMedia): Promise<{ tipo: 'image'; url: string }[]> {
    if (tipo !== 'image' || !imagen?.id || !this.medios) return [];
    const url = await this.descargarImagen(businessId, imagen.id);
    return url ? [{ tipo: 'image', url }] : [];
  }

  /** Con foto, el texto es el pie de foto (o la etiqueta si no tiene), sin el "[Imagen]" delante. */
  private textoConAdjuntos(adjuntos: unknown[], imagen: WaMedia | undefined, textoBase: string): string {
    return adjuntos.length > 0 ? (imagen?.caption?.trim() || '[Imagen]') : textoBase;
  }

  private async descargarImagen(businessId: string, mediaId: string): Promise<string | null> {
    try {
      const cred = await this.credenciales(businessId);
      if (!cred || !this.medios) return null;
      const meta = await this.graphCall<{ url?: string }>(`/${mediaId}`, cred.access_token, { method: 'GET' });
      if (!meta.url) return null;
      return await this.medios.guardarImagenDeMeta(businessId, meta.url, cred.access_token);
    } catch (e) {
      this.logger.warn(`No se pudo bajar la imagen ${mediaId}: ${describeError(e)}`);
      return null;
    }
  }

  private async guardarEntrante(businessId: string, m: WaMessage, nombrePerfil?: string): Promise<MensajeEntrante | null> {
    const textoBase = this.textoDe(m);
    if (!textoBase) return null;
    // Meta reintenta si no recibe 200 a tiempo: sin esto un mismo mensaje se
    // guardaría dos veces. `externalId` es único, pero se mira antes para no
    // depender de capturar el error de la base.
    if (await this.prisma.message.findUnique({ where: { externalId: m.id }, select: { id: true } })) return null;
    const adjuntos = await this.adjuntosDe(businessId, m.type, m.image);
    const texto = this.textoConAdjuntos(adjuntos, m.image, textoBase);

    const customerId = await this.resolverCliente(businessId, m.from, nombrePerfil);
    if (!customerId) return null;

    const conv =
      (await this.prisma.conversation.findFirst({ where: { businessId, customerId }, select: { id: true } })) ??
      (await this.prisma.conversation.create({ data: { businessId, customerId, isUnread: true }, select: { id: true } }));

    const creado = m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date();
    const [mensaje] = await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          conversationId: conv.id, sender: 'CUSTOMER', text: texto, channel: 'WHATSAPP', externalId: m.id, createdAt: creado,
          ...(adjuntos.length > 0 ? { attachments: adjuntos } : {}),
        },
      }),
      this.prisma.conversation.update({ where: { id: conv.id }, data: { isUnread: true, isArchived: false, updatedAt: new Date() } }),
    ]);
    const messageId = (mensaje as { id?: string } | undefined)?.id;
    if (!messageId) return null;
    // Si tocó una opción de un menú (lista o botón), su id; si escribió, el texto. De un botón de plantilla, solo los de
    // Turnos ("t:…", el recordatorio con botones): los de las otras plantillas traen su texto y se atienden como texto.
    const opcionId = opcionDelMensaje(m);
    // Un audio entra como "[Audio]": si Orbi atiende el chat, lo baja y lo transcribe él (atencion-de-orbi.ts), así no
    // se gasta en transcribir los chats que atiende una persona.
    const audio = m.type === 'audio' && m.audio?.id ? { audio: { mediaId: m.audio.id, mime: m.audio.mime_type ?? 'audio/ogg' } } : {};
    return { businessId, conversationId: conv.id, customerId, messageId, waId: m.from, esTexto: m.type === 'text' || m.type === 'button' || m.type === 'interactive', texto, ...(opcionId ? { opcionId } : {}), ...audio, ...(adjuntos.length > 0 ? { fotos: adjuntos.map((a) => a.url) } : {}) };
  }

  /**
   * Un mensaje que el dueño escribió desde la app WhatsApp Business (o la edita o la borra): queda en el hilo del
   * cliente como mensaje del negocio. No marca la charla como sin leer: lo escribió el propio negocio.
   */
  private async guardarEco(businessId: string, e: WaEco, contactoFallback?: string): Promise<void> {
    // Editar o borrar un mensaje que ya está guardado (siempre de ESTE negocio).
    if (e.type === 'edit' || e.type === 'revoke') {
      const original = e.type === 'edit' ? e.edit?.original_message_id : e.revoke?.original_message_id;
      if (!original) return;
      const existente = await this.prisma.message.findUnique({ where: { externalId: original }, select: { id: true, conversationId: true } });
      if (!existente) return;
      const propia = await this.prisma.conversation.findFirst({ where: { id: existente.conversationId, businessId }, select: { id: true } });
      if (!propia) return;
      const nuevoTexto = e.type === 'edit' ? e.edit?.message?.text?.body?.trim() : '[Mensaje eliminado]';
      if (nuevoTexto) await this.prisma.message.update({ where: { id: existente.id }, data: { text: nuevoTexto } });
      return;
    }

    const destinatario = (e.to || contactoFallback || '').replace(/\D/g, '');
    if (!destinatario) return;
    const textoBase = this.textoDe({ id: e.id, from: destinatario, type: e.type, text: e.text, image: e.image, video: e.video, document: e.document });
    if (!textoBase) return;
    if (await this.prisma.message.findUnique({ where: { externalId: e.id }, select: { id: true } })) return;
    const adjuntos = await this.adjuntosDe(businessId, e.type, e.image);
    const texto = this.textoConAdjuntos(adjuntos, e.image, textoBase);

    const customerId = await this.resolverCliente(businessId, destinatario);
    if (!customerId) return;
    const conv =
      (await this.prisma.conversation.findFirst({ where: { businessId, customerId }, select: { id: true } })) ??
      (await this.prisma.conversation.create({ data: { businessId, customerId, isUnread: false }, select: { id: true } }));

    const ts = e.timestamp ? Number(e.timestamp) : NaN;
    const creado = Number.isFinite(ts) && ts > 0 ? new Date(ts > 1e12 ? ts : ts * 1000) : new Date();
    await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          conversationId: conv.id, sender: 'STORE', text: texto, channel: 'WHATSAPP', externalId: e.id, deliveryStatus: 'sent', createdAt: creado,
          ...(adjuntos.length > 0 ? { attachments: adjuntos } : {}),
        },
      }),
      this.prisma.conversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } }),
    ]);
    // Lo escribió una persona desde el celular: si Orbi atendía este chat, se calla (la reactiva el dueño).
    try {
      await pausarSiAtendiaOrbi(this.prisma, businessId, conv.id);
    } catch (err) {
      this.logger.warn(`No se pudo pausar a Orbi en ${conv.id}: ${describeError(err)}`);
    }
    await this.ruteo?.pausarPorPersona(businessId, conv.id);
  }

  /**
   * Historial de chats (hasta 180 días) que Meta manda al conectar un número que ya estaba en la app, en bloques. Se
   * guarda como lo que fue (lo de cada cliente y lo del negocio), sin marcar nada como sin leer y sin duplicar lo que
   * ya estuviera. Si el dueño no quiso compartirlo, Meta avisa con un error y no hay nada que guardar.
   */
  private async guardarHistorial(businessId: string, bloques: WaHistorialBloque[]): Promise<void> {
    for (const bloque of bloques) {
      if (bloque.errors?.length) {
        this.logger.log(`Historial de WhatsApp no compartido (negocio ${businessId}): ${bloque.errors[0].code ?? ''} ${bloque.errors[0].title ?? ''}`);
        continue;
      }
      for (const hilo of bloque.threads ?? []) {
        const waId = hilo.id;
        if (!waId || !hilo.messages?.length) continue;
        const filas = hilo.messages.flatMap((m) => {
          const texto = this.textoDe({ id: m.id, from: waId, type: m.type, text: m.text, image: m.image, video: m.video, document: m.document });
          if (!texto || !m.id) return [];
          // Del negocio: tiene `to`, o `from` no es el cliente. Del cliente: `from` es el cliente.
          const delNegocio = m.to !== undefined || (m.from !== undefined && m.from !== waId);
          return [{
            sender: (delNegocio ? 'STORE' : 'CUSTOMER') as 'STORE' | 'CUSTOMER',
            text: texto,
            externalId: m.id,
            deliveryStatus: delNegocio ? (ESTADO_DEL_HISTORIAL[m.history_context?.status ?? ''] ?? 'sent') : null,
            createdAt: m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date(),
          }];
        });
        if (filas.length === 0) continue;

        const customerId = await this.resolverCliente(businessId, waId);
        if (!customerId) continue;
        const conv =
          (await this.prisma.conversation.findFirst({ where: { businessId, customerId }, select: { id: true } })) ??
          (await this.prisma.conversation.create({ data: { businessId, customerId, isUnread: false }, select: { id: true } }));

        await this.prisma.message.createMany({
          data: filas.map((f) => ({ conversationId: conv.id, channel: 'WHATSAPP' as const, ...f })),
          skipDuplicates: true,
        });
        // La charla sube en la lista hasta su último mensaje, nunca más allá.
        const ultimo = new Date(Math.max(...filas.map((f) => f.createdAt.getTime())));
        await this.prisma.conversation.updateMany({ where: { id: conv.id, businessId, updatedAt: { lt: ultimo } }, data: { updatedAt: ultimo } });
      }
    }
  }

  // Un cliente de WhatsApp es un Customer del negocio, identificado por su
  // wa_id. Si ya había un cliente con ese teléfono (compró por la tienda, o
  // está cargado a mano) se lo vincula en vez de duplicarlo — solo si el match
  // es único: ante la duda, un cliente nuevo es mejor que mezclar dos personas. El nuevo es solo el dueño técnico de\r\n  // la charla: va marcado isChatContact y no aparece en Clientes mientras no compre (ver soloClientesReales).
  private async resolverCliente(businessId: string, waIdCrudo: string, nombrePerfil?: string): Promise<string | null> {
    const variantes = variantesWaId(waIdCrudo);
    const waId = variantes[0];
    if (!waId) return null;
    for (const candidato of variantes) {
      const existente = await this.prisma.customer.findUnique({
        where: { businessId_whatsappId: { businessId, whatsappId: candidato } },
        select: { id: true, deletedAt: true },
      });
      if (existente) {
        if (existente.deletedAt) {
          // Cliente eliminado: no se lo resucita (se borraron sus datos a pedido).
          this.logger.warn(`Mensaje de WhatsApp de un cliente eliminado (negocio ${businessId})`);
          return null;
        }
        return existente.id;
      }
    }

    const ultimos10 = waId.slice(-10);
    const coincidencias = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM customers
      WHERE business_id = ${businessId} AND deleted_at IS NULL AND whatsapp_id IS NULL AND phone IS NOT NULL
        AND right(regexp_replace(phone, '\\D', '', 'g'), 10) = ${ultimos10}
      LIMIT 2`;
    if (coincidencias.length === 1) {
      await this.prisma.customer.update({ where: { id: coincidencias[0].id }, data: { whatsappId: waId } });
      return coincidencias[0].id;
    }

    const creado = await this.prisma.customer.create({
      data: { businessId, firstName: nombrePerfil?.trim() || `+${waId}`, phone: `+${waId}`, whatsappId: waId, isChatContact: true },
      select: { id: true },
    });
    return creado.id;
  }

  private async actualizarEstado(s: WaStatus, businessId?: string): Promise<void> {
    const msg = await this.prisma.message.findUnique({ where: { externalId: s.id }, select: { id: true, deliveryStatus: true } });
    // Las de captación están en los dos lados (la charla y el registro de plantillas): el aviso va a ambos. Si quedara solo en la
    // charla, la captación no se entera de que un número no recibe y le vuelve a escribir.
    if (businessId) await this.actualizarEstadoDePlantilla(s, businessId);
    if (!msg) return;
    if (s.status === 'failed') {
      const causa = s.errors?.[0];
      if (causa) this.logger.warn(`WhatsApp no entregó ${s.id}: ${causa.code} ${causa.title ?? ''}`);
    } else if ((ORDEN_ESTADO[s.status] ?? 0) <= (ORDEN_ESTADO[msg.deliveryStatus ?? ''] ?? 0)) {
      return; // Meta no garantiza el orden: nunca se retrocede (read → delivered)
    }
    await this.prisma.message.update({ where: { id: msg.id }, data: { deliveryStatus: s.status } });
  }

  /** El estado de una plantilla enviada (bandeja del superadmin). Mismas reglas: nunca se retrocede, un fallo queda con su motivo. */
  private async actualizarEstadoDePlantilla(s: WaStatus, businessId: string): Promise<void> {
    const fila = await this.prisma.whatsappPlantillaEnviada.findFirst({ where: { externalId: s.id, businessId }, select: { id: true, estado: true } });
    if (!fila) return;
    if (s.status === 'failed') {
      const causa = s.errors?.[0];
      if (causa) this.logger.warn(`WhatsApp no entregó la plantilla ${s.id}: ${causa.code} ${causa.title ?? ''}`);
      await this.prisma.whatsappPlantillaEnviada.updateMany({ where: { id: fila.id, businessId }, data: { estado: 'failed', error: causa ? `${causa.code ?? ''} ${causa.title ?? ''}`.trim().slice(0, 300) : null } });
      return;
    }
    if ((ORDEN_ESTADO[s.status] ?? 0) <= (ORDEN_ESTADO[fila.estado] ?? 0)) return;
    await this.prisma.whatsappPlantillaEnviada.updateMany({ where: { id: fila.id, businessId }, data: { estado: s.status } });
  }

  // ── Conexión del negocio ───────────────────────────────────────────────────

  /**
   * La conexión de WhatsApp todavía es manual (se pegan los datos de Meta): no
   * es para que la vea cualquier negocio. En producción solo se habilita a los
   * negocios listados en WHATSAPP_NEGOCIOS_HABILITADOS (subdominios separados
   * por coma); sin la variable, ninguno. Con `*` están todos habilitados (es lo
   * que se pone cuando la conexión es por Embedded Signup y no hace falta pegar
   * datos a mano). Fuera de producción, sin la variable, están todos habilitados
   * para poder probar.
   */
  async asegurarHabilitado(businessId: string): Promise<void> {
    const lista = (this.config.get<string>('WHATSAPP_NEGOCIOS_HABILITADOS') ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (lista.includes('*')) return;
    if (lista.length === 0) {
      if (this.config.get<string>('NODE_ENV') === 'production') throw new ForbiddenException('WhatsApp todavía no está disponible para este negocio');
      return;
    }
    const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { subdomain: true } });
    if (!negocio || !lista.includes(negocio.subdomain.toLowerCase())) {
      throw new ForbiddenException('WhatsApp todavía no está disponible para este negocio');
    }
  }

  async estado(businessId: string) {
    const c = await this.prisma.whatsappConnection.findUnique({
      where: { businessId },
      select: { status: true, displayPhone: true, phoneNumberId: true, createdAt: true },
    });
    if (!c || c.status !== 'ACTIVE') return { connected: false as const };
    return { connected: true as const, displayPhone: c.displayPhone, phoneNumberId: c.phoneNumberId, connectedAt: c.createdAt };
  }

  async conectar(businessId: string, dto: ConnectWhatsappDto) {
    // Se valida contra Meta antes de guardar: un token o un ID equivocado se
    // descubre acá y no cuando el primer cliente escribe.
    const info = await this.graphCall<{ display_phone_number?: string; verified_name?: string }>(
      `/${dto.phoneNumberId}?fields=display_phone_number,verified_name`,
      dto.accessToken,
      { method: 'GET' },
    );

    await this.guardarConexion(businessId, dto.wabaId, dto.phoneNumberId, info.display_phone_number ?? null, dto.accessToken);
    const suscripta = await this.suscribirApp(dto.wabaId, dto.accessToken);
    return { connected: true as const, displayPhone: info.display_phone_number ?? null, suscripta };
  }

  /**
   * Conexión por Embedded Signup (la incorporación integrada de Meta): el cliente inició sesión con Facebook, eligió
   * o creó su cuenta de WhatsApp Business y el panel nos manda el código y los ids que Meta le dio. Acá:
   *   1. se canjea el código por el token del negocio (el código vale unos segundos y es de un solo uso);
   *   2. se comprueba contra Meta que el número sea de esa cuenta y que el token lo vea: así nadie conecta un número
   *      que no es suyo mandando ids inventados;
   *   3. se registra el número en la Cloud API (los números nuevos lo necesitan para poder enviar);
   *   4. se guarda cifrado y se suscribe la app a la cuenta para recibir los mensajes por el webhook.
   */
  async conectarConEmbeddedSignup(businessId: string, dto: EmbeddedSignupDto) {
    const token = await this.canjearCodigo(dto.code);

    const numeros = await this.graphCall<{ data?: { id: string; display_phone_number?: string; is_on_biz_app?: boolean }[] }>(
      `/${dto.wabaId}/phone_numbers?fields=id,display_phone_number,is_on_biz_app`,
      token,
      { method: 'GET' },
    ).catch(() => {
      throw new UnprocessableEntityException('No pudimos acceder a esa cuenta de WhatsApp Business. Volvé a intentar la conexión.');
    });
    // Con coexistencia Meta no da el id del número, solo el de la cuenta: se toma el que sigue en la app WhatsApp
    // Business. Si vino un id, tiene que ser de esa cuenta (nadie conecta un número que no es suyo).
    const lista = numeros.data ?? [];
    const numero = dto.phoneNumberId ? lista.find((n) => n.id === dto.phoneNumberId) : (lista.find((n) => n.is_on_biz_app === true) ?? lista[0]);
    if (!numero) {
      throw new UnprocessableEntityException(dto.phoneNumberId
        ? 'Ese número no pertenece a la cuenta de WhatsApp Business que elegiste.'
        : 'No encontramos ningún número en esa cuenta de WhatsApp Business. Agregá uno y volvé a intentarlo.');
    }

    // Un número que sigue en la app WhatsApp Business ya está registrado: registrarlo de nuevo no corresponde.
    const coexistencia = numero.is_on_biz_app === true;
    if (!coexistencia) await this.registrarNumero(numero.id, token);
    await this.guardarConexion(businessId, dto.wabaId, numero.id, numero.display_phone_number ?? null, token);
    const suscripta = await this.suscribirApp(dto.wabaId, token);
    // Meta da 24 horas desde la conexión para traer los contactos y el historial, y una sola vez.
    if (coexistencia) await this.pedirSincronizacionDeLaApp(numero.id, token);
    return { connected: true as const, displayPhone: numero.display_phone_number ?? null, suscripta, coexistencia };
  }

  /** Pide a Meta los contactos y el historial de chats de la app WhatsApp Business (llegan por webhook). Mejor esfuerzo. */
  private async pedirSincronizacionDeLaApp(phoneNumberId: string, token: string): Promise<void> {
    for (const tipo of ['smb_app_state_sync', 'history']) {
      try {
        await this.graphCall(`/${phoneNumberId}/smb_app_data`, token, { method: 'POST', body: JSON.stringify({ messaging_product: 'whatsapp', sync_type: tipo }) });
      } catch (e) {
        this.logger.warn(`No se pudo pedir la sincronización "${tipo}" del número ${phoneNumberId}: ${describeError(e)}`);
      }
    }
  }

  /** Canjea el código de Embedded Signup por el token de acceso del negocio. */
  private async canjearCodigo(code: string): Promise<string> {
    const appId = this.config.get<string>('WHATSAPP_APP_ID');
    const secret = this.config.get<string>('WHATSAPP_APP_SECRET');
    if (!appId || !secret) throw new ServiceUnavailableException('La conexión de WhatsApp no está configurada en este entorno');
    let res: Response;
    try {
      const query = new URLSearchParams({ client_id: appId, client_secret: secret, code });
      res = await fetch(`${this.graph}/oauth/access_token?${query.toString()}`, { signal: AbortSignal.timeout(15_000) });
    } catch (e) {
      this.logger.error(`WhatsApp (red) al canjear el código: ${describeError(e)}`);
      throw new BadGatewayException('No se pudo comunicar con Meta. Probá de nuevo en un momento.');
    }
    const json = (await res.json().catch(() => ({}))) as { access_token?: string; error?: { message?: string; code?: number } };
    if (!res.ok || !json.access_token) {
      this.logger.warn(`WhatsApp: no se pudo canjear el código de Embedded Signup → ${res.status} código ${json.error?.code ?? '?'}: ${json.error?.message ?? ''}`);
      throw new BadRequestException('La autorización de Meta venció o ya se usó. Volvé a tocar "Conectar" y completá el proceso sin demorar.');
    }
    return json.access_token;
  }

  /**
   * Registra el número en la Cloud API. El PIN de verificación en dos pasos se deriva del número con el secreto de la
   * app: es el mismo siempre (no hay que guardarlo) y nadie de afuera lo puede adivinar. Si falla (por ejemplo, el
   * número ya estaba registrado) no se corta la conexión: se avisa en el log.
   */
  private async registrarNumero(phoneNumberId: string, token: string): Promise<void> {
    try {
      await this.graphCall(`/${phoneNumberId}/register`, token, {
        method: 'POST',
        body: JSON.stringify({ messaging_product: 'whatsapp', pin: this.pinDelNumero(phoneNumberId) }),
      });
    } catch (e) {
      this.logger.warn(`No se pudo registrar el número ${phoneNumberId} (puede que ya esté registrado): ${describeError(e)}`);
    }
  }

  private pinDelNumero(phoneNumberId: string): string {
    const secret = this.config.get<string>('WHATSAPP_APP_SECRET') ?? '';
    const n = createHmac('sha256', secret).update(`pin:${phoneNumberId}`).digest().readUInt32BE(0) % 1_000_000;
    return String(n).padStart(6, '0');
  }

  private async guardarConexion(businessId: string, wabaId: string, phoneNumberId: string, displayPhone: string | null, token: string): Promise<void> {
    try {
      await this.prisma.$executeRaw`
        INSERT INTO whatsapp_connections (id, business_id, waba_id, phone_number_id, display_phone, access_token, status, created_at, updated_at)
        VALUES (
          ${randomUUID()}, ${businessId}, ${wabaId}, ${phoneNumberId}, ${displayPhone},
          encode(pgp_sym_encrypt(${token}, ${this.tokenKey}), 'base64'),
          'ACTIVE'::"WhatsappConnectionStatus", now(), now()
        )
        ON CONFLICT (business_id) DO UPDATE SET
          waba_id = EXCLUDED.waba_id,
          phone_number_id = EXCLUDED.phone_number_id,
          display_phone = EXCLUDED.display_phone,
          access_token = EXCLUDED.access_token,
          status = 'ACTIVE'::"WhatsappConnectionStatus",
          updated_at = now()`;
    } catch (e) {
      if (describeError(e).includes('phone_number_id')) {
        throw new ConflictException('Ese número de WhatsApp ya está conectado a otro negocio');
      }
      throw e;
    }
  }

  // Para recibir los mensajes de esa cuenta, la app tiene que estar suscripta a su WABA. Se intenta y se informa: no
  // se corta la conexión, que ya quedó guardada, pero el dueño tiene que saber si no va a recibir.
  private async suscribirApp(wabaId: string, token: string): Promise<boolean> {
    try {
      await this.graphCall(`/${wabaId}/subscribed_apps`, token, { method: 'POST', body: '{}' });
      return true;
    } catch (e) {
      this.logger.warn(`No se pudo suscribir la app al WABA ${wabaId}: ${describeError(e)}`);
      return false;
    }
  }

  async desconectar(businessId: string) {
    const c = await this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { id: true } });
    if (!c) throw new NotFoundException('No hay una conexión de WhatsApp para desconectar');
    // Se borra la credencial (no solo se marca): al desconectar dejamos de
    // guardar el token, como promete la política de privacidad.
    await this.prisma.whatsappConnection.update({ where: { businessId }, data: { status: 'DISCONNECTED', accessToken: '' } });
    return { connected: false as const };
  }

  private async credenciales(businessId: string): Promise<ConexionDescifrada | null> {
    const rows = await this.prisma.$queryRaw<ConexionDescifrada[]>`
      SELECT phone_number_id, waba_id, pgp_sym_decrypt(decode(access_token, 'base64'), ${this.tokenKey}) AS access_token
      FROM whatsapp_connections WHERE business_id = ${businessId} AND status = 'ACTIVE'::"WhatsappConnectionStatus"`;
    return rows[0] ?? null;
  }

  // ── Envío ──────────────────────────────────────────────────────────────────

  /**
   * Manda un texto por WhatsApp y devuelve el id del mensaje en Meta.
   * WhatsApp solo deja escribir libremente dentro de las 24 h posteriores al
   * último mensaje del cliente; pasado ese tiempo hace falta una plantilla
   * aprobada (todavía no soportadas): se rechaza antes de llamar a Meta.
   */
  async enviarTexto(businessId: string, conversationId: string, waId: string, texto: string): Promise<string> {
    return this.enviarCarga(businessId, conversationId, waId, { type: 'text', text: { body: texto, preview_url: false } });
  }

  /** Manda un mensaje interactivo (lista o botones). Mismas reglas de plazo que el texto. Devuelve el id del mensaje en Meta. */
  async enviarInteractivo(businessId: string, conversationId: string, waId: string, interactive: Record<string, unknown>): Promise<string> {
    return this.enviarCarga(businessId, conversationId, waId, { type: 'interactive', interactive });
  }

  /** Manda una imagen (de una dirección pública de nuestro almacenamiento), con un pie de foto opcional. Mismas reglas de plazo. */
  async enviarImagen(businessId: string, conversationId: string, waId: string, url: string, pieDeFoto?: string): Promise<string> {
    const caption = pieDeFoto?.trim();
    return this.enviarCarga(businessId, conversationId, waId, { type: 'image', image: { link: url, ...(caption ? { caption } : {}) } });
  }

  /**
   * Manda la foto de un producto del catálogo (la prepara en JPEG, porque WhatsApp no acepta WebP). Devuelve el id del
   * mensaje en Meta y la dirección con la que se guardó, o null si la foto no se pudo preparar.
   */
  async enviarFotoDeProducto(businessId: string, conversationId: string, waId: string, urlOrigen: string, pieDeFoto: string): Promise<{ externalId: string; url: string } | null> {
    const url = await this.medios?.prepararFotoDeProducto(businessId, urlOrigen);
    if (!url) return null;
    return { externalId: await this.enviarImagen(businessId, conversationId, waId, url, pieDeFoto), url };
  }

  /** La foto que el negocio manda desde el panel: validada, preparada y guardada. Devuelve su dirección pública. */
  async prepararFoto(businessId: string, archivo: Express.Multer.File | undefined): Promise<string> {
    if (!this.medios) throw new ServiceUnavailableException('Las imágenes no están disponibles en este entorno');
    return this.medios.prepararFotoDelPanel(businessId, archivo);
  }

  /**
   * Marca como leído el mensaje del cliente y le muestra "escribiendo…" (WhatsApp lo saca al llegar la respuesta, o a los
   * 25 segundos). `wamid` es el id en Meta del mensaje que se está contestando. Es un detalle: si falla, la respuesta sale igual.
   */
  async mostrarEscribiendo(businessId: string, wamid: string): Promise<void> {
    try {
      const cred = await this.credenciales(businessId);
      if (!cred) return;
      await this.graphCall(`/${cred.phone_number_id}/messages`, cred.access_token, {
        method: 'POST',
        body: JSON.stringify({ messaging_product: 'whatsapp', status: 'read', message_id: wamid, typing_indicator: { type: 'text' } }),
      });
    } catch (e) {
      this.logger.warn(`WhatsApp no mostró "escribiendo…": ${describeError(e)}`);
    }
  }

  /**
   * Le contesta a un número que no es un cliente (un número del dueño): sin chat en la bandeja, así que el plazo de 24 horas se
   * mide con `ultimaEntrada`, el último mensaje que ese número mandó.
   */
  async responderAlNumero(businessId: string, waId: string, texto: string, ultimaEntrada: Date | null): Promise<string> {
    if (!ultimaEntrada || Date.now() - ultimaEntrada.getTime() > VENTANA_MS) {
      throw new UnprocessableEntityException('Pasaron más de 24 horas desde el último mensaje de ese número. WhatsApp solo permite responder dentro de ese plazo.');
    }
    // El análisis de la página va con la tarjeta del link; en lo demás, un link no se despliega.
    return this.enviarSinChat(businessId, waId, { type: 'text', text: { body: texto, preview_url: texto.includes('/analisis/') } });
  }

  /** Un mensaje interactivo (botones o lista) a un número que no es un cliente. Mismas reglas de plazo que `responderAlNumero`. */
  async enviarInteractivoAlNumero(businessId: string, waId: string, interactive: Record<string, unknown>, ultimaEntrada: Date | null): Promise<string> {
    if (!ultimaEntrada || Date.now() - ultimaEntrada.getTime() > VENTANA_MS) {
      throw new UnprocessableEntityException('Pasaron más de 24 horas desde el último mensaje de ese número. WhatsApp solo permite responder dentro de ese plazo.');
    }
    return this.enviarSinChat(businessId, waId, { type: 'interactive', interactive });
  }

  /** Una imagen suelta (la que armó Orbi para publicar), para que el dueño la guarde o la reenvíe. `url` es pública: la baja Meta. */
  async enviarImagenAlNumero(businessId: string, waId: string, url: string, leyenda: string, ultimaEntrada: Date | null): Promise<string> {
    if (!ultimaEntrada || Date.now() - ultimaEntrada.getTime() > VENTANA_MS) {
      throw new UnprocessableEntityException('Pasaron más de 24 horas desde el último mensaje de ese número. WhatsApp solo permite responder dentro de ese plazo.');
    }
    return this.enviarSinChat(businessId, waId, { type: 'image', image: { link: url, ...(leyenda ? { caption: leyenda.slice(0, 1024) } : {}) } });
  }

  /**
   * Un archivo (la plantilla de productos, su Excel acomodado) a un número que no es un cliente. Se sube a Meta y se manda como
   * documento, con `leyenda` abajo. Mismas reglas de plazo que `responderAlNumero`.
   */
  async enviarDocumentoAlNumero(
    businessId: string,
    waId: string,
    archivo: { buffer: Buffer; nombre: string; mimetype: string },
    leyenda: string,
    ultimaEntrada: Date | null,
  ): Promise<string> {
    if (!ultimaEntrada || Date.now() - ultimaEntrada.getTime() > VENTANA_MS) {
      throw new UnprocessableEntityException('Pasaron más de 24 horas desde el último mensaje de ese número. WhatsApp solo permite responder dentro de ese plazo.');
    }
    const cred = await this.credenciales(businessId);
    if (!cred) throw new BadRequestException('WhatsApp no está conectado');
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', archivo.mimetype);
    form.append('file', new Blob([new Uint8Array(archivo.buffer)], { type: archivo.mimetype }), archivo.nombre);
    let res: Response;
    try {
      // Sin Content-Type a mano: fetch arma el multipart con su separador.
      res = await fetch(`${this.graph}/${cred.phone_number_id}/media`, { method: 'POST', headers: { Authorization: `Bearer ${cred.access_token}` }, body: form, signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      this.logger.error(`WhatsApp (red, subir archivo): ${describeError(e)}`);
      throw new BadGatewayException('No se pudo comunicar con WhatsApp. Probá de nuevo en un momento.');
    }
    const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string; code?: number } };
    if (!res.ok || !json.id) {
      const err = new GraphError(json.error?.message ?? `HTTP ${res.status}`, json.error?.code);
      this.logger.warn(`WhatsApp POST /media → ${res.status} código ${json.error?.code ?? '?'}: ${err.message}`);
      throw err;
    }
    return this.enviarSinChat(businessId, waId, { type: 'document', document: { id: json.id, filename: archivo.nombre, ...(leyenda ? { caption: leyenda.slice(0, 1024) } : {}) } });
  }

  /**
   * La foto que mandó el dueño: se baja de Meta y se guarda (la dirección de Meta vence). Null si no se pudo.
   * `canalId` es el negocio dueño del número que la recibió (con sus credenciales se baja): el de la tienda, o el de
   * Órbita si el dueño le escribió al número de la empresa. Se guarda siempre en la carpeta de la tienda (`tiendaId`),
   * que es donde la busca después el alta del producto.
   */
  async guardarFotoDelDueno(canalId: string, mediaId: string, tiendaId: string = canalId): Promise<string | null> {
    try {
      const cred = await this.credenciales(canalId);
      if (!cred || !this.medios) return null;
      const meta = await this.graphCall<{ url?: string }>(`/${mediaId}`, cred.access_token, { method: 'GET' });
      if (!meta.url) return null;
      return await this.medios.guardarImagenDeMeta(tiendaId, meta.url, cred.access_token);
    } catch (e) {
      this.logger.warn(`No se pudo bajar la foto del dueño ${mediaId}: ${describeError(e)}`);
      return null;
    }
  }

  /** Un documento que mandó el dueño (el Excel para importar), en memoria. Null si no se pudo o pesa más de `maxBytes`. */
  async bajarDocumentoDelDueno(canalId: string, mediaId: string, maxBytes: number): Promise<Buffer | null> {
    try {
      const cred = await this.credenciales(canalId);
      if (!cred || !this.medios) return null;
      const meta = await this.graphCall<{ url?: string; file_size?: number }>(`/${mediaId}`, cred.access_token, { method: 'GET' });
      if (!meta.url || (meta.file_size ?? 0) > maxBytes) return null;
      return await this.medios.bajarDeMeta(meta.url, cred.access_token, maxBytes);
    } catch (e) {
      this.logger.warn(`No se pudo bajar el documento del dueño ${mediaId}: ${describeError(e)}`);
      return null;
    }
  }

  /**
   * Un audio que mandó un cliente, en memoria, para transcribirlo. Primero se mira el tamaño que informa Meta, así un
   * audio largo no se baja. `largo` si se pasa de `maxBytes`; null si no se pudo.
   */
  async bajarAudio(businessId: string, mediaId: string, maxBytes: number): Promise<{ bytes: Buffer; mime: string } | 'largo' | null> {
    try {
      const cred = await this.credenciales(businessId);
      if (!cred || !this.medios) return null;
      const meta = await this.graphCall<{ url?: string; file_size?: number; mime_type?: string }>(`/${mediaId}`, cred.access_token, { method: 'GET' });
      if ((meta.file_size ?? 0) > maxBytes) return 'largo';
      if (!meta.url) return null;
      const bytes = await this.medios.bajarDeMeta(meta.url, cred.access_token, maxBytes);
      return bytes ? { bytes, mime: meta.mime_type ?? 'audio/ogg' } : null;
    } catch (e) {
      this.logger.warn(`No se pudo bajar el audio ${mediaId}: ${describeError(e)}`);
      return null;
    }
  }

  private async enviarCarga(businessId: string, conversationId: string, waId: string, carga: Record<string, unknown>): Promise<string> {
    const ultimo = await this.prisma.message.findFirst({
      where: { conversationId, channel: 'WHATSAPP', sender: 'CUSTOMER' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (!ultimo || Date.now() - ultimo.createdAt.getTime() > VENTANA_MS) {
      throw new UnprocessableEntityException(
        'Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp solo permite responder dentro de ese plazo.',
      );
    }

    return this.enviarSinChat(businessId, waId, carga);
  }

  /** El envío a Meta: credenciales, el reintento con el número argentino sin el 9 y los errores. El plazo de 24 h lo controla quien llama. */
  private async enviarSinChat(businessId: string, waId: string, carga: Record<string, unknown>): Promise<string> {
    const cred = await this.credenciales(businessId);
    if (!cred) throw new BadRequestException('WhatsApp no está conectado');

    const enviar = (to: string) =>
      this.graphCall<{ messages?: { id: string }[] }>(`/${cred.phone_number_id}/messages`, cred.access_token, {
        method: 'POST',
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          ...carga,
        }),
      });

    let res: { messages?: { id: string }[] };
    try {
      res = await enviar(waId);
    } catch (e) {
      // Un token vencido no se arregla reintentando: se le dice al dueño qué hacer (un 409 llega al panel con su mensaje).
      if (e instanceof GraphError && e.code === ERR_TOKEN_INVALIDO) {
        throw new ConflictException('La conexión con WhatsApp venció o fue revocada. Volvé a conectar tu cuenta: tres puntitos de la lista de chats → Administrar la cuenta conectada.');
      }
      const sin9 = /^549(\d{10})$/.exec(waId);
      if (sin9 && e instanceof GraphError && e.code === ERR_DESTINATARIO_NO_PERMITIDO) res = await enviar(`54${sin9[1]}`);
      else throw e;
    }
    const id = res.messages?.[0]?.id;
    if (!id) throw new BadGatewayException('WhatsApp no confirmó el envío');
    return id;
  }

  // ── Plantillas (mensajes fuera de las 24 h) ──────────────────────────────

  /** La plantilla de recordatorio del módulo en la cuenta conectada, o null si todavía no se creó (o no hay cuenta). */
  async estadoPlantillaRecordatorio(businessId: string, modulo: ReservaModulo): Promise<EstadoPlantilla | null> {
    const comun = await this.estadoPlantilla(businessId, nombreRecordatorio(modulo));
    if (!tieneRecordatorioConBotones(modulo)) return comun;
    // Con botones (Turnos): la que se usa es esa apenas Meta la aprueba; mientras la revisa, sigue la de antes si estaba.
    const conBotones = await this.estadoPlantilla(businessId, nombreRecordatorioConBotones(modulo));
    if (conBotones?.estado === 'APPROVED' || !comun) return conBotones ?? comun;
    return comun.estado === 'APPROVED' ? comun : (conBotones ?? comun);
  }

  /** Cómo va una plantilla (por nombre) en la cuenta conectada del negocio, o null si todavía no se creó (o no hay cuenta). */
  async estadoPlantilla(businessId: string, nombre: string): Promise<EstadoPlantilla | null> {
    const c = await this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { wabaId: true, status: true } });
    if (!c || c.status !== 'ACTIVE') return null;
    const p = await this.prisma.whatsappPlantilla.findUnique({
      where: { businessId_wabaId_nombre: { businessId, wabaId: c.wabaId, nombre } },
      select: { estado: true, motivo: true },
    });
    return p ?? null;
  }

  /**
   * Crea en la cuenta de WhatsApp del negocio la plantilla de recordatorio del módulo, si todavía no está, y devuelve
   * cómo va. Meta la revisa (suele tardar minutos): el disparo de cada 5 minutos pregunta hasta que la aprueba o la
   * rechaza (revisarPlantillasPendientes). Si Meta ya la tenía (la creó antes otra conexión de la misma cuenta), se
   * toma esa.
   */
  async asegurarPlantillaRecordatorio(businessId: string, modulo: ReservaModulo): Promise<EstadoPlantilla> {
    // Primero si hay conexión (sin descifrar nada): sin cuenta, la respuesta es la misma en cualquier entorno.
    const conexion = await this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { status: true } });
    if (conexion?.status !== 'ACTIVE') throw new BadRequestException('Conectá tu WhatsApp Business primero.');
    const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { subdomain: true } });
    if (!negocio) throw new NotFoundException('Negocio no encontrado');
    if (!tieneRecordatorioConBotones(modulo)) return this.asegurarPlantilla(businessId, plantillaRecordatorio(modulo, negocio.subdomain));
    const creada = await this.asegurarPlantilla(businessId, plantillaRecordatorioConBotones(modulo));
    return (await this.estadoPlantillaRecordatorio(businessId, modulo)) ?? creada;
  }

  /**
   * Crea una plantilla en la cuenta de WhatsApp del negocio si todavía no está (o si Meta la rechazó), y devuelve cómo
   * va. Misma revisión que la de recordatorio: el disparo de cada 5 minutos pregunta hasta que Meta decide.
   */
  async asegurarPlantilla(businessId: string, definicion: { name: string }): Promise<EstadoPlantilla> {
    const conexion = await this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { status: true } });
    const cred = conexion?.status === 'ACTIVE' ? await this.credenciales(businessId) : null;
    if (!cred) throw new BadRequestException('Conectá tu WhatsApp Business primero.');
    const nombre = definicion.name;
    const donde = { businessId_wabaId_nombre: { businessId, wabaId: cred.waba_id, nombre } };
    const ya = await this.prisma.whatsappPlantilla.findUnique({ where: donde, select: { estado: true, motivo: true } });
    if (ya && ya.estado !== 'REJECTED') return ya;

    let creada: { id?: string; status?: string };
    try {
      creada = await this.graphCall(`/${cred.waba_id}/message_templates`, cred.access_token, { method: 'POST', body: JSON.stringify(definicion) });
    } catch (e) {
      // Ya existía en la cuenta (otra conexión anterior la creó): se busca por nombre.
      const existente = await this.plantillaPorNombre(cred.waba_id, cred.access_token, nombre).catch(() => null);
      if (!existente) throw e;
      creada = existente;
    }
    const estado = creada.status ?? 'PENDING';
    const fila = { metaId: creada.id ?? null, estado, motivo: null, idioma: IDIOMA, revisadaEn: new Date() };
    await this.prisma.whatsappPlantilla.upsert({ where: donde, create: { businessId, wabaId: cred.waba_id, nombre, ...fila }, update: fila });
    // Si ya estaba rechazada y se volvió a pedir igual, no es una novedad.
    if (estado === 'REJECTED' && !ya) await this.avisarQueLaRechazaron(businessId, nombre, null);
    return { estado, motivo: null };
  }

  // ── Formularios (WhatsApp Flows) ───────────────────────────────────────────

  /**
   * Le registra al número del negocio la clave pública de los formularios (la misma para todos: la privada está en Secret
   * Manager). WhatsApp cifra con ella lo que manda a nuestro endpoint. Hay que volver a hacerlo si el número se registra
   * de nuevo. Devuelve el id de la cuenta (WABA) de la conexión.
   */
  async registrarClavePublicaDeFlows(businessId: string, pem: string): Promise<string> {
    const cred = await this.credenciales(businessId);
    if (!cred) throw new BadRequestException('WhatsApp no está conectado');
    await this.graphCall(`/${cred.phone_number_id}/whatsapp_business_encryption`, cred.access_token, { method: 'POST', body: JSON.stringify({ business_public_key: pem }) });
    return cred.waba_id;
  }

  /** Crea y publica un formulario en la cuenta del negocio. Devuelve su id y, si Meta no lo publicó, por qué. */
  async crearFlow(businessId: string, def: { name: string; categories: string[]; flow_json: string; endpoint_uri: string }): Promise<{ id: string | null; wabaId: string; errores: string[] }> {
    const cred = await this.credenciales(businessId);
    if (!cred) throw new BadRequestException('WhatsApp no está conectado');
    const r = await this.graphCall<{ id?: string; success?: boolean; validation_errors?: { error?: string; message?: string }[] }>(
      `/${cred.waba_id}/flows`, cred.access_token, { method: 'POST', body: JSON.stringify({ ...def, publish: true }) },
    );
    return { id: r.id ?? null, wabaId: cred.waba_id, errores: (r.validation_errors ?? []).map((e) => e.message ?? e.error ?? 'error').slice(0, 5) };
  }

  /** La cuenta (WABA) de la conexión activa del negocio, sin descifrar nada; null si no está conectado. */
  async cuentaConectada(businessId: string): Promise<string | null> {
    const c = await this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { wabaId: true, status: true } });
    return c?.status === 'ACTIVE' ? c.wabaId : null;
  }

  private async plantillaPorNombre(wabaId: string, token: string, nombre: string): Promise<{ id?: string; status?: string; rejected_reason?: string } | null> {
    const r = await this.graphCall<{ data?: { id?: string; name?: string; status?: string; rejected_reason?: string; language?: string }[] }>(
      `/${wabaId}/message_templates?name=${encodeURIComponent(nombre)}&fields=id,name,status,rejected_reason,language`, token, { method: 'GET' });
    return r.data?.find((p) => p.name === nombre && (!p.language || p.language === IDIOMA)) ?? null;
  }

  /**
   * Pregunta a Meta cómo van las plantillas que todavía están en revisión (de todos los negocios: lo llama el disparo
   * de cada 5 minutos). Así no hace falta suscribir el webhook de plantillas en el panel de Meta. Si una falla, sigue.
   */
  async revisarPlantillasPendientes(ahora = new Date()): Promise<{ revisadas: number; cambiaron: number }> {
    const pendientes = await this.prisma.whatsappPlantilla.findMany({
      where: { estado: { in: [...EN_REVISION] } },
      select: { id: true, businessId: true, wabaId: true, nombre: true, metaId: true, estado: true },
      take: 50,
    });
    let cambiaron = 0;
    for (const p of pendientes) {
      try {
        const r = await this.revisarConMeta(p, ahora);
        if (r && r.estado !== p.estado) cambiaron++;
      } catch (e) {
        this.logger.warn(`Plantilla de WhatsApp ${p.nombre} (${p.businessId}): no se pudo revisar — ${describeError(e)}`);
      }
    }
    return { revisadas: pendientes.length, cambiaron };
  }

  /**
   * Le pregunta a Meta, en el momento, cómo va una plantilla que sigue en revisión (para un «ver si ya la aprobó»: sin
   * esto, la pantalla solo veía lo que dejó la última revisión de cada 5 minutos). Si no está en revisión, la deja igual.
   */
  async revisarPlantillaAhora(businessId: string, nombre: string): Promise<EstadoPlantilla | null> {
    const c = await this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { wabaId: true, status: true } });
    if (!c || c.status !== 'ACTIVE') return null;
    const p = await this.prisma.whatsappPlantilla.findUnique({
      where: { businessId_wabaId_nombre: { businessId, wabaId: c.wabaId, nombre } },
      select: { id: true, businessId: true, wabaId: true, nombre: true, metaId: true, estado: true, motivo: true },
    });
    if (!p) return null;
    if (!EN_REVISION.includes(p.estado)) return { estado: p.estado, motivo: p.motivo };
    return (await this.revisarConMeta(p, new Date())) ?? { estado: p.estado, motivo: p.motivo };
  }

  private async revisarConMeta(
    p: { id: string; businessId: string; wabaId: string; nombre: string; metaId: string | null; estado: string },
    ahora: Date,
  ): Promise<EstadoPlantilla | null> {
    const cred = await this.credenciales(p.businessId);
    // Desconectó, o conectó otra cuenta: esta plantilla ya no se usa.
    if (!cred || cred.waba_id !== p.wabaId) return null;
    const meta = p.metaId
      ? await this.graphCall<{ status?: string; rejected_reason?: string }>(`/${p.metaId}?fields=status,rejected_reason`, cred.access_token, { method: 'GET' })
      : await this.plantillaPorNombre(p.wabaId, cred.access_token, p.nombre);
    const estado = meta?.status ?? p.estado;
    const motivo = meta?.rejected_reason && meta.rejected_reason !== 'NONE' ? meta.rejected_reason.slice(0, 300) : null;
    await this.prisma.whatsappPlantilla.update({ where: { id: p.id }, data: { estado, motivo, revisadaEn: ahora } });
    if (estado === 'REJECTED' && p.estado !== 'REJECTED') await this.avisarQueLaRechazaron(p.businessId, p.nombre, motivo);
    return { estado, motivo };
  }

  /** Al teléfono del equipo, si la plantilla es de la cuenta de Órbita. Nunca tira. */
  private async avisarQueLaRechazaron(businessId: string, nombre: string, motivo: string | null): Promise<void> {
    await this.equipo?.avisar(async () =>
      (await negocioDeLaEmpresa(this.prisma, this.config)) === businessId ? avisoDePlantillaRechazada(nombre, motivo) : null,
    );
  }

  /** Cómo califica Meta al número conectado: GREEN, YELLOW, RED o UNKNOWN. La captación se frena si baja. */
  async calidadDelNumero(businessId: string): Promise<string | null> {
    const cred = await this.credenciales(businessId);
    if (!cred) return null;
    const r = await this.graphCall<{ quality_rating?: string }>(`/${cred.phone_number_id}?fields=quality_rating`, cred.access_token, { method: 'GET' });
    return r.quality_rating ?? null;
  }

  /**
   * Manda un mensaje con una plantilla aprobada a un número (549…). No mira la ventana de 24 h: es para lo que la
   * plantilla permite (un recordatorio). Devuelve el id del mensaje en Meta; si Meta lo rechaza, tira el error.
   */
  async enviarPlantilla(businessId: string, numero: string, nombre: string, componentes: unknown[]): Promise<string> {
    const cred = await this.credenciales(businessId);
    if (!cred) throw new BadRequestException('WhatsApp no está conectado');
    const enviar = (to: string) => this.graphCall<{ messages?: { id: string }[] }>(`/${cred.phone_number_id}/messages`, cred.access_token, {
      method: 'POST',
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'template', template: { name: nombre, language: { code: IDIOMA }, components: componentes } }),
    });
    let res: { messages?: { id: string }[] };
    try {
      res = await enviar(numero);
    } catch (e) {
      // Igual que en enviarCarga: un número de prueba que tiene en su lista el 54… sin el 9.
      const sin9 = /^549(\d{10})$/.exec(numero);
      if (sin9 && e instanceof GraphError && e.code === ERR_DESTINATARIO_NO_PERMITIDO) res = await enviar(`54${sin9[1]}`);
      else throw e;
    }
    const id = res.messages?.[0]?.id;
    if (!id) throw new BadGatewayException('WhatsApp no confirmó el envío');
    await this.anotarPlantilla(businessId, numero, nombre, componentes, id);
    return id;
  }

  /**
   * Deja registro de una plantilla enviada, para verla en la bandeja del superadmin (no tiene chat, y con coexistencia
   * tampoco aparece en el celular). Nunca tira: el mensaje ya salió.
   */
  private async anotarPlantilla(businessId: string, waId: string, plantilla: string, componentes: unknown[], externalId: string): Promise<void> {
    try {
      const valores = (componentes as { type?: string; parameters?: { type?: string; text?: string }[] }[])
        .filter((c) => c?.type === 'body' || c?.type === 'header')
        .flatMap((c) => (c.parameters ?? []).map((p) => (p?.type === 'text' ? p.text ?? '' : '')))
        .filter(Boolean);
      await this.prisma.whatsappPlantillaEnviada.create({
        data: { businessId, waId: waId.replace(/\D/g, ''), plantilla, texto: valores.join(' · ').slice(0, 2000), externalId },
      });
    } catch (e) {
      this.logger.warn(`No se pudo anotar la plantilla ${plantilla} enviada: ${describeError(e)}`);
    }
  }

  // ── Llamadas a la Graph API ────────────────────────────────────────────────

  private async graphCall<T = unknown>(path: string, token: string, init: { method: string; body?: string }): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.graph}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      this.logger.error(`WhatsApp (red): ${describeError(e)}`);
      throw new BadGatewayException('No se pudo comunicar con WhatsApp. Probá de nuevo en un momento.');
    }
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } } & T;
    if (!res.ok) {
      const err = new GraphError(json.error?.message ?? `HTTP ${res.status}`, json.error?.code);
      this.logger.warn(`WhatsApp ${init.method} ${path.split('?')[0]} → ${res.status} código ${json.error?.code ?? '?'}: ${err.message}`);
      throw err;
    }
    return json;
  }
}
