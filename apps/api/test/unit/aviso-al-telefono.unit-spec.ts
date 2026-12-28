// Cuándo suena el teléfono del equipo por una charla de WhatsApp o Instagram de Órbita, y qué dice
// (src/marketing/whatsapp-ventas/aviso-al-telefono.ts).
import {
  ATENDIENDO_MS, avisoAlPasarla, avisoDeQueEscribio, avisoDeQueVolvio, avisoSinCupo, ENTRE_AVISOS_MS, enNuestrasManos, leerCharla, RATO_MS, RECIEN_PASADA_MS,
  type Charla, type MensajeDeLaCharla,
} from '../../src/marketing/whatsapp-ventas/aviso-al-telefono';
import {
  MOTIVO_ESCRIBIO_EL_EQUIPO, MOTIVO_OTRO_RUBRO, MOTIVO_PAUSA_MANUAL, MOTIVO_PIDIO_PERSONA, MOTIVO_PROPUESTA, MOTIVO_SIN_RESPUESTA, MOTIVO_TURISMO_CON_TIENDA,
} from '../../src/marketing/motivos-de-charla';
import { MARCA_NOTA_DE_VOZ } from '../../src/orbi/atencion/prompt';

const MINUTO = 60_000;
const AHORA = new Date('2026-12-28T15:00:00Z').getTime();

/** Un mensaje, por cuántos minutos hace que llegó. */
let n = 0;
const mensaje = (quien: 'cliente' | 'orbi' | 'equipo', hace: number, text = 'Hola', id = `m-${++n}`): MensajeDeLaCharla => ({
  id, sender: quien === 'cliente' ? 'CUSTOMER' : 'BUSINESS', viaOrbi: quien === 'orbi', text, createdAt: new Date(AHORA - hace * MINUTO),
});
const charla = (mensajes: MensajeDeLaCharla[], over: Partial<Charla> = {}): Charla => ({
  id: 'c-1', canal: 'WhatsApp', nombre: 'Carla', botEstado: 'DEFAULT', botMotivo: null, botCambiadoAt: null, mensajes, ...over,
});

