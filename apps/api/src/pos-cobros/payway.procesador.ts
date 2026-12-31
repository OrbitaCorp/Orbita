import { Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { nombreDeClave } from '../pos/dominio/sucursal';
import { ConfigService } from '@nestjs/config';
import type { PosCobro } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MemberContext } from '../common/types/auth-context.type';
import { cuitValido, formatearCuit, limpiarCuit } from '../common/utils/cuit';
import { noContesta, porPuesto, type Novedad, type Procesador } from './cobro';
import { ambientePayway, payway, PaywayError, type ClavesPayway, type EstadoPayway, type PagoPayway } from './payway.api';
import type { ConectarPaywayDto, MedioCobro } from './dto/pos-cobros.dto';

const MINUTOS = 5;
const vencido = (c: PosCobro) => c.vence.getTime() < Date.now();
const sinRespuesta = (e: PaywayError) => e.status === 0 || e.status === 429 || e.status >= 500;

const PASOS: Record<EstadoPayway, Pick<Novedad, 'estado' | 'enPosnet' | 'aprobado'>> = {
  PAYMENT_REQUEST: { estado: 'PENDIENTE' },
  PROCESSING_PAYMENT: { estado: 'PENDIENTE', enPosnet: true },
  // Aprobado por el banco no alcanza: hasta que queda confirmado, la terminal lo puede deshacer.
  WAITING_CONFIRMATION: { estado: 'PENDIENTE', enPosnet: true, aprobado: true },
  CONFIRM_REQUEST: { estado: 'PENDIENTE', enPosnet: true, aprobado: true },
  PROCESSING_CONFIRMATION: { estado: 'PENDIENTE', enPosnet: true, aprobado: true },
  UNDO_REQUEST: { estado: 'PENDIENTE', enPosnet: true },
  PROCESSING_UNDO: { estado: 'PENDIENTE', enPosnet: true },
  CONFIRMED: { estado: 'PAGADO' },
  DECLINED: { estado: 'CANCELADO' },
  UNDONE: { estado: 'CANCELADO' },
  ERROR: { estado: 'CANCELADO' },
};
/** Un estado que no se conoce sigue esperando: nunca se da por pago. */
export const pasoDe = (s: string) => PASOS[s as EstadoPayway] ?? { estado: 'PENDIENTE' as const };

/**
 * Con qué pagó. Payway no dice "débito" o "crédito": da un código de producto cuya tabla no es pública. Se saca de lo que sí dice
 * (la marca, el comprobante, las cuotas) y, si no alcanza, queda lo que se eligió en la caja.
 */
export function medioPayway(p: PagoPayway, pedido: MedioCobro): MedioCobro {
  if (p.card_type === 'QR_CODE' || p.card_brand_product === 'PI') return 'QR';
  const aplicacion = (p.client_receipt_detail ?? '').split('\n').find((l) => l.trim().startsWith('AIP')) ?? '';
  const dice = `${p.card_brand ?? ''} ${aplicacion}`.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase();
  if (/DEBIT|ELECTRON|MAESTRO|PREPAG|PREPAID/.test(dice)) return 'DEBIT_CARD';
  if (/CREDIT/.test(dice) || (p.installments_number ?? 1) > 1) return 'CREDIT_CARD';
  return pedido;
}

/** Los códigos de respuesta de las tarjetas (norma ISO 8583). */
const RECHAZOS: Record<string, string> = {
  '05': 'El banco rechazó la tarjeta.', '14': 'La tarjeta no es válida.', '51': 'La tarjeta no tiene fondos suficientes.', '54': 'La tarjeta está vencida.',
  '55': 'La clave de la tarjeta es incorrecta.', '57': 'La tarjeta no permite este pago.', '61': 'El importe supera el límite de la tarjeta.', '75': 'Se probó demasiadas veces la clave de la tarjeta.',
  '91': 'El banco de la tarjeta no está contestando. Probá de nuevo en un momento.',
};

/**
 * Las terminales de Payway (LaPos). La diferencia con otros posnet: cuando el banco aprueba, Payway espera que la caja **confirme**.
 * Lo hace `ver`, así que también lo termina el próximo cobro de esa caja si esta se cerró en el medio.
 */
