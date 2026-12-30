// Los avisos al teléfono del equipo que no nacen de un negocio (src/notificaciones-app/sistema): se cortó una conexión
// nuestra (25), el gasto del mes (26) y un ingreso desde un dispositivo nuevo (27). Y lo que la API les contesta a las dos
// funciones que viven afuera (deploy/vigia y deploy/budget-guard, que tienen sus pruebas en vigia.unit-spec.ts).
import 'reflect-metadata';
import { firstValueFrom, lastValueFrom, of, throwError, toArray } from 'rxjs';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { IS_PUBLIC_KEY } from '../../src/common/decorators/public.decorator';
import { InstagramService } from '../../src/instagram/instagram.service';
import { InternalCronController } from '../../src/internal-cron/internal-cron.controller';
import { InternalCronSecretGuard } from '../../src/internal-cron/internal-cron-secret.guard';
import { textoDelAviso, type AvisoAlEquipo } from '../../src/notificaciones-app/avisos-del-equipo';
import type { AvisoOComoArmarlo } from '../../src/notificaciones-app/notificaciones-equipo.service';
import { laDesconectaronAMano } from '../../src/notificaciones-app/sistema/conexiones';
import { ConexionesService } from '../../src/notificaciones-app/sistema/conexiones.service';
import { AvisoDelVigiaDto, GastoDelMesDto } from '../../src/notificaciones-app/sistema/dto/sistema.dto';
import { avisoDeGasto } from '../../src/notificaciones-app/sistema/gasto';
import { avisoDeIngreso, dispositivoDe } from '../../src/notificaciones-app/sistema/ingresos';
import { CLAVE_DESDE, DIAS_PARA_CONOCERLOS, IngresosInterceptor } from '../../src/notificaciones-app/sistema/ingresos.interceptor';
import { SistemaController } from '../../src/notificaciones-app/sistema/sistema.controller';

const DIA = 24 * 60 * 60_000;

/** El servicio de avisos, de mentira: guarda lo que se habría mandado. */
function telefono() {
  const avisos: AvisoAlEquipo[] = [];
  const equipo = {
    avisar: jest.fn(async (como: AvisoOComoArmarlo) => {
      const aviso = typeof como === 'function' ? await como() : como;
      if (aviso) avisos.push(aviso);
    }),
  };
  return { avisos, equipo };
}

const callar = <T>(svc: T): T => Object.assign(svc as object, { logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }) as T;

// ─── 25 ──────────────────────────────────────────────────────────────────────

