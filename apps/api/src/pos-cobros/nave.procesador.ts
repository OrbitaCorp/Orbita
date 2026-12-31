import { Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { nombreDeClave } from '../pos/dominio/sucursal';
import type { PosCobro } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MemberContext } from '../common/types/auth-context.type';
import { noContesta, porPuesto, type Aviso, type Novedad, type Procesador } from './cobro';
import { ambienteNave, nave, NaveError, type EstadoIntencion, type IntencionNave, type PagoNave } from './nave.api';
import type { MedioCobro } from './dto/pos-cobros.dto';

const MINUTOS = 5;
/** De un cobro que se supo por su aviso solo se conoce el pago, no el pedido que se mandó al aparato. */
const SOLO_PAGO = 'pago:';
const vencido = (c: PosCobro) => c.vence.getTime() < Date.now();
const sinRespuesta = (e: NaveError) => e.status === 0 || e.status === 429 || e.status >= 500;

const PASOS: Record<EstadoIntencion, Pick<Novedad, 'estado' | 'enPosnet'>> = {
  PENDING: { estado: 'PENDIENTE' },
  PROCESSED: { estado: 'PENDIENTE', enPosnet: true },
  // Una tarjeta rechazada no lo cierra: en el aparato se puede probar con otra. Por eso `ver` lo saca antes de darlo por perdido.
  FAILURE_PROCESSED: { estado: 'PENDIENTE', enPosnet: true },
  SUCCESS_PROCESSED: { estado: 'PAGADO' },
  DISABLED: { estado: 'CANCELADO' },
  BLOCKED: { estado: 'CANCELADO' },
  EXPIRED: { estado: 'VENCIDO' },
};
/** Un estado que no se conoce sigue esperando: nunca se da por pago. */
export const pasoNave = (s: string | undefined) => PASOS[s as EstadoIntencion] ?? { estado: 'PENDIENTE' as const };

const DEVUELTOS = new Set(['CANCELLED', 'REFUNDED', 'PURCHARSE_REVERSED', 'CHARGED_BACK']); // así lo escribe Nave
/** Lo que pasó con la plata. En disputa todavía la tiene el negocio. */
export function estadoPagoNave(p: PagoNave): 'PAGADO' | 'DEVUELTO' | 'CANCELADO' | 'PENDIENTE' {
  const s = p.status?.name ?? '';
  return s === 'APPROVED' || s === 'CHARGEBACK_REVIEW' ? 'PAGADO' : DEVUELTOS.has(s) ? 'DEVUELTO' : s === 'REJECTED' ? 'CANCELADO' : 'PENDIENTE';
}
/** Con qué pagó. Lo que no es una tarjeta es la billetera del cliente, por el QR del aparato. */
export function medioNave(p: PagoNave, pedido: MedioCobro): MedioCobro {
  const tarjeta = p.payment_method?.card_type?.toUpperCase() ?? '';
  if (/DEBIT|PREPA/.test(tarjeta)) return 'DEBIT_CARD';
  if (/CREDIT/.test(tarjeta)) return 'CREDIT_CARD';
  return p.payment_method?.type && p.payment_method.type !== 'card_payment' ? 'QR' : pedido;
}

const SIN_FONDOS = 'No hay fondos suficientes.';
const VENCIDA = 'La tarjeta está vencida.';
const NO_VALIDA = 'La tarjeta no es válida.';
const BANCO_CAIDO = 'El banco no está contestando. Probá de nuevo en un momento.';
const MOTIVOS: Record<string, string> = {
  no_amount_available: SIN_FONDOS, error_of_debit: SIN_FONDOS, account_insufficient_available: SIN_FONDOS,
  denied_card_expired: VENCIDA, expired_card_invalid_expiry_date: VENCIDA,
  invalid_or_nonexistent_account: NO_VALIDA, account_identity_validation_error: NO_VALIDA, invalid_transaction: 'La tarjeta no permite este pago.',
  interruption_at_emitter: BANCO_CAIDO, alert_sent: BANCO_CAIDO, gateway_not_available: BANCO_CAIDO,
  invalid_card_type: 'El comercio no acepta ese tipo de tarjeta.', restricted_card: 'La tarjeta no permite este pago.', blocked_by_cardholder: 'La tarjeta está bloqueada por su titular.',
  exceeds_amount_limit: 'El importe supera el límite de la tarjeta.', cvv2_failure: 'El código de seguridad de la tarjeta es incorrecto.',
  DISABLED: 'Se canceló y no se cobró.', BLOCKED: 'Nave bloqueó este cobro después de varios intentos. Cobrá de otra forma.',
};
const AL_DEVOLVER: Record<string, string> = {
  REFUND_PERIOD_EXPIRED: 'Pasó el plazo que da Nave para devolverlo. Arreglalo con el cliente de otra forma.',
  REFUND_NOT_ENABLED: 'Tu cuenta de Nave no tiene habilitadas las devoluciones desde un sistema. Hacela desde Nave y después volvé a tocar Devolver para anotarla.',
};

