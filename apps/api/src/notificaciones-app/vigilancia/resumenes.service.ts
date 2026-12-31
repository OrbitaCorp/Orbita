import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describeError } from '../../common/utils/describe-error.util';
import { fechaArgentina, mesArgentina } from '../../common/utils/hora-argentina';
import { CronRunsService } from '../../internal-cron/cron-runs.service';
import { MOTIVO_PIDIO_PERSONA, MOTIVO_SIN_RESPUESTA } from '../../marketing/motivos-de-charla';
import { filtroDeModulo, MODULOS_NEGOCIO } from '../../platform/modulos-negocio';
import { SOLO_REALES } from '../../platform/platform.service';
import { PrismaService } from '../../prisma/prisma.service';
import { vinoPorSegunElAviso } from '../../subscriptions/avisos-al-telefono';
import type { EventoDelEquipo } from '../avisos-del-equipo';
import { NotificacionesEquipoService } from '../notificaciones-equipo.service';
import { charlasConClientes, leerEmpresa } from './empresa';
import {
  elMesPasado, hoyEntero, lasDosSemanas, RESUMENES, resumenesQueTocan, textoDelDia, textoDelMes, textoDeLaSemana, textoDeOrbi, textoDePendientes,
  type NumerosDeLaSemana, type Rango, type Resumen, type Texto,
} from './resumenes';

const DE_CLIENTES = ['WHATSAPP', 'INSTAGRAM'] as const;
const LE_PASO_LA_CHARLA: EventoDelEquipo[] = ['consulta_humana', 'orbi_no_supo'];

const trabajoDe = (cual: Resumen) => `equipo-resumen-${cual}`;
const enElRango = ({ desde, hasta }: Rango) => ({ gte: desde, lt: hasta });

/** 28 a 32. Junta los números de cada resumen y lo manda a su hora (resumenes.ts), una sola vez. */
@Injectable()
export class ResumenesService {
  private readonly logger = new Logger(ResumenesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly corridas: CronRunsService,
    @Optional() private readonly equipo?: NotificacionesEquipoService,
  ) {}

  /** Manda los que tocan a esta hora. Si uno falla, los demás salen igual y ese se vuelve a intentar mientras dure su horario. */
  async mandar(ahora = new Date()): Promise<void> {
    const tocan = resumenesQueTocan(ahora);
    if (!this.equipo || tocan.length === 0) return;
    const fecha = fechaArgentina(ahora);
    const hechos = await this.prisma.cronRun.findMany({ where: { job: { in: tocan.map(trabajoDe) }, runKey: fecha, ok: true }, select: { job: true } });
    for (const cual of tocan) {
      if (hechos.some((h) => h.job === trabajoDe(cual))) continue;
      try {
        await this.corridas.correrUnaVez(trabajoDe(cual), fecha, () => this.mandarUno(cual, fecha, ahora));
      } catch (e) {
        this.logger.warn(`Resumen del equipo (${cual}): no salió — ${describeError(e)}`);
      }
    }
  }

  private async mandarUno(cual: Resumen, fecha: string, ahora: Date): Promise<void> {
    const texto = await this.escribir(cual, ahora);
    if (!texto) return;
    const unaVez = `resumen-${cual}:${fecha}`;
    await this.equipo?.avisar({ evento: RESUMENES[cual].evento, ...texto, asunto: `resumen-${cual}`, unaVez });
    // avisar() no dice si Expo falló, pero en ese caso borra la marca y deja el historial: se vuelve a intentar.
    const [salio, quedo] = await Promise.all([
      this.prisma.avisoEquipoEnviado.count({ where: { asunto: unaVez } }),
      this.prisma.avisoEquipoRecibido.count({ where: { asunto: unaVez } }),
    ]);
    if (!salio && quedo) throw new Error('Expo no lo tomó');
  }

  private escribir(cual: Resumen, ahora: Date): Promise<Texto | null> {
    switch (cual) {
      case 'pendientes':
        return this.pendientes(ahora);
      case 'dia':
        return this.delDia(ahora);
      case 'semana':
        return this.deLaSemana(ahora);
      case 'mes':
        return this.delMes(ahora);
      case 'orbi':
        return this.deOrbi(ahora);
    }
  }

