// El formulario de WhatsApp para sacar un turno (whatsapp/flows/): el cifrado que pide Meta, el token firmado, las
// pantallas que arma el endpoint y el turno que saca al confirmar, y la respuesta que llega al chat al cerrarlo.
import { constants, createCipheriv, createDecipheriv, generateKeyPairSync, publicEncrypt, randomBytes, type KeyObject } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { cifrarRespuesta, descifrar, firmarToken, leerClavePrivada, leerToken, type PedidoCifrado } from '../../src/whatsapp/flows/cifrado';
import { flowDeReserva, FLOW_CON_ERROR, FLOW_PUBLICADO, NOMBRE_FLOW_RESERVA } from '../../src/whatsapp/flows/flow-reserva';
import { WhatsappFlowsService } from '../../src/whatsapp/flows/whatsapp-flows.service';
import { opcionDelMensaje, type WaMessage } from '../../src/whatsapp/whatsapp.service';
const opcion = (m: Partial<WaMessage>) => opcionDelMensaje({ id: 'wamid.1', from: '5491122334455', ...m } as WaMessage);
import { ReservasService } from '../../src/reservas/reservas.service';
import { instante } from '../../src/reservas/dominio/tiempo';

const AHORA = instante('2026-12-03', 15 * 60);
const WA = '5491122334455';
const S1 = '11111111-1111-4111-8111-111111111111';
const A1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const A2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const R1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SECRETO_APP = 'secreto-de-la-app';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

/** Lo que hace WhatsApp: cifra el pedido con nuestra clave pública y descifra la respuesta con el vector invertido. */
function comoWhatsapp(pedido: unknown, pub: KeyObject = publicKey) {
  const aes = randomBytes(16);
  const iv = randomBytes(16);
  const c = createCipheriv('aes-128-gcm', aes, iv);
  const datos = Buffer.concat([c.update(JSON.stringify(pedido), 'utf8'), c.final(), c.getAuthTag()]);
  const cuerpo: PedidoCifrado = {
    encrypted_flow_data: datos.toString('base64'),
    encrypted_aes_key: publicEncrypt({ key: pub, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, aes).toString('base64'),
    initial_vector: iv.toString('base64'),
  };
  const abrir = (respuesta: string) => {
    const b = Buffer.from(respuesta, 'base64');
    const d = createDecipheriv('aes-128-gcm', aes, Buffer.from(iv.map((x) => x ^ 0xff)));
    d.setAuthTag(b.subarray(-16));
    return JSON.parse(Buffer.concat([d.update(b.subarray(0, -16)), d.final()]).toString('utf8'));
  };
  return { cuerpo, abrir };
}

function armar(o: { agendas?: { id: string; nombre: string }[]; reservar?: jest.Mock; chat?: string; plantilla?: object | null; conClave?: boolean } = {}) {
  const servicios = [{ id: S1, nombre: 'Corte', duracionMinutos: 30, precio: 12000, recursoIds: [] }];
  const agendas = o.agendas ?? [{ id: A1, nombre: 'Martín' }];
  const prisma = {
    reservaServicio: {
      findMany: jest.fn().mockResolvedValue(servicios),
      findFirst: jest.fn(async ({ where }: { where: { id: string } }) => servicios.find((s) => s.id === where.id) ?? null),
    },
    reservaRecurso: {
      findMany: jest.fn().mockResolvedValue(agendas),
      findFirst: jest.fn(async ({ where }: { where: { id: string } }) => agendas.find((a) => a.id === where.id) ?? null),
    },
    reservaConfig: { findUnique: jest.fn().mockResolvedValue({ senaPorcentaje: 0, senaMonto: 0 }) },
    reserva: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    reservaHistorial: { findFirst: jest.fn(), create: jest.fn() },
    customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'Ana', lastName: 'Pérez' }) },
    business: { findFirst: jest.fn().mockResolvedValue({ subdomain: 'norte' }), findUnique: jest.fn().mockResolvedValue({ operatesPhysical: true, operatesOnline: false }) },
    whatsappBotConfig: { findUnique: jest.fn().mockResolvedValue({ enabled: true, modo: 'TODOS' }) },
    conversation: { findFirst: jest.fn().mockResolvedValue({ botEstado: o.chat ?? 'DEFAULT' }) },
    whatsappConnection: { findMany: jest.fn().mockResolvedValue([{ businessId: 'b1', wabaId: 'waba1' }]), findUnique: jest.fn() },
    whatsappPlantilla: {
      findUnique: jest.fn().mockResolvedValue(o.plantilla === undefined ? { estado: FLOW_PUBLICADO, metaId: 'flow1' } : o.plantilla),
      upsert: jest.fn().mockResolvedValue({}),
    },
  };
  const env: Record<string, string | undefined> = { WHATSAPP_APP_SECRET: SECRETO_APP, WHATSAPP_BOT_SIN_PACK: 'true', WHATSAPP_FLOWS_CLAVE_PRIVADA: o.conClave === false ? undefined : PEM };
  const config = { get: (k: string) => env[k] };
  const whatsapp = {
    cuentaConectada: jest.fn().mockResolvedValue('waba1'),
    registrarClavePublicaDeFlows: jest.fn().mockResolvedValue('waba1'),
    crearFlow: jest.fn().mockResolvedValue({ id: 'flow9', wabaId: 'waba1', errores: [] }),
  };
  const disponibilidad = {
    delDia: jest.fn(async (_b: string, q: { recursoId: string }) => ({ cerrado: false, franjas: (q.recursoId === A1 ? [540, 570] : [570, 600]).map((m) => ({ inicioMinutos: m, libres: 1 })) })),
    rango: jest.fn(async () => ({ dias: [{ fecha: '2026-12-03', libres: 0 }, { fecha: '2026-12-04', libres: 2 }] })),
  };
  const reservas = {
    reservar: o.reservar ?? jest.fn(async () => ({ id: R1, codigo: 'NUEVO1', estado: 'CONFIRMADA' })),
    politica: ReservasService.prototype.politica,
  };
  const s = new WhatsappFlowsService(prisma as never, config as never, whatsapp as never, disponibilidad as never, reservas as never);
  return { s, prisma, whatsapp, reservas };
}

