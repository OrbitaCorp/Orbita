import { AltaWhatsappService, BOTON, esPedidoDeAltaDeTurnos, type CanalDeAlta } from '../../src/marketing/whatsapp-ventas/alta/alta-whatsapp.service';
import { clasificacionDeRespuesta, clasificacionPorPalabras, rubroTurnosPorPalabras } from '../../src/marketing/whatsapp-ventas/alta/rubros';
import {
  HORARIO_SUGERIDO, altaTurnosDe, horarioDeRespuesta, horarioDeTexto, horarioEnTexto, serviciosDeRespuesta, serviciosDeTexto, serviciosEnTexto, tamanoDeTexto,
} from '../../src/marketing/whatsapp-ventas/alta/turnos';
import { RUBROS_TURNOS, genteDe, preguntaDeTamano, rubroTurnos, unidadesDe } from '../../src/onboarding/rubros-turnos';
import { PRECIOS_TURNOS_POR_DEFECTO } from '../../src/subscriptions/planes-turnos';
import { enlacesDe, promptDeVentas } from '../../src/marketing/instagram-ventas/contenido';
import { linkDePago, linkDePagoDelPlan } from '../../src/marketing/whatsapp-ventas/alta/textos';

// Alta de un negocio de Turnos por WhatsApp (docs/producto/ALTA-POR-WHATSAPP.md § Turnos): la misma charla del alta de
// tiendas, que con Turnos abierto en el superadmin sigue por los pasos de Turnos. Base en memoria, sin WhatsApp ni IA.

const EMPRESA = 'neg-empresa';
const NUMERO = '5493757123456';

type Fila = {
  id: string; businessId: string; waId: string; conversationId: string; estado: string; paso: string; datos: Record<string, unknown>;
  terminosAceptadosAt: Date | null; terminosVersion: string | null; tiendaId: string | null; creadaAt: Date | null; createdAt: Date; updatedAt: Date;
};

function coincide(f: Fila, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => {
    const actual = (f as unknown as Record<string, unknown>)[k];
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      const cond = v as { not?: unknown; gte?: Date; lte?: Date; in?: unknown[] };
      if (cond.in) return cond.in.includes(actual);
      if ('not' in cond) return actual !== cond.not;
      if (cond.gte || cond.lte) return actual instanceof Date && (!cond.gte || actual >= cond.gte) && (!cond.lte || actual <= cond.lte);
    }
    return actual === v;
  });
}

/**
 * La IA del alta se usa para cuatro cosas, y el mock contesta según el prompt: interpretar una respuesta (dice "Paso
 * actual"), clasificar el negocio (tienda o Turnos), leer un horario o leer servicios.
 */
