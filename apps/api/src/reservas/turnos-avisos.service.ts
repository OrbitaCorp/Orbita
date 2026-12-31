import { Injectable, Logger } from '@nestjs/common';
import type { Reserva } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { ROLES_PROPIETARIO } from '../notifications/notification-events';
import { describeError } from '../common/utils/describe-error.util';
import { escaparHtml } from '../common/utils/html';
import { fmtPesos } from '../common/utils/pesos';
import { avisoAlNegocio, type EventoDeReserva } from './avisos-al-negocio';
import { alcanceDe, llega, personasDelEquipo, veQuien, type AlcanceTurnos } from './dominio/alcance-turnos';
import { alquila, avisosDe, pagosNuevos, type AvisoTurnos } from './dominio/avisos-turnos';
import { diaDeSemana, fechaYMinutos, hhmm, sumarDias } from './dominio/tiempo';

// Los correos de Turnos para la gente del negocio: el dueño (y los administradores) y cada persona del equipo.
//
//   dueño    cada turno que entra, se cancela o cambia desde afuera; los que siguen sin confirmar; la seña que se pagó;
//            los turnos de hoy; la semana.
//   equipo   lo mismo pero de SU agenda, y también lo que carga otra persona del negocio; cuando le registran un pago o
//            un adelanto; sus turnos de hoy; su semana.
//
// Los del cliente están en reservas-avisos.service.ts. Cada uno se apaga desde el panel (dominio/avisos-turnos.ts).
//
// - Al equipo se le escribe solo si ya entró con su cuenta (member ACTIVO): el email de la ficha lo escribió el dueño y
//   puede ser de otra persona, y estos correos llevan nombres de clientes.
// - A cada uno le llega lo que su rol le deja ver en el panel, ni más.
// - Nadie recibe un aviso de lo que hizo él mismo.
// - Nada de esto tira: un correo que no sale se anota y el turno sigue.

/** `recursoId`: su agenda, si su rol se la deja ver. */
interface Persona { email: string; memberId: string; recursoId: string | null; personaId: string; veGanancias: boolean }
export type TurnoConAgenda = Reserva & { recurso: { nombre: string } };
interface Equipo {
  nombre: string;
  panel: string;
  reservado: boolean;
  datos: unknown;
  avisos: Record<AvisoTurnos, boolean>;
  duenos: { memberId: string; email: string }[];
  /** Todas las cuentas que no son del dueño, con lo que alcanza cada una. */
  resto: { memberId: string; alcance: AlcanceTurnos }[];
  /** Las personas del equipo con su cuenta activa (también el dueño, si atiende). */
  personas: Persona[];
}

/** En estos rubros los correos no dicen quién es el paciente ni qué servicio (mismo criterio que el aviso al celular). */
const RESERVADOS: ReadonlySet<string> = new Set(['psico']);
const MAX_FILAS = 60;
const OCUPAN = ['PENDIENTE', 'CONFIRMADA'] as const;

const servicioDe = (r: Pick<Reserva, 'servicio'>): string => {
  const s = r.servicio && typeof r.servicio === 'object' ? (r.servicio as { nombre?: unknown }).nombre : undefined;
  return typeof s === 'string' ? s : '';
};
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const fechaCorta = (f: string) => `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}`;

