import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ReservasCalendariosService } from '../../src/reservas/calendarios/reservas-calendarios.service';
import { instante } from '../../src/reservas/dominio/tiempo';
import { ReservasCatalogoService } from '../../src/reservas/reservas-catalogo.service';
import { ReservasPanelController } from '../../src/reservas/reservas-panel.controller';
import { PERMISSION_KEY } from '../../src/common/decorators/require-permission.decorator';

// La sincronización con el calendario de Airbnb, sin base y sin internet: qué
// bloqueos quedan después de cada corrida, y qué pasa cuando algo falla.

const BIZ = 'biz-1';
const AHORA = instante('2026-11-25', 10 * 60);
const URL_OK = 'https://www.airbnb.com.ar/calendar/ical/123.ics?s=abc';

type Fila = Record<string, unknown>;

/** Lo mínimo de los `where` de Prisma que usa el service: igualdad, in, not, lt/gt/lte/gte, null y OR. */
function coincide(fila: Fila, where: Fila | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([k, v]) => {
    if (k === 'OR') return (v as Fila[]).some((w) => coincide(fila, w));
    const x = fila[k];
    if (v === null || typeof v !== 'object' || v instanceof Date) return v instanceof Date ? (x as Date)?.getTime() === v.getTime() : x === v;
    const c = v as Record<string, unknown>;
    const num = (y: unknown) => (y instanceof Date ? y.getTime() : (y as number));
    if ('in' in c && !(c.in as unknown[]).includes(x)) return false;
    if ('not' in c && x === c.not) return false;
    if ('lt' in c && !(x != null && num(x) < num(c.lt))) return false;
    if ('lte' in c && !(x != null && num(x) <= num(c.lte))) return false;
    if ('gt' in c && !(x != null && num(x) > num(c.gt))) return false;
    if ('gte' in c && !(x != null && num(x) >= num(c.gte))) return false;
    return true;
  });
}

function tabla(filas: Fila[]) {
  let n = 0;
  return {
    filas,
    findMany: jest.fn(async (a: { where?: Fila; take?: number; orderBy?: unknown } = {}) => {
      const r = filas.filter((f) => coincide(f, a.where));
      return a.take ? r.slice(0, a.take) : r;
    }),
    findFirst: jest.fn(async (a: { where?: Fila } = {}) => filas.find((f) => coincide(f, a.where)) ?? null),
    count: jest.fn(async (a: { where?: Fila } = {}) => filas.filter((f) => coincide(f, a.where)).length),
    create: jest.fn(async (a: { data: Fila }) => { const f = { id: `id-${++n}`, createdAt: AHORA, activo: true, ultimaSync: null, ultimoError: null, ...a.data }; filas.push(f); return f; }),
    createMany: jest.fn(async (a: { data: Fila[] }) => { for (const d of a.data) filas.push({ id: `b-${++n}`, ...d }); return { count: a.data.length }; }),
    updateMany: jest.fn(async (a: { where?: Fila; data: Fila }) => { const r = filas.filter((f) => coincide(f, a.where)); r.forEach((f) => Object.assign(f, a.data)); return { count: r.length }; }),
    deleteMany: jest.fn(async (a: { where?: Fila } = {}) => {
      const fuera = filas.filter((f) => coincide(f, a.where));
      fuera.forEach((f) => filas.splice(filas.indexOf(f), 1));
      return { count: fuera.length };
    }),
  };
}

