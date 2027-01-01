// Los avisos al equipo que salen de controlar algo cada 5 minutos (src/notificaciones-app/vigilancia/vigilancia.service.ts) y
// cómo se enganchan en los disparos de Cloud Scheduler (InternalCronController): que nada se repita, que lo viejo no salga en
// la primera corrida y que una consulta que falla no frene lo demás.
import 'reflect-metadata';
import type { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { CronRunsService } from '../../src/internal-cron/cron-runs.service';
import { InternalCronController } from '../../src/internal-cron/internal-cron.controller';
import { MOTIVO_PIDIO_PERSONA } from '../../src/marketing/motivos-de-charla';
import type { AvisoAlEquipo } from '../../src/notificaciones-app/avisos-del-equipo';
import { NotificacionesEquipoService } from '../../src/notificaciones-app/notificaciones-equipo.service';
import { ResumenesService } from '../../src/notificaciones-app/vigilancia/resumenes.service';
import { MAXIMO_POR_CORRIDA, tiendasDelReporte, VigilanciaService } from '../../src/notificaciones-app/vigilancia/vigilancia.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { WeeklyReportsService } from '../../src/weekly-reports/weekly-reports.service';
import { envioAlEquipo } from '../helpers/envio-al-equipo';

const MINUTO = 60_000;
// Lunes 28/12/2026 a las 12 de Argentina.
const AHORA = new Date('2026-12-28T15:00:00Z');
const en = (minutos: number) => new Date(AHORA.getTime() + minutos * MINUTO);
const hace = (minutos: number) => en(-minutos);
const EMPRESA = 'n-empresa';
const SOCIO = '5490000000001';

/** Una charla que Orbi le pasó al equipo cuando la persona escribió. */
const charla = (id: string, escribio: Date, over: Record<string, unknown> = {}) => ({
  id, botEstado: 'DERIVADO', botMotivo: MOTIVO_PIDIO_PERSONA, botCambiadoAt: new Date(escribio.getTime() + 1000), instagramCuenta: null,
  customer: { firstName: 'Carla', whatsappId: '5490000000099' },
  messages: [{ id: `${id}-m`, sender: 'CUSTOMER', viaOrbi: false, text: 'Hola, ¿me ayudan?', channel: 'WHATSAPP', createdAt: escribio }],
  ...over,
});
const consulta = (number: number, escribio: Date) => ({ number, contactName: null, business: { name: 'Tienda Sol' }, messages: [{ id: `s-${number}`, author: 'MEMBER', createdAt: escribio }] });
/** Las tres corridas programadas de estos días, bien. */
const CORRIDAS_BIEN = [
  ['nightly-subscriptions-maintenance', '2026-12-28'], ['resumen-diario', '2026-12-27'], ['reporte-semanal', '2026-W53'],
].map(([job, runKey]) => ({ job, runKey, startedAt: hace(600), finishedAt: hace(599), ok: true, detalle: null }));

function armar(o: { desde?: Date } = {}) {
  const estado = new Map<string, unknown>(o.desde ? [['vigilancia:desde', { desde: o.desde.toISOString() }]] : []);
  const enviados = new Set<string>();
  const prisma = {
    business: { findFirst: jest.fn().mockResolvedValue({ id: EMPRESA }), count: jest.fn().mockResolvedValue(0) },
    marketingWhatsappBot: { findUnique: jest.fn().mockResolvedValue({ socios: [{ nombre: 'Socio', numero: SOCIO }] }) },
    instagramConnection: { findUnique: jest.fn().mockResolvedValue({ igUserId: 'ig-1' }) },
    conversation: { findMany: jest.fn().mockResolvedValue([]) },
    supportRequest: { findMany: jest.fn().mockResolvedValue([]) },
    subscription: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) },
    notificationConfig: { findMany: jest.fn().mockResolvedValue([]) },
    notification: { findMany: jest.fn().mockResolvedValue([]) },
    cronRun: { findMany: jest.fn().mockResolvedValue(CORRIDAS_BIEN) },
    avisoEquipoEstado: {
      findUnique: jest.fn(async ({ where }: { where: { clave: string } }) => (estado.has(where.clave) ? { valor: estado.get(where.clave) } : null)),
      findMany: jest.fn(async ({ where }: { where: { clave: { in: string[] } } }) => where.clave.in.filter((clave) => estado.has(clave)).map((clave) => ({ clave, valor: estado.get(clave) }))),
      createMany: jest.fn(async ({ data }: { data: { clave: string; valor: unknown }[] }) => {
        for (const { clave, valor } of data) if (!estado.has(clave)) estado.set(clave, valor);
      }),
      upsert: jest.fn(async ({ where, update }: { where: { clave: string }; update: { valor: unknown } }) => void estado.set(where.clave, update.valor)),
    },
    avisoEquipoEnviado: {
      findMany: jest.fn(async ({ where }: { where: { asunto: { in: string[] } } }) => where.asunto.in.filter((a) => enviados.has(a)).map((asunto) => ({ asunto }))),
      createMany: jest.fn(async ({ data }: { data: { asunto: string }[] }) => data.forEach(({ asunto }) => enviados.add(asunto))),
    },
  };
  const equipo = { avisar: jest.fn(async (aviso: AvisoAlEquipo) => void enviados.add(aviso.unaVez!)) };
  const resumenes = { mandar: jest.fn().mockResolvedValue(undefined) };
  const nuevo = (envio: object | null = equipo) => {
    const svc = new VigilanciaService(
      prisma as unknown as PrismaService,
      { get: () => undefined } as unknown as ConfigService,
      resumenes as unknown as ResumenesService,
      (envio ?? undefined) as NotificacionesEquipoService | undefined,
    );
    const warn = jest.fn();
    Object.assign((svc as unknown as { logger: object }).logger, { warn });
    return Object.assign(svc, { warn });
  };
  return { svc: nuevo(), nuevo, prisma, equipo, resumenes, enviados, estado, avisos: () => equipo.avisar.mock.calls.map(([a]) => a) };
}

