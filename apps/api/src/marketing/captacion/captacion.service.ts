import { Injectable, Logger, Optional, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MarketingLead, MarketingWhatsappBot } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../../mail/mail.service';
import { WhatsappService, variantesWaId } from '../../whatsapp/whatsapp.service';
import { numeroWhatsApp } from '../../whatsapp/plantillas';
import { describeError } from '../../common/utils/describe-error.util';
import { escaparHtml } from '../../common/utils/html';
import { diaYHoraArgentina, fechaArgentina, inicioDeDiaArgentina } from '../../common/utils/hora-argentina';
import { LeadsService } from '../leads/leads.service';
import {
  NOMBRE_RECORDATORIO, PIE, VARIANTES, VARIANTES_ANTERIORES, variantesParaEnviar, ejemploDe, esBaja, esRespuestaAutomatica, mensajeDeVariante, mensajeRecordatorio,
  plantillaDeVariante, plantillaRecordatorioCaptacion,
} from './mensajes';

// Captación de tiendas por WhatsApp (docs/marketing/CAPTACION-WHATSAPP.md). Desde el número de la empresa, a las tiendas
// de la lista de leads que DIERON PERMISO: N nuevas por día, un solo recordatorio a los 3 días, y BAJA para siempre. Se
// frena sola si piden la baja demasiados, si Meta baja la calidad del número o si Meta rechaza un envío, porque ese
// número es el mismo que atiende el alta, a los dueños y los reportes.

const NEGOCIO_POR_DEFECTO = 'negocio';
const HORA_MS = 3_600_000;
const RECORDAR_DESDE_MS = 72 * HORA_MS;
const RECORDAR_HASTA_MS = 7 * 24 * HORA_MS;
// Dos tandas, cuando los comercios están abriendo (a la mañana y después de la siesta). Cada una con su cupo.
const TANDAS = [{ desde: '09:00', hasta: '11:00', manana: true }, { desde: '17:00', hasta: '19:00', manana: false }];
// Tandas de recuperación, por día (fecha argentina). El 17/12 no salió nada mientras Meta revisaba las plantillas nuevas
// (E, F, G): el 18/12 se mandan las dos de ese día una hora antes de las de hoy (pedido de Mateo). Cada tanda cuenta su
// cupo desde su propio "desde", así que no se pisan con la de la hora siguiente.
const TANDAS_EXTRA: Record<string, { desde: string; hasta: string; manana: boolean }[]> = {
  '2026-12-18': [{ desde: '08:00', hasta: '09:00', manana: true }, { desde: '16:00', hasta: '17:00', manana: false }],
};
const HORA_RESUMEN = '20:00';
const ULTIMOS_PARA_EL_FRENO = 20;
const BAJAS_QUE_FRENAN = 2;
export const DIAS_DE_PRUEBA_POR_DEFECTO = 25;
/** Errores de Meta que son de ese número y no del envío en general: se anota en el lead y se sigue con el siguiente. */
const ERRORES_DEL_DESTINATARIO = [131026, 131030, 131045, 131049, 131050];

/** El orden de la primera vuelta: primero Iguazú y alrededores. Lo que no está va al final. */
const ORDEN_DE_LOCALIDADES = [
  'puerto iguazu', 'puerto esperanza', 'puerto libertad', 'wanda', 'eldorado', 'montecarlo', 'posadas', 'obera',
];

const sinAcentos = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function ordenDe(localidad: string): number {
  const i = ORDEN_DE_LOCALIDADES.indexOf(sinAcentos(localidad));
  return i === -1 ? ORDEN_DE_LOCALIDADES.length : i;
}

/** El celular al que se le escribe, o null si el teléfono cargado no se puede interpretar. */
export function numeroDelLead(l: { telefono: string | null; whatsappUrl: string | null }): string | null {
  const delLink = /wa\.me\/(549\d{10})$/.exec(l.whatsappUrl ?? '')?.[1];
  return delLink ?? numeroWhatsApp(l.telefono);
}