@Injectable()
export class TurnosAvisosService {
  private readonly logger = new Logger(TurnosAvisosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  private async equipo(businessId: string): Promise<Equipo | null> {
    const [negocio, config, miembros] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true, subrubros: true, isActive: true, deletedAt: true, isDemo: true } }),
      this.prisma.reservaConfig.findUnique({ where: { businessId_modulo: { businessId, modulo: 'TURNOS' } }, select: { datos: true } }),
      this.prisma.member.findMany({ where: { businessId, status: 'ACTIVE' }, select: { id: true, email: true, role: { select: { name: true } } } }),
    ]);
    if (!negocio || !config || !negocio.isActive || negocio.deletedAt || negocio.isDemo) return null;
    const fichas = personasDelEquipo(config.datos);
    return {
      nombre: negocio.name,
      panel: `https://${negocio.subdomain}.orbita.site/panel/turnos`,
      reservado: (negocio.subrubros ?? []).some((s) => RESERVADOS.has(s)),
      datos: config.datos,
      avisos: avisosDe(config.datos),
      duenos: miembros.filter((m) => m.role && ROLES_PROPIETARIO.includes(m.role.name)).map((m) => ({ memberId: m.id, email: m.email })),
      resto: miembros.filter((m) => !m.role || !ROLES_PROPIETARIO.includes(m.role.name)).map((m) => ({ memberId: m.id, alcance: alcanceDe(config.datos, { memberId: m.id, email: m.email }) })),
      personas: miembros.flatMap((m) => {
        const a = alcanceDe(config.datos, { memberId: m.id, email: m.email });
        const ficha = a.personaId ? fichas.find((f) => f.id === a.personaId) : undefined;
        if (!ficha) return [];
        const laVe = !!a.recursoId && llega(veQuien(a), a, a.recursoId);
        return [{ email: m.email, memberId: m.id, recursoId: laVe ? a.recursoId : null, personaId: ficha.id, veGanancias: a.permisos['ganancias.ver'] !== 'no' }];
      }),
    };
  }

  private async mandar(businessId: string, email: string, asunto: string, html: string): Promise<void> {
    try {
      await this.mail.sendCustomEmail(email, asunto, html, { businessId });
    } catch (e) {
      this.logger.warn(`No se pudo mandar un aviso de Turnos (negocio ${businessId}): ${describeError(e)}`);
    }
  }

  private boton = (url: string, texto: string) => `<p><a href="${escaparHtml(url)}">${escaparHtml(texto)}</a></p>`;
  private fila = (cuando: string, partes: string[]) =>
    `<tr><td style="padding:6px 14px 6px 0; vertical-align:top; white-space:nowrap;"><strong>${cuando}</strong></td><td style="padding:6px 0;">${escaparHtml(partes.filter(Boolean).join(' · '))}</td></tr>`;
  private tabla = (filas: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${filas}</table>`;
  /** Quién viene y a qué, o nada donde no se dice. */
  private quienYQue = (e: Equipo, t: Reserva): string[] => (e.reservado ? [] : [t.clienteNombre.replace(/\s+/g, ' ').trim(), servicioDe(t)]);
  private pie = '<p style="font-size:12px;">Podés elegir qué correos llegan en el panel, en Recordatorios y mensajes.</p>';

  /** Algo que pasó con el negocio y no es un turno (alguien quiere una membresía): al dueño y los administradores. */
  async alDueno(businessId: string, titulo: string, cuerpo: string): Promise<void> {
    const e = await this.equipo(businessId);
    if (!e?.avisos.duenoTurnos) return;
    const html = `<p>${escaparHtml(cuerpo)}</p>${this.boton(`${e.panel}?vista=inicio`, 'Verlo en el panel')}${this.pie}`;
    await Promise.all([...new Set(e.duenos.map((d) => d.email))].map((email) => this.mandar(businessId, email, titulo.replace(/\s+/g, ' '), html)));
  }

  // ─── Un turno ──────────────────────────────────────────────────────────────

  /**
   * A quién NO le corresponde en el celular un turno de esa agenda: la gente del equipo que solo ve la suya. El motor
   * de avisos reparte por rol y no sabe de agendas.
   */
  async sinEsaAgenda(businessId: string, recursoId: string): Promise<string[]> {
    const e = await this.equipo(businessId);
    return e ? e.resto.filter((m) => !llega(veQuien(m.alcance), m.alcance, recursoId)).map((m) => m.memberId) : [];
  }

  /** La cuenta de quien atiende esa agenda, si no es quien hizo el cambio. */
  async deLaAgenda(businessId: string, recursoId: string, hizo: string | null): Promise<string | null> {
    const e = await this.equipo(businessId);
    return e?.personas.find((p) => p.recursoId === recursoId && p.memberId !== hizo)?.memberId ?? null;
  }

  /**
   * Un turno nuevo, cancelado o cambiado. `hizo`: quién del negocio lo hizo desde el panel (o por WhatsApp con Orbi);
   * null si vino de afuera. Lo de adentro le llega solo a quien atiende: el resto lo ve en la agenda.
   */
  async turno(evento: EventoDeReserva, r: Reserva, recursoNombre: string, o: { hizo?: string | null; antes?: { inicio: Date; fin: Date }; titulo?: string } = {}): Promise<void> {
    try {
      const e = await this.equipo(r.businessId);
      if (!e) return;
      const aviso = avisoAlNegocio({ evento, reserva: r, recursoNombre, subrubros: e.reservado ? ['psico'] : [], antes: o.antes, titulo: o.titulo });
      const html = `<p>${escaparHtml(aviso.body)}</p>${this.boton(`${e.panel}?vista=agenda`, 'Ver la agenda')}${this.pie}`;
      const para = new Set<string>();
      // Uno que entra ya confirmado no pide nada: tiene su propio interruptor.
      const alDueno = evento === 'reserva_nueva' && r.estado !== 'PENDIENTE' ? e.avisos.duenoConfirmados : e.avisos.duenoTurnos;
      if (!o.hizo && alDueno) for (const d of e.duenos) para.add(d.email);
      if (e.avisos.equipoTurnos) {
        const duenos = new Set(e.duenos.map((d) => d.memberId));
        for (const p of e.personas) {
          if (p.recursoId !== r.recursoId || p.memberId === o.hizo) continue;
          // El dueño que atiende: lo de afuera ya le llega (o lo apagó) como dueño.
          if (!o.hizo && duenos.has(p.memberId)) continue;
          para.add(p.email);
        }
      }
      await Promise.all([...para].map((email) => this.mandar(r.businessId, email, aviso.title, html)));
    } catch (e) {
      this.logger.warn(`No se pudo avisar por correo el turno ${r.id}: ${describeError(e)}`);
    }
  }

  /** Turnos del sitio que siguen esperando que alguien los confirme: un correo con todos, a cada uno los que puede ver. */
  async sinConfirmar(businessId: string, turnos: TurnoConAgenda[]): Promise<void> {
    try {
      const e = await this.equipo(businessId);
      if (!e) return;
      const enviar = async (email: string, lista: TurnoConAgenda[], conAgenda: boolean) => {
        if (!lista.length) return;
        const filas = lista.slice(0, MAX_FILAS).map((t) => {
          const { fecha, minutos } = fechaYMinutos(t.inicio);
          return this.fila(`${fechaCorta(fecha)} ${hhmm(minutos)}`, [...this.quienYQue(e, t), conAgenda ? t.recurso.nombre : '']);
        }).join('');
        const html = `<p>${lista.length === 1 ? 'Quien lo sacó está esperando' : 'Quienes los sacaron están esperando'} tu respuesta.</p>${this.tabla(filas)}` +
          (lista.length > MAX_FILAS ? `<p>Y ${lista.length - MAX_FILAS} más en la agenda.</p>` : '') +
          this.boton(`${e.panel}?vista=agenda`, lista.length === 1 ? 'Confirmarlo en la agenda' : 'Confirmarlos en la agenda') + this.pie;
        await this.mandar(businessId, email, lista.length === 1 ? 'Un turno sigue sin confirmar' : `${lista.length} turnos siguen sin confirmar`, html);
      };
      const duenos = new Set(e.duenos.map((d) => d.memberId));
      const varias = new Set(turnos.map((t) => t.recursoId)).size > 1;
      await Promise.all([
        ...(e.avisos.duenoTurnos ? e.duenos.map((d) => enviar(d.email, turnos, varias)) : []),
        ...(e.avisos.equipoTurnos ? e.personas.filter((p) => !duenos.has(p.memberId) && p.recursoId).map((p) => enviar(p.email, turnos.filter((t) => t.recursoId === p.recursoId), false)) : []),
      ]);
    } catch (e) {
      this.logger.warn(`No se pudo avisar que hay turnos sin confirmar (negocio ${businessId}): ${describeError(e)}`);
    }
  }

  /** Alguien pagó la seña con Mercado Pago. */
  async senaPagada(r: Reserva, monto: number): Promise<void> {
    try {
      const e = await this.equipo(r.businessId);
      if (!e || !(r.estado === 'PENDIENTE' ? e.avisos.duenoTurnos : e.avisos.duenoConfirmados)) return;
      const quien = e.reservado ? '' : ` de ${r.clienteNombre.replace(/\s+/g, ' ').trim()}`;
      const { fecha, minutos } = fechaYMinutos(r.inicio);
      const html = `<p>Entró la seña${escaparHtml(quien)}: <strong>${fmtPesos(monto)}</strong>, con Mercado Pago. Es para el turno del ${fechaCorta(fecha)} a las ${hhmm(minutos)}.</p>` +
        (r.estado === 'PENDIENTE' ? '<p>El turno todavía espera que lo confirmes.</p>' : '') +
        this.boton(`${e.panel}?vista=agenda`, 'Ver la agenda') + this.pie;
      await Promise.all(e.duenos.map((d) => this.mandar(r.businessId, d.email, `Te pagaron una seña${quien}`, html)));
    } catch (e) {
      this.logger.warn(`No se pudo avisar la seña del turno ${r.id}: ${describeError(e)}`);
    }
  }

  // ─── La plata del equipo ───────────────────────────────────────────────────

  /** Un guardado de la config trajo pagos nuevos: a cada persona, el suyo. */
  async pagosRegistrados(businessId: string, antes: unknown, despues: unknown, hizo: string): Promise<void> {
    const nuevos = pagosNuevos(antes, despues);
    if (!nuevos.length) return;
    await this.aLaPersona(businessId, hizo, nuevos.map((p) => ({
      personaId: p.personaId,
      asunto: (negocio, datos) => (alquila(datos, p.personaId) ? `${negocio} registró tu alquiler` : `${negocio} registró tu pago`),
      cuerpo: (negocio, datos) => alquila(datos, p.personaId)
        ? `<p><strong>${escaparHtml(negocio)}</strong> registró que le pagaste <strong>${fmtPesos(p.monto)}</strong> de alquiler. Estás al día hasta el ${fechaCorta(p.hasta)}.</p>`
        : `<p><strong>${escaparHtml(negocio)}</strong> registró que te pagó <strong>${fmtPesos(p.monto)}</strong>. Cubre lo que hiciste hasta el ${fechaCorta(p.hasta)}.</p>` +
          (p.adelantos ? '<p>Ya tiene descontado lo que te habían adelantado.</p>' : ''),
    })));
  }

  async adelanto(businessId: string, personaId: string, monto: number, fecha: string, hizo: string): Promise<void> {
    await this.aLaPersona(businessId, hizo, [{
      personaId,
      asunto: (negocio) => `${negocio} anotó un adelanto`,
      cuerpo: (negocio) => `<p><strong>${escaparHtml(negocio)}</strong> anotó que te adelantó <strong>${fmtPesos(monto)}</strong> el ${fechaCorta(fecha)}. Se descuenta de tu próximo pago.</p>`,
    }]);
  }

  private async aLaPersona(businessId: string, hizo: string, avisos: { personaId: string; asunto: (negocio: string, datos: unknown) => string; cuerpo: (negocio: string, datos: unknown) => string }[]): Promise<void> {
    try {
      const e = await this.equipo(businessId);
      if (!e?.avisos.equipoPagos) return;
      await Promise.all(avisos.map(async (a) => {
        const p = e.personas.find((x) => x.personaId === a.personaId);
        if (!p || p.memberId === hizo) return;
        const html = `${a.cuerpo(e.nombre, e.datos)}<p>Si no es así, hablalo con el negocio.</p>${p.veGanancias ? this.boton(`${e.panel}?vista=ganancias`, 'Ver mis ganancias') : ''}`;
        await this.mandar(businessId, p.email, a.asunto(e.nombre, e.datos), html);
      }));
    } catch (e) {
      this.logger.warn(`No se pudo avisar la plata del equipo (negocio ${businessId}): ${describeError(e)}`);
    }
  }

  // ─── A la mañana y los lunes ───────────────────────────────────────────────

  /** Los negocios con turnos en esas fechas. Uno sin movimiento no recibe nada: un correo vacío se aprende a ignorar. */
  private async conTurnos(desde: string, hasta: string, estados: readonly Reserva['estado'][]): Promise<string[]> {
    const filas = await this.prisma.reserva.findMany({
      where: { modulo: 'TURNOS', fecha: { gte: desde, lte: hasta }, estado: { in: [...estados] } },
      select: { businessId: true }, distinct: ['businessId'],
    });
    return filas.map((f) => f.businessId);
  }

  /** Los turnos de hoy: al dueño todos y a cada persona los suyos. */
  async delDia(ahora = new Date()): Promise<{ enviados: number }> {
    const hoy = fechaYMinutos(ahora).fecha;
    let enviados = 0;
    for (const businessId of await this.conTurnos(hoy, hoy, OCUPAN)) {
      try {
        const e = await this.equipo(businessId);
        if (!e || (!e.avisos.duenoDia && !e.avisos.equipoDia)) continue;
        const turnos = await this.prisma.reserva.findMany({
          where: { businessId, modulo: 'TURNOS', fecha: hoy, estado: { in: [...OCUPAN] } },
          include: { recurso: { select: { nombre: true } } }, orderBy: { inicio: 'asc' },
        });
        const enviar = async (email: string, lista: typeof turnos, conAgenda: boolean) => {
          if (!lista.length) return;
          const pendientes = lista.filter((t) => t.estado === 'PENDIENTE').length;
          const filas = lista.slice(0, MAX_FILAS).map((t) =>
            this.fila(hhmm(fechaYMinutos(t.inicio).minutos), [...this.quienYQue(e, t), conAgenda ? t.recurso.nombre : '', t.estado === 'PENDIENTE' ? 'por confirmar' : ''])).join('');
          const html = (pendientes ? `<p>${cuantos(pendientes, 'todavía está', 'todavía están')} por confirmar.</p>` : '') +
            this.tabla(filas) +
            (lista.length > MAX_FILAS ? `<p>Y ${lista.length - MAX_FILAS} más en la agenda.</p>` : '') +
            this.boton(`${e.panel}?vista=agenda`, 'Ver la agenda') + this.pie;
          await this.mandar(businessId, email, `Hoy: ${cuantos(lista.length, 'turno', 'turnos')} en ${e.nombre}`, html);
          enviados++;
        };
        const duenos = new Set(e.duenos.map((d) => d.memberId));
        if (e.avisos.duenoDia) for (const d of e.duenos) await enviar(d.email, turnos, new Set(turnos.map((t) => t.recursoId)).size > 1);
        if (e.avisos.equipoDia) for (const p of e.personas) if (!duenos.has(p.memberId) && p.recursoId) await enviar(p.email, turnos.filter((t) => t.recursoId === p.recursoId), false);
      } catch (err) {
        this.logger.warn(`Los turnos de hoy del negocio ${businessId}: no salieron — ${describeError(err)}`);
      }
    }
    return { enviados };
  }

  /** La semana que terminó (lunes a domingo). Se llama los lunes. */
  async deLaSemana(ahora = new Date()): Promise<{ enviados: number }> {
    const hoy = fechaYMinutos(ahora).fecha;
    const lunes = sumarDias(hoy, -((diaDeSemana(hoy) + 6) % 7));
    const [desde, hasta] = [sumarDias(lunes, -7), sumarDias(lunes, -1)];
    let enviados = 0;
    for (const businessId of await this.conTurnos(desde, hasta, ['COMPLETADA', 'AUSENTE', 'CANCELADA'])) {
      try {
        const e = await this.equipo(businessId);
        if (!e || (!e.avisos.duenoSemana && !e.avisos.equipoSemana)) continue;
        const turnos = await this.prisma.reserva.findMany({
          where: { businessId, modulo: 'TURNOS', fecha: { gte: desde, lte: hasta }, estado: { in: ['COMPLETADA', 'AUSENTE', 'CANCELADA'] } },
          select: { estado: true, precio: true, recursoId: true, recurso: { select: { nombre: true } } },
        });
        const cuenta = (l: typeof turnos) => {
          const hechos = l.filter((t) => t.estado === 'COMPLETADA');
          return { hechos: hechos.length, plata: hechos.reduce((s, t) => s + Number(t.precio), 0), ausentes: l.filter((t) => t.estado === 'AUSENTE').length, cancelados: l.filter((t) => t.estado === 'CANCELADA').length };
        };
        const resumen = (c: ReturnType<typeof cuenta>, conPlata: boolean) =>
          `<p><strong>${cuantos(c.hechos, 'turno atendido', 'turnos atendidos')}</strong>${conPlata ? ` por <strong>${fmtPesos(c.plata)}</strong>` : ''}.<br>` +
          `${cuantos(c.ausentes, 'persona no vino', 'personas no vinieron')} y ${cuantos(c.cancelados, 'turno se canceló', 'turnos se cancelaron')}.</p>`;
        const asunto = `Tu semana en ${e.nombre}: del ${fechaCorta(desde)} al ${fechaCorta(hasta)}`;
        const duenos = new Set(e.duenos.map((d) => d.memberId));
        if (e.avisos.duenoSemana) {
          const porAgenda = [...new Map(turnos.map((t) => [t.recursoId, t.recurso.nombre])).entries()].map(([id, nombre]) => ({ nombre, ...cuenta(turnos.filter((t) => t.recursoId === id)) })).sort((a, b) => b.plata - a.plata);
          const tabla = porAgenda.length > 1
            ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${porAgenda.map((a) => `<tr><td style="padding:6px 18px 6px 0;">${escaparHtml(a.nombre)}</td><td style="padding:6px 18px 6px 0;">${cuantos(a.hechos, 'turno', 'turnos')}</td><td style="padding:6px 0; text-align:right;">${fmtPesos(a.plata)}</td></tr>`).join('')}</table>`
            : '';
          for (const d of e.duenos) {
            await this.mandar(businessId, d.email, asunto, resumen(cuenta(turnos), true) + tabla + this.boton(`${e.panel}?vista=ganancias`, 'Ver las métricas') + this.pie);
            enviados++;
          }
        }
        if (e.avisos.equipoSemana) {
          for (const p of e.personas) {
            const suyos = p.recursoId ? turnos.filter((t) => t.recursoId === p.recursoId) : [];
            if (duenos.has(p.memberId) || !suyos.length) continue;
            await this.mandar(businessId, p.email, asunto, resumen(cuenta(suyos), p.veGanancias) + this.boton(p.veGanancias ? `${e.panel}?vista=ganancias` : e.panel, p.veGanancias ? 'Ver mis ganancias' : 'Abrir mi panel') + this.pie);
            enviados++;
          }
        }
      } catch (err) {
        this.logger.warn(`La semana del negocio ${businessId}: no salió — ${describeError(err)}`);
      }
    }
    return { enviados };
  }
}
