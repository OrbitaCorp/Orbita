import { HttpException, Injectable, Logger } from '@nestjs/common';
import { Prisma, type PosPaywayLote } from '@prisma/client';
import { buscarSucursalPrincipal } from '../common/utils/sucursal-principal';
import { claveDeCaja } from '../pos/dominio/sucursal';
import { PrismaService } from '../prisma/prisma.service';
import { porPuesto } from './cobro';
import { ambientePayway, payway, PaywayError, type CierrePayway } from './payway.api';
import { PaywayProcesador } from './payway.procesador';

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
/** Más atrás no se mira: lo que quedó sin cerrar tanto tiempo ya lo resolvió el comercio con Payway. */
const HASTA = 15 * 24 * HORA;
/** Una caja que nadie cierra no puede dejar la plata sin acreditar. */
const DEMASIADO = 20 * HORA;
/** Con el posnet apagado, el pedido lo espera. Pasado esto se da por perdido y se pide otro. */
const PACIENCIA = 12 * HORA;
/** Si se cortó la respuesta y Payway no lo tiene, no llegó. */
const PERDIDO = 2 * MINUTO;
const ENTRE_INTENTOS = HORA;
const INTENTOS_POR_DIA = 5;

/** Lo que ve la caja. AL_DIA: no hay nada para cerrar. FALTA: cobró y todavía no se pidió. CERRANDO: espera al posnet. */
export interface LoteVisible { estado: 'AL_DIA' | 'FALTA' | 'CERRANDO' | 'FALLO'; desde: Date | null }

/** Un estado que no se conoce sigue esperando: nunca se da por cerrado. */
export const pasoDeCierre = (s: string) => (s === 'CONFIRMED' ? 'CERRADO' : s === 'DECLINED' || s === 'ERROR' ? 'FALLO' : 'PENDIENTE');
/** Después de uno que falló, cuándo se prueba solo otra vez. `fallos`: los del último día. */
export const tocaReintentar = (ultimo: Date, fallos: number, ahora: Date) => fallos < INTENTOS_POR_DIA && ahora.getTime() - ultimo.getTime() >= ENTRE_INTENTOS;

/**
 * El cierre de lote de las terminales de Payway. **Sin él, Payway no acredita lo cobrado.** Sale solo: lo pide la caja al cerrarse, que
 * es cuando el posnet sigue prendido, y si no se pudo lo termina la tarea de cada 5 minutos. No hay nada que configurar.
 */
@Injectable()
export class PaywayLotes {
  private readonly logger = new Logger(PaywayLotes.name);
  constructor(private readonly prisma: PrismaService, private readonly procesador: PaywayProcesador) {}

  async estado(businessId: string, puesto = ''): Promise<LoteVisible> {
    const terminal = await this.terminalDe(businessId, puesto);
    return terminal ? this.comoEsta(businessId, terminal) : { estado: 'AL_DIA', desde: null };
  }

  /** Lo pide la caja. `aMano`: ya lo cerraron en el aparato, y Payway no lo cuenta. */
  async cerrar(businessId: string, puesto = '', aMano = false): Promise<LoteVisible> {
    const terminal = await this.terminalDe(businessId, puesto);
    if (!terminal) return { estado: 'AL_DIA', desde: null };
    if (aMano) {
      await this.prisma.$transaction([
        this.prisma.posPaywayLote.deleteMany({ where: { businessId, terminal, estado: 'PENDIENTE' } }),
        this.prisma.posPaywayLote.create({ data: { businessId, terminal, estado: 'CERRADO', detalle: 'A_MANO', cerradoEn: new Date() } }),
      ]);
      return this.comoEsta(businessId, terminal);
    }
    const como = await this.comoEsta(businessId, terminal);
    // El que falló se puede repetir en cualquier momento; si no, espera a que cierren todas las cajas que usan ese posnet.
    if (como.estado === 'FALLO' || (como.estado === 'FALTA' && !(await this.enUso(businessId, terminal)))) {
      await this.pedir(businessId, terminal);
      return this.comoEsta(businessId, terminal);
    }
    return como;
  }

