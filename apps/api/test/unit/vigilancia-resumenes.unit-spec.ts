// Los resúmenes a hora fija del equipo, los avisos 28 a 32 (src/notificaciones-app/vigilancia/resumenes.ts y
// resumenes.service.ts): a qué hora salen, de qué días hablan, qué dicen, y que cada uno salga una sola vez.
import 'reflect-metadata';
import { Prisma } from '@prisma/client';
import type { ConfigService } from '@nestjs/config';
import { CronRunsService } from '../../src/internal-cron/cron-runs.service';
import { MOTIVO_OTRO_RUBRO, MOTIVO_PIDIO_PERSONA, MOTIVO_SIN_RESPUESTA } from '../../src/marketing/motivos-de-charla';
import type { AvisoAlEquipo } from '../../src/notificaciones-app/avisos-del-equipo';
import type { NotificacionesEquipoService } from '../../src/notificaciones-app/notificaciones-equipo.service';
import {
  elMesPasado, hoyEntero, lasDosSemanas, resumenesQueTocan, textoDelDia, textoDelMes, textoDeLaSemana, textoDeOrbi, textoDePendientes,
} from '../../src/notificaciones-app/vigilancia/resumenes';
import { ResumenesService } from '../../src/notificaciones-app/vigilancia/resumenes.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { avisoDeAlta, avisoDeAltaDirecta } from '../../src/subscriptions/avisos-al-telefono';
import { envioAlEquipo } from '../helpers/envio-al-equipo';

/** Una hora de Argentina. */
const ar = (fecha: string, hora: string) => new Date(`${fecha}T${hora}:00-03:00`);
const iso = (r: { desde: Date; hasta: Date }) => [r.desde.toISOString(), r.hasta.toISOString()];

describe('cuándo sale cada uno, en hora argentina', () => {
  it.each([
    // Martes.
    ['2026-12-29', '08:59', []],
    ['2026-12-29', '09:00', ['pendientes']],
    // La API estuvo caída a las 9: sale cuando vuelve, pero no a la tarde.
    ['2026-12-29', '11:55', ['pendientes']],
    ['2026-12-29', '12:00', []],
    ['2026-12-29', '20:55', []],
    ['2026-12-29', '21:00', ['dia']],
    ['2026-12-29', '23:59', ['dia']],
    ['2026-12-30', '00:00', []],
    // Lunes.
    ['2026-12-28', '09:00', ['pendientes', 'semana', 'orbi']],
    ['2026-12-28', '17:55', ['semana', 'orbi']],
    ['2026-12-28', '18:00', []],
    // El 1.
    ['2027-01-01', '09:05', ['pendientes', 'mes']],
    ['2027-02-01', '09:05', ['pendientes', 'semana', 'orbi', 'mes']],
  ])('%s %s', (fecha, hora, esperados) => {
    expect(resumenesQueTocan(ar(fecha, hora))).toEqual(esperados);
  });

  it('habla de los días que corresponden', () => {
    expect(iso(hoyEntero(ar('2026-12-31', '21:30')))).toEqual(['2026-12-31T03:00:00.000Z', '2027-01-01T03:00:00.000Z']);
    const { semana, anterior } = lasDosSemanas(ar('2026-12-28', '09:00'));
    expect(iso(semana)).toEqual(['2026-12-21T03:00:00.000Z', '2026-12-28T03:00:00.000Z']);
    expect(iso(anterior)).toEqual(['2026-12-14T03:00:00.000Z', '2026-12-21T03:00:00.000Z']);
    expect(iso(elMesPasado(ar('2027-01-01', '09:00')))).toEqual(['2026-12-01T03:00:00.000Z', '2027-01-01T03:00:00.000Z']);
  });
});

