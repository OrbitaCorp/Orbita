import 'reflect-metadata';
import { ExecutionContext, ForbiddenException, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard';
import { FILTRO_CARTERA } from '../cartera';
import {
  MAX_NEGOCIOS_POR_PEDIDO, MINUTOS_SIN_REPETIR, SELECT_PARA_ESCRIBIR,
  claveDeCorreo, completar, destinatarioDe, salio, variablesDeNegocio,
  type NegocioParaEscribir,
} from './a-negocios';
import { CorreoPlataformaController } from './correo.controller';
import { EnviarANegociosDto } from './correo.dto';
import { CorreoPlataformaService } from './correo.service';

// Escribirle a los negocios desde la cartera: a uno, a varios o a un grupo. Lo que no puede pasar: que un negocio vea a
// quién más se le escribió, que este camino sirva para escribirle a cualquiera, o que el mismo correo le llegue dos veces.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CASILLA = { id: id(900), email: 'paula@orbita.ejemplo.com', name: 'Paula Miño', jobTitle: 'Atención', phone: null, whatsapp: null, signatureImageUrl: null, signatureBanner: false };

const negocio = (n: number, extra: Partial<NegocioParaEscribir> = {}): NegocioParaEscribir => ({
  id: id(n),
  name: `Negocio ${n}`,
  subdomain: `negocio-${n}`,
  customDomains: [],
  members: [{ name: `Dueña Número${n}`, email: `duena${n}@ejemplo.com` }],
  businessConfig: { email: `hola${n}@ejemplo.com` },
  ...extra,
});

type Guardado = { businessId: string | null; subject: string; body: string; status: string; to: string };

function armar({ negocios = [negocio(1), negocio(2), negocio(3)], enviadosHoy = 0, falla = [] as string[], yaGuardados = [] as Guardado[] } = {}) {
  const salidas: { to: string; subject: string; cuerpo: string }[] = [];
  const guardados: Guardado[] = [...yaGuardados];
  const prisma = {
    platformMailSender: { findUnique: jest.fn().mockResolvedValue(CASILLA) },
    business: { findMany: jest.fn().mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) => negocios.filter((n) => where.id.in.includes(n.id))) },
    platformOutboundMail: {
      count: jest.fn().mockImplementation(async () => enviadosHoy + salidas.length),
      findMany: jest.fn().mockImplementation(async ({ where }: { where: { businessId: { in: string[] } } }) =>
        guardados.filter((g) => g.businessId && where.businessId.in.includes(g.businessId) && g.status !== 'FAILED')),
      create: jest.fn().mockImplementation(async ({ data }: { data: Guardado }) => { guardados.push(data); return { id: `m-${guardados.length}`, ...data }; }),
    },
    platformAdminLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const mail = {
    directoHtml: jest.fn((cuerpo: string) => `<p>${cuerpo}</p>`),
    sendDirecto: jest.fn().mockImplementation(async (e: { to: string; subject: string; cuerpo: string }) => {
      if (falla.includes(e.to)) return { status: 'FAILED', error: 'El dominio no está verificado' };
      salidas.push({ to: e.to, subject: e.subject, cuerpo: e.cuerpo });
      return { status: 'SENT' };
    }),
  };
  const svc = new CorreoPlataformaService(prisma as never, mail as never, {} as never);
  svc.pausaEntreEnviosMs = 0;
  return { svc, prisma, mail, salidas, guardados };
}

const pedido = (businessIds: string[], extra: Partial<EnviarANegociosDto> = {}): EnviarANegociosDto =>
  ({ senderId: CASILLA.id, businessIds, subject: 'Novedades para {negocio}', body: 'Hola {nombre}: tu tienda es {tienda}. Saludos, {remitente}.', ...extra });

