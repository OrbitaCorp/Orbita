import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { describeError } from '../../common/utils/describe-error.util';
import type { CanalDeLaCharla } from '../../marketing/whatsapp-ventas/aviso-al-telefono';
import { mismoNumero } from '../../marketing/whatsapp-ventas/whatsapp-ventas.service';
import { SOLO_TIENDAS } from '../../platform/modulos-negocio';
import { SOLO_REALES } from '../../platform/platform.service';
import { PrismaService } from '../../prisma/prisma.service';
import type { ResultadoEnvio } from '../../weekly-reports/weekly-reports.service';
import { NotificacionesEquipoService } from '../notificaciones-equipo.service';
import { negocioDeLaEmpresa } from '../sistema/conexiones';
import { leerEmpresa } from './empresa';
import { avisoDeCharla, avisoDeConsulta, PLAZO_DE_SOPORTE } from './esperas';
import { ResumenesService } from './resumenes.service';
import {
  anotarFallas, avisoDeCorrida, avisoDePasos, claveDeLaCorrida, claveDelGrupo, comoFallo, corridasParaMirar, faltaronEnElReporte, LOS_GRUPOS,
  marcarAvisadas, porAvisar, type Anotadas, type CorridaEsperada, type Falla, type Grupo,
} from './tareas';
import { DIA, HORA, type AvisoConClave } from './textos';
import { avisoDeVencida, avisoDeVencidas, claveDeLaVencida, DE_A_UNA, esHoraDeLasVencidas } from './vencidas';

const DESDE = 'vigilancia:desde';
/** Lo más que se manda en una corrida. Lo que queda sale en la siguiente, a los 5 minutos. */
export const MAXIMO_POR_CORRIDA = 5;
const CHARLAS_A_MIRAR = 60;
const MENSAJES_A_MIRAR = 60;
const CONSULTAS_A_MIRAR = 50;
const RESPUESTAS_A_MIRAR = 30;

const CANALES: Readonly<Record<string, CanalDeLaCharla | undefined>> = { WHATSAPP: 'WhatsApp', INSTAGRAM: 'Instagram' };

/** Las tiendas que reciben el reporte de los lunes: las mismas que WeeklyReportsService.enviarSemana. */
export const tiendasDelReporte = (empresa: string | null) =>
  ({
    isActive: true,
    isPaused: false,
    isDemo: false,
    deletedAt: null,
    cancelledAt: null,
    isTest: false,
    ...SOLO_TIENDAS,
    ...(empresa ? { id: { not: empresa } } : {}),
  }) satisfies Prisma.BusinessWhereInput;

/**
 * Los avisos al equipo que salen de controlar algo cada tanto: alguien espera una respuesta (14 a 16, esperas.ts), falló una
 * tarea automática (24, tareas.ts), se venció una suscripción (vencidas.ts) y los resúmenes (28 a 32, resumenes.service.ts).
 *
 * Lo llama InternalCronController cada 5 minutos, después de todo lo que ya hace ese disparo. Nunca tira, y lo que falla no
 * frena lo demás. Cada aviso lleva su clave (`unaVez`): aunque se lo encuentre de nuevo en la corrida siguiente, o en dos a la
 * vez, sale uno solo.
 */