const secretoDelToken = () => require('node:crypto').createHash('sha256').update(`orbita-flows|${SECRETO_APP}`).digest('hex') as string;
const TOKEN = () => firmarToken(secretoDelToken(), { b: 'b1', cv: 'cv1', c: 'c1', w: WA }, AHORA);

async function pedir(s: WhatsappFlowsService, pedido: Record<string, unknown>) {
  const w = comoWhatsapp({ version: '3.0', flow_token: TOKEN(), ...pedido });
  const r = await s.atender(w.cuerpo, AHORA);
  return { estado: r.estado, cuerpo: r.estado === 421 ? null : w.abrir(r.cuerpo) };
}

describe('el cifrado de los formularios', () => {
  it('descifra lo que manda WhatsApp y le contesta con el vector invertido', () => {
    const w = comoWhatsapp({ action: 'ping' });
    const { pedido, aes, iv } = descifrar(w.cuerpo, leerClavePrivada(PEM)!);
    expect(pedido).toEqual({ action: 'ping' });
    expect(w.abrir(cifrarRespuesta({ data: { status: 'active' } }, aes, iv))).toEqual({ data: { status: 'active' } });
  });

  it('la clave del secret se lee aunque venga con los saltos de línea escritos', () => {
    expect(leerClavePrivada(PEM.replace(/\n/g, '\\n'))).not.toBeNull();
    expect(leerClavePrivada('no es una clave')).toBeNull();
    expect(leerClavePrivada(undefined)).toBeNull();
  });

  it('el token vale firmado por nosotros y hasta 24 h; tocado o vencido, no', () => {
    const t = firmarToken('s', { b: 'b1', cv: 'cv1', c: 'c1', w: WA }, AHORA);
    expect(leerToken('s', t, AHORA)).toMatchObject({ b: 'b1', cv: 'cv1', c: 'c1', w: WA });
    expect(leerToken('otro', t, AHORA)).toBeNull();
    const [cuerpo, firma] = t.split('.');
    const otro = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(cuerpo, 'base64url').toString()), b: 'b2' })).toString('base64url');
    expect(leerToken('s', `${otro}.${firma}`, AHORA)).toBeNull();
    expect(leerToken('s', t, new Date(AHORA.getTime() + 25 * 3600_000))).toBeNull();
    expect(leerToken('s', 'basura', AHORA)).toBeNull();
  });
});