/**
 * Los Nave Point. Le avisa al comercio cuando se paga, pero igual se le pregunta: la caja no depende de que el aviso llegue. Hace falta
 * en un solo caso: si se corta la respuesta al pedirlo, Nave no deja buscarlo por el id del cobro, así que no se manda de nuevo.
 */
@Injectable()
export class NaveProcesador implements Procesador {
  readonly nombre = 'NAVE';
  readonly recuperaSinOrden = false;
  private readonly logger = new Logger(NaveProcesador.name);

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  // ─── Dejarlo listo ────────────────────────────────────────────────────────

  async estado(businessId: string) {
    const f = await this.prisma.posNave.findUnique({ where: { businessId }, select: { puntos: true } });
    return { disponible: !!ambienteNave(), puntos: porPuesto(f?.puntos) };
  }

  /**
   * El punto de venta de esa caja. Nave no da la lista por la API ni deja probarlo sin cobrar: el id lo copia el comercio, y si está mal se
   * ve en el primer cobro. Dos cajas pueden compartirlo.
   */
  async elegirPunto(m: MemberContext, puesto: string, punto: string | null) {
    const { businessId } = m;
    if (!(await this.prisma.posConfig.count({ where: { businessId } }))) throw new NotFoundException('Este negocio no tiene el punto de venta.');
    const f = await this.prisma.posNave.findUnique({ where: { businessId }, select: { puntos: true } });
    const { [puesto]: anterior, ...resto } = porPuesto(f?.puntos);
    const puntos = punto ? { ...resto, [puesto]: punto } : resto;
    await this.prisma.posNave.upsert({ where: { businessId }, create: { businessId, puntos }, update: { puntos }, select: { businessId: true } });
    await this.anotar(m, `punto de venta nave ${puesto}`.trim(), anterior ?? null, punto);
    return this.estado(businessId);
  }

  private anotar(m: MemberContext, field: string, before: string | null, after: string | null) {
    return this.audit.registrar({ businessId: m.businessId, memberId: m.memberId, entityType: 'pos_config', entityId: m.businessId, action: 'UPDATE', changes: [{ field, before, after }] });
  }

  // ─── Cobrar ───────────────────────────────────────────────────────────────

  async destino(businessId: string, puesto: string, medio: MedioCobro) {
    const f = medio === 'QR' ? null : await this.prisma.posNave.findUnique({ where: { businessId }, select: { puntos: true } });
    const posnet = porPuesto(f?.puntos)[puesto];
    if (!posnet || !ambienteNave()) throw new UnprocessableEntityException('Esta caja no tiene un Nave Point elegido. Se elige en Configuración.');
    return { posnet, minutos: MINUTOS };
  }

  async pedir(c: PosCobro, otraVez: boolean) {
    // Puede estar en el aparato y no hay cómo saberlo: mandarlo de nuevo lo cobraría dos veces.
    if (otraVez) return { ordenId: null, qr: null };
    try {
      const { id } = await nave.crear({ id: c.id, punto: c.posnet!, monto: c.monto.toFixed(2), detalle: nombreDeClave(c.puesto) || 'Caja', segundos: MINUTOS * 60 });
      return { ordenId: id, qr: null };
    } catch (e) {
      if (!(e instanceof NaveError) || !sinRespuesta(e)) throw this.explicar(e, c.businessId);
      this.logger.warn(`Nave, negocio ${c.businessId}: ${e.status} ${e.codigo} al pedir el cobro ${c.id}`);
      if (e.noLlego) throw new UnprocessableEntityException('Nave no está contestando. Probá de nuevo en un momento.');
      return { ordenId: null, qr: null };
    }
  }

