const generarTexto = jest.fn();
jest.mock('../../src/orbi/llm/text-generation', () => ({ generarTexto: (...a: unknown[]) => generarTexto(...a) }));
import { AnunciosGoogleAdsService, ciudadDe, situacion } from '../../src/google-ads/anuncios.service';
import { aMicros, borradorBase, leerBorradorDeAnuncio, operacionesDeAnuncio, revisarTextos } from '../../src/google-ads/anuncio';
import { ConexionGoogleAdsService } from '../../src/google-ads/conexion.service';
import { DESTINO_FUERA, PAGINA_CAIDA, avisarYEsperar } from '../../src/google-ads/eventos';
import { ErrorDeGoogleAds, explicarError, leerError } from '../../src/google-ads/errores';
import { GoogleAdsClient, PERMISO } from '../../src/google-ads/google-ads.client';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BusinessesService } from '../../src/businesses/businesses.service';
import { ProductsService } from '../../src/products/products.service';

const ID = '11111111-1111-4111-8111-111111111111';
const DESTINO = '22222222-2222-4222-8222-222222222222';
const DATOS = { destino: 'Cataratas del Iguazú, lado argentino', negocio: 'Remises Sur', ciudad: 'Puerto Iguazú' };
const BIEN = { titulos: ['Traslado a Cataratas', 'Remises Sur', 'Pedí el precio'], descripciones: ['Te buscamos en tu hotel.', 'Escribinos por WhatsApp.'], palabras: ['Remis a cataratas!'] };
const PEDIDO = { id: ID, productId: DESTINO, lugares: ['2032', '2032'], presupuestoDiario: 5000, ...BIEN };

describe('los textos que acepta Google', () => {
  it('el borrador de fábrica pasa siempre la revisión', () => {
    for (const destino of ['Cataratas del Iguazú, lado argentino', 'X', 'Excursión a las Ruinas Jesuíticas de San Ignacio Miní y Minas de Wanda', 'Traslado 24/7 (aeropuerto)', '★']) {
      for (const ciudad of ['Puerto Iguazú', null]) {
        const b = borradorBase({ destino, negocio: 'Traslados y Turismo El Sol de Misiones SRL', ciudad });
        expect(() => revisarTextos(b)).not.toThrow();
      }
    }
    expect(borradorBase(DATOS).palabras).toContain('remis a cataratas del iguazú');
  });
  it('limpia y saca repetidos', () => {
    expect(revisarTextos({ ...BIEN, titulos: [...BIEN.titulos, ' remises  sur '] })).toEqual({ ...BIEN, palabras: ['remis a cataratas'] });
  });
  it.each([
    [{ titulos: ['a'.repeat(31), 'b', 'c'] }, /30 caracteres/],
    [{ titulos: ['¡Reservá!', 'b', 'c'] }, /exclamación/],
    [{ titulos: ['Llamá al 3757 50-1234', 'b', 'c'] }, /teléfonos/],
    [{ titulos: ['a', 'A', 'b'] }, /3 títulos/],
    [{ descripciones: ['una sola'] }, /2 descripciones/],
    [{ palabras: ['!!'] }, /una búsqueda/],
  ])('%j no pasa', (mal, dice) => { expect(() => revisarTextos({ ...BIEN, ...mal })).toThrow(dice); });

  it('de la IA no salen precios, promociones ni números que no están en el destino', () => {
    const b = leerBorradorDeAnuncio(JSON.stringify({ titulos: ['Cataratas desde $5000', '20% de descuento', 'Viajá a Cataratas', '¡Reservá ya!'], descripciones: ['Salimos 8 y 30.', 'Te llevamos a Cataratas.'], palabras: ['remis a cataratas'] }), DATOS);
    expect(b.titulos[0]).toBe('Viajá a Cataratas');
    expect(JSON.stringify(b)).not.toMatch(/\d/);
    expect(() => revisarTextos(b)).not.toThrow();
    expect(leerBorradorDeAnuncio('no pude', DATOS)).toEqual({ ...borradorBase(DATOS), titulos: borradorBase(DATOS).titulos.slice(0, 8), palabras: borradorBase(DATOS).palabras.slice(0, 12) });
    expect(() => leerBorradorDeAnuncio('null', DATOS)).not.toThrow();
  });
});