describe('el formulario de turnos', () => {
  it('es uno solo con las pantallas que llena el endpoint', () => {
    const f = flowDeReserva();
    expect(f.screens.map((p) => p.id)).toEqual(['SERVICIO', 'PROFESIONAL', 'DIA', 'HORA', 'CONFIRMAR']);
    expect(Object.keys(f.routing_model)).toEqual(f.screens.map((p) => p.id));
    // SUCCESS lo reserva WhatsApp para cerrar el formulario.
    expect(f.screens.some((p) => p.id === 'SUCCESS')).toBe(false);
  });

  it('responde la prueba de salud de Meta', async () => {
    const { s } = armar();
    expect(await pedir(s, { action: 'ping', flow_token: undefined })).toEqual({ estado: 200, cuerpo: { data: { status: 'active' } } });
  });

  it('sin poder descifrar (otra clave o sin clave) contesta 421, así WhatsApp vuelve a pedir la pública', async () => {
    const { s } = armar();
    const otra = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey;
    expect((await s.atender(comoWhatsapp({ action: 'ping' }, otra).cuerpo, AHORA)).estado).toBe(421);
    expect((await armar({ conClave: false }).s.atender(comoWhatsapp({ action: 'ping' }).cuerpo, AHORA)).estado).toBe(421);
  });

  it('servicio → día → hora → confirmar, y al confirmar saca el turno y cierra con su id', async () => {
    const { s, reservas } = armar();
    const inicio = await pedir(s, { action: 'INIT' });
    expect(inicio.cuerpo).toEqual({ screen: 'SERVICIO', data: { servicios: [{ id: S1, title: 'Corte', description: '30 min · $12.000' }] } });
    // Una sola persona: directo a los días con lugar.
    const dias = await pedir(s, { action: 'data_exchange', screen: 'SERVICIO', data: { paso: 'servicio', servicio: S1 } });
    expect(dias.cuerpo).toEqual({ screen: 'DIA', data: { servicio: S1, profesional: A1, dias: [{ id: '2026-12-04', title: 'Vie 04/12', description: '2 horarios libres' }] } });
    const horas = await pedir(s, { action: 'data_exchange', screen: 'DIA', data: { paso: 'dia', servicio: S1, profesional: A1, dia: '2026-12-04' } });
    expect(horas.cuerpo.screen).toBe('HORA');
    expect(horas.cuerpo.data.horas).toEqual([{ id: '540', title: '09:00' }, { id: '570', title: '09:30' }]);
    const conf = await pedir(s, { action: 'data_exchange', screen: 'HORA', data: { paso: 'hora', servicio: S1, profesional: A1, dia: '2026-12-04', hora: '570' } });
    expect(conf.cuerpo).toEqual({
      screen: 'CONFIRMAR',
      data: { servicio: S1, profesional: A1, dia: '2026-12-04', hora: '570', resumen: 'Corte con Martín, viernes 4 de diciembre a las 09:30. Sale $12.000.', nombre: 'Ana Pérez' },
    });
    const token = TOKEN();
    const w = comoWhatsapp({ version: '3.0', flow_token: token, action: 'data_exchange', screen: 'CONFIRMAR', data: { ...conf.cuerpo.data, paso: 'confirmar', nombre: '  Ana   Pérez ' } });
    const fin = w.abrir((await s.atender(w.cuerpo, AHORA)).cuerpo);
    expect(fin).toEqual({ screen: 'SUCCESS', data: { extension_message_response: { params: { flow_token: token, reserva: R1 } } } });
    expect(reservas.reservar).toHaveBeenCalledWith(
      'b1',
      { modulo: 'TURNOS', recursoId: A1, servicioId: S1, fecha: '2026-12-04', inicioMinutos: 570, datos: { canal: 'whatsapp', waId: WA } },
      expect.stringMatching(/^waf:/),
      { nombre: 'Ana Pérez', telefono: `+${WA}` },
      undefined,
      'c1',
      AHORA,
    );
  });

  it('con varias personas pregunta con quién, y "con quien sea" muestra de quién es cada horario', async () => {
    const { s } = armar({ agendas: [{ id: A1, nombre: 'Martín' }, { id: A2, nombre: 'Lucía' }] });
    const quien = await pedir(s, { action: 'data_exchange', screen: 'SERVICIO', data: { paso: 'servicio', servicio: S1 } });
    expect(quien.cuerpo.screen).toBe('PROFESIONAL');
    expect(quien.cuerpo.data.profesionales.map((p: { id: string }) => p.id)).toEqual(['*', A1, A2]);
    const horas = await pedir(s, { action: 'data_exchange', screen: 'DIA', data: { paso: 'dia', servicio: S1, profesional: '*', dia: '2026-12-04' } });
    expect(horas.cuerpo.data.horas).toEqual([
      { id: '540', title: '09:00', description: 'Con Martín' },
      { id: '570', title: '09:30', description: 'Con Martín' },
      { id: '600', title: '10:00', description: 'Con Lucía' },
    ]);
  });

  it('un horario que se ocupó vuelve a la lista con un aviso; el motor que no deja reservar, en la misma pantalla', async () => {
    const { s } = armar({ reservar: jest.fn().mockRejectedValue(new ConflictException('Ese horario ya no está disponible.')) });
    const ocupado = await pedir(s, { action: 'data_exchange', screen: 'HORA', data: { paso: 'hora', servicio: S1, profesional: A1, dia: '2026-12-04', hora: '615' } });
    expect(ocupado.cuerpo).toMatchObject({ screen: 'HORA', data: { error_message: 'Ese horario se acaba de ocupar. Elegí otro.' } });
    const rechazo = await pedir(s, { action: 'data_exchange', screen: 'CONFIRMAR', data: { paso: 'confirmar', servicio: S1, profesional: A1, dia: '2026-12-04', hora: '570', resumen: 'x', nombre: 'Ana' } });
    expect(rechazo.cuerpo).toMatchObject({ screen: 'CONFIRMAR', data: { error_message: 'Ese horario ya no está disponible.', nombre: 'Ana' } });
  });

  it('pide el nombre antes de reservar', async () => {
    const { s, reservas } = armar();
    const r = await pedir(s, { action: 'data_exchange', screen: 'CONFIRMAR', data: { paso: 'confirmar', servicio: S1, profesional: A1, dia: '2026-12-04', hora: '570', resumen: 'x', nombre: ' ' } });
    expect(r.cuerpo).toMatchObject({ screen: 'CONFIRMAR', data: { error_message: 'Escribí tu nombre y apellido.' } });
    expect(reservas.reservar).not.toHaveBeenCalled();
  });

  it('un token ajeno, vencido o de un chat que atiende una persona no saca turnos (427)', async () => {
    const { s, reservas } = armar();
    const ajeno = comoWhatsapp({ version: '3.0', action: 'INIT', flow_token: firmarToken('otro', { b: 'b1', cv: 'cv1', c: 'c1', w: WA }, AHORA) });
    expect((await s.atender(ajeno.cuerpo, AHORA)).estado).toBe(427);
    expect((await s.atender(comoWhatsapp({ version: '3.0', action: 'INIT', flow_token: TOKEN() }).cuerpo, new Date(AHORA.getTime() + 25 * 3600_000))).estado).toBe(427);
    expect((await pedir(armar({ chat: 'OFF' }).s, { action: 'INIT' })).estado).toBe(427);
    expect(reservas.reservar).not.toHaveBeenCalled();
  });

  it('el aviso de error de WhatsApp se acusa y listo', async () => {
    const { s } = armar();
    expect((await pedir(s, { action: 'data_exchange', screen: 'HORA', data: { error: 'INVALID_SCREEN', error_message: 'x' } })).cuerpo).toEqual({ data: { acknowledged: true } });
  });
});

