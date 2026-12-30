// Las dos funciones que viven afuera de la API y le avisan al teléfono del equipo: el vigía (22, deploy/vigia: se cayó
// Órbita y cuando vuelve) y la que frena el gasto (26, deploy/budget-guard). Son JavaScript suelto, sin nada de la API
// adentro: acá se prueba también que lo que repiten de ella siga igual.
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { armarMensajeAlEquipo, datosDelEvento, type AvisoAlEquipo, type EventoDelEquipo } from '../../src/notificaciones-app/avisos-del-equipo';
import { AvisoDelVigiaDto, GastoDelMesDto } from '../../src/notificaciones-app/sistema/dto/sistema.dto';

// La que frena el gasto pide un permiso de Google; en las pruebas, uno de mentira.
jest.mock('google-auth-library', () => ({ GoogleAuth: class { getClient = async () => ({ getAccessToken: async () => ({ token: 'permiso-de-prueba' }) }); } }), { virtual: true });

interface AvisoDelVigia { evento: 'orbita_caida' | 'orbita_volvio' | 'gasto_al_tope'; titulo: string; cuerpo: string; unaVez: string }
const { piezas } = jest.requireActual('../../deploy/vigia/index.js') as {
  piezas: {
    revisar: (ahora: number) => Promise<{ api: string; web: string; avisos: string[]; salieron: boolean }>;
    mensajePara: (t: { token: string; plataforma: string; rol: string }, aviso: AvisoDelVigia, ahora: number) => unknown;
    olvidar: () => void;
  };
};
const { pauseIfOverBudget } = jest.requireActual('../../deploy/budget-guard/index.js') as { pauseIfOverBudget: (e: { data?: string }) => Promise<void> };

const deVerdad = { fetch: global.fetch, env: process.env };
beforeEach(() => {
  process.env = { ...deVerdad.env, CRON_SECRET: 'secreto-de-prueba', ESTADO_BUCKET: 'balde' };
  delete process.env.API_URL;
  delete process.env.WEB_URL;
  delete process.env.EXPO_ACCESS_TOKEN;
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  piezas.olvidar();
});
afterEach(() => {
  global.fetch = deVerdad.fetch;
  process.env = deVerdad.env;
  jest.restoreAllMocks();
});

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status });
const MANTENIMIENTO = { error: 'maintenance', message: 'Estamos en mantenimiento por unos minutos.' };

// ─── 22 ──────────────────────────────────────────────────────────────────────

const SOCIO_IPHONE = { token: 'ExponentPushToken[socio-iphone]', plataforma: 'ios', rol: 'SUPERADMIN' };
const SOCIO_ANDROID = { token: 'ExponentPushToken[socio-android]', plataforma: 'android', rol: 'SUPERADMIN' };
const OPERADOR = { token: 'ExponentPushToken[operador]', plataforma: 'android', rol: 'OPERATOR' };

/** Todo lo que el vigía ve de afuera, de mentira. Se cambia entre una corrida y la siguiente. */
function mundo() {
  const m = {
    api: 'bien' as 'bien' | 'caida' | 'sin-base' | 'frenada' | 'sin-secreto' | 'sin-telefonos',
    web: 200 as number | 'caida',
    telefonos: [SOCIO_IPHONE, SOCIO_ANDROID, OPERADOR],
    storage: true,
    expo: true,
    laApiAvisa: true,
    guardado: null as string | null,
    /** Lo que salió: por la API o directo a Expo. */
    porLaApi: [] as AvisoDelVigia[],
    directo: [] as { to: string; title: string; body: string; data: { ir: string } }[],
    escrituras: 0,
  };
  const noContesta = () => {
    throw new TypeError('fetch failed');
  };
  global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const { host, pathname } = new URL(url);
    if (host === 'metadata.google.internal') return json({ access_token: 'permiso-de-prueba' });
    if (host === 'storage.googleapis.com') {
      if (!m.storage) return json({}, 503);
      if (init.method === 'POST') {
        m.guardado = init.body as string;
        m.escrituras += 1;
        return json({});
      }
      return m.guardado === null ? json({}, 404) : new Response(m.guardado);
    }
    if (host === 'orbita.site') return m.web === 'caida' ? noContesta() : new Response(null, { status: m.web });
    if (host === 'exp.host') {
      if (!m.expo) return json({}, 500);
      const mensajes = JSON.parse(init.body as string) as typeof m.directo;
      m.directo.push(...mensajes);
      return json({ data: mensajes.map(() => ({ status: 'ok', id: 't' })) });
    }
    if (host !== 'api.orbita.site') throw new Error(`pedido inesperado: ${url}`);
    if (m.api === 'caida') return noContesta();
    if (m.api === 'frenada') return json(MANTENIMIENTO, 503);
    if (pathname === '/api/v1/health') return json({ status: 'ok' });
    if (m.api === 'sin-base') return json({ message: 'Internal server error' }, 500);
    if (pathname === '/api/v1/health/db') return json({ status: 'ok', db: 'up' });
    const conSecreto = (init.headers as Record<string, string>)['x-cron-secret'] === 'secreto-de-prueba' && m.api !== 'sin-secreto';
    if (!conSecreto) return json({}, 401);
    if (pathname === '/api/v1/sistema/telefonos') return m.api === 'sin-telefonos' ? json({ message: 'Internal server error' }, 500) : json({ telefonos: m.telefonos });
    if (pathname === '/api/v1/sistema/aviso') {
      if (m.laApiAvisa) m.porLaApi.push(JSON.parse(init.body as string) as AvisoDelVigia);
      return json({ enviado: m.laApiAvisa });
    }
    throw new Error(`pedido inesperado: ${url}`);
  }) as never;
  // Una corrida cada dos minutos, desde las 14:30 de Argentina.
  let minutos = 0;
  const correr = async (cambio: Partial<Pick<typeof m, 'api' | 'web' | 'storage' | 'expo' | 'laApiAvisa'>> = {}) => {
    Object.assign(m, cambio);
    const r = await piezas.revisar(Date.UTC(2027, 0, 12, 17, 30 + minutos));
    minutos += 2;
    return r;
  };
  return { m, correr };
}