describe('qué dicen', () => {
  it('28. lo pendiente, sin lo que está en cero', () => {
    expect(textoDePendientes({ charlas: 3, consultas: 2, vencidos: 1, pruebas: 1 })).toEqual({
      titulo: 'Pendientes de hoy: 7', cuerpo: '3 conversaciones, 2 consultas de soporte, 1 pago vencido y 1 prueba por vencer.',
    });
    expect(textoDePendientes({ charlas: 0, consultas: 1, vencidos: 0, pruebas: 0 })).toEqual({ titulo: 'Pendientes de hoy: 1', cuerpo: '1 consulta de soporte.' });
    expect(textoDePendientes({ charlas: 1, consultas: 0, vencidos: 2, pruebas: 3 })?.cuerpo).toBe('1 conversación, 2 pagos vencidos y 3 pruebas por vencer.');
    expect(textoDePendientes({ charlas: 0, consultas: 0, vencidos: 0, pruebas: 0 })).toBeNull();
  });

  it('29. cómo cerró el día', () => {
    expect(textoDelDia({ nuevos: 2, pagos: 3, cobrado: 54000, consultas: 5 })).toEqual({
      titulo: 'Resumen del día', cuerpo: '2 negocios nuevos, 3 pagos por $54.000 y 5 conversaciones derivadas al equipo.',
    });
    expect(textoDelDia({ nuevos: 1, pagos: 1, cobrado: 18000, consultas: 1 })?.cuerpo).toBe('1 negocio nuevo, 1 pago por $18.000 y 1 conversación derivada al equipo.');
    expect(textoDelDia({ nuevos: 0, pagos: 0, cobrado: 0, consultas: 1 })?.cuerpo).toBe('1 conversación derivada al equipo.');
    expect(textoDelDia({ nuevos: 0, pagos: 0, cobrado: 0, consultas: 0 })).toBeNull();
  });

  it('30. la semana, comparada con la anterior', () => {
    const semana = { nuevos: 5, bajas: 1, cobrado: 120000 };
    expect(textoDeLaSemana(semana, { nuevos: 3, bajas: 0, cobrado: 100000 }, ['la web', 'WhatsApp', 'la web', 'la web', 'WhatsApp'])).toEqual({
      titulo: 'Resumen de la semana',
      cuerpo: '5 negocios nuevos, 2 más que la anterior. 1 baja. Ingresos: $120.000, $20.000 más que la anterior. Llegaron 3 por la web y 2 por WhatsApp.',
    });
    expect(textoDeLaSemana({ nuevos: 1, bajas: 2, cobrado: 0 }, { nuevos: 4, bajas: 0, cobrado: 50000 }, ['un anuncio de Instagram'])?.cuerpo).toBe(
      '1 negocio nuevo, 3 menos que la anterior. 2 bajas. Sin ingresos; la semana anterior, $50.000. Llegó por un anuncio de Instagram.',
    );
    expect(textoDeLaSemana({ nuevos: 0, bajas: 0, cobrado: 9000 }, { nuevos: 0, bajas: 0, cobrado: 9000 }, [])?.cuerpo).toBe(
      'Ningún negocio nuevo, igual que la anterior. Ingresos: $9.000, igual que la anterior.',
    );
    const nada = { nuevos: 0, bajas: 0, cobrado: 0 };
    expect(textoDeLaSemana(nada, nada, [])).toBeNull();
    // Una semana en cero después de una con movimiento es para mirar.
    expect(textoDeLaSemana(nada, { ...nada, nuevos: 2 }, [])?.cuerpo).toBe('Ningún negocio nuevo, 2 menos que la anterior.');
  });

  it('30. con muchos orígenes entra igual en el aviso', () => {
    const vinieron = ['un anuncio de Instagram', 'un anuncio de Instagram', 'un anuncio de Facebook', 'un anuncio de Facebook', 'WhatsApp', 'WhatsApp', 'la captación', 'Google'];
    const cuerpo = textoDeLaSemana({ nuevos: 8, bajas: 12, cobrado: 12_345_678 }, { nuevos: 1, bajas: 0, cobrado: 1_234_567 }, vinieron)!.cuerpo;
    expect(cuerpo).toContain('Llegaron 2 por un anuncio de Instagram, 2 por un anuncio de Facebook, 2 por WhatsApp y 2 por otra vía.');
    expect(cuerpo.length).toBeLessThanOrEqual(240);
    expect(textoDeLaSemana({ nuevos: 2, bajas: 0, cobrado: 0 }, { nuevos: 0, bajas: 0, cobrado: 0 }, ['la web', 'la web'])?.cuerpo).toContain('Llegaron por la web.');
  });

  it('30. de quien no se sabe de dónde vino no inventa nada', () => {
    const dos = (vinieronPor: (string | null)[]) => textoDeLaSemana({ nuevos: 2, bajas: 0, cobrado: 0 }, { nuevos: 0, bajas: 0, cobrado: 0 }, vinieronPor)?.cuerpo;
    expect(dos(['la web', null])).toBe('2 negocios nuevos, 2 más que la anterior. Llegaron 1 por la web y 1 por otra vía.');
    expect(dos([null, null])).toBe('2 negocios nuevos, 2 más que la anterior.');
  });

  it('31. el mes: lo que entró, lo que se gastó y los clientes activos por módulo', () => {
    const activos = [{ modulo: 'TIENDA', cuantos: 30 }, { modulo: 'TURNOS', cuantos: 4 }, { modulo: 'GIMNASIO', cuantos: 0 }, { modulo: 'ALQUILERES', cuantos: 1 }] as const;
    expect(textoDelMes('2027-01', { cobrado: 1_200_000, gastado: 85.4, activos })).toEqual({
      titulo: 'Resumen de enero', cuerpo: 'Ingresos: $1.200.000. Gastos: US$ 85. Clientes activos: 30 de Tienda, 4 de Turnos y 1 de Alquileres.',
    });
    expect(textoDelMes('2026-12', { cobrado: 0, gastado: null, activos })).toMatchObject({ titulo: 'Resumen de diciembre', cuerpo: expect.stringMatching(/^Sin ingresos\. Clientes/) });
    expect(textoDelMes('2026-12', { cobrado: 0, gastado: null, activos: [] })).toBeNull();
  });

  it('32. la semana de Orbi', () => {
    expect(textoDeOrbi({ resolvio: 84, nosPaso: 9, noSupo: 3 })).toEqual({ titulo: 'Resumen semanal de Orbi', cuerpo: 'Resolvió 84 conversaciones y derivó 9 al equipo. En 3 no supo qué responder.' });
    expect(textoDeOrbi({ resolvio: 1, nosPaso: 0, noSupo: 0 })?.cuerpo).toBe('Resolvió 1 conversación y no derivó ninguna.');
    expect(textoDeOrbi({ resolvio: 0, nosPaso: 1, noSupo: 1 })?.cuerpo).toBe('Derivó 1 conversación al equipo y no resolvió ninguna. En 1 no supo qué responder.');
    expect(textoDeOrbi({ resolvio: 0, nosPaso: 0, noSupo: 0 })).toBeNull();
  });
});

