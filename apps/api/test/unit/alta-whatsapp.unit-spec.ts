import { AltaWhatsappService, BOTON, esPedidoDeAlta, type CanalDeAlta } from '../../src/marketing/whatsapp-ventas/alta/alta-whatsapp.service';
import { RUBROS_COMUNES, aSubdominio, nombrePermitido, rubrosDeRespuesta, rubrosPorPalabras } from '../../src/marketing/whatsapp-ventas/alta/rubros';
import { condiciones } from '../../src/marketing/whatsapp-ventas/alta/textos';

// Alta de tiendas por WhatsApp (docs/producto/ALTA-POR-WHATSAPP.md, Etapa 1): la charla paso a paso contra una base en
// memoria, sin WhatsApp ni IA reales.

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
      if (cond.gte || cond.lte) {
        return actual instanceof Date && (!cond.gte || actual >= cond.gte) && (!cond.lte || actual <= cond.lte);
      }
    }
    return actual === v;
  });
}

function armar(o: { iaResponde?: string; iaDuda?: string; iaFalla?: boolean; emailUsado?: boolean; subdominioUsado?: boolean; creadasHoy?: number; tope?: string; crearFalla?: boolean } = {}) {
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
    findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => filas.filter((f) => coincide(f, where)).map((f) => ({ ...f, datos: { ...f.datos } }))),
    count: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const reales = filas.filter((f) => coincide(f, where)).length;
      return where.creadaAt ? reales + (o.creadasHoy ?? 0) : reales;
    }),
  };
  const prisma = {
    altaWhatsapp,
    customer: { findFirst: jest.fn().mockResolvedValue({ firstName: 'Lucía' }) },
    member: { findFirst: jest.fn().mockResolvedValue({ id: 'miembro-1' }) },
  };
  const config = {
    get: jest.fn((k: string) => ({ FRONTEND_URL: 'https://www.orbita.site', ALTA_WHATSAPP_DIAS_PRUEBA: '25', ALTA_WHATSAPP_TOPE_DIARIO: o.tope ?? '30' } as Record<string, string>)[k]),
  };
  const vence = new Date('2027-01-02T12:00:00Z');
  const suscripciones = {
    ofertaPublica: jest.fn().mockResolvedValue({ list: { base: 16500, avanzado: 21700 }, campaign: { priceBase: 9900, priceAdvanced: 13900, months: 3 } }),
    crearNegocioDePrueba: o.crearFalla
      ? jest.fn().mockRejectedValue(new Error('subdominio tomado'))
      : jest.fn().mockResolvedValue({ businessId: 'tienda-1', memberId: 'miembro-1', subdomain: 'ropalucia', vence }),
    comoPagar: jest.fn(async (id: string) => ({ nombre: 'Ropa Lucía', esPrueba: true, alDia: false, pausada: false, vence, hasta: new Date(vence.getTime() + 7 * 86_400_000), link: `https://orbita.site/activar/tok-${id}` })),
    pruebasVencidas: jest.fn().mockResolvedValue([]),
  };
  const onboarding = {
    suggestSubdomains: jest.fn().mockResolvedValue(['ropalucia']),
    checkSubdomain: jest.fn().mockResolvedValue(o.subdominioUsado ? { available: false, reason: 'Ese link ya está usado' } : { available: true }),
    checkEmail: jest.fn().mockResolvedValue({ available: !o.emailUsado }),
  };
  const auth = { crearAccesoPorWhatsapp: jest.fn().mockResolvedValue({ email: 'lu@gmail.com', code: '123456' }) };
  const llm = {
    streamChat: jest.fn(async function* (pedido: { messages: { role: string; content: string }[] }) {
      if (o.iaFalla) throw new Error('caída');
      // Dos usos de la IA en el alta: interpretar una respuesta con sus palabras (el prompt dice el paso) o clasificar el rubro.
      const esDuda = pedido.messages[0].content.includes('Paso actual');
      yield { type: 'text', chunk: esDuda ? (o.iaDuda ?? '{"opcion":null,"respuesta":null}') : (o.iaResponde ?? '{"rubros":["indumentaria"]}') };
      yield { type: 'done' };
    }),
  };
  const svc = new AltaWhatsappService(prisma as never, config as never, suscripciones as never, onboarding as never, auth as never, llm as never);

  const dichos: string[] = [];
  const canal = {
    escribiendo: jest.fn().mockResolvedValue(undefined),
    texto: jest.fn(async (_m: unknown, t: string) => void dichos.push(t)),
    botones: jest.fn(async (_m: unknown, t: string, b: { id: string }[]) => void dichos.push(`${t} [${b.map((x) => x.id).join('|')}]`)),
    lista: jest.fn(async (_m: unknown, t: string) => void dichos.push(`${t} [lista]`)),
    derivar: jest.fn(async (_m: unknown, _motivo: string, t: string[]) => void dichos.push(...t)),
    avisarAlEquipo: jest.fn().mockResolvedValue(undefined),
  } satisfies Record<Exclude<keyof CanalDeAlta, 'duenosPorWhatsapp'>, jest.Mock>;
  const msg = (texto: string, opcionId?: string) => ({
    businessId: EMPRESA, conversationId: 'conv-1', customerId: 'cli-1', messageId: `m-${Math.random()}`, waId: NUMERO, esTexto: true, texto, opcionId,
  });
  /** Manda un mensaje como si lo escribiera la persona; devuelve si lo atendió el alta. */
  const escribe = (texto: string, opcionId?: string) => svc.atender(msg(texto, opcionId), canal);
  const empieza = () => svc.empezar(msg('Crear mi tienda'), canal);
  const ultimo = () => dichos[dichos.length - 1] ?? '';
  return { svc, filas, prisma, suscripciones, onboarding, auth, llm, canal, dichos, escribe, empieza, ultimo, vence };
}

