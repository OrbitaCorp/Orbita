import { ForbiddenException, Inject, Injectable, Logger, OnModuleInit, Optional, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MarketingWhatsappBot, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../../mail/mail.service';
import { SubscriptionsService } from '../../subscriptions/subscriptions.service';
import { WhatsappService, variantesWaId } from '../../whatsapp/whatsapp.service';
import { WhatsappRuteoService, type AtencionDeLaEmpresa } from '../../whatsapp/whatsapp-ruteo.service';
import { WhatsappAsistenteDelDuenoService } from '../../whatsapp/whatsapp-dueno-asistente';
import { LLM_ADAPTER_BOT, type LlmAdapter, type LlmMessage } from '../../orbi/llm/llm-adapter.interface';
import { vueltaDeTools } from '../../orbi/turno/vuelta';
import type { MensajeEntrante } from '../../orbi/atencion/estado';
import { dormir, partirEnBloques, pausaDeEscritura } from '../../orbi/atencion/bloques';
import { describeError } from '../../common/utils/describe-error.util';
import { escaparHtml } from '../../common/utils/html';
import {
  BIENVENIDA, BIENVENIDA_CON_TURNOS, GRACIAS_AL_DERIVAR, MENU, OFRECE_DEMO, OPCION, PLAZO_DERIVADO_MS, PLAZO_EQUIPO_MS, SALUDO, vuelveTrasElEquipo, TITULO_OPCION, ULTIMOS_DEL_BOT_AL_DERIVAR, derivacionDe, esMarcaAutomatica, esMarcaDeCierre, sabeQueTieneTienda, textosAlDerivar, tiendaPropiaEn,
  DIAS_PRUEBA, enlacesDe, esPedidoDeInfo, esSaludo, esSi, promptDeVentas, respuestaDe, type Opcion, type Precios,
} from '../instagram-ventas/contenido';
import { MOTIVO_AL_DERIVAR, opcionDe } from '../instagram-ventas/instagram-ventas.service';
import { MOTIVO_ESCRIBIO_EL_EQUIPO, MOTIVO_OTRO_RUBRO, MOTIVO_PAUSA_MANUAL, MOTIVO_PIDIO_PERSONA, MOTIVO_TURISMO_CON_TIENDA } from '../motivos-de-charla';
import { DatosInternos, HERRAMIENTAS_DE_SOCIOS, promptDeSocios } from './datos-internos';
import type { GuardarWhatsappVentasDto } from './dto/guardar-whatsapp-ventas.dto';
import { AltaWhatsappService, BOTON as BOTON_DEL_ALTA, esPedidoDeAlta, esPedidoDeAltaDeTurnos, type CanalDeAlta } from './alta/alta-whatsapp.service';
import { MuestraWhatsappService, type SituacionDeLaMuestra } from './muestra/muestra-whatsapp.service';
import { BOTONES_OFERTA, RETOMA_LA_MUESTRA, fotosDelMensaje } from './muestra/muestra';
import { MAX_BYTES_AUDIO } from '../../whatsapp/whatsapp-bot.service';
import { TranscripcionService } from '../../orbi/llm/transcripcion.service';
import { MARCA_NOTA_DE_VOZ } from '../../orbi/atencion/prompt';
import { leerModulosAlta } from '../../onboarding/modulos-alta';
import type { PreciosTurnos } from '../../subscriptions/planes-turnos';
import { CaptacionService } from '../captacion/captacion.service';
import { StorefrontService } from '../../storefront/storefront.service';
import { NotificacionesEquipoService } from '../../notificaciones-app/notificaciones-equipo.service';
import { citar } from '../../notificaciones-app/avisos-del-equipo';
import { avisoAlPasarla, avisoDeQueEscribio, avisoDeQueVolvio, avisoSinCupo, enNuestrasManos, leerCharla } from './aviso-al-telefono';
import { avisarInteresado } from './interesado';
import {
  DESPEDIDA_NO, DESPEDIDA_NO_PUEDE, esDespedida, esNuestraDespedida, seDespide, DESPEDIDA_PENSARLO, DESPEDIDA_PENSARLO_SIN_IG, INSTAGRAM, aLaWeb, esExplicativa, quiereProbar, esBotonDeCaptacion, QUIERO_PROBAR, QUIERO_MI_TIENDA, VER_DEMO, VER_TIENDA_REAL, OFRECE_ARMARLA, bloquesDeLaDemo, bloquesDeTiendaReal, RESPUESTA_A_LA_BAJA, bloquesDeRespuesta, esElUltimoBloque, esOfertaDeTienda, esUnNo, loVaAPensar, preguntaElPrecio,
  SI_ARMALA, TENGO_UNA_DUDA, esBotonDelCierre,
} from '../captacion/mensajes';
import { BOTON_NO_PAGAR, BOTON_PAGAR, esBotonDePago } from './alta/pago';
import { SABE_DE_TURISMO, TURISMO_CON_TIENDA, fechaCorta, otroRubro as textosDeOtroRubro } from './alta/textos';
import { OTROS_RUBROS, clasificacionPorPalabras, elEquipoDiceTurismo, esMarcaDeTurismo, mencionaTurismo, otroRubroDeMarca, otroRubroMencionado, vendeProductos, type OtroRubro } from './alta/rubros';
import { PEDIDO_AL_ACTIVAR, diceArmar, DUDA, LIMITE_CIERRE_MS, LIMITE_MS, PEDIDO_A_LA_IA, PIDE_LA_DUDA, SILENCIO_EJEMPLO_MS, SILENCIO_MS, cerroLaCharla, cierreDelEjemplo, esHoraDeRetomar, leerDeLaIa, pendienteDe, textoConTiendaPropia, textoParaRetomar, tocaRetomar, tocaSeguirLosPasos } from './seguimiento';
import {
  NOMBRE_AVISO_TIENDA_POR_WHATSAPP, NOMBRE_PAGAR_PLAN, NOMBRE_PRUEBA_VENCIDA, NOMBRE_PRUEBA_VENCIDA_TRASLADOS, mensajeAvisoTiendaPorWhatsapp, mensajePruebaVencida, numeroWhatsApp,
  plantillaAvisoTiendaPorWhatsapp, plantillaPruebaVencida,
} from '../../whatsapp/plantillas';
import { SOLO_TIENDAS } from '../../platform/modulos-negocio';
import { diaYHoraArgentina } from '../../common/utils/hora-argentina';

// Orbi en el WhatsApp de la EMPRESA (Superadmin → Marketing → WhatsApp). El número sigue en la app WhatsApp Business
// del celular (coexistencia): lo que el equipo escribe desde ahí llega como "eco" y calla al bot en esa charla.
//
// - A los clientes les contesta igual que el bot de ventas de Instagram (mismos textos, contenido.ts): menú, precios,
//   demo y, para las preguntas sueltas, la IA con lo que dice la web. Ante la duda deriva al equipo y avisa por correo.
// - Si escribe un SOCIO (su número está en la lista del super panel), le contesta con los datos internos de Órbita
//   (datos-internos.ts): métricas, negocios, suscripciones y charlas del bot. Solo lectura.
//
// - Si está prendido "Crear tiendas por WhatsApp" (altaActiva), cualquiera puede crear su tienda en la charla
//   (alta/alta-whatsapp.service.ts, docs/producto/ALTA-POR-WHATSAPP.md): el bot suma "Crear mi tienda" al menú.
//
// La coexistencia no manda a la API los mensajes de grupos (aunque el número esté en uno): por eso los socios le
// escriben por privado.

const NEGOCIO_POR_DEFECTO = 'negocio';
/** WhatsApp acepta hasta 4096 caracteres por mensaje: se corta antes, en un salto de línea. */
const MAX_TEXTO = 3500;
const IA_POR_CHARLA = 20;
const IA_POR_DIA = 800;
/** Preguntas de un socio por día (cada una puede ser varias consultas a la base y al modelo). */
const PREGUNTAS_DE_SOCIO_POR_DIA = 150;
const VUELTAS_MAX_SOCIOS = 6;
const ESPERA_IA_MS = 20_000;
const ESPERA_SOCIOS_MS = 50_000;
const DIA_MS = 86_400_000;
/** Las charlas que ya se retomaron quedan en cron_runs con este nombre y el id de la charla: una sola vez cada una. */
export const JOB_RETOMAR = 'whatsapp-retomar-charla';
export const JOB_PRIMEROS_PASOS = 'whatsapp-primeros-pasos';
const RETOMAR_POR_CORRIDA = 5;
export { MOTIVO_OTRO_RUBRO, MOTIVO_PAUSA_MANUAL, MOTIVO_TURISMO_CON_TIENDA };

export type BotEstadoCharla = 'DEFAULT' | 'ON' | 'OFF' | 'PAUSADO' | 'DERIVADO';

/**
 * Qué pasó al volver a activar a Orbi en una charla. `si`: ya le escribió para seguir. `nada`: no había nada pendiente, contesta
 * cuando escriba. `fuera_de_plazo`: pasaron las 24 h en que WhatsApp deja escribir. `fallo`: quedó activo, pero no se pudo escribir.
 */
export type RetomoAlActivar = 'si' | 'nada' | 'fuera_de_plazo' | 'fallo';

/** Clave para unificar un mismo celular argentino en la bandeja (con o sin el 9 tras el 54). */
function claveNumero(waId: string): string {
  const d = soloDigitos(waId);
  const ar = /^549?(\d{10})$/.exec(d);
  return ar ? `549${ar[1]}` : d;
}

/** Una charla en la lista de la bandeja: el número, quién es (si se sabe), estado de la IA y el último mensaje. */
export interface ResumenDeCharla {
  waId: string;
  nombre: string | null;
  /** La tienda, si es un dueño que la maneja por acá. */
  tienda: string | null;
  ultimo: string;
  fecha: string;
  deNosotros: boolean;
  botEstado: BotEstadoCharla;
  botMotivo: string | null;
  esSocio: boolean;
  /** La conversación, si la hay: con esto un aviso del teléfono abre la charla sin llevar el número en la dirección. */
  conversacionId?: string;
}

export interface MensajeDeBandeja {
  id: string;
  fecha: string;
  deNosotros: boolean;
  texto: string;
  /** chat: clientes, altas y socios. dueno: un dueño manejando su tienda. plantilla: la mandó la API (reporte, aviso). */
  origen: 'chat' | 'dueno' | 'plantilla';
  estado?: string | null;
  error?: string | null;
  plantilla?: string;
  tienda?: string;
  porOrbi?: boolean;
}

export type Socio = { nombre: string; numero: string };

/** Los dígitos de un número, como los manda WhatsApp (sin +, espacios ni guiones). */
export function soloDigitos(numero: string): string {
  return numero.replace(/\D/g, '');
}

/**
 * ¿Es el mismo teléfono? Se comparan los últimos 10 dígitos: en Argentina WhatsApp manda 549 + característica + número,
 * y en el super panel se puede cargar con o sin el 54, el 9 o el 15.
 */
export function mismoNumero(a: string, b: string): boolean {
  const x = soloDigitos(a);
  const y = soloDigitos(b);
  if (x.length < 8 || y.length < 8) return false;
  return x.slice(-10) === y.slice(-10);
}

export function sociosDe(valor: unknown): Socio[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((s) => {
    const o = s as Partial<Socio> | null;
    const numero = typeof o?.numero === 'string' ? soloDigitos(o.numero) : '';
    if (numero.length < 8) return [];
    return [{ nombre: typeof o?.nombre === 'string' ? o.nombre.trim().slice(0, 60) : '', numero }];
  });
}

/** Corta un texto largo en mensajes de WhatsApp, en saltos de línea. */
export function partirParaWhatsapp(texto: string, max = MAX_TEXTO): string[] {
  const partes: string[] = [];
  let resto = texto.trim();
  while (resto.length > max) {
    let corte = resto.lastIndexOf('\n', max);
    if (corte < max / 2) corte = resto.lastIndexOf(' ', max);
    if (corte < max / 2) corte = max;
    partes.push(resto.slice(0, corte).trim());
    resto = resto.slice(corte).trim();
  }
  if (resto) partes.push(resto);
  return partes;
}

/** Algo que escribió la persona: una foto, un audio o un archivo quedan como «[Imagen]», «[Audio]»… (whatsapp.service.ts). */
const esTextoSuyo = (x: { text: string }): boolean => !!x.text.trim() && !/^\[[^\]]{3,20}\]$/.test(x.text.trim());

/** Con qué termina un mensaje de Orbi que ofrece armar la tienda: un «sí» a eso es que la quiere. */
const OFRECE_ARMAR = /(armo la de ustedes|armamos ahora|la armamos|arrancamos)\?\s*$/i;

/** ¿Lo último que dijo, sin Orbi, es que quiere crear su tienda? `ofrecio`: lo último que le había dicho Orbi. */
export function quedoEnArmarla(textos: string[], ofrecio: string): boolean {
  const pide = (t: string, i: number) =>
    esBotonDelCierre(t, SI_ARMALA) || [QUIERO_PROBAR, QUIERO_MI_TIENDA].some((b) => esBotonDeCaptacion(t, b as typeof QUIERO_PROBAR)) ||
    opcionDe({ texto: t }) === OPCION.EMPEZAR || (esPedidoDeAlta(t) && !esUnNo(t)) || (i === 0 && esSi(t) && OFRECE_ARMAR.test(ofrecio.trim()));
  const desde = textos.findIndex(pide);
  return desde >= 0 && !textos.slice(desde + 1).some((t) => esUnNo(t) || loVaAPensar(t));
}