// También las de antes: un envío de esas que falla se sigue anotando en su lead.
const NOMBRES_PRIMEROS = [...VARIANTES, ...VARIANTES_ANTERIORES].map((v) => v.nombre);

const ultimos10 = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '').slice(-10);

type Candidato = MarketingLead & { numero: string };

@Injectable()
export class CaptacionService {
  private readonly logger = new Logger(CaptacionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsappService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly leads?: LeadsService,
  ) {}

  private get dias(): number {
    const n = Number(this.config.get<string>('ALTA_WHATSAPP_DIAS_PRUEBA') ?? DIAS_DE_PRUEBA_POR_DEFECTO);
    return Number.isFinite(n) && n > 0 ? n : DIAS_DE_PRUEBA_POR_DEFECTO;
  }

  private async empresa(): Promise<{ businessId: string; cfg: MarketingWhatsappBot | null; conectado: string | null } | null> {
    const subdominio = this.config.get<string>('MARKETING_NEGOCIO')?.trim().toLowerCase() || NEGOCIO_POR_DEFECTO;
    const n = await this.prisma.business.findFirst({ where: { subdomain: subdominio, deletedAt: null }, select: { id: true } });
    if (!n) return null;
    const [cfg, conexion] = await Promise.all([
      this.prisma.marketingWhatsappBot.findUnique({ where: { businessId: n.id } }),
      this.prisma.whatsappConnection.findUnique({ where: { businessId: n.id }, select: { status: true, phoneNumberId: true } }),
    ]);
    return { businessId: n.id, cfg, conectado: conexion?.status === 'ACTIVE' ? conexion.phoneNumberId : null };
  }

  /** Con Orbi apagado nadie contestaría las respuestas, ni se anotaría una BAJA: no se envía. */
  private botListo(e: { cfg: MarketingWhatsappBot | null; conectado: string | null }): boolean {
    return !!e.cfg?.activo && !!e.cfg.numero && e.cfg.numero === e.conectado;
  }

  // ── A quién ───────────────────────────────────────────────────────────────

  /** Los números que nunca se tocan: clientes, dueños, socios, números conectados y quien ya nos escribió. */
  private async numerosYaConocidos(businessId: string, cfg: MarketingWhatsappBot | null): Promise<Set<string>> {
    const [tiendas, conexiones, duenos, altas, charlas] = await Promise.all([
      this.prisma.businessConfig.findMany({ where: { whatsapp: { not: null } }, select: { whatsapp: true } }),
      this.prisma.whatsappConnection.findMany({ select: { displayPhone: true } }),
      this.prisma.whatsappOwnerNumber.findMany({ select: { waId: true } }),
      this.prisma.altaWhatsapp.findMany({ where: { businessId }, select: { waId: true } }),
      this.prisma.customer.findMany({ where: { businessId, whatsappId: { not: null }, conversations: { some: { messages: { some: { sender: 'CUSTOMER' } } } } }, select: { whatsappId: true } }),
    ]);
    const socios = Array.isArray(cfg?.socios) ? (cfg.socios as { numero?: string }[]) : [];
    return new Set(
      [
        ...tiendas.map((t) => t.whatsapp),
        ...conexiones.map((c) => c.displayPhone),
        ...duenos.map((d) => d.waId),
        ...altas.map((a) => a.waId),
        ...charlas.map((c) => c.whatsappId),
        ...socios.map((s) => s.numero),
      ]
        .map(ultimos10)
        .filter((d) => d.length === 10),
    );
  }