// ─── El servicio ────────────────────────────────────────────────────────────

const EMPRESA = 'n-empresa';
const SOCIO = '5490000000001';

/** cron_runs con su único por (job, runKey), que es lo que resuelve dos corridas a la vez. */
function cronRuns() {
  const filas = new Map<string, { id: string; job: string; runKey: string; startedAt: Date; finishedAt: Date | null; ok: boolean | null }>();
  const de = ({ job, runKey }: { job: string; runKey: string }) => `${job} ${runKey}`;
  return {
    filas,
    create: jest.fn(async ({ data }: { data: { job: string; runKey: string } }) => {
      if (filas.has(de(data))) throw new Prisma.PrismaClientKnownRequestError('repetida', { code: 'P2002', clientVersion: 'x' });
      filas.set(de(data), { id: de(data), ...data, startedAt: new Date(), finishedAt: null, ok: null });
    }),
    update: jest.fn(async ({ where, data }: { where: { id?: string; job_runKey?: { job: string; runKey: string } }; data: object }) => {
      Object.assign(filas.get(where.id ?? de(where.job_runKey!))!, data);
    }),
    findUnique: jest.fn(async ({ where }: { where: { job_runKey: { job: string; runKey: string } } }) => filas.get(de(where.job_runKey)) ?? null),
    findMany: jest.fn(async ({ where }: { where: { job: { in: string[] }; runKey: string } }) =>
      [...filas.values()].filter((f) => f.ok && f.runKey === where.runKey && where.job.in.includes(f.job)),
    ),
  };
}