  /** 28. Lo que en el superadmin figura esperando al equipo. */
  private async pendientes(ahora: Date): Promise<Texto | null> {
    const [charlas, consultas, vencidos, pruebas] = await Promise.all([
      this.charlasQueEsperan(),
      this.prisma.supportRequest.count({ where: { status: 'OPEN' } }),
      this.prisma.subscription.count({ where: { status: 'PAST_DUE', business: SOLO_REALES } }),
      this.prisma.subscription.count({ where: { esPrueba: true, origin: 'COMP', status: 'ACTIVE', currentPeriodEnd: enElRango(hoyEntero(ahora)), business: SOLO_REALES } }),
    ]);
    return textoDePendientes({ charlas, consultas, vencidos, pruebas });
  }

  private async charlasQueEsperan(): Promise<number> {
    const empresa = await leerEmpresa(this.prisma, this.config);
    if (!empresa) return 0;
    const { businessId, instagram } = empresa;
    const [porWhatsapp, porInstagram] = await Promise.all([
      this.prisma.conversation.count({ where: { ...charlasConClientes(empresa), botEstado: 'DERIVADO', messages: { some: { channel: 'WHATSAPP' } } } }),
      this.prisma.conversation.count({
        where: { businessId, ...(instagram ? { instagramCuenta: instagram } : {}), botEstado: 'DERIVADO', messages: { some: { channel: 'INSTAGRAM' } } },
      }),
    ]);
    return porWhatsapp + porInstagram;
  }

  /** 29. El día de hoy hasta ahora. Lo que entre después de las 21 lo cuenta el de la semana. */
  private async delDia(ahora: Date): Promise<Texto | null> {
    const hoy = hoyEntero(ahora);
    const [nuevos, pagos, pasadas] = await Promise.all([this.negociosNuevos(hoy), this.pagos(hoy), this.lasQueNosPaso(hoy)]);
    return textoDelDia({ nuevos, pagos: pagos.cuantos, cobrado: pagos.total, consultas: pasadas.todas.size });
  }

  /** 30. */
  private async deLaSemana(ahora: Date): Promise<Texto | null> {
    const { semana, anterior } = lasDosSemanas(ahora);
    const [deEsta, deLaAnterior, vinieronPor] = await Promise.all([this.numerosDe(semana), this.numerosDe(anterior), this.deDondeVinieron(semana)]);
    return textoDeLaSemana(deEsta, deLaAnterior, vinieronPor);
  }

  private async numerosDe(rango: Rango): Promise<NumerosDeLaSemana> {
    const [nuevos, bajas, pagos] = await Promise.all([
      this.negociosNuevos(rango),
      this.prisma.business.count({ where: { ...SOLO_REALES, cancelledAt: enElRango(rango) } }),
      this.pagos(rango),
    ]);
    return { nuevos, bajas, cobrado: pagos.total };
  }

  /**
   * De dónde vino cada cliente nuevo. Lo que sabe Órbita de una visita (un anuncio, Instagram, Google) se mira en el
   * alta y queda en el aviso de «Negocio nuevo» (avisoDeAlta, subscriptions/avisos-al-telefono.ts): se saca de ahí. Si
   * ese aviso no está, solo se sabe si creó la tienda por WhatsApp. null: no se sabe, o lo creó el equipo.
   */
  private async deDondeVinieron(rango: Rango): Promise<(string | null)[]> {
    const nuevos = await this.prisma.business.findMany({ where: { ...SOLO_REALES, createdAt: enElRango(rango) }, select: { id: true } });
    if (nuevos.length === 0) return [];
    const ids = nuevos.map((n) => n.id);
    const [avisos, porWhatsapp] = await Promise.all([
      this.prisma.avisoEquipoRecibido.findMany({
        where: { evento: 'negocio_nuevo', asunto: { in: ids.map((id) => `alta:${id}`) } },
        distinct: ['asunto'],
        select: { asunto: true, cuerpo: true },
      }),
      this.prisma.altaWhatsapp.findMany({ where: { tiendaId: { in: ids } }, select: { tiendaId: true } }),
    ]);
    return ids.map((id) => {
      const aviso = avisos.find((a) => a.asunto === `alta:${id}`);
      return vinoPorSegunElAviso(aviso?.cuerpo) ?? (porWhatsapp.some((a) => a.tiendaId === id) ? 'WhatsApp' : null);
    });
  }