describe('25. Se cortó la conexión de nuestro WhatsApp, Instagram o Mercado Pago', () => {
  // 14:32 de Argentina.
  const AHORA = new Date('2027-01-12T17:32:00.000Z');
  const deVerdad = global.fetch;
  afterEach(() => {
    global.fetch = deVerdad;
  });
  const vencido = Object.assign(new Error('permiso vencido'), { code: 190 });

  interface Fila { status: string; updatedAt: Date }
  function armar(o: { whatsapp?: Fila | null; instagram?: Fila | null; meta?: jest.Mock; mp?: (number | 'red')[]; permiso?: string } = {}) {
    const { avisos, equipo } = telefono();
    const activa = { status: 'ACTIVE', updatedAt: new Date('2027-01-01T00:00:00.000Z') };
    const prisma = {
      business: { findFirst: jest.fn().mockResolvedValue({ id: 'emp' }) },
      whatsappConnection: { findUnique: jest.fn().mockResolvedValue(o.whatsapp === undefined ? activa : o.whatsapp) },
      instagramConnection: { findUnique: jest.fn().mockResolvedValue(o.instagram === undefined ? activa : o.instagram) },
      avisoEquipoEstado: { findUnique: jest.fn().mockResolvedValue({ valor: { calidad: 'GREEN' }, actualizadoEn: new Date(0) }), upsert: jest.fn() },
      avisoEquipoEnviado: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const calidadDelNumero = o.meta ?? jest.fn().mockResolvedValue('GREEN');
    const respuestas = [...(o.mp ?? [200])];
    const pedido = jest.fn(async () => {
      const que = respuestas.length > 1 ? respuestas.shift()! : respuestas[0];
      if (que === 'red') throw new TypeError('fetch failed');
      return new Response('{}', { status: que });
    });
    global.fetch = pedido as never;
    const config = { get: (k: string) => (k === 'MP_ACCESS_TOKEN' ? (o.permiso ?? 'permiso-de-prueba') : undefined) };
    const svc = callar(new ConexionesService(prisma as never, config as never, { calidadDelNumero } as never, equipo as never));
    svc.esperaMs = 0;
    return { svc, prisma, avisos, calidadDelNumero, pedido };
  }

  it('con todo andando no avisa nada', async () => {
    const { svc, avisos, calidadDelNumero, pedido } = armar();
    await svc.revisar(AHORA);
    expect(avisos).toEqual([]);
    expect(calidadDelNumero).toHaveBeenCalledTimes(1);
    expect(pedido).toHaveBeenCalledTimes(1);
  });

  it('WhatsApp: cuando Meta dice que el permiso venció, y no por uno suelto', async () => {
    const cortado = armar({ meta: jest.fn().mockRejectedValue(vencido) });
    await cortado.svc.revisar(AHORA);
    expect(cortado.avisos).toHaveLength(1);
    expect(cortado.avisos[0]).toMatchObject({
      evento: 'conexion_cortada', titulo: 'Se desconectó el WhatsApp de Órbita', cuerpo: 'Desde las 14:32 no salen mensajes. Hay que volver a conectarlo.', en: { canal: 'whatsapp' },
    });

    const suelto = armar({ meta: jest.fn().mockRejectedValueOnce(vencido).mockResolvedValue('GREEN') });
    await suelto.svc.revisar(AHORA);
    expect(suelto.avisos).toEqual([]);

    for (const falla of [new Error('No se pudo comunicar con WhatsApp'), Object.assign(new Error('límite'), { code: 4 })]) {
      const red = armar({ meta: jest.fn().mockRejectedValue(falla) });
      await red.svc.revisar(AHORA);
      expect(red.avisos).toEqual([]);
    }
  });

  it('es una vez por corte: otro sale recién si se la vuelve a conectar y se corta de nuevo', async () => {
    const claves = [];
    for (const updatedAt of ['2027-01-01', '2027-01-01', '2027-01-09'].map((d) => new Date(d))) {
      const { svc, avisos } = armar({ whatsapp: { status: 'ACTIVE', updatedAt }, meta: jest.fn().mockRejectedValue(vencido) });
      await svc.revisar(AHORA);
      claves.push(avisos[0].unaVez);
    }
    expect(claves[0]).toBe(claves[1]);
    expect(claves[2]).not.toBe(claves[0]);
  });

  it('la que está desconectada a propósito no se mira', async () => {
    const { svc, avisos, calidadDelNumero } = armar({ whatsapp: { status: 'DISCONNECTED', updatedAt: AHORA } });
    await svc.revisar(AHORA);
    expect(calidadDelNumero).not.toHaveBeenCalled();
    expect(avisos).toEqual([]);
  });

  it('Instagram: la dimos de baja porque rechazó el permiso; dice desde cuándo', async () => {
    const seCorto = new Date('2027-01-12T12:05:00.000Z');
    const { svc, avisos } = armar({ instagram: { status: 'DISCONNECTED', updatedAt: seCorto } });
    await svc.revisar(AHORA);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ titulo: 'Se desconectó el Instagram de Órbita', cuerpo: 'Desde las 09:05 no entran ni salen mensajes. Hay que volver a conectarlo.', en: { canal: 'instagram' } });

    // Una que está desconectada hace tiempo no es una novedad: el día que esto se publica no avisa por ella.
    const vieja = armar({ instagram: { status: 'DISCONNECTED', updatedAt: new Date(AHORA.getTime() - 3 * DIA) } });
    await vieja.svc.revisar(AHORA);
    expect(vieja.avisos).toEqual([]);
  });

  it('si la desconectó alguien desde el panel, queda como ya avisado', async () => {
    const fila = { status: 'DISCONNECTED', updatedAt: AHORA };
    const { svc, avisos, prisma } = armar({ instagram: fila });
    await laDesconectaronAMano(prisma as never, 'Instagram', fila);
    await svc.revisar(AHORA);
    // La marca que se deja es la misma clave con la que saldría el aviso: NotificacionesEquipoService no lo manda.
    expect(prisma.avisoEquipoEnviado.createMany.mock.calls[0][0].data[0].asunto).toBe(avisos[0].unaVez);
    prisma.avisoEquipoEnviado.createMany.mockRejectedValue(new Error('sin base'));
    await expect(laDesconectaronAMano(prisma as never, 'Instagram', fila)).resolves.toBeUndefined();
  });

  it('el botón de desconectar Instagram deja esa marca', async () => {
    const enviados = { createMany: jest.fn().mockResolvedValue({ count: 1 }) };
    const prisma = { instagramConnection: { findUnique: jest.fn().mockResolvedValue({ id: 'c1' }), update: jest.fn().mockResolvedValue({ updatedAt: AHORA }) }, avisoEquipoEnviado: enviados };
    await expect(new InstagramService(prisma as never, { get: () => undefined } as never).desconectar('emp')).resolves.toEqual({ connected: false });
    expect(enviados.createMany.mock.calls[0][0].data[0].asunto).toBe(`conexion:instagram:${AHORA.getTime()}`);
  });

  it('se mira en el disparo de cada 5 minutos, después de todo lo demás', async () => {
    const orden: string[] = [];
    const anotar = (que: string) => jest.fn(async () => void orden.push(que));
    const cron = callar(Object.create(InternalCronController.prototype) as InternalCronController);
    Object.assign(cron, { captacion: { enviarTanda: anotar('captación'), tocaResumen: () => false }, conexiones: { revisar: anotar('conexiones') } });
    await cron.instagramCada5Minutos();
    expect(orden).toEqual(['captación', 'conexiones']);
  });

  it('Mercado Pago: solo si rechaza el permiso dos veces seguidas, y sin que el permiso quede en ningún lado', async () => {
    const cortado = armar({ mp: [401], permiso: 'APP_USR-inventado-1234' });
    await cortado.svc.revisar(AHORA);
    expect(cortado.avisos).toHaveLength(1);
    expect(cortado.avisos[0]).toMatchObject({ titulo: 'Se desconectó el Mercado Pago de Órbita', cuerpo: 'Desde las 14:32 no se puede cobrar ni ver los pagos. Hay que cargar un permiso nuevo.' });
    expect(JSON.stringify(cortado.avisos)).not.toContain('inventado');
    expect(cortado.pedido).toHaveBeenCalledTimes(2);

    for (const mp of [[401, 200], [500], [429], ['red' as const]]) {
      const otro = armar({ mp });
      await otro.svc.revisar(AHORA);
      expect(otro.avisos).toEqual([]);
    }
    const sinClave = armar({ permiso: '' });
    await sinClave.svc.revisar(AHORA);
    expect(sinClave.pedido).not.toHaveBeenCalled();
  });

  it('nunca tira, y una que falla no tapa a las otras', async () => {
    const { svc, avisos, prisma } = armar({ mp: [401] });
    prisma.business.findFirst.mockRejectedValue(new Error('la base no responde'));
    await expect(svc.revisar(AHORA)).resolves.toBeUndefined();
    expect(avisos.map((a) => a.titulo)).toEqual(['Se desconectó el Mercado Pago de Órbita']);
  });

  it('de paso mira la calidad del número (21), que con la captación apagada no la mira nadie más', async () => {
    const { svc, avisos } = armar({ meta: jest.fn().mockResolvedValue('YELLOW') });
    await svc.revisar(AHORA);
    expect(avisos.map((a) => a.cuerpo)).toEqual(['Pasó a amarilla. Conviene pausar los envíos.']);
  });
});

