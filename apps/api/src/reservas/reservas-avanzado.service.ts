import { SERVICIO_RESERVADO } from './reservas-avisos.service';
import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import type { Prisma, ReservaEstado } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { tieneAvanzadoDeTurnos } from '../subscriptions/limites-turnos';
import { ReservasMembresiasService } from './reservas-membresias.service';
import type { TurnoAMirar } from './dominio/membresias-turnos';
import { esCanje, faltasPendientes, leerAvanzado, sumaEnLaTarjeta, tarjetaDe, usaSellos, type AvanzadoTurnos, type ReservaDeCliente, type Tarjeta } from './dominio/avanzado-turnos';

// El Avanzado de Turnos que aplica el motor (dominio/avanzado-turnos.ts dice qué
// es cada cosa): la tarjeta de fidelidad, la regla para quien falta y la lista
// de "te toca volver". ReservasService lo llama al crear o confirmar una reserva
// de Turnos con la persona ya identificada; el aviso de "te toca volver" lo
// manda WhatsappRecordatoriosService con el disparo de cada 5 minutos.
//
// La persona es la ficha de cliente (`clienteId`): la arma vincularCliente con
// el teléfono o el email que dejó al reservar, igual que Clientes del panel.
// Sin ficha (una reserva sin datos) no hay tarjeta ni faltas que mirar.
//
// La tarjeta y "te toca volver" son del Avanzado (subscriptions/limites-turnos.ts):
// sin él no se aplican, aunque hayan quedado prendidas de la prueba gratis. La
// regla para quien falta va en todos los planes. Nada se borra: los sellos salen
// de los turnos, así que si vuelve a contratarlo cada uno tiene los que juntó.
//
// La membresía por mes va antes que la tarjeta: un turno incluido ya sale 0 y no gasta el premio
// (reservas-membresias.service.ts).
//
// Si el negocio eligió puntos en vez de sellos, acá no pasa nada con la tarjeta:
// eso es de reservas-puntos.service.ts.

/** Lo que cambia de una reserva nueva por el Avanzado. */
export interface Ajuste {
  precio: number;
  sena: number;
  /** Queda a confirmar por el negocio aunque confirme solo (la persona tiene faltas). */
  pendiente: boolean;
  /** Lo que se agrega a `Reserva.datos` (la marca de canje o la de la membresía), o null. */
  datos: Record<string, unknown> | null;
  /** Para la nota interna: por qué cambió (la ve el negocio). */
  nota: string | null;
}

/** Un cliente al que le toca volver por un servicio. */
export interface ParaVolver {
  /** La última vez que se atendió ese servicio: en esa reserva queda la marca del aviso. */
  reservaId: string;
  businessId: string;
  clienteId: string;
  clienteNombre: string;
  clienteTelefono: string | null;
  clienteEmail: string | null;
  servicioId: string;
  servicioNombre: string;
  /** AAAA-MM-DD de esa última visita. */
  fecha: string;
  /** Cada cuántos días le conviene volver (lo que configuró el negocio). */
  dias: number;
  /** Cuándo se le avisó, si ya se le avisó. */
  avisadoEn: string | null;
}

/** Hasta dónde para atrás se mira: a quien se le pasó el momento hace más de esto ya no se le escribe. */
const VENTANA_DIAS = 30;
const MAX_POR_NEGOCIO = 200;
const EN_PIE: ReservaEstado[] = ['RETENIDA', 'PENDIENTE', 'CONFIRMADA', 'COMPLETADA'];

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const redondear = (n: number) => Math.round(n);

@Injectable()
export class ReservasAvanzadoService {
  constructor(
    private readonly prisma: PrismaService,
    // Las membresías por mes. Opcional para los tests que arman el service a mano.
    @Optional() private readonly membresias?: ReservasMembresiasService,
  ) {}

  /** La configuración del Avanzado de un negocio (de fábrica si no usa Turnos), con apagado lo que no tiene contratado. */
  async de(businessId: string): Promise<AvanzadoTurnos> {
    return (await this.conDatos(businessId)).av;
  }