describe('el pedido que crea la campaña', () => {
  const ops = operacionesDeAnuncio({ ...revisarTextos(BIEN), customerId: '123', nombre: 'N', url: 'https://x.orbita.site/traslados/a', presupuestoDiario: 5000, lugares: ['2032'] });
  it('presupuesto, campaña, lugares, grupo, palabras y anuncio, atados por los ids provisorios', () => {
    expect(ops.map((o) => Object.keys(o)[0])).toEqual(['campaignBudgetOperation', 'campaignOperation', 'campaignCriterionOperation', 'adGroupOperation', 'adGroupCriterionOperation', 'adGroupAdOperation']);
    expect(ops[0]).toMatchObject({ campaignBudgetOperation: { create: { amountMicros: '5000000000', explicitlyShared: false } } });
    expect(ops[1]).toMatchObject({ campaignOperation: { create: { campaignBudget: 'customers/123/campaignBudgets/-1', networkSettings: { targetContentNetwork: false } } } });
    expect(JSON.stringify(ops)).not.toContain('language');
  });
  it('aMicros no arrastra errores de coma', () => { expect([aMicros(0.29), aMicros(1234.56)]).toEqual(['290000', '1234560000']); });
});

describe('errores de Google', () => {
  const falla = (errorCode: object, trigger?: string) => ({ error: { code: 400, status: 'INVALID_ARGUMENT', details: [{ '@type': 'x', errors: [{ errorCode, message: 'm', trigger: trigger && { stringValue: trigger } }] }] } });
  it('lee el código y el texto, también cuando viene en una lista', () => {
    expect(leerError(400, falla({ policyViolationError: 'POLICY_ERROR' }, 'taxi'))).toMatchObject({ codigos: ['POLICY_ERROR', 'INVALID_ARGUMENT'], textos: ['taxi'] });
    expect(leerError(403, [falla({ authorizationError: 'CUSTOMER_NOT_ENABLED' })]).tiene('CUSTOMER_NOT_ENABLED')).toBe(true);
    expect(leerError(502, null).dudoso).toBe(true);
  });
  it('se los explica al dueño sin jerga', () => {
    expect(explicarError(leerError(400, falla({ policyViolationError: 'POLICY_ERROR' }, 'taxi')))).toContain('«taxi»');
    for (const c of ['OAUTH_TOKEN_REVOKED', 'USER_PERMISSION_DENIED', 'CUSTOMER_NOT_ENABLED', 'BUDGET_BELOW_PER_DAY_MINIMUM', 'OTRA_COSA']) {
      expect(explicarError(new ErrorDeGoogleAds(400, [c], [], 'detail'))).not.toMatch(/[A-Z]{3,}_|detail/);
    }
  });
});

it.each([
  ['ENABLED', 'NOT_ELIGIBLE', ['HAS_ADS_DISAPPROVED'], /rechazó/], ['ENABLED', 'PENDING', ['MOST_ADS_UNDER_REVIEW'], /revisando/],
  ['ENABLED', 'NOT_ELIGIBLE', [], /forma de pago/], ['PAUSED', 'PAUSED', ['CAMPAIGN_PAUSED'], null], ['ENABLED', 'ELIGIBLE', [], null],
])('situación %s %s %j', (s, p, m, dice) => { const r = situacion(s, p, m); if (dice) expect(r).toMatch(dice); else expect(r).toBeNull(); });

it.each([['Av. Aguirre 100, Eldorado', 'Eldorado'], ['Puerto Iguazú, Misiones', 'Puerto Iguazú'], [null, null]])('ciudadDe %s', (z, c) => { expect(ciudadDe(z)).toBe(c); });

// ── Los servicios, con una base y un Google de mentira ─────────────────────

