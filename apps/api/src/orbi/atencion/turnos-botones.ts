import { DOMICILIO_POR_WHATSAPP, soloADomicilio } from '../../reservas/dominio/donde-turnos';
import { HttpException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Prisma, Reserva } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type { DisponibilidadService } from '../../reservas/disponibilidad.service';
import { RUTA_MI_RESERVA } from '../../reservas/reservas-avisos.service';
import { ETIQUETA } from '../../reservas/dominio/estados';
import { fmtPesos } from '../../common/utils/pesos';
import { sena as calcularSena } from '../../reservas/dominio/precio';
import { deMasDe } from '../../reservas/dominio/servicios-juntos';
import { finalDelTelefono, mismoTelefono } from '../../reservas/dominio/telefono';
import { cuandoEs, diaDeSemana, esFecha, fechaYMinutos, hhmm, sumarDias } from '../../reservas/dominio/tiempo';
import type { AgendaDelChat } from './turnos';
import { diaYHora } from './turnos';

// Sacar, ver, cambiar y cancelar un turno por WhatsApp con botones y listas, SIN IA: cada toque es una respuesta fija.
// Así lo más común (pedir un turno, confirmar que va, cancelar o cambiar desde el recordatorio) no gasta créditos de
// Orbi, y lo que no es eso (una pregunta, un caso raro) lo sigue conversando la IA con sus herramientas (turnos.ts).
//
// No guarda estado: cada opción lleva en su id lo que ya se eligió (servicio, con quién, día, hora). Meta devuelve el id
// tal cual lo mandamos, y igual TODO se vuelve a validar en cada paso contra la base y el motor de reservas (que el
// servicio sea del negocio y se reserve online, que el horario siga libre, las reglas de cancelación): un id viejo o
// tocado dos veces no hace nada que no se pueda hacer en el sitio.
//
// Reservar va por el mismo camino que la reserva del sitio y que Orbi (ReservasService.reservar, con
// `datos: { canal: 'whatsapp', waId }`). Un turno se puede ver, cambiar o cancelar si se sacó por WhatsApp desde este
// número o si su teléfono es este número: a ese número le llega el recordatorio, que ya trae el link para manejarlo.
//
// Los ids (hasta 200 caracteres en una lista, 256 en un botón):
//   t:sacar                     elegir servicio            t:s:<srv>                 con quién (o directo el día)
//   t:p:<srv>:<rec|*>           elegir día                 t:d:<srv>:<rec|*>:<día>[:<desde>]  elegir hora
//   t:h:<srv>:<rec|*>:<día>:<min>  "¿confirmo?"            t:ok:<srv>:<rec>:<día>:<min>:<cuándo se propuso>  reservar
//   t:mis  mis turnos   t:v:<id> uno   t:a:<id> "voy"   t:c:<id> / t:cok:<id> cancelar
//   t:r:<id> / t:rd:<id>:<día>[:<desde>] / t:rh:<id>:<día>:<min> / t:rok:<id>:<día>:<min>  cambiar de horario
//   t:no  no reservar   t:otra  otra consulta (la sigue la IA)   t:fin  listo
//   t:flow:<id>  el turno que se acaba de sacar con el formulario (WhatsApp Flow): el resumen, la seña y el link

/** Lo que se le manda a la persona: el mensaje interactivo y su versión en texto (la que queda en el chat). */
export interface Salida {
  texto: string;
  interactivo?: Record<string, unknown>;
  /** Para el chat del panel: si hay que dejarlo para una persona (fuera de las reglas). */
  derivar?: string;
  /** Lo que pasó, para el registro de Orbi. */
  hecho?: 'reservado' | 'cancelado' | 'cambiado' | 'asistencia';
}

/** Quién escribe y dónde. `avanzado`: el negocio tiene el Avanzado de Turnos (reservar y cambiar por el chat). */
export interface QuienEscribe {
  businessId: string;
  slug: string;
  customerId: string;
  waId: string;
  avanzado: boolean;
}

export const PREFIJO_TURNOS = 't:';
const VIGENCIA_PROPUESTA_MS = 30 * 60 * 1000;
const DIAS_A_MIRAR = 21;
const MAX_FILAS = 10;
const MAX_AGENDAS = 6;
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/** ¿Es una opción de esta charla (un botón o una fila que mandamos acá)? */
export const esOpcionDeTurnos = (id: string | undefined | null): id is string => !!id && id.startsWith(PREFIJO_TURNOS);

/**
 * Las que responden a un turno que ya existe (el recordatorio y "Mis turnos"): andan aunque el negocio no tenga Orbi ni
 * el Avanzado, porque son la respuesta a un recordatorio que le llegó a la persona.
 */
export function esDeUnTurnoExistente(id: string): boolean {
  return /^t:(a|c|cok|r|rd|rh|rok|fin|flow):?/.test(id);
}