function armar(o: { turnos?: boolean; clasifica?: string; horario?: string; servicios?: string; duda?: string; iaFalla?: boolean } = {}) {
  const filas: Fila[] = [];
  let n = 0;
  const altaWhatsapp = {
    findFirst: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const r = filas.filter((f) => coincide(f, where));
      return r.length ? { ...r[r.length - 1], datos: { ...r[r.length - 1].datos } } : null;
    }),
    create: jest.fn(async ({ data }: { data: Partial<Fila> }) => {
      const f: Fila = {
        id: `alta-${++n}`, estado: 'EN_CURSO', datos: {}, terminosAceptadosAt: null, terminosVersion: null, tiendaId: null, creadaAt: null,
        createdAt: new Date(), updatedAt: new Date(), businessId: '', waId: '', conversationId: '', paso: '', ...data,
      } as Fila;
      filas.push(f);
      return f;
    }),
    updateMany: jest.fn(async ({ where, data }: { where: Record<string, unknown>; data: Partial<Fila> }) => {
      const r = filas.filter((f) => coincide(f, where));
      for (const f of r) Object.assign(f, data, { updatedAt: new Date() });
      return { count: r.length };
    }),
    findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => filas.filter((f) => coincide(f, where))),
    count: jest.fn(async ({ where }: { where: Record<string, unknown> }) => filas.filter((f) => coincide(f, where)).length),
  };
  const prisma = {
    altaWhatsapp,
    customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'Lucho' }) },
    member: { findFirst: jest.fn().mockResolvedValue({ id: 'miembro-1' }) },
  };
  const config = { get: jest.fn((k: string) => ({ FRONTEND_URL: 'https://www.orbita.site', ALTA_WHATSAPP_DIAS_PRUEBA: '25' } as Record<string, string>)[k]) };
  const vence = new Date('2027-01-12T12:00:00Z');
  const suscripciones = {
    ofertaPublica: jest.fn().mockResolvedValue({ list: { base: 16500, avanzado: 21700 }, campaign: null, turnos: PRECIOS_TURNOS_POR_DEFECTO }),
    crearNegocioDePrueba: jest.fn().mockResolvedValue({ businessId: 'negocio-1', memberId: 'miembro-1', subdomain: 'barberialucho', vence }),
    comoPagar: jest.fn(),
    pruebasVencidas: jest.fn().mockResolvedValue([]),
  };
  const modulos = { tienda: true, turnos: o.turnos ?? true, alquileres: false, gimnasio: false };
  const onboarding = {
    modulosAlta: jest.fn(async () => ({ ...modulos })),
    suggestSubdomains: jest.fn().mockResolvedValue(['barberialucho']),
    checkSubdomain: jest.fn().mockResolvedValue({ available: true }),
    checkEmail: jest.fn().mockResolvedValue({ available: true }),
  };
  const auth = { crearAccesoPorWhatsapp: jest.fn().mockResolvedValue({ email: 'lucho@gmail.com', code: '123456' }) };
  const llm = {
    streamChat: jest.fn(async function* (pedido: { messages: { role: string; content: string }[] }) {
      if (o.iaFalla) throw new Error('caída');
      const sistema = pedido.messages[0].content;
      const salida = sistema.includes('Paso actual') ? (o.duda ?? '{"opcion":null,"respuesta":null}')
        : sistema.startsWith('HORARIO.') ? (o.horario ?? '{"horario":null}')
          : sistema.startsWith('SERVICIOS.') ? (o.servicios ?? '{"servicios":null}')
            : (o.clasifica ?? '{"tipo":"turnos","rubros":[],"turno":"barberia"}');
      yield { type: 'text', chunk: salida };
      yield { type: 'done' };
    }),
  };
  const duenos = { vincularDesdeAlta: jest.fn().mockResolvedValue(undefined), empezarPrimerosPasos: jest.fn().mockResolvedValue(undefined) };
  const svc = new AltaWhatsappService(prisma as never, config as never, suscripciones as never, onboarding as never, auth as never, llm as never, duenos as never);

  const dichos: string[] = [];
  const canal = {
    escribiendo: jest.fn().mockResolvedValue(undefined),
    texto: jest.fn(async (_m: unknown, t: string) => void dichos.push(t)),
    botones: jest.fn(async (_m: unknown, t: string, b: { id: string; titulo: string }[]) => {
      for (const x of b) expect(x.titulo.length).toBeLessThanOrEqual(20); // tope de WhatsApp
      dichos.push(`${t} [${b.map((x) => x.id).join('|')}]`);
    }),
    lista: jest.fn(async (_m: unknown, t: string, _boton: string, filas: { id: string; titulo: string }[]) => {
      expect(filas.length).toBeLessThanOrEqual(10);
      for (const x of filas) expect(x.titulo.length).toBeLessThanOrEqual(24);
      dichos.push(`${t} [lista: ${filas.map((x) => x.id).join('|')}]`);
    }),
    derivar: jest.fn(async (_m: unknown, _motivo: string, t: string[]) => void dichos.push(...t)),
    avisarAlEquipo: jest.fn().mockResolvedValue(undefined),
    otroRubro: jest.fn(async (_m: unknown, rubro: string, _negocio?: string) => void dichos.push(`[otro rubro: ${rubro}]`)),
  } satisfies Record<Exclude<keyof CanalDeAlta, 'duenosPorWhatsapp' | 'esTurismo' | 'demoPara'>, jest.Mock>;
  const msg = (texto: string, opcionId?: string) => ({
    businessId: EMPRESA, conversationId: 'conv-1', customerId: 'cli-1', messageId: `m-${Math.random()}`, waId: NUMERO, esTexto: true, texto, opcionId,
  });
  const escribe = (texto: string, opcionId?: string) => svc.atender(msg(texto, opcionId), canal);
  const empieza = (texto = 'Crear mi tienda') => svc.empezar(msg(texto), canal);
  const ultimo = () => dichos[dichos.length - 1] ?? '';
  const fila = () => filas[filas.length - 1];
  return { svc, filas, fila, suscripciones, onboarding, auth, llm, duenos, canal, dichos, escribe, empieza, ultimo, modulos };
}

/** Hasta el paso del rubro: presentación, nombre y link. */
async function hastaElRubro(a: ReturnType<typeof armar>, inicio?: string) {
  await a.empieza(inicio);
  await a.escribe('Empezar', BOTON.EMPEZAR);
  await a.escribe('Barbería Lucho');
  await a.escribe('Sí, ese', BOTON.LINK_SI);
}