  /** Las tiendas a las que todavía se les puede escribir, en el orden de envío. Con o sin permiso cargado. */
  private async candidatos(businessId: string, cfg: MarketingWhatsappBot | null): Promise<Candidato[]> {
    const [leads, conocidos] = await Promise.all([
      this.prisma.marketingLead.findMany({
        where: { rubro: 'TIENDA', estado: 'NUEVO', contactado: false, envioAt: null, bajaAt: null, envioError: null, telefono: { not: null } },
        orderBy: [{ createdAt: 'asc' }, { negocio: 'asc' }],
      }),
      this.numerosYaConocidos(businessId, cfg),
    ]);
    const vistos = new Set<string>();
    return leads
      .flatMap((l) => {
        const numero = numeroDelLead(l);
        if (!numero || conocidos.has(ultimos10(numero)) || vistos.has(ultimos10(numero))) return [];
        vistos.add(ultimos10(numero));
        return [{ ...l, numero }];
      })
      .sort((a, b) => ordenDe(a.localidad) - ordenDe(b.localidad));
  }

  // ── El disparo de cada 5 minutos ──────────────────────────────────────────

  /**
   * Manda a lo sumo UN mensaje por corrida (salen espaciados, que es mejor para el número): primero las tiendas nuevas
   * hasta el cupo de la tanda y después los recordatorios. De lunes a sábado, a las 9 y a las 17. Las plantillas se piden a Meta
   * recién cuando alguien la prende.
   */
  async enviarTanda(ahora = new Date()): Promise<{ enviados: number; motivo?: string }> {
    const e = await this.empresa();
    if (!e || !this.botListo(e)) return { enviados: 0, motivo: 'sin-bot' };
    const { businessId, cfg } = e as { businessId: string; cfg: MarketingWhatsappBot };
    // Apagada no se le pide nada a Meta: los textos se revisan antes.
    if (!cfg.captacionActiva) return { enviados: 0, motivo: 'apagada' };
    const aprobadas: typeof VARIANTES = [];
    for (const v of VARIANTES) {
      // Si Meta no deja crear una (por ejemplo, una nueva con botones), esa no sale pero la tanda sigue con las demás.
      const estado = await this.plantilla(businessId, plantillaDeVariante(v)).catch((e: unknown) => {
        this.logger.warn(`Captación: no se pudo pedir ${v.nombre} a Meta — ${describeError(e)}`);
        return null;
      });
      if (estado === 'APPROVED') aprobadas.push(v);
    }
    const recordatorio = await this.plantilla(businessId, plantillaRecordatorioCaptacion());
    if (cfg.captacionPausa) return { enviados: 0, motivo: 'pausada' };
    const { dia, hhmm } = diaYHoraArgentina(ahora);
    const tanda = [...(TANDAS_EXTRA[fechaArgentina(ahora)] ?? []), ...TANDAS].find((t) => hhmm >= t.desde && hhmm < t.hasta);
    if (dia === 0 || !tanda) return { enviados: 0, motivo: 'fuera-de-horario' };
    if (aprobadas.length === 0) return { enviados: 0, motivo: 'plantilla-sin-aprobar' };

    await this.anotarLosQueNoLlegaron(businessId);
    const freno = await this.motivoParaFrenar(businessId, cfg);
    if (freno) {
      await this.frenar(businessId, cfg, freno);
      return { enviados: 0, motivo: 'pausada' };
    }

    const desde = new Date(`${fechaArgentina(ahora)}T${tanda.desde}:00.000-03:00`);
    const enLaTanda = await this.prisma.marketingLead.count({ where: { envioAt: { gte: desde } } });
    // "Buen día" no sale a la tarde.
    // Las de botones apenas Meta aprueba alguna; mientras tanto, las demás.
    const usables = variantesParaEnviar(tanda.manana ? aprobadas : aprobadas.filter((v) => !v.soloManana));
    if (usables.length && enLaTanda < cfg.captacionPorDia) {
      const lead = (await this.candidatos(businessId, cfg)).find((l) => l.permisoAt);
      if (lead) {
        // Las variantes se turnan.
        const enviados = await this.prisma.marketingLead.count({ where: { envioAt: { not: null } } });
        return this.enviarPrimero(businessId, cfg, lead, usables[enviados % usables.length], ahora);
      }
    }
    if (recordatorio !== 'APPROVED') return { enviados: 0, motivo: 'sin-pendientes' };
    return this.enviarRecordatorio(businessId, cfg, ahora);
  }

