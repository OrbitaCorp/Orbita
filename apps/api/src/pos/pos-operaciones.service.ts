import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { diaYHoraArgentina, fechaArgentina } from '../common/utils/hora-argentina';
import { descuentoDelCupon, porQueNoVale } from './dominio/cupones';
import { salidaDeStock } from './dominio/medida';
import { puede } from './dominio/permisos';
import { aCentavos, sumar } from './dominio/plata';
import { aplicarPromos, estaVigente } from './dominio/promos';
import { escalasDe } from './dominio/producto';
import { leerOperacion, OperacionInvalida, type OpAbrirCaja, type OpCancelarDocumento, type OpCerrarCaja, type OpCliente, type OpCobroFiado, type OpDocumento, type OpMovimiento, type OpVenta, type Operacion } from './dominio/operaciones';
import type { MiembroPos } from './dominio/sucursal';
import { PosAvisosService } from './pos-avisos.service';
import { PosService } from './pos.service';

export interface ResultadoOperacion {
  id: string | null;
  /** ok: quedó (o ya estaba). rechazada: no se va a poder nunca, hay que mirarla. reintentar: falló algo nuestro. */
  estado: 'ok' | 'rechazada' | 'reintentar';
  motivo?: string;
  /** El número de la venta, para el ticket. */
  numero?: number;
  /** En qué caja quedó, si no es la que decía. */
  cajaId?: string | null;
  avisos?: string[];
}

/** `cerradas`: las cajas que cerró este envío, con quién. */
type Contexto = { m: MiembroPos; branchId: string; miembros: Set<string>; cerradas: { cajaId: string; quien: string | null }[] };
const esUnico = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
const INTENTOS_NUMERO = 4;

/**
 * Guarda lo que hizo la caja, en orden y de a una. Cada operación trae su id: si ya está, contesta que está bien sin
 * volver a hacerla, así que la caja puede reenviar tranquila cuando se le cortó la respuesta.
 *
 * Una venta no se rechaza por el estado del negocio (sin stock, sin caja abierta, un producto que se borró, otro precio):
 * la mercadería ya salió y la plata ya entró. Queda guardada con un aviso para que alguien la mire.
 */
@Injectable()
export class PosOperacionesService {
  private readonly logger = new Logger(PosOperacionesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly avisos: PosAvisosService,
  ) {}

  async sincronizar(m: MiembroPos, crudas: unknown[]): Promise<{ resultados: ResultadoOperacion[] }> {
    const [{ branchId }, miembros, sucursales] = await Promise.all([
      this.pos.contexto(m),
      this.prisma.member.findMany({ where: { businessId: m.businessId }, select: { id: true } }),
      this.prisma.branch.findMany({ where: { businessId: m.businessId }, select: { id: true } }),
    ]);
    const c: Contexto = { m, branchId, miembros: new Set(miembros.map((x) => x.id)), cerradas: [] };
    const resultados: ResultadoOperacion[] = [];
    for (const cruda of crudas) {
      const id = typeof (cruda as { id?: unknown })?.id === 'string' ? (cruda as { id: string }).id : null;
      try {
        const op = leerOperacion(cruda);
        // Va a donde se hizo, aunque la computadora ya esté puesta en otra sucursal o esa se haya cerrado: la mercadería salió de ahí.
        const suya = sucursales.some((s) => s.id === op.sucursal) ? op.sucursal! : branchId;
        resultados.push({ id: op.id, ...(await this.aplicar({ ...c, branchId: suya }, op)), estado: 'ok' });
      } catch (e) {
        if (e instanceof OperacionInvalida) { resultados.push({ id, estado: 'rechazada', motivo: e.message }); continue; }
        // Algo nuestro (la base, un corte): se frena acá, porque lo que sigue puede depender de esta.
        this.logger.error(`No se pudo guardar una operación (negocio ${m.businessId}, ${id}): ${e instanceof Error ? e.message : e}`);
        resultados.push({ id, estado: 'reintentar', motivo: 'No se pudo guardar. Se vuelve a intentar solo.' });
        break;
      }
    }
    // Al final: las ventas que vinieron en el mismo envío ya cuentan. No tira.
    for (const { cajaId, quien } of c.cerradas) await this.avisos.cierre(m.businessId, cajaId, quien);
    return { resultados };
  }