  /** Lo mismo, con los `datos` de la config de donde salió (los puntos miran ahí qué fichas están unidas). */
  async conDatos(businessId: string): Promise<{ av: AvanzadoTurnos; datos: unknown }> {
    const c = await this.prisma.reservaConfig.findUnique({ where: { businessId_modulo: { businessId, modulo: 'TURNOS' } }, select: { datos: true } });
    return { av: await this.loQueAplica(businessId, leerAvanzado(c?.datos)), datos: c?.datos ?? null };
  }

  /** Apaga la tarjeta y "te toca volver" si el negocio no tiene el Avanzado. Si ya estaban apagados, ni pregunta. */
  private async loQueAplica(businessId: string, av: AvanzadoTurnos): Promise<AvanzadoTurnos> {
    if (!av.fidelidad.activa && !av.mantenimiento.activa) return av;
    if (await tieneAvanzadoDeTurnos(this.prisma, businessId)) return av;
    return { ...av, fidelidad: { ...av.fidelidad, activa: false }, mantenimiento: { ...av.mantenimiento, activa: false } };
  }

  /** Un turno cambió de día, de hora o de persona: la membresía puede cubrirlo o dejar de cubrirlo. */
  async trasMoverse(r: { id: string; businessId: string; clienteId: string | null }): Promise<void> {
    if (r.clienteId) await this.membresias?.revisarTurnos(r.businessId, r.clienteId, r.id);
  }

  private reservasDe(businessId: string, clienteId: string, salvo?: string): Promise<ReservaDeCliente[]> {
    return this.prisma.reserva.findMany({
      where: { businessId, modulo: 'TURNOS', clienteId, ...(salvo ? { id: { not: salvo } } : {}) },
      select: { estado: true, servicioId: true, inicio: true, datos: true },
      orderBy: { inicio: 'desc' },
      take: 500,
    });
  }

  /**
   * Lo que cambia una reserva nueva de Turnos de esta persona. Primero la
   * membresía (el turno incluido sale 0); si no, el canje de la tarjeta (el
   * turno de premio sale gratis o con descuento, y la seña baja con el precio);
   * después la regla de faltas, que solo vale para lo que se reserva desde el
   * sitio: desde el panel decide el negocio.
   *
   * Tira 403 si la persona juntó las faltas que el negocio puso de tope.
   */
  async ajustar(
    businessId: string,
    datosConfig: unknown,
    x: { clienteId: string; servicioId: string | null; precio: number; sena: number; origen: 'TIENDA' | 'PANEL'; precioManual?: boolean; salvo?: string; /** Cuándo y con quién: sin esto no se mira la membresía. */ turno?: Omit<TurnoAMirar, 'servicioId'> },
  ): Promise<Ajuste> {
    const av = await this.loQueAplica(businessId, leerAvanzado(datosConfig));
    const conFaltas = av.ausencias.activa && x.origen === 'TIENDA';
    const porMembresia = x.turno && !x.precioManual
      ? await this.membresias?.paraTurno(businessId, datosConfig, { clienteId: x.clienteId, turno: { ...x.turno, servicioId: x.servicioId }, precio: x.precio, sena: x.sena, salvo: x.salvo }) ?? null
      : null;
    const sinCambios: Ajuste = porMembresia
      ? { precio: porMembresia.precio, sena: porMembresia.sena, pendiente: false, datos: { membresia: porMembresia.marca }, nota: porMembresia.nota }
      : { precio: x.precio, sena: x.sena, pendiente: false, datos: null, nota: null };
    // Con la membresía no se usa además el premio de la tarjeta: queda para otro turno.
    const conTarjeta = !porMembresia && usaSellos(av.fidelidad) && !x.precioManual && sumaEnLaTarjeta(av.fidelidad, x.servicioId);
    if (!conFaltas && !conTarjeta) return sinCambios;

    const reservas = await this.reservasDe(businessId, x.clienteId, x.salvo);
    const a: Ajuste = { ...sinCambios };
    const notas: string[] = sinCambios.nota ? [sinCambios.nota] : [];

    if (conTarjeta && tarjetaDe(av.fidelidad, reservas).premioListo) {
      const precio = redondear((x.precio * (100 - av.fidelidad.premio)) / 100);
      a.sena = x.precio > 0 ? Math.min(precio, redondear((x.sena * precio) / x.precio)) : 0;
      a.precio = precio;
      a.datos = { fidelidad: { canje: true, premio: av.fidelidad.premio, precioLista: x.precio } };
      notas.push(av.fidelidad.premio === 100 ? 'Turno gratis por la tarjeta de fidelidad.' : `Turno con ${av.fidelidad.premio}% de descuento por la tarjeta de fidelidad.`);
    }

    if (conFaltas) {
      const faltas = faltasPendientes(reservas);
      if (faltas > 0 && av.ausencias.bloquearTras > 0 && faltas >= av.ausencias.bloquearTras) {
        throw new ForbiddenException('No pudimos tomar tu turno por internet: escribile al negocio y lo coordinan.');
      }
      if (faltas > 0) {
        a.pendiente = true;
        a.sena = Math.max(a.sena, redondear((a.precio * av.ausencias.senaPct) / 100));
        notas.push(`Faltó sin avisar ${faltas === 1 ? 'una vez' : `${faltas} veces`}: este turno queda a confirmar${a.sena > 0 ? ' y con seña' : ''}.`);
      }
    }

    a.nota = notas.length ? notas.join(' ') : null;
    return a;
  }

