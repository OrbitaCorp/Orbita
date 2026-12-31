import { AltaWhatsappService, BOTON, type CanalDeAlta } from '../../src/marketing/whatsapp-ventas/alta/alta-whatsapp.service';
import { mencionaTurismo, promptDeRubros, rubrosPorPalabras } from '../../src/marketing/whatsapp-ventas/alta/rubros';
import { ciudadDeTexto, loDejaParaDespues, vehiculosDeRespuesta, vehiculosDeTexto, vehiculosEnTexto } from '../../src/marketing/whatsapp-ventas/alta/traslados';

// Traslados en el alta por WhatsApp (29/12/2026): reconocer a quien maneja, pedirle la ciudad y los vehículos como la web, y
// respetar el interruptor del Superadmin.

const lector = (t: string) => vehiculosDeTexto(t)?.map((v) => [v.nombre, v.pasajeros, v.valijas, v.aire]);

describe('reconocer a quien hace traslados', () => {
  it('taxi, chofer y combi, sin capturar a quien vende productos o busca uno', () => {
    for (const t of ['tengo un taxi', 'soy taxista', 'Taxis Posadas', 'soy chofer particular', 'tengo una combi', 'manejo combis', 'alquilo un minibús con chofer', 'llevo gente al aeropuerto', 'soy remisero']) {
      expect([t, mencionaTurismo(t)]).toEqual([t, true]);
    }
    for (const t of [
      'vendo repuestos para taxi', 'fundas para combi', 'accesorios para taxistas', 'ropa para choferes', 'combinados de sushi', 'combis y remeras en venta de liquidación',
      'necesito un taxi', 'busco chofer', 'taller mecánico de taxis', 'autopartes para combi', 'taxidermia no, vendo cuadros',
    ]) {
      expect([t, mencionaTurismo(t)]).toEqual([t, false]);
    }
    expect(rubrosPorPalabras('tengo un taxi')).toEqual(['turismo']);
    expect(promptDeRubros()).toMatch(/taxi, remís, chofer particular, combi/);
  });
});

describe('lo que escribe sobre su ciudad y sus vehículos', () => {
  it('la ciudad', () => {
    expect(ciudadDeTexto('Soy de puerto Iguazú, Misiones.')).toBe('Puerto Iguazú, Misiones');
    expect(ciudadDeTexto('salgo desde Posadas')).toBe('Posadas');
    expect(ciudadDeTexto('San Ignacio')).toBe('San Ignacio');
    for (const t of ['ok', '12345', 'x@y.com', 'https://a.com', '¿para qué?']) expect(ciudadDeTexto(t)).toBeNull();
    expect(loDejaParaDespues('después')).toBe(true);
    expect(loDejaParaDespues('no tengo todavía')).toBe(true);
    expect(loDejaParaDespues('Nogoyá, Entre Ríos')).toBe(false);
  });

  it('los vehículos, sin IA', () => {
    expect(lector('Toyota Corolla, 4 pasajeros con aire, y una Trafic para 8')).toEqual([['Toyota Corolla', 4, 0, true], ['Trafic', 8, 0, false]]);
    expect(lector('tengo un Corolla para cuatro personas y 2 valijas')).toEqual([['Corolla', 4, 2, false]]);
    expect(lector('Fiat Cronos 4 pasajeros\nRenault Master 15 pasajeros')).toEqual([['Fiat Cronos', 4, 0, false], ['Renault Master', 15, 0, false]]);
    expect(lector('una combi')).toEqual([['Combi', 0, 0, false]]);
    expect(lector('Peugeot 208')).toEqual([['Peugeot 208', 0, 0, false]]);
    expect(vehiculosDeTexto('12')).toBeNull();
  });

  it('lo que devuelve la IA se limpia: sin repetidos, sin datos imposibles y hasta 12', () => {
    const v = vehiculosDeRespuesta('Va: {"vehiculos":[{"nombre":" corolla ","pasajeros":4,"valijas":-1,"aire":"si"},{"nombre":"Corolla","pasajeros":4},{"nombre":"","pasajeros":3},{"nombre":"Trafic","pasajeros":500,"aire":true}]}');
    expect(v).toEqual([{ nombre: 'Corolla', pasajeros: 4, valijas: 0, aire: false }, { nombre: 'Trafic', pasajeros: 0, valijas: 0, aire: true }]);
    expect(vehiculosDeRespuesta('{"vehiculos":null}')).toBeNull();
    expect(vehiculosDeRespuesta('no sé')).toBeNull();
    const muchos = vehiculosDeRespuesta(JSON.stringify({ vehiculos: Array.from({ length: 20 }, (_, i) => ({ nombre: `${'Mercedes Benz Sprinter larga '.repeat(3)}${i}`.slice(-80), pasajeros: 19, valijas: 10, aire: true })) }))!;
    expect(muchos).toHaveLength(12);
    // Entra en un mensaje con botones de WhatsApp.
    expect(vehiculosEnTexto(muchos).length).toBeLessThan(1000);
  });
});

