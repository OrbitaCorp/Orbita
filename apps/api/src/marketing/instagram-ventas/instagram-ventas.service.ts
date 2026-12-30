import { cuentaInstagramDe, filtroDeCuentaInstagram } from '../../instagram/cuenta-instagram';
import { Inject, Injectable, Logger, OnModuleInit, Optional, UnprocessableEntityException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type MarketingInstagramBot } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { leerModulosAlta } from '../../onboarding/modulos-alta';
import { MailService } from '../../mail/mail.service';
import { NotificacionesEquipoService } from '../../notificaciones-app/notificaciones-equipo.service';
import { SubscriptionsService } from '../../subscriptions/subscriptions.service';
import { InstagramService } from '../../instagram/instagram.service';
import { InstagramComentariosService } from '../../instagram/instagram-comentarios.service';
import { InstagramRuteoService, type AtencionAlternativa, type ComentarioNuevo } from '../../instagram/instagram-ruteo.service';
import { recortarABytes } from '../../instagram/instagram-bot.service';
import { LLM_ADAPTER_BOT, type LlmAdapter, type LlmMessage } from '../../orbi/llm/llm-adapter.interface';
import type { MensajeDeCliente } from '../../orbi/atencion/estado';
import { dormir, partirEnBloques, pausaDeEscritura } from '../../orbi/atencion/bloques';
import { describeError } from '../../common/utils/describe-error.util';
import { escaparHtml } from '../../common/utils/html';
import {
  BIENVENIDA, GRACIAS_AL_DERIVAR, MENU, OFRECE_DEMO, PLAZO_DERIVADO_MS, SALUDO, vuelveTrasElEquipo, ULTIMOS_DEL_BOT_AL_DERIVAR, derivacionDe, textosAlDerivar, type Derivacion, esPedidoDeInfo, esSaludo, esSi, OPCION, OPCIONES, PALABRAS_CLAVE_POR_DEFECTO, PREGUNTAS_FRECUENTES,
  RESPUESTAS_PUBLICAS_POR_DEFECTO, SALUDO_COMENTARIO_POR_DEFECTO, TITULO_OPCION, enlacesDe, normalizar, promptDeVentas,
  respuestaDe, tienePalabraClave, type Opcion, type Precios, type Tarjeta,
} from './contenido';
import { MOTIVO_ESCRIBIO_EL_EQUIPO, MOTIVO_PIDIO_PERSONA, MOTIVO_PROPUESTA, MOTIVO_SIN_RESPUESTA } from '../motivos-de-charla';
import { avisoAlPasarla, avisoDeQueVolvio, avisoSinCupo, enNuestrasManos, leerCharla } from '../whatsapp-ventas/aviso-al-telefono';
import { avisarInteresado } from '../whatsapp-ventas/interesado';
import type { GuardarBotDeVentasDto } from './dto/guardar-bot-de-ventas.dto';

// El bot de ventas de Órbita en Instagram: contesta los mensajes y los comentarios de la cuenta de la EMPRESA para
// llevar a la persona a crear su cuenta. Es un bot armado (botones y tarjetas, contenido.ts) y, para las preguntas
// sueltas, la IA con lo que dice la web de Órbita y nada más; ante la duda deriva al equipo.
//
// Reglas que no se negocian:
// - Solo la cuenta de la empresa (MARKETING_NEGOCIO). Las tiendas siguen con Orbi.
// - Nada inventado: precios de la API, textos de la web.
// - Si alguien del equipo escribe en la charla (desde el super panel o desde la app), el bot se calla ahí hasta que lo
//   reactiven a mano. Lo mismo cuando la persona pide hablar con alguien.
// - Instagram deja contestar solo dentro de las 24 h del último mensaje de la persona y UN mensaje privado por
//   comentario: el bot nunca escribe por su cuenta fuera de eso.

const NEGOCIO_POR_DEFECTO = 'negocio';
const MAX_BYTES = 1000;
/** Tope de respuestas con IA por charla en 24 h: después, solo botones. */
const IA_POR_CHARLA = 20;
/** Tope de respuestas con IA de la cuenta en 24 h. */
const IA_POR_DIA = 800;
const ESPERA_IA_MS = 20_000;
const DIA_MS = 86_400_000;