  ver(c: PosCobro): Promise<Novedad> {
    return this.hacer(c, async () => {
      const solo = this.soloPago(c);
      if (solo) return this.conPago(c, await nave.pago(solo));
      const i = await this.intencion(c);
      if (!i) return this.sinRastro(c);
      const s = i.status?.name;
      // La rechazaron: se saca para que nadie lo pague después de que la caja lo dio por perdido. Y también si pasó el tiempo y no venció solo.
      return s === 'FAILURE_PROCESSED' || (s === 'PENDING' && vencido(c)) ? this.sacar(c) : this.novedad(c, i);
    });
  }

  cancelar(c: PosCobro): Promise<Novedad> {
    return this.soloPago(c) ? this.ver(c) : this.hacer(c, () => this.sacar(c));
  }

  devolver(c: PosCobro): Promise<Novedad> {
    return this.hacer(c, async () => {
      const id = this.soloPago(c) ?? this.pagoDe(await nave.ver(c.ordenId!));
      if (!id) throw new NaveError(422, 'sin_pago', 'La intención no trae el pago');
      // Ya está: se había cortado la respuesta, o se hizo desde Nave.
      if (estadoPagoNave(await nave.pago(id)) === 'DEVUELTO') return { estado: 'DEVUELTO' };
      const p = await nave.devolver(id);
      // Solo se devuelve entero y una vez: volver a pedirlo no la devuelve dos veces.
      return estadoPagoNave(p) === 'DEVUELTO' ? { estado: 'DEVUELTO' } : { estado: 'PAGADO', noDevuelto: 'Nave la está haciendo y todavía no la confirmó. Volvé a tocar Devolver en un momento.' };
    }, true);
  }

  /** El aviso trae los ids: se le pregunta a Nave y tiene que ser de este cobro. */
  reconocer(c: PosCobro, aviso: Aviso): Promise<Novedad | null> {
    return this.hacer(c, async () => {
      try {
        if (aviso.orden) {
          const i = await nave.ver(aviso.orden);
          return this.esMio(c, i) ? { ...(await this.novedad(c, i)), ordenId: i.id } : null;
        }
        const p = aviso.pago ? await nave.pago(aviso.pago) : null;
        // Rechazada: en el aparato pueden probar con otra tarjeta, y de ese pago llega otro aviso.
        return p && this.esMio(c, p) && estadoPagoNave(p) !== 'CANCELADO' ? { ...this.conPago(c, p), ...(estadoPagoNave(p) !== 'PENDIENTE' && { ordenId: SOLO_PAGO + p.id }) } : null;
      } catch (e) { if (e instanceof NaveError && e.status === 404) return null; throw e; }
    });
  }

  motivo(detalle: string) { return MOTIVOS[detalle] ?? (detalle === detalle.toLowerCase() || detalle === 'REJECTED' ? 'El banco rechazó el pago.' : null); }

  private soloPago(c: PosCobro) { return c.ordenId?.startsWith(SOLO_PAGO) ? c.ordenId.slice(SOLO_PAGO.length) : null; }
  private esMio(c: PosCobro, x: { external_payment_id?: string | null }) { return x.external_payment_id?.toLowerCase() === c.id; }
  private async intencion(c: PosCobro): Promise<IntencionNave | null> {
    try { return await nave.ver(c.ordenId!); } catch (e) { if (e instanceof NaveError && e.status === 404) return null; throw e; }
  }
  /** Nave no lo tiene. Se da por perdido recién cuando ya venció. */
  private sinRastro(c: PosCobro): Novedad { return { estado: vencido(c) ? 'VENCIDO' : 'PENDIENTE' }; }
  /** Lo saca del aparato y vuelve a mirar. Si no deja, es que lo están pagando o ya se pagó: vale lo que diga. */
  private async sacar(c: PosCobro): Promise<Novedad> {
    try { await nave.sacar(c.ordenId!); } catch (e) { if (!(e instanceof NaveError) || sinRespuesta(e) || e.status === 401 || e.status === 403) throw e; }
    const i = await this.intencion(c);
    return i ? this.novedad(c, i) : this.sinRastro(c);
  }

