// Orbi agendando por WhatsApp en un negocio de Turnos (sacar, ver, cambiar y cancelar, siempre con un "sí" antes) y
// escuchando notas de voz. Lo de solo consulta está en orbi-turnos.unit-spec.ts.
import type { LlmEvent, LlmMessage, LlmToolDefinition } from '../../src/orbi/llm/llm-adapter.interface';
import type { MensajeEntrante } from '../../src/orbi/atencion/estado';
import type { ContextoDelBot } from '../../src/orbi/atencion/herramientas';
import { HerramientasDeTurnos, HERRAMIENTAS_DE_TURNOS, herramientasDeTurnos, minutosDeHora, promptDeTurnos, propuestaVigente } from '../../src/orbi/atencion/turnos';
import { MENSAJE_AUDIO_LARGO, MENSAJE_AUDIO_NO_SE_ENTENDIO, promptDelBot } from '../../src/orbi/atencion/prompt';
import { WhatsappBotService } from '../../src/whatsapp/whatsapp-bot.service';
import { ReservasService } from '../../src/reservas/reservas.service';
import { TranscripcionService } from '../../src/orbi/llm/transcripcion.service';
import { instante } from '../../src/reservas/dominio/tiempo';

const AHORA = instante('2026-12-03', 15 * 60); // jueves 3/12, 15:00 de Argentina
const WA = '5491122334455';
const ctxDe = (messageId: string, texto = 'hola', extra: Partial<ContextoDelBot> = {}): ContextoDelBot => ({
  businessId: 'b1', slug: 'norte', customerId: 'c1', conversationId: 'cv1', messageId, textoDelCliente: texto, waIdVerificado: WA, ...extra,
});
const RESERVA_ARGS = { servicio_id: 's1', fecha: '2026-12-04', hora: '9:30', nombre: 'Ana Pérez' };

/** Un turno como lo guarda el motor. */
function turno(extra: Record<string, unknown> = {}) {
  return {
    id: 'r1', codigo: 'K7P2QX', tokenAcceso: 'tok_abcdefghijklmnopqrstuvwxyz', businessId: 'b1', modulo: 'TURNOS', recursoId: 'a1', servicioId: 's1',
    estado: 'CONFIRMADA', inicio: instante('2026-12-10', 600), fin: instante('2026-12-10', 630), servicio: { id: 's1', nombre: 'Corte' },
    precio: 12000, sena: 0, pagado: 0, reprogramaciones: 0, datos: { canal: 'whatsapp', waId: WA }, ...extra,
  };
}

