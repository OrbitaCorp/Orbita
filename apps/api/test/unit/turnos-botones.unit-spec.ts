// Sacar, ver, cambiar y cancelar un turno por WhatsApp con botones y listas, sin IA (orbi/atencion/turnos-botones.ts),
// y las respuestas al recordatorio con botones. Lo que conversa la IA está en orbi-turnos-agenda.unit-spec.ts.
import { BadRequestException } from '@nestjs/common';
import type { MensajeEntrante } from '../../src/orbi/atencion/estado';
import { TurnosPorBotones, esDeUnTurnoExistente, esOpcionDeTurnos, esSaludo, mismoNumero, quiereSacarTurno, type QuienEscribe } from '../../src/orbi/atencion/turnos-botones';
import { WhatsappBotService } from '../../src/whatsapp/whatsapp-bot.service';
import { ReservasService } from '../../src/reservas/reservas.service';
import { instante } from '../../src/reservas/dominio/tiempo';

const AHORA = instante('2026-12-03', 15 * 60); // jueves 3/12, 15:00 de Argentina
const WA = '5491122334455';
const S1 = '11111111-1111-4111-8111-111111111111';
const A1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const A2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const R1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const Q: QuienEscribe = { businessId: 'b1', slug: 'norte', customerId: 'c1', waId: WA, avanzado: true };

function turno(extra: Record<string, unknown> = {}) {
  return {
    id: R1, codigo: 'K7P2QX', tokenAcceso: 'tok_abc', businessId: 'b1', modulo: 'TURNOS', recursoId: A1, servicioId: S1,
    estado: 'CONFIRMADA', inicio: instante('2026-12-10', 600), fin: instante('2026-12-10', 630), servicio: { id: S1, nombre: 'Corte' },
    precio: 12000, sena: 0, pagado: 0, reprogramaciones: 0, clienteTelefono: '+54 9 11 2233-4455', datos: { canal: 'web' }, ...extra,
  };
}

function armar(o: { agendas?: { id: string; nombre: string }[]; libres?: number[]; turnos?: object[]; config?: Record<string, unknown>; servicios?: object[]; cliente?: object | null; reservar?: jest.Mock } = {}) {
  const servicios = o.servicios ?? [{ id: S1, nombre: 'Corte', duracionMinutos: 30, precio: 12000, recursoIds: [] }];
  const turnos = o.turnos ?? [turno()];
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ operatesPhysical: true, operatesOnline: false }) },
    reservaServicio: {
      findMany: jest.fn().mockResolvedValue(servicios),
      findFirst: jest.fn(async ({ where }: { where: { id: string } }) => servicios.find((s) => (s as { id: string }).id === where.id) ?? null),
    },
    reservaRecurso: {
      findMany: jest.fn().mockResolvedValue(o.agendas ?? [{ id: A1, nombre: 'Martín' }]),
      findFirst: jest.fn(async ({ where }: { where: { id: string } }) => (o.agendas ?? [{ id: A1, nombre: 'Martín' }]).find((a) => a.id === where.id) ?? null),
    },
    reservaConfig: {
      findUnique: jest.fn().mockResolvedValue({ senaPorcentaje: 0, senaMonto: 0, senaReembolsable: true, cancelacionHastaHoras: 24, reprogramacionHastaHoras: 24, reprogramacionesMaximas: 2, ...o.config }),
    },
    reserva: {
      findFirst: jest.fn(async ({ where }: { where: { id: string } }) => turnos.find((t) => (t as { id: string }).id === where.id) ?? null),
      findMany: jest.fn().mockResolvedValue(turnos),
    },
    reservaHistorial: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({}) },
    customer: { findFirst: jest.fn().mockResolvedValue(o.cliente === undefined ? { firstName: 'Ana', lastName: 'Pérez' } : o.cliente) },
  };
  const libres = o.libres ?? [540, 570, 600];
  const disponibilidad = {
    delDia: jest.fn(async () => ({ cerrado: false, franjas: libres.map((m) => ({ inicioMinutos: m, libres: 1 })) })),
    rango: jest.fn(async () => ({ dias: [{ fecha: '2026-12-03', libres: 0 }, { fecha: '2026-12-04', libres: 3 }, { fecha: '2026-12-05', libres: 1 }] })),
  };
  const reservas = {
    reservar: o.reservar ?? jest.fn(async (_b: string, p: { fecha: string; inicioMinutos: number }) => turno({ codigo: 'NUEVO1', inicio: instante(p.fecha, p.inicioMinutos), fin: instante(p.fecha, p.inicioMinutos + 30) })),
    cancelar: jest.fn().mockResolvedValue({ reserva: turno({ estado: 'CANCELADA' }), sena: 'SIN_SENA', promovida: null }),
    reprogramar: jest.fn(async (_b: string, _q: unknown, c: { fecha: string; inicioMinutos: number }) => turno({ inicio: instante(c.fecha, c.inicioMinutos), fin: instante(c.fecha, c.inicioMinutos + 30) })),
    politica: ReservasService.prototype.politica,
  };
  const sena = { cobraOnline: jest.fn().mockResolvedValue(false), pagar: jest.fn().mockResolvedValue({ url: 'https://mp.example/1', monto: 3600 }) };
  const b = new TurnosPorBotones(prisma as never, disponibilidad as never, { reservas: reservas as never, sena: sena as never });
  return { b, prisma, disponibilidad, reservas, sena };
}

