import { Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { nombreDeClave } from '../pos/dominio/sucursal';
import { createHash } from 'crypto';
import type { PosCobro, PosCobroEstado, PosConfig } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MemberContext } from '../common/types/auth-context.type';
import { MercadopagoService } from '../mercadopago/mercadopago.service';
import { noContesta, porPuesto, type Novedad, type Procesador } from './cobro';
import { MpError, mpLocal, provinciaMp, ubicar, type Orden, type Posnet, type Sucursal } from './mercadopago.api';
import type { CrearSucursalDto, MedioCobro } from './dto/pos-cobros.dto';

const MINUTOS_QR = 10;
// Menos que el QR: mientras está en pantalla, el posnet no puede cobrar otra cosa.
const MINUTOS_POSNET = 5;

/** Cómo quedó una orden de Mercado Pago. Lo que no se conoce sigue pendiente: se vuelve a preguntar. */
export function estadoDe(status: string): PosCobroEstado {
  switch (status) {
    case 'processed': return 'PAGADO';
    case 'refunded': return 'DEVUELTO';
    case 'expired': return 'VENCIDO';
    case 'canceled': case 'cancelled': case 'failed': return 'CANCELADO';
    default: return 'PENDIENTE';
  }
}
/** Con qué pagó de verdad: en el posnet se puede elegir débito y pasar una de crédito. */
export function medioDe(tipo: string | undefined, pedido: MedioCobro): MedioCobro {
  if (tipo === 'debit_card' || tipo === 'prepaid_card') return 'DEBIT_CARD';
  if (tipo === 'credit_card') return 'CREDIT_CARD';
  return tipo === 'qr' || tipo === 'account_money' ? 'QR' : pedido;
}
const MOTIVOS: Record<string, string> = {
  insufficient_amount: 'La tarjeta no tiene fondos suficientes.', rejected_by_issuer: 'El banco rechazó la tarjeta.', card_disabled: 'La tarjeta no está habilitada.',
  required_call_for_authorize: 'El cliente tiene que llamar a su banco para autorizar el pago.', amount_limit_exceeded: 'El importe supera el límite de la tarjeta.',
  bad_filled_card_data: 'Los datos de la tarjeta no son correctos.', invalid_installments: 'La tarjeta no acepta esas cuotas.', max_attempts_exceeded: 'Se probó demasiadas veces con esa tarjeta.',
  high_risk: 'Mercado Pago rechazó el pago por seguridad.', canceled_on_terminal: 'Se canceló en el posnet.',
};
const POSNET: Record<string, string> = {
  already_queued_order_on_terminal: 'El posnet tiene otro cobro en pantalla. Terminalo o cancelalo en el aparato y probá de nuevo.',
  forbidden_checking_terminal_owner: 'Ese posnet no es de la cuenta conectada. Elegilo de nuevo en Configuración.',
  store_pos_not_found: 'Ese posnet todavía no está en una sucursal. En la app de Mercado Pago, escaneá el QR que muestra al prenderse y elegí la sucursal y la caja.',
  terminal_not_allowed_action: 'Ese modelo de posnet no recibe cobros desde una caja.',
};
const AL_DEVOLVER: Record<string, string> = {
  insufficient_money_for_refund: 'No hay plata suficiente en tu cuenta de Mercado Pago para devolverlo.',
  refund_period_exceeded: 'Pasó demasiado tiempo: Mercado Pago ya no deja devolverlo.',
  refund_in_progress: 'La devolución ya está en camino. Fijate de nuevo en un momento.',
};
const sinRespuesta = (e: MpError) => e.status === 0 || e.status === 429 || e.status >= 500;
/** Un nombre fijo para la sucursal y las cajas en Mercado Pago: crearlas de nuevo choca en lugar de duplicarlas. */
const idExterno = (...partes: string[]) => `ORB${createHash('sha256').update(partes.join(':')).digest('hex').slice(0, 32)}`;

/** Mercado Pago en la caja: el QR con el importe en la pantalla y el posnet Point, sobre la cuenta que el negocio ya conectó. */
@Injectable()
export class MercadopagoProcesador implements Procesador {
  readonly nombre = 'MERCADOPAGO';
  readonly recuperaSinOrden = false;
  private readonly logger = new Logger(MercadopagoProcesador.name);

  constructor(private readonly prisma: PrismaService, private readonly mp: MercadopagoService, private readonly audit: AuditService) {}

  // ─── Dejarlo listo ────────────────────────────────────────────────────────

