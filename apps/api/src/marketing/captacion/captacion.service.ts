import { Injectable, Logger, Optional, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MarketingLead, MarketingWhatsappBot } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../../mail/mail.service';
import { NotificacionesEquipoService } from '../../notificaciones-app/notificaciones-equipo.service';
import { WhatsappService, variantesWaId } from '../../whatsapp/whatsapp.service';
import { numeroWhatsApp } from '../../whatsapp/plantillas';
import { describeError } from '../../common/utils/describe-error.util';
import { escaparHtml } from '../../common/utils/html';
import { diaYHoraArgentina, fechaArgentina, inicioDeDiaArgentina } from '../../common/utils/hora-argentina';
import { LeadsService } from '../leads/leads.service';
import {
  CIERRE_DEMO, CIERRE_REAL, CIERRES, MUESTRAS, MUESTRA_SEGUNDO, MUESTRA_VENCE, NAVIDAD, NOMBRE_RECORDATORIO, laQueMenosSalio, PIE, PLAZO_RESPUESTA_AUTOMATICA_MS, SEGUNDOS, VARIANTES, YA_TIENEN_WEB, esTiempoDeNavidad, VARIANTES_ANTERIORES, ejemploDe, elegirVariante, esBaja, esDespedida, esBotonDePlantilla, esRespuestaAutomatica, mensajeDeVariante, plantillaDeVariante, type Variante,
} from './mensajes';
import { DIAS_PARA_EL_SEGUNDO, ESPERA_DEL_LOTE_MS, INICIO, INICIO_AT, LOTE, esFechaSinEnvios, presupuestoDe, puntajeDelLead, tieneWebPropia, tipoDeTienda, tocaSegundo } from './algoritmo';
import { dominioDeTienda } from '../instagram-ventas/contenido';
import { DE_LOS_NEGOCIOS, flujosDePlantillas, type Flujo } from './flujo';
import { avisoDeCalidad, avisoDeFreno, avisoDeLote, motivoDelRechazo } from './avisos-de-captacion';

// Captación de tiendas por WhatsApp (docs/marketing/CAPTACION-WHATSAPP.md). Desde el número de la empresa, a las tiendas
// de la lista de leads que DIERON PERMISO, las de mejor puntaje primero: N por tanda, un solo segundo mensaje a los 5 días, y
// BAJA para siempre. Va por lotes de 40: al terminar uno manda el resultado y espera a que alguien la prenda. Se frena sola si piden la baja demasiados, si Meta baja la calidad del número o si Meta rechaza un envío, porque ese
// número es el mismo que atiende el alta, a los dueños y los reportes.

const NEGOCIO_POR_DEFECTO = 'negocio';
const HORA_MS = 3_600_000;
// Dos tandas, cuando los comercios están abriendo (a la mañana y después de la siesta). Cada una con su cupo.
const TANDAS = [{ desde: '09:00', hasta: '11:00', manana: true }, { desde: '17:00', hasta: '19:00', manana: false }];
const HORA_RESUMEN = '20:00';
const ULTIMOS_PARA_EL_FRENO = 20;
const BAJAS_QUE_FRENAN = 2;
export const DIAS_DE_PRUEBA_POR_DEFECTO = 25;
/** Errores de Meta que son de ese número y no del envío en general: se anota en el lead y se sigue con el siguiente. */
const ERRORES_DEL_DESTINATARIO = [131026, 131030, 131045, 131049, 131050];

/** A igual puntaje, primero Iguazú y alrededores. Lo que no está va al final. */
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
const NOMBRES = [...[...MUESTRAS, MUESTRA_SEGUNDO, NAVIDAD, YA_TIENEN_WEB, ...VARIANTES, ...SEGUNDOS, ...VARIANTES_ANTERIORES].map((v) => v.nombre), NOMBRE_RECORDATORIO];

const ultimos10 = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '').slice(-10);

type Candidato = MarketingLead & { numero: string };

/** Las que cargó una persona en Marketing → Leads (LeadsService.crear), no las que trajo la búsqueda. */
const cargadaAMano = (l: { fuente?: string | null }) => (l.fuente?.startsWith('Manual') ? 1 : 0);

/**
 * Primero las cargadas a mano: alguien las eligió, y una tienda nueva no tiene reseñas que le sumen puntaje (pedido de Mateo,
 * 24/12/2026). Después, el mejor puntaje; a igual puntaje, Iguazú y alrededores.
 */
const porPuntaje = (a: MarketingLead, b: MarketingLead) => cargadaAMano(b) - cargadaAMano(a) || puntajeDelLead(b) - puntajeDelLead(a) || ordenDe(a.localidad) - ordenDe(b.localidad);