/** Lleva el alta hasta los términos con respuestas válidas. */
async function hastaTerminos(a: ReturnType<typeof armar>) {
  await a.empieza();
  await a.escribe('Empezar', BOTON.EMPEZAR);
  await a.escribe('Ropa Lucía');
  await a.escribe('Sí, ese', BOTON.LINK_SI);
  await a.escribe('ropa de mujer');
  await a.escribe('Sí', BOTON.RUBRO_SI);
  await a.escribe('Carrito y pago', BOTON.MODO_FULL);
  await a.escribe('Lu@Gmail.com');
}

describe('Alta por WhatsApp: piezas', () => {
  it('reconoce el pedido de crear una tienda', () => {
    expect(esPedidoDeAlta('Hola, quiero crear mi tienda!')).toBe(true);
    expect(esPedidoDeAlta('Cómo hago para crear una tienda')).toBe(true);
    expect(esPedidoDeAlta('cuánto sale?')).toBe(false);
  });

  it('dice desde el primer mensaje los días gratis y el precio, con la campaña si hay', () => {
    const con = condiciones(25, { base: 16500, avanzado: 21700, campania: { base: 9900, avanzado: 13900, meses: 3 } }).join(' ');
    expect(con).toContain('25 días son gratis');
    expect(con).toMatch(/\$9\.900/);
    expect(con).toMatch(/\$16\.500/);
    const sin = condiciones(25, { base: 16500, avanzado: 21700, campania: null }).join(' ');
    expect(sin).not.toContain('lanzamiento');
    expect(sin).toMatch(/\$16\.500 por mes/);
  });

  it('arma subdominios válidos y frena nombres prohibidos sin falsos positivos', () => {
    expect(aSubdominio('Ropa Lucía & Cía!')).toMatch(/^[a-z0-9-]+$/);
    expect(aSubdominio('Ropa Lucía')).toBe('ropalucia');
    expect(nombrePermitido('Computadoras del Sur')).toBe(true);
    expect(nombrePermitido('La puta tienda')).toBe(false);
  });

  it('entiende los rubros por palabras y por la respuesta de la IA', () => {
    expect(rubrosPorPalabras('vendo zapatillas y ropa')).toEqual(expect.arrayContaining(['calzado', 'indumentaria']));
    expect(rubrosDeRespuesta('```json\n{"rubros":["indumentaria","inventado"]}\n```')).toEqual(['indumentaria']);
    expect(rubrosDeRespuesta('no sé')).toEqual([]);
    for (const k of RUBROS_COMUNES) expect(k).toMatch(/^[a-z]+$/);
  });
});