describe('Alta de Turnos por WhatsApp: piezas', () => {
  it('reconoce el pedido de crear una agenda', () => {
    expect(esPedidoDeAltaDeTurnos('Hola! quiero crear mi agenda')).toBe(true);
    expect(esPedidoDeAltaDeTurnos('quiero armar mi página de turnos')).toBe(true);
    expect(esPedidoDeAltaDeTurnos('crear mi tienda')).toBe(false);
  });

  it('clasifica tienda, Turnos o ambiguo, con IA y sin ella', () => {
    expect(clasificacionDeRespuesta('{"tipo":"turnos","rubros":[],"turno":"psico"}')).toEqual({ tipo: 'turnos', turno: 'psico' });
    expect(clasificacionDeRespuesta('{"tipo":"ambiguo","rubros":["cosmetica"],"turno":"estetica"}')).toEqual({ tipo: 'ambiguo', rubros: ['cosmetica'], turno: 'estetica' });
    expect(clasificacionDeRespuesta('{"rubros":["indumentaria"]}')).toEqual({ tipo: 'tienda', rubros: ['indumentaria'] });
    // Un rubro de Turnos que no existe no vale.
    expect(clasificacionDeRespuesta('{"tipo":"turnos","turno":"inventado"}')).toEqual({ tipo: 'nada' });
    expect(clasificacionPorPalabras('soy barbero')).toEqual({ tipo: 'turnos', turno: 'barberia' });
    expect(rubroTurnosPorPalabras('soy kinesióloga')).toBe('kinesio');
    // "unas remeras" no es uñas, ni "barbacoa" es barbería.
    expect(rubroTurnosPorPalabras('vendo unas remeras')).toBeNull();
    expect(rubroTurnosPorPalabras('accesorios para barbacoa')).toBeNull();
    expect(rubroTurnosPorPalabras('uñas')).toBe('unas');
  });

  it('lee horarios escritos con sus palabras y los dice de vuelta agrupados', () => {
    expect(horarioEnTexto(HORARIO_SUGERIDO)).toBe('lunes a sábado, de 9 a 13 y de 16 a 20');
    const h = horarioDeTexto('Lunes a viernes de 10 a 19, sábados de 9 a 13');
    expect(h).toEqual({ 1: [[600, 1140]], 2: [[600, 1140]], 3: [[600, 1140]], 4: [[600, 1140]], 5: [[600, 1140]], 6: [[540, 780]] });
    expect(horarioEnTexto(h!)).toBe('lunes a viernes, de 10 a 19; sábado, de 9 a 13');
    expect(horarioDeTexto('martes y jueves de 14:30 a 20')).toEqual({ 2: [[870, 1200]], 4: [[870, 1200]] });
    expect(horarioDeTexto('cuando puedo')).toBeNull();
    // Lo de la IA se valida igual: un tramo al revés no pasa.
    expect(horarioDeRespuesta('{"horario":{"1":[[600,540]]}}')).toBeNull();
    expect(horarioDeRespuesta('{"horario":{"3":[[540,1080]]}}')).toEqual({ 3: [[540, 1080]] });
  });

  it('lee servicios con duración y precio', () => {
    expect(serviciosDeTexto('Corte, 30 min, 12000\nCorte y barba 45 min $16.500\nColor 1 hora 25 mil')).toEqual([
      { nombre: 'Corte', duracionMinutos: 30, precio: 12000 },
      { nombre: 'Corte y barba', duracionMinutos: 45, precio: 16500 },
      { nombre: 'Color', duracionMinutos: 60, precio: 25000 },
    ]);
    expect(serviciosDeTexto('hago de todo')).toBeNull();
    expect(serviciosDeRespuesta('{"servicios":[{"nombre":"Corte","duracionMinutos":2,"precio":1}]}')).toBeNull(); // 2 minutos no
    expect(serviciosEnTexto([{ nombre: 'Corte', duracionMinutos: 30, precio: 12000 }])).toBe('- Corte (30 min): $12.000');
  });

  it('arma lo que se siembra como el alta web: la agenda del dueño o el primer espacio', () => {
    const barberia = rubroTurnos('barberia')!;
    const alta = altaTurnosDe(barberia, { horario: HORARIO_SUGERIDO, servicios: [{ nombre: 'Corte', duracionMinutos: 30, precio: 1 }], sena: 0, nombreDueno: 'Lucho' });
    expect(alta.agenda).toEqual({ tipo: 'PROFESIONAL', nombre: 'Lucho', rol: 'Barbero', color: '#3B82F6' });
    const estetica = altaTurnosDe(rubroTurnos('estetica')!, { horario: HORARIO_SUGERIDO, servicios: [], sena: 20, nombreDueno: 'Ana' });
    expect(estetica.agenda).toEqual({ tipo: 'ESPACIO', nombre: 'Cabina 1', rol: 'Espacio', color: '#3B82F6' });
    expect(estetica.senaPorcentaje).toBe(20);
  });

  it('la IA de ventas explica Turnos y sus planes solo con Turnos abierto, con los precios del sistema', () => {
    const e = enlacesDe('https://orbita.site', 'whatsapp');
    const p = { base: 16500, avanzado: 21700, campania: null };
    const precios = { ...PRECIOS_TURNOS_POR_DEFECTO, belleza: { independiente: 11111, equipo: 22222, centro: 33333 } };
    const con = promptDeVentas(e, p, 'WhatsApp', { dias: 25 }, precios);
    expect(con).toContain('Independiente $11.111, Equipo $22.222, Centro $33.333');
    expect(con).toMatch(/Independiente \(1 agenda.*Equipo \(hasta 5 agendas.*Centro \(hasta 15 agendas/);
    expect(con).toContain('recordatorios automáticos por email y WhatsApp'.replace('recordatorios', 'Recordatorios'));
    expect(con).toContain('Mercado Pago');
    expect(con).toContain('"crear mi agenda"');
    // La pregunta frecuente vieja ("Turnos es lo próximo que llega") no va.
    expect(con).not.toContain('¿Y si doy turnos');
    const sin = promptDeVentas(e, p, 'WhatsApp', { dias: 25 });
    expect(sin).toContain('¿Y si doy turnos');
    expect(sin).not.toContain('Planes de Turnos');
  });

  it('el link de pago de un negocio de Turnos habla de sus planes, no de Base o Avanzado', () => {
    expect(linkDePago('Barbería Lucho', 'https://x', true)).toContain('Independiente, Equipo o Centro');
    expect(linkDePagoDelPlan('Barbería Lucho', 'https://x', true)).not.toContain('Base');
    expect(linkDePago('Ropa Lucía', 'https://x')).toContain('Base o Avanzado');
  });
});

describe('Alta de Turnos por WhatsApp: la charla', () => {
  it('camino completo: barbería con los servicios sugeridos, horario sugerido, en su local y sin seña', async () => {
    const a = armar();
    await a.empieza('Hola, quiero crear mi agenda');
    // Pidió su agenda: la presentación habla solo de Turnos, con el precio más barato de Turnos.
    const presentacion = a.dichos.join('\n');
    expect(presentacion).toContain('página de reservas');
    expect(presentacion).not.toMatch(/tienda/i);
    expect(presentacion).toMatch(/desde \$/);
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Barbería Lucho');
    expect(a.ultimo()).toContain('Tu página de reservas va a estar en https://barberialucho.orbita.site');
    await a.escribe('Sí, ese', BOTON.LINK_SI);
    // Lo dice el nombre del negocio: no se le pregunta a qué se dedica, se le propone.
    expect(a.ultimo()).toContain('Te anoto como *Barbería*');
    expect(a.ultimo()).toContain('después los cambiás desde el panel');
    expect(a.ultimo()).toContain('- Corte');
    expect(a.ultimo()).toContain(`[${BOTON.SERVICIOS_SI}|${BOTON.SERVICIOS_CAMBIAR}|${BOTON.TURNOS_OTRO_RUBRO}]`);

    await a.escribe('Sí, así', BOTON.SERVICIOS_SI);
    expect(a.ultimo()).toContain('¿Cuántos atienden?');
    expect(a.ultimo()).toContain('Ahora no pagás nada');
    await a.escribe('Solo yo', BOTON.TAMANO_UNO);
    expect(a.ultimo()).toContain('Te propongo lunes a sábado, de 9 a 13 y de 16 a 20');
    await a.escribe('Así está bien', BOTON.HORARIO_SI);
    expect(a.ultimo()).toContain('¿Dónde atendés');
    await a.escribe('En mi local', BOTON.LUGAR_LOCAL);
    expect(a.ultimo()).toContain('dirección');
    await a.escribe('Av. Misiones 123, Posadas');
    // La barbería no suele pedir seña (sena 0 en el catálogo): no se pregunta y va sin seña.
    expect(a.fila().paso).toBe('email');
    await a.escribe('lucho@gmail.com');
    await a.escribe('Acepto', BOTON.ACEPTO);

    const barberia = rubroTurnos('barberia')!;
    expect(a.suscripciones.crearNegocioDePrueba).toHaveBeenCalledWith({
      ownerName: 'Lucho',
      email: 'lucho@gmail.com',
      businessName: 'Barbería Lucho',
      subdominio: 'barberialucho',
      subrubros: ['barberia'],
      whatsapp: NUMERO,
      dias: 25,
      turnos: {
        alta: {
          rubro: 'barberia',
          horario: HORARIO_SUGERIDO,
          senaPorcentaje: 0,
          agenda: { tipo: 'PROFESIONAL', nombre: 'Lucho', rol: 'Barbero', color: '#3B82F6' },
          servicios: barberia.servicios.map((s) => ({ nombre: s.nombre, duracionMinutos: s.duracion, precio: s.precio })),
          plan: 'independiente',
        },
        operatesPhysical: true,
        operatesOnline: false,
        direccion: 'Av. Misiones 123, Posadas',
      },
    });
    expect(a.fila().estado).toBe('CREADA');
    expect(a.fila().tiendaId).toBe('negocio-1');
    // Desde ese mismo chat ya puede manejar su agenda.
    expect(a.duenos.vincularDesdeAlta).toHaveBeenCalledWith('negocio-1', expect.any(String), expect.anything());

    const cierre = a.dichos.slice(-5).join('\n');
    expect(cierre).toContain('La página de reservas de *Barbería Lucho* ya está online: https://barberialucho.orbita.site');
    expect(cierre).toContain('Atendés en tu local: Av. Misiones 123, Posadas');
    expect(cierre).toContain('Sin seña');
    expect(cierre).toMatch(/para tu tamaño va el plan Independiente: \$[\d.]+ por mes \(Equipo sale \$[\d.]+ y Centro sale \$[\d.]+\)/);
    expect(cierre).toContain('Una agenda: la tuya');
    expect(cierre).toContain('restablecer-contrasena');
    expect(cierre).toContain('Servicios');
    // En todo el camino de Turnos (después de la presentación) no se habla de tienda ni de productos.
    expect(a.dichos.join('\n')).not.toMatch(/tienda|producto/i);
    expect(a.canal.avisarAlEquipo).toHaveBeenCalledWith(expect.stringContaining('(Turnos)'), expect.any(String));
  });

  it('con seña sugerida en el rubro, la pregunta; y a domicilio no pide dirección', async () => {
    const a = armar({ clasifica: '{"tipo":"turnos","rubros":[],"turno":"pestanas"}' });
    await hastaElRubro(a);
    await a.escribe('hago extensiones de pestañas');
    await a.escribe('Sí, así', BOTON.SERVICIOS_SI);
    await a.escribe('Solo yo', BOTON.TAMANO_UNO);
    await a.escribe('Así está bien', BOTON.HORARIO_SI);
    await a.escribe('A domicilio', BOTON.LUGAR_DOMICILIO);
    expect(a.ultimo()).toContain('el 30%');
    expect(a.ultimo()).toContain(`[${BOTON.SENA_NO}|${BOTON.SENA_SI}]`);
    await a.escribe('Seña del 30%', BOTON.SENA_SI);
    await a.escribe('lu@gmail.com');
    await a.escribe('Acepto', BOTON.ACEPTO);
    const pedido = a.suscripciones.crearNegocioDePrueba.mock.calls[0][0];
    expect(pedido.turnos).toMatchObject({ operatesPhysical: false, operatesOnline: true, direccion: null, alta: { rubro: 'pestanas', senaPorcentaje: 30 } });
    expect(a.dichos.join('\n')).toContain('Pagos → Cobro online');
  });

  it('horario "otro": lo escribe con sus palabras, la IA lo lee y se lo muestra para confirmar', async () => {
    const a = armar({ horario: '{"horario":{"2":[[600,1140]],"3":[[600,1140]],"4":[[600,1140]],"5":[[600,1140]],"6":[[540,780]]}}' });
    await hastaElRubro(a);
    await a.escribe('soy barbero');
    await a.escribe('Sí, así', BOTON.SERVICIOS_SI);
    await a.escribe('Solo yo', BOTON.TAMANO_UNO);
    await a.escribe('Otro horario', BOTON.HORARIO_OTRO);
    expect(a.ultimo()).toContain('Escribime tus días y horarios');
    await a.escribe('de martes a viernes de 10 a 19 y los sábados de 9 a 13');
    expect(a.ultimo()).toContain('Te anoto este horario: martes a viernes, de 10 a 19; sábado, de 9 a 13. ¿Está bien?');
    await a.escribe('Así está bien', BOTON.HORARIO_SI);
    expect(a.fila().paso).toBe('turnos_lugar');
    expect((a.fila().datos.turnos as { horario: unknown }).horario).toEqual({ 2: [[600, 1140]], 3: [[600, 1140]], 4: [[600, 1140]], 5: [[600, 1140]], 6: [[540, 780]] });
  });

  it('horario "otro" sin IA: lo lee el lector simple; y si no se entiende, lo vuelve a pedir', async () => {
    const a = armar();
    await hastaElRubro(a);
    await a.escribe('soy barbero');
    await a.escribe('Sí, así', BOTON.SERVICIOS_SI);
    await a.escribe('Solo yo', BOTON.TAMANO_UNO);
    await a.escribe('Otro horario', BOTON.HORARIO_OTRO);
    await a.escribe('cuando tengo ganas');
    expect(a.ultimo()).toContain('No llegué a entender el horario');
    await a.escribe('lunes a viernes de 9 a 18');
    expect(a.ultimo()).toContain('Te anoto este horario: lunes a viernes, de 9 a 18');
  });

  it('cambia los servicios con sus palabras y vuelve a mostrárselos', async () => {
    const a = armar({ servicios: '{"servicios":[{"nombre":"Corte","duracionMinutos":30,"precio":15000},{"nombre":"Barba","duracionMinutos":20,"precio":8000}]}' });
    await hastaElRubro(a);
    await a.escribe('soy barbero');
    await a.escribe('Cambiar servicios', BOTON.SERVICIOS_CAMBIAR);
    expect(a.ultimo()).toContain('uno por línea');
    await a.escribe('Corte 30 min 15 mil, barba 20 min 8 mil');
    expect(a.ultimo()).toContain('Tus servicios:');
    expect(a.ultimo()).toContain('- Corte (30 min): $15.000');
    expect(a.ultimo()).toContain('- Barba (20 min): $8.000');
  });

  it('rubro ambiguo: pregunta si vende productos o da turnos', async () => {
    const a = armar({ clasifica: '{"tipo":"ambiguo","rubros":["cosmetica"],"turno":"estetica"}' });
    await hastaElRubro(a, 'Crear mi tienda');
    // Empezó con "crear mi tienda" y Turnos abierto: los primeros textos son genéricos.
    expect(a.dichos.join('\n')).toContain('o tu página de reservas si das turnos');
    expect(a.dichos.join('\n')).toContain('Tu página va a estar en');
    expect(a.ultimo()).toContain('¿Qué vendés o a qué te dedicás?');
    await a.escribe('estética');
    expect(a.ultimo()).toContain(`¿Vendés productos o atendés a tus clientes con turno? [${BOTON.TIPO_PRODUCTOS}|${BOTON.TIPO_TURNOS}]`);
    await a.escribe('Doy turnos', BOTON.TIPO_TURNOS);
    expect(a.ultimo()).toContain('Te anoto como *Centro de estética*');
    expect(a.fila().datos.modulo).toBe('turnos');
  });

  it('rubro ambiguo que resulta tienda: sigue el alta de siempre con los rubros que leyó', async () => {
    const a = armar({ clasifica: '{"tipo":"ambiguo","rubros":["cosmetica"],"turno":"estetica"}' });
    await hastaElRubro(a);
    await a.escribe('estética');
    await a.escribe('Vendo productos', BOTON.TIPO_PRODUCTOS);
    expect(a.ultimo()).toContain(`[${BOTON.RUBRO_SI}|${BOTON.RUBRO_LISTA}]`);
    expect(a.fila().paso).toBe('rubro_confirma');
    expect(a.fila().datos.rubrosPropuestos).toEqual(['cosmetica']);
  });

  it('si no lo entiende ni la IA, pregunta el tipo; "Doy turnos" lleva a la lista de rubros de Turnos', async () => {
    const a = armar({ iaFalla: true });
    await hastaElRubro(a);
    await a.escribe('hago cosas lindas');
    expect(a.fila().paso).toBe('rubro_tipo');
    await a.escribe('Doy turnos', BOTON.TIPO_TURNOS);
    expect(a.ultimo()).toContain('[lista:');
    expect(a.ultimo()).toContain('ALTA_TURNOS_K_barberia');
    await a.escribe('Barbería', 'ALTA_TURNOS_K_barberia');
    expect(a.fila().paso).toBe('turnos_rubro');
  });

  // Con Turnos cerrado vale la regla de los rubros que el alta no crea (main, 18/12): se corta el alta y el pedido pasa al equipo.
  it('Turnos apagado: no ofrece Turnos, y a quien da turnos le dice que por acá todavía no y pasa el pedido al equipo', async () => {
    const a = armar({ turnos: false });
    await hastaElRubro(a, 'Hola, quiero crear mi agenda');
    // Sin Turnos, la presentación es la de siempre.
    expect(a.dichos[0]).toBe('Te armo tu tienda online acá mismo, en un par de minutos.');
    expect(a.dichos.join('\n')).not.toMatch(/turno|reservas/i);
    expect(a.fila().datos).not.toHaveProperty('pista');
    const llamadas = a.llm.streamChat.mock.calls.length;
    await a.escribe('soy barbero');
    expect(a.canal.otroRubro).toHaveBeenCalledWith(expect.anything(), 'turnos', expect.anything());
    expect(a.fila().estado).toBe('CANCELADA');
    expect(a.llm.streamChat.mock.calls.length).toBe(llamadas); // sin gastar IA
  });

  it('si Turnos se apaga en el medio, no crea el negocio y lo pasa al equipo', async () => {
    const a = armar();
    await hastaElRubro(a);
    await a.escribe('soy barbero');
    await a.escribe('Sí, así', BOTON.SERVICIOS_SI);
    await a.escribe('Solo yo', BOTON.TAMANO_UNO);
    await a.escribe('Así está bien', BOTON.HORARIO_SI);
    await a.escribe('A domicilio', BOTON.LUGAR_DOMICILIO);
    await a.escribe('lucho@gmail.com');
    a.modulos.turnos = false;
    await a.escribe('Acepto', BOTON.ACEPTO);
    expect(a.suscripciones.crearNegocioDePrueba).not.toHaveBeenCalled();
    expect(a.canal.derivar).toHaveBeenCalled();
    expect(a.fila().estado).toBe('ABANDONADA');
  });
});

describe('Alta de Turnos por WhatsApp: cada rubro', () => {
  /** Hasta los servicios de un rubro, elegido de la lista. */
  async function hastaServicios(key: string, porWhatsapp = false) {
    const a = armar();
    if (porWhatsapp) Object.assign(a.canal, { duenosPorWhatsapp: true });
    await a.empieza('crear mi agenda');
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Lo de Lucho');
    await a.escribe('Sí, ese', BOTON.LINK_SI);
    expect(a.ultimo()).toContain('¿A qué te dedicás?');
    a.fila().paso = 'turnos_rubro_lista';
    await a.escribe('', `ALTA_TURNOS_K_${key}`);
    return a;
  }

  it('la lista llega a los 23 tocando, de a 10 filas y sin repetir', async () => {
    const a = armar();
    await a.empieza('crear mi agenda');
    a.fila().paso = 'turnos_rubro_lista';
    const ids: string[] = [];
    for (const boton of [undefined, BOTON.TURNOS_LISTA_MAS, BOTON.TURNOS_LISTA_MAS_2]) {
      if (boton) await a.escribe('', boton);
      else await a.empieza();
      ids.push(...a.ultimo().replace(/.*\[lista: |\]$/gs, '').split('|'));
    }
    const rubros = ids.filter((x) => x.startsWith('ALTA_TURNOS_K_')).map((x) => x.replace('ALTA_TURNOS_K_', ''));
    expect([...rubros].sort()).toEqual(RUBROS_TURNOS.map((r) => r.key).sort());
    expect(ids).toContain(BOTON.TURNOS_LISTA_OTRO);
    expect(ids).toContain(BOTON.TURNOS_LISTA_PRODUCTOS);
  });

  it.each(RUBROS_TURNOS.map((r) => [r.key]))('%s: de punta a punta, con sus palabras y su tamaño', async (key) => {
    const rubro = rubroTurnos(key)!;
    const a = await hastaServicios(key, true);
    expect(a.ultimo()).toContain(`Te anoto como *${rubro.label}*`);
    for (const s of rubro.servicios) expect(a.ultimo()).toContain(s.nombre);
    await a.escribe('Sí, así', BOTON.SERVICIOS_SI);
    expect(a.ultimo()).toContain(preguntaDeTamano(rubro));
    await a.escribe('somos 3');
    expect(a.fila().paso).toBe('turnos_horario');
    await a.escribe('Así está bien', BOTON.HORARIO_SI);
    expect(a.ultimo()).toContain(`¿Dónde atendés a tus ${genteDe(rubro)}?`);
    await a.escribe('A domicilio', BOTON.LUGAR_DOMICILIO);
    if (rubro.sena > 0) await a.escribe('Con seña', BOTON.SENA_SI);
    await a.escribe('lucho@gmail.com');
    await a.escribe('Acepto', BOTON.ACEPTO);
    const pedido = a.suscripciones.crearNegocioDePrueba.mock.calls[0][0];
    expect(pedido.turnos.alta).toMatchObject({ rubro: key, plan: 'equipo', senaPorcentaje: rubro.sena, agenda: { tipo: rubro.modo === 'profesional' ? 'PROFESIONAL' : 'ESPACIO' } });
    const todo = a.dichos.join('\n');
    expect(todo).toContain(`Hasta 5 ${unidadesDe(rubro)[1]}`);
    expect(todo).toContain('va el plan Equipo');
    expect(todo).not.toMatch(/tienda|producto|undefined/i);
    if (rubro.familia === 'salud') expect(todo).not.toMatch(/tus clientes/i);
    // El último mensaje es el primer paso, y queda guardado para seguir por este chat.
    expect(a.ultimo()).toContain('[PASO_SERVICIOS_OK|PASO_PANEL|PASO_LUEGO]');
    expect(a.duenos.empezarPrimerosPasos).toHaveBeenCalledWith('negocio-1', NUMERO, expect.objectContaining({ paso: 'servicios', salteados: [] }));
  });

  it('a quien ya dijo a qué se dedica no se le vuelve a preguntar', async () => {
    const a = armar();
    await a.svc.empezar({ businessId: EMPRESA, conversationId: 'c', customerId: 'cli-1', messageId: 'm', waId: NUMERO, esTexto: true, texto: 'soy psicóloga' }, a.canal, { turnos: true });
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Lo de Ana');
    await a.escribe('Sí, ese', BOTON.LINK_SI);
    expect(a.ultimo()).toContain('Te anoto como *Psicología*');
  });

  it('al activarlo en una charla de Turnos se presenta con eso y pide el nombre', async () => {
    const a = armar();
    await a.svc.empezar({ businessId: EMPRESA, conversationId: 'c', customerId: 'cli-1', messageId: 'm', waId: NUMERO, esTexto: false, texto: '' }, a.canal, { turnos: true, rubroTurnos: 'spa', alActivar: true });
    expect(a.dichos.join('\n')).toContain('tu página de reservas');
    expect(a.dichos.join('\n')).not.toMatch(/tienda/i);
    expect(a.ultimo()).toContain('¿cómo se llama tu negocio?');
    await a.escribe('Relax');
    await a.escribe('Sí, ese', BOTON.LINK_SI);
    expect(a.ultimo()).toContain('Te anoto como *Spa y masajes*');
  });

  it('si los servicios los escribió él, el primer paso es el email', async () => {
    const a = await hastaServicios('barberia', true);
    await a.escribe('Cambiar servicios', BOTON.SERVICIOS_CAMBIAR);
    await a.escribe('Corte, 30 min, 15000');
    await a.escribe('Sí, así', BOTON.SERVICIOS_SI);
    await a.escribe('Solo yo', BOTON.TAMANO_UNO);
    await a.escribe('Así está bien', BOTON.HORARIO_SI);
    await a.escribe('A domicilio', BOTON.LUGAR_DOMICILIO);
    await a.escribe('lucho@gmail.com');
    await a.escribe('Acepto', BOTON.ACEPTO);
    expect(a.duenos.empezarPrimerosPasos).toHaveBeenCalledWith('negocio-1', NUMERO, expect.objectContaining({ paso: 'email', salteados: ['servicios'] }));
    expect(a.ultimo()).toContain('confirmemos tu email');
  });

  it('entiende el tamaño escrito', () => {
    for (const t of ['solo yo', 'Sola', 'trabajo solo', '1', 'una sola', 'yo']) expect([t, tamanoDeTexto(t)]).toEqual([t, 'independiente']);
    for (const t of ['somos 3', 'dos cabinas', 'De 2 a 5', 'cinco', 'solo somos 2']) expect([t, tamanoDeTexto(t)]).toEqual([t, 'equipo']);
    for (const t of ['somos 8', 'más de 5', 'más de cinco', 'doce']) expect([t, tamanoDeTexto(t)]).toEqual([t, 'centro']);
    for (const t of ['yo y mi socia', 'varios', 'no sé', 'depende del día y de la época del año']) expect([t, tamanoDeTexto(t)]).toEqual([t, null]);
  });
});
