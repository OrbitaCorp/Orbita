import 'reflect-metadata';
import { OrbiSurface } from '../../src/orbi/dto/orbi-chat.dto';
import { toolsDeTurnos, minutosDe } from '../../src/orbi/tools/definitions/turnos.tools';
import { contextoTurnosWhatsapp } from '../../src/orbi/whatsapp/turnos-para-el-dueno';
import { WhatsappDuenosService, ID_ELEGIR_TIENDA, type NegocioDelNumero } from '../../src/whatsapp/whatsapp-duenos';
import { esSoloElNegocio, negociosNombrados, quePodesHacer, sonTodasTiendas } from '../../src/whatsapp/whatsapp-dueno-negocios';
import { fechaYMinutos, sumarDias } from '../../src/reservas/dominio/tiempo';

// El dueño de un negocio de Turnos maneja su agenda por el WhatsApp de Órbita, y con varios negocios Orbi pregunta cuál.

const hoy = fechaYMinutos(new Date()).fecha;
const enDias = (n: number) => sumarDias(hoy, n);
const ctx = { businessId: 'biz', userId: 'mem-1', surface: OrbiSurface.PANEL, permissions: ['reservas.view', 'reservas.manage', 'reservas.config'], roleName: 'owner' };

function armar(o: { recursos?: string[]; turnos?: unknown[]; afectadas?: number } = {}) {
  const reserva = { id: 'r1', codigo: 'ABC123', clienteNombre: 'Juan', clienteEmail: null, servicio: { nombre: 'Corte' }, recursoId: 'rec-0', estado: 'CONFIRMADA', fecha: enDias(1), inicio: new Date(Date.now() + 86_400_000), fin: new Date(Date.now() + 88_000_000), precio: 100, pagado: 0 };
  const s = {
    reservas: {
      cancelar: jest.fn().mockResolvedValue({ reserva, sena: 'DEVUELTA' }),
      crear: jest.fn().mockResolvedValue({ codigo: 'NUEVO1' }),
      reprogramar: jest.fn(), transicionPanel: jest.fn(), listar: jest.fn(), resumen: jest.fn(),
      resolverPedido: jest.fn().mockResolvedValue({}),
    },
    catalogo: {
      recursos: jest.fn().mockResolvedValue((o.recursos ?? ['Lucas', 'Ana']).map((nombre, i) => ({ id: `rec-${i}`, nombre }))),
      servicios: jest.fn().mockResolvedValue([{ id: 's1', nombre: 'Corte', precio: 12000, duracionMinutos: 30, recursoIds: [], reservableOnline: true }]),
      editarServicio: jest.fn().mockResolvedValue({}),
      crearBloqueo: jest.fn().mockResolvedValue({ id: 'b1', afectadas: o.afectadas ?? 0 }),
      bloqueos: jest.fn().mockResolvedValue([]),
      configOFalla: jest.fn().mockResolvedValue({ datos: { turnos: { equipo: { personas: [{ id: 'p1', nombre: 'Lucas' }] } } } }),
    },
    disponibilidad: { delDia: jest.fn() },
    movimientos: { crear: jest.fn().mockResolvedValue({}), listar: jest.fn().mockResolvedValue([]) },
    prisma: { reserva: { findFirst: jest.fn().mockResolvedValue(reserva), findMany: jest.fn().mockResolvedValue(o.turnos ?? []) } },
  };
  const tools = new Map(toolsDeTurnos(s as never).map((t) => [t.name, t]));
  return { s, reserva, tool: (n: string) => tools.get(n)! };
}