  private aplicar(c: Contexto, op: Operacion): Promise<Omit<ResultadoOperacion, 'id' | 'estado'>> {
    switch (op.tipo) {
      case 'cliente': return this.cliente(c, op);
      case 'abrir_caja': return this.abrir(c, op);
      case 'cerrar_caja': return this.cerrar(c, op);
      case 'movimiento': return this.movimiento(c, op);
      case 'cobro_fiado': return this.cobroFiado(c, op);
      case 'venta': return this.venta(c, op);
      case 'documento': return this.documento(c, op);
      case 'cancelar_documento': return this.cancelarDocumento(c, op);
    }
  }

  /** Quien la hizo en la caja, si es del equipo; si no, quien la está mandando. */
  private quien(c: Contexto, op: Operacion): string {
    return op.miembroId && c.miembros.has(op.miembroId) ? op.miembroId : c.m.memberId;
  }

  /** La caja que dice la operación. Si no existe (se abrió en otro lado a la vez), la que está abierta en ese puesto. */
  private async cajaPara(c: Contexto, { cajaId, puesto }: { cajaId: string | null; puesto: string }): Promise<string | null> {
    const { businessId } = c.m;
    if (cajaId) {
      const suya = await this.prisma.posCaja.findFirst({ where: { id: cajaId, businessId }, select: { id: true } });
      if (suya) return suya.id;
    }
    return (await this.prisma.posCaja.findFirst({ where: { businessId, branchId: c.branchId, puesto, cerradaEn: null }, select: { id: true } }))?.id ?? null;
  }

  private async clientePropio(c: Contexto, id: string): Promise<void> {
    const existe = await this.prisma.customer.findFirst({ where: { id, businessId: c.m.businessId }, select: { id: true } });
    if (!existe) throw new OperacionInvalida('No encontramos a ese cliente.');
  }

  /** Crea con el id que puso la caja. Si ya estaba y es de este negocio, está bien; si es de otro, no. */
  private async crearUnaVez(crear: () => Promise<unknown>, yaEsta: () => Promise<{ businessId: string } | null>, businessId: string): Promise<void> {
    const previa = await yaEsta();
    if (previa) { if (previa.businessId !== businessId) throw new OperacionInvalida('El identificador ya está usado.'); return; }
    try { await crear(); } catch (e) {
      if (!esUnico(e)) throw e;
      const otra = await yaEsta(); // el mismo pedido llegó dos veces a la vez
      if (!otra) throw e;
      if (otra.businessId !== businessId) throw new OperacionInvalida('El identificador ya está usado.');
    }
  }

  private async cliente(c: Contexto, op: OpCliente) {
    const { businessId } = c.m;
    await this.crearUnaVez(
      () => this.prisma.customer.create({ data: { id: op.id, businessId, firstName: op.nombre, phone: op.telefono } }),
      () => this.prisma.customer.findUnique({ where: { id: op.id }, select: { businessId: true } }),
      businessId,
    );
    return {};
  }

  private async abrir(c: Contexto, op: OpAbrirCaja) {
    const { businessId } = c.m;
    const previa = await this.prisma.posCaja.findUnique({ where: { id: op.id }, select: { businessId: true } });
    if (previa) { if (previa.businessId !== businessId) throw new OperacionInvalida('El identificador ya está usado.'); return { cajaId: op.id }; }
    try {
      await this.prisma.posCaja.create({ data: { id: op.id, businessId, branchId: c.branchId, puesto: op.puesto, montoInicial: op.montoInicial, abiertaEn: op.fecha, abiertaPorId: this.quien(c, op) } });
      return { cajaId: op.id };
    } catch (e) {
      if (!esUnico(e)) throw e;
      // Ya hay una abierta (la abrieron desde otro dispositivo), o es el mismo pedido repetido: se sigue con esa.
      const abierta = await this.prisma.posCaja.findFirst({ where: { businessId, branchId: c.branchId, puesto: op.puesto, cerradaEn: null }, select: { id: true } });
      if (!abierta) throw e;
      return abierta.id === op.id ? { cajaId: op.id } : { cajaId: abierta.id, avisos: ['caja_ya_abierta'] };
    }
  }