function armar(o: { abierto?: boolean; ia?: string | null } = {}) {
  let fila: any = null;
  const prisma = {
    altaWhatsapp: {
      findFirst: jest.fn(async ({ where }: any) => (fila && (!where.estado || where.estado === fila.estado) ? { ...fila, datos: { ...fila.datos } } : null)),
      create: jest.fn(async ({ data }: any) => (fila = { id: 'a1', estado: 'EN_CURSO', createdAt: new Date(), updatedAt: new Date(), tiendaId: null, ...data })),
      updateMany: jest.fn(async ({ data }: any) => { Object.assign(fila, data); return { count: 1 }; }),
      count: jest.fn(async () => 0),
      findMany: jest.fn(async () => []),
    },
    business: { findMany: jest.fn(async () => []) },
    customer: { findFirst: jest.fn(async () => ({ firstName: 'Ana' })) },
  };
  const modulos = { traslados: o.abierto ?? true, turnos: false };
  const onboarding = {
    modulosAlta: jest.fn(async () => modulos),
    suggestSubdomains: jest.fn(async () => ['trasladosrios']),
    checkSubdomain: jest.fn(async () => ({ available: true })),
    checkEmail: jest.fn(async () => ({ available: true })),
  };
  const suscripciones = {
    ofertaPublica: jest.fn(async () => ({ list: { base: 100, avanzado: 200 }, campaign: null })),
    crearNegocioDePrueba: jest.fn(async (_d: unknown) => ({ businessId: 'n1', memberId: 'm1', subdomain: 'trasladosrios', vence: new Date('2027-01-20T12:00:00Z') })),
  };
  const llm = { streamChat: jest.fn(async function* () { if (o.ia === undefined || o.ia === null) throw new Error('caída'); yield { type: 'text', chunk: o.ia }; }) };
  const svc = new AltaWhatsappService(prisma as never, { get: () => undefined } as never, suscripciones as never, onboarding as never, { crearAccesoPorWhatsapp: jest.fn(async () => ({ email: 'a@b.com', code: '1' })) } as never, llm as never);
  const dichos: string[] = [];
  const canal = {
    escribiendo: jest.fn(async () => undefined), texto: jest.fn(async (_m: unknown, t: string) => void dichos.push(t)),
    botones: jest.fn(async (_m: unknown, t: string, b: { id: string }[]) => void dichos.push(`${t} [${b.map((x) => x.id).join('|')}]`)),
    lista: jest.fn(async () => undefined), derivar: jest.fn(async (_m: unknown, _motivo: string, t: string[]) => void dichos.push(...t)),
    avisarAlEquipo: jest.fn(async () => undefined), otroRubro: jest.fn(async () => undefined),
  };
  const msg = (texto: string, opcionId?: string) => ({ businessId: 'e', conversationId: 'c', customerId: 'cl', messageId: 'm', waId: '5493757123456', esTexto: true, texto, opcionId });
  const escribe = (t: string, b?: string) => svc.atender(msg(t, b), canal as unknown as CanalDeAlta);
  const empieza = (turismo = true) => svc.empezar(msg('tengo un taxi'), canal as unknown as CanalDeAlta, { turismo });
  const hastaCiudad = async () => { await empieza(); await escribe('Empezar', BOTON.EMPEZAR); await escribe('Ríos Hermanos'); await escribe('Sí', BOTON.LINK_SI); };
  return { fila: () => fila, modulos, suscripciones, canal, dichos, escribe, empieza, hastaCiudad, ultimo: () => dichos[dichos.length - 1] };
}

