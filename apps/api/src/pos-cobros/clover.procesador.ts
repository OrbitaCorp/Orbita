import { Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import type { PosCobro } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ambienteClover, clover, CloverError, type PagoClover } from './clover.api';
import { CloverCuenta } from './clover.cuenta';
import { noContesta, type Novedad, type Procesador } from './cobro';
import type { MedioCobro } from './dto/pos-cobros.dto';

const MINUTOS = 4;
/** Lo que se espera un "no" enseguida (ocupado, cuenta mal) antes de decirle a la caja que ya se mandó. */
const ENSEGUIDA_MS = 2_500;
/** Si en este tiempo Clover no dijo que no encuentra el aparato, el importe está en la pantalla. */
const LLEGO_MS = 16_000;
/** Lo que se espera, después de cancelar, a que el aparato confirme cómo terminó. */
const CORTE_MS = 6_000;

/** Cómo terminó un pedido, guardado en `detalle` mientras el cobro sigue pendiente: se manda desde un servidor y puede preguntar otro. */
type Fin = 'PAGADO' | 'CANCELADO' | 'RECHAZADO' | 'SIN_APARATO' | 'PARCIAL';
const FINES = new Set<string>(['CANCELADO', 'RECHAZADO', 'SIN_APARATO', 'PARCIAL'] satisfies Fin[]);
const MOTIVOS: Record<string, string> = {
  CANCELADO: 'Se canceló y no se cobró.',
  RECHAZADO: 'La tarjeta fue rechazada.',
  SIN_APARATO: 'No encontramos el Clover. Fijate que esté prendido, con internet y con la app Cloud Pay Display abierta.',
  PARCIAL: 'En el Clover se pagó solo una parte. Devolvelo ahí y cobrá de nuevo.',
};

const COBRADO = new Set(['SUCCESS', 'AUTH', 'AUTH_COMPLETED']);
/** Lo que pasó con la plata. Lo que no se conoce sigue esperando: nunca se da por pago. */
export function estadoPagoClover(p: PagoClover): 'PAGADO' | 'DEVUELTO' | 'RECHAZADO' | 'PENDIENTE' {
  const vueltas = Array.isArray(p.refunds) ? p.refunds : p.refunds?.elements ?? [];
  if (p.result === 'VOIDED' || p.result === 'VOIDING' || (vueltas.length && vueltas.reduce((s, r) => s + (r.amount ?? 0), 0) >= (p.amount ?? Infinity))) return 'DEVUELTO';
  return COBRADO.has(p.result ?? '') ? 'PAGADO' : p.result === 'FAIL' ? 'RECHAZADO' : 'PENDIENTE';
}
/** Con qué pagó. */
export function medioClover(p: PagoClover, pedido: MedioCobro): MedioCobro {
  if (p.cardTransaction?.entryType === 'QR_CODE') return 'QR';
  const t = p.tender?.labelKey ?? '';
  return /debit/i.test(t) ? 'DEBIT_CARD' : /credit/i.test(t) ? 'CREDIT_CARD' : pedido;
}
/** Cómo terminó, según el error con el que contestó. null: no se sabe, y puede seguir en el aparato. */
export function finDe(e: unknown): Fin | null {
  if (!(e instanceof CloverError)) return null;
  if (e.status === 209 || /cancel/i.test(e.message)) return 'CANCELADO';
  if (/could not establish a connection/i.test(e.message) || e.status === 501) return 'SIN_APARATO';
  return /declin/i.test(e.message) ? 'RECHAZADO' : null;
}

/**
 * Los aparatos Clover (Flex, Mini). Se diferencia de los demás en que **la respuesta al pedido llega recién cuando se pagó**: queda abierta
 * de fondo y, al terminar, se anota en el cobro. La caja no la espera: pregunta como siempre. Si se corta en el medio, el pago se busca en
 * la cuenta de Clover por el id del cobro.
 */
@Injectable()
export class CloverProcesador implements Procesador {
  readonly nombre = 'CLOVER';
  readonly recuperaSinOrden = true;
  private readonly logger = new Logger(CloverProcesador.name);
  /** Los pedidos que este servidor tiene abiertos. */
  private readonly abiertos = new Map<string, Promise<Fin | null>>();
  private readonly devolviendo = new Set<string>();

  constructor(private readonly prisma: PrismaService, private readonly cuenta: CloverCuenta) {}