  /** La tarjeta de la persona de una reserva (Mi turno del sitio), o null si el negocio no la usa o no hay ficha. */
  async tarjetaDeReserva(businessId: string, r: { clienteId: string | null; servicioId: string | null; datos: unknown }): Promise<(Tarjeta & { premio: number; canje: boolean; suma: boolean }) | null> {
    if (!r.clienteId) return null;
    const av = await this.de(businessId);
    if (!usaSellos(av.fidelidad)) return null;
    const t = tarjetaDe(av.fidelidad, await this.reservasDe(businessId, r.clienteId));
    return { ...t, premio: av.fidelidad.premio, canje: esCanje(r.datos), suma: sumaEnLaTarjeta(av.fidelidad, r.servicioId) };
  }

  /** La tarjeta de cada cliente (por `clienteId`, que es la clave de Clientes cuando hay ficha). Vacío si no se usa. */
  async tarjetas(businessId: string): Promise<Record<string, Tarjeta>> {
    const av = await this.de(businessId);
    if (!usaSellos(av.fidelidad)) return {};
    const filas = await this.prisma.reserva.findMany({
      where: { businessId, modulo: 'TURNOS', clienteId: { not: null }, estado: { in: ['COMPLETADA', 'PENDIENTE', 'CONFIRMADA'] } },
      select: { clienteId: true, estado: true, servicioId: true, inicio: true, datos: true },
      take: 20_000,
    });
    const por = new Map<string, ReservaDeCliente[]>();
    for (const f of filas) {
      const lista = por.get(f.clienteId!) ?? [];
      lista.push(f);
      por.set(f.clienteId!, lista);
    }
    const out: Record<string, Tarjeta> = {};
    for (const [id, lista] of por) {
      const t = tarjetaDe(av.fidelidad, lista);
      if (t.sellos > 0 || t.premioListo) out[id] = t;
    }
    return out;
  }