@Injectable()
export class PaywayProcesador implements Procesador {
  readonly nombre = 'PAYWAY';
  readonly recuperaSinOrden = true;
  private readonly logger = new Logger(PaywayProcesador.name);

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly config: ConfigService) {}

  // ─── Dejarlo listo ────────────────────────────────────────────────────────

  async estado(businessId: string) {
    const f = await this.prisma.posPayway.findUnique({ where: { businessId }, select: { cuit: true, terminales: true } });
    return { disponible: !!ambientePayway(), conectada: !!f, cuit: f ? formatearCuit(f.cuit) : null, terminales: porPuesto(f?.terminales) };
  }

  /** Guarda las claves solo si Payway las acepta: si no, se ve acá y no con un cliente esperando. */
  async conectar(m: MemberContext, dto: ConectarPaywayDto) {
    const { businessId } = m;
    if (!(await this.prisma.posConfig.count({ where: { businessId } }))) throw new NotFoundException('Este negocio no tiene el punto de venta.');
    const cuit = limpiarCuit(dto.cuit);
    if (!cuitValido(cuit)) throw new UnprocessableEntityException('Ese CUIT no es válido. Revisá los números.');
    try { await payway.probar({ cuit, publica: dto.clavePublica, secreta: dto.claveSecreta }); } catch (e) {
      if (e instanceof PaywayError && [400, 401, 403].includes(e.status)) throw new UnprocessableEntityException('Payway no aceptó esas claves. Copialas de nuevo, enteras.');
      throw this.explicar(e, businessId);
    }
    const antes = await this.prisma.posPayway.findUnique({ where: { businessId }, select: { cuit: true } });
    // Con otro CUIT las terminales son otras.
    await this.prisma.$executeRaw`
      INSERT INTO pos_payway (business_id, cuit, clave_publica, clave_secreta)
      VALUES (${businessId}, ${cuit}, ${dto.clavePublica}, encode(pgp_sym_encrypt(${dto.claveSecreta}, ${this.llave}), 'base64'))
      ON CONFLICT (business_id) DO UPDATE SET cuit = EXCLUDED.cuit, clave_publica = EXCLUDED.clave_publica, clave_secreta = EXCLUDED.clave_secreta,
        terminales = CASE WHEN pos_payway.cuit = EXCLUDED.cuit THEN pos_payway.terminales ELSE '{}'::jsonb END, updated_at = now()`;
    await this.anotar(m, 'payway', antes?.cuit ?? null, cuit);
    return this.estado(businessId);
  }

  async desconectar(m: MemberContext) {
    const { count } = await this.prisma.posPayway.deleteMany({ where: { businessId: m.businessId } });
    if (count) await this.anotar(m, 'payway', 'conectada', null);
    return this.estado(m.businessId);
  }

  /** Payway no da la lista de terminales: el número lo escribe quien configura. Dos cajas pueden compartirla. */
  async elegirTerminal(m: MemberContext, puesto: string, terminal: string | null) {
    const f = await this.prisma.posPayway.findUnique({ where: { businessId: m.businessId }, select: { terminales: true } });
    if (!f) throw new UnprocessableEntityException('Primero cargá las claves de Payway.');
    const { [puesto]: anterior, ...resto } = porPuesto(f.terminales);
    await this.prisma.posPayway.update({ where: { businessId: m.businessId }, data: { terminales: terminal ? { ...resto, [puesto]: terminal } : resto }, select: { businessId: true } });
    await this.anotar(m, `terminal payway ${puesto}`.trim(), anterior ?? null, terminal);
    return this.estado(m.businessId);
  }

  private anotar(m: MemberContext, field: string, before: string | null, after: string | null) {
    return this.audit.registrar({ businessId: m.businessId, memberId: m.memberId, entityType: 'pos_config', entityId: m.businessId, action: 'UPDATE', changes: [{ field, before, after }] });
  }
  /** La misma llave con la que se cifran las cuentas de Mercado Pago: las dos son de cobros del negocio. */
  private get llave(): string { return this.config.getOrThrow<string>('MERCADOPAGO_TOKEN_KEY'); }
  async claves(businessId: string): Promise<ClavesPayway> {
    const [f] = await this.prisma.$queryRaw<ClavesPayway[]>`
      SELECT cuit, clave_publica AS publica, pgp_sym_decrypt(decode(clave_secreta, 'base64'), ${this.llave}) AS secreta FROM pos_payway WHERE business_id = ${businessId}`;
    if (!f) throw new UnprocessableEntityException('Faltan las claves de Payway, en Configuración.');
    return f;
  }

  // ─── Cobrar ───────────────────────────────────────────────────────────────

  async destino(businessId: string, puesto: string) {
    const f = await this.prisma.posPayway.findUnique({ where: { businessId }, select: { terminales: true } });
    const posnet = porPuesto(f?.terminales)[puesto];
    if (!posnet || !ambientePayway()) throw new UnprocessableEntityException('Esta caja no tiene una terminal de Payway elegida. Se elige en Configuración.');
    return { posnet, minutos: MINUTOS };
  }

  pedir(c: PosCobro, otraVez: boolean) {
    return this.hacer(c, async (k) => {
      // Pudo haber llegado y perderse la respuesta: mandarlo de nuevo lo cobraría dos veces.
      const ya = otraVez ? await this.elMio(k, c) : null;
      if (ya) return { ordenId: ya.payment_id, qr: null };
      const p = await payway.crear(k, { id: c.id, terminal: c.posnet!, centavos: this.centavos(c), texto: this.texto(c), cuotas: (c.medio !== 'DEBIT_CARD' && c.cuotas) || 1, qr: c.medio === 'QR' });
      return { ordenId: p.payment_id, qr: null };
    });
  }

  ver(c: PosCobro): Promise<Novedad> {
    return this.hacer(c, async (k) => {
      if (c.devolviendo) return this.devolucion(k, c);
      const p = await this.buscado(k, c);
      if (!p) return this.sinRastro(c);
      // No vence solo: si nadie lo tomó a tiempo, se saca de la terminal para que no lo paguen después.
      return p.payment_status === 'PAYMENT_REQUEST' && vencido(c) ? this.sacar(k, c, p) : this.novedad(c, p);
    });
  }

  cancelar(c: PosCobro): Promise<Novedad> {
    return this.hacer(c, async (k) => {
      const p = await this.buscado(k, c);
      if (!p) return this.sinRastro(c);
      // Si el banco ya aprobó, quedó confirmado y la caja lo suma igual. Si alguien lo está pagando, se corta en el aparato.
      return p.payment_status === 'PAYMENT_REQUEST' ? this.sacar(k, c, p) : this.novedad(c, p);
    });
  }

  devolver(c: PosCobro): Promise<Novedad> {
    return this.hacer(c, async (k) => {
      // A un pago sin devoluciones Payway le contesta 400. Pedirla igual es seguro: solo devuelve pagos aprobados, una vez.
      const previa = await payway.verAnulacion(k, c.ordenId!).catch((e: unknown) => { if (e instanceof PaywayError && e.status === 400) return null; throw e; });
      if (previa && !FALLO_AL_DEVOLVER.has(previa.reversal_status)) return this.devolucion(k, c, previa);
      await payway.anular(k, { pago: c.ordenId!, id: c.id, terminal: c.posnet!, texto: `Devolver ${this.texto(c)}` });
      return { estado: 'PAGADO', enPosnet: false };
    }, true);
  }
  private async devolucion(k: ClavesPayway, c: PosCobro, vista?: Awaited<ReturnType<typeof payway.verAnulacion>>): Promise<Novedad> {
    const a = vista ?? (await payway.verAnulacion(k, c.ordenId!));
    if (a?.reversal_status === 'REVERSED') return { estado: 'DEVUELTO' };
    if (!a || FALLO_AL_DEVOLVER.has(a.reversal_status)) return { estado: 'PAGADO', noDevuelto: RECHAZOS[a?.acquirer_response_code ?? ''] ?? 'El posnet no llegó a devolverlo. Probá de nuevo.' };
    return { estado: 'PAGADO', enPosnet: a.reversal_status === 'PROCESSING_REVERSAL' };
  }

  motivo(detalle: string) {
    return RECHAZOS[detalle] ?? ({ DECLINED: 'La tarjeta fue rechazada.', UNDONE: 'Se canceló y no se cobró.', ERROR: 'El posnet tuvo un problema y no se cobró. Fijate qué dice el aparato antes de probar de nuevo.' } as Record<string, string>)[detalle] ?? null;
  }

  private async buscado(k: ClavesPayway, c: PosCobro) {
    const p = c.ordenId ? await payway.ver(k, c.ordenId) : await this.elMio(k, c);
    return p && this.confirmado(k, p);
  }
  /** Payway no lo tiene. Se da por perdido recién cuando ya venció: antes puede estar en camino. */
  private sinRastro(c: PosCobro): Novedad { return { estado: vencido(c) ? 'VENCIDO' : 'PENDIENTE' }; }
  /** El de este cobro en Payway. Si hubiera más de uno, el que más avanzó. */
  private async elMio(k: ClavesPayway, c: PosCobro): Promise<PagoPayway | null> {
    const avance = (p: PagoPayway) => { const x = pasoDe(p.payment_status); return x.estado === 'PAGADO' ? 3 : x.aprobado ? 2 : x.estado === 'PENDIENTE' ? 1 : 0; };
    return (await payway.buscar(k, c.id, c.createdAt)).sort((a, b) => avance(b) - avance(a))[0] ?? null;
  }
  /** Lo cierra y vuelve a mirar. Repetirlo no hace daño: solo se pide mientras espera, y un "ya está" (409) vale como hecho. */
  private async confirmado(k: ClavesPayway, p: PagoPayway): Promise<PagoPayway> {
    if (p.payment_status !== 'WAITING_CONFIRMATION') return p;
    try { await payway.confirmar(k, p.payment_id); } catch (e) { if (!(e instanceof PaywayError && e.status === 409)) throw e; }
    return payway.ver(k, p.payment_id);
  }
  private async sacar(k: ClavesPayway, c: PosCobro, p: PagoPayway): Promise<Novedad> {
    // Justo lo tomaron en el aparato: vale lo que diga después.
    try { await payway.cancelar(k, p.payment_id); } catch (e) { if (!(e instanceof PaywayError && e.status === 409)) throw e; }
    return this.novedad(c, await payway.ver(k, p.payment_id));
  }
  private novedad(c: PosCobro, p: PagoPayway): Novedad {
    const paso = pasoDe(p.payment_status);
    const estado = p.payment_status === 'UNDONE' && vencido(c) ? 'VENCIDO' : paso.estado;
    const detalle = p.payment_status === 'DECLINED' && RECHAZOS[p.acquirer_response_code ?? ''] ? p.acquirer_response_code : p.payment_status;
    return { ...paso, estado, ordenId: p.payment_id, detalle, ...(estado === 'PAGADO' && { medio: medioPayway(p, c.medio as MedioCobro) }) };
  }

  private centavos(c: PosCobro) { return Math.round(Number(c.monto) * 100); }
  /** Lo que se lee en la terminal para saber cuál es: la caja y el importe. */
  private texto(c: PosCobro) {
    const importe = `$${Number(c.monto).toLocaleString('es-AR', { minimumFractionDigits: Number.isInteger(Number(c.monto)) ? 0 : 2 })}`;
    return `${importe} ${nombreDeClave(c.puesto)}`.trim();
  }

  private async hacer<T>(c: PosCobro, f: (k: ClavesPayway) => Promise<T>, devolviendo = false): Promise<T> {
    try { return await f(await this.claves(c.businessId)); } catch (e) { throw this.explicar(e, c.businessId, devolviendo); }
  }
  /** Un error de Payway, dicho para quien está cobrando. El detalle queda en el registro del servidor. */
  explicar(e: unknown, businessId: string, devolviendo = false): unknown {
    if (!(e instanceof PaywayError)) return e;
    this.logger.warn(`Payway, negocio ${businessId}: ${e.status} ${e.codigo} ${e.message}`);
    if (sinRespuesta(e)) return noContesta('Payway');
    if (e.status === 401 || e.status === 403) return new UnprocessableEntityException('Payway no aceptó las claves de este negocio. Cargalas de nuevo en Configuración.');
    if (devolviendo) return new UnprocessableEntityException('Payway no deja devolverlo desde acá. Devolvelo en el posnet y anotalo.');
    return new UnprocessableEntityException('Payway no aceptó el cobro. Fijate en Configuración que el número de terminal sea el que figura en el aparato.');
  }
}
const FALLO_AL_DEVOLVER = new Set(['REVERSAL_ERROR', 'REVERSAL_DECLINED', 'REVERSAL_UNDONE']);