  private async cerrar(c: Contexto, op: OpCerrarCaja) {
    const { businessId } = c.m;
    const caja = await this.prisma.posCaja.findFirst({ where: { id: op.cajaId, businessId }, select: { abiertaEn: true } });
    if (!caja) throw new OperacionInvalida('Esa caja no llegó a abrirse: había otra abierta. Contá y cerrá la que está en pantalla.');
    const quien = this.quien(c, op);
    const { count } = await this.prisma.posCaja.updateMany({
      where: { id: op.cajaId, businessId, cerradaEn: null },
      data: { cerradaEn: op.fecha < caja.abiertaEn ? caja.abiertaEn : op.fecha, cerradaPorId: quien, contado: op.contado, nota: op.nota },
    });
    if (count) c.cerradas.push({ cajaId: op.cajaId, quien });
    return {};
  }

  private async movimiento(c: Contexto, op: OpMovimiento) {
    const { businessId } = c.m;
    const cajaId = await this.cajaPara(c, op);
    if (!cajaId) throw new OperacionInvalida('No hay una caja abierta para anotar el movimiento.');
    await this.crearUnaVez(
      () => this.prisma.posCajaMovimiento.create({ data: { id: op.id, businessId, cajaId, tipo: op.clase, monto: op.monto, concepto: op.concepto, fecha: op.fecha, memberId: this.quien(c, op) } }),
      () => this.prisma.posCajaMovimiento.findUnique({ where: { id: op.id }, select: { businessId: true } }),
      businessId,
    );
    return { cajaId };
  }

  private async cobroFiado(c: Contexto, op: OpCobroFiado) {
    const { businessId } = c.m;
    await this.clientePropio(c, op.clienteId);
    const cajaId = await this.cajaPara(c, op);
    await this.crearUnaVez(
      () => this.prisma.posFiadoMovimiento.create({ data: { id: op.id, businessId, customerId: op.clienteId, tipo: 'PAGO', monto: -op.monto, metodo: op.metodo, nota: op.nota, cajaId, fecha: op.fecha, memberId: this.quien(c, op) } }),
      () => this.prisma.posFiadoMovimiento.findUnique({ where: { id: op.id }, select: { businessId: true } }),
      businessId,
    );
    return { cajaId };
  }

  // ─── Encargos y presupuestos ──────────────────────────────────────────────

  private async documento(c: Contexto, op: OpDocumento) {
    const { businessId } = c.m;
    const cliente = op.clienteId && (await this.prisma.customer.findFirst({ where: { id: op.clienteId, businessId }, select: { id: true } }));
    // La seña entra a la caja de hoy. Sin ninguna abierta se guarda igual: la plata ya se tomó.
    const cajaId = op.sena ? await this.cajaPara(c, op) : null;
    await this.crearUnaVez(
      () => this.prisma.posDocumento.create({
        data: {
          id: op.id, businessId, tipo: op.clase, customerId: cliente ? cliente.id : null, nombre: op.nombre, telefono: op.telefono, nota: op.nota,
          renglones: op.renglones.map((r) => ({ ...r, medida: r.medida && { ...r.medida } })), descuento: op.descuento, total: op.total,
          sena: op.sena?.monto ?? 0, senaMetodo: op.sena?.metodo ?? null, cajaId, entrega: op.entrega, vence: op.vence ? new Date(`${op.vence}T00:00:00.000Z`) : null,
          fecha: op.fecha, memberId: this.quien(c, op),
        },
      }),
      () => this.prisma.posDocumento.findUnique({ where: { id: op.id }, select: { businessId: true } }),
      businessId,
    );
    return { cajaId };
  }

  /** Solo lo deja sin efecto. Si se devuelve la seña, la caja lo manda aparte como un retiro. */
  private async cancelarDocumento(c: Contexto, op: OpCancelarDocumento) {
    const { businessId } = c.m;
    const d = await this.prisma.posDocumento.findFirst({ where: { id: op.documentoId, businessId }, select: { estado: true } });
    if (!d) throw new OperacionInvalida('No encontramos ese encargo.');
    if (d.estado === 'HECHO') throw new OperacionInvalida('Ya se cobró: para dejarlo sin efecto, anulá la venta.');
    await this.prisma.posDocumento.updateMany({ where: { id: op.documentoId, businessId, estado: 'PENDIENTE' }, data: { estado: 'CANCELADO' } });
    return {};
  }

  // ─── La venta ─────────────────────────────────────────────────────────────

  private yaVendida(id: string) {
    return this.prisma.posVenta.findUnique({ where: { id }, select: { businessId: true, cajaId: true, avisos: true, order: { select: { orderNumber: true } } } });
  }

  private repetida(businessId: string, v: NonNullable<Awaited<ReturnType<PosOperacionesService['yaVendida']>>>) {
    if (v.businessId !== businessId) throw new OperacionInvalida('El identificador ya está usado.');
    return { numero: v.order.orderNumber, cajaId: v.cajaId, avisos: v.avisos };
  }