  /**
   * A quiénes les toca volver: su última visita de un servicio con "volver cada
   * N días" fue hace N días o más (y no más de N + VENTANA_DIAS), y desde
   * entonces no volvieron ni tienen otro turno dado. `conAvisados` también
   * trae a los que ya se les avisó (la lista del panel); el envío los saltea.
   */
  async paraVolver(businessId: string, ahora = new Date(), conAvisados = true): Promise<ParaVolver[]> {
    const av = await this.de(businessId);
    const entradas = Object.entries(av.mantenimiento.dias);
    if (!av.mantenimiento.activa || entradas.length === 0) return [];
    const dia = 86_400_000;
    const candidatas = (
      await Promise.all(
        entradas.map(([servicioId, dias]) =>
          this.prisma.reserva.findMany({
            where: {
              businessId, modulo: 'TURNOS', estado: 'COMPLETADA', servicioId, clienteId: { not: null },
              inicio: { lte: new Date(ahora.getTime() - dias * dia), gte: new Date(ahora.getTime() - (dias + VENTANA_DIAS) * dia) },
            },
            select: { id: true, clienteId: true, clienteNombre: true, clienteTelefono: true, clienteEmail: true, servicio: true, inicio: true, fecha: true, datos: true },
            orderBy: { inicio: 'desc' },
            take: MAX_POR_NEGOCIO,
          }).then((l) => l.map((r) => ({ ...r, servicioId, dias }))),
        ),
      )
    ).flat();
    if (candidatas.length === 0) return [];

    // Lo que pasó después de cada una: si la persona volvió (o tiene otro turno dado), no le toca.
    const clientes = [...new Set(candidatas.map((c) => c.clienteId!))];
    const desde = new Date(Math.min(...candidatas.map((c) => c.inicio.getTime())));
    const despues = await this.prisma.reserva.findMany({
      where: { businessId, modulo: 'TURNOS', clienteId: { in: clientes }, estado: { in: EN_PIE }, inicio: { gt: desde } },
      select: { id: true, clienteId: true, inicio: true },
    });
    const vuelta = (c: (typeof candidatas)[number]) => despues.some((d) => d.clienteId === c.clienteId && d.id !== c.id && d.inicio > c.inicio);

    const vistos = new Set<string>();
    const out: ParaVolver[] = [];
    for (const c of candidatas.sort((x, y) => y.inicio.getTime() - x.inicio.getTime())) {
      // Una persona, un aviso: si le tocan dos servicios, va el de la visita más reciente.
      if (vistos.has(c.clienteId!) || vuelta(c)) continue;
      vistos.add(c.clienteId!);
      const avisadoEn = typeof obj(obj(c.datos)?.volver)?.en === 'string' ? (obj(obj(c.datos)?.volver)!.en as string) : null;
      if (!conAvisados && avisadoEn) continue;
      out.push({
        reservaId: c.id, businessId, clienteId: c.clienteId!, clienteNombre: c.clienteNombre, clienteTelefono: c.clienteTelefono, clienteEmail: c.clienteEmail,
        servicioId: c.servicioId, servicioNombre: typeof obj(c.servicio)?.nombre === 'string' ? (obj(c.servicio)!.nombre as string) : 'tu turno',
        fecha: c.fecha, dias: c.dias, avisadoEn,
      });
    }
    return out;
  }

  /** Los negocios con "te toca volver" prendido y el Avanzado contratado (para el disparo de cada 5 minutos). */
  async negociosConVolver(): Promise<string[]> {
    const configs = await this.prisma.reservaConfig.findMany({ where: { modulo: 'TURNOS', activo: true }, select: { businessId: true, datos: true } });
    const prendidos = configs.filter((c) => { const m = leerAvanzado(c.datos).mantenimiento; return m.activa && Object.keys(m.dias).length > 0; }).map((c) => c.businessId);
    const conAvanzado = await Promise.all(prendidos.map((id) => tieneAvanzadoDeTurnos(this.prisma, id)));
    return prendidos.filter((_, i) => conAvanzado[i]);
  }

  /** Deja anotado en la última visita que ya se avisó (y si salió): no se vuelve a avisar por esa visita. */
  async marcarAvisado(businessId: string, reservaId: string, ok: boolean, ahora = new Date()): Promise<void> {
    const r = await this.prisma.reserva.findFirst({ where: { id: reservaId, businessId }, select: { datos: true } });
    if (!r) return;
    const datos = { ...(obj(r.datos) ?? {}), volver: { en: ahora.toISOString(), ok } };
    await this.prisma.reserva.updateMany({ where: { id: reservaId, businessId }, data: { datos: datos as Prisma.InputJsonValue } });
  }

  /** Nombre y subdominio del negocio: el mensaje dice dónde se atendió y el botón lleva a su página de reservas. */
  async negocio(businessId: string): Promise<{ nombre: string; subdominio: string; /** Lo que se le manda a la persona no nombra el servicio (psicología). */ servicioReservado: boolean } | null> {
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true, subrubros: true } });
    return b ? { nombre: b.name, subdominio: b.subdomain, servicioReservado: b.subrubros.some((s) => SERVICIO_RESERVADO.has(s)) } : null;
  }
}