describe('Orbi le pasa la charla al equipo', () => {
  const carla = { id: 'c-1', canal: 'WhatsApp', nombre: 'Carla' } as const;

  it.each([
    [MOTIVO_PIDIO_PERSONA, 'consulta_humana', 'Carla pide hablar con una persona', 'Por WhatsApp: «¿Me ayudan?»'],
    [MOTIVO_SIN_RESPUESTA, 'orbi_no_supo', 'Orbi no pudo responderle a Carla', 'Por WhatsApp: «¿Me ayudan?»'],
    [MOTIVO_PROPUESTA, 'consulta_humana', 'Posible propuesta de Carla', 'Por WhatsApp: «¿Me ayudan?»'],
    [MOTIVO_TURISMO_CON_TIENDA, 'consulta_humana', 'Carla quiere una página de turismo', 'Ya tiene un negocio con ese número: hay que crearla a mano. Por WhatsApp: «¿Me ayudan?»'],
    [`${MOTIVO_OTRO_RUBRO} (Gimnasio)`, 'consulta_humana', 'Carla quiere un negocio de Gimnasio', 'Orbi todavía no crea ese rubro. Por WhatsApp: «¿Me ayudan?»'],
  ])('%s', (motivo, evento, titulo, cuerpo) => {
    expect(avisoAlPasarla(carla, motivo, ' ¿Me ayudan? ')).toEqual({
      evento, titulo, cuerpo, asunto: 'wa:c-1', en: { canal: 'whatsapp', charla: 'c-1' }, esperaMs: RECIEN_PASADA_MS, agrupa: 'mensajes nuevos',
    });
  });

  it('por Instagram abre esa bandeja, y sin un nombre de verdad no muestra el que inventamos', () => {
    const aviso = avisoAlPasarla({ id: 'c-9', canal: 'Instagram', nombre: 'Instagram 0123' }, MOTIVO_PIDIO_PERSONA, '¿Tienen local?');
    expect(aviso).toMatchObject({ titulo: 'Piden hablar con una persona', cuerpo: 'Por Instagram: «¿Tienen local?»', asunto: 'ig:c-9', en: { canal: 'instagram', charla: 'c-9' } });
    expect(avisoAlPasarla({ id: 'c-9', canal: 'Instagram', nombre: '+54 9 376 455-5123' }, MOTIVO_SIN_RESPUESTA, 'x').titulo).toBe('Orbi no pudo responder una consulta');
  });

  it('lo que falló adentro no se muestra: queda en el correo', () => {
    const aviso = avisoAlPasarla(carla, 'Falló la creación de su tienda por WhatsApp: PrismaClientKnownRequestError: Unique constraint (email)', 'Dale');
    expect(aviso.titulo).toBe('Hay que responderle a Carla');
    expect(aviso.cuerpo).toBe('Falló la creación de su tienda. Por WhatsApp: «Dale»');
  });

  // Los otros motivos con que alta-whatsapp.service.ts pasa una charla.
  it.each([
    ['Se trabó creando su página de turnos por WhatsApp (paso: EMAIL).', 'No pudo terminar de crear su página de turnos.'],
    ['Su alta por WhatsApp quedó con datos incompletos.', 'Su alta quedó con datos incompletos.'],
    ['Quiere crear su tienda por WhatsApp y se llegó al tope de 20 altas por día.', 'Quiere crear su tienda y se llegó al tope de 20 altas por día.'],
  ])('dice qué pasó con su negocio, sin repetir por dónde ni en qué paso: %s', (motivo, cuerpo) => {
    expect(avisoAlPasarla(carla, motivo).cuerpo).toBe(cuerpo);
  });

  it('sin texto (tocó un botón) igual dice qué hacer', () => {
    for (const texto of [undefined, null, '  ']) expect(avisoAlPasarla(carla, MOTIVO_PIDIO_PERSONA, texto).cuerpo).toBe('Hay que responderle por WhatsApp.');
  });

  it.each([
    ['[Imagen]', 'Envió una foto por WhatsApp.'],
    ['[Imagen] este modelo', 'Envió una foto por WhatsApp: «este modelo».'],
    ['[Ubicación]', 'Envió una ubicación por WhatsApp.'],
    ['[Algo que no conocemos]', 'Envió un mensaje por WhatsApp.'],
    [`${MARCA_NOTA_DE_VOZ} necesito ayuda`, 'Por WhatsApp: «necesito ayuda»'],
  ])('un adjunto o un audio se dice en palabras: %s', (texto, cuerpo) => {
    expect(avisoAlPasarla(carla, MOTIVO_PIDIO_PERSONA, texto).cuerpo).toBe(cuerpo);
  });
});