describe('el alta de Traslados por WhatsApp', () => {
  it('muestra los vehículos que entendió, deja cambiarlos y el negocio nace con ellos', async () => {
    const a = armar(); // sin IA: los lee igual
    await a.hastaCiudad();
    await a.escribe('Posadas');
    await a.escribe('Corolla para 4 y una Trafic para 8');
    expect(a.ultimo()).toContain('- Corolla (4 pasajeros)\n- Trafic (8 pasajeros)');
    await a.escribe('Cambiarlos', BOTON.VEHICULOS_CAMBIAR);
    expect(a.ultimo()).toContain('¿En qué vehículos');
    await a.escribe('Fiat Cronos, 4 pasajeros con aire');
    await a.escribe('Sí, así', BOTON.VEHICULOS_SI);
    expect(a.fila().paso).toBe('email');
    await a.escribe('ana@gmail.com');
    await a.escribe('Acepto', BOTON.ACEPTO);
    expect(a.suscripciones.crearNegocioDePrueba).toHaveBeenCalledWith(expect.objectContaining({
      rubro: 'turismo', traslados: { ciudad: 'Posadas', vehiculos: [{ nombre: 'Fiat Cronos', pasajeros: 4, valijas: 0, aire: true }] },
    }));
    expect(a.dichos.join('\n')).toContain('Tu vehículo: Fiat Cronos');
  });

  it('si no se le entiende, le explica cómo escribirlos', async () => {
    const a = armar();
    await a.hastaCiudad();
    await a.escribe('12345');
    expect(a.ultimo()).toContain('solo la ciudad');
    await a.escribe('Posadas');
    await a.escribe('99');
    expect(a.ultimo()).toContain('No te entendí los vehículos');
  });

  it('con Traslados apagado no arranca: avisa y pasa el pedido al equipo', async () => {
    const a = armar({ abierto: false });
    await a.empieza();
    expect(a.fila()).toBeNull();
    expect(a.canal.derivar.mock.calls[0][1]).toContain('Traslados está apagado');
    expect(a.ultimo()).toContain('todavía no las puedo crear por acá');
  });

  it('si se apaga con el alta en curso, se corta sin crear nada; una tienda sigue igual', async () => {
    const a = armar();
    await a.hastaCiudad();
    a.modulos.traslados = false;
    await a.escribe('Posadas');
    expect(a.fila().estado).toBe('ABANDONADA');
    expect(a.canal.derivar).toHaveBeenCalledTimes(1);
    expect(a.suscripciones.crearNegocioDePrueba).not.toHaveBeenCalled();

    const tienda = armar({ abierto: false });
    await tienda.empieza(false);
    expect(tienda.canal.derivar).not.toHaveBeenCalled();
    expect(tienda.fila().paso).toBe('condiciones');
  });

  it('un alta de tienda que resulta ser un taxi, con el módulo apagado: al confirmar el rubro pasa al equipo', async () => {
    const a = armar({ abierto: false });
    await a.empieza(false);
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Ríos Hermanos');
    await a.escribe('Sí', BOTON.LINK_SI);
    await a.escribe('tengo un taxi');
    await a.escribe('Sí', BOTON.RUBRO_SI);
    expect(a.canal.derivar.mock.calls[0][1]).toContain('Ríos Hermanos');
    expect(a.fila().estado).toBe('ABANDONADA');
  });
});