function armar(o: { botBorrador?: unknown; config?: Record<string, unknown>; libres?: number[]; turnos?: object[]; cobraOnline?: boolean; agendas?: object[] } = {}) {
  const estado = { botBorrador: o.botBorrador ?? null };
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ operatesPhysical: true, operatesOnline: false }) },
    reservaServicio: { findFirst: jest.fn().mockResolvedValue({ id: 's1', nombre: 'Corte', precio: 12000, recursoIds: [] }) },
    reservaRecurso: { findMany: jest.fn().mockResolvedValue(o.agendas ?? [{ id: 'a1', nombre: 'Martín' }]) },
    reservaConfig: {
      findUnique: jest.fn().mockResolvedValue({
        senaPorcentaje: 0, senaMonto: 0, senaOnline: false, senaReembolsable: true, cancelacionHastaHoras: 24, reprogramacionHastaHoras: 24, reprogramacionesMaximas: 2, confirmacion: 'AUTOMATICA', ...o.config,
      }),
    },
    reserva: {
      findMany: jest.fn().mockResolvedValue(o.turnos ?? [turno()]),
      findFirst: jest.fn(async ({ where }: { where: { codigo: string; AND?: unknown } }) => (o.turnos ?? [turno()]).find((t) => (t as { codigo: string }).codigo === where.codigo) ?? null),
    },
    conversation: {
      findFirst: jest.fn(async () => ({ botBorrador: estado.botBorrador })),
      updateMany: jest.fn(async ({ data }: { data: { botBorrador: unknown } }) => {
        estado.botBorrador = data.botBorrador && typeof data.botBorrador === 'object' && 'tipo' in (data.botBorrador as object) ? data.botBorrador : null;
        return { count: 1 };
      }),
    },
  };
  const delDia = jest.fn(async () => ({ cerrado: false, franjas: (o.libres ?? [540, 570, 600]).map((m) => ({ inicioMinutos: m, libres: 1 })) }));
  const reservas = {
    reservar: jest.fn(async (_b: string, pedido: { fecha: string; inicioMinutos: number }) => ({ ...turno({ estado: 'CONFIRMADA', inicio: instante(pedido.fecha, pedido.inicioMinutos), fin: instante(pedido.fecha, pedido.inicioMinutos + 30) }) })),
    cancelar: jest.fn().mockResolvedValue({ reserva: turno({ estado: 'CANCELADA' }), sena: 'SIN_SENA', promovida: null }),
    reprogramar: jest.fn(async (_b: string, _q: unknown, c: { fecha: string; inicioMinutos: number }) => turno({ inicio: instante(c.fecha, c.inicioMinutos), fin: instante(c.fecha, c.inicioMinutos + 30) })),
    // La regla de verdad de "Mi turno": cancelar y reprogramar hasta X horas antes, con tope de reprogramaciones.
    politica: ReservasService.prototype.politica,
  };
  const sena = { cobraOnline: jest.fn().mockResolvedValue(o.cobraOnline ?? false), pagar: jest.fn().mockResolvedValue({ url: 'https://mp.example/pagar/1', monto: 3600 }) };
  const tienda = { getConfig: jest.fn() };
  const h = new HerramientasDeTurnos(prisma as never, tienda as never, { delDia } as never, { reservas: reservas as never, sena: sena as never });
  return { h, prisma, reservas, sena, delDia, estado };
}

describe('qué herramientas ve Orbi en Turnos', () => {
  it('sin agenda (Instagram, o un canal sin el motor), solo consulta; con agenda, también saca, muestra, cambia y cancela', () => {
    expect(herramientasDeTurnos(false)).toBe(HERRAMIENTAS_DE_TURNOS);
    expect(herramientasDeTurnos(true).map((t) => t.name)).toEqual(['servicios', 'horarios_libres', 'datos_del_negocio', 'reservar_turno', 'mis_turnos', 'cancelar_turno', 'cambiar_turno', 'derivar_a_una_persona']);
  });

  it('sin el número verificado de WhatsApp las herramientas que agendan no existen', async () => {
    const { h, reservas } = armar();
    const r = await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1', 'hola', { waIdVerificado: undefined }), AHORA);
    expect(r).toEqual({ ok: false, error: 'La herramienta reservar_turno no existe.' });
    expect(reservas.reservar).not.toHaveBeenCalled();
  });

  it('la hora se entiende escrita de varias formas', () => {
    expect(minutosDeHora('9:30')).toBe(570);
    expect(minutosDeHora('16')).toBe(960);
    expect(minutosDeHora('16.15 hs')).toBe(975);
    expect(minutosDeHora('25:00')).toBeNull();
    expect(minutosDeHora('a la tarde')).toBeNull();
  });
});