export { MOTIVO_ESCRIBIO_EL_EQUIPO, MOTIVO_PIDIO_PERSONA, MOTIVO_PROPUESTA, MOTIVO_SIN_RESPUESTA };
export const MOTIVO_AL_DERIVAR: Record<Derivacion, string> = { NO_SABE: MOTIVO_SIN_RESPUESTA, PROPUESTA: MOTIVO_PROPUESTA };

export type EstadoMeta = { preguntasFrecuentes: string; suscripcion: string; al: string };

@Injectable()
export class InstagramVentasService implements AtencionAlternativa, OnModuleInit {
  private readonly logger = new Logger(InstagramVentasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly instagram: InstagramService,
    private readonly comentarios: InstagramComentariosService,
    private readonly ruteo: InstagramRuteoService,
    private readonly suscripciones: SubscriptionsService,
    @Inject(LLM_ADAPTER_BOT) private readonly llm: Pick<LlmAdapter, 'streamChat'>,
    @Optional() private readonly mail?: MailService,
    // El teléfono del equipo de Órbita: "quiere hablar con una persona" también llega ahí, como en WhatsApp.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
  ) {}

  onModuleInit() {
    this.ruteo.registrar(this);
  }

  // ── Negocio de la empresa y configuración ─────────────────────────────────

  async negocioId(): Promise<string | null> {
    const subdominio = this.config.get<string>('MARKETING_NEGOCIO')?.trim().toLowerCase() || NEGOCIO_POR_DEFECTO;
    const n = await this.prisma.business.findFirst({ where: { subdomain: subdominio, deletedAt: null }, select: { id: true } });
    return n?.id ?? null;
  }

  private leer(businessId: string) {
    return this.prisma.marketingInstagramBot.findUnique({ where: { businessId } });
  }

  async atiende(businessId: string): Promise<boolean> {
    const cfg = await this.prisma.marketingInstagramBot.findUnique({ where: { businessId }, select: { activo: true, cuenta: true } });
    if (!cfg?.activo || !cfg.cuenta) return false;
    // Doble seguro: aunque una fila quedara en otro negocio, solo atiende la cuenta de la empresa.
    if ((await this.negocioId()) !== businessId) return false;
    // Solo la cuenta de Instagram con la que se prendió: si el negocio conectó otra, esa la atiende Orbi como a
    // cualquier dueño (prendido o apagado según su configuración), no el bot que vende Órbita.
    return cfg.cuenta === (await cuentaInstagramDe(this.prisma, businessId));
  }