describe('las herramientas de Turnos', () => {
  it('«el lunes no trabajo»: cierra el día y avisa si quedaron turnos', async () => {
    const t = armar({ afectadas: 2 });
    const args = { desde: enDias(3) };
    expect(await t.tool('cerrarAgenda').validarArgs!(args, ctx)).toMatchObject({ ok: true });
    expect(await t.tool('cerrarAgenda').describirAccion!(args, ctx)).toMatch(/^Cerrar la agenda de todo el negocio el \S+ \d+ de \S+, todo el día$/);
    const r = await t.tool('cerrarAgenda').execute(args, ctx);
    expect(t.s.catalogo.crearBloqueo).toHaveBeenCalledWith('biz', 'mem-1', { modulo: 'TURNOS', fechaDesde: enDias(3) });
    expect(r.aviso).toContain('2 turnos');
    expect(t.s.reservas.cancelar).not.toHaveBeenCalled(); // cerrar no cancela
  });

  it('un día que ya pasó o una hora mal escrita no llegan a proponerse', async () => {
    const t = armar();
    expect((await t.tool('cerrarAgenda').validarArgs!({ desde: enDias(-1) }, ctx)).ok).toBe(false);
    expect((await t.tool('cerrarAgenda').validarArgs!({ desde: enDias(1), horaDesde: '18:00', horaHasta: '15:00' }, ctx)).ok).toBe(false);
    expect((await t.tool('cerrarAgenda').validarArgs!({ desde: enDias(1), hasta: enDias(3), horaDesde: '15:00' }, ctx)).ok).toBe(false);
    expect([minutosDe('14:30'), minutosDe('24:00'), minutosDe('24:01'), minutosDe('10:75'), minutosDe('dos')]).toEqual([870, 1440, null, null, null]);
  });

  it('cambiar un precio no toca la duración, y la tarjeta muestra el de hoy', async () => {
    const t = armar();
    expect(await t.tool('cambiarServicio').describirAccion!({ servicio: 'corte', precio: 15000 }, ctx)).toMatch(/15.?000.*12.?000/);
    await t.tool('cambiarServicio').execute({ servicio: 'corte', precio: 15000 }, ctx);
    expect(t.s.catalogo.editarServicio).toHaveBeenCalledWith('biz', 'mem-1', 's1', { modulo: 'TURNOS', nombre: 'Corte', duracionMinutos: 30, precio: 15000 });
  });

  it('anotar un turno: con varios que atienden pide con quién; con uno solo, va con ese', async () => {
    const args = { cliente: 'Juan', servicio: 'corte', fecha: enDias(1), hora: '10:00' };
    const varios = await armar().tool('anotarTurno').validarArgs!(args, ctx);
    expect(varios).toMatchObject({ ok: false });
    expect(JSON.stringify(varios)).toContain('Lucas, Ana');
    const solo = armar({ recursos: ['Lucas'] });
    expect(await solo.tool('anotarTurno').validarArgs!(args, ctx)).toMatchObject({ ok: true });
    await solo.tool('anotarTurno').execute(args, ctx);
    expect(solo.s.reservas.crear).toHaveBeenCalledWith('biz', expect.objectContaining({ recursoId: 'rec-0', servicioId: 's1', inicioMinutos: 600 }), expect.objectContaining({ estado: 'CONFIRMADA', origen: 'PANEL', memberId: 'mem-1' }));
  });

  it('cancelar los de un día: cancela cada uno y dice a quién hay que avisarle y qué devolver', async () => {
    const t = armar();
    t.s.prisma.reserva.findMany.mockResolvedValue([t.reserva]);
    const r = await t.tool('cancelarTurnos').execute({ desde: enDias(1), motivo: 'Feriado' }, ctx);
    expect(t.s.reservas.cancelar).toHaveBeenCalledWith('biz', { id: 'r1' }, { actor: 'NEGOCIO', memberId: 'mem-1', motivo: 'Feriado' });
    expect(r.aviso).toContain('correo');
    expect(r.aviso).toContain('devolver');
  });

  it('el adelanto va a la ficha de la persona del equipo', async () => {
    const t = armar();
    await t.tool('anotarAdelanto').execute({ persona: 'lucas', monto: 10000 }, ctx);
    expect(t.s.movimientos.crear).toHaveBeenCalledWith(expect.objectContaining({ businessId: 'biz', memberId: 'mem-1', roleName: 'owner' }), expect.objectContaining({ tipo: 'ADELANTO', personaId: 'p1', monto: 10000, fecha: hoy }));
  });

  it('a quien no es dueño ni administrador no se le da nada, ni la agenda', async () => {
    const t = armar();
    const barbero = { ...ctx, roleName: 'Barbero' };
    expect((await t.tool('verAgenda').execute({}, barbero)).success).toBe(false);
    expect((await t.tool('cerrarAgenda').validarArgs!({ desde: enDias(1) }, barbero)).ok).toBe(false);
    expect(t.s.reservas.listar).not.toHaveBeenCalled();
  });
});

describe('lo que Orbi sabe del negocio', () => {
  const c = contextoTurnosWhatsapp({ nombre: 'Lucho', rubro: 'Barbería', link: 'https://lucho.orbita.site', atienden: ['Lucas'], servicios: ['Corte'] }, new Date('2026-12-22T15:00:00Z'));
  it('lleva los días con su fecha, para no equivocarse con «el lunes»', () => {
    expect(c).toContain('martes 22 de diciembre = 2026-12-22 (hoy)');
    expect(c).toContain('lunes 28 de diciembre = 2026-12-28');
  });
  it('aclara que no es una tienda y da el link', () => {
    expect(c).toContain('NO es una tienda');
    expect(c).toContain('https://lucho.orbita.site');
  });
});

