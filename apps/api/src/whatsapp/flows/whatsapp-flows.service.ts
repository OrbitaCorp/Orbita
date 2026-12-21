import { HttpException, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, type KeyObject } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { DisponibilidadService } from '../../reservas/disponibilidad.service';
import { ReservasService } from '../../reservas/reservas.service';
import { ReservasSenaService } from '../../reservas/reservas-sena.service';
import { TurnosPorBotones } from '../../orbi/atencion/turnos-botones';
import { diaYHora } from '../../orbi/atencion/turnos';
import { orbiAtiendeElChat } from '../../orbi/atencion/estado';
import { vigenteDeTurnos } from '../../subscriptions/limites-turnos';
import { fmtPesos } from '../../common/utils/pesos';
import { describeError } from '../../common/utils/describe-error.util';
import { diaDeSemana, esFecha, fechaYMinutos, hhmm } from '../../reservas/dominio/tiempo';
import { WhatsappService } from '../whatsapp.service';
import { clavePublicaPem, cifrarRespuesta, descifrar, firmarToken, leerClavePrivada, leerToken, type DatosDelToken, type PedidoCifrado } from './cifrado';
import { FLOW_CON_ERROR, FLOW_PUBLICADO, NOMBRE_FLOW_RESERVA, flowDeReserva } from './flow-reserva';

// Los formularios de WhatsApp (WhatsApp Flows) para sacar un turno, en el Avanzado de Turnos:
// - Crear y publicar el formulario en la cuenta de cada negocio (lo hace solo el disparo de cada 5 minutos, de a pocos,
//   para los de Turnos con Orbi prendido y el Avanzado), con la clave pública registrada en su número.
// - El mensaje que lo abre (lo manda Orbi cuando alguien quiere un turno; si no está publicado, van las listas).
// - El endpoint que llena cada pantalla y saca el turno al confirmar (por el mismo camino que la reserva con botones y
//   el sitio: TurnosPorBotones → ReservasService.reservar). Al cerrarse, WhatsApp le manda al chat la respuesta y Orbi
//   contesta con el resumen, la seña y el link (la opción "t:flow:<id>", whatsapp.service.ts).
// Sin la clave privada (WHATSAPP_FLOWS_CLAVE_PRIVADA) no hay formularios: nada se crea y Orbi usa las listas.

/** Negocios a los que se les crea el formulario por corrida (cada uno son dos llamadas a Meta). */
const POR_CORRIDA = 5;
/** Un formulario que falló se vuelve a intentar al día siguiente. */
const REINTENTO_MS = 24 * 3600 * 1000;
const MAX_OPCIONES = 20;

/** Lo que pide WhatsApp ya descifrado. */
interface PedidoDelFlow {
  version?: string;
  action?: string;
  screen?: string;
  data?: Record<string, unknown> & { error?: unknown };
  flow_token?: string;
}

/** Una respuesta del endpoint con un código HTTP propio (427: el token no vale). */
export class RespuestaDelFlow {
  constructor(readonly estado: number, readonly cuerpo: unknown) {}
}

/** Lo que el controlador manda: el código y el cuerpo ya cifrado (o en texto, si no se pudo ni descifrar). */
export interface SalidaDelEndpoint {
  estado: number;
  cuerpo: string;
}