type Lista = { type: 'list'; action: { sections: { rows: { id: string; title: string; description?: string }[] }[] } };
type Botones = { type: 'button'; action: { buttons: { reply: { id: string; title: string } }[] } };
const filas = (i: unknown) => (i as Lista).action.sections[0].rows;
const ids = (i: unknown) => (i as Botones).action.buttons.map((x) => x.reply.id);

describe('qué se contesta con botones', () => {
  it('"quiero un turno" y parecidos abren la reserva; una pregunta con datos, cancelar o el precio los conversa la IA', () => {
    for (const t of ['Quiero un turno', 'turno', 'hola, quiero reservar', 'tenés lugar?', 'me agendás?', 'tenés disponible el jueves?']) expect(quiereSacarTurno(t)).toBe(true);
    for (const t of ['tenés disponible la pomada?', 'tenés disponible el aceite de barba?', 'venden shampoo? puedo reservar uno?', 'quiero cancelar mi turno', 'cuánto sale el turno?', 'turno mañana a las 10', 'hola', 'quiero cambiar mi turno del jueves por otro día porque no llego']) expect(quiereSacarTurno(t)).toBe(false);
  });

  it('un saludo corto abre con las opciones', () => {
    for (const t of ['Hola', 'buenas tardes!', 'Buen día', 'hola 👋']) expect(esSaludo(t)).toBe(true);
    for (const t of ['hola, atienden los domingos y cuánto sale el corte de pelo?', 'quiero un turno']) expect(esSaludo(t)).toBe(false);
  });

  it('el mismo número se reconoce con o sin el 9 y el código de país', () => {
    expect(mismoNumero('+54 9 11 2233-4455', WA)).toBe(true);
    expect(mismoNumero('11 2233-4455', '541122334455')).toBe(true);
    expect(mismoNumero('11 2233-4456', WA)).toBe(false);
    expect(mismoNumero(null, WA)).toBe(false);
  });

  it('las del recordatorio andan sin Orbi; las de sacar turno, no', () => {
    expect(esOpcionDeTurnos('t:sacar')).toBe(true);
    expect(esOpcionDeTurnos('persona')).toBe(false);
    expect(['t:a:x', 't:c:x', 't:cok:x', 't:r:x', 't:rd:x:20261204', 't:rok:x:20261204:600', 't:fin'].every(esDeUnTurnoExistente)).toBe(true);
    expect(['t:sacar', 't:s:x', 't:ok:x', 't:mis', 't:v:x', 't:otra'].some(esDeUnTurnoExistente)).toBe(false);
  });
});