  /** Lo que muestra el super panel. Sin fila todavía, los valores por defecto (apagado). */
  async estado() {
    const businessId = await this.negocioId();
    if (!businessId) return null;
    const cfg = await this.leer(businessId);
    const recientes = await this.prisma.marketingInstagramComentario.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, usuario: true, texto: true, privado: true, publico: true, error: true, createdAt: true },
    });
    const desde = new Date(Date.now() - 7 * DIA_MS);
    const [derivadas, respuestas] = await Promise.all([
      this.prisma.conversation.count({ where: { businessId, botEstado: 'DERIVADO', ...(await filtroDeCuentaInstagram(this.prisma, businessId)), messages: { some: { channel: 'INSTAGRAM' } } } }),
      this.prisma.message.count({ where: { channel: 'INSTAGRAM', viaOrbi: true, createdAt: { gte: desde }, conversation: { businessId } } }),
    ]);
    const conexion = await this.prisma.instagramConnection.findUnique({ where: { businessId }, select: { igUserId: true, username: true } });
    return {
      activo: cfg?.activo ?? false,
      // Prendido con otra cuenta de Instagram: no contesta en la conectada hasta volver a guardarlo.
      prendidoConOtraCuenta: !!cfg?.activo && !!conexion && cfg.cuenta !== conexion.igUserId,
      cuentaConectada: conexion?.username ?? null,
      usarIa: cfg?.usarIa ?? true,
      responderComentarios: cfg?.responderComentarios ?? true,
      todosLosComentarios: cfg?.todosLosComentarios ?? false,
      palabrasClave: cfg?.palabrasClave.length ? cfg.palabrasClave : PALABRAS_CLAVE_POR_DEFECTO,
      respuestasPublicas: cfg ? cfg.respuestasPublicas : RESPUESTAS_PUBLICAS_POR_DEFECTO,
      saludoComentario: cfg?.saludoComentario ?? SALUDO_COMENTARIO_POR_DEFECTO,
      correosAviso: cfg?.correosAviso ?? [],
      estadoMeta: (cfg?.estadoMeta as EstadoMeta | null) ?? null,
      comentariosRecientes: recientes,
      resumen: { charlasEsperandoAlEquipo: derivadas, respuestasUltimos7Dias: respuestas },
    };
  }

  async guardar(adminId: string, dto: GuardarBotDeVentasDto) {
    const businessId = await this.negocioId();
    if (!businessId) throw new UnprocessableEntityException('No se encontró el negocio de la empresa');
    const limpiar = (xs: string[] | undefined) => [...new Set((xs ?? []).map((x) => x.trim()).filter(Boolean))];
    const data = {
      activo: dto.activo,
      usarIa: dto.usarIa,
      responderComentarios: dto.responderComentarios,
      todosLosComentarios: dto.todosLosComentarios,
      palabrasClave: limpiar(dto.palabrasClave).map((p) => p.toLowerCase()),
      respuestasPublicas: limpiar(dto.respuestasPublicas),
      saludoComentario: dto.saludoComentario?.trim() || null,
      correosAviso: limpiar(dto.correosAviso).map((c) => c.toLowerCase()),
      // Prenderlo (o guardarlo prendido) lo deja atendiendo la cuenta conectada en este momento.
      ...(dto.activo ? { cuenta: await cuentaInstagramDe(this.prisma, businessId) } : {}),
    };
    const antes = await this.leer(businessId);
    await this.prisma.marketingInstagramBot.upsert({ where: { businessId }, create: { businessId, ...data }, update: data });

    // Prenderlo (o guardarlo prendido) deja lista la cuenta: preguntas frecuentes y avisos de botones y comentarios.
    // Apagarlo saca las preguntas frecuentes. Ninguna de las dos cosas puede impedir guardar: se informa el resultado.
    if (dto.activo || antes?.activo) {
      const estadoMeta = await this.prepararCuenta(businessId, dto.activo);
      await this.prisma.marketingInstagramBot.update({ where: { businessId }, data: { estadoMeta } });
    }
    await this.prisma.platformAdminLog
      .create({ data: { adminId, action: 'instagram_bot_ventas', targetType: 'marketing_instagram', targetId: businessId, details: { activo: dto.activo } } })
      .catch(() => undefined);
    return this.estado();
  }

  private async prepararCuenta(businessId: string, activo: boolean): Promise<EstadoMeta> {
    const resultado = async (f: () => Promise<void>) => {
      try {
        await f();
        return 'ok';
      } catch (e) {
        return describeError(e).slice(0, 300);
      }
    };
    const preguntasFrecuentes = await resultado(() =>
      this.instagram.configurarPreguntasFrecuentes(businessId, activo ? PREGUNTAS_FRECUENTES.map((p) => ({ pregunta: p.pregunta, payload: p.opcion })) : null),
    );
    const suscripcion = activo ? await resultado(() => this.instagram.suscribirCampos(businessId, ['messages', 'messaging_postbacks', 'comments'])) : 'ok';
    return { preguntasFrecuentes, suscripcion, al: new Date().toISOString() };
  }

  /** Reactivar el bot en una charla que estaba en manos del equipo. */
  async reactivar(conversationId: string) {
    const businessId = await this.negocioId();
    if (!businessId) throw new UnprocessableEntityException('No se encontró el negocio de la empresa');
    await this.prisma.conversation.updateMany({
      where: { id: conversationId, businessId },
      data: { botEstado: 'DEFAULT', botMotivo: null, botCambiadoAt: new Date() },
    });
    return { ok: true };
  }

  async pausarPorPersona(businessId: string, conversationId: string): Promise<void> {
    if (!(await this.atiende(businessId))) return;
    await this.prisma.conversation.updateMany({
      where: { id: conversationId, businessId, botEstado: { in: ['DEFAULT', 'ON'] } },
      data: { botEstado: 'PAUSADO', botMotivo: MOTIVO_ESCRIBIO_EL_EQUIPO, botCambiadoAt: new Date() },
    });
  }

  // ── Mensajes directos ─────────────────────────────────────────────────────

  async atender(mensajes: MensajeDeCliente[]): Promise<void> {
    for (const m of mensajes) {
      try {
        await this.atenderUno(m);
      } catch (e) {
        this.logger.error(`No se pudo contestar en ${m.conversationId}: ${describeError(e)}`);
      }
      // Si la charla ya la tiene el equipo, que se entere de que volvió a escribir. Nunca tira.
      await this.equipo?.avisar(async () => {
        const charla = await leerCharla(this.prisma, 'Instagram', m);
        return charla && enNuestrasManos(charla) ? avisoDeQueVolvio(m.messageId, charla) : null;
      });
      // Y si preguntó el precio o quiere crear su tienda, también. Con la charla en manos del equipo no sale: alcanza con lo de arriba.
      if (this.equipo) await avisarInteresado(this.prisma, this.equipo, 'Instagram', m);
    }
  }

  private async atenderUno(m: MensajeDeCliente): Promise<void> {
    const cfg = await this.leer(m.businessId);
    if (!cfg?.activo) return;
    const conv = await this.prisma.conversation.findFirst({ where: { id: m.conversationId, businessId: m.businessId }, select: { botEstado: true } });
    if (!conv) return;
    // El equipo ya la atendió y la persona vuelve a escribir mucho después: es otra consulta y la toma el bot.
    // Lo último nuestro se lee una sola vez y lo usa también atenderDerivada.
    const ultimo = conv.botEstado === 'DERIVADO' || conv.botEstado === 'PAUSADO' ? await this.ultimoNuestro(m) : null;
    if (vuelveTrasElEquipo(ultimo)) {
      await this.prisma.conversation.updateMany({
        where: { id: m.conversationId, businessId: m.businessId, botEstado: conv.botEstado },
        data: { botEstado: 'DEFAULT', botMotivo: null, botCambiadoAt: new Date() },
      });
      conv.botEstado = 'DEFAULT';
    }
    if (conv.botEstado === 'DERIVADO' && !(await this.atenderDerivada(m, cfg, ultimo))) return;
    if (conv.botEstado === 'PAUSADO' || conv.botEstado === 'OFF') return;

    const opcion = opcionDe(m) ?? (await this.aceptoLaDemo(m));
    if (opcion) return this.responderOpcion(m, cfg, opcion);
    // Fotos, audios y archivos no los lee: los ve el equipo en la bandeja.
    if (!m.esTexto || !m.texto) return;
    // Un saludo no es una pregunta: va la bienvenida con el menú, sin gastar IA (y sin que el modelo, con un historial
    // de derivaciones, lo tome como algo que no sabe responder).
    if (esSaludo(m.texto)) return this.enviarBloques(m, [SALUDO, BIENVENIDA], MENU);
    // "Hola, necesito info": la presentación corta, que termina ofreciendo la demo, en vez de todo de una.
    if (esPedidoDeInfo(m.texto)) return this.responderOpcion(m, cfg, OPCION.COMO);

    if (cfg.usarIa && (await this.quedaIa(m.businessId, m.conversationId))) {
      // Mientras la IA piensa, la persona ve "escribiendo…".
      await this.instagram.mostrarEscribiendo(m.businessId, m.destinatario);
      const respuesta = await this.preguntarIa(m);
      const derivacion = respuesta ? derivacionDe(respuesta) : null;
      if (derivacion) return this.derivar(m, cfg, MOTIVO_AL_DERIVAR[derivacion], textosAlDerivar(derivacion, (await this.ultimoNuestro(m))?.createdAt));
      // Si la IA falló o no dijo nada, "no la sé" sería mentira: va el menú.
      if (!respuesta) return this.enviarBloques(m, [BIENVENIDA], MENU, { primeroYa: true });
      return this.enviarBloques(m, partirEnBloques(respuesta), MENU, { primeroYa: true });
    }
    return this.enviarBloques(m, [BIENVENIDA], MENU);
  }

  /** Contestó que sí a la pregunta de la demo (lo último que dijo el bot): le llega la demo. */
  private async aceptoLaDemo(m: MensajeDeCliente): Promise<Opcion | null> {
    if (!m.esTexto || !m.texto || !esSi(m.texto)) return null;
    const ultimo = await this.ultimoNuestro(m);
    return ultimo?.viaOrbi && ultimo.text.trim().endsWith(OFRECE_DEMO) ? OPCION.DEMO : null;
  }

  /** Lo último que se le mandó en esta charla (el bot o alguien del equipo). */
  private ultimoNuestro(m: MensajeDeCliente) {
    return this.prisma.message.findFirst({
      where: { conversationId: m.conversationId, conversation: { businessId: m.businessId }, sender: 'STORE' },
      orderBy: { createdAt: 'desc' },
      select: { viaOrbi: true, text: true, createdAt: true },
    });
  }

  private async responderOpcion(m: MensajeDeCliente, cfg: MarketingInstagramBot, opcion: Opcion): Promise<void> {
    const r = respuestaDe(opcion, this.enlaces(), await this.precios());
    if (r.derivar) return this.derivar(m, cfg, MOTIVO_PIDIO_PERSONA, r.piezas.flatMap((p) => ('texto' in p ? [p.texto] : [])));
    for (let i = 0; i < r.piezas.length; i++) {
      const pieza = r.piezas[i];
      const ultima = i === r.piezas.length - 1;
      await this.escribirUnRato(m, 'texto' in pieza ? pieza.texto : '');
      if ('tarjetas' in pieza) await this.enviarTarjetas(m, pieza.tarjetas);
      else await this.enviarTexto(m, pieza.texto, ultima ? r.siguientes : []);
    }
  }

  /**
   * Manda varios mensajes cortos, uno detrás de otro, con el "escribiendo…" antes de cada uno: se lee como una persona y
   * no como un bloque de texto. Los botones van en el último. `primeroYa`: el primero sale sin esperar (la IA ya tardó).
   */
  private async enviarBloques(m: MensajeDeCliente, textos: string[], siguientes: Opcion[], o: { primeroYa?: boolean } = {}): Promise<void> {
    for (let i = 0; i < textos.length; i++) {
      if (i > 0 || !o.primeroYa) await this.escribirUnRato(m, textos[i]);
      await this.enviarTexto(m, textos[i], i === textos.length - 1 ? siguientes : []);
    }
  }

  private async escribirUnRato(m: MensajeDeCliente, texto: string): Promise<void> {
    await this.instagram.mostrarEscribiendo(m.businessId, m.destinatario);
    await dormir(pausaDeEscritura(texto || 'tarjetas', this.config));
  }

  private async derivar(m: MensajeDeCliente, cfg: MarketingInstagramBot, motivo: string, textos: string[]): Promise<void> {
    await this.enviarBloques(m, textos, []);
    await this.prisma.conversation.updateMany({
      where: { id: m.conversationId, businessId: m.businessId },
      data: { botEstado: 'DERIVADO', botMotivo: motivo, botCambiadoAt: new Date(), isUnread: true },
    });
    await this.equipo?.avisar(async () => {
      const cliente = await this.prisma.customer.findFirst({ where: { id: m.customerId, businessId: m.businessId }, select: { firstName: true } });
      return avisoAlPasarla({ id: m.conversationId, canal: 'Instagram', nombre: cliente?.firstName ?? null }, motivo, m.texto);
    });
    await this.avisarAlEquipo(cfg, m, motivo);
  }

  /**
   * Una charla derivada que el equipo todavía no contestó. Devuelve true si el bot tiene que volver a atenderla.
   *
   * - Si ya contestó alguien del equipo, la charla es suya: el bot no dice nada.
   * - Si lo último del bot fue la pregunta de "¿qué vendés?" (o el aviso de que no sabía), hace menos de
   *   PLAZO_DERIVADO_MS, y la persona contesta algo que no es un saludo: agradece UNA vez y le pasa al equipo lo que contó.
   * - Si sigue contando más dentro de ese plazo, se calla (el equipo ya lo lee en la bandeja).
   * - Si saluda, o si pasó el plazo, lo nuevo ya no es la respuesta a esa pregunta: el bot vuelve a atender como
   *   siempre. El equipo ya tiene el aviso y la charla sigue sin leer en la bandeja.
   */
  private async atenderDerivada(m: MensajeDeCliente, cfg: MarketingInstagramBot, ultimo: Awaited<ReturnType<typeof this.ultimoNuestro>>): Promise<boolean> {
    if (!ultimo?.viaOrbi) return false;
    const reciente = !!ultimo.createdAt && Date.now() - new Date(ultimo.createdAt).getTime() < PLAZO_DERIVADO_MS;
    const saludo = !!m.texto && esSaludo(m.texto);
    if (reciente && !saludo) {
      if (!m.esTexto || !m.texto) return false;
      if (!ULTIMOS_DEL_BOT_AL_DERIVAR.includes(ultimo.text)) return false;
      await this.enviarTexto(m, GRACIAS_AL_DERIVAR, []);
      await this.avisarAlEquipo(cfg, m, 'Contó más sobre lo que necesita.');
      return false;
    }
    await this.prisma.conversation.updateMany({
      where: { id: m.conversationId, businessId: m.businessId, botEstado: 'DERIVADO' },
      data: { botEstado: 'DEFAULT', botMotivo: null, botCambiadoAt: new Date() },
    });
    return true;
  }

  private async avisarAlEquipo(cfg: MarketingInstagramBot, m: MensajeDeCliente, motivo: string): Promise<void> {
    if (!this.mail || cfg.correosAviso.length === 0) return;
    const cliente = await this.prisma.customer.findFirst({ where: { id: m.customerId, businessId: m.businessId }, select: { firstName: true } });
    const nombre = cliente?.firstName ?? 'Alguien';
    const sitio = (this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site').replace(/\/+$/, '');
    const html = `<p>${escaparHtml(nombre)} escribió a la cuenta de Instagram de Órbita. ${escaparHtml(motivo)}</p>`
      + (m.texto ? `<p>Su último mensaje: «${escaparHtml(m.texto.slice(0, 500))}»</p>` : '')
      + `<p>Respondele desde <a href="${sitio}/superadmin?seccion=marketing">Superadmin → Marketing → Instagram → Mensajes</a>. Instagram deja contestar dentro de las 24 horas de su último mensaje.</p>`;
    for (const correo of cfg.correosAviso) {
      try {
        await this.mail.sendCustomEmail(correo, `Instagram: ${nombre} quiere hablar con alguien`, html);
      } catch (e) {
        this.logger.warn(`No se pudo avisar a ${correo}: ${describeError(e)}`);
      }
    }
  }

  // ── Comentarios ───────────────────────────────────────────────────────────

  async atenderComentarios(comentarios: ComentarioNuevo[]): Promise<void> {
    for (const c of comentarios) {
      try {
        await this.atenderComentario(c);
      } catch (e) {
        this.logger.error(`No se pudo atender el comentario ${c.commentId}: ${describeError(e)}`);
      }
    }
  }

  private async atenderComentario(c: ComentarioNuevo): Promise<void> {
    if (!(await this.atiende(c.businessId))) return;
    const cfg = await this.leer(c.businessId);
    if (!cfg?.responderComentarios) return;
    const palabras = cfg.palabrasClave.length ? cfg.palabrasClave : PALABRAS_CLAVE_POR_DEFECTO;
    if (!cfg.todosLosComentarios && !tienePalabraClave(c.texto, palabras)) return;

    // Un solo mensaje privado por comentario: si Meta reintenta el aviso, el segundo choca con el commentId único.
    let filaId: string;
    try {
      const fila = await this.prisma.marketingInstagramComentario.create({
        data: { businessId: c.businessId, commentId: c.commentId, mediaId: c.mediaId, usuario: c.autorUsuario, texto: c.texto.slice(0, 500) },
        select: { id: true },
      });
      filaId = fila.id;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return;
      throw e;
    }

    const errores: string[] = [];
    let privado = false;
    let publico = false;
    const saludo = recortarABytes(cfg.saludoComentario?.trim() || SALUDO_COMENTARIO_POR_DEFECTO, MAX_BYTES);
    try {
      const r = await this.instagram.responderComentarioPorPrivado(c.businessId, c.commentId, saludo, MENU.map((o) => ({ titulo: TITULO_OPCION[o], payload: o })));
      privado = true;
      // Se guarda en la charla con esa persona, para que el equipo lo vea en la bandeja.
      const conversationId = await this.instagram.asegurarConversacion(c.businessId, r.destinatario ?? c.autorId, c.autorUsuario);
      if (conversationId) {
        await this.prisma.message.create({
          data: { conversationId, sender: 'STORE', text: saludo, channel: 'INSTAGRAM', externalId: r.messageId, viaOrbi: true, deliveryStatus: 'sent' },
        });
      }
    } catch (e) {
      errores.push(`Mensaje privado: ${describeError(e)}`);
    }

    if (cfg.respuestasPublicas.length > 0) {
      const frase = cfg.respuestasPublicas[Math.floor(Math.random() * cfg.respuestasPublicas.length)];
      try {
        await this.comentarios.responder(c.businessId, c.commentId, frase);
        publico = true;
      } catch (e) {
        errores.push(`Respuesta pública: ${describeError(e)}`);
      }
    }

    await this.prisma.marketingInstagramComentario.update({
      where: { id: filaId },
      data: { privado, publico, error: errores.length ? errores.join(' · ').slice(0, 500) : null },
    });
  }

  // ── Envío ─────────────────────────────────────────────────────────────────

  private async enviarTexto(m: MensajeDeCliente, texto: string, siguientes: Opcion[]): Promise<void> {
    const t = recortarABytes(texto, MAX_BYTES);
    let externalId: string;
    if (siguientes.length > 0) {
      const opciones = siguientes.map((o) => ({ titulo: TITULO_OPCION[o], payload: o }));
      try {
        externalId = await this.instagram.enviarConRespuestasRapidas(m.businessId, m.conversationId, m.destinatario, t, opciones);
      } catch (e) {
        if (e instanceof UnprocessableEntityException || e instanceof ConflictException) throw e;
        this.logger.warn(`Instagram no aceptó los botones en ${m.conversationId}; va solo el texto: ${describeError(e)}`);
        externalId = await this.instagram.enviarTexto(m.businessId, m.conversationId, m.destinatario, t);
      }
    } else {
      externalId = await this.instagram.enviarTexto(m.businessId, m.conversationId, m.destinatario, t);
    }
    await this.guardarEnviado(m, t, externalId);
  }

  /** Las tarjetas son un extra: si Instagram las rechaza, el texto de al lado ya trae los enlaces. */
  private async enviarTarjetas(m: MensajeDeCliente, tarjetas: Tarjeta[]): Promise<void> {
    try {
      const externalId = await this.instagram.enviarTarjetas(m.businessId, m.conversationId, m.destinatario, tarjetas.map((t) => ({
        titulo: t.titulo,
        subtitulo: t.subtitulo,
        imagen: t.imagen,
        botones: t.botones.map((b) => (b.url ? { titulo: b.titulo, url: b.url } : { titulo: b.titulo, payload: b.opcion as string })),
      })));
      await this.guardarEnviado(m, `[Tarjetas] ${tarjetas.map((t) => t.titulo).join(' · ')}`, externalId);
    } catch (e) {
      if (e instanceof UnprocessableEntityException || e instanceof ConflictException) throw e;
      this.logger.warn(`Instagram no aceptó las tarjetas en ${m.conversationId}: ${describeError(e)}`);
    }
  }

  private async guardarEnviado(m: MensajeDeCliente, texto: string, externalId: string): Promise<void> {
    await this.prisma.message.create({
      data: { conversationId: m.conversationId, sender: 'STORE', text: texto, channel: 'INSTAGRAM', externalId, viaOrbi: true, deliveryStatus: 'sent' },
    });
    await this.prisma.conversation.updateMany({ where: { id: m.conversationId, businessId: m.businessId }, data: { updatedAt: new Date() } });
  }

  // ── IA ────────────────────────────────────────────────────────────────────

  private async quedaIa(businessId: string, conversationId: string): Promise<boolean> {
    const desde = new Date(Date.now() - DIA_MS);
    const [enLaCharla, enElDia] = await Promise.all([
      this.prisma.message.count({ where: { conversationId, conversation: { businessId }, viaOrbi: true, createdAt: { gte: desde } } }),
      this.prisma.message.count({ where: { channel: 'INSTAGRAM', viaOrbi: true, createdAt: { gte: desde }, conversation: { businessId } } }),
    ]);
    if (enElDia >= IA_POR_DIA) await this.equipo?.avisar(avisoSinCupo('Instagram', IA_POR_DIA));
    return enLaCharla < IA_POR_CHARLA && enElDia < IA_POR_DIA;
  }

  /** La respuesta de la IA (o la marca para pasarlo al equipo: ver derivacionDe), o null si falló o no dijo nada. */
  private async preguntarIa(m: MensajeDeCliente): Promise<string | null> {
    const previos = await this.prisma.message.findMany({
      where: { conversationId: m.conversationId, conversation: { businessId: m.businessId }, channel: 'INSTAGRAM' },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { sender: true, text: true },
    });
    const historial: LlmMessage[] = previos
      .reverse()
      .filter((x) => !x.text.startsWith('[Tarjetas]'))
      .map((x) => ({ role: x.sender === 'CUSTOMER' ? 'user' : 'assistant', content: x.text }));
    if (historial.length === 0 || historial[historial.length - 1].role !== 'user') historial.push({ role: 'user', content: m.texto ?? '' });

    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), ESPERA_IA_MS);
    let texto = '';
    try {
      // Con Traslados abierto en el superadmin (el mismo interruptor del alta web), también lo explica.
      const traslados = await leerModulosAlta(this.prisma).then((x) => x.traslados, () => false);
      const sistema = promptDeVentas(this.enlaces(), await this.precios(), 'Instagram', undefined, null, traslados);
      for await (const ev of this.llm.streamChat({ messages: [{ role: 'system', content: sistema }, ...historial], signal: corte.signal })) {
        if (ev.type === 'text') texto += ev.chunk;
      }
    } catch (e) {
      this.logger.warn(`La IA no respondió en ${m.conversationId}: ${describeError(e)}`);
      return null;
    } finally {
      clearTimeout(reloj);
    }
    const limpio = texto.replace(/\*+/g, '').trim();
    return limpio || null;
  }

  // ── Datos de Órbita ───────────────────────────────────────────────────────

  private enlaces() {
    return enlacesDe(this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site');
  }

  /** Los mismos precios que la página de planes (lista y promo vigente). */
  private async precios(): Promise<Precios> {
    const o = await this.suscripciones.ofertaPublica();
    return {
      base: o.list.base,
      avanzado: o.list.avanzado,
      campania: o.campaign ? { base: o.campaign.priceBase, avanzado: o.campaign.priceAdvanced, meses: o.campaign.months } : null,
    };
  }
}