@Injectable()
export class WhatsappFlowsService {
  private readonly logger = new Logger(WhatsappFlowsService.name);
  private readonly turnos?: TurnosPorBotones;
  private claveLeida?: KeyObject | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsappService,
    @Optional() disponibilidad?: DisponibilidadService,
    @Optional() reservas?: ReservasService,
    @Optional() sena?: ReservasSenaService,
  ) {
    if (disponibilidad && reservas) this.turnos = new TurnosPorBotones(prisma, disponibilidad, { reservas, ...(sena ? { sena } : {}) });
  }

  private clave(): KeyObject | null {
    if (this.claveLeida === undefined) this.claveLeida = leerClavePrivada(this.config.get<string>('WHATSAPP_FLOWS_CLAVE_PRIVADA'));
    return this.claveLeida;
  }

  /** El secreto del flow_token: sale del de la app de Meta, separado para este uso. */
  private secretoDelToken(): string | null {
    const s = this.config.get<string>('WHATSAPP_APP_SECRET');
    return s ? createHash('sha256').update(`orbita-flows|${s}`).digest('hex') : null;
  }

  private endpoint(): string {
    return this.config.get<string>('WHATSAPP_FLOWS_ENDPOINT') ?? 'https://api.orbita.site/api/v1/webhooks/whatsapp/flows';
  }

  // ── El mensaje que abre el formulario ──────────────────────────────────────

  /** El id del formulario publicado en la cuenta conectada del negocio, o null (no está, falló o cambió la cuenta). */
  async flowPublicado(businessId: string): Promise<string | null> {
    if (!this.clave()) return null;
    const wabaId = await this.whatsapp.cuentaConectada(businessId);
    if (!wabaId) return null;
    const fila = await this.prisma.whatsappPlantilla.findUnique({
      where: { businessId_wabaId_nombre: { businessId, wabaId, nombre: NOMBRE_FLOW_RESERVA } },
      select: { estado: true, metaId: true },
    });
    return fila?.estado === FLOW_PUBLICADO && fila.metaId ? fila.metaId : null;
  }

  /** El mensaje interactivo que abre el formulario (y su texto para el chat), o null si el negocio no lo tiene publicado. */
  async mensajeDeReserva(d: { businessId: string; conversationId: string; customerId: string; waId: string }, ahora = new Date()): Promise<{ texto: string; interactivo: Record<string, unknown> } | null> {
    const secreto = this.secretoDelToken();
    const flowId = secreto ? await this.flowPublicado(d.businessId) : null;
    if (!secreto || !flowId) return null;
    const texto = 'Sacá tu turno acá: elegí el servicio, el día y el horario, y listo.';
    return {
      texto: `${texto} [Formulario: Sacar turno]`,
      interactivo: {
        type: 'flow',
        body: { text: texto },
        action: {
          name: 'flow',
          parameters: {
            flow_message_version: '3',
            flow_token: firmarToken(secreto, { b: d.businessId, cv: d.conversationId, c: d.customerId, w: d.waId }, ahora),
            flow_id: flowId,
            flow_cta: 'Sacar turno',
            flow_action: 'data_exchange',
          },
        },
      },
    };
  }

  // ── Crear y publicar el formulario en cada cuenta ──────────────────────────

  /**
   * Los negocios de Turnos con WhatsApp conectado, Orbi prendido y el Avanzado que todavía no tienen el formulario (o
   * les falló hace más de un día): se lo crea a unos pocos por corrida. Nunca tira.
   */
  async asegurarFlows(ahora = new Date()): Promise<{ creados: number; fallidos: number }> {
    const cuenta = { creados: 0, fallidos: 0 };
    if (!this.clave() || !this.secretoDelToken()) return cuenta;
    const conexiones = await this.prisma.whatsappConnection.findMany({
      where: { status: 'ACTIVE', business: { industry: 'turnos', isActive: true, deletedAt: null } },
      select: { businessId: true, wabaId: true },
    });
    let intentos = 0;
    for (const c of conexiones) {
      if (intentos >= POR_CORRIDA) break;
      const fila = await this.prisma.whatsappPlantilla.findUnique({
        where: { businessId_wabaId_nombre: { businessId: c.businessId, wabaId: c.wabaId, nombre: NOMBRE_FLOW_RESERVA } },
        select: { estado: true, revisadaEn: true },
      });
      if (fila && (fila.estado !== FLOW_CON_ERROR || ahora.getTime() - (fila.revisadaEn?.getTime() ?? 0) < REINTENTO_MS)) continue;
      if (!(await this.loUsa(c.businessId))) continue;
      intentos++;
      if (await this.asegurarFlow(c.businessId, ahora)) cuenta.creados++;
      else cuenta.fallidos++;
    }
    if (cuenta.creados || cuenta.fallidos) this.logger.log(`Formularios de turnos: ${JSON.stringify(cuenta)}`);
    return cuenta;
  }

  /** Orbi prendido y el Avanzado de Turnos (o el entorno de prueba sin paquete). */
  private async loUsa(businessId: string): Promise<boolean> {
    const cfg = await this.prisma.whatsappBotConfig.findUnique({ where: { businessId }, select: { enabled: true } });
    if (!cfg?.enabled) return false;
    if (this.config.get<string>('WHATSAPP_BOT_SIN_PACK') === 'true') return true;
    return !!(await vigenteDeTurnos(this.prisma, businessId))?.avanzado;
  }

  /** Registra la clave pública en el número, crea y publica el formulario, y anota cómo quedó. true si quedó publicado. */
  async asegurarFlow(businessId: string, ahora = new Date()): Promise<boolean> {
    const clave = this.clave();
    if (!clave) return false;
    let wabaId = await this.whatsapp.cuentaConectada(businessId);
    if (!wabaId) return false;
    let estado = FLOW_CON_ERROR;
    let motivo: string | null = null;
    let metaId: string | null = null;
    try {
      wabaId = await this.whatsapp.registrarClavePublicaDeFlows(businessId, clavePublicaPem(clave));
      const r = await this.whatsapp.crearFlow(businessId, {
        name: NOMBRE_FLOW_RESERVA, categories: ['APPOINTMENT_BOOKING'], flow_json: JSON.stringify(flowDeReserva()), endpoint_uri: this.endpoint(),
      });
      wabaId = r.wabaId;
      metaId = r.id;
      if (r.id && r.errores.length === 0) estado = FLOW_PUBLICADO;
      else motivo = (r.errores.join(' · ') || 'Meta no devolvió el formulario').slice(0, 300);
    } catch (e) {
      motivo = describeError(e).slice(0, 300);
    }
    if (estado !== FLOW_PUBLICADO) this.logger.warn(`Formulario de turnos de ${businessId}: no se publicó — ${motivo}`);
    const fila = { metaId, estado, motivo, idioma: 'es_AR', revisadaEn: ahora };
    await this.prisma.whatsappPlantilla.upsert({
      where: { businessId_wabaId_nombre: { businessId, wabaId, nombre: NOMBRE_FLOW_RESERVA } },
      create: { businessId, wabaId, nombre: NOMBRE_FLOW_RESERVA, ...fila },
      update: fila,
    });
    return estado === FLOW_PUBLICADO;
  }

  // ── El endpoint ────────────────────────────────────────────────────────────

  /**
   * Atiende un pedido cifrado del formulario: lo descifra, arma la respuesta y la cifra. 421 si no se puede descifrar
   * (WhatsApp vuelve a pedir la clave pública). Nunca tira.
   */
  async atender(cuerpo: PedidoCifrado, ahora = new Date()): Promise<SalidaDelEndpoint> {
    const clave = this.clave();
    if (!clave) return { estado: 421, cuerpo: '' };
    let abierto: ReturnType<typeof descifrar>;
    try {
      abierto = descifrar(cuerpo, clave);
    } catch (e) {
      this.logger.warn(`Formulario: no se pudo descifrar el pedido — ${describeError(e)}`);
      return { estado: 421, cuerpo: '' };
    }
    let respuesta: unknown;
    let estado = 200;
    try {
      respuesta = await this.responder(abierto.pedido as PedidoDelFlow, ahora);
    } catch (e) {
      if (e instanceof RespuestaDelFlow) {
        estado = e.estado;
        respuesta = e.cuerpo;
      } else {
        this.logger.error(`Formulario: falló la respuesta — ${describeError(e)}`);
        estado = 427;
        respuesta = { error_msg: 'No pudimos cargar los turnos ahora. Escribinos por el chat.' };
      }
    }
    return { estado, cuerpo: cifrarRespuesta(respuesta, abierto.aes, abierto.iv) };
  }

  private async responder(p: PedidoDelFlow, ahora: Date): Promise<unknown> {
    if (p.action === 'ping') return { data: { status: 'active' } };
    // WhatsApp avisa que una respuesta nuestra no le sirvió (una pantalla mal armada): se anota y listo.
    if (p.data?.error) {
      this.logger.warn(`Formulario: WhatsApp avisó un error en ${p.screen ?? '?'} — ${String(p.data.error)}: ${String(p.data.error_message ?? '')}`);
      return { data: { acknowledged: true } };
    }
    const secreto = this.secretoDelToken();
    const token = secreto ? leerToken(secreto, p.flow_token, ahora) : null;
    if (!token) throw new RespuestaDelFlow(427, { error_msg: 'Este formulario venció. Escribinos "turno" y te mandamos uno nuevo.' });
    const negocio = await this.negocioQueLoUsa(token);
    if (!negocio || !this.turnos) throw new RespuestaDelFlow(427, { error_msg: 'Por ahora no se pueden sacar turnos desde acá. Escribinos por el chat.' });
    const q = { businessId: token.b, slug: negocio.subdomain, customerId: token.c, waId: token.w, avanzado: true };
    const d = p.data ?? {};
    const str = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : '');
    try {
      if (p.action === 'INIT' || p.action === 'BACK') return await this.pantallaServicios(q);
      switch (str('paso')) {
        case 'servicio': return await this.despuesDelServicio(q, str('servicio'), ahora);
        case 'profesional': return await this.pantallaDias(q, str('servicio'), str('profesional'), ahora);
        case 'dia': return await this.pantallaHoras(q, str('servicio'), str('profesional'), str('dia'), ahora);
        case 'hora': return await this.pantallaConfirmar(q, str('servicio'), str('profesional'), str('dia'), Number(str('hora')), ahora);
        case 'confirmar': return await this.confirmar(q, p.flow_token!, d, ahora);
      }
      return await this.pantallaServicios(q);
    } catch (e) {
      if (e instanceof RespuestaDelFlow) throw e;
      // Los mensajes del motor se pueden mostrar ("Ya tenés 3 reservas activas"): en la misma pantalla, como aviso.
      const mensaje = e instanceof HttpException && [400, 404, 409, 422].includes(e.getStatus()) ? e.message : 'No pudimos hacerlo ahora. Probá de nuevo.';
      // Al confirmar (el motor no dejó: tope de reservas, el horario se ocupó), en la misma pantalla con el aviso.
      if (str('paso') === 'confirmar') return { screen: 'CONFIRMAR', data: { ...this.datosDePantalla(d), error_message: mensaje } };
      this.logger.warn(`Formulario: falló el paso ${str('paso') || p.action} — ${describeError(e)}`);
      throw new RespuestaDelFlow(427, { error_msg: `${mensaje} Escribinos "turno" para empezar de nuevo.` });
    }
  }

  /** El negocio del token, si sigue siendo de Turnos, con WhatsApp, Orbi atendiendo ese chat y el Avanzado. */
  private async negocioQueLoUsa(t: DatosDelToken): Promise<{ subdomain: string } | null> {
    const negocio = await this.prisma.business.findFirst({ where: { id: t.b, isActive: true, isPaused: false, deletedAt: null, industry: 'turnos' }, select: { subdomain: true } });
    if (!negocio || !(await this.loUsa(t.b))) return null;
    const [cfg, chat] = await Promise.all([
      this.prisma.whatsappBotConfig.findUnique({ where: { businessId: t.b }, select: { enabled: true, modo: true } }),
      this.prisma.conversation.findFirst({ where: { id: t.cv, businessId: t.b }, select: { botEstado: true } }),
    ]);
    return cfg && chat && orbiAtiendeElChat(cfg, chat.botEstado) ? negocio : null;
  }

  /** Lo que la pantalla de confirmar ya tenía (para volver a mostrarla con un aviso). */
  private datosDePantalla(d: Record<string, unknown>) {
    const { paso: _p, ...resto } = d;
    return resto;
  }

  private async pantallaServicios(q: { businessId: string; slug: string }) {
    const servicios = await this.turnos!.serviciosDelNegocio(q.businessId);
    if (servicios.length === 0) throw new RespuestaDelFlow(427, { error_msg: 'Por ahora no hay turnos para sacar online. Escribinos por el chat.' });
    return {
      screen: 'SERVICIO',
      data: {
        servicios: servicios.slice(0, MAX_OPCIONES).map((s) => ({
          id: s.id, title: corto(s.nombre, 30), description: [`${s.duracionMinutos} min`, Number(s.precio) > 0 ? fmtPesos(Number(s.precio)) : ''].filter(Boolean).join(' · '),
        })),
      },
    };
  }

  private async servicioU(q: { businessId: string }, servicioId: string) {
    const s = await this.turnos!.servicio(q.businessId, servicioId);
    if (!s) throw new RespuestaDelFlow(427, { error_msg: 'Ese servicio ya no se reserva online. Escribinos "turno" para empezar de nuevo.' });
    return s;
  }

  private async despuesDelServicio(q: { businessId: string; slug: string }, servicioId: string, ahora: Date) {
    const s = await this.servicioU(q, servicioId);
    const agendas = await this.turnos!.agendasDe(q.businessId, s.recursoIds);
    if (agendas.length <= 1) return this.pantallaDias(q, s.id, agendas[0]?.id ?? '*', ahora);
    return {
      screen: 'PROFESIONAL',
      data: {
        servicio: s.id,
        profesionales: [{ id: '*', title: 'Con quien sea', description: 'El primer horario libre' }, ...agendas.slice(0, MAX_OPCIONES - 1).map((a) => ({ id: a.id, title: corto(a.nombre, 30) }))],
      },
    };
  }

  private async agendasElegidas(q: { businessId: string }, s: { recursoIds: string[] }, profesional: string) {
    const agendas = await this.turnos!.agendasDe(q.businessId, s.recursoIds);
    return profesional && profesional !== '*' ? agendas.filter((a) => a.id === profesional) : agendas;
  }

  private async pantallaDias(q: { businessId: string; slug: string }, servicioId: string, profesional: string, ahora: Date) {
    const s = await this.servicioU(q, servicioId);
    const agendas = await this.agendasElegidas(q, s, profesional);
    const dias = agendas.length ? await this.turnos!.diasConLugar(q.businessId, s.id, agendas, ahora) : new Map<string, number>();
    if (dias.size === 0) throw new RespuestaDelFlow(427, { error_msg: `No hay horarios libres para ${s.nombre} en las próximas semanas. Escribinos por el chat.` });
    const hoy = fechaYMinutos(ahora).fecha;
    return {
      screen: 'DIA',
      data: {
        servicio: s.id,
        profesional: profesional || '*',
        dias: [...dias.entries()].slice(0, MAX_OPCIONES).map(([f, n]) => ({ id: f, title: f === hoy ? `Hoy ${f.slice(8)}/${f.slice(5, 7)}` : diaCorto(f), description: `${n} ${n === 1 ? 'horario libre' : 'horarios libres'}` })),
      },
    };
  }

  private async pantallaHoras(q: { businessId: string; slug: string }, servicioId: string, profesional: string, dia: string, ahora: Date) {
    const s = await this.servicioU(q, servicioId);
    if (!esFecha(dia)) return this.pantallaDias(q, s.id, profesional, ahora);
    const agendas = await this.agendasElegidas(q, s, profesional);
    const libres = await this.turnos!.libresDelDia(q, s.id, agendas, dia, ahora);
    if (libres.length === 0) {
      const dias = await this.pantallaDias(q, s.id, profesional, ahora);
      return { ...dias, data: { ...dias.data, error_message: 'Ese día ya no quedan horarios. Elegí otro.' } };
    }
    const conNombre = (profesional || '*') === '*' && agendas.length > 1;
    return {
      screen: 'HORA',
      data: { servicio: s.id, profesional: profesional || '*', dia, horas: libres.map(([m, a]) => ({ id: String(m), title: hhmm(m), ...(conNombre ? { description: `Con ${a.nombre}` } : {}) })) },
    };
  }

  private async pantallaConfirmar(q: { businessId: string; slug: string; customerId: string; waId: string }, servicioId: string, profesional: string, dia: string, minutos: number, ahora: Date) {
    const s = await this.servicioU(q, servicioId);
    if (!esFecha(dia) || !Number.isInteger(minutos)) return this.pantallaDias(q, s.id, profesional, ahora);
    const agendas = await this.agendasElegidas(q, s, profesional);
    const elegido = (await this.turnos!.libresDelDia(q, s.id, agendas, dia, ahora)).find(([m]) => m === minutos)?.[1];
    if (!elegido) {
      const horas = await this.pantallaHoras(q, s.id, profesional, dia, ahora);
      return { ...horas, data: { ...horas.data, error_message: 'Ese horario se acaba de ocupar. Elegí otro.' } };
    }
    const precio = Number(s.precio);
    const nombre = await this.turnos!.nombreDe(q);
    return {
      screen: 'CONFIRMAR',
      data: {
        servicio: s.id, profesional: elegido.id, dia, hora: String(minutos),
        resumen: `${s.nombre} con ${elegido.nombre}, ${diaYHora(dia, minutos)}.${precio > 0 ? ` Sale ${fmtPesos(precio)}.` : ''}`,
        nombre: nombre.startsWith('+') ? '' : nombre,
      },
    };
  }

  private async confirmar(q: { businessId: string; slug: string; customerId: string; waId: string }, flowToken: string, d: Record<string, unknown>, ahora: Date) {
    const str = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : '');
    const s = await this.servicioU(q, str('servicio'));
    const dia = str('dia');
    const minutos = Number(str('hora'));
    const nombre = str('nombre').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (nombre.length < 2) return { screen: 'CONFIRMAR', data: { ...this.datosDePantalla(d), nombre: '', error_message: 'Escribí tu nombre y apellido.' } };
    const agenda = (await this.turnos!.agendasDe(q.businessId, s.recursoIds)).find((a) => a.id === str('profesional'));
    if (!agenda || !esFecha(dia) || !Number.isInteger(minutos)) throw new RespuestaDelFlow(427, { error_msg: 'No pudimos leer el turno elegido. Escribinos "turno" para empezar de nuevo.' });
    // El mismo formulario confirmado dos veces es el mismo turno.
    const clave = `waf:${createHash('sha256').update(`${q.businessId}|${flowToken}|${s.id}|${agenda.id}|${dia}|${minutos}`).digest('hex').slice(0, 40)}`;
    const r = await this.turnos!.sacarTurno(q, { servicioId: s.id, recursoId: agenda.id, fecha: dia, minutos, nombre }, clave, ahora);
    return { screen: 'SUCCESS', data: { extension_message_response: { params: { flow_token: flowToken, reserva: r.id } } } };
  }
}

const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const diaCorto = (f: string) => `${DIAS_CORTOS[diaDeSemana(f)]} ${f.slice(8)}/${f.slice(5, 7)}`;
const corto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