describe('sacar un turno con botones', () => {
  it('servicio → día → hora → confirmar → reservado, por el mismo camino que el sitio', async () => {
    const { b, reservas, disponibilidad } = armar();
    const servicios = await b.atender('t:sacar', Q, AHORA);
    expect(filas(servicios!.interactivo)).toEqual([{ id: `t:s:${S1}`, title: 'Corte', description: '30 min · $12.000' }]);
    // Una sola persona hace el servicio: directo a los días, solo los que tienen lugar.
    const dias = await b.atender(`t:s:${S1}`, Q, AHORA);
    expect(filas(dias!.interactivo).map((f) => f.id)).toEqual([`t:d:${S1}:${A1}:20261204`, `t:d:${S1}:${A1}:20261205`]);
    expect(filas(dias!.interactivo)[0]).toMatchObject({ title: 'Vie 04/12', description: '3 horarios libres' });
    expect(disponibilidad.rango).toHaveBeenCalledWith('b1', expect.objectContaining({ recursoId: A1, servicioId: S1, desde: '2026-12-03' }), 'publico', AHORA);
    const horas = await b.atender(`t:d:${S1}:${A1}:20261204`, Q, AHORA);
    expect(filas(horas!.interactivo).map((f) => f.title)).toEqual(['09:00', '09:30', '10:00']);
    const pregunta = await b.atender(`t:h:${S1}:${A1}:20261204:570`, Q, AHORA);
    expect(pregunta!.texto).toContain('¿Te reservo *Corte* con Martín el viernes 4 de diciembre a las 09:30, a nombre de Ana Pérez? Sale $12.000.');
    const [confirmar, otro, no] = ids(pregunta!.interactivo);
    expect(confirmar).toMatch(new RegExp(`^t:ok:${S1}:${A1}:20261204:570:\\w+$`));
    expect([otro, no]).toEqual([`t:d:${S1}:${A1}:20261204`, 't:no']);
    expect(confirmar.length).toBeLessThanOrEqual(256);

    const hecho = await b.atender(confirmar, Q, AHORA);
    expect(reservas.reservar).toHaveBeenCalledWith(
      'b1',
      { modulo: 'TURNOS', recursoId: A1, servicioId: S1, fecha: '2026-12-04', inicioMinutos: 570, datos: { canal: 'whatsapp', waId: WA } },
      expect.stringMatching(/^wab:/),
      { nombre: 'Ana Pérez', telefono: `+${WA}` },
      undefined,
      'c1',
      AHORA,
    );
    expect(hecho).toMatchObject({ hecho: 'reservado' });
    expect(hecho!.texto).toContain('Tu código es NUEVO1');
    expect(hecho!.texto).toContain('https://norte.orbita.site/mi-turno/tok_abc');
    // Tocar "Confirmar" dos veces es el mismo turno: la misma clave de idempotencia.
    await b.atender(confirmar, Q, AHORA);
    expect(reservas.reservar.mock.calls[1][2]).toBe(reservas.reservar.mock.calls[0][2]);
  });

  it('con varias personas pregunta con quién; "con quien sea" junta los horarios y elige la primera libre', async () => {
    const { b } = armar({ agendas: [{ id: A1, nombre: 'Martín' }, { id: A2, nombre: 'Lucía' }] });
    const conQuien = await b.atender(`t:s:${S1}`, Q, AHORA);
    expect(filas(conQuien!.interactivo).map((f) => f.id)).toEqual([`t:p:${S1}:*`, `t:p:${S1}:${A1}`, `t:p:${S1}:${A2}`]);
    const horas = await b.atender(`t:d:${S1}:*:20261204`, Q, AHORA);
    expect(filas(horas!.interactivo)[0]).toMatchObject({ id: `t:h:${S1}:*:20261204:540`, description: 'Con Martín' });
    const pregunta = await b.atender(`t:h:${S1}:*:20261204:540`, Q, AHORA);
    expect(ids(pregunta!.interactivo)[0]).toContain(`t:ok:${S1}:${A1}:20261204:540:`);
  });

  it('con más de 10 horarios muestra 9 y "Más tarde"', async () => {
    const { b } = armar({ libres: Array.from({ length: 14 }, (_, i) => 540 + i * 30) });
    const horas = await b.atender(`t:d:${S1}:${A1}:20261204`, Q, AHORA);
    const f = filas(horas!.interactivo);
    expect(f).toHaveLength(10);
    expect(f[9]).toMatchObject({ id: `t:d:${S1}:${A1}:20261204:810`, title: 'Más tarde →' });
    const mas = await b.atender(f[9].id, Q, AHORA);
    expect(filas(mas!.interactivo)[0].title).toBe('13:30');
  });

  it('un horario que se ocupó mientras elegía vuelve a mostrar los libres; una propuesta vieja no reserva', async () => {
    const { b, reservas } = armar({ libres: [540] });
    const ocupado = await b.atender(`t:h:${S1}:${A1}:20261204:600`, Q, AHORA);
    expect(ocupado!.texto).toMatch(/^Ese horario se acaba de ocupar/);
    const vieja = `t:ok:${S1}:${A1}:20261204:540:${(AHORA.getTime() - 31 * 60_000).toString(36)}`;
    const r = await b.atender(vieja, Q, AHORA);
    expect(reservas.reservar).not.toHaveBeenCalled();
    expect(r!.texto).toMatch(/^Pasó un rato/);
  });

  it('si atiende solo a domicilio, el turno queda marcado y se le pide la dirección', async () => {
    const { b, prisma, reservas } = armar();
    prisma.business.findUnique.mockResolvedValue({ operatesPhysical: false, operatesOnline: true });
    await b.sacarTurno(Q, { servicioId: S1, recursoId: A1, fecha: '2026-12-04', minutos: 570, nombre: 'Ana Pérez' }, 'wab:x', AHORA);
    expect(reservas.reservar.mock.calls[0][4]).toMatch(/^A domicilio: /);
    const r = await b.resumenDelTurnoSacado(Q, { ...(await reservas.reservar.mock.results[0].value), notas: reservas.reservar.mock.calls[0][4] }, 'Corte', 'Martín');
    expect(r).toMatch(/contestá este mensaje con tu dirección/);
  });

  it('si el motor no deja (tope de reservas, horario tomado), se le dice por qué y qué puede hacer', async () => {
    const { b } = armar({ reservar: jest.fn().mockRejectedValue(new BadRequestException('Ya tenés 3 reservas activas.')) });
    const r = await b.atender(`t:ok:${S1}:${A1}:20261204:540:${AHORA.getTime().toString(36)}`, Q, AHORA);
    expect(r!.texto).toContain('Ya tenés 3 reservas activas.');
    expect(ids(r!.interactivo)).toEqual(['t:sacar', 't:mis', 't:fin']);
  });

  it('sin el Avanzado no se saca turno por el chat: el link de la reserva', async () => {
    const { b, prisma } = armar();
    const r = await b.atender('t:sacar', { ...Q, avanzado: false }, AHORA);
    expect(r).toEqual({ texto: 'Podés sacar tu turno acá: https://norte.orbita.site/reserva' });
    expect(prisma.reservaServicio.findMany).not.toHaveBeenCalled();
  });

  it('con seña online manda el link de Mercado Pago; sin nombre en la ficha, el turno va con el número', async () => {
    const { b, sena, reservas } = armar({ cliente: { firstName: `+${WA}`, lastName: null }, reservar: jest.fn().mockResolvedValue(turno({ sena: 3600, pagado: 0 })) });
    sena.cobraOnline.mockResolvedValue(true);
    const r = await b.atender(`t:ok:${S1}:${A1}:20261204:540:${AHORA.getTime().toString(36)}`, Q, AHORA);
    expect(reservas.reservar.mock.calls[0][3]).toEqual({ nombre: `+${WA}`, telefono: `+${WA}` });
    expect(r!.texto).toContain('pagá la seña de $3.600 con Mercado Pago: https://mp.example/1');
  });
});