describe('a quién se le escribe y con qué se completa', () => {
  it('va a la cuenta de su dueño/a; sin ella, al email de contacto de la tienda; sin ninguno, a nadie', () => {
    expect(destinatarioDe(negocio(1))).toBe('duena1@ejemplo.com');
    expect(destinatarioDe(negocio(1, { members: [] }))).toBe('hola1@ejemplo.com');
    expect(destinatarioDe(negocio(1, { members: [{ name: 'X', email: '  Duena@Ejemplo.com ' }] }))).toBe('duena@ejemplo.com');
    expect(destinatarioDe(negocio(1, { members: [], businessConfig: null }))).toBeNull();
    // Algo que no es una dirección (o son dos) no se usa: se prueba con la siguiente.
    expect(destinatarioDe(negocio(1, { members: [{ name: 'X', email: 'sin-arroba' }] }))).toBe('hola1@ejemplo.com');
    expect(destinatarioDe(negocio(1, { members: [{ name: 'X', email: 'a@ejemplo.com, b@ejemplo.com' }], businessConfig: { email: '' } }))).toBeNull();
  });

  it('el nombre de pila, el negocio, la dirección de su tienda y quién firma', () => {
    expect(variablesDeNegocio(negocio(1), CASILLA)).toEqual({ nombre: 'Dueña', negocio: 'Negocio 1', tienda: 'https://negocio-1.orbita.site', remitente: 'Paula' });
    // Con dominio propio activo, la tienda es esa. Sin el nombre de su dueño/a, se saluda al negocio.
    const conDominio = negocio(1, { customDomains: [{ domain: 'negociouno.ejemplo.com' }], members: [{ name: '', email: 'd@ejemplo.com' }] });
    expect(variablesDeNegocio(conDominio, CASILLA)).toMatchObject({ nombre: 'Negocio 1', tienda: 'https://negociouno.ejemplo.com' });
  });

  it('completa solo las variables conocidas, y una sola vez', () => {
    const v = { nombre: 'Lorena', negocio: 'Rama', tienda: 'https://rama.orbita.site', remitente: 'Paula' };
    expect(completar('Hola {nombre}, de {negocio}: {tienda}. {remitente}', v)).toBe('Hola Lorena, de Rama: https://rama.orbita.site. Paula');
    expect(completar('Sin nada que completar {precio} {Nombre}', v)).toBe('Sin nada que completar {precio} {Nombre}');
    // Un negocio con una llave en el nombre no hace que se complete otra cosa.
    expect(completar('Hola {negocio}', { ...v, negocio: '{tienda}' })).toBe('Hola {tienda}');
  });

  it('del negocio se lee lo justo, y la dueña o el dueño es quien muestra la cartera', () => {
    expect(Object.keys(SELECT_PARA_ESCRIBIR).sort()).toEqual(['businessConfig', 'customDomains', 'id', 'members', 'name', 'subdomain']);
    // El más antiguo con ese rol, sin los accesos de solo lectura: el mismo que arma la fila de la cartera.
    expect(SELECT_PARA_ESCRIBIR.members).toMatchObject({ where: { readOnly: false, role: { name: 'owner' } }, orderBy: { createdAt: 'asc' }, take: 1 });
    expect(Object.keys(SELECT_PARA_ESCRIBIR.members.select).sort()).toEqual(['email', 'name']);
    expect(SELECT_PARA_ESCRIBIR.businessConfig.select).toEqual({ email: true });
  });
});