@Injectable()
export class WhatsappVentasService implements AtencionDeLaEmpresa, OnModuleInit {
  private readonly logger = new Logger(WhatsappVentasService.name);
  /**
   * Lo que se supo de un mensaje al atenderlo y no queda en la base, para el aviso al teléfono (avisarQueEscribieron).
   * `no_es_consulta`: pidió la baja o lo mandó un contestador automático. `atendido`: Orbi lo tomó y contesta después.
   */
  private readonly notas = new WeakMap<MensajeEntrante, 'no_es_consulta' | 'atendido'>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsappService,
    private readonly ruteo: WhatsappRuteoService,
    private readonly suscripciones: SubscriptionsService,
    @Inject(LLM_ADAPTER_BOT) private readonly llm: Pick<LlmAdapter, 'streamChat'>,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly alta?: AltaWhatsappService,
    @Optional() private readonly captacion?: CaptacionService,
    @Optional() private readonly tiendas?: StorefrontService,
    // El teléfono del equipo de Órbita (la app es del equipo): "pidió hablar con una persona" también llega ahí.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
    @Optional() private readonly muestras?: MuestraWhatsappService,
    @Optional() private readonly transcripcion?: TranscripcionService,
    @Optional() private readonly asistenteDelDueno?: WhatsappAsistenteDelDuenoService,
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
    return this.prisma.marketingWhatsappBot.findUnique({ where: { businessId } });
  }

  private async numeroConectado(businessId: string): Promise<string | null> {
    const c = await this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { status: true, phoneNumberId: true } });
    return c?.status === 'ACTIVE' ? c.phoneNumberId : null;
  }

  /** ¿Atiende este mensaje? Solo en el negocio de la empresa y con el número con que se prendió. */
  async atiende(m: MensajeEntrante): Promise<boolean> {
    const cfg = await this.leer(m.businessId);
    if (!cfg || (!cfg.activo && !cfg.sociosActivo) || !cfg.numero) return false;
    // Doble seguro: aunque una fila quedara en otro negocio, solo atiende el de la empresa.
    if ((await this.negocioId()) !== m.businessId) return false;
    // Si el negocio conectó otro número, ese lo atiende Orbi como a cualquier tienda hasta que se vuelva a guardar.
    if (cfg.numero !== (await this.numeroConectado(m.businessId))) return false;
    if (cfg.sociosActivo && this.esSocio(cfg, m.waId)) return true;
    return cfg.activo;
  }

  /**
   * ¿Los dueños manejan su tienda escribiéndole a este número? Solo el de la empresa, con "Manejar la tienda por WhatsApp"
   * prendido y el número con que se guardó. Se pregunta por cada mensaje que llega a cualquier número: para una tienda es
   * una lectura por clave que no encuentra nada.
   */
  async duenosPorEsteNumero(businessId: string): Promise<boolean> {
    const cfg = await this.leer(businessId);
    if (!cfg?.duenosActivo || !cfg.numero) return false;
    if ((await this.negocioId()) !== businessId) return false;
    return cfg.numero === (await this.numeroConectado(businessId));
  }

  async numeroParaDuenos(): Promise<string | null> {
    const businessId = await this.negocioId();
    if (!businessId || !(await this.duenosPorEsteNumero(businessId))) return null;
    const c = await this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { displayPhone: true } });
    return c?.displayPhone ?? null;
  }

  /** Esté prendido o no el Orbi de socios: un socio nunca se vincula solo a una tienda por su celular. */
  async esSocioDeLaEmpresa(waId: string): Promise<boolean> {
    const businessId = await this.negocioId();
    const cfg = businessId ? await this.leer(businessId) : null;
    return !!cfg && !!this.esSocio(cfg, waId);
  }

  /** Pagar el plan, el acceso al panel o "Cómo cargo productos": lo resuelve el alta, también para quien ya maneja su tienda por acá. */
  async atajoDelDueno(tiendaId: string, waId: string, e: { texto?: string; opcionId?: string }): Promise<string[] | null> {
    const empresaId = this.alta ? await this.negocioId() : null;
    return this.alta && empresaId ? this.alta.atajoDelDueno(empresaId, tiendaId, waId, e) : null;
  }

  private esSocio(cfg: Pick<MarketingWhatsappBot, 'socios'>, waId: string): Socio | null {
    return sociosDe(cfg.socios).find((s) => mismoNumero(s.numero, waId)) ?? null;
  }

  /**
   * Cron de 5 minutos: a quien preguntó algo, Orbi le contestó y no escribió más, UN mensaje para retomar (seguimiento.ts).
   * Uno por charla, para siempre: queda anotado en cron_runs, y el unique evita el doble si dos corridas se pisan. Si dejó
   * el alta por la mitad, es el "¿seguimos?" con la pregunta donde quedó. Va de día, tras 4 h de silencio y dentro de las
   * 24 h de WhatsApp: texto común, sin plantilla ni costo. No le escribe a socios, a quien ya tiene su tienda, a quien
   * cerró la charla o pidió la baja, ni donde atiende el equipo.
   */
  async retomarCharlas(ahora = new Date()): Promise<{ enviados: number }> {
    if (!esHoraDeRetomar(ahora)) return { enviados: 0 };
    const businessId = await this.negocioId();
    const cfg = businessId ? await this.leer(businessId) : null;
    if (!businessId || !cfg?.activo || !cfg.numero || cfg.numero !== (await this.numeroConectado(businessId))) return { enviados: 0 };
    const desde = new Date(ahora.getTime() - LIMITE_MS);
    const charlas = await this.prisma.conversation.findMany({
      where: {
        businessId,
        botEstado: { in: ['DEFAULT', 'ON'] },
        messages: { some: { sender: 'CUSTOMER', channel: 'WHATSAPP', createdAt: { gte: desde } } },
      },
      orderBy: { updatedAt: 'asc' },
      take: 200,
      select: {
        id: true, customerId: true, customer: { select: { whatsappId: true } },
        messages: { where: { channel: 'WHATSAPP' }, orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, sender: true, text: true, viaOrbi: true, createdAt: true } },
      },
    });
    const ya = new Set(
      (await this.prisma.cronRun.findMany({ where: { job: JOB_RETOMAR, runKey: { in: charlas.map((c) => c.id) } }, select: { runKey: true } })).map((r) => r.runKey),
    );
    let enviados = 0;
    for (const c of charlas) {
      if (enviados >= RETOMAR_POR_CORRIDA) break;
      const waId = c.customer.whatsappId;
      const suyo = c.messages.find((x) => x.sender === 'CUSTOMER');
      // Con el silencio más corto: el de cada caso lo mira retomar().
      if (ya.has(c.id) || !waId || !suyo || !tocaRetomar(suyo.createdAt, c.messages[0].createdAt, ahora, SILENCIO_EJEMPLO_MS, LIMITE_CIERRE_MS)) continue;
      try {
        const m: MensajeEntrante = { businessId, conversationId: c.id, customerId: c.customerId, messageId: suyo.id, waId, esTexto: true, texto: suyo.text };
        if (await this.retomar(m, cfg, c.messages, ahora)) enviados++;
      } catch (e) {
        this.logger.warn(`No se pudo retomar la charla ${c.id}: ${describeError(e)}`);
      }
    }
    return { enviados };
  }

  /** Los mensajes de la muestra (fotos que faltan, qué les pareció, vence mañana), y apagar las vencidas. Lo corre el mismo cron. */
  async seguirMuestras(ahora = new Date()): Promise<{ enviados: number; vencidas: number }> {
    const nada = { enviados: 0, vencidas: 0 };
    const businessId = this.muestras ? await this.negocioId() : null;
    const cfg = businessId ? await this.leer(businessId) : null;
    if (!businessId || !cfg?.activo || !cfg.numero || cfg.numero !== (await this.numeroConectado(businessId))) return nada;
    return (await this.muestras?.seguir(businessId, { ...this.canalDeAlta(cfg), escribiendo: async () => undefined }, ahora)) ?? nada;
  }

  /** Sigue los primeros pasos con quien creó su tienda por WhatsApp y dejó de contestar: al día siguiente. Lo corre el mismo cron. */
  async seguirPrimerosPasos(ahora = new Date()): Promise<{ enviados: number }> {
    const businessId = this.asistenteDelDueno ? await this.negocioId() : null;
    if (!businessId || !this.asistenteDelDueno || !(await this.duenosPorEsteNumero(businessId))) return { enviados: 0 };
    return this.asistenteDelDueno.recordarPrimerosPasos(businessId, ahora, {
      desde: new Date(ahora.getTime() - LIMITE_MS),
      // Con una hora elegida, a esa hora aunque sea temprano.
      toca: ({ ultimaEntrada, recordarAt }) => (recordarAt ? ahora >= new Date(recordarAt) : tocaSeguirLosPasos(ultimaEntrada, ahora)),
      libre: async (waId) => !(await this.estaEnManosDelEquipo(businessId, waId)),
      reclamar: async (clave) => (await this.prisma.cronRun.createMany({ data: [{ job: JOB_PRIMEROS_PASOS, runKey: clave, finishedAt: new Date(), ok: true }], skipDuplicates: true })).count > 0,
    });
  }

  /** Retoma una charla si corresponde. `mensajes`: los últimos, del más nuevo al más viejo. Devuelve si le escribió. */
  private async retomar(m: MensajeEntrante, cfg: MarketingWhatsappBot, mensajes: { sender: string; text: string; viaOrbi: boolean; createdAt: Date }[], ahora: Date): Promise<boolean> {
    if (this.esSocio(cfg, m.waId) || cerroLaCharla(m.texto ?? '')) return false;
    // Pidió la baja, o el equipo lo marcó «No contactar» o «Descartado» en Superadmin → Leads.
    const fuera = { OR: [{ bajaAt: { not: null } }, { estado: { in: ['NO_CONTACTAR', 'DESCARTADO'] } }] };
    if (await this.prisma.marketingLead.findFirst({ where: { waId: { in: variantesWaId(m.waId) }, ...fuera }, select: { id: true } })) return false;
    const alta = cfg.altaActiva && this.alta ? this.alta : null;
    const quedo = alta ? await alta.comoQuedo(m) : { estado: null, alta: null };
    if (quedo.estado === 'no_molestar') return false;
    const respuestas = mensajes.slice(0, mensajes.findIndex((x) => x.sender === 'CUSTOMER'));
    // Lo último nuestro fue una despedida: dijo que no, con las palabras que sea.
    if (esNuestraDespedida(respuestas[0]?.text)) return false;
    const aMedias = quedo.estado === 'a_medias';
    if (!aMedias && (await this.muestras?.laSigue(m.businessId, m.waId))) return false;
    // Fuera del alta, solo si lo último lo contestó Orbi: si le escribió una persona del equipo, la sigue el equipo.
    if (!aMedias && (respuestas.length === 0 || respuestas.some((x) => !x.viaOrbi))) return false;

    const previo = alta ? await alta.turismoDe(m) : { es: false, descartado: true };
    const turismo = previo.es || (!previo.descartado && (this.marcadoTurismo(cfg, m.waId) || mensajes.some((x) => (x.sender === 'CUSTOMER' ? mencionaTurismo(x.text) : !x.viaOrbi && elEquipoDiceTurismo(x.text)))));
    const pendiente = pendienteDe(respuestas.map((x) => x.text), this.enlaces().demoTienda);
    const vioUnaTienda = !turismo && !aMedias && quedo.estado !== 'sin_empezar' && (pendiente === 'demo' || pendiente === 'real');
    // Solo el cierre de la demo y de la tienda real va a la hora; lo demás espera las 4 h de siempre.
    if (!vioUnaTienda && ahora.getTime() - mensajes[0].createdAt.getTime() < SILENCIO_MS) return false;
    // Pasadas las 24 h de WhatsApp solo sale el cierre, y con su plantilla aprobada (es paga).
    const suyo = mensajes.find((x) => x.sender === 'CUSTOMER');
    const fueraDeLas24 = !suyo || ahora.getTime() - suyo.createdAt.getTime() > LIMITE_MS;
    const pago = fueraDeLas24 && vioUnaTienda && (pendiente === 'demo' || pendiente === 'real') ? await this.captacion?.plantillaDelCierre(m.businessId, pendiente, m.waId) : null;
    if (fueraDeLas24 && !pago) return false;

    const { count } = await this.prisma.cronRun.createMany({ data: [{ job: JOB_RETOMAR, runKey: m.conversationId, finishedAt: new Date(), ok: true }], skipDuplicates: true });
    if (count === 0) return false;

    // Sin "escribiendo…": se marca sobre un mensaje de hace horas.
    const canal: CanalDeAlta = { ...this.canalDeAlta(cfg), escribiendo: async () => undefined, esTurismo: async () => turismo };
    if (aMedias && alta && quedo.alta) {
      await alta.recordar(quedo.alta, m, canal);
      return true;
    }
    const o = { turismo, dias: alta?.diasDePrueba ?? DIAS_PRUEBA };
    if (quedo.estado === 'sin_empezar') {
      await canal.botones(m, textoParaRetomar('empezar', o), [{ id: BOTON_DEL_ALTA.EMPEZAR, titulo: 'Empezar' }, { id: OPCION.PERSONA, titulo: TITULO_OPCION[OPCION.PERSONA] }]);
      return true;
    }
    if (pago) {
      const externalId = await this.whatsapp.enviarPlantilla(m.businessId, m.waId, pago.nombre, pago.componentes);
      await this.prisma.message.create({ data: { conversationId: m.conversationId, sender: 'STORE', text: pago.texto, channel: 'WHATSAPP', externalId, viaOrbi: true, deliveryStatus: 'sent' } });
      return true;
    }
    if (vioUnaTienda && (pendiente === 'demo' || pendiente === 'real')) {
      const lead = await this.prisma.marketingLead.findFirst({ where: { waId: { in: variantesWaId(m.waId) }, envioAt: { not: null } }, select: { negocio: true, subrubro: true } });
      const cierre = cierreDelEjemplo(pendiente, { negocio: lead?.negocio ?? null, subrubro: lead?.subrubro ?? null, dias: o.dias });
      await canal.botones(m, cierre, [{ id: OPCION.EMPEZAR, titulo: SI_ARMALA }, { id: DUDA, titulo: TENGO_UNA_DUDA }]);
      return true;
    }
    const conTienda = !turismo && (pendiente === 'consulta' || pendiente === 'ejemplo') && mensajes.some((x) => x.sender === 'CUSTOMER' && tiendaPropiaEn(x.text) !== undefined);
    // Se le ofreció la muestra y preguntó algo: se retoma con eso, no con «Crear mi tienda».
    const muestra = turismo ? null : ((await this.muestras?.situacion(m)) ?? null);
    let texto = muestra ? RETOMA_LA_MUESTRA : conTienda ? textoConTiendaPropia(o.dias) : textoParaRetomar(pendiente, o);
    if (pendiente === 'consulta' && cfg.usarIa && (await this.quedaIa(m.businessId, m.conversationId))) {
      const deIa = leerDeLaIa(await this.preguntarIa(m, alta ? { dias: alta.diasDePrueba } : undefined, turismo, PEDIDO_A_LA_IA, muestra));
      if (deIa === 'nada') return false;
      if (deIa !== 'fijo') texto = deIa.texto;
    }
    if (muestra) {
      await canal.botones(m, texto, BOTONES_OFERTA);
      return true;
    }
    // La demo es de una tienda: a alguien de turismo no se le ofrece.
    const opciones = !turismo && pendiente === 'demo' ? [OPCION.EMPEZAR, OPCION.PRECIOS, OPCION.PERSONA]
      : !turismo && !conTienda && pendiente === 'ejemplo' ? [OPCION.DEMO, OPCION.EMPEZAR, OPCION.PERSONA]
        : [OPCION.EMPEZAR, OPCION.PERSONA];
    await this.enviarTexto(m, texto, opciones, alta ? { [OPCION.EMPEZAR]: turismo ? 'Crear mi página' : 'Crear mi tienda' } : undefined);
    return true;
  }

  private marcadoTurismo(cfg: Pick<MarketingWhatsappBot, 'numerosTurismo'>, waId: string): boolean {
    return sociosDe(cfg.numerosTurismo).some((n) => mismoNumero(n.numero, waId));
  }

  /** ¿El equipo sabe que es de turismo o traslados? Su número está en la lista del super panel, o se lo dijeron en la charla. */
  private async elEquipoSabeQueEsTurismo(m: MensajeEntrante, cfg: MarketingWhatsappBot): Promise<boolean> {
    if (this.marcadoTurismo(cfg, m.waId)) return true;
    const delEquipo = await this.prisma.message.findMany({
      where: { conversationId: m.conversationId, conversation: { businessId: m.businessId }, sender: 'STORE', viaOrbi: false },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { text: true },
    });
    return delEquipo.some((x) => elEquipoDiceTurismo(x.text));
  }

  /**
   * Cron de 5 minutos: el día que se le terminan los días gratis a quien creó su tienda por WhatsApp, UN mensaje con
   * "Quiero pagar" y "No quiero pagar" (los avisos previos van por email). Va con plantilla porque casi siempre pasaron
   * más de 24 h desde su último mensaje. De día (9 a 21 h): si vence de noche, sale a la mañana siguiente. La plantilla
   * se pide a Meta apenas hay un número conectado, así está aprobada antes del primer vencimiento.
   */
  async avisarPruebasVencidas(ahora = new Date()): Promise<{ enviados: number; plantilla: string | null }> {
    const nada = { enviados: 0, plantilla: null };
    if (!this.alta) return nada;
    const businessId = await this.negocioId();
    const cfg = businessId ? await this.leer(businessId) : null;
    // Desde que Meta aprueba la de "Pagar ahora", a todos les llega esa el día antes (aviso-pago.service): esta no sale más.
    if (businessId && (await this.whatsapp.estadoPlantilla(businessId, NOMBRE_PAGAR_PLAN))?.estado === 'APPROVED') return nada;
    // Con el bot apagado nadie contestaría los botones.
    if (!businessId || !cfg?.activo || !cfg.numero || cfg.numero !== (await this.numeroConectado(businessId))) return nada;
    const plantilla = (await this.whatsapp.estadoPlantilla(businessId, NOMBRE_PRUEBA_VENCIDA)) ?? (await this.whatsapp.asegurarPlantilla(businessId, plantillaPruebaVencida([BOTON_PAGAR, BOTON_NO_PAGAR])));
    if (!(await this.whatsapp.estadoPlantilla(businessId, NOMBRE_PRUEBA_VENCIDA_TRASLADOS))) {
      await this.whatsapp.asegurarPlantilla(businessId, plantillaPruebaVencida([BOTON_PAGAR, BOTON_NO_PAGAR], true)).catch((e) => this.logger.warn(`Plantilla de prueba vencida de Traslados: ${describeError(e)}`));
    }
    const r = { enviados: 0, plantilla: plantilla.estado };
    const { hhmm } = diaYHoraArgentina(ahora);
    if (plantilla.estado !== 'APPROVED' || hhmm < '09:00' || hhmm >= '21:00') return r;

    const pendientes = await this.alta.pruebasPorAvisar(businessId, ahora);
    if (pendientes.length === 0) return r;
    // Si el dueño conectó ese mismo número a su tienda, el mensaje entraría a SU bandeja y le contestaría su propio Orbi.
    const conectados = (await this.prisma.whatsappConnection.findMany({ where: { status: 'ACTIVE' }, select: { displayPhone: true } })).map((c) => c.displayPhone);
    for (const { alta, tiendaId, vence } of pendientes) {
      if (conectados.some((c) => mismoNumero(c ?? '', alta.waId))) continue;
      try {
        // Quizás acaba de pagar y la confirmación de Mercado Pago no llegó: se pregunta antes de escribirle.
        await this.suscripciones.rescatarActivacionesPendientes(tiendaId);
        const p = await this.suscripciones.comoPagar(tiendaId);
        if (!p?.esPrueba || p.vence.getTime() !== vence.getTime()) continue;
        if (!(await this.alta.tomarAviso(alta, vence))) continue;
        // Traslados tiene la suya; mientras Meta no la apruebe, sale la de siempre.
        const traslados = p.traslados && (await this.whatsapp.estadoPlantilla(businessId, NOMBRE_PRUEBA_VENCIDA_TRASLADOS))?.estado === 'APPROVED';
        const { componentes, texto } = mensajePruebaVencida({ negocio: p.nombre, hasta: fechaCorta(p.hasta), traslados });
        let externalId: string;
        try {
          externalId = await this.whatsapp.enviarPlantilla(businessId, alta.waId, traslados ? NOMBRE_PRUEBA_VENCIDA_TRASLADOS : NOMBRE_PRUEBA_VENCIDA, componentes);
        } catch (e) {
          await this.alta.soltarAviso(alta);
          throw e;
        }
        r.enviados++;
        await this.prisma.message.create({
          data: { conversationId: alta.conversationId, sender: 'STORE', text: texto, channel: 'WHATSAPP', externalId, viaOrbi: true, deliveryStatus: 'sent' },
        });
      } catch (e) {
        this.logger.warn(`Aviso de prueba vencida de ${tiendaId}: ${describeError(e)}`);
      }
    }
    return r;
  }

  /** Lo que muestra el super panel. Sin fila todavía, los valores por defecto (apagado). */
  async estado() {
    const businessId = await this.negocioId();
    if (!businessId) return null;
    const [cfg, conexion] = await Promise.all([
      this.leer(businessId),
      this.prisma.whatsappConnection.findUnique({ where: { businessId }, select: { status: true, displayPhone: true, phoneNumberId: true, createdAt: true } }),
    ]);
    const conectado = conexion?.status === 'ACTIVE';
    const socios = sociosDe(cfg?.socios);
    const sinSocios = socios.length ? { NOT: { customer: { whatsappId: { in: socios.map((s) => s.numero) } } } } : {};
    const desde = new Date(Date.now() - 7 * DIA_MS);
    const [charlas, respuestas] = await Promise.all([
      this.prisma.conversation.findMany({
        where: { businessId, ...sinSocios, botEstado: { in: ['DERIVADO', 'PAUSADO', 'OFF'] }, messages: { some: { channel: 'WHATSAPP' } } },
        orderBy: { botCambiadoAt: 'desc' },
        take: 30,
        select: {
          id: true, botEstado: true, botMotivo: true, botCambiadoAt: true,
          customer: { select: { firstName: true, whatsappId: true } },
          messages: { where: { sender: 'CUSTOMER' }, orderBy: { createdAt: 'desc' }, take: 1, select: { text: true, createdAt: true } },
        },
      }),
      this.prisma.message.count({ where: { channel: 'WHATSAPP', viaOrbi: true, createdAt: { gte: desde }, conversation: { businessId, ...sinSocios } } }),
    ]);
    return {
      conexion: conectado ? { conectado: true as const, numero: conexion.displayPhone, desde: conexion.createdAt } : { conectado: false as const },
      activo: cfg?.activo ?? false,
      usarIa: cfg?.usarIa ?? true,
      altaActiva: cfg?.altaActiva ?? false,
      duenosActivo: cfg?.duenosActivo ?? false,
      alta: this.alta ? await this.alta.resumen(businessId) : null,
      correosAviso: cfg?.correosAviso ?? [],
      sociosActivo: cfg?.sociosActivo ?? false,
      socios,
      numerosTurismo: sociosDe(cfg?.numerosTurismo),
      // Prendido con otro número: no contesta en el conectado hasta volver a guardarlo.
      prendidoConOtroNumero: !!cfg && (cfg.activo || cfg.sociosActivo || cfg.duenosActivo) && conectado && cfg.numero !== conexion.phoneNumberId,
      resumen: { charlasEsperandoAlEquipo: charlas.filter((c) => c.botEstado === 'DERIVADO').length, respuestasUltimos7Dias: respuestas },
      charlasDelEquipo: charlas.map((c) => ({
        id: c.id,
        nombre: c.customer.firstName,
        telefono: c.customer.whatsappId,
        estado: c.botEstado as 'DERIVADO' | 'PAUSADO' | 'OFF',
        motivo: c.botMotivo,
        desde: c.botCambiadoAt,
        ultimoMensaje: c.messages[0]?.text.slice(0, 200) ?? null,
        ultimoMensajeAt: c.messages[0]?.createdAt ?? null,
      })),
    };
  }

  /**
   * `rol`: los socios ven los datos internos (cobros e ingresos incluidos), que el rol MARKETING tiene cerrados en el super
   * panel. Por eso solo un superadmin puede prender esas respuestas o cambiar la lista; marketing maneja lo de clientes.
   */
  async guardar(adminId: string, dto: GuardarWhatsappVentasDto, rol: string = 'SUPERADMIN') {
    const businessId = await this.negocioId();
    if (!businessId) throw new UnprocessableEntityException('No se encontró el negocio de la empresa');
    const limpiar = (xs: string[] | undefined) => [...new Set((xs ?? []).map((x) => x.trim()).filter(Boolean))];
    const socios = sociosDe(dto.socios);
    if (rol !== 'SUPERADMIN') {
      const antes = await this.leer(businessId);
      const igual = (antes?.sociosActivo ?? false) === dto.sociosActivo && JSON.stringify(sociosDe(antes?.socios)) === JSON.stringify(socios);
      if (!igual) throw new ForbiddenException('Las respuestas a socios y su lista las cambia solo un superadmin.');
    }
    if (dto.sociosActivo && socios.length === 0) throw new UnprocessableEntityException('Cargá al menos un número de socio para prender las respuestas a socios.');
    const numero = await this.numeroConectado(businessId);
    if ((dto.activo || dto.sociosActivo || dto.duenosActivo) && !numero) throw new UnprocessableEntityException('Primero conectá el número de WhatsApp de la empresa.');
    const data = {
      activo: dto.activo,
      usarIa: dto.usarIa,
      altaActiva: dto.altaActiva ?? false,
      duenosActivo: dto.duenosActivo ?? false,
      correosAviso: limpiar(dto.correosAviso).map((c) => c.toLowerCase()),
      sociosActivo: dto.sociosActivo,
      socios,
      // Opcional: quien no manda la lista (una pantalla vieja abierta) no la borra.
      ...(dto.numerosTurismo !== undefined ? { numerosTurismo: sociosDe(dto.numerosTurismo) } : {}),
      // Prenderlo (o guardarlo prendido) lo deja atendiendo el número conectado en este momento.
      ...(dto.activo || dto.sociosActivo || dto.duenosActivo ? { numero } : {}),
    };
    await this.prisma.marketingWhatsappBot.upsert({ where: { businessId }, create: { businessId, ...data }, update: data });
    await this.prisma.platformAdminLog
      .create({ data: { adminId, action: 'whatsapp_bot_empresa', targetType: 'marketing_whatsapp', targetId: businessId, details: { activo: dto.activo, altaActiva: dto.altaActiva ?? false, duenosActivo: dto.duenosActivo ?? false, sociosActivo: dto.sociosActivo, socios: socios.length } } })
      .catch(() => undefined);
    return this.estado();
  }

  /** Volver a poner a Orbi en una charla que estaba en manos del equipo. */
  // ── Aviso a los dueños: "tu tienda se maneja por WhatsApp" (envío único, 14/12) ──
  //
  // Sale solo (pedido de Mateo, 14/12): el disparo de cada 5 minutos lo manda, una única vez, cuando Meta aprueba la
  // plantilla. Cada número lo recibe UNA vez: el que ya lo recibió queda en WhatsappPlantillaEnviada. Mismos destinatarios
  // que el reporte semanal: tiendas vivas (sin Turnos/Alquileres), no demo, con un celular válido y que no sea un número
  // conectado a Órbita (le contestaría su propio Orbi). Un dueño con dos tiendas recibe un solo mensaje con las dos.

  private async destinatariosDelAviso(empresa: string): Promise<{ numero: string; tiendas: string[] }[]> {
    const [negocios, conexiones] = await Promise.all([
      this.prisma.business.findMany({
        where: { isActive: true, isPaused: false, isDemo: false, deletedAt: null, cancelledAt: null, ...SOLO_TIENDAS, id: { not: empresa } },
        orderBy: { createdAt: 'asc' },
        select: { name: true, businessConfig: { select: { whatsapp: true } } },
      }),
      this.prisma.whatsappConnection.findMany({ where: { status: 'ACTIVE' }, select: { displayPhone: true } }),
    ]);
    const conectados = conexiones.map((c) => soloDigitos(c.displayPhone ?? '')).filter((d) => d.length >= 10).map((d) => d.slice(-10));
    const porNumero = new Map<string, string[]>();
    for (const n of negocios) {
      const numero = numeroWhatsApp(n.businessConfig?.whatsapp);
      if (!numero || conectados.includes(numero.slice(-10))) continue;
      porNumero.set(numero, [...(porNumero.get(numero) ?? []), n.name]);
    }
    return [...porNumero.entries()].map(([numero, tiendas]) => ({ numero, tiendas }));
  }

  private static tiendasEnTexto(tiendas: string[]): string {
    return tiendas.length <= 1 ? (tiendas[0] ?? '') : `${tiendas.slice(0, -1).join(', ')} y ${tiendas[tiendas.length - 1]}`;
  }

  /**
   * ¿Toca mandarlo? De lunes a sábado de 9 a 19 (Meta puede aprobar de madrugada), con Orbi atendiendo a los dueños en
   * este número (el mensaje se lo promete) y la plantilla aprobada.
   *
   * Si la cuenta de WhatsApp conectada todavía no tiene la plantilla, la pide acá, a cualquier hora: las aprobaciones de
   * Meta son por cuenta, y al reconectar el número en otra cuenta (15/12/2026) el aviso se quedó sin plantilla y sin
   * nadie que la pidiera (el botón del panel se sacó el 14/12). Lo mismo que hacen el reporte semanal y la prueba vencida.
   */
  async avisoListoParaSalir(ahora = new Date()): Promise<boolean> {
    const empresa = await this.negocioId();
    if (!empresa) return false;
    const cfg = await this.leer(empresa);
    if (!cfg?.activo || !cfg.duenosActivo) return false;
    const estado =
      (await this.whatsapp.estadoPlantilla(empresa, NOMBRE_AVISO_TIENDA_POR_WHATSAPP)) ??
      (await this.whatsapp.asegurarPlantilla(empresa, plantillaAvisoTiendaPorWhatsapp()));
    if (estado.estado !== 'APPROVED') return false;
    const { dia, hhmm } = diaYHoraArgentina(ahora);
    return dia !== 0 && hhmm >= '09:00' && hhmm < '19:00';
  }

  async enviarAviso(): Promise<{ enviados: number; fallaron: number; yaLoTenian: number }> {
    const r = { enviados: 0, fallaron: 0, yaLoTenian: 0 };
    const empresa = await this.negocioId();
    if (!empresa) return r;
    const destinatarios = await this.destinatariosDelAviso(empresa);
    const ya = new Set(
      (await this.prisma.whatsappPlantillaEnviada.findMany({ where: { businessId: empresa, plantilla: NOMBRE_AVISO_TIENDA_POR_WHATSAPP }, select: { waId: true } })).map((e) => e.waId),
    );
    for (const d of destinatarios) {
      if (ya.has(d.numero)) {
        r.yaLoTenian++;
        continue;
      }
      try {
        const { componentes } = mensajeAvisoTiendaPorWhatsapp(WhatsappVentasService.tiendasEnTexto(d.tiendas));
        await this.whatsapp.enviarPlantilla(empresa, d.numero, NOMBRE_AVISO_TIENDA_POR_WHATSAPP, componentes);
        r.enviados++;
      } catch (e) {
        r.fallaron++;
        this.logger.warn(`Aviso a dueños: no salió a …${d.numero.slice(-4)}: ${describeError(e)}`);
      }
    }
    this.logger.log(`Aviso "tienda por WhatsApp": ${r.enviados} enviados, ${r.fallaron} fallaron, ${r.yaLoTenian} ya lo tenían`);
    return r;
  }

  // ── Bandeja (Superadmin → Marketing → WhatsApp) ─────────────────────────────
  //
  // Todo lo que pasó por el número de la empresa, en un solo lugar y de solo lectura: las charlas con clientes, altas y
  // socios (Conversation), las de los dueños que manejan su tienda (WhatsappOwnerMessage con canalId de la empresa) y
  // las plantillas que mandó la API (WhatsappPlantillaEnviada). Pedido de Mateo (14/12): con coexistencia, lo que manda
  // la API no aparece en la app del celular, y los reportes semanales no se veían en ningún lado.

  async bandeja(): Promise<{ charlas: ResumenDeCharla[] }> {
    const businessId = await this.negocioId();
    if (!businessId) return { charlas: [] };
    const [cfg, convs, pausadas, deDuenos, plantillas] = await Promise.all([
      this.leer(businessId),
      this.prisma.conversation.findMany({
        where: { businessId, customer: { whatsappId: { not: null } }, messages: { some: { channel: 'WHATSAPP' } } },
        orderBy: { updatedAt: 'desc' },
        take: 80,
        select: {
          id: true, botEstado: true, botMotivo: true,
          customer: { select: { firstName: true, lastName: true, whatsappId: true } },
          messages: { where: { channel: 'WHATSAPP' }, orderBy: { createdAt: 'desc' }, take: 1, select: { text: true, createdAt: true, sender: true } },
        },
      }),
      this.prisma.conversation.findMany({
        where: { businessId, botEstado: { in: ['PAUSADO', 'DERIVADO', 'OFF'] }, customer: { whatsappId: { not: null } } },
        orderBy: { updatedAt: 'desc' },
        take: 200,
        select: { botEstado: true, botMotivo: true, customer: { select: { whatsappId: true } } },
      }),
      this.prisma.whatsappOwnerMessage.findMany({
        where: { canalId: businessId },
        orderBy: { createdAt: 'desc' },
        take: 400,
        select: { texto: true, direction: true, createdAt: true, numero: { select: { waId: true, nombre: true } }, business: { select: { name: true } } },
      }),
      this.prisma.whatsappPlantillaEnviada.findMany({
        where: { businessId },
        orderBy: { createdAt: 'desc' },
        take: 400,
        select: { waId: true, plantilla: true, texto: true, estado: true, createdAt: true },
      }),
    ]);
    const estadoPorClave = new Map<string, { botEstado: BotEstadoCharla; botMotivo: string | null }>();
    for (const p of pausadas) {
      const clave = claveNumero(p.customer.whatsappId ?? '');
      if (clave && !estadoPorClave.has(clave)) {
        estadoPorClave.set(clave, { botEstado: p.botEstado as BotEstadoCharla, botMotivo: p.botMotivo });
      }
    }
    const porNumero = new Map<string, ResumenDeCharla>();
    const sumar = (r: Omit<ResumenDeCharla, 'botEstado' | 'botMotivo' | 'esSocio'> & Partial<Pick<ResumenDeCharla, 'botEstado' | 'botMotivo'>>) => {
      const clave = claveNumero(r.waId);
      if (!clave) return;
      const pausa = estadoPorClave.get(clave);
      const botEstado = pausa?.botEstado ?? r.botEstado ?? 'DEFAULT';
      const botMotivo = pausa?.botMotivo ?? r.botMotivo ?? null;
      const esSocio = !!cfg && !!this.esSocio(cfg, r.waId);
      const ya = porNumero.get(clave);
      if (!ya) return void porNumero.set(clave, { ...r, botEstado, botMotivo, esSocio });
      if (!ya.nombre && r.nombre) ya.nombre = r.nombre;
      if (r.tienda && !ya.tienda) ya.tienda = r.tienda;
      if (ya.botEstado === 'DEFAULT' && botEstado !== 'DEFAULT') {
        ya.botEstado = botEstado;
        ya.botMotivo = botMotivo;
      }
      if (new Date(r.fecha) > new Date(ya.fecha)) Object.assign(ya, { fecha: r.fecha, ultimo: r.ultimo, deNosotros: r.deNosotros });
    };
    for (const c of convs) {
      const m = c.messages[0];
      const waId = soloDigitos(c.customer.whatsappId ?? '');
      if (!m || !waId) continue;
      const nombre = [c.customer.firstName, c.customer.lastName].filter(Boolean).join(' ').trim() || null;
      sumar({
        waId, nombre, tienda: null, ultimo: m.text, fecha: m.createdAt.toISOString(), deNosotros: m.sender !== 'CUSTOMER',
        botEstado: c.botEstado as BotEstadoCharla, botMotivo: c.botMotivo, conversacionId: c.id,
      });
    }
    for (const m of deDuenos) {
      sumar({ waId: m.numero.waId, nombre: m.numero.nombre, tienda: m.business.name, ultimo: m.texto, fecha: m.createdAt.toISOString(), deNosotros: m.direction === 'OUT' });
    }
    for (const p of plantillas) {
      sumar({ waId: p.waId, nombre: null, tienda: null, ultimo: `[${p.plantilla}] ${p.texto}`.trim(), fecha: p.createdAt.toISOString(), deNosotros: true });
    }
    const charlas = [...porNumero.values()].sort((x, y) => y.fecha.localeCompare(x.fecha)).slice(0, 100);
    return { charlas: charlas.map((c) => ({ ...c, ultimo: c.ultimo.slice(0, 140) })) };
  }

  async charla(waIdCrudo: string): Promise<{ waId: string; mensajes: MensajeDeBandeja[]; botEstado: BotEstadoCharla; botMotivo: string | null; esSocio: boolean }> {
    const variantes = variantesWaId(waIdCrudo);
    const waId = variantes[0] ?? '';
    const businessId = await this.negocioId();
    if (!businessId || waId.length < 8) return { waId, mensajes: [], botEstado: 'DEFAULT', botMotivo: null, esSocio: false };
    const [cfg, conv, deChat, deDuenos, plantillas] = await Promise.all([
      this.leer(businessId),
      this.prisma.conversation.findFirst({
        where: { businessId, customer: { whatsappId: { in: variantes } } },
        orderBy: { updatedAt: 'desc' },
        select: { botEstado: true, botMotivo: true },
      }),
      this.prisma.message.findMany({
        where: { channel: 'WHATSAPP', conversation: { businessId, customer: { whatsappId: { in: variantes } } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: { id: true, text: true, sender: true, createdAt: true, deliveryStatus: true, viaOrbi: true },
      }),
      this.prisma.whatsappOwnerMessage.findMany({
        where: { canalId: businessId, numero: { waId: { in: variantes } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
        select: { id: true, texto: true, direction: true, createdAt: true, business: { select: { name: true } } },
      }),
      this.prisma.whatsappPlantillaEnviada.findMany({
        where: { businessId, waId: { in: variantes } },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { id: true, plantilla: true, texto: true, estado: true, error: true, createdAt: true },
      }),
    ]);
    const mensajes: MensajeDeBandeja[] = [
      ...deChat.map((m) => ({ id: m.id, fecha: m.createdAt.toISOString(), deNosotros: m.sender !== 'CUSTOMER', texto: m.text, origen: 'chat' as const, estado: m.deliveryStatus, porOrbi: m.viaOrbi })),
      ...deDuenos.map((m) => ({ id: m.id, fecha: m.createdAt.toISOString(), deNosotros: m.direction === 'OUT', texto: m.texto, origen: 'dueno' as const, tienda: m.business.name, porOrbi: m.direction === 'OUT' })),
      ...plantillas.map((p) => ({ id: p.id, fecha: p.createdAt.toISOString(), deNosotros: true, texto: p.texto, origen: 'plantilla' as const, plantilla: p.plantilla, estado: p.estado, error: p.error })),
    ].sort((x, y) => x.fecha.localeCompare(y.fecha));
    return {
      waId,
      mensajes: mensajes.slice(-300),
      botEstado: (conv?.botEstado ?? 'DEFAULT') as BotEstadoCharla,
      botMotivo: conv?.botMotivo ?? null,
      esSocio: !!cfg && !!this.esSocio(cfg, waId),
    };
  }

  /** Pausar (OFF) o volver a activar (DEFAULT) a Orbi en un chat puntual de la bandeja, por número. */
  async cambiarBotDeCharla(waIdCrudo: string, activo: boolean): Promise<{ ok: true; waId: string; botEstado: BotEstadoCharla; botMotivo: string | null; retomo?: RetomoAlActivar }> {
    const businessId = await this.negocioId();
    if (!businessId) throw new UnprocessableEntityException('No se encontró el negocio de la empresa');
    const variantes = variantesWaId(waIdCrudo);
    const waId = variantes[0] ?? '';
    if (waId.length < 8) throw new UnprocessableEntityException('El número no es válido');
    const ahora = new Date();
    if (activo) {
      const retomo = await this.activar(businessId, { customer: { whatsappId: { in: variantes } } }, ahora);
      return { ok: true, waId, botEstado: 'DEFAULT', botMotivo: null, retomo };
    }
    const cfg = await this.leer(businessId);
    if (cfg && this.esSocio(cfg, waId)) {
      throw new UnprocessableEntityException('Este número está en la lista de socios. Para que no le conteste, quitalo de Socios.');
    }
    const r = await this.prisma.conversation.updateMany({
      where: { businessId, customer: { whatsappId: { in: variantes } } },
      data: { botEstado: 'OFF', botMotivo: MOTIVO_PAUSA_MANUAL, botCambiadoAt: ahora },
    });
    if (r.count === 0) {
      const cliente =
        (await this.prisma.customer.findFirst({ where: { businessId, whatsappId: { in: variantes }, deletedAt: null }, select: { id: true } })) ??
        (await this.prisma.customer.create({ data: { businessId, firstName: `+${waId}`, phone: `+${waId}`, whatsappId: waId, isChatContact: true }, select: { id: true } }));
      await this.prisma.conversation.create({
        data: { businessId, customerId: cliente.id, isUnread: false, botEstado: 'OFF', botMotivo: MOTIVO_PAUSA_MANUAL, botCambiadoAt: ahora },
      });
    }
    return { ok: true, waId, botEstado: 'OFF', botMotivo: MOTIVO_PAUSA_MANUAL };
  }

  async reactivar(conversationId: string) {
    const businessId = await this.negocioId();
    if (!businessId) throw new UnprocessableEntityException('No se encontró el negocio de la empresa');
    return { ok: true, retomo: await this.activar(businessId, { id: conversationId }, new Date()) };
  }

  /** Orbi vuelve a la charla y sigue en el momento con lo que quedó pendiente. Una vez por activación: con dos clics, escribe uno solo. */
  private async activar(businessId: string, cual: Prisma.ConversationWhereInput, ahora: Date): Promise<RetomoAlActivar> {
    const { count } = await this.prisma.conversation.updateMany({
      where: { ...cual, businessId, botEstado: { notIn: ['DEFAULT', 'ON'] } },
      data: { botEstado: 'DEFAULT', botMotivo: null, botCambiadoAt: ahora },
    });
    if (count === 0) return 'nada';
    try {
      return await this.seguirDondeQuedo(businessId, cual, ahora);
    } catch (e) {
      this.logger.warn(`Orbi quedó activo pero no pudo seguir la charla: ${describeError(e)}`);
      return 'fallo';
    }
  }

  /**
   * El equipo venía hablando y activa a Orbi (pedido de Mateo, 23/12/2026): no espera otro mensaje. Si dejó el alta por la mitad
   * o ya dijo que sí («Sí, armala»), arranca con lo que hace falta; si su último mensaje quedó sin contestar, lo atiende como si
   * acabara de llegar; y si lo último lo escribió el equipo, la IA mira si queda algo por decir.
   */
  private async seguirDondeQuedo(businessId: string, cual: Prisma.ConversationWhereInput, ahora: Date): Promise<RetomoAlActivar> {
    const cfg = await this.leer(businessId);
    if (!cfg?.activo || !cfg.numero || cfg.numero !== (await this.numeroConectado(businessId))) return 'nada';
    const conv = await this.prisma.conversation.findFirst({
      where: { ...cual, businessId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true, customerId: true, customer: { select: { whatsappId: true } },
        messages: { where: { channel: 'WHATSAPP' }, orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, sender: true, text: true, viaOrbi: true, createdAt: true, attachments: true } },
      },
    });
    const waId = conv?.customer.whatsappId;
    const suyo = conv?.messages.find((x) => x.sender === 'CUSTOMER');
    if (!conv || !waId || !suyo || this.esSocio(cfg, waId)) return 'nada';
    const variantes = variantesWaId(waId);
    // Quien ya maneja su tienda por acá habla con el Orbi de los dueños, y a quien pidió la baja no se le escribe.
    if (cfg.duenosActivo && (await this.prisma.whatsappOwnerNumber.findFirst({ where: { waId: { in: variantes }, business: { deletedAt: null } }, select: { id: true } }))) return 'nada';
    if (await this.prisma.marketingLead.findFirst({ where: { waId: { in: variantes }, OR: [{ bajaAt: { not: null } }, { estado: 'NO_CONTACTAR' }] }, select: { id: true } })) return 'nada';
    if (ahora.getTime() - suyo.createdAt.getTime() >= DIA_MS) return 'fuera_de_plazo';

    const m: MensajeEntrante = { businessId, conversationId: conv.id, customerId: conv.customerId, messageId: suyo.id, waId, esTexto: true, texto: suyo.text };
    const alta = cfg.altaActiva && this.alta ? this.alta : null;
    const canal = this.canalDeAlta(cfg);
    if (alta && (await alta.yaTieneTienda(m))) return 'nada';
    if (alta && (await alta.enMedio(m))) {
      await alta.empezar(m, canal, { alActivar: true });
      return 'si';
    }

    // Lo que la persona escribió desde la última vez que habló Orbi, del más viejo al más nuevo. El «gracias, se lo pasé al equipo» no contesta nada.
    const deOrbi = conv.messages.findIndex((x) => x.sender !== 'CUSTOMER' && x.viaOrbi && x.text !== GRACIAS_AL_DERIVAR);
    const sinOrbi = conv.messages.slice(0, deOrbi < 0 ? conv.messages.length : deOrbi).filter((x) => x.sender === 'CUSTOMER' && esTextoSuyo(x)).reverse();
    if (quedoEnArmarla(sinOrbi.map((x) => x.text), conv.messages[deOrbi]?.text ?? '')) return this.armarAlActivar(m, cfg, alta, canal);

    const ultimaNuestra = conv.messages.findIndex((x) => x.sender !== 'CUSTOMER');
    if (ultimaNuestra !== 0) {
      const sinContestar = conv.messages.slice(0, ultimaNuestra < 0 ? conv.messages.length : ultimaNuestra).reverse();
      const textos = sinContestar.filter(esTextoSuyo).slice(-5).map((x) => x.text);
      const fotos = sinContestar.flatMap((x) => fotosDelMensaje(x).map((f) => f.url));
      // Solo un audio o un archivo: los ve el equipo.
      if (textos.length === 0 && fotos.length === 0) return 'nada';
      await this.atenderCliente({ ...m, esTexto: textos.length > 0, texto: textos.join('\n'), ...(fotos.length > 0 ? { fotos } : {}) }, cfg);
      return (await this.escribioDesde(m, ahora)) ? 'si' : 'nada';
    }
    if (cerroLaCharla(suyo.text) || !cfg.usarIa || !(await this.quedaIa(businessId, conv.id))) return 'nada';
    const turismo = alta ? (await alta.turismoDe(m)).es : false;
    const respuesta = await this.preguntarIa(m, alta ? { dias: alta.diasDePrueba } : undefined, turismo, PEDIDO_AL_ACTIVAR, (await this.muestras?.situacion(m)) ?? null);
    if (diceArmar(respuesta)) return this.armarAlActivar(m, cfg, alta, canal);
    const deIa = leerDeLaIa(respuesta);
    if (deIa === 'nada' || deIa === 'fijo') return 'nada';
    await this.enviarTexto(m, deIa.texto, []);
    return 'si';
  }

  /** Ya dijo que sí: el alta, directo a la primera pregunta. Con la muestra lista, sigue con esos productos; con el alta apagada, el link de la web. */
  private async armarAlActivar(m: MensajeEntrante, cfg: MarketingWhatsappBot, alta: AltaWhatsappService | null, canal: CanalDeAlta): Promise<RetomoAlActivar> {
    if (!alta) {
      await this.responderOpcion(m, cfg, OPCION.EMPEZAR);
      return 'si';
    }
    const turismo = (await this.turismoDelChat(m, cfg, alta)).es;
    if (!turismo && (await this.muestras?.atender({ ...m, opcionId: OPCION.EMPEZAR }, canal, { captada: false, altaActiva: true }))) return 'si';
    const deTurnos = turismo ? null : await this.rubroDeTurnosDelChat(m, alta);
    await alta.empezar(m, canal, { turismo, alActivar: true, ...(deTurnos ? { turnos: true, ...deTurnos } : {}) });
    return 'si';
  }

  /** Lo que contó en la charla dice que da turnos ("soy barbero") y Turnos está abierto: el alta va por ese lado. Lo último que dijo manda. */
  private async rubroDeTurnosDelChat(m: MensajeEntrante, alta: AltaWhatsappService): Promise<{ rubroTurnos?: string } | null> {
    if (!(await alta.turnosAbierto())) return null;
    const suyos = await this.prisma.message.findMany({
      where: { conversationId: m.conversationId, conversation: { businessId: m.businessId }, sender: 'CUSTOMER' }, orderBy: { createdAt: 'desc' }, take: 30, select: { text: true },
    });
    for (const x of suyos) {
      const c = clasificacionPorPalabras(x.text);
      if (c.tipo === 'turnos') return { rubroTurnos: c.turno };
      if (esPedidoDeAltaDeTurnos(x.text)) return {};
      if (c.tipo === 'tienda') return null;
    }
    return null;
  }

  /** El saludo del bot. Con Turnos abierto habla de las dos cosas, y el botón dice «página», que sirve para las dos. */
  private async saludoDe(alta: AltaWhatsappService | null, turismo: boolean, titulos?: Titulos): Promise<{ texto: string; titulos?: Titulos }> {
    if (!alta || turismo || !(await alta.turnosAbierto())) return { texto: BIENVENIDA, titulos };
    return { texto: BIENVENIDA_CON_TURNOS, titulos: { ...titulos, [OPCION.EMPEZAR]: 'Crear mi página' } };
  }

  private async escribioDesde(m: MensajeEntrante, desde: Date): Promise<boolean> {
    return !!(await this.prisma.message.findFirst({ where: { conversationId: m.conversationId, conversation: { businessId: m.businessId }, sender: 'STORE', viaOrbi: true, createdAt: { gte: desde } }, select: { id: true } }));
  }

  async pausarPorPersona(businessId: string, conversationId: string): Promise<void> {
    if ((await this.negocioId()) !== businessId) return;
    const cfg = await this.leer(businessId);
    // Con un socio no hay nada que pausar: no es una charla de clientes ni de dueños.
    const conv = await this.prisma.conversation.findFirst({ where: { id: conversationId, businessId }, select: { botEstado: true, botCambiadoAt: true, customer: { select: { whatsappId: true } } } });
    if (cfg && conv?.customer.whatsappId && this.esSocio(cfg, conv.customer.whatsappId)) return;
    // Escribió desde el celular y enseguida activó a Orbi: si el aviso de ese mensaje llega después, no lo vuelve a pausar.
    if (conv?.botEstado === 'DEFAULT' && conv.botCambiadoAt) {
      const ultimo = await this.prisma.message.findFirst({ where: { conversationId, conversation: { businessId }, sender: 'STORE', viaOrbi: false }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
      if (ultimo && ultimo.createdAt.getTime() <= conv.botCambiadoAt.getTime()) return;
    }
    await this.prisma.conversation.updateMany({
      where: { id: conversationId, businessId, botEstado: { not: 'OFF' } },
      data: { botEstado: 'PAUSADO', botMotivo: MOTIVO_ESCRIBIO_EL_EQUIPO, botCambiadoAt: new Date() },
    });
  }

  /**
   * ¿Una persona del equipo intervino esta charla (escribió desde el celular o pausó la IA)?
   * Se consulta también antes de pasarle un mensaje al asistente del dueño, para que Orbi no se meta cuando el equipo le
   * escribió a un dueño desde la app del celular.
   */
  async estaEnManosDelEquipo(businessId: string, waId: string): Promise<boolean> {
    if ((await this.negocioId()) !== businessId) return false;
    const variantes = variantesWaId(waId);
    if (variantes.length === 0) return false;
    const conv = await this.prisma.conversation.findFirst({
      where: { businessId, customer: { whatsappId: { in: variantes } } },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, botEstado: true, botCambiadoAt: true },
    });
    if (!conv) return false;
    if (conv.botEstado === 'OFF') return true;
    const ultimo = await this.ultimoDelNegocioPorId(businessId, conv.id);
    if (conv.botEstado === 'PAUSADO' || conv.botEstado === 'DERIVADO') {
      if (this.debeRetomarTrasEquipo(conv, ultimo)) {
        await this.prisma.conversation.updateMany({
          where: { id: conv.id, businessId, botEstado: conv.botEstado },
          data: { botEstado: 'DEFAULT', botMotivo: null, botCambiadoAt: new Date() },
        });
        return false;
      }
      return true;
    }
    if (conv.botEstado === 'DEFAULT' && this.hayMensajeHumanoReciente(conv, ultimo)) {
      await this.prisma.conversation.updateMany({
        where: { id: conv.id, businessId, botEstado: 'DEFAULT' },
        data: { botEstado: 'PAUSADO', botMotivo: MOTIVO_ESCRIBIO_EL_EQUIPO, botCambiadoAt: new Date() },
      });
      return true;
    }
    return false;
  }

  private debeRetomarTrasEquipo(
    conv: { botEstado: string; botCambiadoAt?: Date | null },
    ultimo: { viaOrbi: boolean; createdAt: Date } | null,
    ahora = Date.now(),
  ): boolean {
    if (conv.botEstado !== 'PAUSADO' && conv.botEstado !== 'DERIVADO') return false;
    if (!vuelveTrasElEquipo(ultimo, ahora)) return false;
    return !conv.botCambiadoAt || ahora - new Date(conv.botCambiadoAt).getTime() >= PLAZO_EQUIPO_MS;
  }

  private hayMensajeHumanoReciente(
    conv: { botCambiadoAt?: Date | null },
    ultimo: { viaOrbi: boolean; createdAt: Date } | null,
    ahora = Date.now(),
  ): boolean {
    if (!ultimo || ultimo.viaOrbi) return false;
    // Si alguien reactivó a Orbi manualmente después de ese mensaje humano, manda la reactivación.
    if (conv.botCambiadoAt && new Date(ultimo.createdAt).getTime() <= new Date(conv.botCambiadoAt).getTime()) return false;
    return !vuelveTrasElEquipo(ultimo, ahora);
  }

  // ── Mensajes ──────────────────────────────────────────────────────────────

  async atender(mensajes: MensajeEntrante[]): Promise<void> {
    for (const m of mensajes) {
      try {
        const cfg = await this.leer(m.businessId);
        if (!cfg) continue;
        const socio = cfg.sociosActivo ? this.esSocio(cfg, m.waId) : null;
        if (socio) await this.atenderSocio(m, cfg, socio);
        else if (cfg.activo) await this.atenderCliente(m, cfg);
      } catch (e) {
        this.logger.error(`No se pudo contestar en ${m.conversationId}: ${describeError(e)}`);
      }
    }
  }

  /**
   * Al teléfono del equipo, cuando alguien escribió al WhatsApp de Órbita. Se llama después de atender, porque el aviso
   * dice si Orbi contestó. Cuándo sale y cuándo no, en aviso-al-telefono.ts. No van los socios ni los dueños que manejan
   * su tienda por este número (esos no entran acá), ni quien pidió la baja o un contestador automático.
   */
  async avisarQueEscribieron(mensajes: MensajeEntrante[]): Promise<void> {
    if (!this.equipo) return;
    const empresa = await this.negocioId();
    const deLaEmpresa = mensajes.filter((m) => m.businessId === empresa && this.notas.get(m) !== 'no_es_consulta');
    if (deLaEmpresa.length === 0) return;
    const cfg = await this.leer(deLaEmpresa[0].businessId);
    for (const m of deLaEmpresa) {
      if (cfg && this.esSocio(cfg, m.waId)) continue;
      if (await avisarInteresado(this.prisma, this.equipo, 'WhatsApp', m, this.notas.get(m) === 'atendido')) continue;
      await this.equipo.avisar(async () => {
        const charla = await leerCharla(this.prisma, 'WhatsApp', m);
        if (!charla) return null;
        return enNuestrasManos(charla) ? avisoDeQueVolvio(m.messageId, charla) : avisoDeQueEscribio(m.messageId, charla, this.notas.get(m) === 'atendido');
      });
    }
  }

  /** Al teléfono del equipo, cuando Orbi le pasa la charla. Va siempre, haya o no correos de aviso cargados. Nunca tira. */
  private async avisarQueLaPaso(m: MensajeEntrante, motivo: string): Promise<void> {
    await this.equipo?.avisar(async () => {
      const cliente = await this.prisma.customer.findFirst({ where: { id: m.customerId, businessId: m.businessId }, select: { firstName: true } });
      return avisoAlPasarla({ id: m.conversationId, canal: 'WhatsApp', nombre: cliente?.firstName ?? null }, motivo, m.texto);
    });
  }

  // ── Clientes: lo mismo que el bot de ventas de Instagram ──────────────────

  private async atenderCliente(entrante: MensajeEntrante, cfg: MarketingWhatsappBot): Promise<void> {
    let m = entrante;
    const conv = await this.prisma.conversation.findFirst({ where: { id: m.conversationId, businessId: m.businessId }, select: { botEstado: true, botCambiadoAt: true } });
    if (!conv) return;
    if (m.audio && cfg.usarIa && ['DEFAULT', 'ON'].includes(conv.botEstado)) {
      const escuchado = await this.escuchar(m);
      if (escuchado) m = escuchado;
    }
    // Una tienda a la que le escribimos (captación): queda como respondida, y la BAJA vale aunque la charla la tenga el equipo.
    const recibido = new Date();
    const captada = this.captacion ? await this.captacion.alResponder(m.waId, m.texto, recibido) : null;
    if (captada === 'baja' || captada === 'automatica') this.notas.set(entrante, 'no_es_consulta');
    if (captada === 'baja') {
      await this.muestras?.cancelar(m.businessId, m.waId);
      return this.enviarTexto(m, RESPUESTA_A_LA_BAJA, []);
    }
    if (captada === 'automatica' || captada === 'despedida') return;
    // Los botones del aviso de "terminaron tus días gratis" se contestan siempre: aunque la charla la tenga el equipo o
    // se haya apagado el alta, quien toca "Quiero pagar" tiene que recibir el link.
    if (this.alta && m.texto && esBotonDePago(m.texto) && (await this.alta.atenderPago(m, this.canalDeAlta(cfg)))) return;
    if (conv.botEstado === 'OFF') return;
    // El equipo ya la atendió y la persona vuelve a escribir mucho después: es otra consulta y la toma el bot.
    // Lo último nuestro se lee una sola vez y sirve también para detectar mensajes humanos recientes aunque botEstado siga en DEFAULT.
    const ultimo = await this.ultimoDelNegocio(m);
    // Ya nos despedimos y solo devuelve el saludo ("Saludos", "gracias"): la charla terminó, no se contesta.
    if (m.esTexto && !m.opcionId && m.texto && esNuestraDespedida(ultimo?.text) && Date.now() - ultimo!.createdAt.getTime() < DIA_MS && esDespedida(m.texto)) return;
    if (this.debeRetomarTrasEquipo(conv, ultimo)) {
      await this.prisma.conversation.updateMany({
        where: { id: m.conversationId, businessId: m.businessId, botEstado: conv.botEstado },
        data: { botEstado: 'DEFAULT', botMotivo: null, botCambiadoAt: new Date() },
      });
      conv.botEstado = 'DEFAULT';
    }
    if (conv.botEstado === 'DEFAULT' && this.hayMensajeHumanoReciente(conv, ultimo)) {
      await this.prisma.conversation.updateMany({
        where: { id: m.conversationId, businessId: m.businessId, botEstado: 'DEFAULT' },
        data: { botEstado: 'PAUSADO', botMotivo: MOTIVO_ESCRIBIO_EL_EQUIPO, botCambiadoAt: new Date() },
      });
      return;
    }
    if (conv.botEstado === 'DERIVADO' && !(await this.atenderDerivada(m, cfg, ultimo))) return;
    if (conv.botEstado === 'PAUSADO') return;

    // Crear la tienda por WhatsApp: si está prendido, el alta atiende primero (botones del alta, un alta en curso o el
    // pedido del link del panel) y el menú suma "Crear mi tienda".
    const alta = cfg.altaActiva && this.alta ? this.alta : null;
    const canal = alta ? this.canalDeAlta(cfg) : null;
    // La muestra con sus fotos: los botones de esas plantillas, las fotos y lo que diga mientras se la arma.
    if (await this.muestras?.atender(m, this.canalDeAlta(cfg), { captada: !!captada, altaActiva: !!alta })) {
      this.notas.set(entrante, 'atendido');
      return;
    }
    // Antes que el alta: tocado con el alta a medias, «Ver demo» no es la respuesta a lo que se le estaba preguntando.
    if (captada && (await this.mostrarEjemplo(m, alta))) return;
    if (alta && canal && (await alta.atender(m, canal))) return;
    if (captada && (await this.atenderCaptada(m, captada === 'primera', ultimo, alta, canal))) return;

    // Turismo / Traslados (MVP): quien trabaja en eso no arma una tienda sino la página de su rubro. La primera vez que
    // se sabe (lo nombra, o su número vino marcado desde el super panel) Orbi le presenta eso y arranca el alta de
    // turismo; después, la charla sigue en ese contexto: el menú de tiendas no va y la IA habla de su página.
    const turismo = alta && canal ? await this.turismoDelChat(m, cfg, alta) : { es: false, presentar: false, armar: false, conTienda: false };
    if (turismo.presentar && alta && canal) return this.presentarTurismo(m, cfg, alta, canal, turismo.conTienda);
    // Pide un rubro que el alta no crea (turnos, gimnasio, alquileres): no se le ofrece crear una tienda de productos que
    // no tiene nada que ver; se le dice qué hay hoy y el pedido pasa al equipo (pedido de Mateo, 18/12/2026).
    const otro = alta && canal && !turismo.es && m.esTexto && !m.opcionId ? otroRubroMencionado(m.texto) : null;
    // Con Turnos abierto en el superadmin, quien da turnos sí se crea por acá: arranca el alta del lado de Turnos.
    if (otro === 'turnos' && alta && canal && (await alta.turnosAbierto())) return alta.empezar(m, canal, { turnos: true });
    if (otro) return this.pedidoDeOtroRubro(m, cfg, otro);
    // Con una muestra de por medio no va el menú de siempre: la distrae de mandar las fotos o de decidir.
    const muestra = turismo.es ? null : ((await this.muestras?.situacion(m)) ?? null);
    const menu = muestra ? [] : turismo.es ? [OPCION.EMPEZAR, OPCION.PERSONA] : alta ? [OPCION.EMPEZAR, ...MENU] : MENU;
    const titulos: Titulos | undefined = alta ? { [OPCION.EMPEZAR]: turismo.es ? 'Crear mi página' : 'Crear mi tienda' } : undefined;

    // Los botones del cierre: con texto común traen su id; en la plantilla (pasadas las 24 h), solo el título.
    if (m.opcionId === DUDA || esBotonDelCierre(m.texto, TENGO_UNA_DUDA)) return this.enviarTexto(m, PIDE_LA_DUDA, []);
    const opcion = (esBotonDelCierre(m.texto, SI_ARMALA) ? OPCION.EMPEZAR : null) ?? opcionDe(m) ?? (await this.aceptoLaDemo(m));
    if (opcion === OPCION.EMPEZAR && alta && canal) return alta.empezar(m, canal, { turismo: turismo.es });
    if (opcion) return this.responderOpcion(m, cfg, opcion, titulos);
    // Fotos, audios y archivos no los lee: los ve el equipo en la app del celular.
    if (!m.esTexto || !m.texto) return;
    if (alta && canal && esPedidoDeAlta(m.texto)) return alta.empezar(m, canal, { turismo: turismo.es });
    // "Crear mi agenda" arranca el alta solo con Turnos abierto en el superadmin; si no, lo contesta la IA como una consulta.
    if (alta && canal && !turismo.es && esPedidoDeAltaDeTurnos(m.texto) && (await alta.turnosAbierto())) return alta.empezar(m, canal, { turnos: true });
    // La bienvenida y el "cómo funciona" hablan de tiendas: a alguien de turismo que todavía no armó su página se le
    // vuelve a presentar eso (a quien ya la tiene no se le insiste).
    if (turismo.armar && alta && canal && (esSaludo(m.texto) || esPedidoDeInfo(m.texto))) return alta.empezar(m, canal, { turismo: true });
    // "Saludos" en plena charla cierra: no va la bienvenida (aunque nuestra despedida todavía no haya salido).
    if (seDespide(m.texto) && ultimo && Date.now() - ultimo.createdAt.getTime() < DIA_MS) return;
    if (esSaludo(m.texto)) {
      const s = await this.saludoDe(alta, turismo.es, titulos);
      return this.enviarBloques(m, [SALUDO, s.texto], menu, { titulos: s.titulos });
    }
    if (!muestra && esPedidoDeInfo(m.texto)) return this.responderOpcion(m, cfg, OPCION.COMO, titulos);

    if (cfg.usarIa && (await this.quedaIa(m.businessId, m.conversationId))) {
      await this.mostrarEscribiendo(m);
      const respuestaDeIa = await this.preguntarIa(m, alta ? { dias: alta.diasDePrueba, marcaTurismo: !turismo.es } : undefined, turismo.es, undefined, muestra);
      // Lo mandó el contestador automático de un comercio: no se contesta ni llega al equipo como consulta. Si era la
      // "primera respuesta" a la captación, vuelve a quedar sin respuesta (le llega el recordatorio).
      if (esMarcaAutomatica(respuestaDeIa)) {
        this.notas.set(entrante, 'no_es_consulta');
        if (captada === 'primera') await this.captacion?.noFueRespuesta(m.waId, recibido);
        return;
      }
      // No puede o no quiere (una franquicia, "no vendo por internet"): se le agradece y no se le ofrece nada más.
      if (esMarcaDeCierre(respuestaDeIa)) return this.enviarBloques(m, [DESPEDIDA_NO_PUEDE], [], { primeroYa: true });
      // Lo contó con otras palabras ("tengo una combi y llevo gente"). Si en realidad vende productos, sigue como tienda.
      const marcada = esMarcaDeTurismo(respuestaDeIa);
      if (marcada && alta && canal && !turismo.es && !vendeProductos(m.texto)) return this.presentarTurismo(m, cfg, alta, canal, turismo.conTienda);
      const respuesta = marcada ? null : respuestaDeIa;
      const otroDeIa = alta && respuesta && !turismo.es ? otroRubroDeMarca(respuesta) : null;
      if (otroDeIa) return this.pedidoDeOtroRubro(m, cfg, otroDeIa);
      const derivacion = respuesta ? derivacionDe(respuesta) : null;
      if (derivacion) return this.derivar(m, cfg, MOTIVO_AL_DERIVAR[derivacion], textosAlDerivar(derivacion, (await this.ultimoDelNegocio(m))?.createdAt));
      if (!respuesta && turismo.armar && alta && canal) return alta.empezar(m, canal, { turismo: true });
      if (!respuesta) {
        const s = await this.saludoDe(alta, turismo.es, titulos);
        return this.enviarBloques(m, [s.texto], menu, { primeroYa: true, titulos: s.titulos });
      }
      return this.enviarBloques(m, partirEnBloques(respuesta), menu, { primeroYa: true, titulos });
    }
    if (turismo.armar && alta && canal) return alta.empezar(m, canal, { turismo: true });
    const s = await this.saludoDe(alta, turismo.es, titulos);
    return this.enviarBloques(m, [s.texto], menu, { titulos: s.titulos });
  }

  /** La página de turismo: arranca el alta o, si con este número ya hay un espacio hecho (se crea uno solo por número), el pedido pasa al equipo. */
  private presentarTurismo(m: MensajeEntrante, cfg: MarketingWhatsappBot, alta: AltaWhatsappService, canal: CanalDeAlta, conTienda: boolean): Promise<void> {
    return conTienda ? this.derivar(m, cfg, MOTIVO_TURISMO_CON_TIENDA, TURISMO_CON_TIENDA) : alta.empezar(m, canal, { turismo: true });
  }

  /**
   * ¿Esta charla es con alguien de turismo? `es`: sí, la charla va en ese contexto. `presentar`: es la primera vez que se
   * sabe, así que toca presentarle la página de turismo. `armar`: todavía no la creó, así que un saludo vuelve al alta. Lo es si ya quedó así en un alta anterior, si en este mensaje
   * nombra turismo o traslados, si el equipo se lo dijo en la charla, o si su número está en la lista del super panel. Quien dijo que no lo es (o ya creó una
   * tienda con este número: `conTienda`) vuelve a entrar solo si lo dice ahora y no está hablando de vender productos ("souvenirs para el
   * turismo"). Antes no entraba nunca y la IA le daba vueltas con que Órbita es para tiendas con stock (19/12/2026).
   */
  private async turismoDelChat(m: MensajeEntrante, cfg: MarketingWhatsappBot, alta: AltaWhatsappService): Promise<{ es: boolean; presentar: boolean; armar: boolean; conTienda: boolean }> {
    const no = { es: false, presentar: false, armar: false, conTienda: false };
    try {
      const previo = await alta.turismoDe(m);
      if (previo.es) return { ...no, es: true, armar: !previo.creada };
      const loNombra = m.esTexto && !m.opcionId && mencionaTurismo(m.texto);
      const si = { es: true, presentar: true, armar: true, conTienda: previo.creada };
      if (previo.descartado) return loNombra && !vendeProductos(m.texto) ? si : { ...no, conTienda: previo.creada };
      return loNombra || (await this.elEquipoSabeQueEsTurismo(m, cfg)) ? si : no;
    } catch (e) {
      // Ante la duda, la charla sigue como siempre: no saber el rubro no puede dejar a alguien sin respuesta.
      this.logger.warn(`No se pudo ver si ${m.conversationId} es de turismo: ${describeError(e)}`);
      return no;
    }
  }

  /**
   * Una tienda a la que le escribimos (captación). A la primera respuesta, la presentación de a un mensaje; después, un
   * "sí" arranca el alta y un "lo voy a pensar" se despide dejando el Instagram. Devuelve false si sigue Orbi como siempre.
   */
  private async atenderCaptada(
    m: MensajeEntrante, primera: boolean, ultimo: { text: string } | null, alta: AltaWhatsappService | null, canal: CanalDeAlta | null,
  ): Promise<boolean> {
    const texto = m.texto ?? '';
    // El botón «Quiero probar» de H, I y J (18/12) o «Quiero mi tienda» de K a N (19/12) vale aunque antes hayan escrito otra
    // cosa: arranca el alta. «Ver demo» y «Ver tienda real» ya se contestaron (mostrarEjemplo), «Contame más» lo contesta
    // Orbi (sigue abajo) y «No me interesa» ya se tomó como baja (CaptacionService.alResponder).
    const empieza = [QUIERO_PROBAR, QUIERO_MI_TIENDA].find((b) => esBotonDeCaptacion(texto, b as typeof QUIERO_PROBAR));
    if (!primera && empieza) {
      const ofrecimos = await this.prisma.message.findFirst({
        where: { conversationId: m.conversationId, sender: 'STORE', text: { contains: `"${empieza}"` } },
        select: { id: true },
      });
      if (ofrecimos) {
        if (alta && canal) await alta.empezar(m, canal);
        else await this.enviarBloques(m, [aLaWeb(this.enlaces().sitio, DIAS_PRUEBA)], []);
        return true;
      }
    }
    // Las plantillas explicativas (E, F, G, desde el 17/12) ya dijeron qué es, cuánto sale y dónde vernos, y pidieron un
    // «Quiero probar»: a la primera respuesta no va la presentación. Un sí arranca el alta; lo demás lo contesta Orbi,
    // que tiene el mensaje en la charla.
    if (primera && ultimo && esExplicativa(ultimo.text)) {
      if (loVaAPensar(texto)) {
        await this.enviarBloques(m, [DESPEDIDA_PENSARLO_SIN_IG], []);
        return true;
      }
      if (esUnNo(texto)) {
        await this.enviarBloques(m, [DESPEDIDA_NO], []);
        return true;
      }
      if (quiereProbar(texto)) {
        if (alta && canal) await alta.empezar(m, canal);
        else await this.enviarBloques(m, [aLaWeb(this.enlaces().sitio, DIAS_PRUEBA)], []);
        return true;
      }
      return false;
    }
    if (loVaAPensar(texto)) {
      // Una sola vez: si ya le pasamos el Instagram, que conteste Orbi.
      const ya = await this.prisma.message.findFirst({ where: { conversationId: m.conversationId, sender: 'STORE', text: { contains: INSTAGRAM } }, select: { id: true } });
      if (ya) return false;
      await this.enviarBloques(m, [DESPEDIDA_PENSARLO], []);
      return true;
    }
    if (primera) {
      // Pide la tienda o pregunta el precio: se le contesta eso, sin la presentación.
      if ((alta && esPedidoDeAlta(texto)) || preguntaElPrecio(texto)) return false;
      // Pasa el link de la tienda que ya tiene: la presentación le explicaría lo que ya hace. Le contesta la IA, que lo sabe.
      if (tiendaPropiaEn(texto) !== undefined) return false;
      // Un "no" a una oferta ("¿les paso una de ejemplo?") es un no. A "¿tienen página?" sigue la charla.
      if (esUnNo(texto) && ultimo && esOfertaDeTienda(ultimo.text)) {
        await this.enviarBloques(m, [DESPEDIDA_NO], []);
        return true;
      }
      const enlaces = this.enlaces();
      await this.enviarBloques(m, bloquesDeRespuesta({ demo: enlaces.demoTienda, sitio: enlaces.sitio, dias: alta?.diasDePrueba ?? DIAS_PRUEBA, alta: !!alta }), []);
      return true;
    }
    if (alta && canal && ultimo && (esElUltimoBloque(ultimo.text) || ultimo.text.endsWith(OFRECE_ARMARLA)) && esSi(texto)) {
      await alta.empezar(m, canal);
      return true;
    }
    return false;
  }

  /** «Ver demo» y «Ver tienda real», los botones de la captación: el link y la pregunta de si le armamos la suya. */
  private async mostrarEjemplo(m: MensajeEntrante, alta: AltaWhatsappService | null): Promise<boolean> {
    const texto = m.texto ?? '';
    const demo = esBotonDeCaptacion(texto, VER_DEMO);
    if (!demo && !esBotonDeCaptacion(texto, VER_TIENDA_REAL)) return false;
    const enlaces = this.enlaces();
    const dias = alta?.diasDePrueba ?? DIAS_PRUEBA;
    const bloques = demo
      ? bloquesDeLaDemo({ demoTienda: enlaces.demoTienda.replace('demo-moda', (await this.captacion?.demoPara(m.waId)) ?? 'demo-moda'), demoPanel: enlaces.demoPanel, dias })
      : bloquesDeTiendaReal({ tienda: await this.unaTiendaReal(enlaces.sitio), sitio: enlaces.sitio, dias });
    await this.enviarBloques(m, bloques, [OPCION.EMPEZAR, OPCION.PRECIOS, OPCION.PERSONA], { titulos: alta ? { [OPCION.EMPEZAR]: 'Crear mi tienda' } : undefined });
    return true;
  }

  /**
   * Una tienda cualquiera del directorio público (en línea, con productos y sin ocultar), primero las que tienen dominio
   * propio. Si se pausa o se oculta, deja de salir sola. null si no hay ninguna o falló: va el directorio entero.
   */
  private async unaTiendaReal(sitio: string): Promise<{ nombre: string; url: string } | null> {
    try {
      const { stores } = (await this.tiendas?.getDirectory()) ?? { stores: [] };
      const conDominio = stores.filter((t) => t.domain);
      const entre = conDominio.length ? conDominio : stores;
      const t = entre[Math.floor(Math.random() * entre.length)];
      if (!t) return null;
      const url = t.domain ? `https://${t.domain}/` : `https://${t.subdomain}.${new URL(sitio).hostname.replace(/^www\./, '')}/`;
      return { nombre: t.name, url };
    } catch (e) {
      this.logger.warn(`No se pudo elegir una tienda real para mostrar: ${describeError(e)}`);
      return null;
    }
  }

  /** Cómo habla el alta por WhatsApp: con el mismo envío del bot (queda en la charla, con "escribiendo…"). */
  private canalDeAlta(cfg: MarketingWhatsappBot): CanalDeAlta {
    return {
      escribiendo: (m) => this.mostrarEscribiendo(m),
      texto: (m, texto) => this.enviar(m, texto, null),
      botones: (m, texto, botones) =>
        this.enviar(m, texto, {
          type: 'button',
          body: { text: texto.slice(0, 1024) },
          action: { buttons: botones.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id, title: b.titulo.slice(0, 20) } })) },
        }),
      lista: (m, texto, boton, filas) =>
        this.enviar(m, texto, {
          type: 'list',
          body: { text: texto.slice(0, 1024) },
          action: {
            button: boton.slice(0, 20),
            sections: [{ title: 'Rubros', rows: filas.slice(0, 10).map((f) => ({ id: f.id, title: f.titulo.slice(0, 24), ...(f.descripcion ? { description: f.descripcion.slice(0, 72) } : {}) })) }],
          },
        }),
      derivar: (m, motivo, textos) => this.derivar(m, cfg, motivo, textos),
      avisarAlEquipo: (asunto, html) => this.mandarAlEquipo(cfg, asunto, html),
      otroRubro: (m, rubro, negocio) => this.pedidoDeOtroRubro(m, cfg, rubro, negocio),
      demoPara: async (m) => this.enlaces().demoTienda.replace('demo-moda', (await this.captacion?.demoPara(m.waId)) ?? 'demo-moda'),
      duenosPorWhatsapp: cfg.duenosActivo,
      esTurismo: (m) => this.elEquipoSabeQueEsTurismo(m, cfg),
    };
  }

  private async aceptoLaDemo(m: MensajeEntrante): Promise<Opcion | null> {
    if (!m.esTexto || !m.texto || !esSi(m.texto)) return null;
    const ultimo = await this.ultimoDelNegocio(m);
    return ultimo?.viaOrbi && ultimo.text.trim().endsWith(OFRECE_DEMO) ? OPCION.DEMO : null;
  }

  private ultimoDelNegocio(m: MensajeEntrante) {
    return this.ultimoDelNegocioPorId(m.businessId, m.conversationId);
  }

  private ultimoDelNegocioPorId(businessId: string, conversationId: string) {
    return this.prisma.message.findFirst({
      where: { conversationId, conversation: { businessId }, sender: 'STORE' },
      orderBy: { createdAt: 'desc' },
      select: { viaOrbi: true, text: true, createdAt: true },
    });
  }

  private async responderOpcion(m: MensajeEntrante, cfg: MarketingWhatsappBot, opcion: Opcion, titulos?: Titulos): Promise<void> {
    const r = respuestaDe(opcion, this.enlaces(), await this.precios());
    // Las tarjetas son de Instagram: en WhatsApp alcanza con el texto de al lado, que ya trae los enlaces.
    const textos = r.piezas.flatMap((p) => ('texto' in p ? [p.texto] : []));
    if (r.derivar) return this.derivar(m, cfg, MOTIVO_PIDIO_PERSONA, textos);
    return this.enviarBloques(m, textos, r.siguientes, { titulos });
  }

  /** Varios mensajes cortos con "escribiendo…" antes de cada uno; los botones van en el último. */
  private async enviarBloques(m: MensajeEntrante, textos: string[], siguientes: Opcion[], o: { primeroYa?: boolean; titulos?: Titulos } = {}): Promise<void> {
    for (let i = 0; i < textos.length; i++) {
      if (i > 0 || !o.primeroYa) {
        await this.mostrarEscribiendo(m);
        await dormir(pausaDeEscritura(textos[i], this.config));
      }
      await this.enviarTexto(m, textos[i], i === textos.length - 1 ? siguientes : [], o.titulos);
    }
  }

  private async derivar(m: MensajeEntrante, cfg: MarketingWhatsappBot, motivo: string, textos: string[]): Promise<void> {
    await this.enviarBloques(m, textos, []);
    await this.prisma.conversation.updateMany({
      where: { id: m.conversationId, businessId: m.businessId },
      data: { botEstado: 'DERIVADO', botMotivo: motivo, botCambiadoAt: new Date(), isUnread: true },
    });
    await this.avisarQueLaPaso(m, motivo);
    await this.avisarAlEquipo(cfg, m, motivo);
  }

  /** Igual que en Instagram (ver InstagramVentasService.atenderDerivada). Devuelve true si el bot vuelve a atender. */
  private async atenderDerivada(m: MensajeEntrante, cfg: MarketingWhatsappBot, ultimo: Awaited<ReturnType<typeof this.ultimoDelNegocio>>): Promise<boolean> {
    if (!ultimo?.viaOrbi) return false;
    const reciente = Date.now() - new Date(ultimo.createdAt).getTime() < PLAZO_DERIVADO_MS;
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

  /**
   * Pidió un rubro que el alta por WhatsApp no crea (turnos, gimnasio, alquileres). Se le dice qué se puede crear hoy por
   * acá, la charla pasa al equipo (como al derivar: el bot deja de contestar ahí) y llega un correo a la lista de avisos
   * con el pedido: quién es, su número, el rubro, el nombre del negocio si lo dio y lo que escribió.
   */
  private async pedidoDeOtroRubro(m: MensajeEntrante, cfg: MarketingWhatsappBot, rubro: OtroRubro, negocio?: string): Promise<void> {
    const { nombre: modulo, pide } = OTROS_RUBROS[rubro];
    await this.enviarBloques(m, textosDeOtroRubro(pide), []);
    const motivo = `${MOTIVO_OTRO_RUBRO} (${modulo})`;
    await this.prisma.conversation.updateMany({
      where: { id: m.conversationId, businessId: m.businessId },
      data: { botEstado: 'DERIVADO', botMotivo: motivo, botCambiadoAt: new Date(), isUnread: true },
    });
    await this.avisarQueLaPaso(m, motivo);
    if (!this.mail || cfg.correosAviso.length === 0) return;
    const cliente = await this.prisma.customer.findFirst({ where: { id: m.customerId, businessId: m.businessId }, select: { firstName: true } });
    const quien = cliente?.firstName ?? 'Alguien';
    const sitio = (this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site').replace(/\/+$/, '');
    const html = `<p>${escaparHtml(quien)} (+${escaparHtml(m.waId)}) quiere crear un negocio de <strong>${escaparHtml(modulo)}</strong> por el WhatsApp de Órbita, y eso todavía no se crea por WhatsApp.</p>`
      + (negocio ? `<p>Nombre del negocio: ${escaparHtml(negocio.slice(0, 100))}</p>` : '')
      + (m.texto ? `<p>Lo que escribió: «${escaparHtml(m.texto.slice(0, 500))}»</p>` : '')
      + '<p>Orbi le dijo que por ahora desde el chat se crean tiendas online y que el equipo le escribe con una solución. '
      + 'Respondele desde la app WhatsApp Business del celular de la empresa: el bot ya no contesta en esa charla. '
      + `Para volver a ponerlo, entrá a <a href="${sitio}/superadmin?seccion=marketing">Superadmin → Marketing → WhatsApp</a>. WhatsApp deja contestar dentro de las 24 horas de su último mensaje.</p>`;
    await this.mandarAlEquipo(cfg, `WhatsApp: ${quien} quiere ${modulo} (no se crea por WhatsApp)`, html);
  }

  /** Un correo a la lista de avisos del super panel. */
  private async mandarAlEquipo(cfg: MarketingWhatsappBot, asunto: string, html: string): Promise<void> {
    if (!this.mail) return;
    for (const correo of cfg.correosAviso) {
      try {
        await this.mail.sendCustomEmail(correo, asunto, html);
      } catch (e) {
        this.logger.warn(`No se pudo avisar a ${correo}: ${describeError(e)}`);
      }
    }
  }

  /** Un dueño que escribe al WhatsApp de Órbita pidió consulta humana: pausa a Orbi en esa charla y avisa por mail. */
  async derivarDuenoAHumano(
    empresaId: string,
    tiendaId: string,
    waId: string,
    nombreDueno: string | null,
    texto: string,
  ): Promise<boolean> {
    if ((await this.negocioId()) !== empresaId) return false;
    const variantes = variantesWaId(waId);
    const buscados = variantes.length > 0 ? variantes : [waId];
    const ahora = new Date();

    let conv = await this.prisma.conversation.findFirst({
      where: { businessId: empresaId, customer: { whatsappId: { in: buscados } } },
      orderBy: { updatedAt: 'desc' },
      select: { id: true },
    });

    if (!conv) {
      let customer = await this.prisma.customer.findFirst({
        where: { businessId: empresaId, whatsappId: { in: buscados } },
        select: { id: true },
      });
      if (!customer) {
        customer = await this.prisma.customer.create({
          data: {
            businessId: empresaId,
            firstName: nombreDueno?.trim() || `+${waId}`,
            phone: `+${waId}`,
            whatsappId: waId,
            isChatContact: true,
          },
          select: { id: true },
        });
      }
      conv = await this.prisma.conversation.create({
        data: {
          businessId: empresaId,
          customerId: customer.id,
          botEstado: 'PAUSADO',
          botMotivo: MOTIVO_PIDIO_PERSONA,
          botCambiadoAt: ahora,
          isUnread: true,
        },
        select: { id: true },
      });
    } else {
      await this.prisma.conversation.updateMany({
        where: { id: conv.id, businessId: empresaId },
        data: {
          botEstado: 'PAUSADO',
          botMotivo: MOTIVO_PIDIO_PERSONA,
          botCambiadoAt: ahora,
          isUnread: true,
          isArchived: false,
        },
      });
    }

    if (texto.trim() && this.prisma.message?.create) {
      await this.prisma.message
        .create({
          data: {
            conversationId: conv.id,
            sender: 'CUSTOMER',
            text: texto.trim().slice(0, 4000),
            channel: 'WHATSAPP',
            createdAt: ahora,
          },
        })
        .catch(() => undefined);
    }

    const [cfg, tienda, dueno] = await Promise.all([
      this.leer(empresaId),
      this.prisma.business.findUnique({ where: { id: tiendaId }, select: { name: true, subdomain: true } }),
      this.prisma.member.findFirst({
        where: { businessId: tiendaId, role: { name: 'owner' }, status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
        select: { name: true, email: true },
      }),
    ]);

    const principal = (this.config.get<string>('ALERTAS_PLATAFORMA_EMAIL') ?? 'contacto@orbita-corp.com').trim();
    const destinatarios = [...new Set([principal, ...(cfg?.correosAviso ?? [])].map((c) => c.trim()).filter(Boolean))];
    if (this.mail && destinatarios.length > 0) {
      const sitio = (this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site').replace(/\/+$/, '');
      const nombreNegocio = tienda?.name ?? 'Negocio en Órbita';
      const urlNegocio = tienda?.subdomain ? `https://${tienda.subdomain}.orbita.site` : '';
      const nombrePersona = dueno?.name ?? nombreDueno ?? 'Dueño/a';
      const emailCuenta = dueno?.email ?? '';
      const html =
        `<p><strong>${escaparHtml(nombrePersona)}</strong> de <strong>${escaparHtml(nombreNegocio)}</strong> (+${escaparHtml(waId)}` +
        `${emailCuenta ? ` · ${escaparHtml(emailCuenta)}` : ''}) pidió <strong>consulta humana</strong> por WhatsApp.</p>` +
        (urlNegocio ? `<p>Página: <a href="${escaparHtml(urlNegocio)}">${escaparHtml(urlNegocio)}</a></p>` : '') +
        (texto.trim() ? `<p>Mensaje: «${escaparHtml(texto.trim().slice(0, 800))}»</p>` : '') +
        '<p>Orbi dejó de responder en ese chat para que puedas atender directo desde WhatsApp Business. ' +
        `Para reactivar a Orbi más adelante, entrá a <a href="${sitio}/superadmin?seccion=marketing">Superadmin → Marketing → WhatsApp</a>.</p>`;
      const asunto = `WhatsApp: ${nombreNegocio} pidió consulta humana`;
      for (const correo of destinatarios) {
        try {
          await this.mail.sendCustomEmail(correo, asunto, html);
        } catch (e) {
          this.logger.warn(`No se pudo avisar consulta humana a ${correo}: ${describeError(e)}`);
        }
      }
    }
    // Y al teléfono del equipo (la app es del equipo). Nunca tira.
    await this.equipo?.avisar({
      ...avisoAlPasarla({ id: conv.id, canal: 'WhatsApp', nombre: nombreDueno }, MOTIVO_PIDIO_PERSONA, texto),
      titulo: `${tienda?.name ?? 'Un negocio'} pide hablar con una persona`,
      cuerpo: texto.trim() ? `Por WhatsApp: ${citar(texto)}` : 'Hay que responderle por WhatsApp. Orbi ya no responde en esa conversación.',
    });
    return true;
  }

  private async avisarAlEquipo(cfg: MarketingWhatsappBot, m: MensajeEntrante, motivo: string): Promise<void> {
    const cliente = await this.prisma.customer.findFirst({ where: { id: m.customerId, businessId: m.businessId }, select: { firstName: true } });
    const nombre = cliente?.firstName ?? 'Alguien';
    if (!this.mail || cfg.correosAviso.length === 0) return;
    const sitio = (this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site').replace(/\/+$/, '');
    const html = `<p>${escaparHtml(nombre)} (+${escaparHtml(m.waId)}) escribió al WhatsApp de Órbita. ${escaparHtml(motivo)}</p>`
      + (m.texto ? `<p>Su último mensaje: «${escaparHtml(m.texto.slice(0, 500))}»</p>` : '')
      + '<p>Respondele desde la app WhatsApp Business del celular de la empresa: el bot ya no contesta en esa charla. '
      + `Para volver a ponerlo, entrá a <a href="${sitio}/superadmin?seccion=marketing">Superadmin → Marketing → WhatsApp</a>. WhatsApp deja contestar dentro de las 24 horas de su último mensaje.</p>`;
    for (const correo of cfg.correosAviso) {
      try {
        await this.mail.sendCustomEmail(correo, `WhatsApp: ${nombre} quiere hablar con alguien`, html);
      } catch (e) {
        this.logger.warn(`No se pudo avisar a ${correo}: ${describeError(e)}`);
      }
    }
  }

  // ── Socios: datos internos ────────────────────────────────────────────────

  private async atenderSocio(m: MensajeEntrante, cfg: MarketingWhatsappBot, socio: { nombre: string; numero: string }): Promise<void> {
    if (!m.esTexto || !m.texto) {
      await this.enviarTexto(m, 'Por ahora solo leo texto: escribime la pregunta.', []);
      return;
    }
    const desde = new Date(Date.now() - DIA_MS);
    const hoy = await this.prisma.message.count({ where: { conversationId: m.conversationId, viaOrbi: true, createdAt: { gte: desde } } });
    if (hoy >= PREGUNTAS_DE_SOCIO_POR_DIA) {
      await this.enviarTexto(m, 'Llegamos al tope de preguntas de hoy. Mañana sigo; mientras tanto, todo está en el super panel.', []);
      return;
    }
    await this.mostrarEscribiendo(m);

    const previos = await this.prisma.message.findMany({
      where: { conversationId: m.conversationId, conversation: { businessId: m.businessId } },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: { sender: true, text: true },
    });
    const historial: LlmMessage[] = previos.reverse().map((x) => ({ role: x.sender === 'CUSTOMER' ? 'user' : 'assistant', content: x.text }));
    if (historial.length === 0 || historial[historial.length - 1].role !== 'user') historial.push({ role: 'user', content: m.texto });

    const datos = new DatosInternos(this.prisma, () => this.negocioId(), sociosDe(cfg.socios).map((s) => s.numero));
    const mensajes: LlmMessage[] = [{ role: 'system', content: promptDeSocios(socio.nombre || null) }, ...historial];
    const corte = AbortSignal.timeout(ESPERA_SOCIOS_MS);
    let texto = '';
    try {
      for (let vuelta = 1; vuelta <= VUELTAS_MAX_SOCIOS; vuelta++) {
        const v = vueltaDeTools();
        let textoVuelta = '';
        let pidioTools = false;
        for await (const ev of this.llm.streamChat({ messages: mensajes, tools: HERRAMIENTAS_DE_SOCIOS, signal: corte })) {
          if (ev.type === 'text') textoVuelta += ev.chunk;
          else if (ev.type === 'tool_call') {
            pidioTools = true;
            v.responder(ev.call, JSON.stringify(await datos.ejecutar(ev.call.name, ev.call.arguments)));
          }
        }
        texto = textoVuelta;
        if (!pidioTools) break;
        v.volcarEn(mensajes);
      }
    } catch (e) {
      this.logger.warn(`La IA no respondió al socio en ${m.conversationId}: ${describeError(e)}`);
    }
    const limpio = texto.trim();
    const partes = partirParaWhatsapp(limpio || 'No pude armar la respuesta ahora. Probá de nuevo en un rato, o preguntámelo de otra forma.');
    for (const parte of partes) await this.enviarTexto(m, parte, []);
  }

  // ── Envío ─────────────────────────────────────────────────────────────────

  private async mostrarEscribiendo(m: MensajeEntrante): Promise<void> {
    const entrante = await this.prisma.message.findUnique({ where: { id: m.messageId }, select: { externalId: true, conversationId: true } });
    if (entrante?.externalId && entrante.conversationId === m.conversationId) await this.whatsapp.mostrarEscribiendo(m.businessId, entrante.externalId);
  }

  /**
   * Un texto y, si hay siguientes, las opciones: hasta 3 van como botones y más de 3 como lista (WhatsApp no deja más
   * de 3 botones). Si WhatsApp no acepta el interactivo, sale el texto solo (que ya nombra las opciones).
   */
  private enviarTexto(m: MensajeEntrante, texto: string, siguientes: Opcion[], titulos?: Titulos): Promise<void> {
    const t = texto.slice(0, MAX_TEXTO);
    return this.enviar(m, t, siguientes.length > 0 ? interactivoDe(t, siguientes, titulos) : null);
  }

  /** Manda un texto, o un interactivo (botones o lista) con ese texto, y lo deja guardado en la charla. */
  private async enviar(m: MensajeEntrante, texto: string, interactivo: Record<string, unknown> | null): Promise<void> {
    const t = texto.slice(0, MAX_TEXTO);
    let externalId: string;
    if (interactivo) {
      try {
        externalId = await this.whatsapp.enviarInteractivo(m.businessId, m.conversationId, m.waId, interactivo);
      } catch (e) {
        if (e instanceof UnprocessableEntityException) throw e;
        this.logger.warn(`WhatsApp no aceptó las opciones en ${m.conversationId}; va solo el texto: ${describeError(e)}`);
        externalId = await this.whatsapp.enviarTexto(m.businessId, m.conversationId, m.waId, t);
      }
    } else {
      externalId = await this.whatsapp.enviarTexto(m.businessId, m.conversationId, m.waId, t);
    }
    await this.prisma.message.create({
      data: { conversationId: m.conversationId, sender: 'STORE', text: t, channel: 'WHATSAPP', externalId, viaOrbi: true, deliveryStatus: 'sent' },
    });
    await this.prisma.conversation.updateMany({ where: { id: m.conversationId, businessId: m.businessId }, data: { updatedAt: new Date() } });
  }

  // ── IA para clientes ──────────────────────────────────────────────────────

  private async quedaIa(businessId: string, conversationId: string): Promise<boolean> {
    const desde = new Date(Date.now() - DIA_MS);
    const [enLaCharla, enElDia] = await Promise.all([
      this.prisma.message.count({ where: { conversationId, conversation: { businessId }, viaOrbi: true, createdAt: { gte: desde } } }),
      this.prisma.message.count({ where: { channel: 'WHATSAPP', viaOrbi: true, createdAt: { gte: desde }, conversation: { businessId } } }),
    ]);
    if (enElDia >= IA_POR_DIA) await this.equipo?.avisar(avisoSinCupo('WhatsApp', IA_POR_DIA));
    return enLaCharla < IA_POR_CHARLA && enElDia < IA_POR_DIA;
  }

  /** Una nota de voz, a texto: en la charla queda lo que dijo. null si no se pudo (sigue como antes: la ve el equipo). */
  private async escuchar(m: MensajeEntrante): Promise<MensajeEntrante | null> {
    if (!m.audio || !this.transcripcion || !(await this.quedaIa(m.businessId, m.conversationId))) return null;
    try {
      const bajado = await this.whatsapp.bajarAudio(m.businessId, m.audio.mediaId, MAX_BYTES_AUDIO);
      if (!bajado || bajado === 'largo') return null;
      const t = await this.transcripcion.transcribir(bajado.bytes, bajado.mime || m.audio.mime);
      if (!t?.texto) return null;
      await this.prisma.message.updateMany({ where: { id: m.messageId, conversationId: m.conversationId }, data: { text: `${MARCA_NOTA_DE_VOZ} ${t.texto}` } });
      return { ...m, esTexto: true, texto: t.texto };
    } catch (e) {
      this.logger.warn(`No se pudo escuchar un audio en ${m.conversationId}: ${describeError(e)}`);
      return null;
    }
  }

  /**
   * La respuesta de la IA (o la marca para pasarlo al equipo: ver derivacionDe), o null si falló o no dijo nada.
   * `indicacion`: va al final de la charla en lugar de su último mensaje, que ya está contestado (retomar).
   */
  private async preguntarIa(m: MensajeEntrante, altaPorChat?: { dias: number; marcaTurismo?: boolean }, turismo = false, indicacion?: string, muestra?: SituacionDeLaMuestra): Promise<string | null> {
    const previos = await this.prisma.message.findMany({
      where: { conversationId: m.conversationId, conversation: { businessId: m.businessId }, channel: 'WHATSAPP' },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: { sender: true, text: true },
    });
    const historial: LlmMessage[] = previos.reverse().map((x) => ({ role: x.sender === 'CUSTOMER' ? 'user' : 'assistant', content: x.text }));
    if (indicacion) historial.push({ role: 'user', content: indicacion });
    else if (historial.length === 0 || historial[historial.length - 1].role !== 'user') historial.push({ role: 'user', content: m.texto ?? '' });

    const corte = AbortSignal.timeout(ESPERA_IA_MS);
    let texto = '';
    try {
      const ventas = promptDeVentas(this.enlaces(), await this.precios(), 'WhatsApp', altaPorChat, await this.preciosTurnos(), await this.trasladosAbierto());
      // Pasó el link de su tienda, en este mensaje o antes en la charla.
      const suTienda = previos.filter((x) => x.sender === 'CUSTOMER').map((x) => tiendaPropiaEn(x.text)).find((x) => x !== undefined);
      const sobreLaPersona = turismo ? SABE_DE_TURISMO : muestra ? muestra.contexto : suTienda !== undefined ? sabeQueTieneTienda(suTienda) : null;
      const sistema = sobreLaPersona ? `${ventas}\n\nIMPORTANTE, sobre la persona que te escribe: ${sobreLaPersona}` : ventas;
      for await (const ev of this.llm.streamChat({ messages: [{ role: 'system', content: sistema }, ...historial], signal: corte })) {
        if (ev.type === 'text') texto += ev.chunk;
      }
    } catch (e) {
      this.logger.warn(`La IA no respondió en ${m.conversationId}: ${describeError(e)}`);
      return null;
    }
    const limpio = texto.replace(/\*+/g, '').trim();
    return limpio || null;
  }

  // ── Datos de Órbita ───────────────────────────────────────────────────────

  private enlaces() {
    return enlacesDe(this.config.get<string>('FRONTEND_URL') ?? 'https://orbita.site', 'whatsapp');
  }

  private async precios(): Promise<Precios> {
    const o = await this.suscripciones.ofertaPublica();
    return {
      base: o.list.base,
      avanzado: o.list.avanzado,
      campania: o.campaign ? { base: o.campaign.priceBase, avanzado: o.campaign.priceAdvanced, meses: o.campaign.months } : null,
    };
  }

  /** Traslados, con el mismo interruptor del alta web: cerrado (o si algo falla), la IA no cuenta sus planes. */
  private async trasladosAbierto(): Promise<boolean> {
    try {
      return (await leerModulosAlta(this.prisma)).traslados;
    } catch {
      return false;
    }
  }

  /**
   * Los precios de Turnos, solo si Turnos está abierto en el superadmin (el mismo interruptor del alta web): con eso la IA
   * explica Turnos y sus planes. Cerrado (o si algo falla), null: la IA dice lo de siempre ("es lo próximo que llega").
   */
  private async preciosTurnos(): Promise<PreciosTurnos | null> {
    try {
      if (!(await leerModulosAlta(this.prisma)).turnos) return null;
      return (await this.suscripciones.ofertaPublica()).turnos ?? null;
    } catch {
      return null;
    }
  }
}

/** Títulos propios de WhatsApp para algunas opciones (ej. "Crear mi tienda" en vez de "Empezar ahora"). */
type Titulos = Partial<Record<Opcion, string>>;

/** El mensaje interactivo de WhatsApp para un texto con opciones: botones (hasta 3) o lista. */
export function interactivoDe(texto: string, opciones: Opcion[], titulos?: Titulos): Record<string, unknown> {
  const cuerpo = { text: texto.slice(0, 1024) };
  const titulo = (o: Opcion) => titulos?.[o] ?? TITULO_OPCION[o];
  if (opciones.length <= 3) {
    return {
      type: 'button',
      body: cuerpo,
      action: { buttons: opciones.map((o) => ({ type: 'reply', reply: { id: o, title: titulo(o).slice(0, 20) } })) },
    };
  }
  return {
    type: 'list',
    body: cuerpo,
    action: { button: 'Ver opciones', sections: [{ title: 'Órbita', rows: opciones.slice(0, 10).map((o) => ({ id: o, title: titulo(o).slice(0, 24) })) }] },
  };
}
