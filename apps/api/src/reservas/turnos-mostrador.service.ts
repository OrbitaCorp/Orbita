import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit, Optional, UnauthorizedException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma, type Reserva, type TurnosPedido, type TurnosPedidoEstado } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { describeError } from '../common/utils/describe-error.util';
import { escaparHtml } from '../common/utils/html';
import { MailService } from '../mail/mail.service';
import { MercadopagoService } from '../mercadopago/mercadopago.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { tieneAvanzadoDeTurnos } from '../subscriptions/limites-turnos';
import { generarToken } from './dominio/codigos';
import { COLA, elMasParecido, firmarSesion, huellaDelCodigo, leerSesion, mismaHuella, mostradorDe, numeroDe, soloNumeros, type ConfigMostrador } from './dominio/mostrador-turnos';
import { fichasDeLaPersona } from './dominio/puntos-turnos';
import { fechaYMinutos } from './dominio/tiempo';
import { ReservasAvanzadoService } from './reservas-avanzado.service';
import { ReservasMembresiasService, type MiMembresia, type PlanPublico } from './reservas-membresias.service';
import { ReservasPuntosService, type PuntosDePersona } from './reservas-puntos.service';
import { ReservasService } from './reservas.service';
import { TurnosAvisosService } from './turnos-avisos.service';

// El QR del mostrador de Turnos (dominio/mostrador-turnos.ts dice qué es) y las membresías que se piden desde el sitio.
//
// - Lo que se pide queda en TurnosPedido y lo confirma el negocio desde el panel. Nada suma, canjea ni crea un turno solo.
// - Para ver lo suyo, la persona demuestra quién es: un código a su correo, o el negocio que la tiene enfrente la acepta.
//   Con eso su teléfono queda recordado (una sesión firmada, sin guardar nada en la base).
// - Al escribir un teléfono nunca se dice si es de un cliente: la respuesta es la misma, esté o no.
// - El código va por correo, que no cuesta: por WhatsApp lo pagaría el negocio.

/** Cuánto vale cada pedido sin que nadie lo resuelva. */
const MINUTOS = { CODIGO: 10, ENTRAR: 30, CANJE: 30, LLEGADA: 180, MEMBRESIA: 7 * 1_440 } as const;
const MAX_INTENTOS = 5;
/** Pedidos sin resolver a la vez en un negocio: más que esto no es gente en el mostrador. */
const MAX_PENDIENTES = 80;

type Datos = {
  codigo?: string; intentos?: number;
  premioId?: string; premio?: string; puntos?: number;
  servicioId?: string; servicio?: string; reservaId?: string;
  planId?: string; plan?: string; precio?: number;
  /** Mercado Pago cobró, pero no se pudo anotar solo: lo termina el negocio. */
  pagoMp?: { id: string; monto: number };
};
const datosDe = (p: Pick<TurnosPedido, 'datos'>): Datos => (p.datos && typeof p.datos === 'object' ? (p.datos as Datos) : {});
const json = (x: unknown) => x as Prisma.InputJsonValue;

export interface PaginaMostrador {
  negocio: string;
  /** Si el QR está prendido. Apagado, la página solo muestra las membresías. */
  mostrador: boolean;
  puntos: boolean;
  llegada: { servicios: { id: string; nombre: string }[] } | null;
  resena: string | null;
  membresias: { planes: PlanPublico[]; servicios: { id: string; nombre: string }[]; recursos: { id: string; nombre: string }[]; comoPagar: string; mercadoPago: boolean } | null;
}

export interface EstadoPedido { token: string; tipo: TurnosPedido['tipo']; estado: TurnosPedidoEstado | 'VENCIDO'; numero: string; nombre: string; que: string | null; /** Solo cuando se identificó. */ sesion: string | null }

export interface MiMostrador { nombre: string; puntos: PuntosDePersona | null; membresia: MiMembresia | null; /** Lo que pidió y todavía no le contestaron. */ pedidos: EstadoPedido[] }

/** Un pedido como lo ve el panel. */
export interface PedidoDto {
  id: string; tipo: TurnosPedido['tipo']; numero: string; nombre: string; telefono: string | null; email: string | null; en: string;
  datos: { premio?: string; puntos?: number; servicioId?: string; servicio?: string; planId?: string; plan?: string; precio?: number; pagoMp?: number };
  /** La ficha que coincide, si hay. */
  cliente: { id: string; nombre: string; telefono: string | null } | null;
  /** Llegó sin turno, pero sí tenía uno hoy. */
  turnoDeHoy: { id: string; hora: number } | null;
}