describe('reservar_turno', () => {
  it('la primera vez NO reserva: guarda la propuesta y devuelve la pregunta de confirmación', async () => {
    const { h, reservas, estado } = armar();
    const r = await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1', 'el viernes 9:30, soy Ana Pérez'), AHORA);
    expect(r).toMatchObject({ ok: true, datos: { hecho: false, falta_confirmar: true } });
    expect((r as { datos: { pregunta: string } }).datos.pregunta).toBe('¿Te reservo Corte con Martín el viernes 4 de diciembre a las 09:30, a nombre de Ana Pérez? Sale $12.000.');
    expect(reservas.reservar).not.toHaveBeenCalled();
    expect(propuestaVigente(estado.botBorrador, AHORA)).toMatchObject({ accion: 'reservar', mensajeId: 'm1' });
  });

  it('si atiende solo a domicilio pide la dirección, y la deja en el turno', async () => {
    const { h, reservas, prisma } = armar();
    prisma.business.findUnique.mockResolvedValue({ operatesPhysical: false, operatesOnline: true });
    expect(await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA)).toMatchObject({ ok: false, error: expect.stringMatching(/preguntale la dirección/) });
    const conDireccion = { ...RESERVA_ARGS, direccion: 'Belgrano 450, Centro' };
    await h.ejecutar('reservar_turno', conDireccion, ctxDe('m1'), AHORA);
    await h.ejecutar('reservar_turno', conDireccion, ctxDe('m2', 'sí'), AHORA);
    expect((reservas.reservar.mock.calls[0] as unknown[])[4]).toBe('A domicilio: Belgrano 450, Centro');
  });

  it('no reserva sin un sí: ni en la misma respuesta (el modelo apurado), ni si contesta que no', async () => {
    const { h, reservas } = armar();
    await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA);
    const otraVez = await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA);
    expect(otraVez).toMatchObject({ ok: true, datos: { hecho: false, falta_confirmar: true } });
    const conNo = await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m2', 'no, mejor no'), AHORA);
    expect(conNo).toMatchObject({ ok: true, datos: { hecho: false } });
    expect(reservas.reservar).not.toHaveBeenCalled();
    // "No hay problema" no es un no.
    const sinDrama = armar();
    await sinDrama.h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA);
    await sinDrama.h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m2', 'no hay problema, dale'), AHORA);
    expect(sinDrama.reservas.reservar).toHaveBeenCalledTimes(1);
  });

  it('si cambia algo (otra hora), es otra propuesta: vuelve a preguntar', async () => {
    const { h, reservas } = armar();
    await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA);
    const r = await h.ejecutar('reservar_turno', { ...RESERVA_ARGS, hora: '10:00' }, ctxDe('m2', 'sí pero a las 10'), AHORA);
    expect(r).toMatchObject({ ok: true, datos: { hecho: false, falta_confirmar: true } });
    expect(reservas.reservar).not.toHaveBeenCalled();
  });

  it('con el sí en un mensaje nuevo reserva por el camino del sitio, con su número y marcado como de WhatsApp', async () => {
    const { h, reservas, estado, delDia } = armar();
    await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA);
    const r = await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m2', 'sí, dale'), AHORA);
    expect(reservas.reservar).toHaveBeenCalledTimes(1);
    const [businessId, pedido, clave, cliente, notas, clienteId, ahora] = reservas.reservar.mock.calls[0] as unknown[];
    expect(businessId).toBe('b1');
    expect(pedido).toEqual({ modulo: 'TURNOS', recursoId: 'a1', servicioId: 's1', fecha: '2026-12-04', inicioMinutos: 570, datos: { canal: 'whatsapp', waId: WA } });
    expect(clave).toMatch(/^wa:[0-9a-f]{40}$/);
    expect(cliente).toEqual({ nombre: 'Ana Pérez', telefono: `+${WA}` });
    expect(notas).toBeUndefined();
    expect(clienteId).toBe('c1');
    expect(ahora).toBe(AHORA);
    expect(r).toMatchObject({ ok: true, datos: { hecho: true, reservado: true, estado: 'confirmado', turno_id: 'K7P2QX', con: 'Martín', link_de_su_turno: 'https://norte.orbita.site/mi-turno/tok_abcdefghijklmnopqrstuvwxyz' } });
    // La misma respuesta puede repetir la llamada (el horario ya figura ocupado por ese turno): va con la misma clave y el
    // motor devuelve el mismo turno.
    delDia.mockResolvedValue({ cerrado: false, franjas: [] } as never);
    await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m2', 'sí, dale'), AHORA);
    expect(reservas.reservar).toHaveBeenCalledTimes(2);
    expect((reservas.reservar.mock.calls[1] as unknown[])[2]).toBe(clave);
    // Pero la propuesta quedó usada: un mensaje posterior ("gracias") no reserva otra vez (el horario ya figura tomado y,
    // aunque estuviera libre, habría que volver a preguntar).
    expect(propuestaVigente(estado.botBorrador, AHORA)).toMatchObject({ confirmadaPor: 'm2' });
    const despues = await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m3', 'gracias!'), AHORA);
    expect(despues).toMatchObject({ ok: false, error: expect.stringContaining('ya no está libre') });
    delDia.mockResolvedValue({ cerrado: false, franjas: [{ inicioMinutos: 570, libres: 1 }] } as never);
    const libre = await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m4', 'sí'), AHORA);
    expect(libre).toMatchObject({ ok: true, datos: { hecho: false, falta_confirmar: true } });
    expect(reservas.reservar).toHaveBeenCalledTimes(2);
  });

  it('con seña online manda el link de Mercado Pago del sitio; si no, dice que se coordina con el negocio', async () => {
    const online = armar({ cobraOnline: true, config: { senaPorcentaje: 30, senaOnline: true } });
    online.reservas.reservar.mockResolvedValueOnce(turno({ estado: 'PENDIENTE', sena: 3600 }) as never);
    await online.h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA);
    const r = await online.h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m2', 'sí'), AHORA);
    expect(online.sena.pagar).toHaveBeenCalledWith('b1', expect.objectContaining({ id: 'r1' }));
    expect(r).toMatchObject({ ok: true, datos: { estado: expect.stringContaining('pendiente'), sena: { monto: 3600, se_paga_con_mercado_pago: true, link_para_pagarla: 'https://mp.example/pagar/1' } } });

    const coordinada = armar({ config: { senaMonto: 2000 } });
    coordinada.reservas.reservar.mockResolvedValueOnce(turno({ sena: 2000 }) as never);
    const primera = await coordinada.h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA);
    expect((primera as { datos: { pregunta: string } }).datos.pregunta).toContain('con una seña de $2.000');
    const s = await coordinada.h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m2', 'sí'), AHORA);
    expect(s).toMatchObject({ ok: true, datos: { sena: { monto: 2000, se_coordina_con_el_negocio: true } } });
    expect(coordinada.sena.pagar).not.toHaveBeenCalled();
  });

  it('un horario que ya no está libre no se propone; el error del motor (tope de reservas) llega tal cual', async () => {
    const ocupado = armar({ libres: [600] });
    expect(await ocupado.h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA)).toMatchObject({ ok: false, error: expect.stringContaining('ya no está libre con Martín') });

    const { h, reservas } = armar();
    const { BadRequestException } = await import('@nestjs/common');
    reservas.reservar.mockRejectedValueOnce(new BadRequestException('Ya tenés 3 reservas activas. Cancelá alguna para reservar otra.'));
    await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA);
    expect(await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m2', 'sí'), AHORA)).toEqual({ ok: false, error: 'Ya tenés 3 reservas activas. Cancelá alguna para reservar otra.' });
  });

  it('con más de una persona que hace el servicio y sin decir con quién, pregunta (y dice quiénes tienen el horario)', async () => {
    const { h, reservas } = armar({ agendas: [{ id: 'a1', nombre: 'Martín' }, { id: 'a2', nombre: 'Lucía' }] });
    const r = await h.ejecutar('reservar_turno', RESERVA_ARGS, ctxDe('m1'), AHORA);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('Martín (a1), Lucía (a2)') });
    expect(reservas.reservar).not.toHaveBeenCalled();
  });

  it('sin nombre no propone nada', async () => {
    const { h } = armar();
    expect(await h.ejecutar('reservar_turno', { ...RESERVA_ARGS, nombre: '' }, ctxDe('m1'), AHORA)).toMatchObject({ ok: false, error: expect.stringContaining('nombre') });
  });
});