function armar(over: Record<string, unknown> = {}) {
  const enviados = new Set<string>();
  const historial = new Set<string>();
  const corridas = cronRuns();
  const cero = () => jest.fn().mockResolvedValue(0);
  const nada = () => jest.fn().mockResolvedValue([]);
  const prisma = {
    cronRun: corridas,
    business: { findFirst: jest.fn().mockResolvedValue({ id: EMPRESA }), count: cero(), findMany: nada() },
    marketingWhatsappBot: { findUnique: jest.fn().mockResolvedValue({ socios: [{ nombre: 'Socio', numero: SOCIO }] }) },
    instagramConnection: { findUnique: jest.fn().mockResolvedValue({ igUserId: 'ig-1' }) },
    conversation: { count: cero(), findMany: nada() },
    message: { groupBy: nada() },
    supportRequest: { count: cero() },
    subscription: { count: cero() },
    subscriptionPayment: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null }, _count: { _all: 0 } }) },
    costSnapshot: { aggregate: jest.fn().mockResolvedValue({ _sum: { amountUsd: null } }) },
    altaWhatsapp: { findMany: nada() },
    avisoEquipoEnviado: { count: jest.fn(async ({ where }: { where: { asunto: string } }) => Number(enviados.has(where.asunto))) },
    avisoEquipoRecibido: { findMany: nada(), count: jest.fn(async ({ where }: { where: { asunto: string } }) => Number(historial.has(where.asunto))) },
    ...over,
  };
  const equipo = {
    avisar: jest.fn(async (aviso: AvisoAlEquipo) => {
      enviados.add(aviso.unaVez!);
      historial.add(aviso.unaVez!);
    }),
  };
  const config = { get: () => undefined } as unknown as ConfigService;
  const otro = (envio: object = equipo) => {
    const svc = new ResumenesService(prisma as unknown as PrismaService, config, new CronRunsService(prisma as unknown as PrismaService), envio as NotificacionesEquipoService);
    for (const s of [svc, (svc as unknown as { corridas: object }).corridas]) Object.assign((s as unknown as { logger: object }).logger, { log: jest.fn(), warn: jest.fn() });
    return svc;
  };
  return { svc: otro(), otro, prisma, equipo, enviados, historial, corridas };
}

const textos = (equipo: { avisar: jest.Mock }) => equipo.avisar.mock.calls.map(([a]: [AvisoAlEquipo]) => a);