  /** La red de seguridad, cada 5 minutos: sigue los que están en camino y pide los que nadie pidió. */
  async cerrarPendientes(ahora = new Date()): Promise<{ pedidos: number }> {
    if (!ambientePayway()) return { pedidos: 0 };
    const negocios = (await this.prisma.posPayway.findMany({ select: { businessId: true } })).map((x) => x.businessId);
    if (!negocios.length) return { pedidos: 0 };
    const cobraron = await this.prisma.posCobro.groupBy({ by: ['businessId', 'posnet'], where: { businessId: { in: negocios }, proveedor: 'PAYWAY', posnet: { not: null }, pagadoEn: { not: null }, createdAt: { gte: new Date(ahora.getTime() - HASTA) } } });
    let pedidos = 0;
    for (const { businessId, posnet } of cobraron) {
      const terminal = posnet!;
      // Uno que falla no frena a los demás comercios.
      try {
        const { estado, desde } = await this.comoEsta(businessId, terminal);
        if (estado === 'AL_DIA' || estado === 'CERRANDO') continue;
        if (estado === 'FALLO') {
          const fallos = await this.prisma.posPaywayLote.findMany({ where: { businessId, terminal, estado: 'FALLO', createdAt: { gte: new Date(ahora.getTime() - 24 * HORA) } }, select: { createdAt: true }, orderBy: { createdAt: 'desc' } });
          if (fallos[0] && !tocaReintentar(fallos[0].createdAt, fallos.length, ahora)) continue;
        }
        const viejo = !!desde && ahora.getTime() - desde.getTime() > DEMASIADO;
        if (!viejo && (await this.enUso(businessId, terminal))) continue;
        await this.pedir(businessId, terminal);
        pedidos++;
      } catch (e) {
        this.logger.warn(`Cierre de lote de Payway, negocio ${businessId}: ${e instanceof Error ? e.message : e}`);
      }
    }
    if (pedidos) this.logger.log(`Cierres de lote de Payway pedidos: ${pedidos}`);
    return { pedidos };
  }

  private async terminalDe(businessId: string, puesto: string): Promise<string | null> {
    if (!ambientePayway()) return null;
    const f = await this.prisma.posPayway.findUnique({ where: { businessId }, select: { terminales: true } });
    return porPuesto(f?.terminales)[puesto] ?? null;
  }