describe('Alta por WhatsApp: la charla', () => {
  it('de punta a punta: crea la tienda de prueba y manda el link de la tienda y el del panel', async () => {
    const a = armar();
    await hastaTerminos(a);
    expect(a.ultimo()).toContain(BOTON.ACEPTO);
    await a.escribe('Acepto', BOTON.ACEPTO);

    expect(a.suscripciones.crearNegocioDePrueba).toHaveBeenCalledWith({
      ownerName: 'Lucía', email: 'lu@gmail.com', businessName: 'Ropa Lucía', subdominio: 'ropalucia',
      subrubros: ['indumentaria'], modo: 'FULL', whatsapp: NUMERO, dias: 25,
    });
    const fila = a.filas[0];
    expect(fila).toMatchObject({ estado: 'CREADA', tiendaId: 'tienda-1', terminosVersion: expect.any(String) });
    expect(fila.terminosAceptadosAt).toBeInstanceOf(Date);
    const todo = a.dichos.join('\n');
    expect(todo).toContain('https://ropalucia.orbita.site');
    expect(todo).toContain('https://www.orbita.site/restablecer-contrasena?email=lu%40gmail.com&code=123456');
    expect(a.auth.crearAccesoPorWhatsapp).toHaveBeenCalledWith('miembro-1', 'tienda-1', 72);
    expect(a.ultimo()).toContain(BOTON.COMO_CARGO);
    expect(a.canal.avisarAlEquipo).toHaveBeenCalledTimes(1);
    // El resumen: rubro, modo, email, hasta cuándo es gratis y cuánto sale después (con la campaña).
    expect(todo).toContain('Indumentaria');
    expect(todo).toContain('Con carrito');
    expect(todo).toContain('Email de la cuenta: lu@gmail.com');
    expect(todo).toContain('2 de enero');
    expect(todo).toMatch(/\$9\.900 por mes los primeros 3 meses/);
    // El acceso: usuario, link para elegir la contraseña y por dónde entra después.
    expect(todo).toContain('Usuario: lu@gmail.com');
    expect(todo).toContain('https://www.orbita.site/login');
    // Primeros pasos: con carrito, cargar cómo cobra.
    expect(a.ultimo()).toContain('Configuración → Pagos');
    // La contraseña nunca pasa por el chat: la única línea que la nombra es la del link para elegirla.
    expect(todo.match(/contraseña: .*/gi)).toEqual(['Contraseña: la elegís vos con este link (vale 72 horas): https://www.orbita.site/restablecer-contrasena?email=lu%40gmail.com&code=123456']);
  });

  it('una pregunta en vez de "Empezar" deja el alta y la contesta el bot de ventas', async () => {
    const a = armar();
    await a.empieza();
    expect(await a.escribe('¿Y sirve para vender comida?')).toBe(false);
    expect(a.filas[0].estado).toBe('CANCELADA');
    // Sin alta en curso, el bot de ventas atiende lo demás.
    expect(await a.escribe('hola')).toBe(false);
  });

  it('"cancelar" en cualquier paso cierra el alta', async () => {
    const a = armar();
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    expect(await a.escribe('Cancelar')).toBe(true);
    expect(a.filas[0].estado).toBe('CANCELADA');
  });

  it('si vuelve a pedir la tienda a mitad de camino, retoma donde quedó', async () => {
    const a = armar();
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Ropa Lucía');
    await a.empieza();
    expect(a.filas).toHaveLength(1);
    expect(a.ultimo()).toContain(BOTON.LINK_SI);
  });

  it('elegir otro link: lo valida y, si está usado, lo dice', async () => {
    const a = armar({ subdominioUsado: true });
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Ropa Lucía');
    await a.escribe('Quiero otro', BOTON.LINK_OTRO);
    await a.escribe('lucia');
    expect(a.ultimo()).toContain('ya está usado');
    expect(a.filas[0].paso).toBe('link_propio');
  });

  it('si la IA no entiende el rubro (o se cae), usa palabras clave; si tampoco, muestra la lista', async () => {
    const a = armar({ iaFalla: true });
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Ropa Lucía');
    await a.escribe('Sí, ese', BOTON.LINK_SI);
    await a.escribe('zapatillas');
    expect(a.filas[0].datos.rubrosPropuestos).toEqual(['calzado']);

    const b = armar({ iaResponde: '{"rubros":[]}' });
    await b.empieza();
    await b.escribe('Empezar', BOTON.EMPEZAR);
    await b.escribe('Ropa Lucía');
    await b.escribe('Sí, ese', BOTON.LINK_SI);
    await b.escribe('cosas raras');
    expect(b.ultimo()).toContain('[lista]');
    await b.escribe('Hogar', 'ALTA_RUBRO_K_hogar');
    expect(b.filas[0].datos.rubros).toEqual(['hogar']);
    expect(b.filas[0].paso).toBe('modo');
  });

  it('un email que ya tiene cuenta no avanza y explica cómo entrar', async () => {
    const a = armar({ emailUsado: true });
    await hastaTerminos(a);
    expect(a.filas[0].paso).toBe('email');
    expect(a.ultimo()).toContain('https://www.orbita.site/login');
  });

  it('tres respuestas que no sirven seguidas pasan la charla al equipo', async () => {
    const a = armar();
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('x');
    await a.escribe('y');
    expect(a.canal.derivar).not.toHaveBeenCalled();
    await a.escribe('z');
    expect(a.canal.derivar).toHaveBeenCalledTimes(1);
    expect(a.filas[0].estado).toBe('ABANDONADA');
  });

  it('no acepta los términos: no crea nada', async () => {
    const a = armar();
    await hastaTerminos(a);
    await a.escribe('Ahora no', BOTON.NO_ACEPTO);
    expect(a.suscripciones.crearNegocioDePrueba).not.toHaveBeenCalled();
    expect(a.filas[0].estado).toBe('CANCELADA');
  });
});