const ultimoEnvio = (l: { envioAt: Date | null; recordatorioAt: Date | null }) => Math.max(l.envioAt?.getTime() ?? 0, l.recordatorioAt?.getTime() ?? 0);

const EN_REVISION = ['PENDING', 'IN_APPEAL'];

@Injectable()
export class CaptacionService {
  private readonly logger = new Logger(CaptacionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsappService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly leads?: LeadsService,
    // El teléfono del equipo: cómo salió el lote, y si la captación se frenó o Meta bajó la calidad del número.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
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
  private async numerosYaConocidos(businessId: string, cfg: MarketingWhatsappBot | null, o: { charlas: boolean } = { charlas: true }): Promise<Set<string>> {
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
        ...(o.charlas ? charlas.map((c) => c.whatsappId) : []),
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
      .sort(porPuntaje);
  }

  /**
   * A quién le toca el segundo mensaje: se le escribió, le llegó, no contestó ni pidió la baja, y pasaron los días. Va una
   * sola vez. El recordatorio de antes de INICIO no cuenta como segundo mensaje, pero sí para la espera.
   */
  private async paraElSegundo(businessId: string, cfg: MarketingWhatsappBot, ahora: Date): Promise<Candidato[]> {
    const hasta = new Date(ahora.getTime() - DIAS_PARA_EL_SEGUNDO * 24 * HORA_MS);
    const antes = hasta < INICIO_AT ? hasta : INICIO_AT;
    const [leads, conocidos, conLaDeWeb] = await Promise.all([
      this.prisma.marketingLead.findMany({
        where: {
          rubro: 'TIENDA', estado: 'CONTACTADO', envioAt: { lte: hasta }, respondioAt: null, bajaAt: null, envioError: null, waId: { not: null }, permisoAt: { not: null },
          OR: [{ recordatorioAt: null }, { recordatorioAt: { lt: antes } }],
        },
      }),
      // Sin las charlas: quien solo tiene un saludo automático figura como que escribió, y no contestó nadie.
      this.numerosYaConocidos(businessId, cfg, { charlas: false }),
      this.prisma.whatsappPlantillaEnviada.findMany({ where: { businessId, plantilla: YA_TIENEN_WEB.nombre }, select: { waId: true } }),
    ]);
    // La de quien ya tiene web va una sola vez y sin otra después.
    for (const e of conLaDeWeb) conocidos.add(ultimos10(e.waId));
    return leads.flatMap((l) => (l.waId && !conocidos.has(ultimos10(l.waId)) ? [{ ...l, numero: l.waId }] : [])).sort(porPuntaje);
  }

  // ── El disparo de cada 5 minutos ──────────────────────────────────────────

  /**
   * Manda a lo sumo UN mensaje por corrida (salen espaciados, que es mejor para el número): tiendas nuevas y segundos
   * mensajes intercalados (ver tocaSegundo), hasta el cupo de la tanda. Si faltan de unos, van los otros. De lunes a sábado, a las 9 y a las 17. Las plantillas se piden a Meta
   * recién cuando alguien la prende.
   */
  async enviarTanda(ahora = new Date()): Promise<{ enviados: number; motivo?: string }> {
    const e = await this.empresa();
    if (!e || !this.botListo(e)) return { enviados: 0, motivo: 'sin-bot' };
    const { businessId, cfg } = e as { businessId: string; cfg: MarketingWhatsappBot };
    // Apagada no se le pide nada a Meta: los textos se revisan antes.
    if (!cfg.captacionActiva) return { enviados: 0, motivo: 'apagada' };
    // Las de la muestra con sus fotos (23/12): apenas Meta aprueba una, el primer mensaje sale solo con ellas, y lo mismo el
    // segundo. Mientras las revisa (o si las rechaza) siguen las de antes: la captación no se queda sin mensajes.
    const muestras = await this.pedir(businessId, MUESTRAS);
    const segundoDeMuestra = await this.pedir(businessId, [MUESTRA_SEGUNDO]);
    const conMuestra = muestras.aprobadas.length > 0;
    const primeros = conMuestra ? muestras : await this.pedir(businessId, VARIANTES);
    const segundos = segundoDeMuestra.aprobadas.length ? segundoDeMuestra : await this.pedir(businessId, SEGUNDOS);
    // Las del cierre y la del vencimiento de la muestra no se mandan desde acá (retomar y MuestraWhatsappService): se piden
    // junto con las demás.
    await this.pedir(businessId, [...CIERRES, MUESTRA_VENCE]);
    const deWeb = (await this.pedir(businessId, [YA_TIENEN_WEB])).aprobadas[0];
    const fecha = fechaArgentina(ahora);
    // La de Navidad, hasta Reyes. Mientras Meta la revisa no frena nada: salen las de siempre.
    const navidad = !conMuestra && esTiempoDeNavidad(fecha) ? await this.pedir(businessId, [NAVIDAD]) : { aprobadas: [], enRevision: false };
    const paraElPrimero = [...primeros.aprobadas, ...navidad.aprobadas];
    if (cfg.captacionPausa) return { enviados: 0, motivo: 'pausada' };
    if (fecha < INICIO || esFechaSinEnvios(fecha)) return { enviados: 0, motivo: 'fuera-de-fecha' };
    const { dia, hhmm } = diaYHoraArgentina(ahora);
    const tanda = TANDAS.find((t) => hhmm >= t.desde && hhmm < t.hasta);
    if (dia === 0 || !tanda) return { enviados: 0, motivo: 'fuera-de-horario' };
    // Las de antes no se mandan más: se espera a que Meta termine de revisar las nuevas (pedido de Mateo, 19/12).
    if (!conMuestra && primeros.enRevision && !navidad.aprobadas.length) return { enviados: 0, motivo: 'plantilla-en-revision' };
    if (paraElPrimero.length === 0) return { enviados: 0, motivo: 'plantilla-sin-aprobar' };

    await this.anotarLosQueNoLlegaron(businessId);
    const freno = await this.motivoParaFrenar(businessId, cfg);
    if (freno) {
      await this.frenar(businessId, cfg, freno.motivo, freno.enElTelefono);
      return { enviados: 0, motivo: 'pausada' };
    }

    // El plan de gastos por mes: al llegar al tope (o sin uno cargado para hoy) se frena y avisa.
    const presupuesto = presupuestoDe(fecha);
    if (!presupuesto) {
      await this.frenar(businessId, cfg, `No hay presupuesto cargado para ${fecha}. Febrero: $43.000 (480 mensajes) si en enero se crearon al menos 4 tiendas; si no, $25.000 o menos. Hay que pedir que se cargue antes de volver a prenderla.`, 'No hay presupuesto cargado para hoy');
      return { enviados: 0, motivo: 'sin-presupuesto' };
    }
    const usados = await this.usadosDelPresupuesto(presupuesto);
    if (usados >= presupuesto.mensajes) {
      await this.frenar(businessId, cfg, `Se llegó al tope de ${presupuesto.nombre}: ${usados} mensajes del ${presupuesto.desde} al ${presupuesto.hasta}. Para seguir hay que cargar el presupuesto siguiente.`, 'Se llegó al tope de mensajes del presupuesto');
      return { enviados: 0, motivo: 'presupuesto-agotado' };
    }

    const lote = await this.lote(cfg);
    const completo = lote.enviados >= LOTE;
    if (completo && lote.ultimo && ahora.getTime() - lote.ultimo.getTime() < ESPERA_DEL_LOTE_MS) return { enviados: 0, motivo: 'lote-esperando-respuestas' };

    const desde = new Date(`${fecha}T${tanda.desde}:00.000-03:00`);
    const enLaTanda = await this.prisma.marketingLead.count({ where: { OR: [{ envioAt: { gte: desde } }, { recordatorioAt: { gte: desde } }] } });
    if (enLaTanda >= cfg.captacionPorDia) return { enviados: 0, motivo: 'tanda-completa' };

    // "Buen día" no sale a la tarde.
    const deEstaHora = (v: Variante) => tanda.manana || !v.soloManana;
    // El primer mensaje sale parejo entre todas, la de Navidad incluida mientras dure: la que menos salió desde el
    // arranque (pedido de Mateo, 21/12/2026: uno y uno). El segundo se turna aparte.
    const primero = laQueMenosSalio(paraElPrimero.filter(deEstaHora), await this.salidasDesdeElInicio(businessId, paraElPrimero));
    const segundo = elegirVariante(segundos.aprobadas.filter(deEstaHora), lote.segundos);
    // A quien ya tiene web le va la suya, nunca una general: si Meta todavía no la aprobó, espera y pasa el siguiente.
    const conSuMensaje = (leads: Candidato[], general: Variante | undefined) => {
      const para = (l: Candidato) => (tieneWebPropia(l.webActual) ? deWeb : general);
      const lead = leads.find(para);
      const variante = lead && para(lead);
      return lead && variante ? { lead, variante } : null;
    };
    const pendiente = conSuMensaje(await this.paraElSegundo(businessId, cfg, ahora), segundo);
    const nueva = pendiente && tocaSegundo(lote) ? null : conSuMensaje((await this.candidatos(businessId, cfg)).filter((l) => l.permisoAt), primero);
    if (!nueva && !pendiente) return { enviados: 0, motivo: 'sin-pendientes' };
    const salio = nueva
      ? await this.enviarPrimero(businessId, cfg, nueva.lead, nueva.variante, ahora)
      : await this.enviarSegundo(businessId, cfg, pendiente!.lead, pendiente!.variante, ahora);
    // El resultado del lote anterior va con el primer mensaje del siguiente: así sale una sola vez.
    if (completo && salio.enviados) {
      await this.informarLote(businessId, cfg, lote.desde, ahora).catch((err: unknown) => this.logger.warn(`Captación: no salió el resultado del lote: ${describeError(err)}`));
    }
    return salio;
  }

  /** Le pide a Meta las que falten. Si no deja crear una, esa no sale pero se sigue con las demás. */
  private async pedir(businessId: string, variantes: Variante[]): Promise<{ aprobadas: Variante[]; enRevision: boolean }> {
    const aprobadas: Variante[] = [];
    let enRevision = false;
    for (const v of variantes) {
      const estado = await this.plantilla(businessId, plantillaDeVariante(v)).catch((e: unknown) => {
        this.logger.warn(`Captación: no se pudo pedir ${v.nombre} a Meta — ${describeError(e)}`);
        return null;
      });
      if (estado === 'APPROVED') aprobadas.push(v);
      else if (estado && EN_REVISION.includes(estado)) enRevision = true;
    }
    return { aprobadas, enRevision };
  }

  /** Cuántas veces salió cada una de estas plantillas desde el arranque. */
  private async salidasDesdeElInicio(businessId: string, variantes: Variante[]): Promise<Record<string, number>> {
    const enviadas = await this.prisma.whatsappPlantillaEnviada.findMany({
      where: { businessId, plantilla: { in: variantes.map((v) => v.nombre) }, createdAt: { gte: INICIO_AT } },
      select: { plantilla: true },
    });
    const salidas: Record<string, number> = {};
    for (const e of enviadas) salidas[e.plantilla] = (salidas[e.plantilla] ?? 0) + 1;
    return salidas;
  }

  /**
   * El cierre de «Ver demo» o «Ver tienda real» como plantilla, para cuando ya pasaron las 24 h de WhatsApp
   * (WhatsappVentasService.retomar). null si Meta todavía no la aprobó.
   */
  async plantillaDelCierre(businessId: string, p: 'demo' | 'real', waId: string): Promise<{ nombre: string; componentes: unknown[]; texto: string } | null> {
    const v = p === 'demo' ? CIERRE_DEMO : CIERRE_REAL;
    const estado = await this.whatsapp.estadoPlantilla(businessId, v.nombre).catch(() => null);
    if (estado?.estado !== 'APPROVED') return null;
    const lead = await this.prisma.marketingLead.findFirst({ where: { waId: { in: variantesWaId(waId) }, envioAt: { not: null } }, select: { negocio: true, localidad: true, subrubro: true } });
    const { componentes, texto } = mensajeDeVariante(v, { negocio: lead?.negocio ?? '', localidad: lead?.localidad ?? '', subrubro: lead?.subrubro ?? null });
    return { nombre: v.nombre, componentes, texto };
  }

  /** Primeros y segundos mensajes que salieron dentro del período. */
  private async usadosDelPresupuesto(p: { desde: string; hasta: string }): Promise<number> {
    const rango = { gte: new Date(`${p.desde}T00:00:00.000-03:00`), lte: new Date(`${p.hasta}T23:59:59.999-03:00`) };
    const [primeros, segundos] = await Promise.all([
      this.prisma.marketingLead.count({ where: { envioAt: rango } }),
      this.prisma.marketingLead.count({ where: { recordatorioAt: rango } }),
    ]);
    return primeros + segundos;
  }

  // ── El lote ───────────────────────────────────────────────────────────────

  /**
   * El lote en curso: lo enviado desde que se prendió (o se volvió a prender), de a LOTE. Los primeros y segundos son los de
   * todos los lotes, para que se sigan intercalando igual.
   */
  private async lote(cfg: MarketingWhatsappBot): Promise<{ desde: Date; enviados: number; primeros: number; segundos: number; ultimo: Date | null }> {
    const desde = cfg.captacionDesde && cfg.captacionDesde > INICIO_AT ? cfg.captacionDesde : INICIO_AT;
    const leads = await this.prisma.marketingLead.findMany({
      where: { OR: [{ envioAt: { gte: desde } }, { recordatorioAt: { gte: desde } }] },
      select: { envioAt: true, recordatorioAt: true },
    });
    const delLote = (f: Date | null): f is Date => !!f && f >= desde;
    const primeros = leads.map((l) => l.envioAt).filter(delLote);
    const segundos = leads.map((l) => l.recordatorioAt).filter(delLote);
    const fechas = [...primeros, ...segundos].sort((a, b) => a.getTime() - b.getTime());
    const anteriores = Math.floor(Math.max(0, fechas.length - 1) / LOTE) * LOTE;
    return { desde: anteriores ? fechas[anteriores] : desde, enviados: fechas.length - anteriores, primeros: primeros.length, segundos: segundos.length, ultimo: fechas[fechas.length - 1] ?? null };
  }

  /** Terminó el lote y pasó la espera: manda por correo el resultado de cada mensaje. Sigue sola (pedido de Mateo, 23/12). */
  private async informarLote(businessId: string, cfg: MarketingWhatsappBot, desde: Date, hasta: Date): Promise<void> {
    const enviadas = await this.prisma.whatsappPlantillaEnviada.findMany({
      where: { businessId, plantilla: { in: NOMBRES }, createdAt: { gte: desde, lt: hasta } },
      select: { plantilla: true, waId: true, estado: true },
    });
    const respondieron = await this.prisma.marketingLead.findMany({ where: { respondioAt: { gte: desde }, bajaAt: null, waId: { not: null } }, select: { waId: true } });
    const quienes = new Set(respondieron.map((l) => ultimos10(l.waId)));
    const { tiendas, bajas } = await this.numeros(businessId, desde);
    const contar = (f: (e: (typeof enviadas)[number]) => boolean) => enviadas.filter(f).length;
    const contesto = (e: (typeof enviadas)[number]) => quienes.has(ultimos10(e.waId));
    const leads = await this.prisma.marketingLead.findMany({ where: { waId: { in: enviadas.map((e) => e.waId) } }, select: { waId: true, subrubro: true } });
    const tipos = new Map(leads.map((l) => [ultimos10(l.waId), tipoDeTienda(l.subrubro).nombre]));
    const tabla = (grupo: (e: (typeof enviadas)[number]) => string) =>
      `<ul>${[...new Set(enviadas.map(grupo))].sort().map((g) => {
        const de = (f: (e: (typeof enviadas)[number]) => boolean) => contar((e) => grupo(e) === g && f(e));
        return `<li>${escaparHtml(g)}: ${de(() => true)} enviados, ${de((e) => e.estado === 'failed')} no llegaron, ${de((e) => e.estado === 'read')} leídos, <b>${de(contesto)} respondieron</b></li>`;
      }).join('')}</ul>`;
    const resumen = `Terminó el lote: ${enviadas.length} enviados, ${contar((e) => e.estado === 'read')} leídos, ${contar(contesto)} respondieron, ${tiendas} crearon su tienda, ${bajas} pidieron la baja.`;
    await this.avisar(cfg, 'Captación por WhatsApp: terminó el lote', `<p>${escaparHtml(resumen)}</p><p>Por mensaje:</p>${tabla((e) => e.plantilla)}<p>Por tipo de tienda:</p>${tabla((e) => tipos.get(ultimos10(e.waId)) ?? tipoDeTienda(null).nombre)}<p>El lote siguiente ya arrancó solo. Para pararla: Superadmin → Marketing → WhatsApp → Apagar.</p>`);
  }

  /** Se pide una sola vez: si Meta la rechaza no se reintenta sola (hay que cambiar el texto). */
  private async plantilla(businessId: string, definicion: { name: string }): Promise<string> {
    const ya = await this.whatsapp.estadoPlantilla(businessId, definicion.name);
    if (ya) return ya.estado;
    const { estado } = await this.whatsapp.asegurarPlantilla(businessId, definicion);
    this.logger.log(`Captación: plantilla ${definicion.name} pedida a Meta (${estado})`);
    return estado;
  }

  private async enviarPrimero(businessId: string, cfg: MarketingWhatsappBot, lead: Candidato, variante: Variante, ahora: Date) {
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

  private async enviarSegundo(businessId: string, cfg: MarketingWhatsappBot, lead: Candidato, variante: Variante, ahora: Date) {
    // Se toma el lead antes de mandar, igual que el primero.
    const tomado = await this.prisma.marketingLead.updateMany({ where: { id: lead.id, recordatorioAt: lead.recordatorioAt, respondioAt: null, bajaAt: null }, data: { recordatorioAt: ahora } });
    if (tomado.count === 0) return { enviados: 0, motivo: 'tomado' };
    const { componentes, texto } = mensajeDeVariante(variante, lead);
    let externalId: string;
    try {
      externalId = await this.whatsapp.enviarPlantilla(businessId, lead.numero, variante.nombre, componentes);
    } catch (err) {
      await this.prisma.marketingLead.updateMany({ where: { id: lead.id }, data: { recordatorioAt: lead.recordatorioAt } });
      await this.falloDeEnvio(businessId, cfg, lead.id, err);
      return { enviados: 0, motivo: 'fallo' };
    }
    await this.guardarEnLaCharla(businessId, lead.numero, lead.negocio, texto, externalId);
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
    await this.frenar(businessId, cfg, `Meta rechazó un envío (código ${codigo}): ${describeError(err).slice(0, 200)}`, motivoDelRechazo(codigo));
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
      where: { businessId, plantilla: { in: NOMBRES }, estado: 'failed' },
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

  /** `enElTelefono`: lo mismo para el aviso al equipo, o null si ya salió otro que lo dice (el de la calidad). */
  private async motivoParaFrenar(businessId: string, cfg: MarketingWhatsappBot): Promise<{ motivo: string; enElTelefono: string | null } | null> {
    const desde = cfg.captacionDesde ?? new Date(0);
    const ultimos = (
      await this.prisma.marketingLead.findMany({
        where: { OR: [{ envioAt: { gte: desde } }, { recordatorioAt: { gte: desde } }] },
        select: { bajaAt: true, envioAt: true, recordatorioAt: true },
      })
    )
      .sort((a, b) => ultimoEnvio(b) - ultimoEnvio(a))
      .slice(0, ULTIMOS_PARA_EL_FRENO);
    const bajas = ultimos.filter((l) => l.bajaAt).length;
    if (bajas >= BAJAS_QUE_FRENAN) {
      const motivo = `${bajas} de los últimos ${ultimos.length} pidieron la baja.`;
      return { motivo, enElTelefono: `Hubo más bajas de lo normal: ${motivo.slice(0, -1)}` };
    }
    const calidad = await this.whatsapp.calidadDelNumero(businessId).catch(() => null);
    const bajo = await this.avisarSiBajoLaCalidad(calidad);
    if (calidad === 'RED' || calidad === 'YELLOW') {
      const motivo = `Meta bajó la calidad del número (${calidad === 'RED' ? 'roja' : 'amarilla'}).`;
      return { motivo, enElTelefono: bajo ? null : motivo.slice(0, -1) };
    }
    return null;
  }

  /** Le avisa al equipo si la calidad es peor que la última que se vio (y por eso se frena). Devuelve si avisó. Nunca tira. */
  private async avisarSiBajoLaCalidad(calidad: string | null): Promise<boolean> {
    let bajo = false;
    await this.equipo?.avisar(async () => {
      const aviso = await avisoDeCalidad(this.prisma, calidad, { frenada: true });
      bajo = !!aviso;
      return aviso;
    });
    return bajo;
  }

  private async frenar(businessId: string, cfg: MarketingWhatsappBot, motivo: string, enElTelefono: string | null): Promise<void> {
    await this.prisma.marketingWhatsappBot.update({ where: { businessId }, data: { captacionPausa: motivo } });
    if (enElTelefono) await this.equipo?.avisar(avisoDeFreno(enElTelefono));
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
   * automático del comercio: no se contesta), 'despedida' (ya pidió la baja y solo saluda: tampoco), 'primera' (presentarse), 'contactado' (sigue la charla) o null (no es de acá).
   */
  async alResponder(waId: string, texto: string | null | undefined, ahora = new Date()): Promise<'baja' | 'automatica' | 'despedida' | 'primera' | 'contactado' | null> {
    const variantes = variantesWaId(waId);
    if (variantes.length === 0) return null;
    const lead = await this.prisma.marketingLead.findFirst({
      where: { waId: { in: variantes }, envioAt: { not: null } },
      select: { id: true, estado: true, respondioAt: true, bajaAt: true, envioAt: true, recordatorioAt: true, webActual: true },
    });
    if (!lead) return null;
    // Pasó el link de su página (aunque sea el contestador): queda en el lead, y si hay otro mensaje es el de YA_TIENEN_WEB.
    const web = dominioDeTienda(texto);
    if (web && !tieneWebPropia(lead.webActual)) await this.prisma.marketingLead.updateMany({ where: { id: lead.id }, data: { webActual: web } });
    if (texto && esBaja(texto)) {
      await this.prisma.marketingLead.updateMany({ where: { id: lead.id }, data: { bajaAt: lead.bajaAt ?? ahora, respondioAt: lead.respondioAt ?? ahora, estado: 'NO_CONTACTAR' } });
      return 'baja';
    }
    // Por la baja guardada y no por nuestra despedida: un "Saludos" puede llegar segundos después, antes de que esa salga.
    if (texto && lead.bajaAt && ahora.getTime() - lead.bajaAt.getTime() < 86_400_000 && esDespedida(texto)) return 'despedida';
    if (lead.respondioAt) return 'contactado';
    if (texto && esRespuestaAutomatica(texto)) return 'automatica';
    // Llegó a los segundos de la plantilla (o del recordatorio) y no es uno de sus botones: lo mandó el teléfono, no una persona.
    const ultimoEnvio = Math.max(lead.envioAt?.getTime() ?? 0, lead.recordatorioAt?.getTime() ?? 0);
    if (texto && !esBotonDePlantilla(texto) && ahora.getTime() - ultimoEnvio < PLAZO_RESPUESTA_AUTOMATICA_MS) return 'automatica';
    // Atómico: si llegan dos mensajes juntos, uno solo cuenta como la primera respuesta.
    const marcado = await this.prisma.marketingLead.updateMany({
      where: { id: lead.id, respondioAt: null },
      data: { respondioAt: ahora, ...(lead.estado === 'CONTACTADO' ? { estado: 'RESPONDIO' } : {}) },
    });
    return marcado.count ? 'primera' : 'contactado';
  }

  /**
   * Orbi se dio cuenta, leyendo el mensaje, de que la "primera respuesta" era automática (ver esMarcaAutomatica): el lead
   * vuelve a quedar sin respuesta, así le llega el recordatorio y no cuenta entre los que respondieron. Solo si se marcó
   * recién (`desde`), para no deshacer una respuesta de verdad de antes.
   */
  async noFueRespuesta(waId: string, desde: Date): Promise<void> {
    const variantes = variantesWaId(waId);
    if (variantes.length === 0) return;
    const where = { waId: { in: variantes }, envioAt: { not: null }, respondioAt: { gte: desde } };
    await this.prisma.marketingLead.updateMany({ where: { ...where, estado: 'RESPONDIO' }, data: { respondioAt: null, estado: 'CONTACTADO' } });
    await this.prisma.marketingLead.updateMany({ where, data: { respondioAt: null } });
  }

  /** La tienda de ejemplo que más se parece a la de ese número. */
  async demoPara(waId: string): Promise<'demo-moda' | 'demo-regalos'> {
    const lead = await this.prisma.marketingLead.findFirst({ where: { waId: { in: variantesWaId(waId) }, envioAt: { not: null } }, select: { subrubro: true } });
    return tipoDeTienda(lead?.subrubro).demo;
  }

  // ── Resumen del día ───────────────────────────────────────────────────────

  /** ¿Ya es hora del resumen? (El disparo pasa cada 5 minutos; quien llama lo corre una sola vez por día.) */
  tocaResumen(ahora = new Date()): boolean {
    return diaYHoraArgentina(ahora).hhmm >= HORA_RESUMEN;
  }

  async resumenDelDia(ahora = new Date()): Promise<void> {
    const e = await this.empresa();
    if (!e?.cfg?.captacionActiva) return;
    const inicio = inicioDeDiaArgentina(fechaArgentina(ahora));
    const n = await this.numeros(e.businessId, inicio);
    if (n.enviados + n.recordatorios + n.respondieron + n.bajas + n.noLlego + n.tiendas + n.esperando === 0) return;
    const filas = [
      ['Tiendas nuevas contactadas', n.enviados], ['Segundos mensajes', n.recordatorios], ['Respondieron', n.respondieron],
      ['Pidieron la baja', n.bajas], ['No les llegó', n.noLlego], ['Crearon su tienda', n.tiendas], ['Esperan a una persona', n.esperando],
    ].map(([k, v]) => `<li>${k}: <b>${v}</b></li>`).join('');
    const pausa = e.cfg.captacionPausa ? `<p><b>Está frenada:</b> ${escaparHtml(e.cfg.captacionPausa)}</p>` : '';
    await this.avisar(e.cfg, 'Captación por WhatsApp: resumen de hoy', `${pausa}<ul>${filas}</ul>`);
    const enviados = n.enviados + n.recordatorios;
    if (!enviados) return;
    await this.equipo?.avisar(async () => {
      const leidos = await this.prisma.whatsappPlantillaEnviada.count({ where: { businessId: e.businessId, plantilla: { in: NOMBRES }, estado: 'read', createdAt: { gte: inicio } } });
      return avisoDeLote(fechaArgentina(ahora), { enviados, leidos, respondieron: n.respondieron, bajas: n.bajas });
    });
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
    const mostrar = (variantes: Variante[]) => Promise.all(variantes.map(async (v) => ({ id: v.id, texto: ejemploDe(v), estado: await estadoDe(v.nombre) })));
    const conMuestra = (await Promise.all(MUESTRAS.map((v) => estadoDe(v.nombre)))).includes('APPROVED');
    const [candidatos, totales, mensajes, segundos, conWeb, cierres, lote, porSegunda] = await Promise.all([
      this.candidatos(e.businessId, e.cfg),
      this.numeros(e.businessId, null),
      // Las que salen ahora (la misma decisión que enviarTanda). El resto se ve en Superadmin → Plantillas.
      mostrar(conMuestra ? MUESTRAS : esTiempoDeNavidad(fechaArgentina(new Date())) ? [NAVIDAD, ...VARIANTES] : VARIANTES),
      estadoDe(MUESTRA_SEGUNDO.nombre).then((s) => mostrar(s === 'APPROVED' ? [MUESTRA_SEGUNDO] : SEGUNDOS)),
      mostrar([YA_TIENEN_WEB]),
      mostrar([...CIERRES, MUESTRA_VENCE]),
      e.cfg ? this.lote(e.cfg) : null,
      e.cfg ? this.paraElSegundo(e.businessId, e.cfg, new Date()) : [],
    ]);
    const conPermiso = candidatos.filter((c) => c.permisoAt);
    const enviadosHoy = await this.prisma.marketingLead.count({ where: { envioAt: { gte: inicioDeDiaArgentina(fechaArgentina(new Date())) } } });
    return {
      botListo: this.botListo(e),
      activa: e.cfg?.captacionActiva ?? false,
      porDia: e.cfg?.captacionPorDia ?? 10,
      pausa: e.cfg?.captacionPausa ?? null,
      mensajes,
      segundos,
      conWeb,
      cierres,
      // Qué va del lote y cuántas ya pueden recibir el segundo mensaje.
      lote: { enviados: lote?.enviados ?? 0, de: LOTE },
      porSegunda: porSegunda.length,
      pie: PIE,
      conPermiso: conPermiso.length,
      sinPermiso: candidatos.length - conPermiso.length,
      proximos: (conPermiso.length ? conPermiso : candidatos).slice(0, 10).map((c) => ({ id: c.id, negocio: c.negocio, localidad: c.localidad, telefono: c.telefono, puntaje: puntajeDelLead(c) })),
      enviadosHoy,
      totales,
    };
  }

  /** Superadmin → Plantillas: el recorrido de cada plantilla, con lo que dice Meta y cuántas salieron. Solo mira lo guardado. */
  async flujo(): Promise<{ captacion: { activa: boolean; pausa: string | null }; flujos: Flujo[] }> {
    const e = await this.empresa();
    const conexion = e ? await this.prisma.whatsappConnection.findUnique({ where: { businessId: e.businessId }, select: { wabaId: true, status: true } }) : null;
    const [guardadas, salidas] = await Promise.all([
      this.prisma.whatsappPlantilla.findMany({ select: { businessId: true, wabaId: true, nombre: true, estado: true } }),
      this.prisma.whatsappPlantillaEnviada.groupBy({ by: ['plantilla'], where: { estado: { not: 'failed' } }, _count: { _all: true } }),
    ]);
    const estados: Record<string, string | null> = {};
    for (const p of guardadas) {
      if (DE_LOS_NEGOCIOS.has(p.nombre)) {
        // Hay una por negocio: alcanza con que esté aprobada en uno.
        if (estados[p.nombre] !== 'APPROVED') estados[p.nombre] = p.estado;
      } else if (e && conexion?.status === 'ACTIVE' && p.businessId === e.businessId && p.wabaId === conexion.wabaId) estados[p.nombre] = p.estado;
    }
    return {
      captacion: { activa: e?.cfg?.captacionActiva ?? false, pausa: e?.cfg?.captacionPausa ?? null },
      flujos: flujosDePlantillas({ estados, enviadas: Object.fromEntries(salidas.map((s) => [s.plantilla, s._count._all])), fecha: fechaArgentina(new Date()) }),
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