  /** Se pide una sola vez: si Meta la rechaza no se reintenta sola (hay que cambiar el texto). */
  private async plantilla(businessId: string, definicion: { name: string }): Promise<string> {
    const ya = await this.whatsapp.estadoPlantilla(businessId, definicion.name);
    if (ya) return ya.estado;
    const { estado } = await this.whatsapp.asegurarPlantilla(businessId, definicion);
    this.logger.log(`Captación: plantilla ${definicion.name} pedida a Meta (${estado})`);
    return estado;
  }

  private async enviarPrimero(businessId: string, cfg: MarketingWhatsappBot, lead: Candidato, variante: (typeof VARIANTES)[number], ahora: Date) {
    // Se toma el lead antes de mandar: dos corridas a la vez no le escriben dos veces.
    const tomado = await this.prisma.marketingLead.updateMany({ where: { id: lead.id, envioAt: null }, data: { envioAt: ahora, waId: lead.numero } });
    if (tomado.count === 0) return { enviados: 0, motivo: 'tomado' };
    const { componentes, texto } = mensajeDeVariante(variante, lead);
    let externalId: string;
    try {
      externalId = await this.whatsapp.enviarPlantilla(businessId, lead.numero, variante.nombre, componentes);
    } catch (err) {
      await this.prisma.marketingLead.updateMany({ where: { id: lead.id }, data: { envioAt: null, waId: null } });
      await this.falloDeEnvio(businessId, cfg, lead.id, err);
      return { enviados: 0, motivo: 'fallo' };
    }
    await this.prisma.marketingLead.updateMany({
      where: { id: lead.id },
      data: { estado: 'CONTACTADO', contactado: true, contactadoPor: 'Orbi', contactadoAt: ahora },
    });
    await this.guardarEnLaCharla(businessId, lead.numero, lead.negocio, texto, externalId);
    return { enviados: 1 };
  }

  private async enviarRecordatorio(businessId: string, cfg: MarketingWhatsappBot, ahora: Date) {
    const lead = await this.prisma.marketingLead.findFirst({
      where: {
        envioAt: { lte: new Date(ahora.getTime() - RECORDAR_DESDE_MS), gte: new Date(ahora.getTime() - RECORDAR_HASTA_MS) },
        recordatorioAt: null, respondioAt: null, bajaAt: null, envioError: null, estado: 'CONTACTADO', waId: { not: null },
      },
      orderBy: { envioAt: 'asc' },
    });
    if (!lead?.waId) return { enviados: 0, motivo: 'sin-pendientes' };
    const tomado = await this.prisma.marketingLead.updateMany({ where: { id: lead.id, recordatorioAt: null }, data: { recordatorioAt: ahora } });
    if (tomado.count === 0) return { enviados: 0, motivo: 'tomado' };
    const { componentes, texto } = mensajeRecordatorio(lead);
    let externalId: string;
    try {
      externalId = await this.whatsapp.enviarPlantilla(businessId, lead.waId, NOMBRE_RECORDATORIO, componentes);
    } catch (err) {
      await this.prisma.marketingLead.updateMany({ where: { id: lead.id }, data: { recordatorioAt: null } });
      await this.falloDeEnvio(businessId, cfg, lead.id, err);
      return { enviados: 0, motivo: 'fallo' };
    }
    await this.guardarEnLaCharla(businessId, lead.waId, lead.negocio, texto, externalId);
    return { enviados: 1 };
  }

  /** Un error de ese número se anota en el lead; uno de Meta sobre el envío en general frena todo; uno de red se reintenta. */
  private async falloDeEnvio(businessId: string, cfg: MarketingWhatsappBot, leadId: string, err: unknown): Promise<void> {
    const codigo = (err as { code?: unknown }).code;
    this.logger.warn(`Captación: no salió a ${leadId}: ${describeError(err)}`);
    if (typeof codigo !== 'number') return;
    if (ERRORES_DEL_DESTINATARIO.includes(codigo)) {
      await this.prisma.marketingLead.updateMany({ where: { id: leadId }, data: { envioError: describeError(err).slice(0, 300) } });
      return;
    }
    await this.frenar(businessId, cfg, `Meta rechazó un envío (código ${codigo}): ${describeError(err).slice(0, 200)}`);
  }

