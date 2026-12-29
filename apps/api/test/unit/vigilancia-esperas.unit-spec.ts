// A quién le estamos debiendo una respuesta y cuándo se le avisa al equipo: los avisos 14, 15 y 16
// (src/notificaciones-app/vigilancia/esperas.ts).
import type { Charla, MensajeDeLaCharla } from '../../src/marketing/whatsapp-ventas/aviso-al-telefono';
import { MOTIVO_ESCRIBIO_EL_EQUIPO, MOTIVO_PAUSA_MANUAL, MOTIVO_PIDIO_PERSONA } from '../../src/marketing/motivos-de-charla';
import { avisoDeCharla, avisoDeConsulta, esperaDe, type ConsultaAbierta } from '../../src/notificaciones-app/vigilancia/esperas';
import { duracion, enLista, plata } from '../../src/notificaciones-app/vigilancia/textos';

const MINUTO = 60_000;
const HORA = 60;
const AHORA = new Date('2026-12-28T15:00:00Z');
const hace = (minutos: number) => new Date(AHORA.getTime() - minutos * MINUTO);
/** Se empezó a controlar hace una semana: nada es de antes. */
const HACE_MUCHO = hace(7 * 24 * HORA);

let n = 0;
const mensaje = (quien: 'cliente' | 'orbi' | 'equipo', minutos: number, text = '¿Hacen envíos a Posadas?', id = `m-${++n}`): MensajeDeLaCharla => ({
  id, sender: quien === 'cliente' ? 'CUSTOMER' : 'STORE', viaOrbi: quien === 'orbi', text, createdAt: hace(minutos),
});
const charla = (mensajes: MensajeDeLaCharla[], over: Partial<Charla> = {}): Charla => ({
  id: 'c-1', canal: 'WhatsApp', nombre: 'Carla', botEstado: 'PAUSADO', botMotivo: MOTIVO_ESCRIBIO_EL_EQUIPO, botCambiadoAt: hace(3 * 24 * HORA), mensajes, ...over,
});
/** Como la deja WhatsappVentasService.derivar: la persona escribe, Orbi le dice que la pasa y recién ahí queda en manos del equipo. */
const pasada = (minutos: number, siguen: MensajeDeLaCharla[] = [], over: Partial<Charla> = {}) =>
  charla([mensaje('cliente', minutos, '¿Hacen envíos a Posadas?', 'm-pedido'), mensaje('orbi', minutos - 0.2, 'Le paso tu mensaje al equipo.'), ...siguen], {
    botEstado: 'DERIVADO', botMotivo: MOTIVO_PIDIO_PERSONA, botCambiadoAt: hace(minutos - 0.3), ...over,
  });
const aviso = (c: Charla, desde = HACE_MUCHO) => avisoDeCharla(c, AHORA, desde);

