import { ConflictException, Injectable, Logger, OnModuleInit, Optional, UnprocessableEntityException } from '@nestjs/common';
import { Prisma, type Reserva } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MercadopagoService } from '../mercadopago/mercadopago.service';
import { ReservasCatalogoService } from './reservas-catalogo.service';
import { RUTA_MI_RESERVA, ReservasAvisosService } from './reservas-avisos.service';

// La seña online: el cliente la paga con el Mercado Pago del negocio (la cuenta
// que el negocio conecta en Configuración → Pagos, la misma de la tienda).
//
// Cómo funciona: la reserva se toma como siempre (confirmada o pendiente, según
// el negocio) y, si el negocio tiene `senaOnline` y Mercado Pago conectado, el
// sitio ofrece "Pagar la seña". Se crea una preferencia por lo que falta de la
// seña; cuando MP avisa (webhook) o el cliente vuelve con el id del pago, se le
// pregunta a MP y, si está aprobado y es de esta reserva, se suma a `pagado`.
//
// Decisión: en Turnos, pagar no confirma la reserva sola. Si el negocio confirma
// cada turno a mano, sigue decidiendo él (ve en el panel que la seña está paga).
// Y un turno que no se pagó no se libera solo: el negocio lo cancela si quiere.
//
// En Alquileres sí, las dos cosas (23/12/2026): el sitio le dice a quien reserva
// que se confirma cuando llega la seña, así que pagarla entera la confirma; y sin
// la seña se libera a las 48 horas (dominio/plazo-sena.ts). El link de pago vence
// con ese plazo. Un pago que llega igual después de cancelada se anota y se le
// avisa al negocio, que es quien tiene la plata y la devuelve.
//
// Idempotencia: cada pago acreditado queda en el historial con su id de MP
// (`datos.mpPaymentId`); el mismo aviso dos veces no suma dos veces.

const METODO = 'mercadopago';

@Injectable()
export class ReservasSenaService implements OnModuleInit {
  private readonly logger = new Logger(ReservasSenaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mp: MercadopagoService,
    private readonly catalogo: ReservasCatalogoService,
    // El comprobante a quien pagó y el aviso al negocio. Opcional para los tests que arman el service a mano.
    @Optional() private readonly avisos?: ReservasAvisosService,
  ) {}

  onModuleInit() {
    this.mp.registrarPagoDeReserva((businessId, reservaId, mpPaymentId) => this.acreditar(businessId, reservaId, mpPaymentId).then(() => undefined));
  }

  /** Lo que falta pagar de la seña (0 si no hay seña o ya está paga). */
  static falta(r: Pick<Reserva, 'sena' | 'pagado'>): number {
    return Math.max(0, Math.round((Number(r.sena) - Number(r.pagado)) * 100) / 100);
  }

  /** Si el negocio cobra la seña online: lo pidió y tiene Mercado Pago conectado. */
  async cobraOnline(businessId: string, modulo: Reserva['modulo']): Promise<boolean> {
    const config = await this.prisma.reservaConfig.findFirst({ where: { businessId, modulo }, select: { senaOnline: true } });
    if (!config?.senaOnline) return false;
    return (await this.mp.getStatus(businessId)).connected;
  }