describe('alguien espera respuesta', () => {
  it('la primera corrida no manda lo viejo; lo que se cumple después, una sola vez', async () => {
    const t = armar();
    t.prisma.conversation.findMany.mockResolvedValue([charla('c-vieja', hace(300)), charla('c-nueva', hace(10))]);
    t.prisma.supportRequest.findMany.mockResolvedValue([consulta(40, hace(500)), consulta(42, hace(200))]);
    await t.svc.revisar([], AHORA);
    expect(t.avisos()).toEqual([]);
    expect(t.estado.get('vigilancia:desde')).toEqual({ desde: AHORA.toISOString() });

    // Otra instancia: desde cuándo se controla está en la base.
    for (const minutos of [25, 30, 45]) await t.nuevo().revisar([], en(minutos));
    expect(t.avisos().map((a) => [a.evento, a.titulo])).toEqual([
      ['espera_respuesta', 'Carla espera respuesta hace 35 minutos'], ['soporte_sin_responder', 'Consulta #42 sin responder'],
    ]);
  });

  it('no mira las charlas de los socios, las de otra cuenta de Instagram ni las de la tienda', async () => {
    const t = armar({ desde: hace(5000) });
    const enCanal = (channel: string) => ({ messages: [{ ...charla('x', hace(40)).messages[0], channel }] });
    t.prisma.conversation.findMany.mockResolvedValue([
      charla('c-socio', hace(40), { customer: { firstName: 'Socio', whatsappId: '540000000001' } }),
      charla('c-otra', hace(40), { ...enCanal('INSTAGRAM'), instagramCuenta: 'ig-vieja' }),
      charla('c-tienda', hace(40), enCanal('STOREFRONT')),
      charla('c-sin', hace(40), { messages: [] }),
      charla('c-ig', hace(40), { ...enCanal('INSTAGRAM'), instagramCuenta: 'ig-1', customer: { firstName: 'Carla', whatsappId: null } }),
    ]);
    await t.svc.revisar([], AHORA);
    expect(t.avisos().map((a) => a.asunto)).toEqual(['ig:c-ig']);
    const { where, take } = t.prisma.conversation.findMany.mock.calls[0][0];
    expect(where).toMatchObject({ businessId: EMPRESA, isArchived: false, botEstado: { in: ['DERIVADO', 'PAUSADO', 'OFF'] } });
    expect(take).toBeGreaterThan(0);
  });

  it('de a pocos por corrida, primero lo que está por vencer, y el resto en la siguiente', async () => {
    const t = armar({ desde: hace(5000) });
    const charlas = Array.from({ length: MAXIMO_POR_CORRIDA + 1 }, (_, i) => charla(`c-${i}`, hace(40)));
    t.prisma.conversation.findMany.mockResolvedValue([...charlas, charla('c-vence', hace(22 * 60 + 5))]);
    await t.svc.revisar([], AHORA);
    expect(t.avisos()).toHaveLength(MAXIMO_POR_CORRIDA);
    expect(t.avisos()[0].evento).toBe('whatsapp_por_vencer');
    await t.svc.revisar([], en(5));
    await t.svc.revisar([], en(10));
    expect(new Set(t.avisos().map((a) => a.unaVez)).size).toBe(charlas.length + 1);
    expect(t.avisos()).toHaveLength(charlas.length + 1);
  });

  it('si una consulta falla, lo demás sale igual y nunca tira', async () => {
    const t = armar({ desde: hace(5000) });
    t.prisma.conversation.findMany.mockRejectedValue(new Error('sin base'));
    t.prisma.cronRun.findMany.mockRejectedValue(new Error('sin base'));
    t.prisma.avisoEquipoEstado.findMany.mockRejectedValue(new Error('sin base'));
    t.resumenes.mandar.mockRejectedValue(new Error('sin base'));
    t.prisma.supportRequest.findMany.mockResolvedValue([consulta(42, hace(250))]);
    await expect(t.svc.revisar([{ paso: 'Search Console', error: 'x' }], AHORA)).resolves.toBeUndefined();
    expect(t.avisos().map((a) => a.evento)).toEqual(['soporte_sin_responder']);
    expect(t.resumenes.mandar).toHaveBeenCalledWith(AHORA);
    expect(t.svc.warn).toHaveBeenCalledTimes(4);
  });

  it('con el envío entero: si Expo falla sale en la corrida siguiente, y en el historial queda uno', async () => {
    const t = armar({ desde: hace(5000) });
    const { equipo, expo, historial } = envioAlEquipo(t.prisma);
    expo.enviar.mockResolvedValueOnce([null]);
    t.prisma.conversation.findMany.mockResolvedValue([charla('c-1', hace(40))]);
    const svc = t.nuevo(equipo);
    for (const minutos of [0, 5, 10]) await svc.revisar([], en(minutos));
    expect(expo.enviar).toHaveBeenCalledTimes(2);
    const abre = '/superadmin?seccion=marketing&canal=whatsapp&charla=c-1';
    expect(expo.enviar.mock.calls[1][0]).toEqual([
      expect.objectContaining({
        title: 'Carla espera respuesta hace 45 minutos', body: 'Nadie tomó la conversación de WhatsApp.', collapseId: 'wa:c-1', data: { evento: 'espera_respuesta', ir: abre },
      }),
    ]);
    expect(historial).toEqual([expect.objectContaining({ asunto: 'espera-30:c-1:c-1-m', titulo: 'Carla espera respuesta hace 45 minutos', ir: abre })]);
  });

  it('sin el envío no consulta nada', async () => {
    const t = armar();
    await t.nuevo(null).revisar([], AHORA);
    expect(t.prisma.conversation.findMany).not.toHaveBeenCalled();
    expect(t.prisma.avisoEquipoEstado.createMany).not.toHaveBeenCalled();
  });
});