describe('salen una sola vez', () => {
  const MARTES = ar('2026-12-29', '09:02');
  const conPendientes = () => ({ supportRequest: { count: jest.fn().mockResolvedValue(2) } });

  it('aunque corra cada 5 minutos o dos instancias a la vez', async () => {
    const t = armar(conPendientes());
    await Promise.all([t.svc.mandar(MARTES), t.otro().mandar(MARTES)]);
    for (const hora of ['09:07', '09:12', '11:55']) await t.svc.mandar(ar('2026-12-29', hora));
    expect(textos(t.equipo)).toEqual([
      { evento: 'resumen_pendientes', titulo: 'Pendientes de hoy: 2', cuerpo: '2 consultas de soporte.', asunto: 'resumen-pendientes', unaVez: 'resumen-pendientes:2026-12-29' },
    ]);
    await t.svc.mandar(ar('2026-12-30', '09:02'));
    expect(textos(t.equipo).map((a) => a.unaVez)).toEqual(['resumen-pendientes:2026-12-29', 'resumen-pendientes:2026-12-30']);
  });

  it('sin nada para contar no sale, ni más tarde ese día', async () => {
    const t = armar();
    await t.svc.mandar(MARTES);
    t.prisma.supportRequest.count.mockResolvedValue(1);
    await t.svc.mandar(ar('2026-12-29', '09:32'));
    expect(t.equipo.avisar).not.toHaveBeenCalled();
  });

  it('fuera de hora no consulta nada', async () => {
    const t = armar(conPendientes());
    await t.svc.mandar(ar('2026-12-29', '15:00'));
    expect(t.corridas.findMany).not.toHaveBeenCalled();
    expect(t.prisma.supportRequest.count).not.toHaveBeenCalled();
  });

  it('si falla una consulta no sale con números a medias: sale en la corrida siguiente', async () => {
    const t = armar({ supportRequest: { count: jest.fn().mockRejectedValueOnce(new Error('sin base')).mockResolvedValue(2) } });
    await expect(t.svc.mandar(MARTES)).resolves.toBeUndefined();
    expect(t.equipo.avisar).not.toHaveBeenCalled();
    await t.svc.mandar(ar('2026-12-29', '09:07'));
    expect(t.equipo.avisar).toHaveBeenCalledTimes(1);
  });

  it('si uno falla, los otros del lunes salen igual', async () => {
    const t = armar({
      ...conPendientes(),
      subscriptionPayment: { aggregate: jest.fn().mockRejectedValue(new Error('sin base')) },
      conversation: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([{ id: 'c-1', botMotivo: MOTIVO_PIDIO_PERSONA }]) },
    });
    await t.svc.mandar(ar('2026-12-28', '09:02'));
    expect(textos(t.equipo).map((a) => a.evento)).toEqual(['resumen_pendientes', 'resumen_orbi']);
  });

  it('si Expo no lo tomó, se vuelve a intentar', async () => {
    const t = armar(conPendientes());
    // Lo que hace avisar() cuando Expo falla: borra la marca y deja el historial.
    t.equipo.avisar.mockImplementationOnce(async (aviso: AvisoAlEquipo) => void t.historial.add(aviso.unaVez!));
    await t.svc.mandar(MARTES);
    await t.svc.mandar(ar('2026-12-29', '09:07'));
    await t.svc.mandar(ar('2026-12-29', '09:12'));
    expect(t.equipo.avisar).toHaveBeenCalledTimes(2);
  });

  it('con el envío entero: si Expo falla sale en la corrida siguiente, y en el historial queda uno', async () => {
    const t = armar(conPendientes());
    const { equipo, expo, historial } = envioAlEquipo(t.prisma);
    expo.enviar.mockResolvedValueOnce([null]);
    const svc = t.otro(equipo);
    for (const hora of ['09:02', '09:07', '09:12']) await svc.mandar(ar('2026-12-29', hora));
    expect(expo.enviar).toHaveBeenCalledTimes(2);
    expect(historial).toEqual([expect.objectContaining({ evento: 'resumen_pendientes', asunto: 'resumen-pendientes:2026-12-29', titulo: 'Pendientes de hoy: 2', ir: '/superadmin' })]);
  });

  it('si no hay nadie para recibirlo, queda hecho', async () => {
    const t = armar(conPendientes());
    t.equipo.avisar.mockResolvedValue(undefined);
    await t.svc.mandar(MARTES);
    await t.svc.mandar(ar('2026-12-29', '09:07'));
    expect(t.equipo.avisar).toHaveBeenCalledTimes(1);
  });
});