/**
 * La opción que eligió: un botón, una tarjeta o una pregunta frecuente (vienen con su payload) o, desde la computadora
 * (donde no se ven los botones), el nombre de la opción escrito tal cual.
 */
export function opcionDe(m: Pick<MensajeDeCliente, 'opcionId' | 'texto'>): Opcion | null {
  if (m.opcionId && OPCIONES.includes(m.opcionId)) return m.opcionId as Opcion;
  const t = normalizar(m.texto ?? '').replace(/[¿?¡!.]/g, '').trim();
  if (!t) return null;
  const escritas: Record<string, Opcion> = {
    'como funciona': OPCION.COMO,
    'que es orbita': OPCION.COMO,
    precios: OPCION.PRECIOS,
    precio: OPCION.PRECIOS,
    'cuanto cuesta': OPCION.PRECIOS,
    'ver la demo': OPCION.DEMO,
    demo: OPCION.DEMO,
    'la demo': OPCION.DEMO,
    'quiero ver una demo': OPCION.DEMO,
    'empezar ahora': OPCION.EMPEZAR,
    empezar: OPCION.EMPEZAR,
    'hablar con alguien': OPCION.PERSONA,
    'quiero hablar con alguien': OPCION.PERSONA,
    'hablar con una persona': OPCION.PERSONA,
    'consulta humana': OPCION.PERSONA,
    'atencion humana': OPCION.PERSONA,
    'soporte humano': OPCION.PERSONA,
    'hablar con un humano': OPCION.PERSONA,
  };
  return escritas[t] ?? null;
}