  private async venta(c: Contexto, op: OpVenta) {
    const { businessId } = c.m;
    const memberId = this.quien(c, op);
    const previa = await this.yaVendida(op.id);
    if (previa) return this.repetida(businessId, previa);
    if (op.clienteId) await this.clientePropio(c, op.clienteId);

    const ids = [...new Set([...op.renglones, ...op.devueltos].flatMap((r) => (r.varianteId ? [r.varianteId] : [])))].sort();
    const [cajaId, variantes, stock, cuenta, promos, doc, cobros, cupon] = await Promise.all([
      this.cajaPara(c, op),
      this.prisma.productVariant.findMany({ where: { id: { in: ids }, product: { businessId } }, select: { id: true, price: true, pos: true, product: { select: { name: true, categoryId: true, unidadMedida: true } } } }),
      this.prisma.variantStock.findMany({ where: { branchId: c.branchId, variantId: { in: ids }, variant: { product: { businessId } } }, select: { variantId: true, quantity: true } }),
      op.fiado > 0 && op.clienteId ? this.cuentaDe(businessId, op.clienteId) : null,
      op.promos.length ? this.pos.promos(businessId) : [],
      op.documentoId ? this.prisma.posDocumento.findFirst({ where: { id: op.documentoId, businessId }, select: { id: true, estado: true, sena: true } }) : null,
      op.cobros.length ? this.prisma.posCobro.findMany({ where: { id: { in: op.cobros }, businessId }, select: { monto: true, medio: true, estado: true, ventaId: true, devolviendo: true } }) : [],
      op.cupon ? this.pos.cupones(businessId).then((todos) => todos.find((x) => x.id === op.cupon!.id) ?? null) : null,
    ]);
    const precio = new Map(variantes.map((v) => [v.id, Number(v.price)]));
    const mayor = new Map(variantes.flatMap((v) => (v.pos?.precioMayor ? [[v.id, Number(v.pos.precioMayor)] as const] : [])));
    const hay = new Map(stock.map((s) => [s.variantId, s.quantity]));
    // Solo de lo que se le lleva el stock (tiene fila): en un kiosco hay mucho que nadie cuenta.
    const unidad = new Map(variantes.map((v) => [v.id, v.product.unidadMedida]));
    const salen = new Map<string, number>();
    for (const r of op.renglones) if (r.varianteId && hay.has(r.varianteId)) salen.set(r.varianteId, (salen.get(r.varianteId) ?? 0) + salidaDeStock(r, unidad.get(r.varianteId) ?? null));

    // Lo que el cliente trajo de vuelta entra al stock.
    const vuelven = new Map<string, number>();
    for (const d of op.devueltos) if (d.varianteId && hay.has(d.varianteId)) vuelven.set(d.varianteId, (vuelven.get(d.varianteId) ?? 0) + salidaDeStock({ cantidad: d.cantidad, medida: null }, unidad.get(d.varianteId) ?? null));

    const avisos = new Set<string>();
    if (!cajaId) avisos.add('caja');
    if ([...salen].some(([id, cant]) => (hay.get(id) ?? 0) < cant)) avisos.add('stock');
    // Vale el de lista o el mayorista. Lo que viene de un encargo o un presupuesto se cobra a lo que se le prometió.
    const otroPrecio = (id: string, cobrado: number) => ![precio.get(id)!, mayor.get(id)].some((p) => p !== undefined && aCentavos(p) === aCentavos(cobrado));
    if (!doc && op.renglones.some((r) => r.varianteId && precio.has(r.varianteId) && otroPrecio(r.varianteId, r.medida?.precio ?? r.precio))) avisos.add('precio');
    if (op.sena > 0 && (!doc || doc.estado !== 'PENDIENTE' || aCentavos(op.sena) > aCentavos(Number(doc.sena)))) avisos.add('sena');
    if (op.renglones.some((r) => r.varianteId && !precio.has(r.varianteId))) avisos.add('producto');
    if (!doc && op.descuento > 0 && !puede(c.m, 'descuentos')) avisos.add('descuento');
    if (op.promos.length) {
      const dia = { fecha: fechaArgentina(op.fecha), semana: diaYHoraArgentina(op.fecha).dia };
      const categoria = new Map(variantes.map((v) => [v.id, v.product.categoryId]));
      const daria = aplicarPromos(op.renglones, promos.filter((p) => estaVigente(p, dia)), (id) => categoria.get(id) ?? null, variantes.flatMap((v) => (v.pos ? escalasDe({ id: v.id, nombre: v.product.name, docena: v.pos.precioDocena && Number(v.pos.precioDocena), bulto: v.pos.bultoUnidades && v.pos.bultoPrecio ? { unidades: v.pos.bultoUnidades, precio: Number(v.pos.bultoPrecio) } : null }) : [])));
      if (!doc && sumar(...op.promos.map((p) => p.monto)) > sumar(...daria.promos.map((p) => p.monto))) avisos.add('promo');
    }
    if (op.cupon) {
      const base = sumar(op.subtotal, -op.descuento, ...op.promos.map((p) => -p.monto));
      if (!cupon || porQueNoVale(cupon, { dia: fechaArgentina(op.fecha), base }) || aCentavos(op.cupon.monto) > aCentavos(descuentoDelCupon(cupon, base))) avisos.add('cupon');
    }
    // La caja dice que se pagó por Mercado Pago: tiene que estar pago, sin usar en otra venta y no ser más que lo anotado.
    const pasaDeLoAnotado = [...new Set(cobros.map((x) => x.medio))].some((medio) => aCentavos(sumar(...cobros.filter((x) => x.medio === medio).map((x) => Number(x.monto)))) > aCentavos(sumar(...op.pagos.filter((p) => p.metodo === medio).map((p) => p.monto))));
    if (cobros.length < op.cobros.length || cobros.some((x) => x.estado !== 'PAGADO' || x.ventaId || x.devolviendo) || pasaDeLoAnotado) avisos.add('cobro');
    if (cuenta && cuenta.limite !== null && aCentavos(cuenta.saldo) + aCentavos(op.fiado) > aCentavos(cuenta.limite)) avisos.add('limite');

    // OrderItem necesita una variante: los renglones libres (y los de un producto que ya no está) usan la escondida.
    const libre = op.renglones.some((r) => !r.varianteId || !precio.has(r.varianteId)) ? await this.varianteLibre(businessId) : null;

    for (let intento = 1; ; intento++) {
      try {
        const numero = await this.prisma.$transaction(async (tx) => {
          // Las ventas de un negocio toman su número en fila: con varias cajas a la vez (o una que vuelve de estar sin
          // internet), pedir "el último + 1" sin esto choca una y otra vez. Se suelta solo al terminar la transacción.
          // El tope es por si la API se muere acá: sin él, la base sigue con la transacción abierta y la caja queda trabada.
          await tx.$executeRaw`SELECT set_config('idle_in_transaction_session_timeout', '30000', true), pg_advisory_xact_lock(hashtextextended(${`pos:${businessId}`}, 0))`;
          const ultimo = await tx.order.aggregate({ where: { businessId }, _max: { orderNumber: true } });
          const numero = (ultimo._max.orderNumber ?? 0) + 1;
          const orden = await tx.order.create({
            data: {
              businessId, branchId: c.branchId, customerId: op.clienteId, orderNumber: numero, channel: 'POS', origin: 'MANUAL', status: 'COMPLETED',
              subtotal: op.subtotal, discountTotal: sumar(op.descuento, op.cupon?.monto ?? 0, ...op.promos.map((p) => p.monto)), total: op.total, createdAt: op.fecha,
              items: {
                create: op.renglones.map((r) => {
                  const propia = r.varianteId && precio.has(r.varianteId) ? r.varianteId : null;
                  return { variantId: propia ?? libre!, productName: r.nombre, variantLabel: r.detalle, quantity: r.cantidad, unitPrice: r.precio, discountAmount: r.promo, isConcept: !propia, medidaUnidad: r.medida?.unidad, medidaMilesimas: r.medida?.milesimas, medidaPrecio: r.medida?.precio, notes: r.serie };
                }),
              },
              payments: { create: op.pagos.map((p) => ({ businessId, method: p.metodo, status: 'APPROVED' as const, amount: p.monto, channel: 'POS' as const, paidAt: op.fecha, verifiedBy: memberId, verifiedAt: op.fecha })) },
              statusHistory: { create: { status: 'COMPLETED', createdAt: op.fecha } },
              posVenta: { create: { id: op.id, businessId, cajaId, memberId, fecha: op.fecha, sinConexion: op.sinConexion, recibido: op.recibido, fiado: op.fiado, avisos: [...avisos], promos: op.promos.map((p) => ({ ...p })), sena: op.sena, cambio: op.cambio, devueltos: op.devueltos.map((d) => ({ ...d })), cuponId: cupon?.id ?? null, cuponCodigo: op.cupon?.codigo ?? null, cuponMonto: op.cupon?.monto ?? 0 } },
            },
            select: { id: true },
          });
          if (op.fiado > 0) {
            await tx.posFiadoMovimiento.create({ data: { id: crypto.randomUUID(), businessId, customerId: op.clienteId!, tipo: 'CARGO', monto: op.fiado, orderId: orden.id, cajaId, fecha: op.fecha, memberId } });
          }
          if (op.cobros.length) await tx.posCobro.updateMany({ where: { id: { in: op.cobros }, businessId, ventaId: null }, data: { ventaId: op.id } });
          if (doc) await tx.posDocumento.updateMany({ where: { id: doc.id, estado: { not: 'HECHO' } }, data: { estado: 'HECHO', orderId: orden.id } });
          // En orden de id: dos cajas que venden los mismos productos a la vez no se traban entre ellas.
          for (const variantId of [...new Set([...salen.keys(), ...vuelven.keys()])].sort((a, b) => a.localeCompare(b))) {
            await tx.variantStock.updateMany({ where: { variantId, branchId: c.branchId }, data: { quantity: { increment: (vuelven.get(variantId) ?? 0) - (salen.get(variantId) ?? 0) } } });
          }
          if (vuelven.size) {
            await tx.stockMovement.createMany({
              data: [...vuelven].map(([variantId, cantidad]) => ({ businessId, branchId: c.branchId, variantId, type: 'ENTRADA' as const, quantity: cantidad, reason: `Cambio en la venta #${numero}`, orderId: orden.id, createdBy: memberId })),
            });
          }
          if (salen.size) {
            await tx.stockMovement.createMany({
              data: [...salen].map(([variantId, cantidad]) => ({ businessId, branchId: c.branchId, variantId, type: 'SALIDA' as const, quantity: -cantidad, reason: `Venta #${numero}`, orderId: orden.id, createdBy: memberId })),
            });
          }
          return numero;
        }, { timeout: 20_000, maxWait: 15_000 });
        return { numero, cajaId, avisos: [...avisos] };
      } catch (e) {
        if (!esUnico(e)) throw e;
        const otra = await this.yaVendida(op.id); // la misma venta llegó dos veces a la vez
        if (otra) return this.repetida(businessId, otra);
        if (intento >= INTENTOS_NUMERO) throw e; // el número lo tomó un pedido que no pasa por acá: con el siguiente
      }
    }
  }