  private async cuenta(businessId: string) {
    const [config, cred] = await Promise.all([
      this.prisma.posConfig.findUnique({ where: { businessId } }),
      this.prisma.mpCredentials.findUnique({ where: { businessId }, select: { mpUserId: true, mpUserName: true, isActive: true } }),
    ]);
    if (!config) throw new NotFoundException('Este negocio no tiene el punto de venta.');
    return { config, cred: cred?.isActive ? cred : null };
  }
  private async token(businessId: string): Promise<string> {
    const t = await this.mp.getValidAccessToken(businessId);
    if (!t) throw new UnprocessableEntityException('Conectá la cuenta de Mercado Pago del negocio, en Configuración.');
    return t;
  }

  async estado(businessId: string) {
    const { config, cred } = await this.cuenta(businessId);
    if (!cred) return { conectada: false, cuenta: null, sucursal: null, sucursales: [] };
    const sucursales = await this.hacer(businessId, (t) => mpLocal.sucursales(t, cred.mpUserId));
    return {
      conectada: true, cuenta: cred.mpUserName ?? cred.mpUserId,
      sucursal: config.mpUsuario === cred.mpUserId ? config.mpSucursal : null,
      sucursales: sucursales.map((s) => ({ id: String(s.id), nombre: s.name || 'Sucursal', direccion: s.location?.address_line || null })),
    };
  }

  /** Cobrar en una sucursal que el negocio ya tiene en Mercado Pago. */
  async elegirSucursal(m: MemberContext, id: string) {
    const { cred } = await this.cuenta(m.businessId);
    const suya = (await this.hacer(m.businessId, (t) => mpLocal.sucursales(t, cred?.mpUserId ?? ''))).find((s) => String(s.id) === id);
    if (!suya) throw new NotFoundException('No encontramos esa sucursal en Mercado Pago.');
    return this.usar(m, cred!.mpUserId, suya);
  }

  async crearSucursal(m: MemberContext, dto: CrearSucursalDto) {
    const { businessId } = m;
    const { cred } = await this.cuenta(businessId);
    const usuario = cred?.mpUserId ?? '';
    const external_id = idExterno(businessId, dto.calle, dto.numero, dto.ciudad, dto.provincia);
    const previa = (await this.hacer(businessId, (t) => mpLocal.sucursales(t, usuario))).find((s) => s.external_id === external_id);
    if (previa) return this.usar(m, usuario, previa);
    const punto = await ubicar(dto);
    if (!punto) throw new UnprocessableEntityException('No encontramos esa ciudad. Fijate que esté bien escrita y que sea de esa provincia.');
    const { name } = await this.prisma.business.findUniqueOrThrow({ where: { id: businessId }, select: { name: true } });
    const nueva = await this.hacer(businessId, (t) => mpLocal.crearSucursal(t, usuario, { name: name.slice(0, 60), external_id, location: { street_name: dto.calle, street_number: dto.numero, city_name: dto.ciudad, state_name: provinciaMp(dto.provincia), ...punto } }).catch((e: unknown) => {
      if (!(e instanceof MpError && e.status === 400)) throw e;
      this.logger.warn(`Mercado Pago no aceptó la sucursal (negocio ${businessId}): ${e.codigo} ${e.message}`);
      throw new UnprocessableEntityException('Mercado Pago no aceptó esa dirección. Revisala, o creá la sucursal en la app de Mercado Pago y elegila acá.');
    }));
    return this.usar(m, usuario, nueva);
  }

  /** Deja la sucursal elegida y la caja principal creada: si algo falla, se ve acá y no con un cliente esperando. */
  private async usar(m: MemberContext, mpUsuario: string, s: Sucursal) {
    const mpSucursal = String(s.id);
    await this.hacer(m.businessId, (t) => this.crearCaja(t, m.businessId, mpSucursal, ''));
    const antes = await this.prisma.posConfig.findUniqueOrThrow({ where: { businessId: m.businessId }, select: { mpSucursal: true, mpUsuario: true } });
    await this.prisma.posConfig.update({ where: { businessId: m.businessId }, data: { mpUsuario, mpSucursal, mpPuestos: [''], ...(antes.mpUsuario !== mpUsuario && { mpPosnets: {} }) } });
    await this.audit.registrar({ businessId: m.businessId, memberId: m.memberId, entityType: 'pos_config', entityId: m.businessId, action: 'UPDATE', changes: [{ field: 'mpSucursal', before: antes.mpSucursal, after: mpSucursal }] });
    return { ok: true };
  }