function armar({ avanzado = true, industry = 'turismo' } = {}) {
  let conexion: any = null;
  const campanias: any[] = [];
  const prisma: any = {
    business: {
      findUnique: jest.fn().mockResolvedValue({ industry, subdomain: 'sur' }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ name: 'Remises Sur', subdomain: 'sur', customDomains: [], branches: [{ address: 'Puerto Iguazú, Misiones' }] }),
    },
    businessAddon: { findFirst: jest.fn().mockImplementation(async () => (avanzado ? { id: 'a' } : null)) },
    googleAdsConnection: {
      findUnique: jest.fn().mockImplementation(async () => conexion),
      update: jest.fn().mockImplementation(async ({ data }) => { conexion = { ...conexion, ...data }; }),
      deleteMany: jest.fn().mockImplementation(async () => { conexion = null; }),
    },
    googleAdsCampaign: {
      findMany: jest.fn().mockImplementation(async ({ where: w = {} }: any = {}) => campanias.filter((c) => (typeof w.businessId !== 'string' || c.businessId === w.businessId) && !w.businessId?.notIn?.includes(c.businessId) && (!w.productId || c.productId === w.productId))),
      findUnique: jest.fn().mockImplementation(async ({ where }) => campanias.find((c) => c.id === where.id) ?? null),
      findFirst: jest.fn().mockImplementation(async ({ where }) => campanias.find((c) => c.id === where.id && c.businessId === where.businessId) ?? null),
      create: jest.fn().mockImplementation(async ({ data }) => { campanias.push(data); }),
    },
    product: { findMany: jest.fn().mockResolvedValue([{ id: DESTINO, name: 'Cataratas del Iguazú', description: '', specs: [] }]) },
    contactTapDaily: { groupBy: jest.fn().mockResolvedValue([{ place: DESTINO, _sum: { taps: 4 } }]) },
    member: { findFirst: jest.fn().mockResolvedValue({ name: 'Ana', email: 'ana@x.com', business: { name: 'Traslados X', subdomain: 'x' } }) },
    $executeRaw: jest.fn().mockImplementation(async () => { conexion = { customerId: null, customerName: null, currency: null }; }),
    $queryRaw: jest.fn().mockImplementation(async () => (conexion ? [{ token: 'refresh' }] : [])),
  };
  const valores: Record<string, string> = { JWT_SECRET: 's', GOOGLE_ADS_CLIENT_ID: 'id', GOOGLE_ADS_CLIENT_SECRET: 'x', GOOGLE_ADS_REDIRECT_URI: 'https://api/cb', GOOGLE_ADS_TOKEN_KEY: 'k' };
  const config: any = { get: (k: string) => valores[k], getOrThrow: (k: string) => valores[k] };
  const google = new GoogleAdsClient(config);
  const cuenta = (id: string, extra = {}) => [{ customer: { id, descriptiveName: `Cuenta ${id}`, currencyCode: 'ARS', manager: false, status: 'ENABLED', ...extra } }];
  const g = {
    canjear: jest.spyOn(google, 'canjear').mockResolvedValue({ accessToken: 't', refreshToken: 'r', duraS: 3600, permisos: [PERMISO] }),
    renovar: jest.spyOn(google, 'renovar').mockResolvedValue({ accessToken: 't', refreshToken: null, duraS: 3600, permisos: [PERMISO] }),
    revocar: jest.spyOn(google, 'revocar').mockResolvedValue(),
    cuentas: jest.spyOn(google, 'cuentas').mockResolvedValue(['111']),
    consultar: jest.spyOn(google, 'consultar').mockImplementation(async (_t, id, q) => (q.includes('FROM customer') ? cuenta(id) : [])),
    crear: jest.spyOn(google, 'crear').mockResolvedValue(['customers/111/campaignBudgets/8', 'customers/111/campaigns/9', 'customers/111/adGroups/7']),
    cambiar: jest.spyOn(google, 'cambiar').mockResolvedValue(),
  };
  const audit: any = { registrar: jest.fn() };
  const eventos = new EventEmitter2();
  const avisos: any[] = [];
  eventos.on('notification.anuncio_pausado', (a) => avisos.push(a));
  const mail: any = { sendGoogleAdsConectado: jest.fn().mockResolvedValue(undefined) };
  const con = new ConexionGoogleAdsService(prisma, config, google, audit, mail);
  const svc = new AnunciosGoogleAdsService(prisma, config, google, con, { consumir: jest.fn().mockResolvedValue(true) } as any, {} as any, audit, eventos);
  const state = async (negocio = 'b1', persona = 'm1') => new URL((await con.conectar(negocio, persona)).authUrl).searchParams.get('state')!;
  const conectar = async () => con.terminar('b1', 'm1', 'code', await state());
  return { prisma, con, svc, g, mail, avisos, campanias, cuenta, state, conectar, sinAvanzado: () => { avanzado = false; } };
}

