import { elMasParecido, enlaceDeResena, firmarSesion, huellaDelCodigo, leerMostrador, leerSesion, numeroDe } from '../../src/reservas/dominio/mostrador-turnos';
import { TurnosMostradorService } from '../../src/reservas/turnos-mostrador.service';

// El QR del mostrador de Turnos: quién es la persona y qué pasa con lo que pide.
jest.mock('../../src/subscriptions/limites-turnos', () => ({ tieneAvanzadoDeTurnos: jest.fn(async () => true) }));
process.env.JWT_SECRET ??= 'solo-para-la-prueba';
const S = process.env.JWT_SECRET;

describe('el enlace de reseñas', () => {
  it('solo de Google', () => {
    for (const ok of ['https://g.page/r/abc/review', 'search.google.com/local/writereview?placeid=x', 'https://maps.app.goo.gl/abc', 'https://www.google.com.ar/maps/place/x']) expect(enlaceDeResena(ok)).toMatch(/^https:\/\//);
    for (const no of ['https://google.com.malo.com/x', 'https://malogoogle.com', 'javascript:alert(1)', 'https://a@google.com/', '', null, 'cualquier cosa']) expect(enlaceDeResena(no)).toBe('');
  });
  it('de fábrica está apagado', () => expect(leerMostrador(undefined)).toEqual({ activa: false, llegada: true, resena: '' }));
});

describe('quién es', () => {
  it('el teléfono coincide aunque se escriba distinto, y gana el más parecido', () => {
    const f = [{ id: 'a', phone: '+54 9 3757 55-1234' }, { id: 'b', phone: '011 4755-1234' }];
    expect(elMasParecido(f, '03757 551234')?.id).toBe('a');
    expect(elMasParecido(f, '1147551234')?.id).toBe('b');
    expect(elMasParecido(f, '3757 559999')).toBeNull();
  });
  it('la sesión vale solo en su negocio, sin tocar y hasta que vence', () => {
    const s = firmarSesion('b1', 'c1', S, new Date('2026-01-01'));
    expect(leerSesion('b1', s, S, new Date('2026-02-01'))).toBe('c1');
    expect(leerSesion('b2', s, S, new Date('2026-02-01'))).toBeNull();
    expect(leerSesion('b1', s.replace('c1', 'c2'), S, new Date('2026-02-01'))).toBeNull();
    expect(leerSesion('b1', s, S, new Date('2026-08-01'))).toBeNull();
    expect(leerSesion('b1', 'cualquiera', S)).toBeNull();
  });
  it('el número son cuatro cifras, siempre las mismas', () => expect([numeroDe('abc'), /^\d{4}$/.test(numeroDe('x'.repeat(32)))]).toEqual([numeroDe('abc'), true]));
});

type Fila = Record<string, unknown>;
function armar(o: { pedido?: Fila; ficha?: Fila | null; saldo?: number; pagar?: jest.Mock; crear?: jest.Mock } = {}) {
  const pedidos: Fila[] = o.pedido ? [{ id: 'ped', businessId: 'b', token: 't'.repeat(32), estado: 'PENDIENTE', nombre: 'Juan', telefono: '3757551234', email: null, clienteId: null, datos: {}, vence: new Date(Date.now() + 60_000), createdAt: new Date(), resueltoEn: null, ...o.pedido }] : [];
  const ficha = o.ficha === undefined ? { id: 'c1', firstName: 'Juan', lastName: null, phone: '3757551234', email: 'juan@x.com' } : o.ficha;
  const prisma = {
    reservaConfig: { findUnique: async () => ({ datos: { turnos: { avanzado: { mostrador: { activa: true } } } } }) },
    customer: { findFirst: async () => ficha, findMany: async () => (ficha ? [ficha] : []) },
    reservaServicio: { findFirst: async () => ({ id: 's', nombre: 'Corte', duracionMinutos: 30 }) },
    $queryRaw: async () => (ficha ? [{ id: ficha.id }] : []),
    $executeRaw: async () => { const d = pedidos[0].datos as Fila; if (Number(d.intentos ?? 0) >= 5) return 0; pedidos[0].datos = { ...d, intentos: Number(d.intentos ?? 0) + 1 }; return 1; },
    turnosPedido: {
      count: async () => 0,
      findFirst: async (a: { where: Fila }) => pedidos.find((p) => (a.where.token ? p.token === a.where.token : a.where.id ? p.id === a.where.id : p.clienteId === a.where.clienteId && p.tipo === a.where.tipo && p.estado === 'PENDIENTE')) ?? null,
      create: async (a: { data: Fila }) => { const p = { id: 'ped', createdAt: new Date(), resueltoEn: null, clienteId: null, estado: 'PENDIENTE', ...a.data }; pedidos.push(p); return p; },
      updateMany: async (a: { where: Fila; data: Fila }) => {
        const e = a.where.estado as string | { in?: string[]; not?: string } | undefined;
        const p = pedidos.find((x) => x.id === a.where.id && (!e || (typeof e === 'string' ? x.estado === e : e.in ? e.in.includes(x.estado as string) : x.estado !== e.not)));
        if (p) Object.assign(p, a.data);
        return { count: p ? 1 : 0 };
      },
    },
  };
  const puntos = { de: async () => ({ saldo: o.saldo ?? 0, porVencer: null, premios: [{ id: 'pom', nombre: 'Pomada', puntos: 500 }], movimientos: [] }), canjear: jest.fn() };
  const membresias = { publicas: async () => [{ id: 'p1', nombre: 'Clásica', precio: 20000 }], pagar: o.pagar ?? jest.fn(async () => ({})) };
  const avanzado = { negocio: async () => ({ nombre: 'Norte', subdominio: 'norte', servicioReservado: false }) };
  const reservas = { fichaDe: jest.fn(async () => 'nueva'), crear: o.crear ?? jest.fn(async () => ({ id: 'r1' })), transicionPanel: jest.fn(async () => ({ id: 'r1' })) };
  const mp = { registrarPagoDeMembresia: jest.fn(), pagoDeMembresia: async () => ({ estado: 'approved', monto: 20000, moneda: 'ARS' }) };
  const mail = { sendCustomEmail: jest.fn(async (..._a: unknown[]) => true) };
  const svc = new TurnosMostradorService(prisma as never, avanzado as never, puntos as never, membresias as never, reservas as never, mp as never, mail as never);
  return { svc, pedidos, puntos, membresias, reservas, mail };
}
const T = 't'.repeat(32);

describe('entrar', () => {
  it('responde igual haya o no un cliente con ese teléfono; el código va solo a su correo', async () => {
    const [si, no] = [armar(), armar({ ficha: null })];
    const a = await si.svc.entrar('b', { nombre: 'Juan', telefono: '3757 551234' });
    const b = await no.svc.entrar('b', { nombre: 'Juan', telefono: '3757 551234' });
    expect({ ...a, token: '', numero: '' }).toEqual({ ...b, token: '', numero: '' });
    await new Promise((r) => setTimeout(r, 10));
    expect(si.mail.sendCustomEmail.mock.calls[0][0]).toBe('juan@x.com');
    expect(no.mail.sendCustomEmail).not.toHaveBeenCalled();
  });
  it('con el código entra; con otro no, y a los cinco intentos se corta', async () => {
    const pedido = { tipo: 'ENTRAR', estado: 'CODIGO', clienteId: 'c1', datos: { codigo: huellaDelCodigo('ped', '123456', S), intentos: 0 } };
    expect(leerSesion('b', (await armar({ pedido }).svc.conCodigo('b', T, '123456')).sesion!, S)).toBe('c1');
    const x = armar({ pedido });
    for (let i = 0; i < 5; i++) await expect(x.svc.conCodigo('b', T, '000000')).rejects.toThrow('Ese código no es');
    await expect(x.svc.conCodigo('b', T, '123456')).rejects.toThrow('Demasiados intentos');
  });
  it('sin código, lo confirma el negocio y recién ahí hay sesión', async () => {
    const x = armar({ pedido: { tipo: 'ENTRAR', estado: 'CODIGO' } });
    expect(await x.svc.enElLocal('b', T)).toMatchObject({ estado: 'PENDIENTE', sesion: null });
    expect((await x.svc.ver('b', T)).sesion).toBeNull();
    await x.svc.aceptar('b', 'yo', 'ped');
    expect(leerSesion('b', (await x.svc.ver('b', T)).sesion!, S)).toBe('c1');
  });
  it('una sesión inventada no muestra nada', async () => { await expect(armar().svc.mio('b', 'c1.99999999999.firma')).rejects.toThrow('quién sos'); });
});

describe('lo que pide', () => {
  it('un premio no se descuenta hasta que el negocio lo entrega', async () => {
    const x = armar({ saldo: 600 });
    await x.svc.pedirPremio('b', { sesion: firmarSesion('b', 'c1', S), premioId: 'pom' });
    expect(x.puntos.canjear).not.toHaveBeenCalled();
    await x.svc.aceptar('b', 'yo', 'ped');
    expect(x.puntos.canjear).toHaveBeenCalledWith('b', 'yo', { clave: 'c1', premioId: 'pom', puntos: 500, intento: 'ped' });
    await expect(x.svc.aceptar('b', 'yo', 'ped')).rejects.toThrow('ya se resolvió');
  });
  it('si no le alcanza no se puede pedir', async () => { await expect(armar({ saldo: 100 }).svc.pedirPremio('b', { sesion: firmarSesion('b', 'c1', S), premioId: 'pom' })).rejects.toThrow('no te alcanzan'); });
  it('quien vino sin turno queda en la agenda como atendido, sin correo de "te esperamos"', async () => {
    const x = armar({ pedido: { tipo: 'LLEGADA' } });
    await x.svc.atendido('b', 'yo', 'ped', { recursoId: 'ana', servicioId: 's' });
    expect(x.reservas.crear.mock.calls[0][2]).toMatchObject({ origen: 'PANEL', clienteId: 'c1', sinAviso: true, clave: 'mostrador:ped' });
    expect(x.reservas.transicionPanel).toHaveBeenCalledWith('b', 'r1', 'yo', 'COMPLETADA', {}, expect.any(Date));
    expect(x.pedidos[0]).toMatchObject({ estado: 'ACEPTADO', clienteId: 'c1' });
  });
});

describe('la membresía pagada con Mercado Pago', () => {
  it('se anota sola y cierra el pedido', async () => {
    const x = armar({ pedido: { tipo: 'MEMBRESIA', datos: { planId: 'p1' } } });
    expect(await x.svc.acreditar('b', 'ped', '77')).toBe(true);
    expect(x.membresias.pagar).toHaveBeenCalledWith('b', null, expect.objectContaining({ clienteId: 'c1', monto: 20000, medio: 'mercadopago', clave: 'mp:77' }));
    expect(x.pedidos[0].estado).toBe('ACEPTADO');
  });
  it('si no se pudo anotar, el pago queda a la vista del negocio', async () => {
    const x = armar({ pedido: { tipo: 'MEMBRESIA', datos: { planId: 'p1' } }, pagar: jest.fn(async () => { throw new Error('en pausa'); }) });
    expect(await x.svc.acreditar('b', 'ped', '77')).toBe(false);
    expect(x.pedidos[0]).toMatchObject({ estado: 'PENDIENTE', datos: { pagoMp: { id: '77', monto: 20000 } } });
  });
});