type Quien = { sesion?: string; nombre?: string; telefono?: string; email?: string };
type Ficha = { id: string; firstName: string; lastName: string | null; phone: string | null; email: string | null };
const FICHA = { id: true, firstName: true, lastName: true, phone: true, email: true } as const;
const nombreDe = (f: Ficha) => [f.firstName, f.lastName].filter(Boolean).join(' ');

@Injectable()
export class TurnosMostradorService implements OnModuleInit {
  private readonly logger = new Logger(TurnosMostradorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly avanzado: ReservasAvanzadoService,
    private readonly puntos: ReservasPuntosService,
    private readonly membresias: ReservasMembresiasService,
    private readonly reservas: ReservasService,
    private readonly mp: MercadopagoService,
    private readonly mail: MailService,
    @Optional() private readonly avisos?: TurnosAvisosService,
    @Optional() private readonly notificaciones?: NotificationsService,
  ) {}

  onModuleInit() {
    this.mp.registrarPagoDeMembresia((businessId, pedidoId, pago) => this.acreditar(businessId, pedidoId, pago).then(() => undefined));
  }

  private get secreto(): string {
    const s = process.env.JWT_SECRET;
    if (!s) throw new Error('turnos-mostrador: falta JWT_SECRET');
    return s;
  }

  // ─── Qué hay ───────────────────────────────────────────────────────────────

  private async datosConfig(businessId: string): Promise<unknown> {
    return (await this.prisma.reservaConfig.findUnique({ where: { businessId_modulo: { businessId, modulo: 'TURNOS' } }, select: { datos: true } }))?.datos ?? null;
  }

  /** La configuración, apagada si el negocio no tiene el Avanzado. */
  async config(businessId: string, datosConfig?: unknown): Promise<ConfigMostrador> {
    const c = mostradorDe(datosConfig === undefined ? await this.datosConfig(businessId) : datosConfig);
    return c.activa && !(await tieneAvanzadoDeTurnos(this.prisma, businessId)) ? { ...c, activa: false } : c;
  }

  /** El enlace para dejar una reseña, para quien ya se atendió. '' si no lo ofrece. */
  async resena(businessId: string, datosConfig?: unknown): Promise<string> {
    const c = await this.config(businessId, datosConfig);
    return c.activa ? c.resena : '';
  }