describe('Alta por WhatsApp: respuestas con sus palabras y dudas', () => {
  /** Lleva el alta hasta "¿Cómo querés vender?". */
  async function hastaModo(a: ReturnType<typeof armar>) {
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Ropa Lucía');
    await a.escribe('Sí, ese', BOTON.LINK_SI);
    await a.escribe('ropa de mujer');
    await a.escribe('Sí', BOTON.RUBRO_SI);
  }

  it('pide una recomendación en vez de elegir: la contesta, vuelve a mostrar los botones y no cuenta como error', async () => {
    const a = armar({ iaDuda: '{"opcion":null,"respuesta":"Te conviene Solo catálogo: tus clientes ven todo y te consultan por WhatsApp, sin pagar en la tienda."}' });
    await hastaModo(a);
    await a.escribe('Osea si no deseo que mis clientes me pague sino que solo quiero que vean lo que tengo cual me recomiendas?');
    expect(a.dichos.slice(-2)).toEqual([
      'Te conviene Solo catálogo: tus clientes ven todo y te consultan por WhatsApp, sin pagar en la tienda.',
      `¿Cuál elegís? [${BOTON.MODO_FULL}|${BOTON.MODO_CATALOGO}]`,
    ]);
    expect(a.filas[0]).toMatchObject({ paso: 'modo', datos: expect.objectContaining({ fallos: 0, dudas: 1 }) });
    // La IA sabe el paso y las opciones, además de lo que sabe el bot de ventas.
    const prompt = a.llm.streamChat.mock.calls.at(-1)![0].messages[0].content;
    expect(prompt).toContain(BOTON.MODO_CATALOGO);
    expect(prompt).toContain('¿Cómo querés vender?');
    await a.escribe('Solo catálogo', BOTON.MODO_CATALOGO);
    expect(a.filas[0]).toMatchObject({ paso: 'email', datos: expect.objectContaining({ modo: 'SHOWCASE' }) });
  });

  it('una frase larga con negación no se toma por la palabra clave: la decide la IA', async () => {
    const a = armar({ iaDuda: `{"opcion":"${BOTON.MODO_CATALOGO}","respuesta":null}` });
    await hastaModo(a);
    await a.escribe('no quiero que me paguen por la página, solo mostrar');
    expect(a.filas[0]).toMatchObject({ paso: 'email', datos: expect.objectContaining({ modo: 'SHOWCASE' }) });
  });

  it('una opción inventada por la IA no vale: cuenta como respuesta que no sirve', async () => {
    const a = armar({ iaDuda: '{"opcion":"ALTA_ACEPTO","respuesta":null}' });
    await hastaModo(a);
    await a.escribe('mmm no sé bien todavía la verdad');
    expect(a.filas[0]).toMatchObject({ paso: 'modo', datos: expect.objectContaining({ fallos: 1 }) });
  });

  it('"no" escrito en el paso del link pide otro link (sin pasar por la IA)', async () => {
    const a = armar();
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Ropa Lucía');
    const consultas = a.llm.streamChat.mock.calls.length;
    await a.escribe('No');
    expect(a.filas[0].paso).toBe('link_propio');
    expect(a.llm.streamChat.mock.calls.length).toBe(consultas);
  });

  it('una pregunta en el paso del nombre no se vuelve el nombre de la tienda', async () => {
    const a = armar({ iaDuda: '{"opcion":null,"respuesta":"Es el nombre que van a ver tus clientes; lo podés cambiar después."}' });
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('¿Tiene que ser el nombre de mi local?');
    expect(a.filas[0].paso).toBe('nombre');
    expect(a.filas[0].datos.nombre).toBeUndefined();
    expect(a.dichos.at(-2)).toContain('lo podés cambiar después');
  });

  it('un nombre que empieza como pregunta ("Como en casa") se toma como nombre si la IA no ve una duda', async () => {
    const a = armar();
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Como en casa');
    expect(a.filas[0]).toMatchObject({ paso: 'link', datos: expect.objectContaining({ nombre: 'Como en casa' }) });
  });

  it('en los Términos la IA contesta dudas pero nunca acepta por la persona', async () => {
    const a = armar({ iaDuda: '{"opcion":"ALTA_ACEPTO","respuesta":"Son las reglas de uso de Órbita; las podés leer en el link."}' });
    await hastaTerminos(a);
    await a.escribe('qué dicen los términos? si está bien acepto');
    expect(a.suscripciones.crearNegocioDePrueba).not.toHaveBeenCalled();
    expect(a.filas[0].terminosAceptadosAt).toBeNull();
    expect(a.ultimo()).toBe(`¿Aceptás para crear tu tienda? [${BOTON.ACEPTO}|${BOTON.NO_ACEPTO}]`);
  });

  it('pasado el tope de dudas no se consulta más a la IA', async () => {
    const a = armar({ iaDuda: '{"opcion":null,"respuesta":"Cualquiera de las dos te sirve."}' });
    await hastaModo(a);
    for (let i = 0; i < 5; i++) await a.escribe('¿y cuál es mejor para mí?');
    const consultas = a.llm.streamChat.mock.calls.length;
    await a.escribe('¿y cuál es mejor para mí?');
    expect(a.llm.streamChat.mock.calls.length).toBe(consultas);
    expect(a.ultimo()).toContain('Elegí una de las dos opciones');
  });
});