describe('el envío', () => {
  it('cada negocio recibe su propio correo, con sus datos, y nunca van dos direcciones juntas', async () => {
    const { svc, salidas, prisma } = armar();
    const r = await svc.enviarANegocios('adm-1', pedido([id(1), id(2), id(3)]));
    expect(salidas).toEqual([
      { to: 'duena1@ejemplo.com', subject: 'Novedades para Negocio 1', cuerpo: 'Hola Dueña: tu tienda es https://negocio-1.orbita.site. Saludos, Paula.' },
      { to: 'duena2@ejemplo.com', subject: 'Novedades para Negocio 2', cuerpo: 'Hola Dueña: tu tienda es https://negocio-2.orbita.site. Saludos, Paula.' },
      { to: 'duena3@ejemplo.com', subject: 'Novedades para Negocio 3', cuerpo: 'Hola Dueña: tu tienda es https://negocio-3.orbita.site. Saludos, Paula.' },
    ]);
    for (const s of salidas) expect(s.to).not.toMatch(/[,;]/);
    expect(r).toMatchObject({ enviados: 3, simulated: false });
    expect(r.resultados).toEqual([
      { businessId: id(1), negocio: 'Negocio 1', to: 'duena1@ejemplo.com', estado: 'enviado', error: null },
      { businessId: id(2), negocio: 'Negocio 2', to: 'duena2@ejemplo.com', estado: 'enviado', error: null },
      { businessId: id(3), negocio: 'Negocio 3', to: 'duena3@ejemplo.com', estado: 'enviado', error: null },
    ]);
    // Cada uno queda en Enviados con el negocio al que fue, y en Actividad.
    expect(prisma.platformOutboundMail.create.mock.calls.map(([a]) => [a.data.to, a.data.businessId, a.data.adminId, a.data.fromEmail])).toEqual([
      ['duena1@ejemplo.com', id(1), 'adm-1', CASILLA.email],
      ['duena2@ejemplo.com', id(2), 'adm-1', CASILLA.email],
      ['duena3@ejemplo.com', id(3), 'adm-1', CASILLA.email],
    ]);
    expect(prisma.platformAdminLog.create).toHaveBeenCalledTimes(3);
  });

  it('solo entran los negocios de la cartera: los de prueba, la demo, los borrados y los ids inventados no reciben nada', async () => {
    const { svc, prisma, salidas } = armar();
    const r = await svc.enviarANegocios('adm-1', pedido([id(2), id(77), id(1)]));
    expect(prisma.business.findMany.mock.calls[0][0].where).toEqual({ ...FILTRO_CARTERA, id: { in: [id(2), id(77), id(1)] } });
    expect(prisma.business.findMany.mock.calls[0][0].select).toBe(SELECT_PARA_ESCRIBIR);
    // Vuelve uno por cada negocio pedido, en el orden en que se pidieron.
    expect(salidas.map((s) => s.to)).toEqual(['duena2@ejemplo.com', 'duena1@ejemplo.com']);
    expect(r.resultados.map((x) => [x.businessId, x.estado])).toEqual([[id(2), 'enviado'], [id(77), 'no_esta'], [id(1), 'enviado']]);
    expect(r.resultados[1]).toEqual({ businessId: id(77), negocio: null, to: null, estado: 'no_esta', error: 'Ya no está en la lista' });
    expect(r.enviados).toBe(2);
  });

  it('el que no tiene email queda dicho y no frena a los demás', async () => {
    const { svc, salidas } = armar({ negocios: [negocio(1), negocio(2, { members: [], businessConfig: null }), negocio(3)] });
    const r = await svc.enviarANegocios('adm-1', pedido([id(1), id(2), id(3)]));
    expect(salidas.map((s) => s.to)).toEqual(['duena1@ejemplo.com', 'duena3@ejemplo.com']);
    expect(r.resultados[1]).toEqual({ businessId: id(2), negocio: 'Negocio 2', to: null, estado: 'sin_email', error: 'No tiene un email cargado' });
    expect(r.enviados).toBe(2);
    // Un pedido donde ninguno tiene dirección no es un error: vuelve dicho, uno por uno.
    const nadie = armar({ negocios: [negocio(1, { members: [], businessConfig: null })] });
    await expect(nadie.svc.enviarANegocios('adm-1', pedido([id(1)]))).resolves.toMatchObject({ enviados: 0, resultados: [{ estado: 'sin_email' }] });
  });

  it('si el proveedor rechaza uno, los demás salen igual y el resultado dice cuál y por qué', async () => {
    const { svc, salidas } = armar({ falla: ['duena2@ejemplo.com'] });
    const r = await svc.enviarANegocios('adm-1', pedido([id(1), id(2), id(3)]));
    expect(salidas.map((s) => s.to)).toEqual(['duena1@ejemplo.com', 'duena3@ejemplo.com']);
    expect(r.resultados[1]).toMatchObject({ estado: 'fallo', to: 'duena2@ejemplo.com', error: 'El dominio no está verificado' });
    expect(r.enviados).toBe(2);
  });

  it('el mismo correo no le llega dos veces: repetir el pedido no vuelve a mandar lo que ya salió', async () => {
    const { svc, salidas, prisma } = armar({ falla: ['duena2@ejemplo.com'] });
    await svc.enviarANegocios('adm-1', pedido([id(1), id(2), id(3)]));
    expect(salidas).toHaveLength(2);
    // Se repite entero (un doble clic, o la red se cortó y no se supo si había salido).
    const otra = await svc.enviarANegocios('adm-1', pedido([id(1), id(2), id(3)]));
    expect(salidas).toHaveLength(2);
    expect(otra.resultados.map((x) => x.estado)).toEqual(['repetido', 'fallo', 'repetido']);
    expect(otra.resultados[0].error).toBe('Ese mismo correo ya le salió hace unos minutos');
    // Los que ya lo tienen cuentan como hechos: no hay que volver a intentarlos.
    expect(otra.enviados).toBe(2);
    expect(otra.resultados.map(salio)).toEqual([true, false, true]);
    // Se miran solo los últimos minutos, de esos negocios, y lo que no salió no cuenta como mandado.
    const { where } = prisma.platformOutboundMail.findMany.mock.calls[0][0];
    expect(where).toMatchObject({ businessId: { in: [id(1), id(2), id(3)] }, status: { not: 'FAILED' } });
    expect(Date.now() - (where.createdAt.gte as Date).getTime()).toBeGreaterThanOrEqual(MINUTOS_SIN_REPETIR * 60 * 1000 - 5);
    expect(Date.now() - (where.createdAt.gte as Date).getTime()).toBeLessThan(MINUTOS_SIN_REPETIR * 60 * 1000 + 5000);
  });

  it('otro mensaje, u otro asunto, al mismo negocio sí sale', async () => {
    const { svc, salidas } = armar();
    await svc.enviarANegocios('adm-1', pedido([id(1)]));
    await svc.enviarANegocios('adm-1', pedido([id(1)], { body: 'Hola {nombre}: otra cosa distinta.' }));
    await svc.enviarANegocios('adm-1', pedido([id(1)], { subject: 'Otro asunto' }));
    expect(salidas).toHaveLength(3);
    // El asunto se guarda sin espacios a los costados: con ellos sigue siendo el mismo correo.
    expect(claveDeCorreo(id(1), '  Hola ', 'x')).toBe(claveDeCorreo(id(1), 'Hola', 'x'));
    expect(claveDeCorreo(id(1), 'Hola', 'x')).not.toBe(claveDeCorreo(id(2), 'Hola', 'x'));
  });

  it('al llegar al tope del día salen los que entran y los demás quedan dichos, sin error', async () => {
    const { svc, salidas } = armar({ enviadosHoy: 98 });
    const r = await svc.enviarANegocios('adm-1', pedido([id(1), id(2), id(3)]));
    expect(salidas.map((s) => s.to)).toEqual(['duena1@ejemplo.com', 'duena2@ejemplo.com']);
    expect(r.resultados.map((x) => x.estado)).toEqual(['enviado', 'enviado', 'tope']);
    expect(r.resultados[2].error).toBe('Se llegó al tope de 100 correos en 24 horas');
    // Con el día lleno no sale ninguno.
    const lleno = armar({ enviadosHoy: 100 });
    await expect(lleno.svc.enviarANegocios('adm-1', pedido([id(1), id(2)]))).resolves.toMatchObject({ enviados: 0, resultados: [{ estado: 'tope' }, { estado: 'tope' }] });
    expect(lleno.salidas).toEqual([]);
    // Uno que no tiene email no gasta lugar.
    const conUnoSinEmail = armar({ enviadosHoy: 98, negocios: [negocio(1), negocio(2, { members: [], businessConfig: null }), negocio(3)] });
    const s = await conUnoSinEmail.svc.enviarANegocios('adm-1', pedido([id(1), id(2), id(3)]));
    expect(s.resultados.map((x) => x.estado)).toEqual(['enviado', 'sin_email', 'enviado']);
  });

  it('si otra persona gasta el lugar que quedaba mientras salen, los que faltan vuelven como tope', async () => {
    const { svc, prisma, salidas } = armar();
    // Al empezar hay lugar; cuando va a salir el segundo, el día ya se llenó.
    prisma.platformOutboundMail.count.mockResolvedValueOnce(90).mockResolvedValueOnce(90).mockResolvedValue(100);
    const r = await svc.enviarANegocios('adm-1', pedido([id(1), id(2), id(3)]));
    expect(salidas.map((s) => s.to)).toEqual(['duena1@ejemplo.com']);
    expect(r.resultados.map((x) => x.estado)).toEqual(['enviado', 'tope', 'tope']);
  });

  it('cuántos correos quedan hoy', async () => {
    await expect(armar({ enviadosHoy: 37 }).svc.cupo()).resolves.toEqual({ tope: 100, quedan: 63 });
    await expect(armar({ enviadosHoy: 140 }).svc.cupo()).resolves.toEqual({ tope: 100, quedan: 0 });
  });

  it('en un entorno sin proveedor de correo queda dicho que fue simulado', async () => {
    const { svc, mail } = armar();
    mail.sendDirecto.mockResolvedValue({ status: 'SIMULATED' });
    const r = await svc.enviarANegocios('adm-1', pedido([id(1)]));
    expect(r).toMatchObject({ enviados: 1, simulated: true });
    expect(r.resultados[0].estado).toBe('simulado');
  });

  it('sin la casilla no sale nada', async () => {
    const { svc, prisma, salidas } = armar();
    prisma.platformMailSender.findUnique.mockResolvedValue(null);
    await expect(svc.enviarANegocios('adm-1', pedido([id(1)]))).rejects.toThrow(NotFoundException);
    expect(salidas).toEqual([]);
  });
});