describe('mis_turnos, cancelar_turno y cambiar_turno', () => {
  it('mis_turnos busca SOLO los que se sacaron por WhatsApp desde este número', async () => {
    const { h, prisma } = armar();
    const r = await h.ejecutar('mis_turnos', {}, ctxDe('m1'), AHORA);
    const where = prisma.reserva.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ businessId: 'b1', modulo: 'TURNOS', estado: { in: ['PENDIENTE', 'CONFIRMADA'] } });
    expect(where.AND).toEqual([{ datos: { path: ['canal'], equals: 'whatsapp' } }, { datos: { path: ['waId'], equals: WA } }]);
    expect(r).toMatchObject({ ok: true, datos: { turnos: [{ turno_id: 'K7P2QX', servicio: 'Corte', con: 'Martín', estado: 'confirmada', se_puede_cancelar: true, se_puede_cambiar: true }] } });
  });

  it('un turno que no es de este número (o no se sacó por WhatsApp) no se toca', async () => {
    const { h, reservas, prisma } = armar({ turnos: [] });
    const r = await h.ejecutar('cancelar_turno', { turno_id: 'K7P2QX' }, ctxDe('m1'), AHORA);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('No encontré ese turno') });
    expect(prisma.reserva.findFirst.mock.calls[0][0].where.AND).toEqual([{ datos: { path: ['canal'], equals: 'whatsapp' } }, { datos: { path: ['waId'], equals: WA } }]);
    expect(reservas.cancelar).not.toHaveBeenCalled();
  });

  it('cancelar dentro del plazo: pregunta, y con el sí cancela como el cliente', async () => {
    const { h, reservas } = armar();
    const primera = await h.ejecutar('cancelar_turno', { turno_id: 'k7p2qx' }, ctxDe('m1'), AHORA);
    expect(primera).toMatchObject({ ok: true, datos: { falta_confirmar: true, pregunta: expect.stringContaining('¿Cancelo tu turno del') } });
    expect(reservas.cancelar).not.toHaveBeenCalled();
    const r = await h.ejecutar('cancelar_turno', { turno_id: 'K7P2QX' }, ctxDe('m2', 'sí'), AHORA);
    expect(reservas.cancelar).toHaveBeenCalledWith('b1', { id: 'r1' }, { actor: 'CLIENTE', motivo: 'Cancelado por WhatsApp (Orbi).' }, AHORA);
    expect(r).toMatchObject({ ok: true, datos: { hecho: true, cancelado: true } });
  });

  it('cancelar fuera de plazo no cancela: deriva a una persona', async () => {
    const pronto = turno({ inicio: instante('2026-12-04', 9 * 60), fin: instante('2026-12-04', 9 * 60 + 30) }); // en 18 h, la regla es 24
    const { h, reservas } = armar({ turnos: [pronto] });
    const r = await h.ejecutar('cancelar_turno', { turno_id: 'K7P2QX' }, ctxDe('m1'), AHORA);
    expect(r).toMatchObject({ ok: false, derivar: expect.stringContaining('fuera de las reglas de cancelación') });
    expect((r as { error: string }).error).toContain('Se podía cancelar hasta 24 horas antes');
    expect(reservas.cancelar).not.toHaveBeenCalled();
  });

  it('cambiar respeta el tope de reprogramaciones y, dentro de la regla, pide el sí antes de mover', async () => {
    const gastado = armar({ turnos: [turno({ reprogramaciones: 2 })] });
    const tope = await gastado.h.ejecutar('cambiar_turno', { turno_id: 'K7P2QX', fecha: '2026-12-11', hora: '09:00' }, ctxDe('m1'), AHORA);
    expect(tope).toMatchObject({ ok: false, error: expect.stringContaining('Ya se reprogramó las veces permitidas'), derivar: expect.any(String) });

    const { h, reservas, delDia } = armar();
    await h.ejecutar('cambiar_turno', { turno_id: 'K7P2QX', fecha: '2026-12-11', hora: '09:00' }, ctxDe('m1'), AHORA);
    expect(delDia).toHaveBeenCalledWith('b1', expect.objectContaining({ recursoId: 'a1', fecha: '2026-12-11', salvo: 'r1' }), 'publico', AHORA);
    expect(reservas.reprogramar).not.toHaveBeenCalled();
    const r = await h.ejecutar('cambiar_turno', { turno_id: 'K7P2QX', fecha: '2026-12-11', hora: '09:00' }, ctxDe('m2', 'dale'), AHORA);
    expect(reservas.reprogramar).toHaveBeenCalledWith('b1', { id: 'r1' }, { fecha: '2026-12-11', inicioMinutos: 540 }, { actor: 'CLIENTE' }, AHORA);
    expect(r).toMatchObject({ ok: true, datos: { hecho: true, cambiado: true } });
  });
});