/** "quiero un turno", "¿tenés lugar mañana?", "reservar", "agendame": quiere sacar uno. Una pregunta de otra cosa, no. */
export function quiereSacarTurno(texto: string | undefined): boolean {
  const t = (texto ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Con datos (un día, una hora) o una frase larga, la IA lo entiende mejor de una: la lista haría elegir todo de nuevo.
  if (/\d/.test(t) || t.split(/\s+/).length > 8) return false;
  if (/\b(cancel|cambi|reprogram|mover|precio|cuanto (sale|cuesta)|direccion|donde)/.test(t)) return false;
  // "¿Tenés disponible la pomada?", "¿venden shampoo?": pregunta por un producto, no por un turno ("disponible el jueves" sí).
  if (!/\bturno/.test(t) && /\b(productos?|vend[eo]n?|vendes|comprar|stock)\b|\bdisponibles? (la|las|los|un|una|unos|unas|el (?!lunes|martes|miercoles|jueves|viernes|sabado|domingo|dia|finde|fin))/.test(t)) return false;
  return /\b(turno|reserv|agend|sacar (un )?(turno|hora)|tenes lugar|hay lugar|tenes hora|hay hora|disponib)/.test(t);
}

/** "hola", "buenas", "buen día": abre con las opciones (sin gastar IA en un saludo). */
export function esSaludo(texto: string | undefined): boolean {
  const t = (texto ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[!¡.,?¿🙂😊👋]/g, ' ').trim();
  return /^(hola+|buenas?( (tardes|noches|dias))?|buen dia|hey|holis|que tal|menu|opciones)( .{0,15})?$/.test(t);
}

/** Si el teléfono de un turno es el del WhatsApp, escrito como sea (con el 0, el 15, espacios o el +54 9). */
export const mismoNumero = (telefono: string | null | undefined, waId: string): boolean => mismoTelefono(telefono, waId);

const corto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const fila = (id: string, title: string, description?: string) => ({ id, title: corto(title, 24), ...(description ? { description: corto(description, 72) } : {}) });
const boton = (id: string, title: string) => ({ type: 'reply', reply: { id, title: corto(title, 20) } });
const fechaCompacta = (f: string) => f.replace(/-/g, '');
const fechaDeCompacta = (f: string | undefined) => (f && /^\d{8}$/.test(f) ? `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6)}` : '');

/** "Lun 22/12". */
function diaCorto(fecha: string): string {
  return `${DIAS_CORTOS[diaDeSemana(fecha)]} ${fecha.slice(8)}/${fecha.slice(5, 7)}`;
}

/** Una lista de WhatsApp (hasta 10 filas) y su versión en texto. */
function lista(cuerpo: string, botonTexto: string, filas: ReturnType<typeof fila>[], tituloSeccion = 'Opciones'): Salida {
  const texto = `${cuerpo}\n\n${filas.map((f) => `• ${f.title}${f.description ? ` (${f.description})` : ''}`).join('\n')}`;
  return {
    texto,
    interactivo: { type: 'list', body: { text: corto(cuerpo, 1024) }, action: { button: corto(botonTexto, 20), sections: [{ title: corto(tituloSeccion, 24), rows: filas.slice(0, MAX_FILAS) }] } },
  };
}

/** Hasta 3 botones y su versión en texto. */
function botones(cuerpo: string, opciones: [string, string][]): Salida {
  return {
    texto: `${cuerpo}\n\n${opciones.map(([, t]) => `• ${t}`).join('\n')}`,
    interactivo: { type: 'button', body: { text: corto(cuerpo, 1024) }, action: { buttons: opciones.slice(0, 3).map(([id, t]) => boton(id, t)) } },
  };
}

type PrismaDeBotones = Pick<PrismaService, 'reservaServicio' | 'reservaRecurso' | 'reservaConfig' | 'reserva' | 'reservaHistorial' | 'customer' | 'business'>;

export class TurnosPorBotones {
  constructor(
    private readonly prisma: PrismaDeBotones,
    private readonly disponibilidad: Pick<DisponibilidadService, 'delDia' | 'rango'>,
    private readonly agenda: AgendaDelChat,
  ) {}

  /** La bienvenida de un negocio de Turnos: sacar un turno, ver los suyos u otra consulta (esa la conversa la IA). */
  bienvenida(negocio: string, saludo = true): Salida {
    return botones(`${saludo ? `¡Hola! Soy Orbi, el asistente de ${negocio}. ` : ''}¿Qué necesitás?`, [
      ['t:sacar', 'Sacar un turno'],
      ['t:mis', 'Mis turnos'],
      ['t:otra', 'Otra consulta'],
    ]);
  }

  /**
   * Contesta una opción tocada. null si no es de acá (o le falta algo para ser válida): entonces sigue el flujo de siempre.
   * Nunca tira: un error del motor se le explica a la persona con lo que puede hacer.
   */
  async atender(id: string, q: QuienEscribe, ahora = new Date()): Promise<Salida | null> {
    if (!esOpcionDeTurnos(id)) return null;
    const [, accion, ...p] = id.split(':');
    try {
      switch (accion) {
        case 'sacar': return q.avanzado ? await this.servicios(q) : this.sinAvanzado(q);
        case 's': return q.avanzado ? await this.conQuien(q, p[0], ahora) : this.sinAvanzado(q);
        case 'p': return q.avanzado ? await this.dias(q, p[0], p[1], ahora) : this.sinAvanzado(q);
        case 'd': return q.avanzado ? await this.horas(q, p[0], p[1], fechaDeCompacta(p[2]), Number(p[3] ?? 0), ahora) : this.sinAvanzado(q);
        case 'h': return q.avanzado ? await this.proponer(q, p[0], p[1], fechaDeCompacta(p[2]), Number(p[3]), ahora) : this.sinAvanzado(q);
        case 'ok': return q.avanzado ? await this.reservar(q, p, ahora) : this.sinAvanzado(q);
        case 'no': return { texto: 'Listo, no reservé nada. Si querés otro turno, escribí *turno*.' };
        case 'otra': return { texto: 'Dale, contame en qué te ayudo 🙂' };
        case 'fin': return { texto: '¡Listo! Cualquier cosa, escribinos por acá.' };
        case 'flow': return await this.sacadoConElFormulario(q, p[0]);
        case 'mis': return await this.misTurnos(q, ahora);
        case 'v': return await this.unTurno(q, p[0], ahora);
        case 'a': return await this.voy(q, p[0], ahora);
        case 'c': return await this.preguntarCancelar(q, p[0], ahora);
        case 'cok': return await this.cancelar(q, p[0], ahora);
        case 'r': return await this.cambiarDias(q, p[0], ahora);
        case 'rd': return await this.cambiarHoras(q, p[0], fechaDeCompacta(p[1]), Number(p[2] ?? 0), ahora);
        case 'rh': return await this.proponerCambio(q, p[0], fechaDeCompacta(p[1]), Number(p[2]), ahora);
        case 'rok': return await this.cambiar(q, p[0], fechaDeCompacta(p[1]), Number(p[2]), ahora);
      }
      return null;
    } catch (e) {
      // Los mensajes del motor están pensados para mostrarse (400, 404, 409, 422); el resto, no.
      const mensaje = e instanceof HttpException && [400, 404, 409, 422].includes(e.getStatus()) ? e.message : 'No pude hacerlo ahora.';
      return botones(`${mensaje} ¿Probamos de nuevo?`, [['t:sacar', 'Sacar un turno'], ['t:mis', 'Mis turnos'], ['t:fin', 'Listo']]);
    }
  }

  /** Sin el Avanzado, sacar turno por el chat no está: el link de la reserva online. */
  private sinAvanzado(q: QuienEscribe): Salida {
    return { texto: `Podés sacar tu turno acá: https://${q.slug}.orbita.site/reserva` };
  }

  // ── Sacar un turno ─────────────────────────────────────────────────────────

  async serviciosDelNegocio(businessId: string) {
    return this.prisma.reservaServicio.findMany({
      where: { businessId, modulo: 'TURNOS', activo: true, reservableOnline: true, eliminadoEn: null },
      select: { id: true, nombre: true, duracionMinutos: true, precio: true, recursoIds: true },
      orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async servicio(businessId: string, id: string | undefined) {
    if (!id) return null;
    return this.prisma.reservaServicio.findFirst({
      where: { id, businessId, modulo: 'TURNOS', activo: true, reservableOnline: true, eliminadoEn: null },
      select: { id: true, nombre: true, duracionMinutos: true, precio: true, recursoIds: true },
    });
  }

  /** Las personas (o espacios) que hacen el servicio. Sin lista en el servicio, todas. */
  async agendasDe(businessId: string, recursoIds: string[]) {
    const todas = await this.prisma.reservaRecurso.findMany({
      where: { businessId, modulo: 'TURNOS', activo: true, eliminadoEn: null, tipo: { in: ['PROFESIONAL', 'ESPACIO'] } },
      select: { id: true, nombre: true },
      orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
    });
    return todas.filter((a) => recursoIds.length === 0 || recursoIds.includes(a.id)).slice(0, MAX_AGENDAS);
  }

  private async servicios(q: QuienEscribe): Promise<Salida> {
    const servicios = await this.serviciosDelNegocio(q.businessId);
    if (servicios.length === 0) return { texto: `Por ahora no hay turnos para sacar online. Escribinos qué necesitás y te respondemos.`, derivar: 'Quiere sacar un turno y no hay servicios que se reserven online.' };
    if (servicios.length > MAX_FILAS) return { texto: `Elegí el servicio y el horario acá: https://${q.slug}.orbita.site/reserva` };
    return lista('¿Qué servicio querés?', 'Ver servicios', servicios.map((s) => fila(`t:s:${s.id}`, s.nombre, [`${s.duracionMinutos} min`, Number(s.precio) > 0 ? fmtPesos(Number(s.precio)) : ''].filter(Boolean).join(' · '))), 'Servicios');
  }

  private async conQuien(q: QuienEscribe, servicioId: string | undefined, ahora: Date): Promise<Salida | null> {
    const s = await this.servicio(q.businessId, servicioId);
    if (!s) return this.servicios(q);
    const agendas = await this.agendasDe(q.businessId, s.recursoIds);
    if (agendas.length <= 1) return this.dias(q, s.id, agendas[0]?.id ?? '*', ahora);
    return lista(`${s.nombre}: ¿con quién?`, 'Elegir', [fila(`t:p:${s.id}:*`, 'Con quien sea', 'El primer horario libre'), ...agendas.map((a) => fila(`t:p:${s.id}:${a.id}`, a.nombre))], 'Con quién');
  }

  /** Las agendas a mirar: la elegida, o todas las que hacen el servicio ("*"). */
  private async agendasElegidas(q: QuienEscribe, s: { recursoIds: string[] }, recurso: string | undefined) {
    const agendas = await this.agendasDe(q.businessId, s.recursoIds);
    return recurso && recurso !== '*' ? agendas.filter((a) => a.id === recurso) : agendas;
  }

  /** Los días con lugar en las próximas semanas, con cuántos horarios libres (sumando las agendas). */
  async diasConLugar(businessId: string, servicioId: string, agendas: { id: string }[], ahora: Date): Promise<Map<string, number>> {
    const hoy = fechaYMinutos(ahora).fecha;
    const libresPorDia = new Map<string, number>();
    for (const a of agendas) {
      const r = await this.disponibilidad.rango(businessId, { modulo: 'TURNOS', recursoId: a.id, desde: hoy, hasta: sumarDias(hoy, DIAS_A_MIRAR - 1), servicioId }, 'publico', ahora);
      for (const d of r.dias) if (d.libres > 0) libresPorDia.set(d.fecha, (libresPorDia.get(d.fecha) ?? 0) + d.libres);
    }
    return new Map([...libresPorDia.entries()].sort(([a], [b]) => a.localeCompare(b)));
  }

  private async dias(q: QuienEscribe, servicioId: string | undefined, recurso: string | undefined, ahora: Date): Promise<Salida | null> {
    const s = await this.servicio(q.businessId, servicioId);
    if (!s) return this.servicios(q);
    const agendas = await this.agendasElegidas(q, s, recurso);
    if (agendas.length === 0) return this.conQuien(q, s.id, ahora);
    const hoy = fechaYMinutos(ahora).fecha;
    const libresPorDia = await this.diasConLugar(q.businessId, s.id, agendas, ahora);
    const dias = [...libresPorDia.keys()].slice(0, MAX_FILAS);
    const rec = recurso && recurso !== '*' ? recurso : agendas.length === 1 ? agendas[0].id : '*';
    if (dias.length === 0) {
      return botones(`No hay horarios libres para ${s.nombre} en las próximas semanas. Si querés, escribinos y lo vemos.`, [['t:sacar', 'Otro servicio'], ['t:otra', 'Escribir']]);
    }
    return lista(`${s.nombre}${rec !== '*' ? ` con ${agendas.find((a) => a.id === rec)?.nombre ?? ''}` : ''}: ¿qué día?`, 'Ver días', dias.map((f) => {
      const n = libresPorDia.get(f) ?? 0;
      return fila(`t:d:${s.id}:${rec}:${fechaCompacta(f)}`, f === hoy ? `Hoy ${f.slice(8)}/${f.slice(5, 7)}` : diaCorto(f), `${n} ${n === 1 ? 'horario libre' : 'horarios libres'}`);
    }), 'Días');
  }

  /** Los horarios libres de un día, con quién (el primero libre si eligió "con quien sea"). */
  async libresDelDia(q: Pick<QuienEscribe, 'businessId'>, servicioId: string, agendas: { id: string; nombre: string }[], fecha: string, ahora: Date, salvo?: string, tambien?: string[]) {
    const porMinuto = new Map<number, { id: string; nombre: string }>();
    for (const a of agendas) {
      const d = await this.disponibilidad.delDia(q.businessId, { modulo: 'TURNOS', recursoId: a.id, fecha, servicioId, ...(tambien ? { tambien } : {}), ...(salvo ? { salvo } : {}) }, 'publico', ahora);
      for (const f of d.franjas) if (f.libres > 0 && !porMinuto.has(f.inicioMinutos)) porMinuto.set(f.inicioMinutos, a);
    }
    return [...porMinuto.entries()].sort(([a], [b]) => a - b);
  }

  /** Las filas de horarios: 9 y "Más tarde" si hay más de 10. */
  private filasDeHoras(libres: [number, { nombre: string }][], desde: number, idHora: (min: number) => string, idMas: (desde: number) => string, conNombre: boolean) {
    const desdeAca = libres.filter(([m]) => m >= desde);
    const entran = desdeAca.length > MAX_FILAS ? desdeAca.slice(0, MAX_FILAS - 1) : desdeAca;
    const filas = entran.map(([m, a]) => fila(idHora(m), hhmm(m), conNombre ? `Con ${a.nombre}` : undefined));
    if (desdeAca.length > MAX_FILAS) filas.push(fila(idMas(desdeAca[MAX_FILAS - 1][0]), 'Más tarde →', `Desde las ${hhmm(desdeAca[MAX_FILAS - 1][0])}`));
    return filas;
  }

  private async horas(q: QuienEscribe, servicioId: string | undefined, recurso: string | undefined, fecha: string, desde: number, ahora: Date): Promise<Salida | null> {
    const s = await this.servicio(q.businessId, servicioId);
    if (!s) return this.servicios(q);
    if (!esFecha(fecha) || fecha < fechaYMinutos(ahora).fecha) return this.dias(q, s.id, recurso, ahora);
    const agendas = await this.agendasElegidas(q, s, recurso);
    const libres = await this.libresDelDia(q, s.id, agendas, fecha, ahora);
    const rec = recurso ?? '*';
    if (libres.length === 0) {
      return botones(`Ese día ya no quedan horarios para ${s.nombre}.`, [[`t:p:${s.id}:${rec}`, 'Otro día'], ['t:sacar', 'Otro servicio']]);
    }
    const f = fechaCompacta(fecha);
    const filas = this.filasDeHoras(libres, Number.isFinite(desde) ? desde : 0, (m) => `t:h:${s.id}:${rec}:${f}:${m}`, (d) => `t:d:${s.id}:${rec}:${f}:${d}`, rec === '*' && agendas.length > 1);
    return lista(`${s.nombre}, ${diaYHora(fecha, 0).replace(/ a las .*$/, '')}: ¿a qué hora?`, 'Ver horarios', filas, 'Horarios');
  }

  /** El nombre para el turno: el de su ficha (el de su perfil de WhatsApp). Sin nombre, su número. */
  async nombreDe(q: Pick<QuienEscribe, 'businessId' | 'customerId' | 'waId'>): Promise<string> {
    const c = await this.prisma.customer.findFirst({ where: { id: q.customerId, businessId: q.businessId }, select: { firstName: true, lastName: true } });
    const nombre = [c?.firstName, c?.lastName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    return nombre && !nombre.startsWith('+') ? nombre.slice(0, 120) : `+${q.waId}`;
  }

  private async proponer(q: QuienEscribe, servicioId: string | undefined, recurso: string | undefined, fecha: string, minutos: number, ahora: Date): Promise<Salida | null> {
    const s = await this.servicio(q.businessId, servicioId);
    if (!s) return this.servicios(q);
    if (!esFecha(fecha) || !Number.isInteger(minutos)) return this.dias(q, s.id, recurso, ahora);
    const agendas = await this.agendasElegidas(q, s, recurso);
    const libres = await this.libresDelDia(q, s.id, agendas, fecha, ahora);
    const elegido = libres.find(([m]) => m === minutos)?.[1];
    if (!elegido) return this.horasConAviso(q, s.id, recurso ?? '*', fecha, ahora);
    const nombre = await this.nombreDe(q);
    const precio = Number(s.precio);
    const cfg = await this.configDeTurnos(q.businessId);
    const sena = cfg ? calcularSena(precio, cfg.senaPorcentaje, cfg.senaMonto) : 0;
    const extra = [precio > 0 ? `Sale ${fmtPesos(precio)}` : '', sena > 0 ? `con una seña de ${fmtPesos(sena)}` : ''].filter(Boolean).join(', ');
    const pregunta = `¿Te reservo *${s.nombre}* con ${elegido.nombre} el ${diaYHora(fecha, minutos)}${nombre.startsWith('+') ? '' : `, a nombre de ${nombre}`}?${extra ? ` ${extra}.` : ''}`;
    const f = fechaCompacta(fecha);
    return botones(pregunta, [[`t:ok:${s.id}:${elegido.id}:${f}:${minutos}:${ahora.getTime().toString(36)}`, 'Confirmar'], [`t:d:${s.id}:${recurso ?? '*'}:${f}`, 'Otro horario'], ['t:no', 'No, gracias']]);
  }

  private async horasConAviso(q: QuienEscribe, servicioId: string, recurso: string, fecha: string, ahora: Date): Promise<Salida | null> {
    const otra = await this.horas(q, servicioId, recurso, fecha, 0, ahora);
    if (!otra) return null;
    return { ...otra, texto: `Ese horario se acaba de ocupar. ${otra.texto}`, ...(otra.interactivo ? { interactivo: conPrefijo(otra.interactivo, 'Ese horario se acaba de ocupar. ') } : {}) };
  }

  private async reservar(q: QuienEscribe, p: string[], ahora: Date): Promise<Salida | null> {
    const [servicioId, recursoId, f, min, cuando] = p;
    const fecha = fechaDeCompacta(f);
    const minutos = Number(min);
    const propuesta = parseInt(cuando ?? '', 36);
    const s = await this.servicio(q.businessId, servicioId);
    if (!s || !esFecha(fecha) || !Number.isInteger(minutos)) return this.servicios(q);
    // Una propuesta vieja no reserva: se vuelven a mostrar los horarios de ese día (pueden haber cambiado).
    if (!Number.isFinite(propuesta) || ahora.getTime() - propuesta > VIGENCIA_PROPUESTA_MS) {
      const h = await this.horas(q, s.id, recursoId, fecha, 0, ahora);
      return h && { ...h, texto: `Pasó un rato desde que lo elegiste. ${h.texto}`, ...(h.interactivo ? { interactivo: conPrefijo(h.interactivo, 'Pasó un rato desde que lo elegiste. ') } : {}) };
    }
    const agenda = (await this.agendasDe(q.businessId, s.recursoIds)).find((a) => a.id === recursoId);
    if (!agenda) return this.conQuien(q, s.id, ahora);
    const nombre = await this.nombreDe(q);
    // La misma propuesta tocada dos veces es el mismo turno: el motor devuelve la reserva que ya hizo con esta clave.
    const clave = `wab:${createHash('sha256').update(`${q.businessId}|${q.waId}|${p.join('|')}`).digest('hex').slice(0, 40)}`;
    const r = await this.sacarTurno(q, { servicioId: s.id, recursoId: agenda.id, fecha, minutos, nombre }, clave, ahora);
    return { texto: await this.resumenDelTurnoSacado(q, r, s.nombre, agenda.nombre), hecho: 'reservado' };
  }

  /**
   * Saca el turno por el mismo camino que la reserva del sitio, a nombre de quien escribe y con su número de WhatsApp
   * (también lo usa el formulario de WhatsApp, flows/). `clave`: la de idempotencia (el mismo pedido, el mismo turno).
   */
  async sacarTurno(q: Pick<QuienEscribe, 'businessId' | 'customerId' | 'waId'>, t: { servicioId: string; recursoId: string; fecha: string; minutos: number; nombre: string }, clave: string, ahora: Date): Promise<Reserva> {
    return this.agenda.reservas.reservar(
      q.businessId,
      { modulo: 'TURNOS', recursoId: t.recursoId, servicioId: t.servicioId, fecha: t.fecha, inicioMinutos: t.minutos, datos: { canal: 'whatsapp', waId: q.waId } },
      clave,
      { nombre: t.nombre, telefono: `+${q.waId}` },
      // Los botones no preguntan la dirección: el turno queda marcado y el resumen se la pide (resumenDelTurnoSacado).
      (await this.vaADomicilio(q.businessId)) ? DOMICILIO_POR_WHATSAPP : undefined,
      q.customerId,
      ahora,
    );
  }

  private async vaADomicilio(businessId: string): Promise<boolean> {
    return soloADomicilio(await this.prisma.business.findUnique({ where: { id: businessId }, select: { operatesPhysical: true, operatesOnline: true } }));
  }

  /** "¡Listo! Te reservé…", la seña (con el link de Mercado Pago si se cobra online) y el link del turno. */
  async resumenDelTurnoSacado(q: Pick<QuienEscribe, 'businessId' | 'slug'>, r: Reserva, servicio: string, con: string): Promise<string> {
    return [
      r.estado === 'CONFIRMADA'
        ? `¡Listo! Te reservé *${servicio}* con ${con} el ${cuandoEs(r)}. Tu código es ${r.codigo}.`
        : `¡Listo! Pedí tu turno de *${servicio}* con ${con} el ${cuandoEs(r)} (código ${r.codigo}). El negocio lo confirma y te avisa.`,
      ...(r.notas === DOMICILIO_POR_WHATSAPP ? ['Es a domicilio: contestá este mensaje con tu dirección (calle, número y barrio) así el negocio sabe a dónde ir.'] : []),
      ...(await this.lineaDeSena(q, r)),
      `Tu turno (para verlo, cambiarlo o cancelarlo): ${this.linkDelTurno(q, r)}`,
    ].join('\n\n');
  }

  /** El turno que se acaba de sacar con el formulario: el mismo resumen que con los botones. */
  private async sacadoConElFormulario(q: QuienEscribe, id: string | undefined): Promise<Salida> {
    const t = await this.turnoSuyo(q, id);
    if (!t) return TurnosPorBotones.NO_ENCONTRADO;
    const servicio = t.servicio && typeof t.servicio === 'object' ? (t.servicio as { nombre?: unknown }).nombre : null;
    const con = (await this.nombreDeAgenda(q.businessId, t.recursoId)) ?? 'el equipo';
    return { texto: await this.resumenDelTurnoSacado(q, t, typeof servicio === 'string' ? servicio : 'tu turno', con), hecho: 'reservado' };
  }

  private async lineaDeSena(q: Pick<QuienEscribe, 'businessId'>, r: Reserva): Promise<string[]> {
    const falta = Math.max(0, Number(r.sena) - Number(r.pagado));
    if (falta <= 0) return [];
    const sena = this.agenda.sena;
    if (sena && (await sena.cobraOnline(q.businessId, 'TURNOS').catch(() => false))) {
      try {
        const { url, monto } = await sena.pagar(q.businessId, r);
        return [`Para asegurarlo, pagá la seña de ${fmtPesos(monto)} con Mercado Pago: ${url}`];
      } catch {
        return [`La seña de ${fmtPesos(falta)} la podés pagar desde el link de tu turno.`];
      }
    }
    return [`La seña es de ${fmtPesos(falta)}: coordinala con el negocio.`];
  }

  private linkDelTurno(q: Pick<QuienEscribe, 'slug'>, r: Pick<Reserva, 'tokenAcceso'>): string {
    return `https://${q.slug}.orbita.site${RUTA_MI_RESERVA.TURNOS}/${r.tokenAcceso}`;
  }

  configDeTurnos(businessId: string) {
    return this.prisma.reservaConfig.findUnique({
      where: { businessId_modulo: { businessId, modulo: 'TURNOS' } },
      select: { senaPorcentaje: true, senaMonto: true, senaReembolsable: true, cancelacionHastaHoras: true, reprogramacionHastaHoras: true, reprogramacionesMaximas: true },
    });
  }

  // ── Los turnos que ya tiene ────────────────────────────────────────────────

  /** Un turno de esta persona: del negocio, de Turnos, y sacado por WhatsApp desde este número o con este teléfono. */
  private async turnoSuyo(q: QuienEscribe, id: string | undefined): Promise<Reserva | null> {
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const r = await this.prisma.reserva.findFirst({ where: { id, businessId: q.businessId, modulo: 'TURNOS' } });
    if (!r) return null;
    const datos = r.datos && typeof r.datos === 'object' ? (r.datos as { waId?: unknown }) : {};
    return (typeof datos.waId === 'string' && mismoTelefono(datos.waId, q.waId)) || mismoNumero(r.clienteTelefono, q.waId) ? r : null;
  }

  private static NO_ENCONTRADO: Salida = { texto: 'No encontré ese turno. Si lo sacaste en el sitio, lo manejás desde el link del email de confirmación.' };

  private async nombreDeAgenda(businessId: string, recursoId: string): Promise<string | null> {
    const a = await this.prisma.reservaRecurso.findFirst({ where: { id: recursoId, businessId }, select: { nombre: true } });
    return a?.nombre ?? null;
  }

  private async descripcion(r: Reserva): Promise<string> {
    const servicio = r.servicio && typeof r.servicio === 'object' ? (r.servicio as { nombre?: unknown }).nombre : null;
    const con = await this.nombreDeAgenda(r.businessId, r.recursoId);
    return `${typeof servicio === 'string' ? `*${servicio}* ` : ''}${con ? `con ${con} ` : ''}el ${cuandoEs(r)}`;
  }

  private async misTurnos(q: QuienEscribe, ahora: Date): Promise<Salida> {
    const candidatos = await this.prisma.reserva.findMany({
      where: {
        businessId: q.businessId, modulo: 'TURNOS', estado: { in: ['PENDIENTE', 'CONFIRMADA'] }, fin: { gte: ahora },
        OR: [{ datos: { path: ['waId'], equals: q.waId } }, { clienteTelefono: { endsWith: finalDelTelefono(q.waId) } }],
      },
      orderBy: { inicio: 'asc' },
      take: 500,
    });
    const turnos = candidatos.filter((t) => (t.datos as { waId?: unknown } | null)?.waId === q.waId || mismoNumero(t.clienteTelefono, q.waId)).slice(0, MAX_FILAS);
    if (turnos.length === 0) {
      return q.avanzado
        ? botones('No tenés turnos próximos con este número.', [['t:sacar', 'Sacar un turno'], ['t:fin', 'Listo']])
        : { texto: `No tenés turnos próximos con este número. Para sacar uno: https://${q.slug}.orbita.site/reserva` };
    }
    const filas = await Promise.all(turnos.map(async (t) => {
      const servicio = t.servicio && typeof t.servicio === 'object' ? (t.servicio as { nombre?: unknown }).nombre : null;
      const { fecha, minutos } = fechaYMinutos(t.inicio);
      return fila(`t:v:${t.id}`, `${diaCorto(fecha)} ${hhmm(minutos)}`, [typeof servicio === 'string' ? servicio : '', ETIQUETA[t.estado]].filter(Boolean).join(' · '));
    }));
    return lista(turnos.length === 1 ? 'Tenés este turno:' : 'Tus próximos turnos:', 'Ver turnos', filas, 'Turnos');
  }

  private async unTurno(q: QuienEscribe, id: string | undefined, ahora: Date): Promise<Salida> {
    const t = await this.turnoSuyo(q, id);
    if (!t) return TurnosPorBotones.NO_ENCONTRADO;
    const texto = `Tu turno: ${await this.descripcion(t)} (${ETIQUETA[t.estado].toLowerCase()}).`;
    if (t.estado !== 'PENDIENTE' && t.estado !== 'CONFIRMADA') return { texto };
    const cfg = await this.configDeTurnos(q.businessId);
    const pol = cfg ? this.agenda.reservas.politica(t, cfg, ahora) : null;
    const opciones: [string, string][] = [];
    if (pol?.puedeReprogramar) opciones.push([`t:r:${t.id}`, 'Cambiar horario']);
    if (pol?.puedeCancelar) opciones.push([`t:c:${t.id}`, 'Cancelar turno']);
    opciones.push(['t:fin', 'Listo']);
    return botones(`${texto}${pol?.motivo ? `\n\n${pol.motivo}` : ''}`, opciones);
  }

  /** "Confirmo, voy" del recordatorio: queda anotado en el historial del turno (lo ve el negocio). */
  private async voy(q: QuienEscribe, id: string | undefined, ahora: Date): Promise<Salida> {
    const t = await this.turnoSuyo(q, id);
    if (!t) return TurnosPorBotones.NO_ENCONTRADO;
    if (t.estado === 'CANCELADA') return botones('Ese turno está cancelado. ¿Sacamos otro?', [['t:sacar', 'Sacar un turno'], ['t:fin', 'No, gracias']]);
    if (t.estado !== 'PENDIENTE' && t.estado !== 'CONFIRMADA') return { texto: `Ese turno está ${ETIQUETA[t.estado].toLowerCase()}.` };
    if (t.inicio <= ahora) return { texto: '¡Gracias! Te esperamos.' };
    const ya = await this.prisma.reservaHistorial.findFirst({ where: { reservaId: t.id, businessId: q.businessId, quien: 'CLIENTE', datos: { path: ['asistencia'], equals: 'confirmada' } }, select: { id: true } });
    if (!ya) {
      await this.prisma.reservaHistorial.create({
        data: { businessId: q.businessId, reservaId: t.id, de: t.estado, a: t.estado, quien: 'CLIENTE', motivo: 'Confirmó que va (WhatsApp).', datos: { asistencia: 'confirmada' } as Prisma.InputJsonValue },
      });
    }
    return { texto: `¡Gracias por confirmar! Te esperamos el ${cuandoEs(t)}.`, hecho: 'asistencia' };
  }

  private async preguntarCancelar(q: QuienEscribe, id: string | undefined, ahora: Date): Promise<Salida> {
    const t = await this.turnoSuyo(q, id);
    if (!t) return TurnosPorBotones.NO_ENCONTRADO;
    if (t.estado === 'CANCELADA') return { texto: 'Ese turno ya estaba cancelado.' };
    if (t.estado !== 'PENDIENTE' && t.estado !== 'CONFIRMADA') return { texto: `Ese turno está ${ETIQUETA[t.estado].toLowerCase()}: no hay nada para cancelar.` };
    const cfg = await this.configDeTurnos(q.businessId);
    const pol = cfg ? this.agenda.reservas.politica(t, cfg, ahora) : null;
    const que = await this.descripcion(t);
    if (!pol?.puedeCancelar) {
      return {
        texto: `${pol?.motivo ?? 'Ese turno ya no se puede cancelar por acá.'} Ya le avisé al equipo: te van a responder por este chat.`,
        derivar: `Quiere cancelar su turno ${que} (${t.codigo}), fuera de las reglas de cancelación.`,
      };
    }
    const sena = Number(t.pagado) > 0 ? (pol.senaSiCancela === 'DEVUELTA' ? ' La seña se te devuelve.' : ' La seña no se devuelve.') : '';
    return botones(`¿Cancelo tu turno ${que}?${sena}`, [[`t:cok:${t.id}`, 'Sí, cancelar'], ...(pol.puedeReprogramar ? [[`t:r:${t.id}`, 'Mejor lo cambio'] as [string, string]] : []), ['t:fin', 'No, lo mantengo']]);
  }

  private async cancelar(q: QuienEscribe, id: string | undefined, ahora: Date): Promise<Salida> {
    const t = await this.turnoSuyo(q, id);
    if (!t) return TurnosPorBotones.NO_ENCONTRADO;
    if (t.estado === 'CANCELADA') return { texto: 'Listo, ese turno está cancelado.' };
    const que = await this.descripcion(t);
    const r = await this.agenda.reservas.cancelar(q.businessId, { id: t.id }, { actor: 'CLIENTE', motivo: 'Cancelado por WhatsApp.' }, ahora);
    const sena = r.sena === 'DEVUELTA' ? ' La seña se te devuelve: el negocio te la reintegra.' : r.sena === 'PERDIDA' ? ' La seña no se devuelve.' : '';
    const texto = `Listo, cancelé tu turno ${que}.${sena}`;
    return q.avanzado ? { ...botones(`${texto} ¿Querés sacar otro?`, [['t:sacar', 'Sacar otro turno'], ['t:fin', 'No, gracias']]), hecho: 'cancelado' } : { texto, hecho: 'cancelado' };
  }

  // ── Cambiar de horario ─────────────────────────────────────────────────────

  /** El turno a mover, si se puede: si no, qué decirle (y, fuera de regla, pasarlo a una persona). */
  private async paraCambiar(q: QuienEscribe, id: string | undefined, ahora: Date): Promise<{ t: Reserva } | { salida: Salida }> {
    const t = await this.turnoSuyo(q, id);
    if (!t) return { salida: TurnosPorBotones.NO_ENCONTRADO };
    if (t.estado !== 'PENDIENTE' && t.estado !== 'CONFIRMADA') return { salida: { texto: `Ese turno está ${ETIQUETA[t.estado].toLowerCase()}: no se puede cambiar.` } };
    // Sin el Avanzado, se cambia desde la página del turno (la misma del recordatorio).
    if (!q.avanzado) return { salida: { texto: `Elegí el nuevo horario desde tu turno: ${this.linkDelTurno(q, t)}` } };
    const cfg = await this.configDeTurnos(q.businessId);
    const pol = cfg ? this.agenda.reservas.politica(t, cfg, ahora) : null;
    if (!pol?.puedeReprogramar) {
      return {
        salida: {
          texto: `${pol?.motivo ?? 'Ese turno ya no se puede cambiar por acá.'} Ya le avisé al equipo: te van a responder por este chat.`,
          derivar: `Quiere cambiar su turno ${await this.descripcion(t)} (${t.codigo}), fuera de las reglas para reprogramar.`,
        },
      };
    }
    if (!t.servicioId) return { salida: { texto: `Elegí el nuevo horario desde tu turno: ${this.linkDelTurno(q, t)}` } };
    return { t };
  }

  private async cambiarDias(q: QuienEscribe, id: string | undefined, ahora: Date): Promise<Salida> {
    const x = await this.paraCambiar(q, id, ahora);
    if ('salida' in x) return x.salida;
    const { t } = x;
    const hoy = fechaYMinutos(ahora).fecha;
    const r = await this.disponibilidad.rango(q.businessId, { modulo: 'TURNOS', recursoId: t.recursoId, desde: hoy, hasta: sumarDias(hoy, DIAS_A_MIRAR - 1), servicioId: t.servicioId!, tambien: deMasDe(t.servicio), salvo: t.id }, 'publico', ahora);
    const dias = r.dias.filter((d) => d.libres > 0).slice(0, MAX_FILAS);
    if (dias.length === 0) return { texto: `No hay otros horarios libres en las próximas semanas. Tu turno sigue el ${cuandoEs(t)}.` };
    return lista(`¿Para qué día lo paso? (Hoy lo tenés el ${cuandoEs(t)}.)`, 'Ver días', dias.map((d) => fila(`t:rd:${t.id}:${fechaCompacta(d.fecha)}`, d.fecha === hoy ? 'Hoy' : diaCorto(d.fecha), `${d.libres} ${d.libres === 1 ? 'horario libre' : 'horarios libres'}`)), 'Días');
  }

  private async cambiarHoras(q: QuienEscribe, id: string | undefined, fecha: string, desde: number, ahora: Date): Promise<Salida> {
    const x = await this.paraCambiar(q, id, ahora);
    if ('salida' in x) return x.salida;
    const { t } = x;
    if (!esFecha(fecha) || fecha < fechaYMinutos(ahora).fecha) return this.cambiarDias(q, t.id, ahora);
    const agenda = { id: t.recursoId, nombre: (await this.nombreDeAgenda(q.businessId, t.recursoId)) ?? '' };
    const libres = await this.libresDelDia(q, t.servicioId!, [agenda], fecha, ahora, t.id, deMasDe(t.servicio));
    if (libres.length === 0) return botones('Ese día ya no quedan horarios.', [[`t:r:${t.id}`, 'Otro día'], ['t:fin', 'Lo dejo como está']]);
    const f = fechaCompacta(fecha);
    const filas = this.filasDeHoras(libres, Number.isFinite(desde) ? desde : 0, (m) => `t:rh:${t.id}:${f}:${m}`, (d) => `t:rd:${t.id}:${f}:${d}`, false);
    return lista('¿A qué hora?', 'Ver horarios', filas, 'Horarios');
  }

  private async proponerCambio(q: QuienEscribe, id: string | undefined, fecha: string, minutos: number, ahora: Date): Promise<Salida> {
    const x = await this.paraCambiar(q, id, ahora);
    if ('salida' in x) return x.salida;
    const { t } = x;
    if (!esFecha(fecha) || !Number.isInteger(minutos)) return this.cambiarDias(q, t.id, ahora);
    return botones(`¿Paso tu turno del ${cuandoEs(t)} al ${diaYHora(fecha, minutos)}?`, [[`t:rok:${t.id}:${fechaCompacta(fecha)}:${minutos}`, 'Sí, cambiarlo'], [`t:r:${t.id}`, 'Otro horario'], ['t:fin', 'Lo dejo como está']]);
  }

  private async cambiar(q: QuienEscribe, id: string | undefined, fecha: string, minutos: number, ahora: Date): Promise<Salida> {
    const x = await this.paraCambiar(q, id, ahora);
    if ('salida' in x) return x.salida;
    const { t } = x;
    if (!esFecha(fecha) || !Number.isInteger(minutos)) return this.cambiarDias(q, t.id, ahora);
    // Ya está ahí (tocó dos veces): no cuenta como otra reprogramación.
    const actual = fechaYMinutos(t.inicio);
    if (actual.fecha === fecha && actual.minutos === minutos) return { texto: `Listo, tu turno quedó el ${cuandoEs(t)}.` };
    const r = await this.agenda.reservas.reprogramar(q.businessId, { id: t.id }, { fecha, inicioMinutos: minutos }, { actor: 'CLIENTE' }, ahora);
    return { texto: `Listo, pasé tu turno al ${cuandoEs(r)}. ¡Te esperamos!`, hecho: 'cambiado' };
  }
}

/** El mismo interactivo con un aviso adelante del texto. */
function conPrefijo(interactivo: Record<string, unknown>, aviso: string): Record<string, unknown> {
  const body = interactivo.body as { text?: string } | undefined;
  return { ...interactivo, body: { text: corto(`${aviso}${body?.text ?? ''}`, 1024) } };
}