describe('Alta por WhatsApp: recordatorio a quien la dejó por la mitad', () => {
  const haceHoras = (h: number) => new Date(Date.now() - h * 3_600_000);

  it('recuerda una sola vez, entre 20 y 23 h después, y vuelve a hacer la pregunta del paso', async () => {
    const a = armar();
    await a.empieza();
    await a.escribe('Empezar', BOTON.EMPEZAR);
    await a.escribe('Ropa Lucía');
    a.filas[0].updatedAt = haceHoras(21);

    const pendientes = await a.svc.paraRecordar(EMPRESA);
    expect(pendientes).toHaveLength(1);
    const m = { businessId: EMPRESA, conversationId: 'conv-1', customerId: 'cli-1', messageId: 'm-x', waId: NUMERO, esTexto: true };
    await a.svc.recordar(pendientes[0], m, a.canal);
    expect(a.dichos[a.dichos.length - 2]).toContain('¿seguimos con tu tienda?');
    expect(a.ultimo()).toContain(BOTON.LINK_SI);

    a.filas[0].updatedAt = haceHoras(21);
    expect(await a.svc.paraRecordar(EMPRESA)).toHaveLength(0);
  });

  it('no recuerda antes de las 20 h, después de las 23 h ni a quien no pasó de la presentación', async () => {
    const a = armar();
    await a.empieza();
    a.filas[0].updatedAt = haceHoras(21);
    expect(await a.svc.paraRecordar(EMPRESA)).toHaveLength(0);

    await a.escribe('Empezar', BOTON.EMPEZAR);
    a.filas[0].updatedAt = haceHoras(5);
    expect(await a.svc.paraRecordar(EMPRESA)).toHaveLength(0);
    a.filas[0].updatedAt = haceHoras(23.5);
    expect(await a.svc.paraRecordar(EMPRESA)).toHaveLength(0);
  });
});