describe('con los números del superadmin', () => {
  const REALES = { isTest: false, isDemo: false };

  it('28. charlas esperando al equipo sin las de los socios, consultas abiertas, pagos vencidos y pruebas que vencen hoy', async () => {
    const t = armar({
      conversation: { count: jest.fn(async ({ where }) => (where.messages.some.channel === 'WHATSAPP' ? 2 : 1)), findMany: jest.fn() },
      supportRequest: { count: jest.fn().mockResolvedValue(2) },
      subscription: { count: jest.fn(async ({ where }) => (where.status === 'PAST_DUE' ? 4 : 1)) },
    });
    await t.svc.mandar(ar('2026-12-29', '09:02'));
    expect(textos(t.equipo)[0]).toMatchObject({ titulo: 'Pendientes de hoy: 10', cuerpo: '3 conversaciones, 2 consultas de soporte, 4 pagos vencidos y 1 prueba por vencer.' });
    expect(t.prisma.conversation.count).toHaveBeenCalledWith({
      where: {
        businessId: EMPRESA, customer: { OR: [{ whatsappId: null }, { whatsappId: { notIn: [SOCIO] } }] }, botEstado: 'DERIVADO', messages: { some: { channel: 'WHATSAPP' } },
      },
    });
    expect(t.prisma.conversation.count).toHaveBeenCalledWith({
      where: { businessId: EMPRESA, instagramCuenta: 'ig-1', botEstado: 'DERIVADO', messages: { some: { channel: 'INSTAGRAM' } } },
    });
    expect(t.prisma.supportRequest.count).toHaveBeenCalledWith({ where: { status: 'OPEN' } });
    expect(t.prisma.subscription.count).toHaveBeenCalledWith({ where: { status: 'PAST_DUE', business: REALES } });
    expect(t.prisma.subscription.count).toHaveBeenCalledWith({
      where: {
        esPrueba: true, origin: 'COMP', status: 'ACTIVE', business: REALES, currentPeriodEnd: { gte: new Date('2026-12-29T03:00:00Z'), lt: new Date('2026-12-30T03:00:00Z') },
      },
    });
  });

  it('29. las consultas humanas del día: las que siguen esperando y las que alguien ya contestó, cada charla una vez', async () => {
    const t = armar({
      business: { findFirst: jest.fn().mockResolvedValue({ id: EMPRESA }), count: jest.fn().mockResolvedValue(2) },
      subscriptionPayment: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: new Prisma.Decimal('54000') }, _count: { _all: 3 } }) },
      conversation: {
        count: jest.fn(),
        findMany: jest.fn().mockResolvedValue([{ id: 'c-1', botMotivo: MOTIVO_PIDIO_PERSONA }, { id: 'c-2', botMotivo: `${MOTIVO_OTRO_RUBRO} (Gimnasio)` }]),
      },
    });
    t.prisma.avisoEquipoRecibido.findMany.mockResolvedValue([
      { evento: 'consulta_humana', asunto: 'wa:c-1' }, { evento: 'orbi_no_supo', asunto: 'ig:c-3' }, { evento: 'consulta_humana', asunto: null },
    ]);
    await t.svc.mandar(ar('2026-12-29', '21:03'));
    expect(textos(t.equipo)[0]).toMatchObject({ evento: 'resumen_del_dia', cuerpo: '2 negocios nuevos, 3 pagos por $54.000 y 3 conversaciones derivadas al equipo.' });
    const hoy = { gte: new Date('2026-12-29T03:00:00Z'), lt: new Date('2026-12-30T03:00:00Z') };
    expect(t.prisma.business.count).toHaveBeenCalledWith({ where: { ...REALES, createdAt: hoy } });
    expect(t.prisma.subscriptionPayment.aggregate.mock.calls[0][0].where).toEqual({ status: 'APPROVED', paidAt: hoy, subscription: { business: REALES } });
  });

  it('30. de dónde vinieron sale del aviso del alta; sin ese aviso solo se sabe si la creó por WhatsApp', async () => {
    const nuevos = ['n-1', 'n-2', 'n-3', 'n-4', 'n-5'];
    const negocio = (id: string) => ({ id, name: 'Tienda Sol' });
    // Como lo guarda NotificacionesEquipoService en el historial.
    const enElHistorial = ({ evento, asunto, unaVez, cuerpo }: AvisoAlEquipo) => ({ evento, asunto: unaVez ?? asunto, cuerpo });
    const alta = (id: string, vinoPor: Parameters<typeof avisoDeAlta>[0]['vinoPor']) =>
      enElHistorial(avisoDeAlta({ negocio: negocio(id), modulo: 'tienda', vinoPor, entro: { diasGratis: 14 } }));
    const t = armar({
      business: {
        findFirst: jest.fn().mockResolvedValue({ id: EMPRESA }),
        count: jest.fn(async ({ where }) => (where.createdAt?.gte.getTime() === ar('2026-12-21', '00:00').getTime() ? nuevos.length : 0)),
        findMany: jest.fn().mockResolvedValue(nuevos.map((id) => ({ id }))),
      },
      altaWhatsapp: { findMany: jest.fn().mockResolvedValue([{ tiendaId: 'n-3' }]) },
    });
    // El aviso del n-2 es de cuando decía «Vino por». Al n-4 lo creó el equipo a mano, y del n-5 no quedó nada.
    const avisos = [
      alta('n-1', 'anuncio_instagram'),
      { ...alta('n-2', 'directo'), cuerpo: 'Vino por la web. Tienda, con los 14 días gratis.' },
      enElHistorial(avisoDeAltaDirecta(negocio('n-4'), 'Alquileres, con un año de cortesía. Lo creó Sol desde el superadmin.')),
    ];
    t.prisma.avisoEquipoRecibido.findMany.mockImplementation(async ({ where }) => avisos.filter((a) => a.evento === where.evento && where.asunto?.in.includes(a.asunto)));
    await t.svc.mandar(ar('2026-12-28', '12:30'));
    expect(textos(t.equipo).find((a) => a.evento === 'resumen_semanal')?.cuerpo).toBe(
      '5 negocios nuevos, 5 más que la anterior. Llegaron 1 por un anuncio de Instagram, 1 por la web, 1 por WhatsApp y 2 por otra vía.',
    );
  });

  it('31. el mes que terminó', async () => {
    const t = armar({
      business: { findFirst: jest.fn(), count: jest.fn(async ({ where }) => (where.reservasConfig?.none ? 30 : where.reservasConfig?.some?.modulo === 'TURNOS' ? 4 : 0)) },
      subscriptionPayment: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: new Prisma.Decimal('900000') }, _count: { _all: 40 } }) },
      costSnapshot: { aggregate: jest.fn().mockResolvedValue({ _sum: { amountUsd: new Prisma.Decimal('85.4') } }) },
    });
    await t.svc.mandar(ar('2027-01-01', '12:30'));
    expect(textos(t.equipo)).toEqual([
      {
        evento: 'resumen_mensual', titulo: 'Resumen de diciembre', cuerpo: 'Ingresos: $900.000. Gastos: US$ 85. Clientes activos: 30 de Tienda y 4 de Turnos.',
        asunto: 'resumen-mes', unaVez: 'resumen-mes:2027-01-01',
      },
    ]);
    expect(t.prisma.costSnapshot.aggregate).toHaveBeenCalledWith({ _sum: { amountUsd: true }, where: { month: '2026-12' } });
  });

  it('32. resolvió las que contestó Orbi y no tocó nadie; las que nos pasó van aparte', async () => {
    const lunes = ar('2026-12-21', '10:00');
    const grupo = (conversationId: string, quien: 'cliente' | 'orbi' | 'equipo', minuto: number) => {
      const createdAt = new Date(lunes.getTime() + minuto * 60_000);
      return { conversationId, sender: quien === 'cliente' ? 'CUSTOMER' : 'STORE', viaOrbi: quien === 'orbi', _min: { createdAt }, _max: { createdAt } };
    };
    const t = armar({
      message: {
        groupBy: jest.fn().mockResolvedValue([
          grupo('c-1', 'cliente', 0), grupo('c-1', 'orbi', 1),
          grupo('c-2', 'cliente', 0), grupo('c-2', 'orbi', 1),
          // Contestó alguien del equipo.
          grupo('c-3', 'cliente', 0), grupo('c-3', 'orbi', 1), grupo('c-3', 'equipo', 5),
          // Le escribimos nosotros (captación) y contestó, pero Orbi no le respondió.
          grupo('c-4', 'orbi', 0), grupo('c-4', 'cliente', 1),
          // La captación sola: nadie contestó.
          grupo('c-5', 'orbi', 0),
          // Nos la pasó.
          grupo('c-6', 'cliente', 0), grupo('c-6', 'orbi', 1),
        ]),
      },
      conversation: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([{ id: 'c-6', botMotivo: MOTIVO_SIN_RESPUESTA }]) },
    });
    await t.svc.mandar(ar('2026-12-28', '12:30'));
    expect(textos(t.equipo).find((a) => a.evento === 'resumen_orbi')).toMatchObject({
      titulo: 'Resumen semanal de Orbi', cuerpo: 'Resolvió 2 conversaciones y derivó 1 al equipo. En 1 no supo qué responder.', unaVez: 'resumen-orbi:2026-12-28',
    });
  });
});