describe('alguien vuelve a escribir en una charla que ya tenemos', () => {
  const pasada = (hace: number, over: Partial<Charla> = {}) => ({ botEstado: 'DERIVADO', botMotivo: MOTIVO_PIDIO_PERSONA, botCambiadoAt: new Date(AHORA - hace * MINUTO), ...over });

  it('el mensaje con el que la pasó Orbi no avisa dos veces', () => {
    const m = mensaje('cliente', 5);
    expect(avisoDeQueVolvio(m.id, charla([m], pasada(4)))).toBeNull();
  });

  it('lo que sigue contando enseguida actualiza el mismo aviso, con lo último que dijo', () => {
    const m = mensaje('cliente', 1, 'Es por el pago');
    const aviso = avisoDeQueVolvio(m.id, charla([m, mensaje('cliente', 5)], pasada(4)));
    // Misma clave que el que ya salió (mismo evento y mismo asunto): se junta.
    expect(aviso).toMatchObject({ evento: 'consulta_humana', titulo: 'Carla pide hablar con una persona', cuerpo: 'Por WhatsApp: «Es por el pago»', asunto: 'wa:c-1', esperaMs: RECIEN_PASADA_MS, agrupa: 'mensajes nuevos' });
  });

  it('pasado un rato, avisa que volvió: uno por hora, y en el medio se juntan', () => {
    const m = mensaje('cliente', 0, '¿Pudieron verlo?');
    expect(avisoDeQueVolvio(m.id, charla([m, mensaje('cliente', 125)], pasada(120)))).toEqual({
      evento: 'volvio_a_escribir', titulo: 'Carla volvió a escribir', cuerpo: 'Por WhatsApp: «¿Pudieron verlo?»', asunto: 'wa:c-1', en: { canal: 'whatsapp', charla: 'c-1' },
      esperaMs: ENTRE_AVISOS_MS, agrupa: 'mensajes nuevos',
    });
  });

  it('después de una respuesta nuestra es nuevo, aunque el aviso anterior sea de hace poco', () => {
    const m = mensaje('cliente', 0, 'No me funcionó');
    const aviso = avisoDeQueVolvio(m.id, charla([m, mensaje('equipo', 20), mensaje('cliente', 25)], pasada(26)));
    expect(aviso).toMatchObject({ evento: 'volvio_a_escribir', esperaMs: 20 * MINUTO });
  });

  it('mientras alguien del equipo la está atendiendo, no suena', () => {
    const m = mensaje('cliente', 5);
    expect(avisoDeQueVolvio(m.id, charla([m, mensaje('equipo', 5 + ATENDIENDO_MS / MINUTO - 1)], pasada(120)))).toBeNull();
    // Ni si ya le contestaron.
    expect(avisoDeQueVolvio(m.id, charla([mensaje('equipo', 1), m], pasada(120)))).toBeNull();
    // Una respuesta de Orbi no cuenta como del equipo.
    expect(avisoDeQueVolvio(m.id, charla([m, mensaje('orbi', 6)], pasada(120)))).not.toBeNull();
  });

  it('un «gracias» o un sticker no piden respuesta', () => {
    for (const texto of ['Gracias!', '[Sticker]']) {
      const m = mensaje('cliente', 0, texto);
      expect(avisoDeQueVolvio(m.id, charla([m], pasada(120)))).toBeNull();
    }
    // Un «no» puede ser la respuesta a algo que le preguntamos.
    const no = mensaje('cliente', 0, 'No');
    expect(avisoDeQueVolvio(no.id, charla([no, mensaje('equipo', 40, '¿Te anda ahora?')], pasada(120)))).toMatchObject({ cuerpo: 'Por WhatsApp: «No»' });
  });

  it('una charla que tomó el equipo a mano también avisa', () => {
    for (const botMotivo of [MOTIVO_ESCRIBIO_EL_EQUIPO, MOTIVO_PAUSA_MANUAL]) {
      const m = mensaje('cliente', 0, 'Una consulta más');
      expect(avisoDeQueVolvio(m.id, charla([m], pasada(3, { botEstado: 'PAUSADO', botMotivo })))).toMatchObject({ evento: 'volvio_a_escribir' });
    }
  });

  it('un mensaje que no está en la charla no avisa', () => {
    expect(avisoDeQueVolvio('otro', charla([mensaje('cliente', 0)], pasada(120)))).toBeNull();
  });
});