  async pagina(businessId: string): Promise<PaginaMostrador> {
    const datos = await this.datosConfig(businessId);
    const [c, planes, { av }, { c: m }, negocio, servicios, recursos] = await Promise.all([
      this.config(businessId, datos), this.membresias.publicas(businessId, datos), this.avanzado.conDatos(businessId), this.membresias.config(businessId, datos),
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true } }),
      this.prisma.reservaServicio.findMany({ where: { businessId, modulo: 'TURNOS', activo: true, reservableOnline: true }, select: { id: true, nombre: true }, orderBy: { orden: 'asc' }, take: 200 }),
      this.prisma.reservaRecurso.findMany({ where: { businessId, modulo: 'TURNOS', activo: true }, select: { id: true, nombre: true }, take: 200 }),
    ]);
    if (!c.activa && !planes) throw new NotFoundException('Esta página no está disponible.');
    return {
      negocio: negocio?.name ?? '', mostrador: c.activa,
      puntos: c.activa && av.fidelidad.activa && av.fidelidad.modo === 'puntos',
      llegada: c.activa && c.llegada ? { servicios } : null,
      resena: c.activa && c.resena ? c.resena : null,
      membresias: planes ? { planes, servicios, recursos, comoPagar: m.comoPagar, mercadoPago: m.online && (await this.mp.getStatus(businessId)).connected } : null,
    };
  }

  // ─── Quién es ──────────────────────────────────────────────────────────────

  private async fichaDelTelefono(businessId: string, telefono: string): Promise<Ficha | null> {
    const cola = soloNumeros(telefono).slice(-COLA);
    if (cola.length < COLA) return null;
    const ids = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "customers" WHERE "business_id" = ${businessId} AND "deleted_at" IS NULL AND "phone" IS NOT NULL
        AND right(regexp_replace("phone", '[^0-9]', '', 'g'), ${COLA}::int) = ${cola} LIMIT 20`;
    if (!ids.length) return null;
    const fichas = await this.prisma.customer.findMany({ where: { businessId, id: { in: ids.map((x) => x.id) }, deletedAt: null }, select: FICHA, orderBy: { createdAt: 'desc' } });
    return elMasParecido(fichas, telefono);
  }

  private async fichaDeSesion(businessId: string, sesion: string): Promise<Ficha> {
    const id = leerSesion(businessId, sesion, this.secreto);
    const f = id ? await this.prisma.customer.findFirst({ where: { id, businessId, deletedAt: null }, select: FICHA }) : null;
    if (!f) throw new UnauthorizedException('Volvé a decirnos quién sos.');
    return f;
  }

  /** Quién pide: por su sesión o por lo que escribió. Sin sesión, `clienteId` queda vacío: todavía no se sabe si es verdad. */
  private async quien(businessId: string, x: Quien): Promise<{ clienteId: string | null; nombre: string; telefono: string | null; email: string | null }> {
    if (x.sesion) {
      const f = await this.fichaDeSesion(businessId, x.sesion);
      return { clienteId: f.id, nombre: nombreDe(f).slice(0, 120), telefono: f.phone?.slice(0, 30) ?? null, email: f.email ?? x.email?.toLowerCase() ?? null };
    }
    if (!x.nombre || !x.telefono) throw new BadRequestException('Decinos tu nombre y tu teléfono.');
    return { clienteId: null, nombre: x.nombre, telefono: x.telefono, email: x.email?.toLowerCase() ?? null };
  }

  private async nuevo(businessId: string, x: Pick<Prisma.TurnosPedidoUncheckedCreateInput, 'tipo' | 'nombre' | 'telefono' | 'email' | 'clienteId' | 'estado'> & { datos: Datos; minutos: number }): Promise<TurnosPedido> {
    const { datos, minutos, ...resto } = x;
    const ahora = new Date();
    if ((await this.prisma.turnosPedido.count({ where: { businessId, estado: 'PENDIENTE', vence: { gt: ahora }, tipo: { not: 'MEMBRESIA' } } })) >= MAX_PENDIENTES && x.tipo !== 'MEMBRESIA') {
      throw new ConflictException('Hay demasiados pedidos esperando. Avisá en el mostrador.');
    }
    return this.prisma.turnosPedido.create({ data: { ...resto, businessId, token: generarToken(), datos: json(datos), vence: new Date(ahora.getTime() + minutos * 60_000) } });
  }

  private estado(p: TurnosPedido, sesion: string | null = null, ahora = new Date()): EstadoPedido {
    const d = datosDe(p);
    const vencido = (p.estado === 'PENDIENTE' || p.estado === 'CODIGO') && p.vence <= ahora;
    return { token: p.token, tipo: p.tipo, estado: vencido ? 'VENCIDO' : p.estado, numero: numeroDe(p.token), nombre: p.nombre, que: d.premio ?? d.plan ?? d.servicio ?? null, sesion };
  }

  private async porToken(businessId: string, token: string, tipo?: TurnosPedido['tipo']): Promise<TurnosPedido> {
    const p = await this.prisma.turnosPedido.findFirst({ where: { businessId, token, ...(tipo ? { tipo } : {}) } });
    if (!p) throw new NotFoundException('Ese pedido no existe.');
    return p;
  }

  /** "Soy tal, con este teléfono". Le manda un código a su correo si es un cliente con email; la respuesta no dice si lo es. */
  async entrar(businessId: string, x: { nombre?: string; telefono?: string }): Promise<EstadoPedido> {
    if (!(await this.config(businessId)).activa && !(await this.membresias.publicas(businessId))) throw new NotFoundException('Esta página no está disponible.');
    const q = await this.quien(businessId, { nombre: x.nombre, telefono: x.telefono });
    const p = await this.nuevo(businessId, { tipo: 'ENTRAR', estado: 'CODIGO', nombre: q.nombre, telefono: q.telefono, datos: {}, minutos: MINUTOS.CODIGO });
    // Sin esperar: lo que tarda no puede decir si había alguien.
    void this.mandarCodigo(businessId, p).catch((e) => this.logger.warn(`No salió el código del mostrador (negocio ${businessId}): ${describeError(e)}`));
    return this.estado(p);
  }

  private async mandarCodigo(businessId: string, p: TurnosPedido): Promise<void> {
    const f = p.telefono ? await this.fichaDelTelefono(businessId, p.telefono) : null;
    if (!f?.email) return;
    const codigo = String(randomInt(1_000_000)).padStart(6, '0');
    await this.prisma.turnosPedido.updateMany({ where: { id: p.id, businessId, estado: 'CODIGO' }, data: { clienteId: f.id, datos: json({ codigo: huellaDelCodigo(p.id, codigo, this.secreto), intentos: 0 }) } });
    const n = await this.avanzado.negocio(businessId);
    if (!n) return;
    await this.mail.sendCustomEmail(f.email, `${codigo} es tu código para ${n.nombre}`,
      `<p>Tu código para entrar en <strong>${escaparHtml(n.nombre)}</strong> es:</p><p style="font-size:28px; letter-spacing:4px;"><strong>${codigo}</strong></p><p>Vale por ${MINUTOS.CODIGO} minutos. Si no lo pediste, no hagas nada.</p>`,
      { businessId, customerId: f.id });
  }

  /** Puso el código del correo. */
  async conCodigo(businessId: string, token: string, codigo: string): Promise<EstadoPedido> {
    const p = await this.porToken(businessId, token, 'ENTRAR');
    const no = new BadRequestException('Ese código no es. Fijate en el último correo, o pedí que te confirmen en el mostrador.');
    if (p.estado !== 'CODIGO' || p.vence <= new Date()) throw new BadRequestException('El código venció. Empezá de nuevo.');
    // El intento se cuenta antes de mirar, en una sola operación: muchos pedidos a la vez no dan más intentos.
    const cuenta = await this.prisma.$executeRaw`
      UPDATE "turnos_pedidos" SET "datos" = jsonb_set("datos", '{intentos}', to_jsonb(COALESCE(("datos"->>'intentos')::int, 0) + 1))
      WHERE "id" = ${p.id} AND "business_id" = ${businessId} AND "estado" = 'CODIGO' AND COALESCE(("datos"->>'intentos')::int, 0) < ${MAX_INTENTOS}`;
    if (!cuenta) throw new BadRequestException('Demasiados intentos. Empezá de nuevo.');
    const guardado = datosDe(p).codigo;
    if (!guardado || !p.clienteId || !mismaHuella(guardado, huellaDelCodigo(p.id, codigo, this.secreto))) throw no;
    const { count } = await this.prisma.turnosPedido.updateMany({ where: { id: p.id, businessId, estado: 'CODIGO' }, data: { estado: 'ACEPTADO', resueltoEn: new Date(), datos: json({}) } });
    if (!count) throw no;
    return this.estado({ ...p, estado: 'ACEPTADO' }, firmarSesion(businessId, p.clienteId, this.secreto));
  }

  /** "Que me confirmen acá": pasa a la bandeja del panel. */
  async enElLocal(businessId: string, token: string): Promise<EstadoPedido> {
    const p = await this.porToken(businessId, token, 'ENTRAR');
    if (p.estado !== 'CODIGO') return this.estado(p);
    if (!(await this.config(businessId)).activa) throw new BadRequestException('En este negocio se entra con el código del correo.');
    const vence = new Date(Date.now() + MINUTOS.ENTRAR * 60_000);
    // La ficha la elige el negocio al aceptar, con la persona enfrente.
    await this.prisma.turnosPedido.updateMany({ where: { id: p.id, businessId, estado: 'CODIGO' }, data: { estado: 'PENDIENTE', vence, clienteId: null, datos: json({}) } });
    return this.estado({ ...p, estado: 'PENDIENTE', vence });
  }

  /** Cómo va un pedido. Al que se identificó le entrega su sesión, una sola vez y por poco tiempo. */
  async ver(businessId: string, token: string): Promise<EstadoPedido> {
    const p = await this.porToken(businessId, token);
    const recien = p.resueltoEn && Date.now() - p.resueltoEn.getTime() < MINUTOS.ENTRAR * 60_000;
    return this.estado(p, p.tipo === 'ENTRAR' && p.estado === 'ACEPTADO' && p.clienteId && recien ? firmarSesion(businessId, p.clienteId, this.secreto) : null);
  }

  /** Lo suyo: puntos, membresía y lo que tiene pedido. */
  async mio(businessId: string, sesion: string): Promise<MiMostrador> {
    const f = await this.fichaDeSesion(businessId, sesion);
    const [conf, puntos, membresia, pedidos] = await Promise.all([
      this.config(businessId), this.puntos.de(businessId, f.id), this.membresias.mia(businessId, f.id),
      this.prisma.turnosPedido.findMany({ where: { businessId, clienteId: f.id, estado: 'PENDIENTE', vence: { gt: new Date() }, tipo: { not: 'ENTRAR' } }, orderBy: { createdAt: 'desc' }, take: 10 }),
    ]);
    return { nombre: f.firstName, puntos: conf.activa ? puntos : null, membresia, pedidos: pedidos.map((p) => this.estado(p)) };
  }

  // ─── Lo que pide ───────────────────────────────────────────────────────────

  private async activoOFalla(businessId: string): Promise<ConfigMostrador> {
    const c = await this.config(businessId);
    if (!c.activa) throw new NotFoundException('Esta página no está disponible.');
    return c;
  }

  /** El que ya tiene pedido y sin contestar. Solo con sesión: a quien escribió un teléfono no se le da el pedido de otro. */
  private suPedido(businessId: string, clienteId: string | null, tipo: TurnosPedido['tipo']): Promise<TurnosPedido | null> {
    return clienteId ? this.prisma.turnosPedido.findFirst({ where: { businessId, clienteId, tipo, estado: 'PENDIENTE', vence: { gt: new Date() } } }) : Promise.resolve(null);
  }

  async pedirPremio(businessId: string, x: { sesion: string; premioId: string }): Promise<EstadoPedido> {
    await this.activoOFalla(businessId);
    const q = await this.quien(businessId, { sesion: x.sesion });
    const mios = await this.puntos.de(businessId, q.clienteId!);
    const premio = mios?.premios.find((p) => p.id === x.premioId);
    if (!mios || !premio) throw new BadRequestException('Ese premio ya no está en la lista.');
    if (mios.saldo < premio.puntos) throw new ConflictException('Todavía no te alcanzan los puntos.');
    const ya = await this.suPedido(businessId, q.clienteId, 'CANJE');
    if (ya) {
      if (datosDe(ya).premioId === premio.id) return this.estado(ya);
      throw new ConflictException('Ya tenés un premio pedido. Mostralo en el mostrador, o cancelalo para elegir otro.');
    }
    return this.estado(await this.nuevo(businessId, { tipo: 'CANJE', ...q, datos: { premioId: premio.id, premio: premio.nombre, puntos: premio.puntos }, minutos: MINUTOS.CANJE }));
  }

  async llegue(businessId: string, x: Quien & { servicioId?: string }): Promise<EstadoPedido> {
    if (!(await this.activoOFalla(businessId)).llegada) throw new NotFoundException('Acá se atiende con turno.');
    const q = await this.quien(businessId, x);
    const servicio = x.servicioId ? await this.prisma.reservaServicio.findFirst({ where: { id: x.servicioId, businessId, modulo: 'TURNOS', activo: true }, select: { id: true, nombre: true } }) : null;
    const ya = await this.suPedido(businessId, q.clienteId, 'LLEGADA');
    if (ya) return this.estado(ya);
    const p = await this.nuevo(businessId, { tipo: 'LLEGADA', ...q, datos: servicio ? { servicioId: servicio.id, servicio: servicio.nombre } : {}, minutos: MINUTOS.LLEGADA });
    await this.alNegocio(businessId, `${q.nombre} vino sin turno`, 'Alguien vino sin turno', servicio?.nombre ?? 'Está en el local, esperando.', false);
    return this.estado(p);
  }

  async pedirMembresia(businessId: string, x: Quien & { planId: string }): Promise<EstadoPedido> {
    const plan = (await this.membresias.publicas(businessId))?.find((p) => p.id === x.planId);
    if (!plan) throw new NotFoundException('Esa membresía ya no se ofrece.');
    const q = await this.quien(businessId, x);
    const ya = await this.suPedido(businessId, q.clienteId, 'MEMBRESIA');
    const datos: Datos = { planId: plan.id, plan: plan.nombre, precio: plan.precio };
    if (ya) {
      // Cambió de idea antes de pagar: es el mismo pedido, con otro plan. Si ya hay un pago de por medio, no se toca.
      if (datosDe(ya).planId === plan.id || datosDe(ya).pagoMp) return this.estado(ya);
      return this.estado(await this.prisma.turnosPedido.update({ where: { id: ya.id, businessId }, data: { datos: json(datos) } }));
    }
    const p = await this.nuevo(businessId, { tipo: 'MEMBRESIA', ...q, datos, minutos: MINUTOS.MEMBRESIA });
    await this.alNegocio(businessId, `${q.nombre} quiere la membresía ${plan.nombre}`, 'Alguien quiere una membresía', 'Cuando te pague, anotalo en el panel y ya la puede usar.', true);
    return this.estado(p);
  }

  /** Se arrepintió. */
  async cancelar(businessId: string, token: string): Promise<EstadoPedido> {
    const p = await this.porToken(businessId, token);
    if (datosDe(p).pagoMp) throw new ConflictException('Ya está pagada: hablalo con el negocio.');
    await this.prisma.turnosPedido.updateMany({ where: { id: p.id, businessId, estado: { in: ['PENDIENTE', 'CODIGO'] } }, data: { estado: 'RECHAZADO', resueltoEn: new Date() } });
    return this.ver(businessId, token);
  }

  /** Avisa al celular y, si hace falta, por correo a los dueños. No tira: el pedido ya está en el panel. */
  private async alNegocio(businessId: string, titulo: string, sinNombre: string, cuerpo: string, porCorreo: boolean): Promise<void> {
    try {
      const n = await this.avanzado.negocio(businessId);
      const title = (n?.servicioReservado ? sinNombre : titulo).slice(0, 120);
      const body = n?.servicioReservado ? 'Miralo en el panel.' : cuerpo;
      await Promise.all([
        this.notificaciones?.dispatch('reserva_nueva', businessId, { title, body, resourceType: 'turnos_pedido', celular: { titulo: title, cuerpo: body, ruta: '/panel/turnos?vista=inicio' } }),
        porCorreo ? this.avisos?.alDueno(businessId, title, body) : undefined,
      ]);
    } catch (e) {
      this.logger.warn(`No salió el aviso de un pedido del mostrador (negocio ${businessId}): ${describeError(e)}`);
    }
  }

  // ─── Pagar la membresía con Mercado Pago (si el negocio lo tiene) ──────────

  async pagar(businessId: string, token: string, origin?: string): Promise<{ url: string }> {
    const p = await this.porToken(businessId, token, 'MEMBRESIA');
    const d = datosDe(p);
    if (p.estado !== 'PENDIENTE' || p.vence <= new Date() || d.pagoMp) throw new ConflictException('Este pedido ya no se puede pagar desde acá.');
    const { c } = await this.membresias.config(businessId);
    const plan = c.activa ? c.planes.find((x) => x.id === d.planId && x.activo) : undefined;
    if (!plan) throw new ConflictException('Esa membresía ya no se ofrece.');
    if (!c.online || plan.precio <= 0 || !(await this.mp.getStatus(businessId)).connected) throw new UnprocessableEntityException('Este negocio no cobra por acá: coordiná el pago con ellos.');
    const n = await this.avanzado.negocio(businessId);
    if (!n) throw new NotFoundException('Negocio no encontrado');
    const { initPoint } = await this.mp.createMembresiaPreference(businessId, {
      pedidoId: p.id, monto: plan.precio, titulo: `Membresía ${plan.nombre} · ${n.nombre}`,
      volverA: `${this.mp.baseDeRetorno(n.subdominio, origin)}/mostrador?ver=membresia&pedido=${p.token}`,
    });
    return { url: initPoint };
  }

  async confirmarPago(businessId: string, token: string, mpPaymentId: string): Promise<EstadoPedido> {
    const p = await this.porToken(businessId, token, 'MEMBRESIA');
    await this.acreditar(businessId, p.id, mpPaymentId);
    return this.ver(businessId, token);
  }

  /** Lo llaman el aviso de Mercado Pago y la vuelta de la persona. El mismo pago dos veces se anota una. */
  async acreditar(businessId: string, pedidoId: string, mpPaymentId: string): Promise<boolean> {
    const p = await this.prisma.turnosPedido.findFirst({ where: { id: pedidoId, businessId, tipo: 'MEMBRESIA' } });
    if (!p) return false;
    const pago = await this.mp.pagoDeMembresia(businessId, p.id, mpPaymentId);
    if (!pago || pago.estado !== 'approved') return false;
    if (pago.moneda !== 'ARS' || pago.monto <= 0) {
      this.logger.error(`Membresía, pago ${mpPaymentId}: MP cobró ${pago.moneda ?? '?'} ${pago.monto} — no se acredita`);
      return false;
    }
    const d = datosDe(p);
    try {
      const clienteId = p.clienteId ?? (await this.fichaOCrear(businessId, p));
      await this.membresias.pagar(businessId, null, { clienteId, planId: d.planId ?? '', meses: 1, monto: pago.monto, medio: 'mercadopago', clave: `mp:${mpPaymentId}`, mpPaymentId: String(mpPaymentId) });
      await this.resolver(businessId, p, 'ACEPTADO', null, { clienteId });
      return true;
    } catch (e) {
      // La plata entró: queda a la vista en el panel para que lo termine el negocio.
      this.logger.error(`Membresía, pago ${mpPaymentId} del pedido ${p.id}: entró pero no se pudo anotar — ${describeError(e)}`);
      await this.prisma.turnosPedido.updateMany({
        where: { id: p.id, businessId, estado: { not: 'ACEPTADO' } },
        data: { estado: 'PENDIENTE', vence: new Date(Date.now() + 60 * 86_400_000), datos: json({ ...d, pagoMp: { id: String(mpPaymentId), monto: pago.monto } }) },
      });
      return false;
    }
  }

  // ─── El panel ──────────────────────────────────────────────────────────────

  private async fichaOCrear(businessId: string, p: Pick<TurnosPedido, 'nombre' | 'telefono' | 'email'>): Promise<string> {
    const hay = p.telefono ? await this.fichaDelTelefono(businessId, p.telefono) : null;
    const id = hay?.id ?? (await this.reservas.fichaDe(businessId, { nombre: p.nombre, telefono: p.telefono ?? undefined, email: p.email ?? undefined }));
    if (!id) throw new UnprocessableEntityException('No se pudo crear su ficha. Probá de nuevo.');
    return id;
  }

  private async resolver(businessId: string, p: TurnosPedido, estado: 'ACEPTADO' | 'RECHAZADO', memberId: string | null, mas: { clienteId?: string; datos?: Datos } = {}): Promise<void> {
    await this.prisma.turnosPedido.updateMany({
      where: { id: p.id, businessId, estado: 'PENDIENTE' },
      data: { estado, resueltoEn: new Date(), resueltoPorMemberId: memberId, ...(mas.clienteId ? { clienteId: mas.clienteId } : {}), ...(mas.datos ? { datos: json({ ...datosDe(p), ...mas.datos }) } : {}) },
    });
  }

  async pendiente(businessId: string, id: string, tipo?: TurnosPedido['tipo']): Promise<TurnosPedido> {
    const p = await this.prisma.turnosPedido.findFirst({ where: { id, businessId, ...(tipo ? { tipo } : {}) } });
    if (!p) throw new NotFoundException('Ese pedido no existe.');
    if (p.estado !== 'PENDIENTE') throw new ConflictException('Ese pedido ya se resolvió.');
    if (p.vence <= new Date()) throw new ConflictException('Ese pedido venció: que lo vuelva a pedir.');
    return p;
  }

  /** Lo que espera una respuesta, lo más viejo primero. */
  async pendientes(businessId: string, ahora = new Date()): Promise<PedidoDto[]> {
    const filas = await this.prisma.turnosPedido.findMany({ where: { businessId, estado: 'PENDIENTE', vence: { gt: ahora } }, orderBy: { createdAt: 'asc' }, take: 100, include: { cliente: { select: FICHA } } });
    if (!filas.length) return [];
    const hoy = fechaYMinutos(ahora).fecha;
    const deHoy = filas.some((p) => p.tipo === 'LLEGADA')
      ? await this.prisma.reserva.findMany({ where: { businessId, modulo: 'TURNOS', fecha: hoy, estado: { in: ['PENDIENTE', 'CONFIRMADA'] } }, select: { id: true, inicio: true, clienteId: true, clienteTelefono: true }, orderBy: { inicio: 'asc' } })
      : [];
    return Promise.all(filas.map(async (p): Promise<PedidoDto> => {
      const d = datosDe(p);
      const f = p.cliente ?? (p.telefono ? await this.fichaDelTelefono(businessId, p.telefono) : null);
      const cola = soloNumeros(p.telefono).slice(-COLA);
      const suyo = p.tipo === 'LLEGADA' ? deHoy.find((r) => (f && r.clienteId === f.id) || (cola.length === COLA && soloNumeros(r.clienteTelefono).endsWith(cola))) : undefined;
      return {
        id: p.id, tipo: p.tipo, numero: numeroDe(p.token), nombre: p.nombre, telefono: p.telefono, email: p.email, en: p.createdAt.toISOString(),
        datos: { premio: d.premio, puntos: d.puntos, servicioId: d.servicioId, servicio: d.servicio, planId: d.planId, plan: d.plan, precio: d.precio, pagoMp: d.pagoMp?.monto },
        cliente: f ? { id: f.id, nombre: nombreDe(f), telefono: f.phone } : null,
        turnoDeHoy: suyo ? { id: suyo.id, hora: fechaYMinutos(suyo.inicio).minutos } : null,
      };
    }));
  }

  /** El negocio dice que sí: es quien dice ser, se lleva el premio, o ya lo están atendiendo. */
  async aceptar(businessId: string, memberId: string, id: string): Promise<void> {
    const p = await this.pendiente(businessId, id);
    const d = datosDe(p);
    if (p.tipo === 'MEMBRESIA') throw new BadRequestException('Una membresía se activa al anotar el pago.');
    if (p.tipo === 'CANJE') {
      // El intento es el pedido: aceptarlo dos veces descuenta una.
      await this.puntos.canjear(businessId, memberId, { clave: p.clienteId ?? '', premioId: d.premioId ?? '', puntos: d.puntos ?? 0, intento: p.id });
      return this.resolver(businessId, p, 'ACEPTADO', memberId);
    }
    await this.resolver(businessId, p, 'ACEPTADO', memberId, p.tipo === 'ENTRAR' ? { clienteId: await this.fichaOCrear(businessId, p) } : {});
  }

  async rechazar(businessId: string, memberId: string, id: string): Promise<void> {
    await this.resolver(businessId, await this.pendiente(businessId, id), 'RECHAZADO', memberId);
  }

  /** De quién es una membresía pedida, para anotar su pago; crea la ficha si no tenía. */
  async clienteDelPedido(businessId: string, id: string): Promise<{ clienteId: string; pagoMp: { id: string; monto: number } | null }> {
    const p = await this.pendiente(businessId, id, 'MEMBRESIA');
    return { clienteId: p.clienteId ?? (await this.fichaOCrear(businessId, p)), pagoMp: datosDe(p).pagoMp ?? null };
  }

  async membresiaPagada(businessId: string, memberId: string, id: string, clienteId: string): Promise<void> {
    await this.resolver(businessId, await this.pendiente(businessId, id, 'MEMBRESIA'), 'ACEPTADO', memberId, { clienteId });
  }

  /**
   * Vino sin turno y ya se lo atendió: queda en la agenda como un turno más, terminado recién, así suma puntos, gasta
   * su membresía y cuenta en las ganancias. Va en el hueco que haya terminando ahora; si la agenda está ocupada, avisa.
   */
  async atendido(businessId: string, memberId: string, id: string, x: { recursoId: string; servicioId: string }, ahora = new Date()): Promise<Reserva> {
    const p = await this.pendiente(businessId, id, 'LLEGADA');
    const servicio = await this.prisma.reservaServicio.findFirst({ where: { id: x.servicioId, businessId, modulo: 'TURNOS' }, select: { duracionMinutos: true } });
    if (!servicio) throw new NotFoundException('Ese servicio no existe.');
    const clienteId = p.clienteId ?? (await this.fichaOCrear(businessId, p));
    const dura = servicio.duracionMinutos;
    let r: Reserva | null = null;
    for (const hace of [...new Set([dura, Math.round(dura / 2), 0])]) {
      const { fecha, minutos } = fechaYMinutos(new Date(ahora.getTime() - hace * 60_000));
      try {
        r = await this.reservas.crear(businessId,
          { modulo: 'TURNOS', recursoId: x.recursoId, servicioId: x.servicioId, fecha, inicioMinutos: minutos },
          { estado: 'CONFIRMADA', origen: 'PANEL', actor: 'NEGOCIO', memberId, clienteId, clave: `mostrador:${p.id}`, fueraDeHorario: true, sinAviso: true, notaInterna: 'Vino sin turno.' }, ahora);
        break;
      } catch (e) {
        if (!(e instanceof ConflictException)) throw e;
      }
    }
    if (!r) throw new ConflictException('Su agenda está ocupada a esta hora. Cargalo desde Nuevo turno, en el horario que corresponda.');
    const hecho = await this.reservas.transicionPanel(businessId, r.id, memberId, 'COMPLETADA', {}, ahora);
    await this.resolver(businessId, p, 'ACEPTADO', memberId, { clienteId, datos: { reservaId: r.id } });
    return hecho;
  }

  /** Si esa persona es de estas fichas (para lo que alcanza cada cuenta del equipo). */
  async fichas(businessId: string, clave: string): Promise<string[]> {
    return fichasDeLaPersona(await this.datosConfig(businessId), clave);
  }
}