describe('de cuál de sus negocios habla', () => {
  const hace = (h: number) => new Date(Date.now() - h * 3600_000);
  const n = (id: string, tienda: string, rubro: string, esTurnos: boolean, lastInboundAt: Date | null): NegocioDelNumero =>
    ({ id, businessId: `b-${id}`, waId: '1', nombre: null, lastInboundAt, lastReplyAt: null, tienda, rubro, esTurnos });
  const tres = (ultima: Date | null) => [n('t', 'Venus', 'Tienda', false, ultima), n('b', 'Lucho', 'Barbería', true, hace(200)), n('e', 'Piel Sana', 'Centro de estética', true, null)];
  const servicio = (duenioDelBoton?: string) => {
    const prisma = { whatsappOwnerMessage: { updateMany: jest.fn().mockResolvedValue({ count: 0 }), findFirst: jest.fn().mockResolvedValue(duenioDelBoton ? { ownerNumberId: duenioDelBoton } : null) } };
    return { svc: new WhatsappDuenosService(prisma as never), prisma };
  };

  it('charla nueva y sin decir cuál: pregunta', async () => {
    expect(await servicio().svc.elegirNegocio(tres(hace(20)), { texto: 'yo el lunes no trabajo' })).toMatchObject({ preguntar: true });
    expect(await servicio().svc.elegirNegocio(tres(null), { texto: 'hola' })).toMatchObject({ preguntar: true });
  });

  it.each([['en la barbería el lunes no trabajo', 'b'], ['quiero ver la tienda', 't'], ['estética', 'e'], ['subí el corte de Lucho', 'b']])('«%s» ya lo dice: no pregunta', async (texto, id) => {
    const r = await servicio().svc.elegirNegocio(tres(hace(20)), { texto });
    expect([r.negocio.id, r.preguntar]).toEqual([id, false]);
  });

  it('en medio de una charla sigue con el mismo, aunque nombre un rubro; con el nombre del negocio, cambia', async () => {
    expect((await servicio().svc.elegirNegocio(tres(hace(1)), { texto: 'agregá máquina de barbería' })).negocio.id).toBe('t');
    expect((await servicio().svc.elegirNegocio(tres(hace(1)), { texto: 'y en Lucho cerrá el lunes' })).negocio.id).toBe('b');
  });

  it('al elegir en la lista, lo que había escrito pasa a ese negocio', async () => {
    const { svc, prisma } = servicio();
    const r = await svc.elegirNegocio(tres(hace(20)), { opcionId: `${ID_ELEGIR_TIENDA}b`, texto: 'Lucho' });
    expect(r).toMatchObject({ preguntar: false, negocio: { id: 'b' } });
    expect(prisma.whatsappOwnerMessage.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { ownerNumberId: 'b', businessId: 'b-b' } }));
  });

  it('«Confirmar» se resuelve en el negocio donde se propuso', async () => {
    const r = await servicio('b').svc.elegirNegocio(tres(hace(20)), { opcionId: 'dueno-ok:11111111-2222-4333-8444-555555555555', texto: 'Confirmar' });
    expect(r).toMatchObject({ preguntar: false, negocio: { id: 'b' } });
  });

  it('con un solo negocio, o si pide una persona, no pregunta', async () => {
    expect((await servicio().svc.elegirNegocio([tres(null)[1]], { texto: 'hola' })).preguntar).toBe(false);
    expect((await servicio().svc.elegirNegocio(tres(null), { texto: 'consulta humana' })).preguntar).toBe(false);
  });

  it('dos del mismo rubro: el rubro no alcanza, el nombre sí', () => {
    const dos = [n('1', 'Lucho', 'Barbería', true, null), n('2', 'Don Pepe', 'Barbería', true, null)];
    expect(negociosNombrados('la barbería', dos, true)).toHaveLength(2);
    expect(negociosNombrados('don pepe', dos, true).map((x) => x.id)).toEqual(['2']);
    expect(esSoloElNegocio('En la barbería', dos[0])).toBe(true);
    expect(esSoloElNegocio('en la barbería cerrá el lunes', dos[0])).toBe(false);
  });

  it('lo que puede hacer depende de lo que tenga', () => {
    expect(quePodesHacer([{ esTurnos: true }])).not.toMatch(/producto|stock/i);
    expect(quePodesHacer([{ esTurnos: false }])).not.toMatch(/agenda/i);
    expect(quePodesHacer([{ esTurnos: true }, { esTurnos: false }])).toMatch(/En tu tienda[\s\S]*En tus turnos/);
  });

  it('a Traslados le ofrece lo suyo y no le habla de una tienda', () => {
    const remis = { tienda: 'Traslados Ríos', rubro: 'Traslados', esTurnos: false };
    const lista = quePodesHacer([remis]);
    expect(lista).toMatch(/destinos[\s\S]*tarifa[\s\S]*vehículos[\s\S]*testimonios/);
    expect(lista).not.toMatch(/tienda|producto|stock|pedidos/i);
    expect(quePodesHacer([remis, { esTurnos: false, rubro: 'Tienda' }])).toMatch(/En tu tienda[\s\S]*En tu página de traslados/);
    expect(sonTodasTiendas([remis, { rubro: 'Tienda', esTurnos: false }])).toBe(false);
    expect(sonTodasTiendas([{ rubro: 'Tienda', esTurnos: false }])).toBe(true);
    // Con una tienda y un remís, "la tienda" es una sola.
    const dos = [remis, { tienda: 'Luna', rubro: 'Tienda', esTurnos: false }];
    expect(negociosNombrados('en la tienda subí los precios', dos, true)).toEqual([dos[1]]);
    expect(negociosNombrados('cambiá un destino en traslados', dos, true)).toEqual([dos[0]]);
  });
});