  private async crearCaja(token: string, businessId: string, sucursal: string, puesto: string): Promise<void> {
    // El nombre solo acepta letras, números, guiones y espacios.
    const nombre = (nombreDeClave(puesto) || 'Caja principal').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^A-Za-z0-9 -]/g, ' ').trim().slice(0, 45) || 'Caja';
    try { await mpLocal.crearCaja(token, { nombre, sucursal, externalId: idExterno(businessId, sucursal, puesto) }); } catch (e) {
      if (!(e instanceof MpError && e.status === 409)) throw e; // ya estaba
    }
  }

  async posnets(businessId: string) {
    const { config, cred } = await this.cuenta(businessId);
    const lista = await this.hacer(businessId, (t) => mpLocal.posnets(t));
    const suyos = config.mpUsuario === cred?.mpUserId ? porPuesto(config.mpPosnets) : {};
    return lista.map((p) => ({ id: p.id, nombre: `Posnet terminado en ${p.id.slice(-4)}`, vinculado: !!p.pos_id, puestos: Object.keys(suyos).filter((k) => suyos[k] === p.id) }));
  }

  /** El posnet que usa una caja. Dos cajas pueden compartirlo: cobra de a una. */
  async elegirPosnet(m: MemberContext, puesto: string, id: string | null) {
    const { businessId } = m;
    const { config, cred } = await this.cuenta(businessId);
    const usuario = cred?.mpUserId ?? '';
    const otraCuenta = config.mpUsuario !== usuario;
    const { [puesto]: anterior, ...resto } = otraCuenta ? {} : porPuesto(config.mpPosnets);
    let reiniciar = false;
    if (id) {
      const p = (await this.hacer(businessId, (t) => mpLocal.posnets(t))).find((x) => x.id === id);
      if (!p) throw new NotFoundException('No encontramos ese posnet en Mercado Pago.');
      reiniciar = await this.modo(businessId, p, 'PDV');
    }
    // El que ya no usa ninguna caja vuelve a andar suelto, tecleando el importe.
    if (anterior && anterior !== id && !Object.values(resto).includes(anterior)) await this.modo(businessId, { id: anterior }, 'STANDALONE');
    const mpPosnets = id ? { ...resto, [puesto]: id } : resto;
    await this.prisma.posConfig.update({ where: { businessId }, data: { mpPosnets, ...(otraCuenta && { mpUsuario: usuario, mpSucursal: null, mpPuestos: [] }) } });
    await this.audit.registrar({ businessId, memberId: m.memberId, entityType: 'pos_config', entityId: businessId, action: 'UPDATE', changes: [{ field: `posnet ${puesto}`.trim(), before: anterior ?? null, after: id }] });
    return { ok: true, reiniciar };
  }
  /** true: lo cambió, y hay que apagarlo y prenderlo. */
  private async modo(businessId: string, p: Posnet, modo: 'PDV' | 'STANDALONE'): Promise<boolean> {
    if (p.operating_mode === modo) return false;
    await this.hacer(businessId, (t) => mpLocal.modoPosnet(t, p.id, modo));
    return true;
  }

  // ─── Cobrar ───────────────────────────────────────────────────────────────

  async destino(businessId: string, puesto: string, medio: MedioCobro) {
    const { config, cred } = await this.cuenta(businessId);
    const lista = !!cred && config.mpUsuario === cred.mpUserId;
    if (medio === 'QR') {
      if (!lista || !config.mpSucursal) throw new UnprocessableEntityException('Falta terminar de configurar el cobro con QR, en Configuración.');
      return { posnet: null, minutos: MINUTOS_QR };
    }
    const posnet = lista ? porPuesto(config.mpPosnets)[puesto] : null;
    if (!posnet) throw new UnprocessableEntityException('Esta caja no tiene un posnet elegido. Se elige en Configuración.');
    return { posnet, minutos: MINUTOS_POSNET };
  }

  /** Lleva el id del cobro como clave: pedirlo de nuevo, igual, devuelve la misma orden. */
  pedir(c: PosCobro) {
    return this.hacer(c.businessId, async (token) => {
      const { name } = await this.prisma.business.findUniqueOrThrow({ where: { id: c.businessId }, select: { name: true } });
      const d = { id: c.id, monto: c.monto.toFixed(2), detalle: `Compra en ${name}`.slice(0, 150) };
      const orden = c.posnet
        ? await mpLocal.mandarAlPosnet(token, { ...d, minutos: MINUTOS_POSNET, posnet: c.posnet, tarjeta: c.medio === 'CREDIT_CARD' ? 'credit_card' : 'debit_card' })
        : await mpLocal.crearOrden(token, { ...d, minutos: MINUTOS_QR, caja: await this.cajaDe(token, c) });
      const qr = orden.type_response?.qr_data ?? null;
      if (!orden.id || (!c.posnet && !qr)) throw new MpError(502, 'incompleta', 'Mercado Pago no devolvió la orden completa');
      return { ordenId: orden.id, qr };
    });
  }

  /** La caja de Mercado Pago de este puesto. La primera vez que cobra, se crea. */
  private async cajaDe(token: string, { businessId, puesto }: PosCobro): Promise<string> {
    const config: Pick<PosConfig, 'mpSucursal' | 'mpPuestos'> = await this.prisma.posConfig.findUniqueOrThrow({ where: { businessId }, select: { mpSucursal: true, mpPuestos: true } });
    const sucursal = config.mpSucursal ?? '';
    if (!config.mpPuestos.includes(puesto)) {
      await this.crearCaja(token, businessId, sucursal, puesto);
      await this.prisma.posConfig.updateMany({ where: { businessId, mpSucursal: sucursal, NOT: { mpPuestos: { has: puesto } } }, data: { mpPuestos: { push: puesto } } });
    }
    return idExterno(businessId, sucursal, puesto);
  }

  ver(c: PosCobro): Promise<Novedad> {
    return this.hacer(c.businessId, async (t) => this.novedad(c, await mpLocal.verOrden(t, c.ordenId!)));
  }

  cancelar(c: PosCobro): Promise<Novedad> {
    return this.hacer(c.businessId, async (t) => {
      try { return this.novedad(c, await mpLocal.cancelarOrden(t, c.ordenId!, `${c.id}-can`)); } catch (e) {
        // No se deja cancelar cuando el pago ya entró o está entrando: vale lo que diga la orden.
        if (e instanceof MpError && e.status === 409) return this.novedad(c, await mpLocal.verOrden(t, c.ordenId!));
        throw e;
      }
    });
  }

  devolver(c: PosCobro): Promise<Novedad> {
    return this.hacer(c.businessId, async (t) => {
      try { await mpLocal.devolverOrden(t, c.ordenId!, `${c.id}-dev`); } catch (e) {
        // Algunas tarjetas se devuelven en el posnet: si ya se hizo ahí, acá solo falta anotarlo.
        const orden = await mpLocal.verOrden(t, c.ordenId!).catch(() => null);
        if (orden?.status !== 'refunded') throw c.posnet && e instanceof MpError && [400, 403, 409, 422].includes(e.status) && !AL_DEVOLVER[e.codigo] ? new UnprocessableEntityException('Mercado Pago no deja devolverlo desde acá. Devolvelo en el posnet, con la tarjeta, y después volvé a tocar Devolver para anotarlo.') : e;
      }
      return { estado: 'DEVUELTO' };
    });
  }

  motivo(detalle: string) { return MOTIVOS[detalle] ?? null; }

  private novedad(c: PosCobro, o: Orden): Novedad {
    if (o.external_reference && o.external_reference !== c.id) { this.logger.error(`La orden del cobro ${c.id} es de otro cobro`); return { estado: 'PENDIENTE' }; }
    const estado = estadoDe(o.status);
    // El posnet todavía no lo tomó (created), o ya lo tiene en pantalla.
    if (estado === 'PENDIENTE') return { estado, enPosnet: o.status !== 'created' };
    const pago = o.transactions?.payments?.[0];
    return { estado, detalle: pago?.status_detail, medio: c.posnet ? medioDe(pago?.payment_method?.type, c.medio as MedioCobro) : 'QR', ...(c.devolviendo && estado !== 'DEVUELTO' && { noDevuelto: 'No se llegó a devolver. Probá de nuevo.' }) };
  }

  private async hacer<T>(businessId: string, f: (token: string) => Promise<T>): Promise<T> {
    try { return await f(await this.token(businessId)); } catch (e) { throw this.explicar(e, businessId); }
  }
  /** Un error de Mercado Pago, dicho para quien está cobrando. El detalle queda en el registro del servidor. */
  private explicar(e: unknown, businessId: string): unknown {
    if (!(e instanceof MpError)) return e;
    this.logger.warn(`Mercado Pago en la caja, negocio ${businessId}: ${e.status} ${e.codigo} ${e.message}`);
    if (AL_DEVOLVER[e.codigo] ?? POSNET[e.codigo]) return new UnprocessableEntityException(AL_DEVOLVER[e.codigo] ?? POSNET[e.codigo]);
    if (e.status === 412) return new UnprocessableEntityException('La caja de Mercado Pago de ese posnet ya tiene otro conectado. En la app de Mercado Pago, pasalo a otra caja.');
    if (e.status === 401 || e.status === 403) return new UnprocessableEntityException('Mercado Pago no nos dio permiso. En Configuración, volvé a conectar la cuenta.');
    if (sinRespuesta(e)) return noContesta('Mercado Pago');
    return new UnprocessableEntityException('Mercado Pago no aceptó la operación. Probá de nuevo o cobrá con otro medio.');
  }
}