describe('lo que sabe Orbi cuando agenda', () => {
  it('con agenda: saca el turno él, siempre con el sí; sin agenda, como antes (pasa el link)', () => {
    const con = promptDeTurnos({ negocio: 'Barbería Norte', slug: 'norte', cliente: null, instrucciones: null, esPrimeraRespuesta: false, ahora: AHORA, agenda: true });
    for (const t of ['reservar_turno', 'mis_turnos', 'cancelar_turno', 'cambiar_turno', 'solo con un sí', 'link para pagarla']) expect(con).toContain(t);
    expect(con).not.toContain('Vos no das ni guardás turnos');
    const sin = promptDeTurnos({ negocio: 'Barbería Norte', slug: 'norte', cliente: null, instrucciones: null, esPrimeraRespuesta: false, ahora: AHORA });
    expect(sin).toContain('Vos no das ni guardás turnos');
    expect(sin).not.toContain('reservar_turno');
  });

  it('sabe que lo que empieza con 🎤 es una nota de voz transcripta (en WhatsApp; Instagram no tiene audios)', () => {
    expect(promptDeTurnos({ negocio: 'N', slug: 'n', cliente: null, instrucciones: null, esPrimeraRespuesta: true })).toContain('🎤');
    expect(promptDelBot({ tienda: 'T', link: 'https://t.orbita.site', cliente: null, instrucciones: null, esPrimeraRespuesta: true })).toContain('🎤');
    expect(promptDelBot({ tienda: 'T', link: 'https://t.orbita.site', cliente: null, instrucciones: null, esPrimeraRespuesta: true, canal: 'INSTAGRAM' })).not.toContain('🎤');
  });
});