const cabana = (over: Fila = {}): Fila => ({ id: 'r-cab', businessId: BIZ, modulo: 'ALQUILERES', tipo: 'ALOJAMIENTO', nombre: 'Cabaña del Monte', activo: true, eliminadoEn: null, datos: { checkIn: 900, checkOut: 600 }, ...over });
const calendario = (over: Fila = {}): Fila => ({ id: 'cal-1', businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', nombre: 'Airbnb', url: URL_OK, activo: true, ultimaSync: null, ultimoError: null, createdAt: AHORA, ...over });
const reserva = (entrada: string, salida: string, over: Fila = {}): Fila => ({ id: `res-${entrada}`, businessId: BIZ, recursoId: 'r-cab', codigo: 'Q2R4PS', estado: 'CONFIRMADA', inicio: instante(entrada, 900), fin: instante(salida, 600), retenidaHasta: null, ...over });
const bloqueoDueno = (entrada: string, salida: string, over: Fila = {}): Fila => ({ id: `blo-${entrada}`, businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', inicio: instante(entrada, 900), fin: instante(salida, 600), motivo: 'Uso propio', origen: 'DUENO', calendarioId: null, ...over });

const ics = (...eventos: [uid: string, titulo: string, desde: string, hasta: string][]) => [
  'BEGIN:VCALENDAR', 'VERSION:2.0',
  ...eventos.flatMap(([uid, titulo, d, h]) => ['BEGIN:VEVENT', `UID:${uid}`, `SUMMARY:${titulo}`, `DTSTART;VALUE=DATE:${d.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${h.replace(/-/g, '')}`, 'END:VEVENT']),
  'END:VCALENDAR',
].join('\r\n');

function armar(o: { calendarios?: Fila[]; bloqueos?: Fila[]; reservas?: Fila[]; recursos?: Fila[]; exportadas?: Fila[]; descarga?: unknown } = {}) {
  const t = {
    reservaCalendarioExterno: tabla(o.calendarios ?? [calendario()]),
    reservaBloqueo: tabla(o.bloqueos ?? []),
    reserva: tabla(o.reservas ?? []),
    reservaRecurso: tabla(o.recursos ?? [cabana()]),
    reservaIcalExportada: tabla(o.exportadas ?? []),
  };
  // $queryRaw es el candado del recurso (candado.ts): devuelve su fila si sigue existiendo.
  const candado = jest.fn(async () => t.reservaRecurso.filas.filter((r) => r.eliminadoEn === null).map((r) => ({ id: r.id, cupo: 1, activo: r.activo, nombre: r.nombre })));
  const prisma = { ...t, $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)), $queryRaw: candado } as Record<string, unknown>;
  const catalogo = {
    recurso: jest.fn(async (_b: string, id: string) => {
      const r = t.reservaRecurso.filas.find((x) => x.id === id);
      if (!r) throw new NotFoundException('Ese recurso no existe.');
      return r;
    }),
  };
  const audit = { registrar: jest.fn().mockResolvedValue(undefined) };
  const svc = new ReservasCalendariosService(prisma as never, catalogo as never, audit as never);
  const descargar = jest.fn(async () => o.descarga ?? { ok: true, texto: ics() });
  svc.descargar = descargar as never;
  const deCalendario = (id = 'cal-1') => t.reservaBloqueo.filas.filter((b) => b.calendarioId === id);
  return { svc, t, descargar, audit, deCalendario, candado, prisma };
}

describe('ReservasCalendariosService · sincronizar', () => {
  it('reemplaza los bloqueos del calendario: borra los suyos y crea uno por evento, de check-in a check-out', async () => {
    const viejo = { id: 'viejo', businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId: 'cal-1', inicio: instante('2026-12-01', 900), fin: instante('2026-12-03', 600) };
    const { svc, deCalendario, t } = armar({ bloqueos: [viejo], descarga: { ok: true, texto: ics(['a@airbnb.com', 'Reserved', '2026-12-20', '2026-12-27'], ['b@airbnb.com', 'Airbnb (Not available)', '2027-01-05', '2027-01-07']) } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    const quedaron = deCalendario();
    expect(quedaron.map((b) => b.externoUid)).toEqual(['a@airbnb.com', 'b@airbnb.com']);
    expect(quedaron[0]).toMatchObject({ businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', externoTipo: 'RESERVADO', motivo: 'Airbnb' });
    expect((quedaron[0].inicio as Date).toISOString()).toBe(instante('2026-12-20', 900).toISOString());
    expect((quedaron[0].fin as Date).toISOString()).toBe(instante('2026-12-27', 600).toISOString());
    expect(quedaron[1].externoTipo).toBe('CERRADO');
    expect(t.reservaCalendarioExterno.filas[0]).toMatchObject({ ultimaSync: AHORA, ultimoError: null });
  });

  it('no toca los bloqueos del dueño ni los de otro calendario', async () => {
    const dueno = bloqueoDueno('2026-12-10', '2026-12-12');
    const otro = { id: 'otro', businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId: 'cal-2', inicio: instante('2026-12-14', 900), fin: instante('2026-12-16', 600) };
    const { svc, t } = armar({ bloqueos: [dueno, otro], descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(t.reservaBloqueo.filas.map((b) => b.id)).toEqual(expect.arrayContaining(['blo-2026-12-10', 'otro']));
    expect(t.reservaBloqueo.filas).toHaveLength(3);
  });

  it('si la descarga falla, guarda el motivo y deja los bloqueos como estaban', async () => {
    const viejo = { id: 'viejo', businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId: 'cal-1', inicio: instante('2026-12-01', 900), fin: instante('2026-12-03', 600) };
    const { svc, deCalendario, t } = armar({ bloqueos: [viejo], descarga: { ok: false, motivo: 'Airbnb respondió 403.' } });
    const dto = await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario().map((b) => b.id)).toEqual(['viejo']);
    expect(t.reservaCalendarioExterno.filas[0]).toMatchObject({ ultimaSync: AHORA, ultimoError: 'Airbnb respondió 403.' });
    expect(dto.ultimoError).toBe('Airbnb respondió 403.');
  });

  it('un archivo que baja bien pero viene vacío libera lo que había: Airbnb ya no tiene nada tomado', async () => {
    const viejo = { id: 'viejo', businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId: 'cal-1', inicio: instante('2026-12-01', 900), fin: instante('2026-12-03', 600) };
    const { svc, deCalendario } = armar({ bloqueos: [viejo], descarga: { ok: true, texto: ics() } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario()).toEqual([]);
  });

  it('el eco: lo que el .ics de Órbita mostró y Airbnb devuelve como no disponible no se vuelve a bloquear', async () => {
    const { svc, deCalendario } = armar({
      reservas: [reserva('2026-12-10', '2026-12-13')],
      bloqueos: [bloqueoDueno('2026-12-15', '2026-12-17')],
      descarga: { ok: true, texto: ics(['e1', 'Airbnb (Not available)', '2026-12-10', '2026-12-13'], ['e2', 'Airbnb (Not available)', '2026-12-15', '2026-12-17'], ['e3', 'Airbnb (Not available)', '2026-12-20', '2026-12-22']) },
    });
    await svc.feed(BIZ, 'r-cab', AHORA); // Airbnb lee el calendario de Órbita
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario().map((b) => b.externoUid)).toEqual(['e3']);
  });

  it('cancelar en Órbita libera las noches aunque Airbnb las siga publicando como no disponibles', async () => {
    const a = armar({ reservas: [reserva('2026-12-10', '2026-12-13')], descarga: { ok: true, texto: ics(['e1', 'Airbnb (Not available)', '2026-12-10', '2026-12-13']) } });
    await a.svc.feed(BIZ, 'r-cab', AHORA); // Airbnb la leyó mientras estaba viva
    a.t.reserva.filas[0].estado = 'CANCELADA';
    await a.svc.sincronizar(BIZ, 'cal-1', new Date(AHORA.getTime() + 3 * 3600_000));
    expect(a.deCalendario()).toEqual([]);
  });

  it('borrar un bloqueo propio que Airbnb ya había leído no lo trae de vuelta como bloqueo de Airbnb', async () => {
    const a = armar({ bloqueos: [bloqueoDueno('2026-12-15', '2026-12-17')], descarga: { ok: true, texto: ics(['e2', 'Airbnb (Not available)', '2026-12-15', '2026-12-17']) } });
    await a.svc.feed(BIZ, 'r-cab', AHORA);
    a.t.reservaBloqueo.filas.splice(0, 1); // el dueño lo quita
    await a.svc.sincronizar(BIZ, 'cal-1', new Date(AHORA.getTime() + 3600_000));
    expect(a.deCalendario()).toEqual([]);
  });

  it('reprogramar una reserva que Airbnb ya había leído libera las fechas viejas', async () => {
    const a = armar({ reservas: [reserva('2026-12-10', '2026-12-13')], descarga: { ok: true, texto: ics(['e1', 'Airbnb (Not available)', '2026-12-10', '2026-12-13']) } });
    await a.svc.feed(BIZ, 'r-cab', AHORA);
    Object.assign(a.t.reserva.filas[0], { inicio: instante('2026-12-20', 900), fin: instante('2026-12-23', 600) });
    await a.svc.sincronizar(BIZ, 'cal-1', new Date(AHORA.getTime() + 3600_000));
    expect(a.deCalendario()).toEqual([]);
  });

  it('una retención que nadie terminó y que Airbnb nunca leyó no es un eco: un cierre con esas fechas bloquea', async () => {
    const { svc, deCalendario } = armar({
      reservas: [reserva('2026-12-10', '2026-12-13', { estado: 'VENCIDA' })],
      descarga: { ok: true, texto: ics(['e1', 'Airbnb (Not available)', '2026-12-10', '2026-12-13']) },
    });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario().map((b) => b.externoUid)).toEqual(['e1']);
  });

  it('la memoria del eco dura 60 días desde la última vez que el .ics mostró esas noches', async () => {
    const hace = (dias: number) => new Date(AHORA.getTime() - dias * 86_400_000);
    const exportadas = [
      { id: 'x1', businessId: BIZ, recursoId: 'r-cab', desde: '2026-12-10', hasta: '2026-12-13', ultimaVez: hace(59) },
      { id: 'x2', businessId: BIZ, recursoId: 'r-cab', desde: '2026-12-15', hasta: '2026-12-17', ultimaVez: hace(61) },
      { id: 'x3', businessId: BIZ, recursoId: 'r-otra', desde: '2026-12-20', hasta: '2026-12-22', ultimaVez: hace(1) },
    ];
    const { svc, deCalendario } = armar({ exportadas, descarga: { ok: true, texto: ics(['e1', 'Airbnb (Not available)', '2026-12-10', '2026-12-13'], ['e2', 'Airbnb (Not available)', '2026-12-15', '2026-12-17'], ['e3', 'Airbnb (Not available)', '2026-12-20', '2026-12-22']) } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario().map((b) => b.externoUid)).toEqual(['e2', 'e3']);
  });

  it('una reserva hecha en Airbnb bloquea siempre, aunque coincida con algo que Órbita mostró', async () => {
    const { svc, deCalendario } = armar({
      reservas: [reserva('2026-12-10', '2026-12-13')],
      descarga: { ok: true, texto: ics(['e1', 'Reserved', '2026-12-10', '2026-12-13']) },
    });
    await svc.feed(BIZ, 'r-cab', AHORA);
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario()).toHaveLength(1);
  });

  it('el mismo UID dos veces crea un solo bloqueo, y lo que ya pasó no se trae', async () => {
    const { svc, deCalendario } = armar({ descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27'], ['a', 'Reserved', '2026-12-20', '2026-12-27'], ['viejo', 'Reserved', '2026-10-01', '2026-10-05']) } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario().map((b) => b.externoUid)).toEqual(['a']);
  });

  it('reemplaza los bloqueos con el recurso tomado: dos sincronizaciones a la vez entran de a una y no duplican', async () => {
    const a = armar({ descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    await a.svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(a.candado).toHaveBeenCalledTimes(1);
    expect(a.candado.mock.invocationCallOrder[0]).toBeLessThan(a.t.reservaBloqueo.deleteMany.mock.invocationCallOrder[0]);
    expect(a.candado.mock.invocationCallOrder[0]).toBeLessThan(a.t.reservaBloqueo.createMany.mock.invocationCallOrder[0]);
  });

  // ── La historia: Airbnb deja de publicar una estadía cuando termina. Esas noches no se pierden. ──
  const deAirbnbViejo = (id: string, entrada: string, salida: string, externoUid: string): Fila =>
    ({ id, businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId: 'cal-1', externoTipo: 'RESERVADO', externoUid, inicio: instante(entrada, 900), fin: instante(salida, 600) });

  it('una estadía de Airbnb que ya terminó y que Airbnb dejó de publicar queda como historia', async () => {
    const { svc, deCalendario } = armar({ bloqueos: [deAirbnbViejo('pasado', '2026-11-10', '2026-11-14', 'viejo')], descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario().map((b) => b.externoUid).sort()).toEqual(['a', 'viejo']);
    // Y sigue ahí en la corrida siguiente.
    await svc.sincronizar(BIZ, 'cal-1', new Date(AHORA.getTime() + 3600_000));
    expect(deCalendario().map((b) => b.externoUid).sort()).toEqual(['a', 'viejo']);
  });

  it('una que todavía no terminó y ya no viene en el archivo se libera, como siempre', async () => {
    const { svc, deCalendario } = armar({
      bloqueos: [deAirbnbViejo('futura', '2026-12-01', '2026-12-05', 'se-cancelo'), deAirbnbViejo('en-curso', '2026-11-24', '2026-11-28', 'se-fue-antes')],
      descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) },
    });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario().map((b) => b.externoUid)).toEqual(['a']);
  });

  it('una que termina hoy y sigue viniendo en el archivo no queda duplicada', async () => {
    // Salió hoy a las 10:00 y son las 10:00 pasadas: el bloqueo ya terminó, pero Airbnb todavía la publica.
    const despues = new Date(AHORA.getTime() + 3600_000);
    const { svc, deCalendario } = armar({ bloqueos: [deAirbnbViejo('hoy', '2026-11-22', '2026-11-25', 'hoy')], descarga: { ok: true, texto: ics(['hoy', 'Reserved', '2026-11-22', '2026-11-25']) } });
    await svc.sincronizar(BIZ, 'cal-1', despues);
    expect(deCalendario().map((b) => b.externoUid)).toEqual(['hoy']);
  });

  // ── Lo que terminó sin que se lo viera empezado: el calendario no se pudo bajar desde antes de la entrada
  //    hasta después de la salida. No se sabe si pasó o si se canceló en el medio, así que no se afirma. ──
  it('cada bloqueo anota cuándo vino por última vez en el archivo', async () => {
    const { svc, deCalendario } = armar({ descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario()[0].createdAt).toEqual(AHORA);
    const despues = new Date(AHORA.getTime() + 3600_000);
    await svc.sincronizar(BIZ, 'cal-1', despues);
    expect(deCalendario()[0].createdAt).toEqual(despues);
  });

  it('una que terminó y que nunca se vio empezada (se canceló mientras el calendario no se podía bajar) no queda como historia', async () => {
    // La última vez que vino en el archivo fue el 5/11, antes de su entrada del 10/11. Después el calendario falló
    // hasta hoy (25/11), y ya no viene.
    const nuncaVista = { ...deAirbnbViejo('dudosa', '2026-11-10', '2026-11-14', 'se-cancelo-sin-verse'), createdAt: instante('2026-11-05', 600) };
    const { svc, deCalendario } = armar({ bloqueos: [nuncaVista], descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario().map((b) => b.externoUid)).toEqual(['a']);
  });

  it('una que terminó y que se llegó a ver ya empezada queda como historia', async () => {
    const vista = { ...deAirbnbViejo('paso', '2026-11-10', '2026-11-14', 'paso'), createdAt: instante('2026-11-12', 600) };
    const { svc, deCalendario } = armar({ bloqueos: [vista], descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario().map((b) => b.externoUid).sort()).toEqual(['a', 'paso']);
  });

  it('si el calendario no se puede bajar, la que nunca se vio empezada tampoco se toca', async () => {
    const nuncaVista = { ...deAirbnbViejo('dudosa', '2026-11-10', '2026-11-14', 'x'), createdAt: instante('2026-11-05', 600) };
    const { svc, deCalendario } = armar({ bloqueos: [nuncaVista], descarga: { ok: false, motivo: 'Airbnb respondió 500.' } });
    await svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(deCalendario()).toHaveLength(1);
  });

  it('desconectar el calendario se lleva también la historia', async () => {
    const { svc, t } = armar({ bloqueos: [deAirbnbViejo('pasado', '2026-11-10', '2026-11-14', 'viejo')] });
    expect(await svc.desconectar(BIZ, 'm-1', 'cal-1')).toEqual({ ok: true, bloqueos: 1 });
    expect(t.reservaBloqueo.filas).toEqual([]);
  });

  it('si el calendario se desconectó mientras bajaba, no deja bloqueos', async () => {
    const a = armar({ descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    a.descargar.mockImplementation(async () => { a.t.reservaCalendarioExterno.filas.splice(0, 1); return { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) }; });
    await expect(a.svc.sincronizar(BIZ, 'cal-1', AHORA)).rejects.toThrow(NotFoundException);
    expect(a.t.reservaBloqueo.filas).toEqual([]);
  });

  it('si la propiedad se borró, el calendario se desconecta solo', async () => {
    const { svc, t } = armar({ recursos: [cabana({ eliminadoEn: AHORA })], descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    await expect(svc.sincronizar(BIZ, 'cal-1', AHORA)).rejects.toThrow(NotFoundException);
    expect(t.reservaCalendarioExterno.filas).toEqual([]);
    expect(t.reservaBloqueo.filas).toEqual([]);
  });

  it('el calendario de otro negocio no existe', async () => {
    const { svc, descargar } = armar();
    await expect(svc.sincronizar('otro-negocio', 'cal-1', AHORA)).rejects.toThrow(NotFoundException);
    expect(descargar).not.toHaveBeenCalled();
  });
});

describe('ReservasCalendariosService · conflictos', () => {
  it('una reserva de Airbnb que pisa una reserva activa de Órbita aparece con su código', async () => {
    const { svc } = armar({
      reservas: [reserva('2026-12-21', '2026-12-24'), reserva('2027-02-01', '2027-02-03', { id: 'lejos', codigo: 'ZZZZZZ' }), reserva('2026-12-22', '2026-12-23', { id: 'cancelada', estado: 'CANCELADA', codigo: 'CANCEL' })],
      descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27'], ['b', 'Airbnb (Not available)', '2027-02-01', '2027-02-03']) },
    });
    const dto = await svc.sincronizar(BIZ, 'cal-1', AHORA);
    // Solo lo RESERVADO es un conflicto: un "no disponible" sobre una reserva propia es, casi seguro, su eco.
    expect(dto.conflictos).toEqual([{ reservaId: 'res-2026-12-21', codigo: 'Q2R4PS', desde: '2026-12-21', hasta: '2026-12-24' }]);
  });

  it('dos estadías que se tocan (una sale el día que entra la otra) no son un conflicto', async () => {
    const { svc } = armar({ reservas: [reserva('2026-12-27', '2026-12-29')], descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    expect((await svc.sincronizar(BIZ, 'cal-1', AHORA)).conflictos).toEqual([]);
  });
});

describe('ReservasCalendariosService · lo que se le muestra al panel', () => {
  it('el enlace sale sin su clave: quien solo puede ver reservas no se lleva el calendario de Airbnb', async () => {
    const { svc } = armar();
    const [c] = await svc.listar(BIZ, 'ALQUILERES', AHORA);
    expect(c.url).toBe('https://www.airbnb.com.ar/calendar/ical/123.ics');
    expect(JSON.stringify(c)).not.toContain('s=abc');
  });

  it('dice cuántas noches tiene bloqueadas de acá en adelante, también las que el panel no llega a cargar', async () => {
    const deAirbnb = (id: string, entrada: string, salida: string, over: Fila = {}): Fila => ({ id, businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId: 'cal-1', externoTipo: 'RESERVADO', inicio: instante(entrada, 900), fin: instante(salida, 600), ...over });
    const { svc } = armar({
      bloqueos: [
        deAirbnb('b1', '2026-12-20', '2026-12-27'),
        deAirbnb('b2', '2027-09-01', '2027-09-03', { externoTipo: 'CERRADO' }),
        deAirbnb('pasado', '2026-10-01', '2026-10-05'),
        deAirbnb('de-otro', '2026-12-01', '2026-12-04', { calendarioId: 'cal-2' }),
        bloqueoDueno('2026-12-10', '2026-12-12'),
      ],
    });
    expect((await svc.listar(BIZ, 'ALQUILERES', AHORA))[0].noches).toBe(9);
  });
});

describe('ReservasCalendariosService · conectar y desconectar', () => {
  const dto = { modulo: 'ALQUILERES' as const, recursoId: 'r-cab', nombre: 'Airbnb', url: URL_OK };

  it('conectar guarda el calendario, lo sincroniza en el momento y lo devuelve con su estado', async () => {
    const { svc, t, descargar, audit } = armar({ calendarios: [], descarga: { ok: true, texto: ics(['a', 'Reserved', '2026-12-20', '2026-12-27']) } });
    const r = await svc.conectar(BIZ, 'm-1', dto, AHORA);
    expect(r).toMatchObject({ recursoId: 'r-cab', nombre: 'Airbnb', url: 'https://www.airbnb.com.ar/calendar/ical/123.ics', noches: 7, ultimoError: null, conflictos: [] });
    // Guardado queda entero: es lo que se baja.
    expect(t.reservaCalendarioExterno.filas[0].url).toBe(URL_OK);
    expect(r.ultimaSync).toBe(AHORA.toISOString());
    expect(descargar).toHaveBeenCalledWith(URL_OK);
    expect(t.reservaBloqueo.filas).toHaveLength(1);
    expect(audit.registrar).toHaveBeenCalledWith(expect.objectContaining({ businessId: BIZ, memberId: 'm-1', entityType: 'reserva_calendario', action: 'CREATE' }));
  });

  it('rechaza una URL que no es de Airbnb sin guardar nada', async () => {
    const { svc, t } = armar({ calendarios: [] });
    await expect(svc.conectar(BIZ, 'm-1', { ...dto, url: 'https://evil.example/a.ics' }, AHORA)).rejects.toThrow(/enlace de Airbnb/);
    expect(t.reservaCalendarioExterno.filas).toEqual([]);
  });

  it('solo se conecta a un alojamiento, del mismo módulo', async () => {
    await expect(armar({ calendarios: [], recursos: [cabana({ tipo: 'CANCHA' })] }).svc.conectar(BIZ, 'm-1', dto, AHORA)).rejects.toThrow(BadRequestException);
    await expect(armar({ calendarios: [], recursos: [cabana({ modulo: 'TURNOS' })] }).svc.conectar(BIZ, 'm-1', dto, AHORA)).rejects.toThrow(BadRequestException);
  });

  it('hasta 3 calendarios por propiedad, y el mismo enlace no se conecta dos veces', async () => {
    const tres = [1, 2, 3].map((n) => calendario({ id: `c${n}`, url: `https://www.airbnb.com/calendar/ical/${n}.ics` }));
    await expect(armar({ calendarios: tres }).svc.conectar(BIZ, 'm-1', dto, AHORA)).rejects.toThrow(/Hasta 3 calendarios/);
    await expect(armar({ calendarios: [calendario()] }).svc.conectar(BIZ, 'm-1', dto, AHORA)).rejects.toThrow(ConflictException);
  });

  it('el mismo aviso por otro dominio de Airbnb es el mismo calendario: no se conecta dos veces', async () => {
    const { svc, t } = armar({ calendarios: [calendario()] });
    await expect(svc.conectar(BIZ, 'm-1', { ...dto, url: 'https://www.airbnb.com/calendar/ical/123.ics?s=abc' }, AHORA)).rejects.toThrow(ConflictException);
    expect(t.reservaCalendarioExterno.filas).toHaveLength(1);
    // Otro aviso (otro número) sí es otro calendario.
    await expect(svc.conectar(BIZ, 'm-1', { ...dto, url: 'https://www.airbnb.com/calendar/ical/999.ics?s=abc' }, AHORA)).resolves.toMatchObject({ recursoId: 'r-cab' });
  });

  it('desconectar borra el calendario y solo sus bloqueos, y dice cuántos eran', async () => {
    const suyos = [1, 2].map((n) => ({ id: `s${n}`, businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId: 'cal-1', inicio: AHORA, fin: AHORA }));
    const { svc, t } = armar({ bloqueos: [...suyos, bloqueoDueno('2026-12-10', '2026-12-12')] });
    expect(await svc.desconectar(BIZ, 'm-1', 'cal-1')).toEqual({ ok: true, bloqueos: 2 });
    expect(t.reservaCalendarioExterno.filas).toEqual([]);
    expect(t.reservaBloqueo.filas.map((b) => b.id)).toEqual(['blo-2026-12-10']);
    await expect(svc.desconectar(BIZ, 'm-1', 'cal-1')).rejects.toThrow(NotFoundException);
  });
});

describe('ReservasCalendariosService · la corrida automática', () => {
  it('toma hasta 5, los de hace más de 30 minutos o los que nunca corrieron, y un error en uno no frena a los demás', async () => {
    const hace = (min: number) => new Date(AHORA.getTime() - min * 60_000);
    const cals = [
      calendario({ id: 'reciente', ultimaSync: hace(10) }),
      calendario({ id: 'viejo-1', ultimaSync: hace(45) }),
      calendario({ id: 'nunca', ultimaSync: null }),
      calendario({ id: 'apagado', ultimaSync: null, activo: false }),
      ...[2, 3, 4, 5].map((n) => calendario({ id: `viejo-${n}`, ultimaSync: hace(40 + n) })),
    ];
    const a = armar({ calendarios: cals });
    a.descargar.mockImplementation(async () => { if (a.descargar.mock.calls.length === 1) throw new Error('se rompió'); return { ok: true, texto: ics() }; });
    const r = await a.svc.sincronizarVencidos(AHORA);
    expect(r).toEqual({ revisados: 5, conError: 1 });
    expect(a.descargar).toHaveBeenCalledTimes(5);
    expect(a.t.reservaCalendarioExterno.filas.find((c) => c.id === 'reciente')?.ultimaSync).toEqual(hace(10));
    expect(a.t.reservaCalendarioExterno.filas.find((c) => c.id === 'apagado')?.ultimaSync).toBeNull();
  });

  it('uno que se rompe al guardar pasa al final de la cola con su motivo: no traba a los que vienen atrás', async () => {
    const hace = (min: number) => new Date(AHORA.getTime() - min * 60_000);
    const viejo = { id: 'viejo', businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId: 'roto', inicio: instante('2026-12-01', 900), fin: instante('2026-12-03', 600) };
    const a = armar({ calendarios: [calendario({ id: 'roto', ultimaSync: hace(90) }), calendario({ id: 'sano', ultimaSync: hace(60) })], bloqueos: [viejo] });
    a.descargar.mockImplementation(async () => { if (a.descargar.mock.calls.length === 1) throw new Error('la base no responde'); return { ok: true, texto: ics() }; });
    expect(await a.svc.sincronizarVencidos(AHORA)).toEqual({ revisados: 2, conError: 1 });
    const roto = a.t.reservaCalendarioExterno.filas.find((c) => c.id === 'roto');
    expect(roto?.ultimaSync).toEqual(AHORA);
    expect(roto?.ultimoError).toMatch(/No se pudo/);
    // Lo que ya tenía bloqueado sigue bloqueado.
    expect(a.deCalendario('roto').map((b) => b.id)).toEqual(['viejo']);
    // En la corrida siguiente ya no le toca hasta dentro de 30 minutos.
    a.descargar.mockClear();
    expect(await a.svc.sincronizarVencidos(new Date(AHORA.getTime() + 5 * 60_000))).toEqual({ revisados: 0, conError: 0 });
  });
});

describe('ReservasCalendariosService · el .ics que se le da a Airbnb', () => {
  it('exporta reservas activas y bloqueos del dueño como eventos de día entero, sin datos personales', async () => {
    const { svc } = armar({
      reservas: [reserva('2026-12-10', '2026-12-13', { clienteNombre: 'Ana Ríos', clienteTelefono: '3757 55-0101', clienteEmail: 'ana@ejemplo.com', precio: 316000, notas: 'Llegamos tarde' })],
      bloqueos: [bloqueoDueno('2026-12-15', '2026-12-17'), bloqueoDueno('2026-12-28', '2026-12-30', { id: 'de-todo-el-negocio', recursoId: null, motivo: 'Vacaciones de Juan' })],
    });
    const texto = await svc.feed(BIZ, 'r-cab', AHORA);
    expect(texto).toContain('X-WR-CALNAME:Cabaña del Monte');
    expect(texto).toContain('UID:res-2026-12-10@orbita.site');
    expect(texto).toContain('DTSTART;VALUE=DATE:20261210');
    expect(texto).toContain('DTEND;VALUE=DATE:20261213');
    expect(texto).toContain('SUMMARY:Reservado');
    expect(texto).toContain('DTSTART;VALUE=DATE:20261215');
    expect(texto).toContain('DTEND;VALUE=DATE:20261217');
    expect(texto).toContain('SUMMARY:No disponible');
    expect(texto).toContain('UID:de-todo-el-negocio@orbita.site');
    for (const privado of ['Ana', '3757', 'ejemplo.com', '316000', 'Llegamos', 'Vacaciones', 'Uso propio', 'Q2R4PS']) expect(texto).not.toContain(privado);
  });

  it('no exporta lo que vino de Airbnb, ni las reservas canceladas o vencidas, ni lo que ya pasó', async () => {
    const { svc } = armar({
      reservas: [
        reserva('2026-12-10', '2026-12-13', { id: 'cancelada', estado: 'CANCELADA' }),
        reserva('2026-12-14', '2026-12-16', { id: 'vencida', estado: 'VENCIDA' }),
        reserva('2026-12-17', '2026-12-19', { id: 'retenida-vencida', estado: 'RETENIDA', retenidaHasta: new Date(AHORA.getTime() - 60_000) }),
        reserva('2026-12-20', '2026-12-22', { id: 'retenida-viva', estado: 'RETENIDA', retenidaHasta: new Date(AHORA.getTime() + 60_000) }),
        reserva('2026-10-01', '2026-10-05', { id: 'pasada' }),
      ],
      bloqueos: [{ id: 'de-airbnb', businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId: 'cal-1', inicio: instante('2027-01-05', 900), fin: instante('2027-01-07', 600) }],
    });
    const texto = await svc.feed(BIZ, 'r-cab', AHORA);
    expect(texto).toContain('UID:retenida-viva@orbita.site');
    for (const id of ['cancelada', 'vencida', 'retenida-vencida', 'pasada', 'de-airbnb']) expect(texto).not.toContain(`UID:${id}@`);
  });

  it('una propiedad pausada sigue publicando su calendario: las noches que tiene tomadas siguen tomadas', async () => {
    const { svc } = armar({ recursos: [cabana({ activo: false })], reservas: [reserva('2026-12-10', '2026-12-13')] });
    expect(await svc.feed(BIZ, 'r-cab', AHORA)).toContain('DTSTART;VALUE=DATE:20261210');
  });

  it('un recurso de otro negocio, borrado o que no es alojamiento no tiene calendario', async () => {
    await expect(armar().svc.feed('otro-negocio', 'r-cab', AHORA)).rejects.toThrow(NotFoundException);
    await expect(armar({ recursos: [cabana({ eliminadoEn: AHORA })] }).svc.feed(BIZ, 'r-cab', AHORA)).rejects.toThrow(NotFoundException);
    await expect(armar({ recursos: [cabana({ tipo: 'CANCHA' })] }).svc.feed(BIZ, 'r-cab', AHORA)).rejects.toThrow(NotFoundException);
    await expect(armar().svc.feed(BIZ, 'no-existe', AHORA)).rejects.toThrow(NotFoundException);
  });

  it('sin nada ocupado devuelve un calendario válido y vacío', async () => {
    const texto = await armar().svc.feed(BIZ, 'r-cab', AHORA);
    expect(texto.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(texto.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    expect(texto).not.toContain('BEGIN:VEVENT');
  });

  it('lo que exporta y lo que reconoce como eco usan las mismas fechas: ida y vuelta sin bloquear de más', async () => {
    const a = armar({ reservas: [reserva('2026-12-10', '2026-12-13')], bloqueos: [bloqueoDueno('2026-12-15', '2026-12-17')] });
    // Airbnb importa el calendario de Órbita y lo devuelve entero como "no disponible".
    const devuelto = (await a.svc.feed(BIZ, 'r-cab', AHORA)).replace(/SUMMARY:[^\r\n]*/g, 'SUMMARY:Airbnb (Not available)').replace(/@orbita\.site/g, '@airbnb.com');
    a.descargar.mockResolvedValue({ ok: true, texto: devuelto });
    await a.svc.sincronizar(BIZ, 'cal-1', AHORA);
    expect(a.deCalendario()).toEqual([]);
  });
});

describe('Calendarios externos · guardas del catálogo', () => {
  const catalogoCon = (o: { bloqueos?: Fila[]; calendarios?: Fila[]; reservas?: Fila[]; registros?: Fila[] } = {}) => {
    const t = { reservaBloqueo: tabla(o.bloqueos ?? []), reservaCalendarioExterno: tabla(o.calendarios ?? []), reserva: tabla(o.reservas ?? []), reservaRecurso: tabla([cabana()]), alquilerRegistro: tabla(o.registros ?? []) };
    // $queryRaw es el candado del recurso (candado.ts): devuelve su fila.
    const prisma = {
      ...t,
      $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'r-cab', cupo: 1, activo: true, nombre: 'Cabaña' }]),
    } as Record<string, unknown>;
    return { t, svc: new ReservasCatalogoService(prisma as never, { registrar: jest.fn().mockResolvedValue(undefined) } as never) };
  };
  const deAirbnb = (id: string, calendarioId = 'cal-1'): Fila => ({ id, businessId: BIZ, modulo: 'ALQUILERES', recursoId: 'r-cab', origen: 'ICAL', calendarioId, inicio: AHORA, fin: AHORA });

  it('el de un alquiler por mes tampoco: se libera terminando el alquiler', async () => {
    const { svc, t } = catalogoCon({ bloqueos: [bloqueoDueno('2026-12-10', '2026-12-12')], registros: [{ id: 'blo-2026-12-10', businessId: BIZ, tipo: 'contrato' }] });
    await expect(svc.borrarBloqueo(BIZ, 'm-1', 'blo-2026-12-10')).rejects.toThrow(/alquilado por mes/);
    expect(t.reservaBloqueo.filas).toHaveLength(1);
  });

  it('un bloqueo que vino de Airbnb no se quita a mano: se dice cómo se va', async () => {
    const { svc, t } = catalogoCon({ bloqueos: [deAirbnb('b-ical'), bloqueoDueno('2026-12-10', '2026-12-12')] });
    await expect(svc.borrarBloqueo(BIZ, 'm-1', 'b-ical')).rejects.toThrow(/viene de Airbnb/);
    expect(t.reservaBloqueo.filas).toHaveLength(2);
    await expect(svc.borrarBloqueo(BIZ, 'm-1', 'blo-2026-12-10')).resolves.toEqual({ ok: true });
    expect(t.reservaBloqueo.filas.map((b) => b.id)).toEqual(['b-ical']);
  });

  it('borrar una propiedad se lleva sus calendarios y lo que habían bloqueado, y nada de otra propiedad', async () => {
    const { svc, t } = catalogoCon({
      calendarios: [calendario(), calendario({ id: 'cal-otra', recursoId: 'r-otra' })],
      bloqueos: [deAirbnb('b1'), deAirbnb('b2'), { ...deAirbnb('b-otra', 'cal-otra'), recursoId: 'r-otra' }],
    });
    await svc.borrarRecurso(BIZ, 'm-1', 'r-cab', AHORA);
    expect(t.reservaCalendarioExterno.filas.map((c) => c.id)).toEqual(['cal-otra']);
    expect(t.reservaBloqueo.filas.map((b) => b.id)).toEqual(['b-otra']);
  });
});

describe('Calendarios externos · quién puede qué en el panel', () => {
  const permiso = (metodo: keyof ReservasPanelController) => Reflect.getMetadata(PERMISSION_KEY, ReservasPanelController.prototype[metodo] as object);

  it('ver pide reservas.view; conectar y desconectar, reservas.config; sincronizar ahora, reservas.manage', () => {
    expect(permiso('calendarios')).toBe('reservas.view');
    expect(permiso('conectarCalendario')).toBe('reservas.config');
    expect(permiso('desconectarCalendario')).toBe('reservas.config');
    expect(permiso('sincronizarCalendario')).toBe('reservas.manage');
  });

  it('bloquear y desbloquear a mano siguen siendo de quien gestiona las reservas', () => {
    expect(permiso('crearBloqueo')).toBe('reservas.manage');
    expect(permiso('borrarBloqueo')).toBe('reservas.manage');
  });
});

describe('ReservasCalendariosService · lo que el .ics mostró queda anotado', () => {
  it('cada lectura anota las noches que mostró, sin repetirlas, y refresca cuándo fue la última vez', async () => {
    const a = armar({ reservas: [reserva('2026-12-10', '2026-12-13')], bloqueos: [bloqueoDueno('2026-12-15', '2026-12-17')] });
    await a.svc.feed(BIZ, 'r-cab', AHORA);
    const despues = new Date(AHORA.getTime() + 6 * 3600_000);
    await a.svc.feed(BIZ, 'r-cab', despues);
    const filas = a.t.reservaIcalExportada.filas.filter((x) => x.recursoId === 'r-cab');
    expect([...new Set(filas.map((x) => `${x.desde}|${x.hasta}`))].sort()).toEqual(['2026-12-10|2026-12-13', '2026-12-15|2026-12-17']);
    expect(filas.every((x) => (x.ultimaVez as Date).getTime() === despues.getTime())).toBe(true);
    expect(filas.every((x) => x.businessId === BIZ)).toBe(true);
  });

  it('si anotar falla, el calendario se sirve igual', async () => {
    const a = armar({ reservas: [reserva('2026-12-10', '2026-12-13')] });
    a.t.reservaIcalExportada.createMany.mockRejectedValue(new Error('la base no responde'));
    expect(await a.svc.feed(BIZ, 'r-cab', AHORA)).toContain('DTSTART;VALUE=DATE:20261210');
  });
});