describe('conectar la cuenta', () => {
  it('con una sola cuenta queda elegida', async () => {
    const { conectar } = armar();
    expect(await conectar()).toMatchObject({ conectado: true, cuenta: { customerId: '111', moneda: 'ARS' } });
  });
  it('al conectar manda la guía de Google una sola vez, y si el correo falla igual queda conectada', async () => {
    const { conectar, mail } = armar();
    mail.sendGoogleAdsConectado.mockRejectedValue(new Error('x'));
    expect(await conectar()).toMatchObject({ conectado: true });
    await conectar();
    await new Promise((r) => setImmediate(r));
    expect(mail.sendGoogleAdsConectado).toHaveBeenCalledTimes(1);
    expect(mail.sendGoogleAdsConectado).toHaveBeenCalledWith('ana@x.com', expect.objectContaining({ guiaUrl: expect.stringContaining('answer/9457109'), panelUrl: expect.stringMatching(/\/admin\/x\/ventas\/google-ads$/) }), { businessId: 'b1' });
  });
  it('el enlace de otro negocio o de otra persona no sirve: nadie se queda con la cuenta ajena', async () => {
    const { con, state, g } = armar();
    const ajeno = await state('b2', 'm2');
    await expect(con.terminar('b1', 'm1', 'c', ajeno)).rejects.toThrow(/venció/);
    await expect(con.terminar('b1', 'm1', 'c', 'x.y')).rejects.toThrow(/venció/);
    const [cuerpo] = (await state()).split('.');
    await expect(con.terminar('b1', 'm1', 'c', `${cuerpo}.${ajeno.split('.')[1]}`)).rejects.toThrow(/venció/);
    expect(g.canjear).not.toHaveBeenCalled();
  });
  it('si destildó el permiso, no se guarda nada', async () => {
    const { conectar, g, prisma } = armar();
    g.canjear.mockResolvedValue({ accessToken: 't', refreshToken: 'r', duraS: 1, permisos: ['openid'] });
    await expect(conectar()).rejects.toThrow(/casilla/);
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });
  it('no ofrece administradoras ni cerradas, y una que no contesta no tapa las otras', async () => {
    const { con, conectar, g, cuenta } = armar();
    await conectar();
    g.cuentas.mockResolvedValue(['1', '2', '3', '4']);
    g.consultar.mockImplementation(async (_t, id) => {
      if (id === '3') throw new ErrorDeGoogleAds(403, ['CUSTOMER_NOT_ENABLED'], [], '');
      return cuenta(id, id === '1' ? { manager: true } : id === '2' ? { status: 'CANCELED' } : {});
    });
    expect((await con.cuentas('b1')).map((c) => c.customerId)).toEqual(['4']);
    await expect(con.elegir('b1', '2')).rejects.toThrow(/no está entre las tuyas/);
  });
  it('sin Avanzado o en otro rubro no se conecta', async () => {
    await expect(armar({ avanzado: false }).con.conectar('b1', 'm1')).rejects.toThrow(/Avanzado/);
    await expect(armar({ industry: 'indumentaria' }).con.conectar('b1', 'm1')).rejects.toThrow(/Traslados/);
  });
});