  private async cuentaDe(businessId: string, customerId: string) {
    const [saldo, cuenta] = await Promise.all([
      this.prisma.posFiadoMovimiento.aggregate({ where: { businessId, customerId }, _sum: { monto: true } }),
      this.prisma.posFiadoCuenta.findUnique({ where: { customerId }, select: { limite: true } }),
    ]);
    return { saldo: Number(saldo._sum.monto ?? 0), limite: cuenta?.limite != null ? Number(cuenta.limite) : null };
  }

  /** La variante de los renglones de importe libre. Es un producto en borrador que no aparece en ningún lado. */
  private async varianteLibre(businessId: string): Promise<string> {
    const config = await this.prisma.posConfig.findUniqueOrThrow({ where: { businessId }, select: { varianteLibreId: true } });
    if (config.varianteLibreId) return config.varianteLibreId;
    const producto = await this.prisma.product.create({
      // Borrado de entrada: así ninguna lista (el panel, la tienda, los reportes de catálogo) lo muestra.
      data: { businessId, name: 'Importe libre', basePrice: 0, status: 'DRAFT', deletedAt: new Date(), variants: { create: { price: 0, isDefault: true, isActive: false } } },
      select: { id: true, variants: { select: { id: true } } },
    });
    const id = producto.variants[0].id;
    const gano = await this.prisma.posConfig.updateMany({ where: { businessId, varianteLibreId: null }, data: { varianteLibreId: id } });
    if (gano.count) return id;
    await this.prisma.product.delete({ where: { id: producto.id } }); // otra venta la creó al mismo tiempo
    return (await this.prisma.posConfig.findUniqueOrThrow({ where: { businessId }, select: { varianteLibreId: true } })).varianteLibreId!;
  }
}