describe('se venció una suscripción', () => {
  const vencida = (n: number, over: Record<string, unknown> = {}) => ({
    id: `s${n}`, origin: 'COMP', esPrueba: true, gracePeriodDays: 7, currentPeriodEnd: new Date('2026-12-27T18:00:00Z'), business: { id: `b${n}`, name: `Tienda ${n}` }, ...over,
  });
  const alas = (hora: string, dia = '2026-12-28') => new Date(`${dia}T${hora}:00-03:00`);
  const lasVencidas = (t: ReturnType<typeof armar>) => t.avisos().filter((a) => a.evento === 'suscripcion_vencida');

  it('sale a la mañana y una sola vez; si paga y vuelve a vencer, otra', async () => {
    const t = armar({ desde: hace(5000) });
    t.prisma.subscription.findMany.mockResolvedValue([vencida(1)]);
    // Recién marcada, y antes de las 9.
    for (const hora of ['00:05', '08:55']) await t.svc.revisar([], alas(hora));
    expect(t.prisma.subscription.findMany).not.toHaveBeenCalled();
    for (const [hora, dia] of [['09:00', '2026-12-28'], ['09:05', '2026-12-28'], ['09:00', '2026-12-29']]) await t.nuevo().revisar([], alas(hora, dia));
    expect(lasVencidas(t).map((a) => [a.titulo, a.negocioId])).toEqual([['Suscripción vencida: Tienda 1', 'b1']]);

    t.prisma.subscription.findMany.mockResolvedValue([vencida(1, { origin: 'PAID', currentPeriodEnd: new Date('2027-01-27T18:00:00Z') })]);
    await t.svc.revisar([], alas('09:00', '2027-01-28'));
    expect(lasVencidas(t)).toHaveLength(2);
  });

  it('mira las que están en los días de gracia, sin las de prueba ni las demos', async () => {
    const t = armar({ desde: hace(5000) });
    await t.svc.revisar([], AHORA);
    expect(t.prisma.subscription.findMany.mock.calls[0][0].where).toEqual({ status: 'PAST_DUE', business: { isTest: false, isDemo: false } });
    expect(t.avisos()).toEqual([]);
  });

  it('hasta tres, cada una con su aviso; si son más, uno solo, y al día siguiente nada más que la nueva', async () => {
    const tres = armar({ desde: hace(5000) });
    tres.prisma.subscription.findMany.mockResolvedValue([vencida(1), vencida(2), vencida(3)]);
    await tres.svc.revisar([], AHORA);
    expect(lasVencidas(tres).map((a) => a.negocioId)).toEqual(['b1', 'b2', 'b3']);

    const t = armar({ desde: hace(5000) });
    const cinco = [1, 2, 3, 4, 5].map((n) => vencida(n));
    t.prisma.subscription.findMany.mockResolvedValue(cinco);
    for (const minutos of [0, 5, 10]) await t.nuevo().revisar([], en(minutos));
    expect(lasVencidas(t).map((a) => a.titulo)).toEqual(['5 suscripciones vencidas']);
    t.prisma.subscription.findMany.mockResolvedValue([vencida(6, { currentPeriodEnd: AHORA }), ...cinco]);
    await t.svc.revisar([], alas('09:00', '2026-12-29'));
    expect(lasVencidas(t).map((a) => a.titulo)).toEqual(['5 suscripciones vencidas', 'Suscripción vencida: Tienda 6']);
  });

  it.each([1, 5])('con el envío entero (%i): si Expo falla sale en la corrida siguiente, y en el historial queda uno', async (cuantas) => {
    // El sonido sale de la hora de verdad (de 22 a 8 los avisos van en silencio): se fija el mediodía, o de noche falla.
    jest.useFakeTimers({ now: AHORA, advanceTimers: true });
    try {
      const t = armar({ desde: hace(5000) });
      const { equipo, expo, historial } = envioAlEquipo(t.prisma);
      expo.enviar.mockResolvedValueOnce([null]);
      t.prisma.subscription.findMany.mockResolvedValue(Array.from({ length: cuantas }, (_, i) => vencida(i + 1)));
      const svc = t.nuevo(equipo);
      for (const minutos of [0, 5, 10]) await svc.revisar([], en(minutos));
      expect(expo.enviar).toHaveBeenCalledTimes(2);
      const [titulo, ir] = cuantas === 1 ? ['Suscripción vencida: Tienda 1', '/superadmin/negocios/b1'] : ['5 suscripciones vencidas', '/superadmin?seccion=negocios'];
      expect(expo.enviar.mock.calls[1][0]).toEqual([expect.objectContaining({ title: titulo, threadId: 'pagos', sound: 'default', data: { evento: 'suscripcion_vencida', ir } })]);
      expect(historial).toEqual([expect.objectContaining({ evento: 'suscripcion_vencida', titulo, ir })]);
      expect(svc.warn).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('llega antes que el resumen, que dice cuántas son', async () => {
    const t = armar({ desde: hace(5000) });
    t.prisma.subscription.findMany.mockResolvedValue([vencida(1)]);
    await t.svc.revisar([], alas('09:00'));
    expect(t.equipo.avisar.mock.invocationCallOrder[0]).toBeLessThan(t.resumenes.mandar.mock.invocationCallOrder[0]);
  });
});

describe('falló una tarea automática', () => {
  const RECORDATORIOS = { paso: 'Recordatorios de reservas', error: 'sin base' } as const;

  it('un paso que sigue fallando a los 10 minutos avisa una vez, y si nada falla no escribe nada', async () => {
    const t = armar({ desde: hace(5000) });
    await t.svc.revisar([], AHORA);
    expect(t.prisma.avisoEquipoEstado.upsert).not.toHaveBeenCalled();
    for (let i = 1; i <= 8; i++) await t.svc.revisar([RECORDATORIOS], en(i * 5));
    expect(t.avisos()).toEqual([expect.objectContaining({ evento: 'tarea_fallida', titulo: 'Fallan los recordatorios de reservas por correo' })]);
    // Cuando empieza a fallar y cuando se avisa.
    expect(t.prisma.avisoEquipoEstado.upsert).toHaveBeenCalledTimes(2);
  });

  it('si Expo no lo tomó, lo vuelve a intentar', async () => {
    const t = armar({ desde: hace(5000) });
    t.equipo.avisar.mockResolvedValueOnce(undefined);
    for (let i = 0; i <= 4; i++) await t.svc.revisar([RECORDATORIOS], en(i * 5));
    expect(t.avisos().map((a) => a.evento)).toEqual(['tarea_fallida', 'tarea_fallida']);
  });

  it('lo de la medianoche se anota ahí y sale en la corrida siguiente de los 5 minutos', async () => {
    const t = armar({ desde: hace(5000) });
    await t.svc.deLaNoche([{ paso: 'Sincronización de costos', error: 'timeout' }], AHORA);
    expect(t.avisos()).toEqual([]);
    await t.svc.revisar([], en(5));
    await t.svc.revisar([], en(10));
    expect(t.avisos()).toEqual([
      expect.objectContaining({
        titulo: 'Falló la actualización de los costos', cuerpo: 'El gasto del mes quedó sin actualizar. Se vuelve a intentar a la medianoche. Error: «timeout»', asunto: 'tareas:noche',
      }),
    ]);
  });

  it('el reporte de los lunes dice a cuántas tiendas no les llegó', async () => {
    const t = armar({ desde: hace(5000) });
    t.prisma.business.count.mockResolvedValue(40);
    await t.svc.delReporteSemanal({ reportes: 40, sinCanal: 0 }, '', AHORA);
    await t.svc.revisar([], AHORA);
    expect(t.avisos()).toEqual([]);
    await t.svc.delReporteSemanal({ reportes: 35, sinCanal: 1 }, '', AHORA);
    await t.svc.revisar([], en(5));
    expect(t.avisos()).toEqual([expect.objectContaining({ titulo: 'Falló el reporte semanal', cuerpo: 'No se envió a 6 de 40 tiendas.' })]);
  });

  it('las cuenta sobre las mismas tiendas a las que se lo manda', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const reportes = new WeeklyReportsService({
      business: { findFirst: jest.fn().mockResolvedValue({ id: EMPRESA }), findMany }, whatsappConnection: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService);
    Object.assign((reportes as unknown as { logger: object }).logger, { log: jest.fn() });
    await reportes.enviarSemana(AHORA);
    // A los puntos de venta también se les manda, pero `enviarSemana` los cuenta aparte.
    const { posConfig, ...tiendas } = tiendasDelReporte(EMPRESA);
    expect(posConfig).toEqual({ is: null });
    expect(tiendas).toEqual(findMany.mock.calls[0][0].where);
  });

  it('una corrida programada que terminó con error avisa una vez, con a cuántos afectó', async () => {
    const t = armar({ desde: hace(5000) });
    const [noche, resumen, reporte] = CORRIDAS_BIEN;
    t.prisma.cronRun.findMany.mockResolvedValue([{ ...noche, ok: false, detalle: 'connect ETIMEDOUT' }, { ...resumen, ok: false }, reporte]);
    t.prisma.subscription.count.mockResolvedValue(6);
    t.prisma.notificationConfig.findMany.mockResolvedValue([
      { businessId: 'n-1', matrix: {} }, { businessId: 'n-2', matrix: { resumen_diario: { panel: true } } }, { businessId: 'n-3', matrix: { resumen_diario: { panel: false } } }, { businessId: 'n-4', matrix: null },
    ]);
    t.prisma.notification.findMany.mockResolvedValue([{ businessId: 'n-1' }]);
    await t.svc.revisar([], AHORA);
    await t.svc.revisar([], en(5));
    expect(t.avisos().map((a) => [a.titulo, a.cuerpo])).toEqual([
      ['Falló el control de los cobros', '6 suscripciones vencidas pueden haber quedado sin revisar. Error: «connect ETIMEDOUT»'],
      ['Falló el resumen del día de los negocios', '2 negocios no lo recibieron.'],
    ]);
    expect(t.prisma.notification.findMany.mock.calls[0][0].where).toMatchObject({ event: 'resumen_diario', businessId: { in: ['n-1', 'n-2', 'n-4'] } });
  });

  it('si no se puede contar a cuántos afectó, el aviso sale igual', async () => {
    const t = armar({ desde: hace(5000) });
    t.prisma.cronRun.findMany.mockResolvedValue(CORRIDAS_BIEN.slice(1));
    t.prisma.subscription.count.mockRejectedValue(new Error('sin base'));
    await t.svc.revisar([], AHORA);
    expect(t.avisos()).toEqual([expect.objectContaining({ titulo: 'No se ejecutó el control de los cobros', cuerpo: 'El detalle está en el registro de la API.' })]);
  });
});

describe('el enganche en los disparos de Cloud Scheduler', () => {
  const corridas = { correrUnaVez: jest.fn(async (_job: string, runKey: string, f: () => Promise<void>) => { await f(); return { ok: true, corrio: true, runKey }; }) };

  /** El controlador con solo lo que se le pasa: los demás servicios son opcionales. */
  function controlador(servicios: Record<string, unknown>) {
    const suelto = new Proxy({}, { get: () => jest.fn().mockResolvedValue(undefined) });
    const ctrl = new (InternalCronController as unknown as new (...a: unknown[]) => InternalCronController)(suelto, suelto, suelto, corridas);
    const vigilancia = { revisar: jest.fn().mockResolvedValue(undefined), deLaNoche: jest.fn().mockResolvedValue(undefined), delReporteSemanal: jest.fn().mockResolvedValue(undefined) };
    Object.assign(ctrl, { vigilancia, ...servicios });
    Object.assign((ctrl as unknown as { logger: object }).logger, { error: jest.fn(), log: jest.fn() });
    return { ctrl, vigilancia };
  }
  const roto = (metodo: string) => ({ [metodo]: jest.fn().mockRejectedValue(new Error('sin base')) });

  it('Nest lo arma con la vigilancia, los resúmenes y el envío adentro', async () => {
    const equipo = {};
    const modulo = await Test.createTestingModule({
      controllers: [InternalCronController],
      providers: [CronRunsService, ResumenesService, VigilanciaService, { provide: NotificacionesEquipoService, useValue: equipo }],
    })
      .useMocker(() => ({ get: () => undefined }))
      .compile();
    const vigilancia = modulo.get(VigilanciaService);
    expect(modulo.get(InternalCronController)['vigilancia']).toBe(vigilancia);
    expect(vigilancia['resumenes']).toBe(modulo.get(ResumenesService));
    expect([vigilancia['equipo'], vigilancia['resumenes']['equipo']].every((e) => e === (equipo as unknown))).toBe(true);
  });

  it('cada 5 minutos: al final de todo, con lo que falló', async () => {
    const verificar = jest.fn().mockResolvedValue({ revisados: 1, activados: [] });
    const { ctrl, vigilancia } = controlador({ reservasRecordatorios: roto('enviarPendientes'), domains: { verificarPendientes: verificar }, avisoPedido: roto('prepararPlantillas') });
    await expect(ctrl.instagramCada5Minutos()).resolves.toMatchObject({ dominios: { revisados: 1 }, recordatorios: undefined });
    expect(vigilancia.revisar.mock.calls).toEqual([
      [[{ paso: 'Recordatorios de reservas', error: 'sin base' }, { paso: 'Plantillas de pedido nuevo', error: 'sin base' }]],
    ]);
    expect(verificar.mock.invocationCallOrder[0]).toBeLessThan(vigilancia.revisar.mock.invocationCallOrder[0]);
  });

  it('los correos de turnos de la mañana que no salen también cuentan', async () => {
    // Lunes a las 8 de Argentina: salen los del día y los de la semana.
    jest.useFakeTimers({ now: new Date('2026-12-28T11:00:00Z') });
    try {
      const deLaSemana = jest.fn().mockResolvedValue(undefined);
      const { ctrl, vigilancia } = controlador({ turnosAvisos: { ...roto('delDia'), deLaSemana } });
      await ctrl.instagramCada5Minutos();
      expect(deLaSemana).toHaveBeenCalled();
      expect(vigilancia.revisar).toHaveBeenCalledWith([{ paso: 'turnos-del-dia', error: 'sin base' }]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('si se corta en lo primero, avisa igual y el disparo sigue dando error', async () => {
    const { ctrl, vigilancia } = controlador({ instagramPublicaciones: roto('procesarPendientes') });
    await expect(ctrl.instagramCada5Minutos()).rejects.toThrow('sin base');
    expect(vigilancia.revisar).toHaveBeenCalledWith([{ paso: 'Publicaciones de Instagram', error: 'sin base' }]);
  });

  it('a la medianoche anota lo que falló, y nada si salió todo', async () => {
    const mal = controlador({ costs: roto('syncAll'), searchConsole: roto('mantenimientoNocturno') });
    await mal.ctrl.nightlySubscriptionsMaintenance();
    expect(mal.vigilancia.deLaNoche.mock.calls).toEqual([[[{ paso: 'Sincronización de costos', error: 'sin base' }, { paso: 'Search Console', error: 'sin base' }]]]);
    const bien = controlador({});
    await bien.ctrl.nightlySubscriptionsMaintenance();
    expect(bien.vigilancia.deLaNoche).toHaveBeenCalledWith([]);
  });

  it('los lunes pasa cómo salió el reporte, y el aviso a los negocios sale igual', async () => {
    const envio = { reportes: 3, sinCanal: 1, enlaces: { 'n-1': 'https://ejemplo.com/reporte/x' } };
    const notifications = { reporteSemanal: jest.fn().mockResolvedValue(undefined) };
    const bien = controlador({ weeklyReports: { enviarSemana: jest.fn().mockResolvedValue(envio) }, notifications });
    await bien.ctrl.reporteSemanal();
    expect(bien.vigilancia.delReporteSemanal).toHaveBeenCalledWith(envio);
    expect(notifications.reporteSemanal).toHaveBeenCalledWith(envio.enlaces);
    const mal = controlador({ weeklyReports: roto('enviarSemana'), notifications });
    await mal.ctrl.reporteSemanal();
    expect(mal.vigilancia.delReporteSemanal).toHaveBeenCalledWith(null, 'sin base');
    expect(notifications.reporteSemanal).toHaveBeenLastCalledWith({});
  });
});