// ─── El flujo de WhatsApp: agendar de punta a punta, derivar y escuchar audios ───────────────────────────────────────

const MSG: MensajeEntrante = { businessId: 'b1', conversationId: 'cv1', customerId: 'c1', messageId: 'm1', waId: WA, esTexto: true, texto: 'Quiero cancelar mi turno' };
const AUDIO: MensajeEntrante = { ...MSG, esTexto: false, texto: '[Audio]', audio: { mediaId: 'media-1', mime: 'audio/ogg; codecs=opus' } };

function bot(o: { eventos?: LlmEvent[][]; industry?: string; turnos?: object[]; audio?: { bytes: Buffer; mime: string } | 'largo' | null; transcripto?: string | null } = {}) {
  const a = armar({ turnos: o.turnos });
  const prisma: any = {
    ...a.prisma,
    whatsappBotConfig: { findUnique: jest.fn().mockResolvedValue({ id: 'c', businessId: 'b1', enabled: true, modo: 'TODOS', instrucciones: null, topeCreditos: null, modalidad: 'CONVERSACIONAL', tomaPedidos: false }) },
    whatsappBotTurn: { aggregate: jest.fn().mockResolvedValue({ _sum: { credits: 0 } }), create: jest.fn().mockResolvedValue({}) },
    whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }) },
    businessAddon: { findFirst: jest.fn().mockResolvedValue({ id: 'a' }) },
    business: { findFirst: jest.fn().mockResolvedValue({ name: 'Barbería Norte', subdomain: 'norte', industry: o.industry ?? 'turnos' }), findUnique: jest.fn().mockResolvedValue({ industry: o.industry ?? 'turnos' }) },
    subscription: { findUnique: jest.fn().mockResolvedValue(null) },
    customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'Ana' }) },
    conversation: {
      ...a.prisma.conversation,
      findFirst: jest.fn(async (args: any) => (args?.select?.botBorrador && !args?.select?.botEstado ? { botBorrador: a.estado.botBorrador } : { botEstado: 'DEFAULT', isArchived: false, botBorrador: a.estado.botBorrador })),
    },
    message: {
      findFirst: jest.fn().mockImplementation((args: any) => (args?.where?.viaOrbi ? null : { id: 'm1', sender: 'CUSTOMER', text: 'hola' })),
      findUnique: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([{ sender: 'CUSTOMER', text: 'Quiero cancelar mi turno' }]),
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const llamadas: { tools: LlmToolDefinition[]; messages: LlmMessage[] }[] = [];
  const vueltas = [...(o.eventos ?? [[{ type: 'text', chunk: 'Listo.' }, { type: 'done' }]])];
  const llm: any = {
    streamChat: jest.fn().mockImplementation(async function* (p: { tools: LlmToolDefinition[]; messages: LlmMessage[] }) {
      llamadas.push({ tools: p.tools, messages: p.messages.map((m) => ({ ...m })) });
      for (const ev of vueltas.shift() ?? [{ type: 'text', chunk: 'ok' }, { type: 'done' }]) yield ev;
    }),
  };
  const whatsapp: any = {
    enviarTexto: jest.fn().mockResolvedValue('wamid'), enviarInteractivo: jest.fn(), mostrarEscribiendo: jest.fn(),
    bajarAudio: jest.fn().mockResolvedValue(o.audio === undefined ? { bytes: Buffer.from('ogg'), mime: 'audio/ogg' } : o.audio),
  };
  const transcripcion: any = { transcribir: jest.fn().mockResolvedValue(o.transcripto === null ? null : { texto: o.transcripto ?? 'Hola, quiero un turno para mañana', proveedor: 'workers-ai' }) };
  const config: any = { get: (k: string) => ({ WHATSAPP_BOT_ESPERA_MS: '0', ORBI_PAUSA_BLOQUES_MS: '0' } as Record<string, string>)[k] };
  const notificaciones: any = { dispatch: jest.fn() };
  const svc = new WhatsappBotService(prisma, config, whatsapp, { getConfig: jest.fn() } as never, llm, undefined, notificaciones, { delDia: a.delDia } as never, a.reservas as never, a.sena as never, transcripcion);
  return { svc, prisma, llamadas, whatsapp, transcripcion, reservas: a.reservas };
}