describe('Alta por WhatsApp: frenos', () => {
  it('una tienda por número: si ya creó una, se la recuerda en vez de crear otra', async () => {
    const a = armar();
    await hastaTerminos(a);
    await a.escribe('Acepto', BOTON.ACEPTO);
    await a.empieza();
    expect(a.ultimo()).toContain('ropalucia.orbita.site');
    expect(a.filas).toHaveLength(1);
    expect(a.suscripciones.crearNegocioDePrueba).toHaveBeenCalledTimes(1);
  });

  it('con el tope diario lleno no crea y deriva al equipo', async () => {
    const a = armar({ creadasHoy: 30 });
    await hastaTerminos(a);
    await a.escribe('Acepto', BOTON.ACEPTO);
    expect(a.suscripciones.crearNegocioDePrueba).not.toHaveBeenCalled();
    expect(a.canal.derivar).toHaveBeenCalledTimes(1);
  });

  it('si falla la creación, lo dice y pasa la charla al equipo', async () => {
    const a = armar({ crearFalla: true });
    await hastaTerminos(a);
    await a.escribe('Acepto', BOTON.ACEPTO);
    expect(a.canal.derivar).toHaveBeenCalledTimes(1);
    expect(a.filas[0].estado).toBe('ABANDONADA');
    expect(a.auth.crearAccesoPorWhatsapp).not.toHaveBeenCalled();
  });

  it('el link del panel se reenvía solo a quien creó una tienda con ese número', async () => {
    const sinTienda = armar();
    expect(await sinTienda.escribe('no puedo entrar al panel')).toBe(false);
    expect(sinTienda.auth.crearAccesoPorWhatsapp).not.toHaveBeenCalled();

    const a = armar();
    await hastaTerminos(a);
    await a.escribe('Acepto', BOTON.ACEPTO);
    a.auth.crearAccesoPorWhatsapp.mockClear();
    expect(await a.escribe('mandame el link del panel')).toBe(true);
    expect(a.auth.crearAccesoPorWhatsapp).toHaveBeenCalledWith('miembro-1', 'tienda-1', 72);
  });

  it('"quiero pagar" manda el link de activación solo a quien creó una tienda con ese número', async () => {
    const sinTienda = armar();
    expect(await sinTienda.escribe('quiero pagar')).toBe(false);

    const a = armar();
    await hastaTerminos(a);
    await a.escribe('Acepto', BOTON.ACEPTO);
    expect(await a.escribe('Hola, ¿cómo pago el plan? quiero pagar')).toBe(true);
    expect(a.ultimo()).toContain('https://orbita.site/activar/tok-tienda-1');
  });

  it('"No quiero pagar" no manda el link: dice que no se cobra nada y hasta cuándo queda online', async () => {
    const a = armar();
    await hastaTerminos(a);
    await a.escribe('Acepto', BOTON.ACEPTO);
    expect(await a.escribe('No quiero pagar')).toBe(true);
    expect(a.ultimo()).toContain('no se te cobra nada');
    expect(a.ultimo()).toContain('9 de enero');
    expect(a.ultimo()).not.toContain('activar/');
  });

  it('el dueño que maneja otra tienda: el botón paga la que creó por WhatsApp, y una tienda de la web recibe su link sin sesión', async () => {
    const a = armar();
    await hastaTerminos(a);
    await a.escribe('Acepto', BOTON.ACEPTO);
    const deLaWeb = { nombre: 'Otra', esPrueba: false, alDia: false, pausada: false, vence: a.vence, hasta: a.vence, link: 'https://orbita.site/activar/tok-otra' };
    const dePrueba = { ...deLaWeb, nombre: 'Ropa Lucía', esPrueba: true, link: 'https://orbita.site/activar/tok-tienda-1' };
    a.suscripciones.comoPagar.mockImplementation(async (id: string) => (id === 'tienda-1' ? dePrueba : deLaWeb) as never);
    expect((await a.svc.atajoDelDueno(EMPRESA, 'otra', NUMERO, { texto: 'Quiero pagar' }))?.[0]).toContain('activar/tok-tienda-1');
    const web = (await a.svc.atajoDelDueno(EMPRESA, 'otra', '5491100000000', { texto: '¿cómo hago para pagar?' }))?.[0];
    expect(web).toContain('activar/tok-otra');
    expect(web).toContain('sin entrar al panel');
    expect(await a.svc.atajoDelDueno(EMPRESA, 'otra', '5491100000000', { texto: 'qué pedidos están pendientes de pago' })).toBeNull();
  });

  it('el aviso de prueba vencida se toma una sola vez por vencimiento, y si falla el envío se reintenta hasta 3 veces', async () => {
    const a = armar();
    await hastaTerminos(a);
    await a.escribe('Acepto', BOTON.ACEPTO);
    const vence = new Date('2027-01-02T12:00:00Z');
    a.suscripciones.pruebasVencidas.mockResolvedValue([{ businessId: 'tienda-1', vence }, { businessId: 'de-otro-lado', vence }]);
    const pendientes = () => a.svc.pruebasPorAvisar(EMPRESA, new Date('2027-01-02T13:00:00Z'));
    for (let i = 0; i < 3; i++) {
      const [p, ...resto] = await pendientes();
      expect(resto).toEqual([]);
      expect(await a.svc.tomarAviso(p.alta, vence)).toBe(true);
      expect(await pendientes()).toEqual([]);
      if (i < 2) await a.svc.soltarAviso(p.alta);
    }
    await a.svc.soltarAviso(a.filas[0] as never);
    expect(await pendientes()).toEqual([]);
    // Si se extiende la prueba, el vencimiento nuevo se avisa de nuevo.
    a.suscripciones.pruebasVencidas.mockResolvedValue([{ businessId: 'tienda-1', vence: new Date('2027-02-01T12:00:00Z') }]);
    expect(await pendientes()).toHaveLength(1);
  });

  it('dos corridas a la vez: una sola toma el aviso', async () => {
    const a = armar();
    await hastaTerminos(a);
    await a.escribe('Acepto', BOTON.ACEPTO);
    const vence = new Date('2027-01-02T12:00:00Z');
    a.suscripciones.pruebasVencidas.mockResolvedValue([{ businessId: 'tienda-1', vence }]);
    const [uno] = await a.svc.pruebasPorAvisar(EMPRESA, vence);
    a.filas[0].updatedAt = new Date(Date.now() + 1000); // la otra corrida ya la tomó
    expect(await a.svc.tomarAviso(uno.alta, vence)).toBe(false);
  });

  it('los botones del menú de ventas nunca los toma el alta', async () => {
    const a = armar();
    await a.empieza();
    expect(await a.escribe('Ver la demo', 'ORB_DEMO')).toBe(false);
  });
});