@Injectable()
export class VigilanciaService {
  private readonly logger = new Logger(VigilanciaService.name);
  private desde?: Date;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly resumenes: ResumenesService,
    @Optional() private readonly equipo?: NotificacionesEquipoService,
  ) {}

  /** `fallas`: los pasos de esta corrida que no salieron. */
  async revisar(fallas: readonly Falla[] = [], ahora = new Date()): Promise<void> {
    if (!this.equipo) return;
    await this.sinTirar('las tareas automáticas', () => this.revisarPasos(fallas, ahora));
    await this.sinTirar('las corridas programadas', () => this.revisarCorridas(ahora));
    await this.sinTirar('quién espera respuesta', () => this.revisarEsperas(ahora));
    await this.sinTirar('las suscripciones vencidas', () => this.revisarVencidas(ahora));
    await this.sinTirar('los resúmenes', () => this.resumenes.mandar(ahora));
  }

  // ── 24. Falló una tarea automática ────────────────────────────────────────

  /** Terminó el mantenimiento de la medianoche. Solo lo anota: lo avisa la corrida siguiente de los 5 minutos. */
  async deLaNoche(fallas: readonly Falla[], ahora = new Date()): Promise<void> {
    await this.sinTirar('lo que falló a la noche', () => this.anotar('noche', fallas, ahora));
  }

  /** Terminó el reporte de los lunes. `resultado`: null si se cortó, y `error` dice por qué. */
  async delReporteSemanal(resultado: Pick<ResultadoEnvio, 'reportes' | 'sinCanal'> | null, error = '', ahora = new Date()): Promise<void> {
    await this.sinTirar('el reporte semanal', async () => {
      const tiendas = await this.prisma.business.count({ where: tiendasDelReporte(await negocioDeLaEmpresa(this.prisma, this.config)) });
      const afecta = faltaronEnElReporte(tiendas, resultado);
      await this.anotar('semana', afecta ? [{ paso: 'Reporte semanal con link', error, afecta }] : [], ahora);
    });
  }

  private async anotar(grupo: Grupo, fallas: readonly Falla[], ahora: Date): Promise<void> {
    const fila = await this.prisma.avisoEquipoEstado.findUnique({ where: { clave: claveDelGrupo(grupo) }, select: { valor: true } });
    const antes = comoAnotadas(fila?.valor);
    await this.guardar(grupo, antes, anotarFallas(antes, fallas, grupo, ahora));
  }

  private async revisarPasos(fallas: readonly Falla[], ahora: Date): Promise<void> {
    const filas = await this.prisma.avisoEquipoEstado.findMany({ where: { clave: { in: LOS_GRUPOS.map(claveDelGrupo) } }, select: { clave: true, valor: true } });
    for (const grupo of LOS_GRUPOS) {
      const antes = comoAnotadas(filas.find((f) => f.clave === claveDelGrupo(grupo))?.valor);
      let anotadas = grupo === 'cada-5' ? anotarFallas(antes, fallas, grupo, ahora) : antes;
      const pasos = porAvisar(anotadas, grupo, ahora);
      if (pasos.length > 0) {
        const aviso = avisoDePasos(pasos, anotadas, grupo, ahora);
        await this.equipo?.avisar(aviso);
        // Si Expo falló no queda marcado, y sale en la corrida siguiente.
        if ((await this.yaSalieron([aviso.unaVez])).size > 0) anotadas = marcarAvisadas(anotadas, pasos, ahora);
      }
      await this.guardar(grupo, antes, anotadas);
    }
  }

  private async guardar(grupo: Grupo, antes: Anotadas, anotadas: Anotadas): Promise<void> {
    if (JSON.stringify(antes) === JSON.stringify(anotadas)) return;
    const clave = claveDelGrupo(grupo);
    const valor = anotadas as unknown as Prisma.InputJsonValue;
    await this.prisma.avisoEquipoEstado.upsert({ where: { clave }, create: { clave, valor }, update: { valor } });
  }

  private async revisarCorridas(ahora: Date): Promise<void> {
    const desde = await this.desdeCuando(ahora);
    const esperadas = corridasParaMirar(ahora);
    const corridas = await this.prisma.cronRun.findMany({
      where: { OR: esperadas.map(({ job, runKey }) => ({ job, runKey })) },
      select: { job: true, runKey: true, startedAt: true, finishedAt: true, ok: true, detalle: true },
    });
    const fallaron = esperadas.flatMap((esperada) => {
      const corrida = corridas.find((c) => c.job === esperada.job && c.runKey === esperada.runKey);
      const como = comoFallo(esperada, corrida, ahora, desde);
      return como ? [{ esperada, como, detalle: corrida?.detalle ?? null, clave: claveDeLaCorrida(esperada) }] : [];
    });
    const yaSalieron = await this.yaSalieron(fallaron.map((f) => f.clave));
    for (const { esperada, como, detalle, clave } of fallaron) {
      if (yaSalieron.has(clave)) continue;
      const afectados = await this.afectados(esperada, ahora).catch(() => null);
      await this.equipo?.avisar(avisoDeCorrida(esperada, como, detalle, afectados));
    }
  }

  /** A cuántos negocios les faltó lo que hace esa corrida. */
  private async afectados({ job, inicio }: CorridaEsperada, ahora: Date): Promise<number> {
    if (job === 'nightly-subscriptions-maintenance') {
      return this.prisma.subscription.count({ where: { status: { in: ['ACTIVE', 'PAST_DUE'] }, currentPeriodEnd: { lt: ahora }, business: SOLO_REALES } });
    }
    // A quien no apagó ese aviso en su panel, y a quién le quedó (NotificationsService.dispatch).
    const event = job === 'resumen-diario' ? 'resumen_diario' : 'reporte_semanal';
    const negocios = await this.prisma.notificationConfig.findMany({ where: { business: { isActive: true, ...SOLO_REALES } }, select: { businessId: true, matrix: true } });
    const loReciben = negocios.filter(({ matrix }) => (matrix as Record<string, { panel?: boolean }> | null)?.[event]?.panel ?? true).map((n) => n.businessId);
    const lesLlego = await this.prisma.notification.findMany({
      where: { event, createdAt: { gte: inicio }, businessId: { in: loReciben } },
      distinct: ['businessId'],
      select: { businessId: true },
    });
    return loReciben.length - lesLlego.length;
  }

  // ── 14, 15 y 16. Alguien espera una respuesta ─────────────────────────────

  private async revisarEsperas(ahora: Date): Promise<void> {
    const desde = await this.desdeCuando(ahora);
    const avisos: AvisoConClave[] = [];
    await this.sinTirar('las charlas', async () => void avisos.push(...(await this.deLasCharlas(ahora, desde))));
    await this.sinTirar('las consultas de soporte', async () => void avisos.push(...(await this.deSoporte(ahora, desde))));
    // Lo que tiene los minutos contados, primero.
    avisos.sort((a, b) => Number(b.evento === 'whatsapp_por_vencer') - Number(a.evento === 'whatsapp_por_vencer'));
    const yaSalieron = await this.yaSalieron(avisos.map((a) => a.unaVez));
    for (const aviso of avisos.filter((a) => !yaSalieron.has(a.unaVez)).slice(0, MAXIMO_POR_CORRIDA)) await this.equipo?.avisar(aviso);
  }

  /** Las charlas de WhatsApp e Instagram de Órbita que tiene el equipo, y en las que alguien escribió hace poco. */
  private async deLasCharlas(ahora: Date, desde: Date): Promise<AvisoConClave[]> {
    const empresa = await leerEmpresa(this.prisma, this.config);
    if (!empresa) return [];
    const charlas = await this.prisma.conversation.findMany({
      where: {
        businessId: empresa.businessId,
        isArchived: false,
        botEstado: { in: ['DERIVADO', 'PAUSADO', 'OFF'] },
        updatedAt: { gte: new Date(ahora.getTime() - 26 * HORA) },
      },
      orderBy: { updatedAt: 'desc' },
      take: CHARLAS_A_MIRAR,
      select: {
        id: true, botEstado: true, botMotivo: true, botCambiadoAt: true, instagramCuenta: true,
        customer: { select: { firstName: true, whatsappId: true } },
        messages: {
          where: { createdAt: { gte: new Date(ahora.getTime() - 2 * DIA) } },
          orderBy: { createdAt: 'desc' },
          take: MENSAJES_A_MIRAR,
          select: { id: true, sender: true, viaOrbi: true, text: true, channel: true, createdAt: true },
        },
      },
    });
    return charlas.flatMap(({ customer, messages: mensajes, instagramCuenta, ...charla }) => {
      const canal = CANALES[mensajes[0]?.channel ?? ''];
      const deUnSocio = !!customer.whatsappId && empresa.socios.some((numero) => mismoNumero(numero, customer.whatsappId!));
      const deOtraCuenta = canal === 'Instagram' && !!empresa.instagram && instagramCuenta !== empresa.instagram;
      if (!canal || deUnSocio || deOtraCuenta) return [];
      return avisoDeCharla({ ...charla, canal, nombre: customer.firstName, mensajes }, ahora, desde) ?? [];
    });
  }

  private async deSoporte(ahora: Date, desde: Date): Promise<AvisoConClave[]> {
    const consultas = await this.prisma.supportRequest.findMany({
      where: {
        status: 'OPEN',
        createdAt: { lte: new Date(ahora.getTime() - PLAZO_DE_SOPORTE) },
        lastMessageAt: { gte: new Date(ahora.getTime() - PLAZO_DE_SOPORTE - DIA) },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: CONSULTAS_A_MIRAR,
      select: {
        number: true, contactName: true,
        business: { select: { name: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: RESPUESTAS_A_MIRAR, select: { id: true, author: true, createdAt: true } },
      },
    });
    return consultas.flatMap(
      (c) => avisoDeConsulta({ number: c.number, quien: c.business?.name ?? c.contactName, mensajes: c.messages }, ahora, desde) ?? [],
    );
  }

  // ── Aparte del PDF. Se venció una suscripción ─────────────────────────────

  /**
   * Las que están en los días de gracia (SubscriptionsService.reconcileOverdueSubscriptions). Acá sale también lo que ya venía
   * de antes de controlarlo: todavía está a tiempo de pagar.
   */
  private async revisarVencidas(ahora: Date): Promise<void> {
    if (!esHoraDeLasVencidas(ahora)) return;
    const vencidas = await this.prisma.subscription.findMany({
      where: { status: 'PAST_DUE', business: SOLO_REALES },
      orderBy: { currentPeriodEnd: 'desc' },
      select: { id: true, origin: true, esPrueba: true, gracePeriodDays: true, currentPeriodEnd: true, business: { select: { id: true, name: true } } },
    });
    const yaSalieron = await this.yaSalieron(vencidas.map(claveDeLaVencida));
    const nuevas = vencidas.filter((v) => !yaSalieron.has(claveDeLaVencida(v)));
    if (nuevas.length <= DE_A_UNA) {
      for (const vencida of nuevas) await this.equipo?.avisar(avisoDeVencida(vencida, ahora));
      return;
    }
    const juntas = avisoDeVencidas(nuevas);
    await this.equipo?.avisar(juntas);
    // Si Expo falló no quedan marcadas, y salen en la corrida siguiente.
    if ((await this.yaSalieron([juntas.unaVez])).size === 0) return;
    await this.prisma.avisoEquipoEnviado.createMany({ data: nuevas.map((v) => ({ asunto: claveDeLaVencida(v), enviadoEn: ahora })), skipDuplicates: true });
  }

  // ── Lo que comparten ──────────────────────────────────────────────────────

  /**
   * Desde cuándo se controla: la primera corrida después de publicar esto. Lo que ya venía esperando o ya había fallado no
   * avisa.
   */
  private async desdeCuando(ahora: Date): Promise<Date> {
    if (this.desde) return this.desde;
    const leer = () => this.prisma.avisoEquipoEstado.findUnique({ where: { clave: DESDE }, select: { valor: true } });
    let fila = await leer();
    if (!fila) {
      await this.prisma.avisoEquipoEstado.createMany({ data: [{ clave: DESDE, valor: { desde: ahora.toISOString() } }], skipDuplicates: true });
      fila = await leer();
    }
    const guardada = new Date((fila?.valor as { desde?: string } | null)?.desde ?? ahora);
    this.desde = Number.isNaN(guardada.getTime()) ? ahora : guardada;
    return this.desde;
  }

  /** De esas claves, las que ya salieron: así lo que sigue igual no se vuelve a armar en cada corrida. */
  private async yaSalieron(claves: string[]): Promise<Set<string>> {
    if (claves.length === 0) return new Set();
    const filas = await this.prisma.avisoEquipoEnviado.findMany({ where: { asunto: { in: claves } }, select: { asunto: true } });
    return new Set(filas.map((f) => f.asunto));
  }

  private async sinTirar(que: string, hacer: () => Promise<void>): Promise<void> {
    try {
      await hacer();
    } catch (e) {
      this.logger.warn(`Avisos del equipo: no se pudo revisar ${que} — ${describeError(e)}`);
    }
  }
}

const comoAnotadas = (valor: unknown): Anotadas => (valor && typeof valor === 'object' ? (valor as Anotadas) : {});