describe('el mensaje que abre el formulario', () => {
  it('va con el formulario publicado en la cuenta del negocio y un token firmado de ese chat', async () => {
    const { s } = armar();
    const m = await s.mensajeDeReserva({ businessId: 'b1', conversationId: 'cv1', customerId: 'c1', waId: WA }, AHORA);
    const p = (m!.interactivo as { action: { parameters: Record<string, string> } }).action.parameters;
    expect(p).toMatchObject({ flow_id: 'flow1', flow_cta: 'Sacar turno', flow_action: 'data_exchange', flow_message_version: '3' });
    expect(leerToken(secretoDelToken(), p.flow_token, AHORA)).toMatchObject({ b: 'b1', cv: 'cv1', c: 'c1', w: WA });
  });

  it('sin formulario publicado o sin la clave, no hay mensaje (van las listas)', async () => {
    expect(await armar({ plantilla: { estado: FLOW_CON_ERROR, metaId: null } }).s.mensajeDeReserva({ businessId: 'b1', conversationId: 'cv1', customerId: 'c1', waId: WA })).toBeNull();
    expect(await armar({ plantilla: null }).s.mensajeDeReserva({ businessId: 'b1', conversationId: 'cv1', customerId: 'c1', waId: WA })).toBeNull();
    expect(await armar({ conClave: false }).s.mensajeDeReserva({ businessId: 'b1', conversationId: 'cv1', customerId: 'c1', waId: WA })).toBeNull();
  });
});