describe('alguien le escribe al WhatsApp y atiende Orbi', () => {
  it('avisa cuando empieza la charla, y dice si Orbi le contestó', () => {
    const m = mensaje('cliente', 1, 'Hola, quiero info');
    expect(avisoDeQueEscribio(m.id, charla([mensaje('orbi', 0), m]))).toEqual({
      evento: 'whatsapp_mensaje', titulo: 'Mensaje nuevo de Carla', cuerpo: 'Por WhatsApp: «Hola, quiero info». Responde Orbi.', asunto: 'wa:c-1', en: { canal: 'whatsapp', charla: 'c-1' }, esperaMs: ENTRE_AVISOS_MS,
    });
    expect(avisoDeQueEscribio(m.id, charla([m]))?.cuerpo).toBe('Por WhatsApp: «Hola, quiero info». Orbi no respondió.');
    // Orbi lo tomó y contesta después (junta las fotos de la muestra).
    expect(avisoDeQueEscribio(m.id, charla([m]), true)?.cuerpo).toBe('Por WhatsApp: «Hola, quiero info». Responde Orbi.');
  });

  it('en plena charla con Orbi no suena por cada mensaje', () => {
    const m = mensaje('cliente', 1, '¿Y cuánto sale?');
    expect(avisoDeQueEscribio(m.id, charla([mensaje('orbi', 0), m, mensaje('orbi', 3), mensaje('cliente', 4)]))).toBeNull();
  });

  it('pero sí si Orbi lo dejó sin contestar, salvo un «gracias»', () => {
    const antes = [mensaje('orbi', 3), mensaje('cliente', 4)];
    const pregunta = mensaje('cliente', 1, '¿Y cuánto sale?');
    expect(avisoDeQueEscribio(pregunta.id, charla([pregunta, ...antes]))?.cuerpo).toBe('Por WhatsApp: «¿Y cuánto sale?». Orbi no respondió.');
    const gracias = mensaje('cliente', 1, 'gracias');
    expect(avisoDeQueEscribio(gracias.id, charla([gracias, ...antes]))).toBeNull();
  });

  it('quien vuelve después de unas horas es una charla nueva', () => {
    const m = mensaje('cliente', 0, 'Hola de nuevo');
    expect(avisoDeQueEscribio(m.id, charla([mensaje('orbi', 0), m, mensaje('cliente', RATO_MS / MINUTO + 1)]))).not.toBeNull();
    expect(avisoDeQueEscribio(m.id, charla([mensaje('orbi', 0), m, mensaje('cliente', RATO_MS / MINUTO - 1)]))).toBeNull();
  });

  it('si alguien del equipo está en la charla, no suena', () => {
    const m = mensaje('cliente', 0);
    expect(avisoDeQueEscribio(m.id, charla([m, mensaje('equipo', 2)]))).toBeNull();
  });
});

describe('Orbi se queda sin cupo', () => {
  it('se avisa una vez por día y por cuenta, con el día de Argentina', () => {
    const a = (canal: 'WhatsApp' | 'Instagram', cuando: string) => avisoSinCupo(canal, 800, new Date(cuando)).unaVez;
    expect(a('WhatsApp', '2026-12-28T15:00:00Z')).toBe('orbi-cupo:whatsapp:2026-12-28');
    expect(a('WhatsApp', '2026-12-29T02:59:00Z')).toBe('orbi-cupo:whatsapp:2026-12-28');
    expect(a('WhatsApp', '2026-12-29T03:00:00Z')).toBe('orbi-cupo:whatsapp:2026-12-29');
    expect(a('Instagram', '2026-12-28T15:00:00Z')).toBe('orbi-cupo:instagram:2026-12-28');
    expect(avisoSinCupo('WhatsApp', 800)).toMatchObject({ evento: 'orbi_apagado', titulo: 'Orbi llegó a su límite en WhatsApp' });
  });
});

describe('leerCharla', () => {
  it('lee la del negocio de Órbita, con el nombre y los últimos mensajes; null si no existe', async () => {
    const m = mensaje('cliente', 0);
    const findFirst = jest.fn().mockResolvedValue({ botEstado: 'DERIVADO', botMotivo: 'x', botCambiadoAt: null, customer: { firstName: 'Carla' }, messages: [m] });
    const leida = await leerCharla({ conversation: { findFirst } } as never, 'WhatsApp', { businessId: 'b-1', conversationId: 'c-1' });
    expect(findFirst.mock.calls[0][0].where).toEqual({ id: 'c-1', businessId: 'b-1' });
    expect(leida).toEqual(charla([m], { botEstado: 'DERIVADO', botMotivo: 'x' }));
    expect(await leerCharla({ conversation: { findFirst: jest.fn().mockResolvedValue(null) } } as never, 'WhatsApp', { businessId: 'b-1', conversationId: 'c-1' })).toBeNull();
  });

  it('la charla es nuestra si Orbi no contesta ahí', () => {
    expect(['DERIVADO', 'PAUSADO', 'OFF', 'ON', 'DEFAULT'].map((botEstado) => enNuestrasManos({ botEstado }))).toEqual([true, true, true, false, false]);
  });
});