  /** La charla queda creada con el mensaje, así Orbi sabe qué se le dijo cuando contesta. No frena el envío si falla. */
  private async guardarEnLaCharla(businessId: string, waId: string, negocio: string, texto: string, externalId: string): Promise<void> {
    try {
      const variantes = variantesWaId(waId);
      const cliente =
        (await this.prisma.customer.findFirst({ where: { businessId, whatsappId: { in: variantes }, deletedAt: null }, select: { id: true } })) ??
        (await this.prisma.customer.create({ data: { businessId, firstName: negocio.slice(0, 80), phone: `+${waId}`, whatsappId: waId, isChatContact: true }, select: { id: true } }));
      const charla =
        (await this.prisma.conversation.findFirst({ where: { businessId, customerId: cliente.id }, select: { id: true } })) ??
        (await this.prisma.conversation.create({ data: { businessId, customerId: cliente.id, isUnread: false }, select: { id: true } }));
      await this.prisma.message.create({
        data: { conversationId: charla.id, sender: 'STORE', text: texto, channel: 'WHATSAPP', externalId, viaOrbi: true, deliveryStatus: 'sent' },
      });
    } catch (err) {
      this.logger.warn(`Captación: el mensaje salió pero no quedó en la charla: ${describeError(err)}`);
    }
  }

  // ── Frenos ────────────────────────────────────────────────────────────────