  /** El link de pago de lo que falta de la seña. */
  async pagar(businessId: string, r: Reserva, originHeader?: string, ahora = new Date()): Promise<{ url: string; monto: number }> {
    if (r.estado !== 'PENDIENTE' && r.estado !== 'CONFIRMADA') throw new ConflictException('Esta reserva ya no está activa: no hay seña para pagar.');
    const monto = ReservasSenaService.falta(r);
    if (monto <= 0) throw new ConflictException('La seña ya está paga.');
    // Alquileres: el lugar se guarda hasta ahí. Con algo ya pagado no se libera solo, así que tampoco vence el link.
    const vence = r.estado === 'PENDIENTE' && Number(r.pagado) <= 0 ? r.retenidaHasta : null;
    if (vence && vence <= ahora) throw new ConflictException('Se venció el plazo para pagar la seña. Volvé a reservar o comunicate con el negocio.');
    if (!(await this.cobraOnline(businessId, r.modulo))) throw new UnprocessableEntityException('Este negocio no cobra la seña online: coordinala con el negocio.');
    const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { subdomain: true, name: true } });
    if (!negocio) throw new UnprocessableEntityException('Negocio no encontrado');
    const servicio = r.servicioId ? await this.catalogo.servicio(businessId, r.servicioId).catch(() => null) : null;
    const que = servicio?.nombre ?? (r.modulo === 'ALQUILERES' ? await this.nombreDelRecurso(r) : '');
    const volverA = `${this.mp.baseDeRetorno(negocio.subdomain, originHeader)}${RUTA_MI_RESERVA[r.modulo]}/${r.tokenAcceso}?sena=mp`;
    const { initPoint } = await this.mp.createReservaSenaPreference(businessId, {
      reservaId: r.id, monto, volverA, ...(vence ? { vence } : {}),
      titulo: `Seña${que ? ` · ${que}` : ''} · ${negocio.name}`,
    });
    return { url: initPoint, monto };
  }

  /**
   * Acredita un pago de MP a la reserva, si MP dice que está aprobado y es de ella.
   * Lo llaman el webhook y el sitio al volver de MP (con el id que trae la URL).
   * Devuelve si quedó acreditado (ahora o antes).
   */
  async acreditar(businessId: string, reservaId: string, mpPaymentId: string): Promise<boolean> {
    const r = await this.prisma.reserva.findFirst({ where: { id: reservaId, businessId } });
    if (!r) {
      this.logger.warn(`Seña ${mpPaymentId}: la reserva ${reservaId} no existe en el negocio ${businessId}`);
      return false;
    }
    if (await this.yaAcreditado(businessId, r.id, mpPaymentId)) return true;

    const pago = await this.mp.pagoDeReserva(businessId, r.id, mpPaymentId);
    if (!pago || pago.estado !== 'approved') return false;
    if (pago.moneda !== 'ARS' || pago.monto <= 0) {
      this.logger.error(`Seña ${mpPaymentId} de la reserva ${r.id}: MP cobró ${pago.moneda ?? '?'} ${pago.monto} — no se acredita`);
      return false;
    }

    // El monto que cobró MP, sin pasarse del precio. Con el pagado de la lectura como
    // candado: si alguien registró un pago al mismo tiempo, se vuelve a leer (una vez).
    for (let intento = 0; intento < 2; intento++) {
      const actual = intento === 0 ? r : await this.prisma.reserva.findFirst({ where: { id: r.id, businessId } });
      if (!actual) return false;
      const antes = Number(actual.pagado);
      const tope = Number(actual.precio) > 0 ? Number(actual.precio) : antes + pago.monto;
      const pagado = Math.min(tope, Math.round((antes + pago.monto) * 100) / 100);
      const alquileres = actual.modulo === 'ALQUILERES';
      const confirma = alquileres && actual.estado === 'PENDIENTE' && pagado >= Number(actual.sena);
      const estado = confirma ? ('CONFIRMADA' as const) : actual.estado;
      const acreditado = await this.prisma.$transaction(async (tx) => {
        const cambio = await tx.reserva.updateMany({
          // En Alquileres el estado también tiene que ser el leído: si justo se canceló, se vuelve a leer.
          where: { id: r.id, businessId, pagado: actual.pagado, ...(alquileres ? { estado: actual.estado } : {}) },
          data: {
            pagado, pagoMetodo: METODO,
            // Lo mismo que confirmarla desde el panel (ReservasService.transicionPanel).
            ...(confirma ? { estado, confirmadaEn: new Date(), retenidaHasta: null, recordatorioEnviadoEn: null, version: { increment: 1 } } : {}),
          },
        });
        if (cambio.count === 0) return false;
        await tx.reservaHistorial.create({
          data: {
            businessId, reservaId: r.id, de: actual.estado, a: estado, quien: 'CLIENTE',
            motivo: `Seña pagada con Mercado Pago: ${pago.monto}.`,
            datos: { monto: pago.monto, metodo: METODO, mpPaymentId: String(mpPaymentId), en: new Date().toISOString() },
          },
        });
        return true;
      });
      if (acreditado) {
        if (actual.estado !== 'PENDIENTE' && actual.estado !== 'CONFIRMADA') {
          // La plata ya entró: se anota igual y el negocio la devuelve si corresponde.
          this.logger.warn(`Seña ${mpPaymentId} acreditada a la reserva ${r.id}, que está ${actual.estado}`);
        } else if (this.avisos && !alquileres) {
          const recurso = await this.catalogo.recurso(businessId, actual.recursoId).catch(() => null);
          await this.avisos.senaRecibida({ ...actual, pagado: new Prisma.Decimal(pagado) }, recurso?.nombre ?? '', pago.monto);
        }
        if (alquileres) await this.avisar({ ...actual, estado, pagado: new Prisma.Decimal(pagado) }, confirma);
        return true;
      }
      if (await this.yaAcreditado(businessId, r.id, mpPaymentId)) return true;
    }
    this.logger.error(`Seña ${mpPaymentId} de la reserva ${r.id}: no se pudo acreditar (cambios al mismo tiempo)`);
    return false;
  }

  /** Alquileres: a quien reservó, que quedó confirmada; al negocio, que entró la seña. Nunca tira: el pago ya está anotado. */
  private async avisar(r: Reserva, confirmada: boolean): Promise<void> {
    if (!this.avisos) return;
    const recurso = await this.nombreDelRecurso(r);
    await Promise.all([
      confirmada ? this.avisos.confirmada(r, recurso) : undefined,
      this.avisos.alNegocio('sena_pagada', r, recurso),
    ]);
  }

  private async nombreDelRecurso(r: Pick<Reserva, 'businessId' | 'recursoId'>): Promise<string> {
    return (await this.catalogo.recurso(r.businessId, r.recursoId).catch(() => null))?.nombre ?? '';
  }

  private async yaAcreditado(businessId: string, reservaId: string, mpPaymentId: string): Promise<boolean> {
    const hay = await this.prisma.reservaHistorial.findFirst({
      where: { businessId, reservaId, datos: { path: ['mpPaymentId'], equals: String(mpPaymentId) } },
      select: { id: true },
    });
    return !!hay;
  }
}
