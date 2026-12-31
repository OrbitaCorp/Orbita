import { Injectable, Logger, Optional } from '@nestjs/common';
import { Reserva, ReservaModulo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { escaparHtml } from '../common/utils/html';
import { fmtPesos } from '../common/utils/pesos';
import { describeError } from '../common/utils/describe-error.util';
import { whereSucursalPrincipal } from '../common/utils/sucursal-principal';
import { numeroWhatsApp } from '../whatsapp/plantillas';
import { cuandoEs, fechaYMinutos, momentoEs, sumarDias } from './dominio/tiempo';
import { dondeEs, linkGoogleCalendar, linkMapa, type Donde } from './dominio/donde-turnos';
import { avisosDe } from './dominio/avisos-turnos';
import { avisoAlNegocio, rutaDeLaReserva, type EventoDeReserva } from './avisos-al-negocio';
import { ROLES_PROPIETARIO } from '../notifications/notification-events';
import { TurnosAvisosService } from './turnos-avisos.service';
import { mostradorDe } from './dominio/mostrador-turnos';
import { tieneAvanzadoDeTurnos } from '../subscriptions/limites-turnos';

/**
 * Lo máximo que una reserva hecha desde el sitio espera al aviso del negocio
 * antes de contestarle a quien reservó. Se espera adentro del pedido porque en
 * producción lo que queda después de responder casi no tiene CPU (Cloud Run con
 * --cpu-throttling, apps/api/DEPLOYMENT.md); con tope, para que un Expo lento
 * no demore la reserva. Lo normal es menos de medio segundo.
 */
const ESPERA_DEL_AVISO_MS = 2500;
/** Los correos de después del turno, por negocio y por día. */
const MAX_DESPUES_DEL_TURNO = 300;

// Los avisos por email de una reserva: confirmada, pendiente, cancelada,
// reprogramada, el lugar que se liberó para alguien de la lista de espera y el
// recordatorio de antes (lo manda ReservasRecordatoriosService).
// Nunca tiran: un mail que no sale se registra y la reserva sigue. Sin email
// del cliente no hay nada que mandar (el teléfono queda para WhatsApp manual
// desde el panel).
//
// El enlace personal lleva al sitio del negocio, a la ruta de "mi reserva" de
// su módulo. Esa ruta la sirve el frontend de cada módulo (ver README.md).
export const RUTA_MI_RESERVA: Record<ReservaModulo, string> = {
  TURNOS: '/mi-turno',
  ALQUILERES: '/mi-reserva',
  GIMNASIO: '/mi-clase',
};

const QUE: Record<ReservaModulo, string> = { TURNOS: 'turno', ALQUILERES: 'reserva', GIMNASIO: 'lugar' };
/** El texto del enlace personal: Gimnasio no se reprograma desde el sitio (para cambiar de clase se cancela y se reserva otra). */
const QUE_SE_PUEDE: Record<ReservaModulo, string> = { TURNOS: 'Ver, cancelar o reprogramar', ALQUILERES: 'Ver, cancelar o reprogramar', GIMNASIO: 'Ver o cancelar tu lugar' };
/** "confirmado" o "confirmada", según lo que se reservó: "tu reserva está confirmada", "tu turno está confirmado". */
const FEMENINO: Record<ReservaModulo, boolean> = { TURNOS: false, ALQUILERES: true, GIMNASIO: false };
const concordar = (modulo: ReservaModulo, masculino: string) => (FEMENINO[modulo] ? `${masculino.slice(0, -1)}a` : masculino);

/**
 * Subrubros de Turnos en los que el email no dice qué servicio es: tener turno
 * ya dice algo de la persona (alcance de Turnos en salud, decisión del 15/11:
 * en psicología, ni el nombre del servicio). Va el profesional, el día y el lugar. El
 * WhatsApp de "te toca volver" tampoco lo dice (ReservasAvanzadoService.negocio).
 */
export const SERVICIO_RESERVADO: ReadonlySet<string> = new Set(['psico']);

/**
 * Lo que escribió quien reservó (su nombre) va en el email con el nombre del negocio como remitente: que no se pueda
 * volver un enlace. Un espacio de ancho cero después de cada punto, arroba o "//" entre letras no se ve, pero corta lo
 * que los clientes de correo convierten solos en links ("www.algo.com", "algo.com/x", "a@b.com"). Así el sitio no
 * sirve para mandar enlaces a nombre de un negocio (auditoría de seguridad de Gimnasio, 29/11).
 */
export function sinEnlaces(texto: string): string {
  return texto.replace(/([.@:/])(?=[\p{L}\p{N}/])/gu, '$1\u200B');
}

interface Negocio {
  id: string; name: string; subdomain: string; industry: string; subrubros: string[];
  /** De la config del módulo de la reserva: si la seña se devuelve al cancelar a tiempo y hasta cuántas horas antes. */
  config: { senaReembolsable: boolean; cancelacionHastaHoras: number; senaOnline?: boolean } | null
  /** Turnos: dónde es (donde-turnos.ts). null si no se sabe, y en los otros módulos. */
  donde: Donde | null
}

@Injectable()
export class ReservasAvisosService {
  private readonly logger = new Logger(ReservasAvisosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    // El aviso al negocio (alNegocio). Opcional para los tests que arman el service a mano.
    @Optional() private readonly notificaciones?: NotificationsService,
    // Los correos al dueño y al equipo de Turnos, y qué agenda ve cada uno. Opcional por lo mismo.
    @Optional() private readonly turnos?: TurnosAvisosService,
  ) {}

  /**
   * Al negocio: alguien reservó, canceló o cambió el horario desde el sitio
   * (avisos-al-negocio.ts). Va al celular del dueño y del equipo según la
   * configuración de avisos, y por correo a los dueños: en Turnos con sus
   * propias reglas (TurnosAvisosService) y en Alquileres siempre
   * (correoDeAlquileres). Nunca tira, y espera como mucho ESPERA_DEL_AVISO_MS.
   */
  async alNegocio(evento: EventoDeReserva | 'sena_pagada', r: Reserva, recursoNombre: string, antes?: { inicio: Date; fin: Date }): Promise<void> {
    const turnos = r.modulo === 'TURNOS' ? this.turnos : undefined;
    await this.conTope(r, evento, [
      async () => {
        if (!this.notificaciones) return;
        const [negocio, salvo] = await Promise.all([
          this.prisma.business.findUnique({ where: { id: r.businessId }, select: { subrubros: true } }),
          turnos?.sinEsaAgenda(r.businessId, r.recursoId),
        ]);
        const aviso = avisoAlNegocio({ evento, reserva: r, recursoNombre, subrubros: negocio?.subrubros ?? [], antes });
        await this.notificaciones.dispatch(evento === 'sena_pagada' ? 'reserva_nueva' : evento, r.businessId, salvo?.length ? { ...aviso, celular: { ...aviso.celular, salvo } } : aviso);
      },
      async () => { if (evento !== 'sena_pagada') await turnos?.turno(evento, r, recursoNombre, { antes }); },
      async () => { if (r.modulo === 'ALQUILERES') await this.correoDeAlquileres(evento, r, recursoNombre, antes); },
    ]);
  }

  /**
   * Alquileres: el correo al dueño. Es la única forma de que se entere sin tener el panel abierto (la app de celular es
   * solo del equipo de Órbita desde el 22/12), y una reserva sin seña se libera sola a las 48 horas. Lleva lo que hace
   * falta para actuar: quién es, cómo escribirle, la plata, el plazo y el enlace a esa reserva en el panel.
   */
  private async correoDeAlquileres(evento: EventoDeReserva | 'sena_pagada', r: Reserva, recursoNombre: string, antes?: { inicio: Date; fin: Date }): Promise<void> {
    const [negocio, duenos] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: r.businessId }, select: { subdomain: true, isActive: true, deletedAt: true, isDemo: true } }),
      this.prisma.member.findMany({ where: { businessId: r.businessId, status: 'ACTIVE', role: { name: { in: ROLES_PROPIETARIO } } }, select: { email: true } }),
    ]);
    if (!negocio || !negocio.isActive || negocio.deletedAt || negocio.isDemo) return;
    const aviso = avisoAlNegocio({ evento, reserva: r, recursoNombre, subrubros: [], antes });
    const total = Number(r.precio);
    const sena = Number(r.sena);
    const pagado = Number(r.pagado);
    const contacto = [r.clienteTelefono, r.clienteEmail].filter((x): x is string => !!x).map((x) => escaparHtml(sinEnlaces(x))).join(' · ');
    const plata = total <= 0 ? '' : [`Total: ${fmtPesos(total)}`, ...(sena > 0 ? [`seña: ${fmtPesos(sena)}`] : []), ...(pagado > 0 ? [`ya pagó: ${fmtPesos(pagado)}`] : [])].join(' · ');
    const plazo = r.estado === 'PENDIENTE' && r.retenidaHasta && pagado <= 0
      ? `<p>Si no registrás la seña antes del <strong>${escaparHtml(momentoEs(r.retenidaHasta))}</strong>, se libera sola.</p>` : '';
    const enlace = `https://${negocio.subdomain}.orbita.site${rutaDeLaReserva('ALQUILERES', r.fecha)}&reserva=${encodeURIComponent(r.id)}`;
    const html = `<p>${escaparHtml(aviso.body)}</p>` +
      `<p><strong>${this.nombre(r)}</strong>${contacto ? `<br>${contacto}` : ''}</p>` +
      (plata ? `<p>${plata}</p>` : '') + plazo +
      `<p><a href="${escaparHtml(enlace)}">Ver la reserva en el panel</a></p>`;
    // Cada correo por su cuenta: si uno falla, los demás salen igual.
    await Promise.all(duenos.map(async ({ email }) => {
      try {
        await this.mail.sendCustomEmail(email, sinEnlaces(aviso.title), html, { businessId: r.businessId });
      } catch (e) {
        this.logger.warn(`No se pudo mandar al negocio el correo de la reserva ${r.id}: ${describeError(e)}`);
      }
    }));
  }

  /**
   * Alguien del negocio cargó, canceló o movió un turno: se le avisa a quien atiende esa agenda, si no fue la misma
   * persona. Solo Turnos, y solo de lo que todavía no pasó. Nunca tira; espera lo mismo que alNegocio.
   */
  async alEquipo(evento: EventoDeReserva, r: Reserva, recursoNombre: string, hizo: string | null, o: { antes?: { inicio: Date; fin: Date }; titulo?: string } = {}): Promise<void> {
    const turnos = this.turnos;
    if (!turnos || !hizo || r.modulo !== 'TURNOS' || r.inicio <= new Date()) return;
    await this.conTope(r, evento, [
      async () => {
        if (!this.notificaciones) return;
        const [negocio, persona] = await Promise.all([
          this.prisma.business.findUnique({ where: { id: r.businessId }, select: { subrubros: true } }),
          turnos.deLaAgenda(r.businessId, r.recursoId, hizo),
        ]);
        if (!persona) return;
        const aviso = avisoAlNegocio({ evento, reserva: r, recursoNombre, subrubros: negocio?.subrubros ?? [], antes: o.antes, titulo: o.titulo });
        await this.notificaciones.dispatch(evento, r.businessId, { ...aviso, celular: { ...aviso.celular, solo: [persona] } });
      },
      () => turnos.turno(evento, r, recursoNombre, { hizo, ...o }),
    ]);
  }

  /** Los avisos juntos, cada uno por su cuenta (si uno falla, los otros salen) y con ESPERA_DEL_AVISO_MS como mucho. */
  private async conTope(r: Reserva, evento: string, avisos: (() => Promise<void>)[]): Promise<void> {
    const envio = Promise.all(avisos.map(async (a) => {
      try { await a(); } catch (e) { this.logger.warn(`No se pudo avisar al negocio la reserva ${r.id} (${evento}): ${describeError(e)}`); }
    }));
    let tope: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([envio, new Promise<void>((listo) => { tope = setTimeout(listo, ESPERA_DEL_AVISO_MS); })]);
    clearTimeout(tope);
  }

  urlMiReserva(negocio: Negocio, modulo: ReservaModulo, token: string): string {
    return `https://${negocio.subdomain}.orbita.site${RUTA_MI_RESERVA[modulo]}/${token}`;
  }

  /** "lunes 10 de noviembre de 09:30 a 10:00" */
  static cuando(r: Pick<Reserva, 'inicio' | 'fin'>): string {
    return cuandoEs(r);
  }

  private async negocio(r: Pick<Reserva, 'businessId' | 'modulo'> & Partial<Pick<Reserva, 'notas'>>): Promise<Negocio | null> {
    const [b, config, donde] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: r.businessId }, select: { id: true, name: true, subdomain: true, industry: true, subrubros: true } }),
      this.prisma.reservaConfig.findUnique({ where: { businessId_modulo: { businessId: r.businessId, modulo: r.modulo } }, select: { senaReembolsable: true, cancelacionHastaHoras: true, senaOnline: true } }),
      r.modulo === 'TURNOS' ? this.donde(r) : null,
    ]);
    return b ? { ...b, subrubros: b.subrubros ?? [], config, donde } : null;
  }

  /** Dónde es el turno. Si no se puede leer, el correo sale igual, sin la dirección. */
  async donde(r: Pick<Reserva, 'businessId'> & Partial<Pick<Reserva, 'notas'>>): Promise<Donde | null> {
    try {
      const [b, sucursal] = await Promise.all([
        this.prisma.business.findUnique({ where: { id: r.businessId }, select: { operatesPhysical: true } }),
        this.prisma.branch.findFirst({ where: whereSucursalPrincipal(r.businessId), select: { address: true } }),
      ]);
      return b ? dondeEs({ ...b, direccion: sucursal?.address }, r.notas) : null;
    } catch (e) {
      this.logger.warn(`No se pudo leer dónde atiende el negocio ${r.businessId}: ${describeError(e)}`);
      return null;
    }
  }

  /** Turnos: la dirección con el mapa, y el link para guardarlo en el calendario. */
  private comoLlegar(r: Reserva, recursoNombre: string, n: Negocio): string {
    if (r.modulo !== 'TURNOS') return '';
    const reservado = n.subrubros.some((s) => SERVICIO_RESERVADO.has(s));
    const servicio = r.servicio && typeof r.servicio === 'object' ? (r.servicio as { nombre?: string }).nombre : undefined;
    const calendario = linkGoogleCalendar({
      titulo: `${reservado || !servicio ? 'Turno' : servicio} en ${n.name}`, inicio: r.inicio, fin: r.fin,
      ...(n.donde?.tipo === 'local' ? { lugar: n.donde.direccion } : {}),
      detalle: [recursoNombre ? `Con ${recursoNombre}` : '', `Código ${r.codigo}`].filter(Boolean).join('. '),
    });
    const donde = !n.donde ? '' : n.donde.tipo === 'domicilio' ? '<p>Es a domicilio, en la dirección que nos pasaste.</p>'
      : `<p>${escaparHtml(n.donde.direccion)}<br><a href="${escaparHtml(linkMapa(n.donde.direccion))}">Cómo llegar</a></p>`;
    return `${donde}<p><a href="${escaparHtml(calendario)}">Agregar a Google Calendar</a></p>`;
  }

  /** Qué se reservó: el servicio con quién atiende, o solo quién atiende donde el servicio no se nombra. */
  private queEs(r: Reserva, recursoNombre: string, n: Negocio): string {
    const servicio = r.servicio && typeof r.servicio === 'object' ? (r.servicio as { nombre?: string }).nombre : undefined;
    const reservado = r.modulo === 'TURNOS' && n.subrubros.some((s) => SERVICIO_RESERVADO.has(s));
    if (reservado) return recursoNombre ? `Turno con ${recursoNombre}` : 'Tu turno';
    return servicio ? `${servicio} con ${recursoNombre}` : recursoNombre;
  }

  /** El total y la seña: si ya se pagó o falta, y si se devuelve al cancelar a tiempo (lo que dice la config). */
  private plata(r: Reserva, n: Negocio): string {
    const total = Number(r.precio);
    const sena = Number(r.sena);
    if (total <= 0) return '';
    if (sena <= 0) return `<p>Total: ${fmtPesos(total)}</p>`;
    const pagada = Number(r.pagado) >= sena;
    const devolucion = !n.config ? ''
      : !n.config.senaReembolsable ? ' La seña no se devuelve si cancelás.'
        : n.config.cancelacionHastaHoras > 0 ? ` Si cancelás hasta ${n.config.cancelacionHastaHoras} ${n.config.cancelacionHastaHoras === 1 ? 'hora' : 'horas'} antes, la seña se devuelve.`
          : ' Si cancelás, la seña se devuelve.';
    return `<p>Total: ${fmtPesos(total)} · Seña: ${fmtPesos(sena)} (${pagada ? 'pagada' : n.config?.senaOnline ? 'a pagar: la pagás con Mercado Pago desde el link de tu reserva' : 'a pagar: la coordinás con el negocio'}).${devolucion}</p>`;
  }

  private async mandar(r: Reserva, asunto: (n: Negocio) => string, cuerpo: (n: Negocio, link: string) => string): Promise<void> {
    if (!r.clienteEmail) return;
    try {
      const negocio = await this.negocio(r);
      if (!negocio) return;
      const link = this.urlMiReserva(negocio, r.modulo, r.tokenAcceso);
      await this.mail.sendCustomEmail(r.clienteEmail, asunto(negocio), cuerpo(negocio, link), { businessId: r.businessId, customerId: r.clienteId ?? undefined });
    } catch (e) {
      this.logger.error(`No se pudo avisar por email la reserva ${r.id}: ${describeError(e)}`);
    }
  }

  private pie(link: string, codigo: string, modulo: ReservaModulo): string {
    return `<p>Tu código es <strong>${escaparHtml(codigo)}</strong>.</p>` +
      `<p><a href="${escaparHtml(link)}">${QUE_SE_PUEDE[modulo]}</a></p>`;
  }

  /** El nombre de quien reservó, listo para el HTML del email: escapado y sin nada que se vuelva un enlace. */
  private nombre(r: Reserva): string {
    return escaparHtml(sinEnlaces(r.clienteNombre));
  }

  async confirmada(r: Reserva, recursoNombre: string): Promise<void> {
    const que = QUE[r.modulo];
    await this.mandar(r,
      (n) => `Tu ${que} en ${n.name} está ${concordar(r.modulo, 'confirmado')}`,
      (n, link) =>
        `<p>Hola ${this.nombre(r)}, te esperamos en <strong>${escaparHtml(n.name)}</strong>.</p>` +
        `<p><strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong><br>${escaparHtml(ReservasAvisosService.cuando(r))}</p>` +
        this.comoLlegar(r, recursoNombre, n) +
        this.plata(r, n) +
        this.pie(link, r.codigo, r.modulo),
    );
  }

  async pendiente(r: Reserva, recursoNombre: string): Promise<void> {
    await this.mandar(r,
      (n) => `Recibimos tu pedido en ${n.name}`,
      (n, link) =>
        `<p>Hola ${this.nombre(r)}, <strong>${escaparHtml(n.name)}</strong> tiene que confirmar tu ${QUE[r.modulo]}. Te avisamos por acá.</p>` +
        `<p><strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong><br>${escaparHtml(ReservasAvisosService.cuando(r))}</p>` +
        this.plata(r, n) +
        // En Alquileres pagar la seña online confirma sola (reservas-sena.service.ts).
        (r.modulo === 'ALQUILERES' && n.config?.senaOnline && Number(r.sena) > Number(r.pagado) ? '<p>Al pagarla con Mercado Pago, queda confirmada en el momento.</p>' : '') +
        (r.retenidaHasta ? `<p>Te guardamos el lugar hasta el <strong>${escaparHtml(momentoEs(r.retenidaHasta))}</strong>. Si para entonces no llegó la seña, se libera.</p>` : '') +
        this.pie(link, r.codigo, r.modulo),
    );
  }

  /** Falta un día para que venza el plazo de la seña y no entró ningún pago (ReservasMantenimientoService). */
  async faltaLaSena(r: Reserva, recursoNombre: string): Promise<void> {
    if (!r.retenidaHasta) return;
    const hasta = momentoEs(r.retenidaHasta);
    await this.mandar(r,
      (n) => `Falta la seña de tu ${QUE[r.modulo]} en ${n.name}`,
      (n, link) =>
        `<p>Hola ${this.nombre(r)}, <strong>${escaparHtml(n.name)}</strong> todavía no registró la seña de tu ${QUE[r.modulo]}.</p>` +
        `<p><strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong><br>${escaparHtml(ReservasAvisosService.cuando(r))}</p>` +
        this.plata(r, n) +
        `<p>Te guardamos el lugar hasta el <strong>${escaparHtml(hasta)}</strong>. Después se libera. En el enlace de tu reserva está cómo pagarla; si ya la pagaste, avisale al negocio.</p>` +
        this.pie(link, r.codigo, r.modulo),
    );
  }

  /** Turnos: pasó un rato desde que reservó y la seña no entró (TurnosPendientesService). El turno no se libera solo. */
  async faltaLaSenaDelTurno(r: Reserva, recursoNombre: string): Promise<void> {
    await this.mandar(r,
      (n) => `Falta la seña de tu turno en ${n.name}`,
      (n, link) =>
        `<p>Hola ${this.nombre(r)}, <strong>${escaparHtml(n.name)}</strong> todavía no registró la seña de tu turno.</p>` +
        `<p><strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong><br>${escaparHtml(ReservasAvisosService.cuando(r))}</p>` +
        this.plata(r, n) +
        '<p>Si ya la pagaste, avisale al negocio.</p>' +
        this.pie(link, r.codigo, r.modulo),
    );
  }

  /** Turnos: falta poco y el negocio no lo confirmó (TurnosPendientesService). No se cancela: que se comunique antes de ir. */
  async nadieConfirmo(r: Reserva, recursoNombre: string): Promise<void> {
    if (!r.clienteEmail) return;
    let whatsapp: string | null = null;
    try {
      const c = await this.prisma.businessConfig.findUnique({ where: { businessId: r.businessId }, select: { whatsapp: true } });
      whatsapp = numeroWhatsApp(c?.whatsapp);
    } catch (e) {
      this.logger.warn(`No se pudo leer el WhatsApp del negocio ${r.businessId}: ${describeError(e)}`);
    }
    await this.mandar(r,
      (n) => `Tu turno en ${n.name} sigue sin confirmar`,
      (n, link) =>
        `<p>Hola ${this.nombre(r)}, <strong>${escaparHtml(n.name)}</strong> todavía no confirmó tu turno. Antes de ir, comunicate para saber si te esperan.</p>` +
        `<p><strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong><br>${escaparHtml(ReservasAvisosService.cuando(r))}</p>` +
        (whatsapp ? `<p><a href="https://wa.me/${whatsapp}">Escribirle por WhatsApp</a></p>` : '') +
        this.pie(link, r.codigo, r.modulo),
    );
  }

  async cancelada(r: Reserva, recursoNombre: string, sena: 'DEVUELTA' | 'PERDIDA' | 'SIN_SENA'): Promise<void> {
    // Nadie la canceló: venció el plazo de la seña.
    if (r.canceladaPor === 'SISTEMA') {
      await this.mandar(r,
        (n) => `Se liberó tu ${QUE[r.modulo]} en ${n.name}`,
        (n) =>
          `<p>Hola ${this.nombre(r)}, no nos llegó la seña a tiempo y el lugar se liberó: ` +
          `<strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong>, ${escaparHtml(ReservasAvisosService.cuando(r))}.</p>` +
          `<p>Si todavía te interesa, podés reservar de nuevo en el sitio. Si ya habías pagado, comunicate con <strong>${escaparHtml(n.name)}</strong>.</p>`,
      );
      return;
    }
    const porElNegocio = r.canceladaPor === 'NEGOCIO';
    await this.mandar(r,
      (n) => `Tu ${QUE[r.modulo]} en ${n.name} fue ${concordar(r.modulo, 'cancelado')}`,
      (n) =>
        `<p>Hola ${this.nombre(r)}, ${porElNegocio ? `<strong>${escaparHtml(n.name)}</strong> canceló` : 'cancelaste'} tu ${QUE[r.modulo]}: ` +
        `<strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong>, ${escaparHtml(ReservasAvisosService.cuando(r))}.</p>` +
        // El motivo va solo si lo escribió el negocio: el de quien cancela desde su enlace es texto de cualquiera, y con
        // un email ajeno el sitio servía para mandarle un mensaje a otra persona en nombre del negocio.
        (porElNegocio && r.motivoCancelacion ? `<p>${escaparHtml(r.motivoCancelacion)}</p>` : '') +
        (sena === 'DEVUELTA' ? `<p>Lo que pagaste (${fmtPesos(Number(r.pagado))}) se te devuelve: el negocio se comunica con vos para hacerlo.</p>` : '') +
        (sena === 'PERDIDA' ? `<p>Por las reglas del negocio, la seña no se devuelve.</p>` : ''),
    );
  }

  async reprogramada(r: Reserva, recursoNombre: string, antes: { inicio: Date; fin: Date }): Promise<void> {
    await this.mandar(r,
      (n) => `Tu ${QUE[r.modulo]} en ${n.name} cambió de horario`,
      (n, link) =>
        `<p>Hola ${this.nombre(r)}, tu ${QUE[r.modulo]} en <strong>${escaparHtml(n.name)}</strong> pasó de ` +
        `${escaparHtml(ReservasAvisosService.cuando(antes))} a <strong>${escaparHtml(ReservasAvisosService.cuando(r))}</strong>.</p>` +
        `<p>${escaparHtml(this.queEs(r, recursoNombre, n))}</p>` +
        (r.estado === 'CONFIRMADA' ? this.comoLlegar(r, recursoNombre, n) : '') +
        this.pie(link, r.codigo, r.modulo),
    );
  }

  /** Turnos: el negocio le cambió el servicio. Va lo que quedó: cuánto dura y cuánto sale. */
  async cambioElServicio(r: Reserva, recursoNombre: string): Promise<void> {
    await this.mandar(r,
      (n) => `Cambió tu turno en ${n.name}`,
      (n, link) =>
        `<p>Hola ${this.nombre(r)}, <strong>${escaparHtml(n.name)}</strong> cambió el servicio de tu turno. Quedó así:</p>` +
        `<p><strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong><br>${escaparHtml(ReservasAvisosService.cuando(r))}</p>` +
        this.plata(r, n) +
        (r.estado === 'CONFIRMADA' ? this.comoLlegar(r, recursoNombre, n) : '') +
        this.pie(link, r.codigo, r.modulo),
    );
  }

  /**
   * Lo que dice el recordatorio, para mandarlo por otro lado (WhatsApp): el negocio, qué y cuándo (con el mismo
   * cuidado que el email: en psicología no se nombra el servicio) y el subdominio del enlace. null sin negocio.
   */
  async datosDelRecordatorio(r: Reserva, recursoNombre: string): Promise<{ negocio: string; subdomain: string; queYCuando: string } | null> {
    const n = await this.negocio(r);
    if (!n) return null;
    return { negocio: n.name, subdomain: n.subdomain, queYCuando: `${this.queEs(r, recursoNombre, n)}, ${ReservasAvisosService.cuando(r)}` };
  }

  /** El recordatorio de antes de una reserva confirmada (ReservasRecordatoriosService). */
  async recordatorio(r: Reserva, recursoNombre: string): Promise<void> {
    await this.mandar(r,
      (n) => `Te esperamos: tu ${QUE[r.modulo]} en ${n.name}`,
      (n, link) =>
        `<p>Hola ${this.nombre(r)}, te recordamos tu ${QUE[r.modulo]} en <strong>${escaparHtml(n.name)}</strong>.</p>` +
        `<p><strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong><br>${escaparHtml(ReservasAvisosService.cuando(r))}</p>` +
        this.comoLlegar(r, recursoNombre, n) +
        this.plata(r, n) +
        `<p>Si no podés ir, cancelalo o cambialo desde el enlace: así el lugar le queda a otra persona.</p>` +
        this.pie(link, r.codigo, r.modulo),
    );
  }

  /** La seña que pagó con Mercado Pago ya entró: el comprobante. Al negocio le avisa TurnosAvisosService. */
  async senaRecibida(r: Reserva, recursoNombre: string, monto: number): Promise<void> {
    await Promise.all([
      this.mandar(r,
        (n) => `Recibimos tu seña en ${n.name}`,
        (n, link) =>
          `<p>Hola ${this.nombre(r)}, entró tu seña de <strong>${fmtPesos(monto)}</strong>.</p>` +
          `<p><strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong><br>${escaparHtml(ReservasAvisosService.cuando(r))}</p>` +
          (Number(r.precio) > Number(r.pagado) ? `<p>Te queda por pagar ${fmtPesos(Number(r.precio) - Number(r.pagado))} en el lugar.</p>` : '') +
          (r.estado === 'PENDIENTE' ? `<p><strong>${escaparHtml(n.name)}</strong> todavía tiene que confirmar tu ${QUE[r.modulo]}. Te avisamos por acá.</p>` : '') +
          this.pie(link, r.codigo, r.modulo),
      ),
      r.modulo === 'TURNOS' ? this.turnos?.senaPagada(r, monto) : undefined,
    ]);
  }

  // ─── Después del turno ─────────────────────────────────────────────────────

  /**
   * Al día siguiente: "gracias por venir" a quien se atendió y "te esperábamos" a quien no vino, con el link para volver
   * a reservar. Un correo por persona, según lo que dejó prendido cada negocio. Quien ya recibe ese mensaje por el
   * WhatsApp del negocio (whatsapp-turnos-auto.service.ts) no lo recibe otra vez por acá. Se llama una vez por día.
   */
  async despuesDelTurno(ahora = new Date()): Promise<{ enviados: number }> {
    const ayer = sumarDias(fechaYMinutos(ahora).fecha, -1);
    const configs = await this.prisma.reservaConfig.findMany({
      where: { modulo: 'TURNOS', activo: true, business: { isActive: true, deletedAt: null, isDemo: false } }, select: { businessId: true, datos: true },
    });
    let enviados = 0;
    for (const c of configs) {
      const avisos = avisosDe(c.datos);
      const porWhatsapp = (id: 'completado' | 'ausente') => {
        const w = (c.datos as { turnos?: { whatsappAuto?: Record<string, { activo?: unknown }> } } | null)?.turnos?.whatsappAuto;
        return w?.[id]?.activo === true;
      };
      const estados = [...(avisos.clienteGracias ? ['COMPLETADA' as const] : []), ...(avisos.clienteNoVino ? ['AUSENTE' as const] : [])];
      if (!estados.length) continue;
      try {
        const reservas = await this.prisma.reserva.findMany({
          where: { businessId: c.businessId, modulo: 'TURNOS', fecha: ayer, estado: { in: estados }, clienteEmail: { not: null } },
          include: { recurso: { select: { nombre: true } } }, orderBy: { inicio: 'asc' }, take: MAX_DESPUES_DEL_TURNO,
        });
        const yaTiene = new Set<string>();
        const m = mostradorDe(c.datos);
        const resena = m.activa && m.resena && reservas.length && (await tieneAvanzadoDeTurnos(this.prisma, c.businessId)) ? m.resena : '';
        for (const r of reservas) {
          const email = r.clienteEmail!.toLowerCase();
          if (yaTiene.has(email)) continue;
          if (r.clienteTelefono && porWhatsapp(r.estado === 'COMPLETADA' ? 'completado' : 'ausente')) continue;
          yaTiene.add(email);
          await (r.estado === 'COMPLETADA' ? this.gracias(r, resena) : this.noVino(r));
          enviados++;
        }
      } catch (e) {
        this.logger.warn(`Los correos de después del turno del negocio ${c.businessId}: no salieron — ${describeError(e)}`);
      }
    }
    return { enviados };
  }

  private volverAReservar = (n: Negocio, texto: string) => `<p><a href="https://${escaparHtml(n.subdomain)}.orbita.site">${texto}</a></p>`;

  /** `resena`: el enlace de Google del negocio, si lo cargó. Se le ofrece a todos por igual. */
  private async gracias(r: Reserva, resena = ''): Promise<void> {
    const opinar = resena ? `<p>¿Nos dejás una reseña? <a href="${escaparHtml(resena)}">Escribirla en Google</a></p>` : '';
    await this.mandar(r,
      (n) => `Gracias por venir a ${n.name}`,
      (n) => `<p>Hola ${this.nombre(r)}, gracias por venir a <strong>${escaparHtml(n.name)}</strong>.</p><p>Cuando quieras volver, elegís el día y la hora desde acá:</p>${this.volverAReservar(n, 'Sacar otro turno')}${opinar}`,
    );
  }

  private async noVino(r: Reserva): Promise<void> {
    await this.mandar(r,
      (n) => `Te esperábamos en ${n.name}`,
      (n) => `<p>Hola ${this.nombre(r)}, ayer te esperábamos en <strong>${escaparHtml(n.name)}</strong> y no pudiste venir.</p><p>Si querés, elegí otro día:</p>${this.volverAReservar(n, 'Sacar otro turno')}`,
    );
  }

  /** "Te toca volver" por correo: para quien no tiene un WhatsApp al que escribirle, o si el negocio no conectó el suyo. */
  async tocaVolver(p: { businessId: string; clienteId: string; clienteNombre: string; clienteEmail: string; servicioNombre: string }, tiempo: string): Promise<boolean> {
    const n = await this.negocio({ businessId: p.businessId, modulo: 'TURNOS' });
    if (!n) return false;
    const servicio = n.subrubros.some((s) => SERVICIO_RESERVADO.has(s)) ? '' : ` (${p.servicioNombre.toLowerCase()})`;
    return this.mail.sendCustomEmail(p.clienteEmail, `Te toca volver a ${n.name}`,
      `<p>Hola ${escaparHtml(sinEnlaces(p.clienteNombre))}, ya hace ${escaparHtml(tiempo)} de tu última visita${escaparHtml(servicio)} a <strong>${escaparHtml(n.name)}</strong>.</p>${this.volverAReservar(n, 'Elegir día y hora')}`,
      { businessId: p.businessId, customerId: p.clienteId });
  }

  /** Alguien de la lista de espera tomó el lugar que se liberó. */
  async lugarTomado(r: Reserva, recursoNombre: string): Promise<void> {
    await this.mandar(r,
      (n) => `Se liberó un lugar en ${n.name}: es tuyo`,
      (n, link) =>
        `<p>Hola ${this.nombre(r)}, estabas en la lista de espera y se liberó un lugar: ya es tuyo.</p>` +
        `<p><strong>${escaparHtml(this.queEs(r, recursoNombre, n))}</strong><br>${escaparHtml(ReservasAvisosService.cuando(r))} en ${escaparHtml(n.name)}</p>` +
        this.comoLlegar(r, recursoNombre, n) +
        `<p>Si no podés ir, cancelalo para que pase al siguiente.</p>` +
        this.pie(link, r.codigo, r.modulo),
    );
  }
}