describe('Orbi agenda por WhatsApp', () => {
  it('en un negocio de Turnos ve las herramientas que agendan, con su número verificado', async () => {
    const t = bot();
    await t.svc.atender([MSG]);
    expect(t.llamadas[0].tools.map((x) => x.name)).toContain('reservar_turno');
    expect(t.llamadas[0].messages[0].content).toContain('reservar_turno');
  });

  it('cancelar fuera de plazo deriva el chat a una persona aunque el modelo no llame a derivar', async () => {
    // El flujo usa el reloj real: un turno dentro de 1 hora no se cancela con la regla de 24 h.
    const enUnaHora = turno({ inicio: new Date(Date.now() + 3600_000), fin: new Date(Date.now() + 5400_000) });
    const t = bot({
      turnos: [enUnaHora],
      eventos: [
        [{ type: 'tool_call', call: { id: 'c1', name: 'cancelar_turno', arguments: { turno_id: 'K7P2QX' } } }, { type: 'done' }],
        [{ type: 'text', chunk: 'Ya es tarde para cancelarlo por acá; te va a escribir alguien del equipo.' }, { type: 'done' }],
      ],
    });
    await t.svc.atender([MSG]);
    expect(t.reservas.cancelar).not.toHaveBeenCalled();
    const derivado = t.prisma.conversation.updateMany.mock.calls.map((c: any[]) => c[0].data).find((d: any) => d.botEstado === 'DERIVADO');
    expect(derivado?.botMotivo).toContain('fuera de las reglas de cancelación');
  });
});