  async destino(businessId: string, puesto: string, medio: MedioCobro) {
    const posnet = medio === 'QR' ? undefined : await this.cuenta.deLaCaja(businessId, puesto);
    if (!posnet || !ambienteClover()) throw new UnprocessableEntityException('Esta caja no tiene un Clover elegido. Se elige en Configuración.');
    return { posnet, minutos: MINUTOS };
  }

  async pedir(c: PosCobro, otraVez: boolean) {
    const mandado = { ordenId: null, qr: null };
    if (this.abiertos.has(c.id) || c.detalle) return mandado;
    try {
      const a = await this.cuenta.acceso(c.businessId);
      let falla: unknown;
      const pedido = clover.cobrar(a, { cobro: c.id, serie: c.posnet!, centavos: centavos(c), debito: c.medio === 'DEBIT_CARD', segundos: MINUTOS * 60 })
        .then((p) => this.pagado(c, p), (e: unknown) => { falla = e; return finDe(e); })
        .then(async (fin) => { if (fin) await this.terminado(c, fin); return fin; })
        .catch((e: unknown) => { this.logger.error(`No se pudo anotar cómo terminó el cobro ${c.id}: ${String(e)}`); return null; })
        .finally(() => { this.abiertos.delete(c.id); });
      this.abiertos.set(c.id, pedido);
      void pedido.then(() => clover.inicio(a, c.posnet!)).catch(() => { /* queda en la pantalla del último pago */ });
      const fin = await Promise.race([pedido, esperar(ENSEGUIDA_MS)]);
      if (fin === 'SIN_APARATO') throw new UnprocessableEntityException(MOTIVOS.SIN_APARATO);
      if (falla && !fin) {
        // Ocupado con este mismo cobro: es el pedido anterior, que sigue ahí.
        if (falla instanceof CloverError && falla.status === 503 && falla.codigo !== 'apagado') { if (otraVez) return mandado; throw new UnprocessableEntityException('El Clover está ocupado con otra cosa. Terminala o cancelala ahí y probá de nuevo.'); }
        throw this.cuenta.explicar(falla, c.businessId) ?? ((falla as CloverError).status >= 500 ? noContesta('Clover') : new UnprocessableEntityException('Clover no aceptó el cobro. Cobrá de otra forma y avisanos.'));
      }
      return mandado;
    } catch (e) { throw e instanceof CloverError ? this.cuenta.explicar(e, c.businessId) ?? noContesta('Clover') : e; }
  }

  async ver(c: PosCobro): Promise<Novedad> {
    if (c.devolviendo && this.devolviendo.has(c.id)) return { estado: 'PAGADO' };
    // Este servidor está esperando la respuesta: hasta que llegue no hay nada nuevo para preguntar.
    if (this.abiertos.has(c.id) && !c.detalle) return { estado: 'PENDIENTE', enPosnet: Date.now() - c.createdAt.getTime() > LLEGO_MS };
    const p = await this.buscar(c);
    if (c.devolviendo) return p && estadoPagoClover(p) === 'DEVUELTO' ? { estado: 'DEVUELTO' } : { estado: 'PAGADO', noDevuelto: 'No se llegó a devolver. Probá de nuevo.' };
    if (p && estadoPagoClover(p) !== 'RECHAZADO' && p.amount !== undefined && p.amount !== centavos(c)) return this.novedadDe('PARCIAL', c);
    const estado = p && estadoPagoClover(p);
    if (estado === 'PAGADO') return { estado, ordenId: p!.id, medio: medioClover(p!, c.medio as MedioCobro) };
    if (estado === 'DEVUELTO') return { estado: 'CANCELADO', detalle: 'CANCELADO' };
    if (c.detalle === 'PAGADO' || FINES.has(c.detalle ?? '')) return this.novedadDe(c.detalle as Fin, c);
    // Rechazada no lo termina: en el aparato se puede probar con otra. Y pasado el tiempo el aparato ya lo cerró solo.
    return c.vence.getTime() + 30_000 < Date.now() ? { estado: 'VENCIDO' } : { estado: 'PENDIENTE' };
  }