  /** 31. */
  private async delMes(ahora: Date): Promise<Texto | null> {
    const rango = elMesPasado(ahora);
    const mes = mesArgentina(rango.desde);
    const [pagos, gastos, activos] = await Promise.all([
      this.pagos(rango),
      this.prisma.costSnapshot.aggregate({ _sum: { amountUsd: true }, where: { month: mes } }),
      Promise.all(
        MODULOS_NEGOCIO.map(async (modulo) => ({
          modulo,
          cuantos: await this.prisma.business.count({ where: { ...SOLO_REALES, isActive: true, isPaused: false, ...filtroDeModulo(modulo) } }),
        })),
      ),
    ]);
    const gastado = gastos._sum.amountUsd;
    return textoDelMes(mes, { cobrado: pagos.total, gastado: gastado === null ? null : Number(gastado), activos });
  }

  /** 32. Una charla la resolvió si le contestó Orbi, no escribió nadie del equipo y no nos la pasó. */
  private async deOrbi(ahora: Date): Promise<Texto | null> {
    const { semana } = lasDosSemanas(ahora);
    const empresa = await leerEmpresa(this.prisma, this.config);
    if (!empresa) return null;
    const [pasadas, porCharla] = await Promise.all([
      this.lasQueNosPaso(semana),
      this.prisma.message.groupBy({
        by: ['conversationId', 'sender', 'viaOrbi'],
        where: { createdAt: enElRango(semana), channel: { in: [...DE_CLIENTES] }, conversation: charlasConClientes(empresa) },
        _min: { createdAt: true },
        _max: { createdAt: true },
      }),
    ]);
    const escribio = porCharla.filter((g) => g.sender === 'CUSTOMER');
    const resolvio = escribio.filter(({ conversationId, _min }) => {
      const nuestros = porCharla.filter((g) => g.conversationId === conversationId && g.sender !== 'CUSTOMER');
      const orbi = nuestros.find((g) => g.viaOrbi)?._max.createdAt;
      return !!orbi && !!_min.createdAt && orbi > _min.createdAt && nuestros.every((g) => g.viaOrbi) && !pasadas.todas.has(conversationId);
    });
    return textoDeOrbi({ resolvio: resolvio.length, nosPaso: pasadas.todas.size, noSupo: pasadas.noSupo.size });
  }

  // ── Las cuentas que se repiten ────────────────────────────────────────────

  private negociosNuevos(rango: Rango): Promise<number> {
    return this.prisma.business.count({ where: { ...SOLO_REALES, createdAt: enElRango(rango) } });
  }

  private async pagos(rango: Rango): Promise<{ cuantos: number; total: number }> {
    const r = await this.prisma.subscriptionPayment.aggregate({
      _sum: { amount: true },
      _count: { _all: true },
      where: { status: 'APPROVED', paidAt: enElRango(rango), subscription: { business: SOLO_REALES } },
    });
    return { cuantos: r._count._all, total: Number(r._sum.amount ?? 0) };
  }

  /**
   * Las charlas de WhatsApp e Instagram que Orbi le pasó al equipo en esos días, y en cuáles fue porque no supo. El estado
   * de la charla se pisa cuando alguien la contesta o vuelve Orbi, así que se suman las que quedaron en el historial de avisos.
   */
  private async lasQueNosPaso(rango: Rango): Promise<{ todas: Set<string>; noSupo: Set<string> }> {
    const empresa = await leerEmpresa(this.prisma, this.config);
    if (!empresa) return { todas: new Set(), noSupo: new Set() };
    const [estan, avisadas] = await Promise.all([
      this.prisma.conversation.findMany({
        where: {
          ...charlasConClientes(empresa),
          botCambiadoAt: enElRango(rango),
          // Al dueño de una tienda que pide una persona, la charla le queda en pausa.
          OR: [{ botEstado: 'DERIVADO' }, { botEstado: 'PAUSADO', botMotivo: MOTIVO_PIDIO_PERSONA }],
        },
        select: { id: true, botMotivo: true },
      }),
      this.prisma.avisoEquipoRecibido.findMany({
        where: { evento: { in: LE_PASO_LA_CHARLA }, enviadoEn: enElRango(rango) },
        distinct: ['evento', 'asunto'],
        select: { evento: true, asunto: true },
      }),
    ]);
    const deAvisos = avisadas.flatMap(({ evento, asunto }) => {
      const id = /^(?:wa|ig):(.+)$/.exec(asunto ?? '')?.[1];
      return id ? [{ id, noSupo: evento === 'orbi_no_supo' }] : [];
    });
    const juntas = [...estan.map((c) => ({ id: c.id, noSupo: c.botMotivo === MOTIVO_SIN_RESPUESTA })), ...deAvisos];
    return { todas: new Set(juntas.map((c) => c.id)), noSupo: new Set(juntas.filter((c) => c.noSupo).map((c) => c.id)) };
  }
}