// ─── 26 ──────────────────────────────────────────────────────────────────────

describe('26. El gasto del mes', () => {
  const armar = (enviados: string[] = []) => ({ avisoEquipoEnviado: { count: jest.fn(async ({ where }: { where: { asunto: { in: string[] } } }) => where.asunto.in.filter((a) => enviados.includes(a)).length) } }) as never;
  const gasto = (costo: number, enviados?: string[]) => avisoDeGasto(armar(enviados), { costo, presupuesto: 25, mes: '2027-01' });

  it('a los 50, a los 80 y a los 100, cada uno una vez por mes', async () => {
    expect(await gasto(12.4)).toBeNull();
    expect(await gasto(12.5)).toMatchObject({ evento: 'gasto_del_mes', titulo: 'El gasto del mes llegó al 50%', cuerpo: 'Van US$ 12,50 de US$ 25 presupuestados. Al 100% la API se detiene sola.', unaVez: 'gasto:2027-01:50' });
    expect(await gasto(20)).toMatchObject({ evento: 'gasto_del_mes', titulo: 'El gasto del mes llegó al 80%', unaVez: 'gasto:2027-01:80' });
    expect(await gasto(25)).toMatchObject({
      evento: 'gasto_al_tope', titulo: 'El gasto del mes llegó al 100%', cuerpo: 'Van US$ 25 de US$ 25 presupuestados. La API se detiene ahora y Órbita queda en mantenimiento.', unaVez: 'gasto:2027-01:100',
    });
    expect(await gasto(31)).toMatchObject({ unaVez: 'gasto:2027-01:100' });
  });

  it('si ya se avisó de uno más alto, no vuelve para atrás (Google corrige el gasto para abajo)', async () => {
    expect(await gasto(19, ['gasto:2027-01:80'])).toBeNull();
    expect(await gasto(19, ['gasto:2026-12:80'])).not.toBeNull();
  });

  it('a quien eligió no ver montos se le tapan', async () => {
    expect(textoDelAviso((await gasto(20))!, true).cuerpo).toBe('Van $••• de $••• presupuestados. Al 100% la API se detiene sola.');
  });
});