describe('los anuncios', () => {
  it('crea uno que lleva a la página del destino, y repetir el pedido no crea otro', async () => {
    const { svc, conectar, g, campanias } = armar();
    await conectar();
    await svc.crear('b1', 'm1', PEDIDO);
    await svc.crear('b1', 'm1', PEDIDO);
    expect(g.crear).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(g.crear.mock.calls[0][2])).toContain('https://sur.orbita.site/traslados/cataratas-del-iguazu');
    expect(campanias).toMatchObject([{ id: ID, campaignId: '9', budgetId: '8', customerId: '111' }]);
  });
  it('si Google no contestó pero lo había creado, lo encuentra en vez de cobrar dos veces', async () => {
    const { svc, conectar, g, campanias } = armar();
    await conectar();
    g.crear.mockRejectedValue(new ErrorDeGoogleAds(0, [], [], 'timeout'));
    g.consultar.mockResolvedValue([{ campaign: { id: '55' }, campaignBudget: { id: '66' } }]);
    await svc.crear('b1', 'm1', PEDIDO);
    expect(campanias[0]).toMatchObject({ campaignId: '55', budgetId: '66' });
  });
  it('un rechazo sale explicado y no se anota nada', async () => {
    const { svc, conectar, g, campanias } = armar();
    await conectar();
    g.crear.mockRejectedValue(new ErrorDeGoogleAds(400, ['POLICY_ERROR'], ['taxi'], ''));
    await expect(svc.crear('b1', 'm1', PEDIDO)).rejects.toThrow(/«taxi»/);
    expect(campanias).toHaveLength(0);
  });
  it('junta lo de Google con los contactos de la página, y no muestra los que borró allá', async () => {
    const { svc, conectar, g, campanias } = armar();
    await conectar();
    campanias.push({ id: ID, businessId: 'b1', campaignId: '9', productId: DESTINO, destination: 'Viejo' }, { id: 'z', businessId: 'b1', campaignId: '10', productId: DESTINO, destination: 'Viejo' });
    g.consultar.mockImplementation(async (_t, _c, q) => (q.includes('metrics.')
      ? [{ campaign: { id: '9' }, metrics: { costMicros: '2500000000', clicks: '12', impressions: '300' } }]
      : [{ campaign: { id: '9', status: 'ENABLED', primaryStatus: 'ELIGIBLE' }, campaignBudget: { amountMicros: '5000000000' } }]));
    expect((await svc.listar('b1')).anuncios).toEqual([
      { id: ID, productId: DESTINO, destino: 'Cataratas del Iguazú', publicado: true, estado: 'prendido', aviso: null, presupuestoDiario: 5000, gasto: 2500, clics: 12, vistas: 300, contactos: 4 },
    ]);
  });
  it('sin Avanzado se puede pausar, pero no prender ni gastar más', async () => {
    const { svc, conectar, g, campanias, sinAvanzado } = armar();
    await conectar();
    campanias.push({ id: ID, businessId: 'b1', customerId: '111', campaignId: '9', budgetId: '8', productId: DESTINO, destination: 'Cataratas del Iguazú' });
    sinAvanzado();
    await svc.cambiar('b1', 'm1', ID, { estado: 'pausado' });
    expect(g.cambiar).toHaveBeenCalledWith('t', '111', 'campaigns', [{ id: '9', campo: 'status', valor: 'PAUSED' }]);
    await expect(svc.cambiar('b1', 'm1', ID, { estado: 'prendido' })).rejects.toThrow(/Avanzado/);
    await expect(svc.cambiar('b1', 'm1', ID, { estado: 'pausado', presupuestoDiario: 9 })).rejects.toThrow(/Avanzado/);
    await expect(svc.crear('b1', 'm1', PEDIDO)).rejects.toThrow(/Avanzado/);
  });
  it('el de otro negocio no se toca', async () => {
    const { svc, conectar, campanias } = armar();
    await conectar();
    campanias.push({ id: ID, businessId: 'b2', campaignId: '9', budgetId: '8' });
    await expect(svc.cambiar('b1', 'm1', ID, { estado: 'pausado' })).rejects.toThrow(/No encontramos/);
    await expect(svc.crear('b1', 'm1', PEDIDO)).rejects.toThrow();
  });
});