  /** Meta avisa después (webhook) que un envío no se pudo entregar: ese lead queda para visitar o escribir por Instagram. */
  private async anotarLosQueNoLlegaron(businessId: string): Promise<void> {
    const fallidas = await this.prisma.whatsappPlantillaEnviada.findMany({
      where: { businessId, plantilla: { in: NOMBRES_PRIMEROS }, estado: 'failed' },
      select: { waId: true, error: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    for (const f of fallidas) {
      await this.prisma.marketingLead.updateMany({
        where: { waId: { in: variantesWaId(f.waId) }, envioError: null },
        data: { envioError: f.error?.slice(0, 300) || 'WhatsApp no lo pudo entregar' },
      });
    }
  }

  private async motivoParaFrenar(businessId: string, cfg: MarketingWhatsappBot): Promise<string | null> {
    const ultimos = await this.prisma.marketingLead.findMany({
      where: { envioAt: cfg.captacionDesde ? { gte: cfg.captacionDesde } : { not: null } },
      select: { bajaAt: true },
      orderBy: { envioAt: 'desc' },
      take: ULTIMOS_PARA_EL_FRENO,
    });
    const bajas = ultimos.filter((l) => l.bajaAt).length;
    if (bajas >= BAJAS_QUE_FRENAN) return `${bajas} de los últimos ${ultimos.length} pidieron la baja.`;
    const calidad = await this.whatsapp.calidadDelNumero(businessId).catch(() => null);
    if (calidad === 'RED' || calidad === 'YELLOW') return `Meta bajó la calidad del número (${calidad === 'RED' ? 'roja' : 'amarilla'}).`;
    return null;
  }

  private async frenar(businessId: string, cfg: MarketingWhatsappBot, motivo: string): Promise<void> {
    await this.prisma.marketingWhatsappBot.update({ where: { businessId }, data: { captacionPausa: motivo } });
    await this.avisar(cfg, 'Captación por WhatsApp: se frenó sola', `<p>${escaparHtml(motivo)}</p><p>No sale ningún mensaje más hasta que se vuelva a prender en Superadmin → Marketing → WhatsApp.</p>`);
  }

  private async avisar(cfg: MarketingWhatsappBot, asunto: string, html: string): Promise<void> {
    if (!this.mail) return;
    for (const correo of cfg.correosAviso) {
      try {
        await this.mail.sendCustomEmail(correo, asunto, html);
      } catch (err) {
        this.logger.warn(`Captación: no se pudo avisar: ${describeError(err)}`);
      }
    }
  }

  // ── Respuestas ────────────────────────────────────────────────────────────

  /**
   * Llegó un mensaje al número de la empresa. Si es de una tienda a la que se le escribió: queda como respondido (no hay
   * recordatorio), y si pide la baja no se le escribe nunca más. Devuelve 'baja' (confirmarla), 'automatica' (el saludo
   * automático del comercio: no se contesta), 'primera' (presentarse), 'contactado' (sigue la charla) o null (no es de acá).
   */
  async alResponder(waId: string, texto: string | null | undefined, ahora = new Date()): Promise<'baja' | 'automatica' | 'primera' | 'contactado' | null> {
    const variantes = variantesWaId(waId);
    if (variantes.length === 0) return null;
    const lead = await this.prisma.marketingLead.findFirst({ where: { waId: { in: variantes }, envioAt: { not: null } }, select: { id: true, estado: true, respondioAt: true, bajaAt: true } });
    if (!lead) return null;
    if (texto && esBaja(texto)) {
      await this.prisma.marketingLead.updateMany({ where: { id: lead.id }, data: { bajaAt: lead.bajaAt ?? ahora, respondioAt: lead.respondioAt ?? ahora, estado: 'NO_CONTACTAR' } });
      return 'baja';
    }
    if (lead.respondioAt) return 'contactado';
    if (texto && esRespuestaAutomatica(texto)) return 'automatica';
    // Atómico: si llegan dos mensajes juntos, uno solo cuenta como la primera respuesta.
    const marcado = await this.prisma.marketingLead.updateMany({
      where: { id: lead.id, respondioAt: null },
      data: { respondioAt: ahora, ...(lead.estado === 'CONTACTADO' ? { estado: 'RESPONDIO' } : {}) },
    });
    return marcado.count ? 'primera' : 'contactado';
  }

  // ── Resumen del día ───────────────────────────────────────────────────────

  /** ¿Ya es hora del resumen? (El disparo pasa cada 5 minutos; quien llama lo corre una sola vez por día.) */
  tocaResumen(ahora = new Date()): boolean {
    return diaYHoraArgentina(ahora).hhmm >= HORA_RESUMEN;
  }

  async resumenDelDia(ahora = new Date()): Promise<void> {
    const e = await this.empresa();
    if (!e?.cfg?.captacionActiva) return;
    const n = await this.numeros(e.businessId, inicioDeDiaArgentina(fechaArgentina(ahora)));
    if (n.enviados + n.recordatorios + n.respondieron + n.bajas + n.noLlego + n.tiendas + n.esperando === 0) return;
    const filas = [
      ['Tiendas nuevas contactadas', n.enviados], ['Recordatorios', n.recordatorios], ['Respondieron', n.respondieron],
      ['Pidieron la baja', n.bajas], ['No les llegó', n.noLlego], ['Crearon su tienda', n.tiendas], ['Esperan a una persona', n.esperando],
    ].map(([k, v]) => `<li>${k}: <b>${v}</b></li>`).join('');
    const pausa = e.cfg.captacionPausa ? `<p><b>Está frenada:</b> ${escaparHtml(e.cfg.captacionPausa)}</p>` : '';
    await this.avisar(e.cfg, 'Captación por WhatsApp: resumen de hoy', `${pausa}<ul>${filas}</ul>`);
  }

  private async numeros(businessId: string, desde: Date | null) {
    const rango = desde ? { gte: desde } : { not: null };
    const [enviados, recordatorios, respondieron, bajas, noLlego, escritos] = await Promise.all([
      this.prisma.marketingLead.count({ where: { envioAt: rango } }),
      this.prisma.marketingLead.count({ where: { recordatorioAt: rango } }),
      this.prisma.marketingLead.count({ where: { respondioAt: rango, bajaAt: null } }),
      this.prisma.marketingLead.count({ where: { bajaAt: rango } }),
      this.prisma.marketingLead.count({ where: { envioAt: rango, envioError: { not: null } } }),
      this.prisma.marketingLead.findMany({ where: { waId: { not: null }, envioAt: { not: null } }, select: { waId: true } }),
    ]);
    const waIds = escritos.flatMap((l) => variantesWaId(l.waId ?? ''));
    const [tiendas, esperando] = waIds.length
      ? await Promise.all([
          this.prisma.altaWhatsapp.count({ where: { businessId, waId: { in: waIds }, creadaAt: rango } }),
          this.prisma.conversation.count({ where: { businessId, botEstado: 'DERIVADO', customer: { whatsappId: { in: waIds } } } }),
        ])
      : [0, 0];
    return { enviados, recordatorios, respondieron, bajas, noLlego, tiendas, esperando };
  }

  // ── Superadmin ────────────────────────────────────────────────────────────

  async estado() {
    const e = await this.empresa();
    if (!e) return null;
    await this.leads?.asegurarSemilla();
    const estadoDe = async (nombre: string) => (await this.whatsapp.estadoPlantilla(e.businessId, nombre).catch(() => null))?.estado ?? null;
    const [candidatos, totales, mensajes, recordatorio] = await Promise.all([
      this.candidatos(e.businessId, e.cfg),
      this.numeros(e.businessId, null),
      Promise.all(VARIANTES.map(async (v) => ({ id: v.id, texto: ejemploDe(v), estado: await estadoDe(v.nombre) }))),
      estadoDe(NOMBRE_RECORDATORIO),
    ]);
    const conPermiso = candidatos.filter((c) => c.permisoAt);
    const enviadosHoy = await this.prisma.marketingLead.count({ where: { envioAt: { gte: inicioDeDiaArgentina(fechaArgentina(new Date())) } } });
    return {
      botListo: this.botListo(e),
      activa: e.cfg?.captacionActiva ?? false,
      porDia: e.cfg?.captacionPorDia ?? 10,
      pausa: e.cfg?.captacionPausa ?? null,
      mensajes,
      recordatorio,
      pie: PIE,
      conPermiso: conPermiso.length,
      sinPermiso: candidatos.length - conPermiso.length,
      proximos: (conPermiso.length ? conPermiso : candidatos).slice(0, 10).map((c) => ({ id: c.id, negocio: c.negocio, localidad: c.localidad, telefono: c.telefono })),
      enviadosHoy,
      totales,
    };
  }

  async guardar(adminId: string, dto: { activa: boolean; porDia: number }) {
    const e = await this.empresa();
    if (!e?.cfg) throw new UnprocessableEntityException('Primero prendé Orbi en el WhatsApp de la empresa.');
    if (dto.activa && !this.botListo(e)) throw new UnprocessableEntityException('Primero prendé Orbi para los clientes: si no, nadie contesta las respuestas.');
    if (dto.activa && !e.cfg.correosAviso.length) throw new UnprocessableEntityException('Cargá un correo de aviso: ahí llegan el resumen y los frenos.');
    // Volver a prender (o sacar un freno) empieza a contar las bajas de cero.
    const reinicia = dto.activa && (!e.cfg.captacionActiva || !!e.cfg.captacionPausa);
    await this.prisma.marketingWhatsappBot.update({
      where: { businessId: e.businessId },
      data: { captacionActiva: dto.activa, captacionPorDia: dto.porDia, ...(reinicia ? { captacionPausa: null, captacionDesde: new Date() } : {}) },
    });
    await this.anotarAccion(adminId, e.businessId, 'captacion_guardar', { activa: dto.activa, porDia: dto.porDia });
    return this.estado();
  }

  private async anotarAccion(adminId: string, businessId: string, action: string, details: Record<string, string | number | boolean>) {
    await this.prisma.platformAdminLog
      .create({ data: { adminId, action, targetType: 'marketing_whatsapp', targetId: businessId, details } })
      .catch(() => undefined);
  }
}