// ─── 27 ──────────────────────────────────────────────────────────────────────

const CHROME_WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

describe('27. Desde qué dispositivo entró', () => {
  it.each([
    [CHROME_WINDOWS, 'Chrome en Windows'],
    [`${CHROME_WINDOWS} Edg/143.0.0.0`, 'Edge en Windows'],
    [`${CHROME_WINDOWS} OPR/120.0.0.0`, 'Opera en Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 'Safari en Mac'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox en Linux'],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', 'Chrome en Android'],
    ['Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36', 'Samsung Internet en Android'],
    [SAFARI_IPHONE, 'Safari en iPhone'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1', 'Chrome en iPhone'],
    [`${SAFARI_IPHONE} OrbitaApp/1.0.0 (ios)`, 'la app en iPhone'],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 OrbitaApp/1.0.0 (android)', 'la app en Android'],
    ['curl/8.9.0', 'un programa que no es un navegador'],
  ])('%s', (ua, nombre) => expect(dispositivoDe(ua)?.nombre).toBe(nombre));

  it('otra versión del mismo navegador es el mismo; lo que pide nuestro servidor no dice nada', () => {
    expect(dispositivoDe(CHROME_WINDOWS.replace('143', '150'))?.clave).toBe(dispositivoDe(CHROME_WINDOWS)?.clave);
    for (const ua of [undefined, '', '   ', 'node', 'undici', 'node-fetch/1.0', 'Vercel Edge Functions']) expect(dispositivoDe(ua)).toBeNull();
  });

  it('el aviso dice la cuenta y el dispositivo, y nada más', () => {
    const aviso = avisoDeIngreso({ id: 'a1', name: 'Persona Uno' }, dispositivoDe(CHROME_WINDOWS)!);
    expect(aviso).toEqual({ evento: 'ingreso_nuevo', titulo: 'Ingreso desde un dispositivo nuevo', cuerpo: 'Cuenta de Persona Uno, desde Chrome en Windows.', unaVez: 'ingreso:a1:chrome-en-windows' });
  });
});

describe('27. Mirarlo en cada pedido, sin molestar', () => {
  const DEL_EQUIPO = { type: 'platform_admin', adminId: 'a1', adminRole: 'SUPERADMIN' };

  /** La base, en memoria. `desdeHace`: hace cuántos días que se miran los dispositivos (null: es la primera vez). */
  function armar(o: { desdeHace?: number | null } = {}) {
    const { avisos, equipo } = telefono();
    const filas = new Map<string, unknown>();
    if (o.desdeHace !== null) filas.set(CLAVE_DESDE, { desde: new Date(Date.now() - (o.desdeHace ?? 30) * DIA).toISOString() });
    const prisma = {
      avisoEquipoEstado: {
        createMany: jest.fn(async ({ data: [{ clave, valor }] }: { data: { clave: string; valor: unknown }[] }) => {
          if (filas.has(clave)) return { count: 0 };
          filas.set(clave, valor);
          return { count: 1 };
        }),
        findUnique: jest.fn(async ({ where }: { where: { clave: string } }) => (filas.has(where.clave) ? { valor: filas.get(where.clave) } : null)),
      },
      platformAdmin: { findUnique: jest.fn().mockResolvedValue({ id: 'a1', name: 'Persona Uno' }) },
    };
    const nueva = () => callar(new IngresosInterceptor(prisma as never, equipo as never));
    const interceptor = nueva();
    const pedir = (user: unknown, ua: string | undefined = CHROME_WINDOWS, quien = interceptor, respuesta = of('la respuesta')) =>
      quien.intercept({ switchToHttp: () => ({ getRequest: () => ({ user, headers: { 'user-agent': ua, 'x-forwarded-for': '203.0.113.7' }, url: '/api/v1/platform/x?token=secreto', body: { password: 'secreto' } }) }) } as never, { handle: () => respuesta } as never);
    return { avisos, equipo, prisma, filas, pedir, nueva };
  }

  it('uno que esa cuenta nunca usó: avisa, y la respuesta es la misma', async () => {
    const { pedir, avisos, filas } = armar();
    await expect(firstValueFrom(pedir(DEL_EQUIPO))).resolves.toBe('la respuesta');
    expect(avisos.map((a) => a.cuerpo)).toEqual(['Cuenta de Persona Uno, desde Chrome en Windows.']);
    // Se guarda qué es y desde cuándo: ni la IP, ni el navegador completo, ni lo que se pidió.
    const guardado = JSON.stringify([...filas]);
    expect(filas.get('dispositivo:a1:chrome-en-windows')).toEqual({ nombre: 'Chrome en Windows', desde: expect.any(String) });
    for (const no of ['203.0.113.7', 'secreto', 'Mozilla', 'platform/x']) expect(guardado).not.toContain(no);
  });

  it('a la base va una sola vez por dispositivo; otra instancia de la API pregunta, pero no avisa de nuevo', async () => {
    const { pedir, avisos, prisma, nueva } = armar();
    for (let i = 0; i < 5; i++) await firstValueFrom(pedir(DEL_EQUIPO));
    const consultas = prisma.avisoEquipoEstado.createMany.mock.calls.length;
    await firstValueFrom(pedir(DEL_EQUIPO, CHROME_WINDOWS, nueva()));
    expect(avisos).toHaveLength(1);
    expect(consultas).toBeLessThanOrEqual(2);
    expect(prisma.avisoEquipoEstado.createMany.mock.calls.length).toBe(consultas + 1);
  });

  it('varios pedidos juntos al abrir el superadmin: un solo aviso', async () => {
    const { pedir, avisos, nueva } = armar();
    await Promise.all([nueva(), nueva(), nueva()].map((i) => firstValueFrom(pedir(DEL_EQUIPO, CHROME_WINDOWS, i))));
    expect(avisos).toHaveLength(1);
  });

  it('los primeros días solo aprende: no avisa por los de siempre', async () => {
    const { pedir, avisos, filas } = armar({ desdeHace: null });
    await firstValueFrom(pedir(DEL_EQUIPO));
    await firstValueFrom(pedir(DEL_EQUIPO, SAFARI_IPHONE));
    expect(avisos).toEqual([]);
    expect([...filas.keys()].sort()).toEqual(['dispositivo:a1:chrome-en-windows', 'dispositivo:a1:safari-en-iphone', CLAVE_DESDE].sort());
    const casi = armar({ desdeHace: DIAS_PARA_CONOCERLOS - 1 });
    await firstValueFrom(casi.pedir(DEL_EQUIPO));
    expect(casi.avisos).toEqual([]);
  });

  it('lo que no es del equipo sigue de largo sin tocar nada', async () => {
    const { pedir, prisma, equipo } = armar();
    const otros = [undefined, { type: 'member', memberId: 'm1' }, { type: 'customer', customerId: 'c1' }, { ...DEL_EQUIPO, adminRole: 'REVISOR' }];
    for (const user of otros) await expect(firstValueFrom(pedir(user))).resolves.toBe('la respuesta');
    await firstValueFrom(pedir(DEL_EQUIPO, 'node'));
    expect(prisma.avisoEquipoEstado.createMany).not.toHaveBeenCalled();
    expect(equipo.avisar).not.toHaveBeenCalled();
  });

  it('con la base caída responde igual, y no insiste en cada pedido', async () => {
    const { pedir, prisma, avisos } = armar();
    prisma.avisoEquipoEstado.createMany.mockRejectedValue(new Error('sin base'));
    for (let i = 0; i < 3; i++) await expect(firstValueFrom(pedir(DEL_EQUIPO))).resolves.toBe('la respuesta');
    expect(prisma.avisoEquipoEstado.createMany).toHaveBeenCalledTimes(1);
    expect(avisos).toEqual([]);
  });

  it('un pedido raro (sin encabezados) no lo rompe', async () => {
    const { nueva } = armar();
    const roto = nueva().intercept({ switchToHttp: () => ({ getRequest: () => ({ user: DEL_EQUIPO }) }) } as never, { handle: () => of('ok') } as never);
    await expect(firstValueFrom(roto)).resolves.toBe('ok');
  });

  it('si la base no contesta nunca, el pedido no se queda esperando', async () => {
    const { pedir, prisma, nueva } = armar();
    prisma.avisoEquipoEstado.createMany.mockReturnValue(new Promise(() => undefined) as never);
    const interceptor = nueva();
    expect(interceptor.esperaMaximaMs).toBeLessThanOrEqual(3_000);
    interceptor.esperaMaximaMs = 20;
    await expect(firstValueFrom(pedir(DEL_EQUIPO, CHROME_WINDOWS, interceptor))).resolves.toBe('la respuesta');
  });

  it('un error del pedido sale igual que siempre, y una respuesta de a partes llega entera y en orden', async () => {
    const { pedir, nueva } = armar();
    const error = new Error('no existe');
    await expect(lastValueFrom(pedir(DEL_EQUIPO, CHROME_WINDOWS, nueva(), throwError(() => error)))).rejects.toBe(error);
    await expect(lastValueFrom(pedir(DEL_EQUIPO, SAFARI_IPHONE, nueva(), of('uno', 'dos', 'tres') as never).pipe(toArray()))).resolves.toEqual(['uno', 'dos', 'tres']);
  });
});

// ─── Lo que se les contesta a las funciones de afuera ─────────────────────────

describe('/sistema', () => {
  function armar(o: { salio?: boolean } = {}) {
    const { avisos, equipo } = telefono();
    const prisma = {
      platformAdmin: {
        findMany: jest.fn().mockResolvedValue([
          { role: 'SUPERADMIN', dispositivos: [{ token: 'ExponentPushToken[uno]', plataforma: 'ios' }, { token: 'ExponentPushToken[dos]', plataforma: 'android' }] },
          { role: 'OPERATOR', dispositivos: [] },
        ]),
      },
      avisoEquipoEnviado: { findUnique: jest.fn().mockResolvedValue(o.salio === false ? null : { asunto: 'x' }), count: jest.fn().mockResolvedValue(0) },
    };
    return { controller: new SistemaController(prisma as never, equipo as never), prisma, avisos };
  }

  it('pide el secreto de los cron, no una sesión', () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, SistemaController)).toBe(true);
    expect(Reflect.getMetadata(GUARDS_METADATA, SistemaController)).toEqual([InternalCronSecretGuard]);
  });

  it('los teléfonos de quienes reciben «Fallas y seguridad», con sesiones vivas', async () => {
    const { controller, prisma } = armar();
    await expect(controller.telefonos()).resolves.toEqual({
      telefonos: [
        { token: 'ExponentPushToken[uno]', plataforma: 'ios', rol: 'SUPERADMIN' },
        { token: 'ExponentPushToken[dos]', plataforma: 'android', rol: 'SUPERADMIN' },
      ],
    });
    const { where, select } = prisma.platformAdmin.findMany.mock.calls[0][0];
    expect(where).toEqual({ isActive: true, role: { in: ['SUPERADMIN', 'OPERATOR'] }, avisosApagados: { none: { tipo: 'sistema' } } });
    expect(select.dispositivos.where.refreshToken.is).toMatchObject({ revokedAt: null, expiresAt: { gt: expect.any(Date) } });
    // Nombres y correos no salen de acá.
    expect(Object.keys(select)).toEqual(['role', 'dispositivos']);
  });

  it('manda el aviso del vigía y dice si salió', async () => {
    const dto = { evento: 'orbita_volvio' as const, titulo: 'Órbita volvió a funcionar', cuerpo: 'La API responde de nuevo.', unaVez: 'vigia:orbita_volvio:1' };
    const bien = armar();
    await expect(bien.controller.aviso(dto)).resolves.toEqual({ enviado: true });
    expect(bien.avisos).toEqual([{ ...dto, asunto: 'orbita' }]);
    await expect(armar({ salio: false }).controller.aviso(dto)).resolves.toEqual({ enviado: false });
  });

  it('el gasto', async () => {
    const { controller, avisos } = armar();
    await expect(controller.gasto({ costo: 20, presupuesto: 25, mes: '2027-01' })).resolves.toEqual({ ok: true });
    expect(avisos.map((a) => a.titulo)).toEqual(['El gasto del mes llegó al 80%']);
  });

  it('no acepta cualquier cosa', async () => {
    const errores = async (clase: new () => object, datos: object) => (await validate(plainToInstance(clase, datos))).map((e) => e.property).sort();
    const vigia = { evento: 'orbita_caida', titulo: 'x', cuerpo: 'y', unaVez: 'vigia:orbita_caida:1799999999999' };
    expect(await errores(AvisoDelVigiaDto, vigia)).toEqual([]);
    expect(await errores(AvisoDelVigiaDto, { ...vigia, evento: 'ingreso_nuevo', unaVez: 'gasto:2027-01:100', cuerpo: 'y'.repeat(300) })).toEqual(['cuerpo', 'evento', 'unaVez']);
    expect(await errores(GastoDelMesDto, { costo: 0, presupuesto: 25, mes: '2027-01' })).toEqual([]);
    expect(await errores(GastoDelMesDto, { costo: '20', presupuesto: 0, mes: '2027-13' })).toEqual(['costo', 'mes', 'presupuesto']);
  });
});