describe('14. alguien espera una respuesta nuestra', () => {
  it('a los 30 minutos y otra vez a las 2 horas, con una clave distinta', () => {
    expect(aviso(pasada(29))).toBeNull();
    expect(aviso(pasada(31))).toEqual({
      evento: 'espera_respuesta',
      titulo: 'Carla espera respuesta hace 30 minutos',
      cuerpo: 'Nadie tomó la conversación de WhatsApp.',
      asunto: 'wa:c-1',
      en: { canal: 'whatsapp', charla: 'c-1' },
      unaVez: 'espera-30:c-1:m-pedido',
    });
    // En las corridas que siguen es la misma clave: no vuelve a salir.
    expect(aviso(pasada(115))?.unaVez).toBe('espera-30:c-1:m-pedido');
    expect(aviso(pasada(121))).toMatchObject({
      titulo: 'Carla espera respuesta hace 2 horas', cuerpo: 'Todavía nadie tomó la conversación de WhatsApp.', unaVez: 'espera-120:c-1:m-pedido',
    });
  });

  it('si alguien contestó no sale nada, y lo que dice Orbi al pasarla no es una respuesta', () => {
    expect(aviso(pasada(40, [mensaje('equipo', 35, 'Hola, ¿cómo estás?')]))).toBeNull();
    expect(aviso(pasada(40, [mensaje('orbi', 38, '¡Gracias! Ya lo ve el equipo.')]))?.evento).toBe('espera_respuesta');
  });

  it('una charla que ya tenía el equipo dice que nadie le contestó', () => {
    const c = charla([mensaje('equipo', 300, 'Te la dejo lista mañana.'), mensaje('cliente', 45, '¿Y cuánto sale?', 'm-2')]);
    expect(aviso(c)).toMatchObject({ titulo: 'Carla espera respuesta hace 45 minutos', cuerpo: 'Nadie le respondió por WhatsApp.', unaVez: 'espera-30:c-1:m-2' });
    const vieja = charla([mensaje('equipo', 300), mensaje('cliente', 125)]);
    expect(aviso(vieja)?.cuerpo).toBe('Todavía nadie le respondió por WhatsApp.');
  });

  it('lo que Orbi ya había contestado antes de que alguien la tomara no se debe', () => {
    const c = charla([mensaje('cliente', 60), mensaje('orbi', 59, 'Sí, a todo el país.')], { botEstado: 'OFF', botMotivo: null, botCambiadoAt: hace(50) });
    expect(aviso(c)).toBeNull();
    const pausada = charla([mensaje('cliente', 60), mensaje('orbi', 59), mensaje('cliente', 40, '¿Y a Encarnación?')], { botMotivo: MOTIVO_PAUSA_MANUAL, botCambiadoAt: hace(50) });
    expect(aviso(pausada)).toMatchObject({ titulo: 'Carla espera respuesta hace 40 minutos', cuerpo: 'Nadie tomó la conversación de WhatsApp.' });
  });

  it.each(['[Sticker]', 'Gracias!', 'Muchas gracias', 'Dale, perfecto', '👍', 'No, gracias', 'Chau'])('«%s» no espera nada', (texto) => {
    expect(aviso(charla([mensaje('equipo', 60, 'Ya quedó lista.'), mensaje('cliente', 40, texto)]))).toBeNull();
  });

  it('un «dale» o un «no» sí importan si contestan algo que le preguntamos', () => {
    for (const texto of ['Dale', 'No']) {
      expect(aviso(charla([mensaje('equipo', 60, '¿Querés que te la arme hoy?'), mensaje('cliente', 40, texto)]))?.evento).toBe('espera_respuesta');
    }
    expect(aviso(charla([mensaje('equipo', 60, '¿Querés que te la arme hoy?'), mensaje('cliente', 40, 'No, gracias')]))).toBeNull();
  });

  it('volver a escribir después de un rato largo avisa de nuevo, y cuenta desde el primer mensaje', () => {
    const c = charla([mensaje('equipo', 1000), mensaje('cliente', 8 * HORA, '¿Hola?', 'm-a'), mensaje('cliente', 35, '¿Siguen ahí?', 'm-b')]);
    expect(aviso(c)).toMatchObject({ titulo: 'Carla espera respuesta hace 8 horas', unaVez: 'espera-30:c-1:m-b' });
    // Seguir escribiendo en el momento es la misma espera.
    const seguido = charla([mensaje('equipo', 1000), mensaje('cliente', 50, '¿Hola?', 'm-a'), mensaje('cliente', 35, '¿Siguen ahí?', 'm-b')]);
    expect(aviso(seguido)?.unaVez).toBe('espera-30:c-1:m-a');
  });

  it('por Instagram abre esa bandeja, y sin un nombre de verdad dice «Alguien»', () => {
    const c = pasada(31, [], { id: 'c-9', canal: 'Instagram', nombre: 'Instagram 0123' });
    expect(aviso(c)).toMatchObject({
      titulo: 'Alguien espera respuesta hace 30 minutos', cuerpo: 'Nadie tomó la conversación de Instagram.', asunto: 'ig:c-9', en: { canal: 'instagram', charla: 'c-9' },
    });
  });

  it('nunca muestra lo que escribió', () => {
    for (const c of [pasada(31), pasada(121), pasada(22.5 * HORA)]) expect(JSON.stringify(aviso(c))).not.toContain('Posadas');
  });

  it('en la primera corrida no salen las que ya venían esperando; las que cumplen después, sí', () => {
    // Esperaba hace 40 minutos y se publicó hace 5: los 30 ya habían pasado.
    expect(aviso(pasada(40), hace(5))).toBeNull();
    // Los 30 pasaron con esto andando.
    expect(aviso(pasada(33), hace(5))?.unaVez).toBe('espera-30:c-1:m-pedido');
    // Y las 2 horas de una vieja también.
    expect(aviso(pasada(121), hace(5))?.unaVez).toBe('espera-120:c-1:m-pedido');
    expect(aviso(pasada(300), hace(5))).toBeNull();
  });

  it('pasado un día ya no es un aviso a tiempo', () => {
    expect(aviso(pasada(25 * HORA, [], { canal: 'Instagram' }))).toBeNull();
  });

  it('sin ningún mensaje de la persona no hay espera', () => {
    expect(esperaDe(charla([mensaje('equipo', 5)]))).toBeNull();
    expect(esperaDe(charla([]))).toBeNull();
  });
});