describe('desconectar', () => {
  const conUnoPrendido = async () => {
    const x = armar();
    await x.conectar();
    x.campanias.push({ id: ID, businessId: 'b1', customerId: '111', campaignId: '9', budgetId: '8', productId: DESTINO, destination: 'Cataratas del Iguazú' });
    x.g.consultar.mockResolvedValue([{ campaign: { id: '9', status: 'ENABLED' } }]);
    return x;
  };
  it('pausa lo que está prendido antes de cortar el permiso', async () => {
    const { svc, g, prisma } = await conUnoPrendido();
    expect(await svc.desconectar('b1', 'm1')).toEqual({ pausados: true });
    expect(g.cambiar.mock.invocationCallOrder[0]).toBeLessThan(g.revocar.mock.invocationCallOrder[0]);
    expect(prisma.googleAdsConnection.deleteMany).toHaveBeenCalled();
  });
  it('si Google no contesta no desconecta: quedarían gastando', async () => {
    const { svc, g, prisma } = await conUnoPrendido();
    g.cambiar.mockRejectedValue(new ErrorDeGoogleAds(503, [], [], ''));
    await expect(svc.desconectar('b1', 'm1')).rejects.toThrow(/no pudimos pausar/);
    expect(prisma.googleAdsConnection.deleteMany).not.toHaveBeenCalled();
  });
  it('de noche pausa los de una página caída, y uno que falla no frena a los otros', async () => {
    const { svc, g, prisma, campanias } = await conUnoPrendido();
    campanias.push({ ...campanias[0], id: 'x', businessId: 'b0' });
    prisma.googleAdsConnection.findMany = jest.fn().mockResolvedValue([{ businessId: 'b0' }, { businessId: 'b1' }]);
    g.cambiar.mockRejectedValueOnce(new ErrorDeGoogleAds(503, [], [], ''));
    await svc.pausarSinPagina();
    expect(g.cambiar).toHaveBeenCalledTimes(2);
    expect(prisma.googleAdsConnection.deleteMany).not.toHaveBeenCalled();
  });
  it('de noche también pausa el de un destino que ya no está, y no toca los publicados', async () => {
    const { svc, g, prisma, avisos } = await conUnoPrendido();
    prisma.googleAdsConnection.findMany = jest.fn().mockResolvedValue([]);
    await svc.pausarSinPagina();
    expect(g.cambiar).not.toHaveBeenCalled();
    prisma.product.findMany.mockResolvedValue([]);
    await svc.pausarSinPagina();
    expect(g.cambiar).toHaveBeenCalledTimes(1);
    expect(avisos).toEqual([{ businessId: 'b1', motivo: 'destino', destinos: ['Cataratas del Iguazú'], pausado: true }]);
  });
  it('al sacar un destino pausa solo su anuncio y avisa; si ya estaba pausado, no molesta', async () => {
    const { svc, g, campanias, avisos } = await conUnoPrendido();
    campanias.push({ ...campanias[0], id: 'y', campaignId: '10', productId: 'otro', destination: 'Otro' });
    await svc.alSacarUnDestino({ businessId: 'b1', productId: DESTINO });
    expect(g.cambiar).toHaveBeenCalledWith('t', '111', 'campaigns', [{ id: '9', campo: 'status', valor: 'PAUSED' }]);
    expect(avisos).toHaveLength(1);
    g.consultar.mockResolvedValue([{ campaign: { id: '9', status: 'PAUSED' } }]);
    await svc.alSacarUnDestino({ businessId: 'b1', productId: DESTINO });
    expect(avisos).toHaveLength(1);
    expect(g.cambiar).toHaveBeenCalledTimes(1);
  });
  it('al caer la página, si Google no deja, le avisa para que lo pause a mano', async () => {
    const { svc, g, avisos } = await conUnoPrendido();
    g.cambiar.mockRejectedValue(new ErrorDeGoogleAds(503, [], [], ''));
    await svc.alCaerLaPagina({ businessId: 'b1' });
    expect(avisos).toEqual([{ businessId: 'b1', motivo: 'pagina', destinos: [], pausado: false }]);
  });
  it('un negocio sin anuncios no le pregunta nada a Google', async () => {
    const { svc, g, avisos } = await conUnoPrendido();
    g.consultar.mockClear();
    await svc.alCaerLaPagina({ businessId: 'b2' });
    expect(g.consultar).not.toHaveBeenCalled();
    expect(avisos).toEqual([]);
  });
  it('si ya había cortado el permiso en Google, desconecta y avisa que no se pudieron pausar', async () => {
    const { svc, g } = await conUnoPrendido();
    g.cambiar.mockRejectedValue(new ErrorDeGoogleAds(401, ['OAUTH_TOKEN_REVOKED'], [], ''));
    expect(await svc.desconectar('b1', 'm1')).toEqual({ pausados: false });
  });
});