const dichos = (avisos: { title: string; body: string }[]) => [...new Set(avisos.map((a) => `${a.title} / ${a.body}`))];

describe('22. El vigía', () => {
  it('con todo bien no avisa, y guarda los teléfonos una sola vez', async () => {
    const { m, correr } = mundo();
    for (let i = 0; i < 4; i++) await expect(correr()).resolves.toMatchObject({ api: 'bien', web: 'bien', avisos: [] });
    expect(m.escrituras).toBe(1);
    expect([...m.porLaApi, ...m.directo]).toEqual([]);
  });

  it('la API caída: avisa a la segunda seguida, directo al teléfono, una vez, y otra cuando vuelve', async () => {
    const { m, correr } = mundo();
    await correr();
    await correr({ api: 'caida' }); // 14:32
    expect(m.directo).toEqual([]);
    await correr();
    expect(dichos(m.directo)).toEqual(['Órbita no responde / La API está caída desde las 14:32.']);
    // A los de sus roles, en los teléfonos que la API le había dado antes de caerse.
    expect(m.directo.map((d) => d.to).sort()).toEqual([OPERADOR, SOCIO_ANDROID, SOCIO_IPHONE].map((t) => t.token).sort());
    for (let i = 0; i < 4; i++) await correr();
    expect(m.directo).toHaveLength(3);
    // Vuelve a las 14:44: lo avisa la API, que ya anda.
    await correr({ api: 'bien' });
    expect(m.directo).toHaveLength(3);
    expect(m.porLaApi).toEqual([{ evento: 'orbita_volvio', titulo: 'Órbita volvió a funcionar', cuerpo: 'La API responde de nuevo. Estuvo caída 12 minutos.', unaVez: expect.stringMatching(/^vigia:orbita_volvio:\d+$/) }]);
    await correr();
    expect(m.porLaApi).toHaveLength(1);
  });

  it('fallas sueltas no cuentan', async () => {
    const { m, correr } = mundo();
    for (const api of ['caida', 'bien', 'caida', 'bien'] as const) await correr({ api });
    expect([...m.directo, ...m.porLaApi]).toEqual([]);
  });

  it('se cayó solo la web: lo avisa la API', async () => {
    const { m, correr } = mundo();
    await correr({ web: 500 });
    await correr({ web: 'caida' });
    expect(m.porLaApi.map((a) => `${a.titulo} / ${a.cuerpo}`)).toEqual(['Órbita no responde / La web está caída desde las 14:30.']);
    expect(m.directo).toEqual([]);
    // Un filtro contra robots es una web que contesta.
    await correr({ web: 403 });
    expect(m.porLaApi[1].cuerpo).toBe('La web responde de nuevo. Estuvo caída 4 minutos.');
  });

  it('distingue la base caída y el freno por el gasto, que no es una caída', async () => {
    const base = mundo();
    await base.correr();
    await base.correr({ api: 'sin-base' });
    await base.correr();
    expect(dichos(base.m.directo)).toEqual(['Órbita no responde / La base de datos está caída desde las 14:32.']);

    piezas.olvidar();
    const freno = mundo();
    await freno.correr();
    await freno.correr({ api: 'frenada' });
    await freno.correr();
    expect(dichos(freno.m.directo)).toEqual(['Órbita está en mantenimiento / La API está detenida desde las 14:32, probablemente por el gasto del mes. No es una caída.']);
    // Lo de la plata, solo a los socios.
    expect(freno.m.directo.map((d) => d.to)).not.toContain(OPERADOR.token);
    await freno.correr({ api: 'bien' });
    expect(freno.m.porLaApi.map((a) => a.cuerpo)).toEqual(['La API está activa de nuevo. Estuvo en mantenimiento 4 minutos.']);
  });

  it('las dos a la vez son un solo aviso', async () => {
    const { m, correr } = mundo();
    await correr();
    await correr({ api: 'caida', web: 'caida' });
    await correr();
    expect(dichos(m.directo)).toEqual(['Órbita no responde / La API y la web están caídas desde las 14:32.']);
    await correr({ api: 'bien', web: 200 });
    expect(m.porLaApi.map((a) => a.cuerpo)).toEqual(['La API y la web responden de nuevo. Estuvieron caídas 4 minutos.']);
  });

  it('si el aviso no sale, lo vuelve a intentar con la misma hora', async () => {
    const { m, correr } = mundo();
    await correr();
    await correr({ api: 'caida', expo: false });
    await expect(correr()).resolves.toMatchObject({ salieron: false });
    await correr();
    expect(m.directo).toEqual([]);
    await correr({ expo: true });
    expect(dichos(m.directo)).toEqual(['Órbita no responde / La API está caída desde las 14:32.']);
  });

  it('si la API anda pero no lo pudo mandar, lo manda directo', async () => {
    const { m, correr } = mundo();
    await correr({ web: 500, laApiAvisa: false });
    await correr();
    expect(dichos(m.directo)).toEqual(['Órbita no responde / La web está caída desde las 14:30.']);
    await correr();
    expect(m.directo).toHaveLength(3);
  });

  it.each(['sin-secreto', 'sin-telefonos'] as const)('que la API no le dé los teléfonos (%s) no es una caída', async (api) => {
    const { m, correr } = mundo();
    await correr();
    for (let i = 0; i < 3; i++) await expect(correr({ api })).resolves.toMatchObject({ api: 'bien', avisos: [] });
    // Y no pierde los teléfonos que ya tenía.
    expect(JSON.parse(m.guardado!).telefonos).toHaveLength(3);
  });

  it('sin poder leer su archivo sigue con lo que se acuerda, y no lo pisa', async () => {
    const { m, correr } = mundo();
    await correr();
    const antes = m.guardado;
    await correr({ api: 'caida', storage: false });
    await correr();
    expect(dichos(m.directo)).toEqual(['Órbita no responde / La API está caída desde las 14:32.']);
    expect(m.guardado).toBe(antes);
    // Recién arrancado y sin archivo no sabe a quién avisar: no inventa ni guarda una lista vacía.
    piezas.olvidar();
    await correr();
    await correr();
    expect(m.guardado).toBe(antes);
  });

  it('lo que le manda a la API pasa su validación', async () => {
    const { m, correr } = mundo();
    for (const web of [500, 500, 200]) await correr({ web });
    expect(m.porLaApi).toHaveLength(2);
    for (const aviso of m.porLaApi) expect(await validate(plainToInstance(AvisoDelVigiaDto, aviso))).toEqual([]);
  });

  it('lo que manda directo es igual a lo que mandaría la API', () => {
    const asuntos: Record<AvisoDelVigia['evento'], string> = { orbita_caida: 'orbita', orbita_volvio: 'orbita', gasto_al_tope: 'gasto' };
    // De día y de noche: solo lo urgente suena de 22 a 8.
    for (const ahora of [Date.UTC(2027, 0, 12, 17, 0), Date.UTC(2027, 0, 13, 5, 0), Date.UTC(2027, 0, 13, 1, 0), Date.UTC(2027, 0, 12, 11, 0)]) {
      for (const evento of Object.keys(asuntos) as AvisoDelVigia['evento'][]) {
        for (const t of [SOCIO_IPHONE, SOCIO_ANDROID]) {
          const aviso = { evento, titulo: 'Órbita', cuerpo: 'Una prueba', unaVez: 'vigia:x' };
          const deLaApi: AvisoAlEquipo = { ...aviso, asunto: asuntos[evento] };
          expect(piezas.mensajePara(t, aviso, ahora)).toEqual(armarMensajeAlEquipo(t, deLaApi, new Date(ahora)));
        }
      }
    }
  });

  it('y a los mismos roles', async () => {
    const todos = (['SUPERADMIN', 'OPERATOR', 'MARKETING'] as const).map((rol) => ({ token: `ExponentPushToken[${rol}]`, plataforma: 'android', rol }));
    const quienes = async (api: 'caida' | 'frenada', evento: EventoDelEquipo) => {
      piezas.olvidar();
      const { m, correr } = mundo();
      m.telefonos = todos;
      await correr();
      await correr({ api });
      await correr();
      expect(m.directo.map((d) => d.to).sort()).toEqual(datosDelEvento(evento).roles.map((rol) => `ExponentPushToken[${rol}]`).sort());
      expect(m.directo[0].data.ir).toBe(datosDelEvento(evento).ruta);
    };
    await quienes('caida', 'orbita_caida');
    await quienes('frenada', 'gasto_al_tope');
  });
});