describe('16. se están por cumplir las 24 horas de WhatsApp', () => {
  it.each([
    [22 * HORA + 3, 'Quedan 2 horas para responderle a Carla'],
    [22 * HORA + 30, 'Queda 1 hora para responderle a Carla'],
    [23 * HORA, 'Queda 1 hora para responderle a Carla'],
    [23 * HORA + 20, 'Quedan 40 minutos para responderle a Carla'],
  ])('%i minutos después del último mensaje', (minutos, titulo) => {
    expect(aviso(pasada(minutos))).toEqual({
      evento: 'whatsapp_por_vencer',
      titulo,
      cuerpo: 'Pasado ese plazo, WhatsApp solo permite escribirle con una plantilla.',
      asunto: 'wa:c-1',
      en: { canal: 'whatsapp', charla: 'c-1' },
      unaVez: 'por-vencer:c-1:m-pedido',
    });
  });

  it('las 24 horas se cuentan desde lo último que mandó, aunque sea un sticker', () => {
    const c = charla([mensaje('cliente', 22 * HORA + 5, '¿Cuánto sale?', 'm-a'), mensaje('cliente', 21 * HORA, '[Sticker]', 'm-b')]);
    expect(aviso(c)?.evento).toBe('espera_respuesta');
  });

  it('no sale si ya contestamos, si ya no da el tiempo, si venció ni en Instagram', () => {
    expect(aviso(pasada(22 * HORA + 5, [mensaje('equipo', 60)]))).toBeNull();
    expect(aviso(pasada(23 * HORA + 55))).toBeNull();
    expect(aviso(pasada(25 * HORA))).toBeNull();
    expect(aviso(pasada(22 * HORA + 5, [], { canal: 'Instagram' }))?.evento).toBe('espera_respuesta');
  });

  it('en la primera corrida no salen las que ya estaban por vencer', () => {
    expect(aviso(pasada(22 * HORA + 40), hace(5))).toBeNull();
    expect(aviso(pasada(22 * HORA + 3), hace(5))?.evento).toBe('whatsapp_por_vencer');
  });
});

describe('15. una consulta de soporte sin responder', () => {
  const consulta = (mensajes: [id: string, author: 'MEMBER' | 'ADMIN', minutos: number][], over: Partial<ConsultaAbierta> = {}): ConsultaAbierta => ({
    number: 42, quien: 'Tienda Sol', mensajes: mensajes.map(([id, author, minutos]) => ({ id, author, createdAt: hace(minutos) })), ...over,
  });
  const avisoDe = (c: ConsultaAbierta, desde = HACE_MUCHO) => avisoDeConsulta(c, AHORA, desde);

  it('sale a las 4 horas, una vez', () => {
    expect(avisoDe(consulta([['s-1', 'MEMBER', 239]]))).toBeNull();
    expect(avisoDe(consulta([['s-1', 'MEMBER', 242]]))).toEqual({
      evento: 'soporte_sin_responder',
      titulo: 'Consulta #42 sin responder',
      cuerpo: 'Tienda Sol espera respuesta hace 4 horas.',
      asunto: 'soporte:42',
      en: { consulta: 42 },
      unaVez: 'soporte-espera:42:s-1',
    });
    expect(avisoDe(consulta([['s-1', 'MEMBER', 10 * HORA]]))?.unaVez).toBe('soporte-espera:42:s-1');
  });

  it('si ya le respondimos no sale, y si vuelve a escribir cuenta desde ahí', () => {
    expect(avisoDe(consulta([['s-1', 'MEMBER', 600], ['s-2', 'ADMIN', 500]]))).toBeNull();
    expect(avisoDe(consulta([['s-1', 'MEMBER', 600], ['s-2', 'ADMIN', 500], ['s-3', 'MEMBER', 60]]))).toBeNull();
    // El orden en que vengan de la base no importa.
    expect(avisoDe(consulta([['s-4', 'MEMBER', 245], ['s-3', 'MEMBER', 300], ['s-2', 'ADMIN', 500], ['s-1', 'MEMBER', 600]]))).toMatchObject({
      cuerpo: 'Tienda Sol espera respuesta hace 5 horas.', unaVez: 'soporte-espera:42:s-3',
    });
  });

  it('sin nombre también se entiende', () => {
    expect(avisoDe(consulta([['s-1', 'MEMBER', 242]], { quien: null }))?.cuerpo).toBe('Quien escribió espera respuesta hace 4 horas.');
  });

  it('lo viejo no avisa: ni en la primera corrida ni pasado un día', () => {
    expect(avisoDe(consulta([['s-1', 'MEMBER', 300]]), hace(5))).toBeNull();
    expect(avisoDe(consulta([['s-1', 'MEMBER', 242]]), hace(5))?.evento).toBe('soporte_sin_responder');
    expect(avisoDe(consulta([['s-1', 'MEMBER', 29 * HORA]]))).toBeNull();
    expect(avisoDe(consulta([]))).toBeNull();
  });
});

describe('cómo se dicen los números', () => {
  it('cuánto pasó, para abajo', () => {
    const dichos: [number, string][] = [[34, '30 minutos'], [59, '55 minutos'], [60, '1 hora'], [119, '1 hora'], [120, '2 horas'], [23 * HORA + 59, '23 horas'], [24 * HORA, '1 día'], [49 * HORA, '2 días']];
    for (const [minutos, dicho] of dichos) expect(duracion(minutos * MINUTO)).toBe(dicho);
  });

  it('las listas, con «y» al final', () => {
    expect([[], ['1 charla'], ['1 charla', '2 pagos'], ['1 charla', '2 pagos', '1 baja']].map(enLista)).toEqual(['', '1 charla', '1 charla y 2 pagos', '1 charla, 2 pagos y 1 baja']);
  });

  it('la plata, sin centavos, y los millones en palabras', () => {
    expect([54000.4, 9_999_999, 12_345_678].map(plata)).toEqual(['$54.000', '$9.999.999', '$12,3 millones']);
  });
});