describe('quién avisa que un anuncio se quedó sin página', () => {
  const escuchar = () => {
    const eventos = new EventEmitter2();
    const vistos: unknown[] = [];
    for (const e of [DESTINO_FUERA, PAGINA_CAIDA]) eventos.on(e, (d) => vistos.push([e, d]));
    return { eventos, vistos };
  };
  it('esperar a Google tiene tope y nunca falla', async () => {
    const eventos = new EventEmitter2();
    eventos.on('cuelga', () => new Promise(() => {}));
    eventos.on('falla', () => Promise.reject(new Error('x')));
    await expect(avisarYEsperar(eventos, 'cuelga', { businessId: 'b' }, 10)).resolves.toBeUndefined();
    await expect(avisarYEsperar(eventos, 'falla', { businessId: 'b' })).resolves.toBeUndefined();
    await expect(avisarYEsperar(undefined, 'x', { businessId: 'b' })).resolves.toBeUndefined();
  });
  it('pasar un destino a borrador o borrarlo avisa; publicarlo o tocar uno que ya era borrador, no', async () => {
    const { eventos, vistos } = escuchar();
    const producto = { id: DESTINO, name: 'C', status: 'PUBLISHED', byOrder: true, variants: [], options: [], images: [], tags: [] };
    const prisma: any = { product: { findFirst: jest.fn().mockImplementation(async () => producto), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) } };
    const svc = new ProductsService(prisma, {} as any, {} as any, undefined, eventos);
    await svc.updateStatus('b1', DESTINO, { status: 'PUBLISHED' } as any);
    expect(vistos).toEqual([]);
    await svc.updateStatus('b1', DESTINO, { status: 'DRAFT' } as any);
    await svc.remove('b1', DESTINO);
    expect(vistos).toEqual(Array(2).fill([DESTINO_FUERA, { businessId: 'b1', productId: DESTINO }]));
    producto.status = 'DRAFT';
    await svc.updateStatus('b1', DESTINO, { status: 'DRAFT' } as any);
    await svc.remove('b1', DESTINO);
    expect(vistos).toHaveLength(2);
  });
  it('pausar la página avisa; reactivarla, no', async () => {
    const { eventos, vistos } = escuchar();
    const prisma: any = {
      business: { update: jest.fn().mockImplementation(async ({ data }) => data) },
      platformAdminLog: { findFirst: jest.fn().mockResolvedValue(null) }, subscription: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const svc = new BusinessesService(prisma, {} as any, {} as any, {} as any, undefined, eventos);
    await svc.pause('b1', false);
    expect(vistos).toEqual([]);
    await svc.pause('b1', true);
    expect(vistos).toEqual([[PAGINA_CAIDA, { businessId: 'b1' }]]);
  });
});