// ─── 26 ──────────────────────────────────────────────────────────────────────

describe('26. La función que frena el gasto', () => {
  /** Lo que pide, en orden: el aviso a la API y las dos cosas que hace para frenar. */
  function mundoDelGasto(aviso: () => Response | Promise<Response> = () => json({ ok: true })) {
    const pedidos: { que: string; cuerpo?: Record<string, unknown>; headers?: Record<string, string> }[] = [];
    global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
      if (url.includes('/sistema/gasto')) {
        pedidos.push({ que: 'aviso', cuerpo: JSON.parse(init.body as string) as Record<string, unknown>, headers: init.headers as Record<string, string> });
        return aviso();
      }
      const metodo = init.method ?? 'GET';
      pedidos.push({ que: metodo === 'PUT' ? 'frena' : 'lee', ...(metodo === 'PUT' ? { cuerpo: JSON.parse(init.body as string) as Record<string, unknown> } : {}) });
      return json({ spec: { template: { spec: { containers: [{ env: [{ name: 'OTRA', value: 'x' }] }] } } } });
    }) as never;
    const llega = (costAmount: number, extra: Record<string, unknown> = { costIntervalStart: '2027-01-01T08:00:00Z' }) =>
      pauseIfOverBudget({ data: Buffer.from(JSON.stringify({ costAmount, budgetAmount: 25, ...extra })).toString('base64') });
    return { pedidos, llega };
  }

  it('desde el 50 % avisa sin frenar; antes, ni eso', async () => {
    const { pedidos, llega } = mundoDelGasto();
    await llega(12);
    expect(pedidos).toEqual([]);
    await llega(12.5);
    expect(pedidos.map((p) => p.que)).toEqual(['aviso']);
    expect(pedidos[0]).toMatchObject({ cuerpo: { costo: 12.5, presupuesto: 25, mes: '2027-01' }, headers: { 'x-cron-secret': 'secreto-de-prueba' } });
    expect(await validate(plainToInstance(GastoDelMesDto, pedidos[0].cuerpo))).toEqual([]);
  });

  it('al 100 % avisa primero y después frena', async () => {
    const { pedidos, llega } = mundoDelGasto();
    await llega(25);
    expect(pedidos.map((p) => p.que)).toEqual(['aviso', 'lee', 'frena']);
    expect(JSON.stringify(pedidos[2].cuerpo)).toContain('{"name":"MAINTENANCE_MODE","value":"true"}');
  });

  it('si el aviso no se puede mandar, frena igual', async () => {
    const seCorta = mundoDelGasto(() => Promise.reject(new TypeError('fetch failed')));
    await seCorta.llega(30);
    expect(seCorta.pedidos.map((p) => p.que)).toEqual(['aviso', 'lee', 'frena']);
    const rechaza = mundoDelGasto(() => json({}, 401));
    await rechaza.llega(30);
    expect(rechaza.pedidos.map((p) => p.que)).toEqual(['aviso', 'lee', 'frena']);
    // Sin el secreto (como está publicada hoy) hace lo de siempre.
    delete process.env.CRON_SECRET;
    const sinSecreto = mundoDelGasto();
    await sinSecreto.llega(30);
    expect(sinSecreto.pedidos.map((p) => p.que)).toEqual(['lee', 'frena']);
  });

  it('un mensaje sin montos no hace nada; sin la fecha del mes usa la de hoy', async () => {
    const { pedidos, llega } = mundoDelGasto();
    await pauseIfOverBudget({});
    await pauseIfOverBudget({ data: Buffer.from('{}').toString('base64') });
    expect(pedidos).toEqual([]);
    await llega(20, {});
    expect(pedidos[0].cuerpo?.mes).toBe(new Date().toISOString().slice(0, 7));
  });
});