describe('las respuestas al recordatorio', () => {
  it('el turno recién sacado con el formulario se contesta con el resumen, como con los botones', async () => {
    const { b } = armar({ turnos: [turno({ datos: { canal: 'whatsapp', waId: WA } })] });
    const r = await b.atender(`t:flow:${R1}`, Q, AHORA);
    expect(r).toMatchObject({ hecho: 'reservado' });
    expect(r!.texto).toContain('¡Listo! Te reservé *Corte* con Martín el jueves, 10 de diciembre de 10:00 a 10:30. Tu código es K7P2QX.');
    expect(r!.texto).toContain('/mi-turno');
    expect((await armar({ turnos: [turno({ clienteTelefono: '11 9999-0000' })] }).b.atender(`t:flow:${R1}`, Q, AHORA))!.texto).toContain('No encontré ese turno');
  });

  it('"Confirmo" queda en el historial del turno una sola vez', async () => {
    const { b, prisma } = armar();
    const r = await b.atender(`t:a:${R1}`, Q, AHORA);
    expect(r).toMatchObject({ hecho: 'asistencia' });
    expect(r!.texto).toContain('¡Gracias por confirmar!');
    expect(prisma.reservaHistorial.create.mock.calls[0][0].data).toMatchObject({ reservaId: R1, quien: 'CLIENTE', datos: { asistencia: 'confirmada' } });
    prisma.reservaHistorial.findFirst.mockResolvedValue({ id: 'h1' } as never);
    await b.atender(`t:a:${R1}`, Q, AHORA);
    expect(prisma.reservaHistorial.create).toHaveBeenCalledTimes(1);
  });

  it('un turno de otro número no se toca', async () => {
    const { b, reservas, prisma } = armar({ turnos: [turno({ clienteTelefono: '11 9999-0000' })] });
    for (const id of [`t:a:${R1}`, `t:cok:${R1}`, `t:rok:${R1}:20261211:600`]) {
      expect((await b.atender(id, Q, AHORA))!.texto).toContain('No encontré ese turno');
    }
    expect(reservas.cancelar).not.toHaveBeenCalled();
    expect(reservas.reprogramar).not.toHaveBeenCalled();
    expect(prisma.reservaHistorial.create).not.toHaveBeenCalled();
  });

  it('cancelar pregunta antes y después cancela como cliente; fuera de plazo pasa a una persona', async () => {
    const { b, reservas } = armar();
    const pregunta = await b.atender(`t:c:${R1}`, Q, AHORA);
    expect(pregunta!.texto).toContain('¿Cancelo tu turno *Corte* con Martín el');
    expect(ids(pregunta!.interactivo)).toEqual([`t:cok:${R1}`, `t:r:${R1}`, 't:fin']);
    const hecho = await b.atender(`t:cok:${R1}`, Q, AHORA);
    expect(reservas.cancelar).toHaveBeenCalledWith('b1', { id: R1 }, { actor: 'CLIENTE', motivo: 'Cancelado por WhatsApp.' }, AHORA);
    expect(hecho).toMatchObject({ hecho: 'cancelado' });

    const tarde = armar({ turnos: [turno({ inicio: instante('2026-12-03', 16 * 60), fin: instante('2026-12-03', 16 * 60 + 30) })] });
    const r = await tarde.b.atender(`t:c:${R1}`, Q, AHORA);
    expect(r!.derivar).toContain('fuera de las reglas de cancelación');
    expect(r!.interactivo).toBeUndefined();
  });

  it('cambiar de horario: con el Avanzado, días y horas de su mismo profesional; sin él, el link del turno', async () => {
    const { b, reservas, disponibilidad } = armar();
    const dias = await b.atender(`t:r:${R1}`, Q, AHORA);
    expect(filas(dias!.interactivo).map((f) => f.id)).toEqual([`t:rd:${R1}:20261204`, `t:rd:${R1}:20261205`]);
    const horas = await b.atender(`t:rd:${R1}:20261204`, Q, AHORA);
    expect(disponibilidad.delDia).toHaveBeenCalledWith('b1', expect.objectContaining({ recursoId: A1, salvo: R1 }), 'publico', AHORA);
    expect(filas(horas!.interactivo)[0].id).toBe(`t:rh:${R1}:20261204:540`);
    const pregunta = await b.atender(`t:rh:${R1}:20261204:540`, Q, AHORA);
    expect(ids(pregunta!.interactivo)[0]).toBe(`t:rok:${R1}:20261204:540`);
    const hecho = await b.atender(`t:rok:${R1}:20261204:540`, Q, AHORA);
    expect(reservas.reprogramar).toHaveBeenCalledWith('b1', { id: R1 }, { fecha: '2026-12-04', inicioMinutos: 540 }, { actor: 'CLIENTE' }, AHORA);
    expect(hecho).toMatchObject({ hecho: 'cambiado' });

    const sinAvanzado = await b.atender(`t:r:${R1}`, { ...Q, avanzado: false }, AHORA);
    expect(sinAvanzado).toEqual({ texto: 'Elegí el nuevo horario desde tu turno: https://norte.orbita.site/mi-turno/tok_abc' });
  });

  it('"Mis turnos" lista los suyos y cada uno ofrece lo que sus reglas permiten', async () => {
    const { b, prisma } = armar();
    const lista = await b.atender('t:mis', Q, AHORA);
    expect(prisma.reserva.findMany.mock.calls[0][0].where.OR).toEqual([{ datos: { path: ['waId'], equals: WA } }, { clienteTelefono: { endsWith: '55' } }]);
    expect(filas(lista!.interactivo)).toEqual([{ id: `t:v:${R1}`, title: 'Jue 10/12 10:00', description: 'Corte · confirmada' }]);
    const uno = await b.atender(`t:v:${R1}`, Q, AHORA);
    expect(ids(uno!.interactivo)).toEqual([`t:r:${R1}`, `t:c:${R1}`, 't:fin']);
  });
});