  async cancelar(c: PosCobro): Promise<Novedad> {
    if (c.detalle) return this.ver(c);
    const pedido = this.abiertos.get(c.id);
    try { await clover.cancelar(await this.cuenta.acceso(c.businessId), c.posnet!); } catch (e) {
      if (!(e instanceof CloverError) || e.status === 401 || e.status === 403) throw this.explicado(e, c);
      this.logger.warn(`Clover, negocio ${c.businessId}: ${e.status} al cancelar el cobro ${c.id}`);
    }
    if (pedido) await Promise.race([pedido, esperar(CORTE_MS)]);
    return this.ver((await this.prisma.posCobro.findFirst({ where: { id: c.id, businessId: c.businessId } })) ?? c);
  }

  async devolver(c: PosCobro): Promise<Novedad> {
    this.devolviendo.add(c.id);
    try {
      // Ya está: se había cortado la respuesta, o se hizo desde el aparato.
      const p = await this.buscar(c);
      if (p && estadoPagoClover(p) === 'DEVUELTO') return { estado: 'DEVUELTO' };
      const a = await this.cuenta.acceso(c.businessId);
      const lista = await clover.devolver(a, { cobro: c.id, pago: c.ordenId!, serie: c.posnet! });
      void clover.inicio(a, c.posnet!).catch(() => { /* queda en la pantalla de la devolución */ });
      return lista ? { estado: 'DEVUELTO' } : { estado: 'PAGADO', noDevuelto: 'Clover todavía no la confirmó. Volvé a tocar Devolver en un momento.' };
    } catch (e) {
      if (finDe(e) === 'SIN_APARATO') throw new UnprocessableEntityException(`Para devolver hace falta el aparato. ${MOTIVOS.SIN_APARATO}`);
      if (e instanceof CloverError && e.status === 503) throw new UnprocessableEntityException('El Clover está ocupado con otra cosa. Terminala o cancelala ahí y probá de nuevo.');
      if (e instanceof CloverError && ((e.status >= 400 && e.status < 500 && ![401, 403, 429].includes(e.status)) || e.status === 209)) {
        this.explicado(e, c);
        throw new UnprocessableEntityException('Clover no lo devolvió desde acá. Hacelo desde el aparato y después volvé a tocar Devolver para anotarlo.');
      }
      throw this.explicado(e, c);
    } finally { this.devolviendo.delete(c.id); }
  }

  motivo(detalle: string) { return MOTIVOS[detalle] ?? null; }

  /** El pago de este cobro en la cuenta de Clover. Puede haber varios: el rechazado y el que anduvo. */
  private async buscar(c: PosCobro): Promise<PagoClover | null> {
    const vale = { PAGADO: 3, DEVUELTO: 2, PENDIENTE: 1, RECHAZADO: 0 };
    try {
      return (await clover.pagos(await this.cuenta.acceso(c.businessId), c.id)).sort((x, y) => vale[estadoPagoClover(y)] - vale[estadoPagoClover(x)])[0] ?? null;
    } catch (e) { throw this.explicado(e, c); }
  }
  private explicado(e: unknown, c: PosCobro) { return this.cuenta.explicar(e, c.businessId) ?? noContesta('Clover'); }
  private novedadDe(fin: Fin, c: PosCobro): Novedad { return fin === 'PAGADO' ? { estado: 'PAGADO', medio: c.medio as MedioCobro } : { estado: 'CANCELADO', detalle: fin }; }

  /** Contestó que se pagó. Que sea de este cobro, entero, y aprobado. */
  private async pagado(c: PosCobro, p: PagoClover | null): Promise<Fin | null> {
    if (!p?.id) return null;
    if (estadoPagoClover(p) !== 'PAGADO') return p.result === 'FAIL' ? 'RECHAZADO' : null;
    if (p.amount !== centavos(c)) { this.logger.error(`El cobro ${c.id} se pagó por otro importe: ${p.amount}`); return 'PARCIAL'; }
    await this.prisma.posCobro.updateMany({ where: { id: c.id, businessId: c.businessId, estado: 'PENDIENTE', ordenId: null }, data: { ordenId: p.id } });
    return 'PAGADO';
  }
  private async terminado(c: PosCobro, detalle: Fin) {
    await this.prisma.posCobro.updateMany({ where: { id: c.id, businessId: c.businessId, estado: 'PENDIENTE' }, data: { detalle } });
  }
}
const centavos = (c: PosCobro) => Math.round(Number(c.monto) * 100);
const esperar = (ms: number) => new Promise<null>((listo) => { setTimeout(() => listo(null), ms).unref(); });