  /** El pago que vale entre los intentos: el aprobado o, si no, el último. */
  private pagoDe(i: IntencionNave): string | null {
    const intentos = i.payment_attempts?.payments ?? [];
    return (intentos.find((p) => p.status === 'APPROVED') ?? intentos.at(-1))?.payment_id ?? null;
  }
  private async novedad(c: PosCobro, i: IntencionNave): Promise<Novedad> {
    if (i.external_payment_id && !this.esMio(c, i)) { this.logger.error(`La intención del cobro ${c.id} es de otro cobro`); return { estado: 'PENDIENTE' }; }
    const paso = pasoNave(i.status?.name);
    const id = this.pagoDe(i);
    // Un intento aprobado es plata que entró, diga lo que diga el pedido.
    if (paso.estado === 'PAGADO' || i.payment_attempts?.payments?.some((p) => p.status === 'APPROVED')) return id ? this.conPago(c, await nave.pago(id)) : { estado: 'PAGADO' };
    if (paso.estado !== 'CANCELADO') return paso;
    if (!id) return { estado: vencido(c) ? 'VENCIDO' : 'CANCELADO', detalle: i.status?.name };
    // Se cerró después de un rechazo: por qué fue.
    const p = await nave.pago(id).catch((e: unknown) => { if (e instanceof NaveError) return null; throw e; });
    return { estado: 'CANCELADO', detalle: i.status?.name === 'BLOCKED' ? 'BLOCKED' : p?.status?.name === 'REJECTED' ? p.status.reason_code ?? 'REJECTED' : i.status?.name };
  }
  private conPago(c: PosCobro, p: PagoNave): Novedad {
    const estado = estadoPagoNave(p);
    if (c.devolviendo) return estado === 'DEVUELTO' ? { estado } : { estado: 'PAGADO', noDevuelto: 'No se llegó a devolver. Probá de nuevo.' };
    // Todavía no lo confirmó: es momento de esperar, no de cancelar.
    if (estado === 'PENDIENTE') return { estado, enPosnet: true };
    return { estado, detalle: p.status?.reason_code, ...(estado === 'PAGADO' && { medio: medioNave(p, c.medio as MedioCobro) }) };
  }

  private async hacer<T>(c: PosCobro, f: () => Promise<T>, devolviendo = false): Promise<T> {
    try { return await f(); } catch (e) { throw this.explicar(e, c.businessId, devolviendo); }
  }
  /** Un error de Nave, dicho para quien está cobrando. El detalle queda en el registro del servidor. */
  private explicar(e: unknown, businessId: string, devolviendo = false): unknown {
    if (!(e instanceof NaveError)) return e;
    this.logger.warn(`Nave, negocio ${businessId}: ${e.status} ${e.codigo} ${e.message}`);
    if (sinRespuesta(e)) return noContesta('Nave');
    // La credencial es la de Órbita: quien está cobrando no puede arreglarlo.
    if (e.permiso) { this.logger.error('Nave no acepta la credencial de Órbita: revisar NAVE_CLIENT_ID, NAVE_CLIENT_SECRET y NAVE_AUDIENCE'); return new UnprocessableEntityException('Ahora no se puede cobrar con Nave desde la caja. Cobrá de otra forma: ya lo estamos viendo.'); }
    if (devolviendo) return new UnprocessableEntityException(AL_DEVOLVER[e.codigo] ?? 'Nave no deja devolverlo desde acá. Hacelo desde Nave y después volvé a tocar Devolver para anotarlo.');
    return new UnprocessableEntityException('Nave no aceptó el cobro. Fijate en Configuración que el ID del punto de venta sea el de este aparato, y en Nave, que Órbita figure como tu sistema de gestión.');
  }
}