describe('el bot de WhatsApp con los botones de Turnos', () => {
  const MSG: MensajeEntrante = { businessId: 'b1', conversationId: 'cv1', customerId: 'c1', messageId: 'm1', waId: WA, esTexto: true, texto: 'Quiero un turno' };

  // El bot usa el reloj real: el turno, pasado mañana.
  const futuro = turno({ inicio: new Date(Date.now() + 48 * 3600_000), fin: new Date(Date.now() + 48.5 * 3600_000) });

  function bot(o: { cfg?: object | null; botEstado?: string; industry?: string; addon?: boolean; flows?: object } = {}) {
    const a = armar({ turnos: [futuro] });
    const prisma: any = {
      ...a.prisma,
      whatsappBotConfig: { findUnique: jest.fn().mockResolvedValue(o.cfg === undefined ? { id: 'c', businessId: 'b1', enabled: true, modo: 'TODOS', instrucciones: null, topeCreditos: null, modalidad: 'CONVERSACIONAL', tomaPedidos: false } : o.cfg) },
      whatsappBotTurn: { aggregate: jest.fn().mockResolvedValue({ _sum: { credits: 0 } }), create: jest.fn().mockResolvedValue({}) },
      whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }) },
      businessAddon: { findFirst: jest.fn().mockResolvedValue(o.addon === false ? null : { id: 'a' }) },
      business: { findFirst: jest.fn().mockResolvedValue({ name: 'Barbería Norte', subdomain: 'norte', industry: o.industry ?? 'turnos' }), findUnique: jest.fn().mockResolvedValue({ industry: o.industry ?? 'turnos' }) },
      subscription: { findUnique: jest.fn().mockResolvedValue(null) },
      conversation: { findFirst: jest.fn().mockResolvedValue({ botEstado: o.botEstado ?? 'DEFAULT', isArchived: false, botBorrador: null }), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      message: {
        findFirst: jest.fn().mockImplementation((args: any) => (args?.where?.viaOrbi ? null : { id: 'm1', sender: 'CUSTOMER', text: 'hola' })),
        findUnique: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const llm: any = { streamChat: jest.fn() };
    const whatsapp: any = { enviarTexto: jest.fn().mockResolvedValue('wamid'), enviarInteractivo: jest.fn().mockResolvedValue('wamid.i'), mostrarEscribiendo: jest.fn() };
    const config: any = { get: (k: string) => ({ WHATSAPP_BOT_ESPERA_MS: '0', ORBI_PAUSA_BLOQUES_MS: '0' } as Record<string, string>)[k] };
    const svc = new WhatsappBotService(prisma, config, whatsapp, { getConfig: jest.fn() } as never, llm, undefined, { dispatch: jest.fn() } as never, a.disponibilidad as never, a.reservas as never, a.sena as never, undefined, o.flows as never);
    return { svc, prisma, whatsapp, llm, reservas: a.reservas };
  }

  it('"quiero un turno" abre la lista de servicios sin llamar a la IA', async () => {
    const t = bot();
    await t.svc.atender([MSG]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.whatsapp.enviarInteractivo.mock.calls[0][3]).toMatchObject({ type: 'list' });
    expect(t.prisma.message.create.mock.calls[0][0].data).toMatchObject({ sender: 'STORE', viaOrbi: true });
  });

  it('con el formulario publicado (Avanzado), "quiero un turno" y el botón "Sacar un turno" lo abren', async () => {
    const formulario = { texto: 'Sacá tu turno acá [Formulario: Sacar turno]', interactivo: { type: 'flow', action: { name: 'flow' } } };
    const flows = { mensajeDeReserva: jest.fn().mockResolvedValue(formulario) };
    const t = bot({ flows });
    await t.svc.atender([MSG]);
    expect(flows.mensajeDeReserva).toHaveBeenCalledWith({ businessId: 'b1', conversationId: 'cv1', customerId: 'c1', waId: WA });
    expect(t.whatsapp.enviarInteractivo.mock.calls[0][3]).toEqual(formulario.interactivo);
    expect(t.prisma.message.create.mock.calls[0][0].data).toMatchObject({ text: formulario.texto, viaOrbi: true });

    const boton = bot({ flows });
    expect(await boton.svc.atenderOpcionDeTurnos({ ...MSG, opcionId: 't:sacar' } as never)).toBe(true);
    expect(boton.whatsapp.enviarInteractivo.mock.calls[0][3]).toEqual(formulario.interactivo);
  });

  it('si WhatsApp no acepta el formulario, van las listas; sin formulario, también', async () => {
    const t = bot({ flows: { mensajeDeReserva: jest.fn().mockResolvedValue({ texto: 'f', interactivo: { type: 'flow' } }) } });
    t.whatsapp.enviarInteractivo.mockRejectedValueOnce(new Error('(#131009) flow not published'));
    await t.svc.atender([MSG]);
    expect(t.whatsapp.enviarInteractivo.mock.calls[1][3]).toMatchObject({ type: 'list' });
    const sin = bot({ flows: { mensajeDeReserva: jest.fn().mockResolvedValue(null) } });
    await sin.svc.atender([MSG]);
    expect(sin.whatsapp.enviarInteractivo.mock.calls[0][3]).toMatchObject({ type: 'list' });
  });

  it('un saludo abre con las opciones; otra pregunta la conversa la IA', async () => {
    const t = bot();
    await t.svc.atender([{ ...MSG, texto: 'Hola!' }]);
    expect(ids(t.whatsapp.enviarInteractivo.mock.calls[0][3])).toEqual(['t:sacar', 't:mis', 't:otra']);
    const ia = bot();
    ia.llm.streamChat.mockImplementation(async function* () { yield { type: 'text', chunk: 'Atendemos de 9 a 20.' }; yield { type: 'done' }; });
    await ia.svc.atender([{ ...MSG, texto: '¿Atienden los domingos?' }]);
    expect(ia.llm.streamChat).toHaveBeenCalled();
  });

  it('"Confirmo" del recordatorio se contesta aunque el negocio no tenga a Orbi ni el Avanzado', async () => {
    const t = bot({ cfg: null, addon: false });
    await expect(t.svc.atenderOpcionDeTurnos({ ...MSG, texto: 'Confirmo', opcionId: `t:a:${R1}` })).resolves.toBe(true);
    expect(t.whatsapp.enviarTexto.mock.calls[0][3]).toContain('¡Gracias por confirmar!');
  });

  it('una opción de sacar turno no se contesta si Orbi no atiende ese chat (entró una persona)', async () => {
    const t = bot({ botEstado: 'PAUSADO' });
    await expect(t.svc.atenderOpcionDeTurnos({ ...MSG, opcionId: `t:s:${S1}` })).resolves.toBe(false);
    expect(t.whatsapp.enviarInteractivo).not.toHaveBeenCalled();
  });

  it('en una tienda (no Turnos) las opciones "t:" no son de acá', async () => {
    const t = bot({ industry: 'indumentaria' });
    await expect(t.svc.atenderOpcionDeTurnos({ ...MSG, opcionId: `t:a:${R1}` })).resolves.toBe(false);
  });
});