describe('crear el formulario en cada cuenta', () => {
  it('registra la clave pública, lo publica con el endpoint y lo anota', async () => {
    const { s, whatsapp, prisma } = armar({ plantilla: null });
    expect(await s.asegurarFlows(AHORA)).toEqual({ creados: 1, fallidos: 0 });
    expect(whatsapp.registrarClavePublicaDeFlows).toHaveBeenCalledWith('b1', expect.stringContaining('BEGIN PUBLIC KEY'));
    expect(whatsapp.crearFlow).toHaveBeenCalledWith('b1', expect.objectContaining({ name: NOMBRE_FLOW_RESERVA, categories: ['APPOINTMENT_BOOKING'], endpoint_uri: 'https://api.orbita.site/api/v1/webhooks/whatsapp/flows' }));
    expect(prisma.whatsappPlantilla.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: expect.objectContaining({ estado: FLOW_PUBLICADO, metaId: 'flow9' }) }));
  });

  it('si Meta no lo publica queda con error y se reintenta al día siguiente; publicado, no se vuelve a crear', async () => {
    const fallo = armar({ plantilla: null });
    fallo.whatsapp.crearFlow.mockResolvedValue({ id: 'flow9', wabaId: 'waba1', errores: ['Falta la clave pública'] });
    expect(await fallo.s.asegurarFlows(AHORA)).toEqual({ creados: 0, fallidos: 1 });
    expect(fallo.prisma.whatsappPlantilla.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: expect.objectContaining({ estado: FLOW_CON_ERROR, motivo: 'Falta la clave pública' }) }));

    const reciente = armar({ plantilla: { estado: FLOW_CON_ERROR, revisadaEn: new Date(AHORA.getTime() - 3600_000) } });
    expect(await reciente.s.asegurarFlows(AHORA)).toEqual({ creados: 0, fallidos: 0 });
    const publicado = armar();
    await publicado.s.asegurarFlows(AHORA);
    expect(publicado.whatsapp.crearFlow).not.toHaveBeenCalled();
  });

  it('sin la clave privada no crea nada', async () => {
    const { s, whatsapp } = armar({ plantilla: null, conClave: false });
    expect(await s.asegurarFlows(AHORA)).toEqual({ creados: 0, fallidos: 0 });
    expect(whatsapp.crearFlow).not.toHaveBeenCalled();
  });
});

describe('la respuesta del formulario en el chat', () => {
  it('se atiende como la opción del turno recién sacado; los toques de la plantilla, como sus botones', async () => {
    expect(opcion({ type: 'interactive', interactive: { type: 'nfm_reply', nfm_reply: { name: 'flow', response_json: JSON.stringify({ flow_token: 'x', reserva: R1 }) } } })).toBe(`t:flow:${R1}`);
    expect(opcion({ type: 'interactive', interactive: { type: 'nfm_reply', nfm_reply: { response_json: 'no es json' } } })).toBeUndefined();
    expect(opcion({ type: 'button', button: { text: 'Confirmo', payload: `t:a:${R1}` } })).toBe(`t:a:${R1}`);
    expect(opcion({ type: 'button', button: { text: 'Sí', payload: 'otra-cosa' } })).toBeUndefined();
    expect(opcion({ type: 'interactive', interactive: { list_reply: { id: 't:s:1' } } })).toBe('t:s:1');
  });
});