describe('Orbi escucha las notas de voz', () => {
  it('un audio se baja, se transcribe, queda en el chat como "🎤 …" y se contesta como un texto', async () => {
    const t = bot({ eventos: [[{ type: 'text', chunk: '¡Hola! ¿Para qué servicio?' }, { type: 'done' }]] });
    await t.svc.atender([AUDIO]);
    expect(t.whatsapp.bajarAudio).toHaveBeenCalledWith('b1', 'media-1', expect.any(Number));
    expect(t.transcripcion.transcribir).toHaveBeenCalledWith(Buffer.from('ogg'), 'audio/ogg');
    expect(t.prisma.message.updateMany).toHaveBeenCalledWith({ where: { id: 'm1', conversationId: 'cv1' }, data: { text: '🎤 Hola, quiero un turno para mañana' } });
    expect(t.llamadas).toHaveLength(1);
    expect(t.whatsapp.enviarTexto).toHaveBeenCalledWith('b1', 'cv1', WA, '¡Hola! ¿Para qué servicio?');
  });

  it('también en una tienda (el mismo punto del flujo)', async () => {
    const t = bot({ industry: 'Indumentaria' });
    await t.svc.atender([AUDIO]);
    expect(t.transcripcion.transcribir).toHaveBeenCalled();
    expect(t.llamadas).toHaveLength(1);
  });

  it('si no se puede transcribir, pide que lo escriba (sin gastar el modelo)', async () => {
    const t = bot({ transcripto: null });
    await t.svc.atender([AUDIO]);
    expect(t.llamadas).toHaveLength(0);
    expect(t.whatsapp.enviarTexto).toHaveBeenCalledWith('b1', 'cv1', WA, MENSAJE_AUDIO_NO_SE_ENTENDIO);
    expect(t.prisma.message.updateMany).not.toHaveBeenCalled();
  });

  it('un audio demasiado largo ni se transcribe', async () => {
    const t = bot({ audio: 'largo' });
    await t.svc.atender([AUDIO]);
    expect(t.transcripcion.transcribir).not.toHaveBeenCalled();
    expect(t.whatsapp.enviarTexto).toHaveBeenCalledWith('b1', 'cv1', WA, MENSAJE_AUDIO_LARGO);
  });
});

describe('la transcripción', () => {
  const fetchOriginal = global.fetch;
  afterEach(() => {
    global.fetch = fetchOriginal;
  });
  const config = (vars: Record<string, string>) => ({ get: (k: string) => vars[k] }) as never;

  it('usa Whisper de Workers AI con la cuenta del bot, en español', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ result: { text: '  Hola,   quiero un turno ' } }) });
    global.fetch = fetchMock as never;
    const t = new TranscripcionService(config({ R2_ACCOUNT_ID: 'acc', CF_WORKERS_AI_API_TOKEN: 'tok' }));
    expect(await t.transcribir(Buffer.from('ogg'), 'audio/ogg')).toEqual({ texto: 'Hola, quiero un turno', proveedor: 'workers-ai' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/acc/ai/run/@cf/openai/whisper-large-v3-turbo');
    expect(JSON.parse(init.body)).toMatchObject({ audio: Buffer.from('ogg').toString('base64'), language: 'es' });
  });

  it('si Workers AI falla y no hay clave de Groq, null (Orbi pide que lo escriba)', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 }) as never;
    const t = new TranscripcionService(config({ R2_ACCOUNT_ID: 'acc', CF_WORKERS_AI_API_TOKEN: 'tok' }));
    expect(await t.transcribir(Buffer.from('ogg'), 'audio/ogg')).toBeNull();
  });

  it('un audio en silencio (texto vacío) cuenta como que no se pudo', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ result: { text: '   ' } }) }) as never;
    const t = new TranscripcionService(config({ R2_ACCOUNT_ID: 'acc', CF_WORKERS_AI_API_TOKEN: 'tok' }));
    expect(await t.transcribir(Buffer.from('ogg'), 'audio/ogg')).toBeNull();
  });
});