describe('la vista previa', () => {
  it('muestra cómo le llega a ese negocio: su dirección, y el asunto y el mensaje completados', async () => {
    const { svc, mail } = armar();
    const r = await svc.vistaPreviaANegocio({ senderId: CASILLA.id, businessId: id(2), subject: 'Para {negocio}', body: 'Hola {nombre}' });
    expect(r).toEqual({ to: 'duena2@ejemplo.com', subject: 'Para Negocio 2', html: '<p>Hola Dueña</p>' });
    expect(mail.sendDirecto).not.toHaveBeenCalled();
  });

  it('de un negocio que no es de la cartera no muestra nada', async () => {
    const { svc } = armar();
    await expect(svc.vistaPreviaANegocio({ senderId: CASILLA.id, businessId: id(77), subject: '', body: '' })).rejects.toThrow(NotFoundException);
  });
});

describe('lo que acepta el pedido y quién puede hacerlo', () => {
  const errores = async (cuerpo: object) => (await validate(plainToInstance(EnviarANegociosDto, cuerpo))).map((e) => e.property);

  it('viajan ids de negocios: ni direcciones, ni repetidos, ni más de los que entran en un pedido', async () => {
    const base = { senderId: CASILLA.id, subject: 'Hola', body: 'Un mensaje de prueba.' };
    expect(await errores({ ...base, businessIds: [id(1), id(2)] })).toEqual([]);
    expect(await errores({ ...base, businessIds: [] })).toEqual(['businessIds']);
    expect(await errores({ ...base, businessIds: ['duena1@ejemplo.com'] })).toEqual(['businessIds']);
    expect(await errores({ ...base, businessIds: [id(1), id(1)] })).toEqual(['businessIds']);
    expect(await errores({ ...base, businessIds: Array.from({ length: MAX_NEGOCIOS_POR_PEDIDO }, (_, i) => id(i + 1)) })).toEqual([]);
    expect(await errores({ ...base, businessIds: Array.from({ length: MAX_NEGOCIOS_POR_PEDIDO + 1 }, (_, i) => id(i + 1)) })).toEqual(['businessIds']);
    expect(await errores({ ...base, businessIds: [id(1)], subject: 'x', body: 'corto' })).toEqual(['subject', 'body']);
  });

  it('lo usan superadmin y marketing, como el correo suelto; el operador no', () => {
    const guard = new PlatformAdminGuard(new Reflector());
    const contexto = (rol: string, metodo: 'vistaPreviaANegocio' | 'enviarANegocios' | 'cupo') =>
      ({
        switchToHttp: () => ({ getRequest: () => ({ user: { type: 'platform_admin', adminId: 'a1', adminRole: rol } }) }),
        getHandler: () => CorreoPlataformaController.prototype[metodo],
        getClass: () => CorreoPlataformaController,
      }) as unknown as ExecutionContext;
    for (const metodo of ['vistaPreviaANegocio', 'enviarANegocios', 'cupo'] as const) {
      expect(guard.canActivate(contexto('SUPERADMIN', metodo))).toBe(true);
      expect(guard.canActivate(contexto('MARKETING', metodo))).toBe(true);
      expect(() => guard.canActivate(contexto('OPERATOR', metodo))).toThrow(ForbiddenException);
    }
  });

  it('el controlador le pasa al servicio quién lo manda, sacado de la sesión', async () => {
    const servicio = { enviarANegocios: jest.fn().mockResolvedValue({}), vistaPreviaANegocio: jest.fn().mockResolvedValue({}) };
    const controlador = new CorreoPlataformaController(servicio as never);
    const dto = pedido([id(1)]);
    await controlador.enviarANegocios({ user: { type: 'platform_admin', adminId: 'adm-9', adminRole: 'MARKETING' } } as never, dto);
    expect(servicio.enviarANegocios).toHaveBeenCalledWith('adm-9', dto);
  });

  it('el tope del día sigue siendo un error para quien manda un correo suelto', async () => {
    const { svc } = armar({ enviadosHoy: 100 });
    const error = await svc.enviar('adm-1', { senderId: CASILLA.id, to: 'alguien@ejemplo.com', subject: 'Hola', body: 'Un mensaje de prueba.' }).catch((e) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });
});