  private async comoEsta(businessId: string, terminal: string): Promise<LoteVisible> {
    let ultimo = await this.prisma.posPaywayLote.findFirst({ where: { businessId, terminal }, orderBy: { createdAt: 'desc' } });
    if (ultimo?.estado === 'PENDIENTE') ultimo = await this.alDia(ultimo);
    if (ultimo?.estado === 'PENDIENTE') return { estado: 'CERRANDO', desde: ultimo.createdAt };
    const cerrado = ultimo?.estado === 'CERRADO' ? ultimo : await this.prisma.posPaywayLote.findFirst({ where: { businessId, terminal, estado: 'CERRADO' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
    // Desde que se pidió el último, no desde que terminó: lo que entró en el medio puede no haber quedado adentro.
    const primero = await this.prisma.posCobro.findFirst({
      where: { businessId, proveedor: 'PAYWAY', posnet: terminal, createdAt: { gte: new Date(Date.now() - HASTA) }, pagadoEn: cerrado ? { gt: cerrado.createdAt } : { not: null } },
      orderBy: { pagadoEn: 'asc' }, select: { pagadoEn: true },
    });
    if (!primero) return { estado: 'AL_DIA', desde: null };
    return { estado: ultimo?.estado === 'FALLO' ? 'FALLO' : 'FALTA', desde: primero.pagadoEn };
  }

  /** Si alguna de las cajas que cobran con esa terminal está abierta. */
  private async enUso(businessId: string, terminal: string): Promise<boolean> {
    const [f, principal, abiertas] = await Promise.all([
      this.prisma.posPayway.findUnique({ where: { businessId }, select: { terminales: true } }),
      buscarSucursalPrincipal(this.prisma, businessId),
      this.prisma.posCaja.findMany({ where: { businessId, cerradaEn: null }, select: { puesto: true, branchId: true } }),
    ]);
    const terminales = porPuesto(f?.terminales);
    return abiertas.some((c) => terminales[claveDeCaja(c.puesto, c.branchId === principal?.id ? null : c.branchId)] === terminal);
  }

  private async pedir(businessId: string, terminal: string): Promise<void> {
    // Primero la fila: si se corta la respuesta, el cierre no queda sin rastro.
    const lote = await this.prisma.posPaywayLote.create({ data: { businessId, terminal } })
      .catch((e: unknown) => { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null; throw e; });
    if (!lote) return; // ya lo está pidiendo otro
    try { await this.anotar(lote, await payway.cerrarLote(await this.procesador.claves(businessId), terminal)); } catch (e) {
      this.logger.warn(`Cierre de lote de Payway, negocio ${businessId}: ${e instanceof PaywayError ? `${e.status} ${e.codigo} ${e.message}` : e instanceof Error ? e.message : e}`);
      // Si no contestó pudo haber llegado: queda pendiente y se busca después. Si dijo que no, falló.
      if (e instanceof HttpException || (e instanceof PaywayError && e.status >= 400 && e.status < 500 && e.status !== 429)) await this.fallo(lote, e instanceof PaywayError ? e.codigo || String(e.status) : 'SIN_CLAVES');
      else if (!(e instanceof PaywayError)) throw e;
    }
  }

  /** Le pregunta a Payway por uno en camino. Si no contesta queda como estaba. */
  private async alDia(lote: PosPaywayLote): Promise<PosPaywayLote> {
    const edad = Date.now() - lote.createdAt.getTime();
    try {
      const k = await this.procesador.claves(lote.businessId);
      // Cinco segundos de margen: los relojes no son el mismo.
      const c = lote.cierreId ? await payway.verLote(k, lote.cierreId) : (await payway.buscarLotes(k, lote.terminal, lote.createdAt)).find((x) => Date.parse(x.settlement_request_date ?? '') >= lote.createdAt.getTime() - 5_000);
      if (c) await this.anotar(lote, c);
      if ((!c && edad > PERDIDO) || (c && pasoDeCierre(c.settlement_status) === 'PENDIENTE' && edad > PACIENCIA)) await this.fallo(lote, 'SIN_RESPUESTA');
    } catch (e) {
      if (!(e instanceof PaywayError || e instanceof HttpException)) throw e;
      this.logger.warn(`No se pudo ver el cierre de lote ${lote.id}: ${e.message}`);
      if (edad > PACIENCIA) await this.fallo(lote, 'SIN_RESPUESTA');
    }
    return (await this.prisma.posPaywayLote.findFirst({ where: { id: lote.id, businessId: lote.businessId } })) ?? lote;
  }

  private async anotar(lote: PosPaywayLote, c: CierrePayway): Promise<void> {
    const estado = pasoDeCierre(c.settlement_status);
    await this.prisma.posPaywayLote.updateMany({
      where: { id: lote.id, businessId: lote.businessId, estado: 'PENDIENTE' },
      data: { estado, cierreId: c.settlement_id, ...(estado === 'CERRADO' && { cerradoEn: new Date() }), ...(estado === 'FALLO' && { detalle: `${c.settlement_status} ${c.acquirer_response_code ?? ''}`.trim().slice(0, 60) }) },
    });
  }
  private async fallo(lote: PosPaywayLote, detalle: string): Promise<void> {
    await this.prisma.posPaywayLote.updateMany({ where: { id: lote.id, businessId: lote.businessId, estado: 'PENDIENTE' }, data: { estado: 'FALLO', detalle: detalle.slice(0, 60) } });
  }
}
