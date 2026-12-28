import { CaptacionService, numeroDelLead, ordenDe } from '../../src/marketing/captacion/captacion.service';
import {
  BOTONES_CAPTACION, BOTONES_MISIONES, bloquesDeLaDemo, bloquesDeTiendaReal, VARIANTES, YA_TIENEN_WEB, VARIANTES_ANTERIORES, esExplicativa, quiereProbar, bloquesDeRespuesta, esBaja, esElUltimoBloque, esOfertaDeTienda, esRespuestaAutomatica, loVaAPensar, mensajeDeVariante, plantillaDeVariante, preguntaElPrecio,
  SEGUNDOS, NAVIDAD, CIERRES, MUESTRAS, MUESTRA_SEGUNDO, CIERRE_DEMO, elegirVariante, laQueMenosSalio, seAdapta, type Variante,
} from '../../src/marketing/captacion/mensajes';
import { esFechaSinEnvios, leerResenas, puntajeDelLead, tieneWebPropia, tipoDeTienda, tocaSegundo } from '../../src/marketing/captacion/algoritmo';

// Martes 12/1/2027 a las 10:00 de Argentina.
const AHORA = new Date('2027-01-12T13:00:00.000Z');

const lead = (extra: Record<string, unknown> = {}) => ({
  id: 'l1', negocio: 'Tienda Uno', localidad: 'Puerto Iguazú', telefono: '03757 40-0001', whatsappUrl: null, permisoAt: new Date(), ...extra,
});

function armar(o: { cfg?: Record<string, unknown>; leads?: unknown[]; nuevosHoy?: number; ultimos?: { bajaAt: Date | null }[]; lote?: Date[]; segundos?: unknown[]; plantillas?: unknown[]; calidad?: string; aRecordar?: unknown; conocidos?: string[]; muestra?: boolean } = {}) {
  const cfg = { activo: true, numero: 'pn-1', captacionActiva: true, captacionPorDia: 10, captacionPausa: null, captacionDesde: null, correosAviso: ['aviso@ejemplo.com'], socios: [], ...o.cfg };
  const lista = (x: unknown[] = []) => jest.fn().mockResolvedValue(x);
  const prisma = {
    business: { findFirst: jest.fn().mockResolvedValue({ id: 'emp' }) },
    marketingWhatsappBot: { findUnique: jest.fn().mockResolvedValue(cfg), update: jest.fn().mockResolvedValue({}) },
    whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE', phoneNumberId: 'pn-1' }), findMany: lista() },
    businessConfig: { findMany: lista((o.conocidos ?? []).map((whatsapp) => ({ whatsapp }))) },
    whatsappOwnerNumber: { findMany: lista() },
    altaWhatsapp: { findMany: lista(), count: jest.fn().mockResolvedValue(0) },
    customer: { findMany: lista(), findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'c1' }) },
    conversation: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'conv1' }) },
    message: { create: jest.fn().mockResolvedValue({}) },
    whatsappPlantillaEnviada: { findMany: jest.fn(async ({ where }: { where?: { estado?: string } }) => ((o.plantillas ?? []) as { estado?: string }[]).filter((p) => !where?.estado || p.estado === where.estado)) },
    marketingLead: {
      findMany: jest.fn(({ where, select }: { where?: { estado?: string; respondioAt?: unknown }; select?: Record<string, boolean> }) => Promise.resolve(
        where?.estado === 'NUEVO' ? (o.leads ?? [lead()])
          : where?.estado === 'CONTACTADO' ? (o.segundos ?? [])
            : select?.bajaAt ? (o.ultimos ?? [])
              : select?.envioAt ? (o.lote ?? []).map((envioAt) => ({ envioAt, recordatorioAt: null }))
                : [],
      )),
      findFirst: jest.fn().mockResolvedValue(o.aRecordar ?? null),
      count: jest.fn().mockResolvedValue(o.nuevosHoy ?? 0),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const whatsapp = {
    // Las de la muestra, en revisión: mientras tanto salen las de siempre. Con `muestra`, aprobadas.
    estadoPlantilla: jest.fn(async (_biz: string, nombre: string): Promise<{ estado: string } | null> => ({ estado: !o.muestra && nombre.includes('muestra') ? 'PENDING' : 'APPROVED' })),
    asegurarPlantilla: jest.fn(),
    calidadDelNumero: jest.fn().mockResolvedValue(o.calidad ?? 'GREEN'),
    enviarPlantilla: jest.fn().mockResolvedValue('wamid.1'),
  };
  const mail = { sendCustomEmail: jest.fn().mockResolvedValue(undefined) };
  const config = { get: jest.fn().mockReturnValue(undefined) };
  const svc = new CaptacionService(prisma as never, config as never, whatsapp as never, mail as never);
  return { svc, prisma, whatsapp, mail };
}

describe('Captación: los mensajes', () => {
  it('sin nombres propios y sin variables en las puntas (Meta las rechaza); H a N con sus tres botones', () => {
    for (const v of VARIANTES) {
      const p = plantillaDeVariante(v);
      if (v.botones) {
        expect(p.components.map((c) => c.type)).toEqual(['BODY', 'FOOTER', 'BUTTONS']);
        expect(p.components[2]).toEqual({ type: 'BUTTONS', buttons: v.botones.map((text) => ({ type: 'QUICK_REPLY', text })) });
        for (const b of v.botones) expect(b.length).toBeLessThanOrEqual(25); // el límite de Meta
      } else expect(p.components.map((c) => c.type)).toEqual(['BODY', 'FOOTER']);
    }
    const con = (botones: readonly string[]) => VARIANTES.filter((v) => v.botones === botones).map((v) => v.id).join('');
    expect([con(BOTONES_MISIONES), con(BOTONES_CAPTACION)]).toEqual(['KLMNP', '']); // las de antes no se mandan más
    expect(BOTONES_MISIONES).toEqual(['Quiero mi tienda', 'Ver demo', 'Ver tienda real']);
    for (const p of [...VARIANTES, ...SEGUNDOS, YA_TIENEN_WEB].map(plantillaDeVariante)) {
      const cuerpo = (p.components[0] as { text: string }).text;
      expect(cuerpo).not.toMatch(/^\{\{|\}\}[?!.]*$|Mateo/);
    }
  });

  it('cada variante se completa con los datos del comercio', () => {
    for (const v of VARIANTES) {
      const { texto, componentes } = mensajeDeVariante(v, { negocio: 'Tienda Uno', localidad: 'Eldorado' });
      // La que no lleva variables no manda componente de cuerpo (WhatsApp lo rechaza vacío).
      if (v.variables.length) expect(texto).toContain('Tienda Uno');
      else expect(componentes).toEqual([]);
      expect(texto).not.toContain('{{');
    }
  });

  it('las del 19/12 dicen que somos de Misiones y piden un «Quiero mi tienda»', () => {
    for (const v of VARIANTES.filter((x) => x.botones === BOTONES_MISIONES)) {
      const { texto } = mensajeDeVariante(v, { negocio: 'Tienda Uno', localidad: 'Eldorado' });
      expect(texto).toContain('Órbita, de Misiones');
      expect(texto).toContain('"Quiero mi tienda"');
      expect(texto).toContain('25 días gratis');
      // $10.000 es el Base: con el manejo por WhatsApp y los juegos (Avanzado) en el mismo texto, va "desde".
      if (texto.includes('$')) expect(texto).toContain('desde $10.000');
      expect(esExplicativa(texto)).toBe(true);
      expect(esOfertaDeTienda(texto)).toBe(true);
      expect(v.cuerpo.length).toBeLessThanOrEqual(1024);
    }
  });

  it('la tienda real sale del directorio; si no hay ninguna, va el directorio', () => {
    const con = bloquesDeTiendaReal({ tienda: { nombre: 'Tienda Uno', url: 'https://uno.test/' }, sitio: 'https://orbita.site', dias: 25 });
    expect(con[0]).toBe('Esta es una tienda real hecha con Órbita, Tienda Uno: https://uno.test/');
    expect(bloquesDeTiendaReal({ tienda: null, sitio: 'https://orbita.site/', dias: 25 })[0]).toContain('https://orbita.site/tiendas');
    expect(bloquesDeLaDemo({ demoTienda: 'https://t', demoPanel: 'https://p', dias: 25 }).at(-1)).toBe(con.at(-1));
  });

  it('las de antes explican qué es, cuánto sale y dónde vernos, y piden un «Quiero probar»', () => {
    const DE_ANTES = VARIANTES_ANTERIORES.slice(0, 6);
    for (const v of DE_ANTES) {
      const texto = mensajeDeVariante(v, { negocio: 'Tienda Uno', localidad: 'Eldorado' }).texto;
      expect(texto).toMatch(/WhatsApp/);
      expect(texto).toContain('panel en orbita.site');
      expect(texto).toMatch(/cupones/);
      expect(texto).toMatch(/plantillas/);
      expect(texto).toContain('instagram.com/orbita.site');
      expect(texto).toContain('25 días gratis');
      expect(texto).toContain('$10.000 por mes los primeros 3 meses');
      expect(esExplicativa(texto)).toBe(true);
      expect(esOfertaDeTienda(texto)).toBe(true);
      expect(v.cuerpo.length).toBeLessThanOrEqual(1024);
    }
    expect(DE_ANTES.map((v) => v.nombre)).toEqual(['orbita_captacion_h', 'orbita_captacion_i', 'orbita_captacion_j', 'orbita_captacion_e', 'orbita_captacion_f', 'orbita_captacion_g']);
    // Con botones, el cierre dice "toquen" y deja escribir; el resto del texto es el mismo.
    const [h, , , e] = DE_ANTES;
    expect(h.cuerpo).toContain('toquen "Quiero probar"');
    expect(h.cuerpo).toContain('escríbannos');
    expect(h.cuerpo.slice(0, h.cuerpo.lastIndexOf('\n\n'))).toBe(e.cuerpo.slice(0, e.cuerpo.lastIndexOf('\n\n')));
    expect(VARIANTES_ANTERIORES.slice(6).map((v) => mensajeDeVariante(v, { negocio: 'X', localidad: 'Y' }).texto).some(esExplicativa)).toBe(false);
  });

  it('a una explicativa, "quiero probar" o un sí corto arrancan; una frase con un si suelto o un no, no', () => {
    for (const t of ['Quiero probar', 'Quiero mi tienda', 'quiero probar!', 'Sí', 'dale', 'me interesa, cómo sigo?', 'Si quiero']) expect(quiereProbar(t)).toBe(true);
    for (const t of ['si me pasan el precio', 'no, gracias', 'no me interesa', 'cuánto sale?', 'ya tenemos página']) expect(quiereProbar(t)).toBe(false);
  });

  it('a la oferta de tienda un "no" es un no; a las preguntas de charla no', () => {
    const [a, b, c, d] = VARIANTES_ANTERIORES.slice(6).map((v) => mensajeDeVariante(v, { negocio: 'Tienda Uno', localidad: 'Eldorado' }).texto);
    expect([a, b].map(esOfertaDeTienda)).toEqual([false, false]);
    expect([c, d].map(esOfertaDeTienda)).toEqual([true, true]);
  });

  it('no suena a algo hecho a medida', () => {
    for (const v of VARIANTES) expect(v.cuerpo).not.toMatch(/armando|a medida|cómo quedaría/i);
  });

  it('las plantillas sin variables no llevan ejemplo (Meta lo rechaza)', () => {
    for (const v of VARIANTES) {
      const cuerpo = plantillaDeVariante(v).components[0] as { example?: unknown };
      expect('example' in cuerpo).toBe(v.variables.length > 0);
    }
  });

  it('a la respuesta van mensajes cortos; sin alta por chat no la ofrece', () => {
    const con = bloquesDeRespuesta({ demo: 'https://demo', sitio: 'https://www.orbita.site/', dias: 25, alta: true });
    expect(con).toHaveLength(5);
    expect(con[3]).toContain('quiero crear mi tienda');
    expect(esElUltimoBloque(con[4])).toBe(true);
    expect(con[4]).toContain('orbita.site. En los dos casos tienen 25 días gratis');
    expect(bloquesDeRespuesta({ demo: 'x', sitio: 'x', dias: 25, alta: false }).join(' ')).not.toContain('quiero crear');
  });

  it('distingue el saludo automático, el precio y el "lo pienso"', () => {
    expect(esRespuestaAutomatica('¡Gracias por comunicarte con Friki! En breve te respondemos')).toBe(true);
    expect(esRespuestaAutomatica('sí, todo el día preguntan precios')).toBe(false);
    // 21/12/2026: Pañalera de Garupá. Pasó por consulta y le llegó al equipo como una propuesta.
    expect(esRespuestaAutomatica('Hola, unite a nuestro Grupo de WhatsApp y entérate de todas las Ofertas https://chat.whatsapp.com/AbC123?s=cl')).toBe(true);
    expect(esRespuestaAutomatica('Sumate a nuestro canal de novedades')).toBe(true);
    expect(esRespuestaAutomatica('Este es un mensaje automático, estamos fuera del horario')).toBe(true);
    expect(esRespuestaAutomatica('Hola! quién habla? tenemos un grupo con clientas')).toBe(false);
    expect(esRespuestaAutomatica('Hola! Hacé tu pedido por acá https://unatienda.mitiendanube.com')).toBe(true);
    // El link solo, o "ya tenemos", lo manda una persona: lo contesta Orbi.
    expect(esRespuestaAutomatica('https://unatienda.mitiendanube.com')).toBe(false);
    expect(esRespuestaAutomatica('Ya tenemos tienda, miren nuestra página')).toBe(false);
    expect(preguntaElPrecio('¿cuánto sale?')).toBe(true);
    expect(preguntaElPrecio('sí, preguntan precios todo el día')).toBe(false);
    expect(loVaAPensar('lo voy a pensar')).toBe(true);
    expect(loVaAPensar('dale, mostrame')).toBe(false);
  });

  it('reconoce la baja y no confunde otras respuestas', () => {
    for (const t of ['BAJA', 'baja.', 'Dar de baja', 'no me escriban más', 'No, gracias', 'no me interesa', 'stop']) expect(esBaja(t)).toBe(true);
    for (const t of ['no', 'si', 'bajame los precios', 'no tengo tienda', '¿cuánto sale?']) expect(esBaja(t)).toBe(false);
  });

  it('arma el número de un celular cargado con 15 y ordena Iguazú primero', () => {
    expect(numeroDelLead({ telefono: '03757 15-40-0001', whatsappUrl: 'https://wa.me/5493757400001' })).toBe('5493757400001');
    expect(numeroDelLead({ telefono: 'sin número', whatsappUrl: null })).toBeNull();
    expect(ordenDe('Puerto Iguazú')).toBeLessThan(ordenDe('Posadas'));
    expect(ordenDe('Apóstoles')).toBeGreaterThan(ordenDe('Oberá'));
  });
});

describe('Captación: a quién primero y con qué mensaje', () => {
  it('lee las reseñas como las guarda el buscador de leads', () => {
    expect(leerResenas('4.6★ (20)')).toEqual({ calificacion: 4.6, cantidad: 20 });
    expect(leerResenas('5.0★')).toEqual({ calificacion: 5, cantidad: 1 });
    expect(leerResenas(null)).toBeNull();
  });

  it('una web propia es solo la suya: redes, WhatsApp y páginas de links no cuentan', () => {
    for (const w of [null, 'Sin sitio web', 'Solo Instagram', 'Solo Facebook (facebook.com/x)', 'WhatsApp (wa.me/549)', 'Beacons (beacons.ai/x)']) expect(tieneWebPropia(w)).toBe(false);
    for (const w of ['https://tienda.com.ar', 'www.sinfonia.com.ar']) expect(tieneWebPropia(w)).toBe(true);
  });

  it('ordena por reseñas, calificación, falta de web e Instagram, entre 0 y 100', () => {
    const p = (resenas: string | null, webActual: string | null = null, instagram: string | null = null) => puntajeDelLead({ resenas, webActual, instagram });
    expect(p('4.6★ (80)')).toBeGreaterThan(p('4.6★ (8)'));
    expect(p('4.8★ (80)')).toBeGreaterThan(p('3.2★ (80)'));
    expect(p('4.5★ (60)')).toBeGreaterThan(p('5.0★ (1)')); // un 5 con una sola reseña no gana
    expect(p('4.6★ (80)')).toBeGreaterThan(p('4.6★ (80)', 'https://tienda.com.ar'));
    expect(p(null, null, '@uno')).toBeGreaterThan(p(null));
    expect(p(null)).toBeGreaterThan(0);
    expect(p('5.0★ (5000)', null, '@uno')).toBeLessThanOrEqual(100);
  });

  it('reconoce el tipo de tienda por la categoría de Google', () => {
    const de = (s: string | null) => tipoDeTienda(s).nombre;
    for (const s of ['Tienda de ropa de mujer', 'Boutique', 'Lencería / Accesorios', 'Tienda de ropa infantil / mujer', 'Tienda de ropa de deportes']) expect(de(s)).toBe('Ropa');
    for (const s of ['Zapatería', 'Zapatería / Accesorios']) expect(de(s)).toBe('Calzado');
    for (const s of ['Joyería', 'Regalería', 'Tienda de accesorios de moda', 'Tienda de recuerdos / Regionales']) expect(de(s)).toBe('Regalos, joyería y accesorios');
    for (const s of ['Tienda de talles grandes', 'Tienda de ropa de tallas grandes']) expect(de(s)).toBe('Talles grandes');
    for (const s of ['Tienda de productos para mascotas', 'Tienda de alimentos para animales']) expect(de(s)).toBe('Mascotas');
    expect(de('Tienda de ropa infantil')).toBe('Ropa infantil');
    expect(de('Tienda de cubertería / Bazar')).toBe('Bazar');
    expect(de('Tienda de cuidado de la piel')).toBe('Cosmética');
    for (const s of ['Comercio / Showroom', 'Tienda de deportes', null]) expect(de(s)).toBe('Otras tiendas');
  });

  it('el mismo mensaje se adapta a cada tipo, y a Meta va una sola plantilla con ejemplos', () => {
    const p = VARIANTES.find(seAdapta)!;
    const para = (subrubro: string | null) => mensajeDeVariante(p, { negocio: 'Uno', localidad: 'Posadas', subrubro });
    expect(para('Zapatería').texto).toContain('En Uno les preguntan todo el día por mensaje qué números quedan?');
    expect(para('Zapatería').texto).toContain('cada cliente ve los modelos con los números que quedan y les hace el pedido');
    expect(para(null).texto).toContain('les preguntan todo el día por mensaje qué tienen y a cuánto?');
    expect(para('Boutique').componentes[0].parameters).toHaveLength(3);
    expect(JSON.stringify(plantillaDeVariante(p).components[0])).toContain('[["Nébula Moda","talles y precios","las prendas con sus talles y precios"]]');
    expect(mensajeDeVariante(SEGUNDOS[0], { negocio: 'Uno', localidad: 'Posadas', subrubro: 'Zapatería' }).texto).toContain('un link con los modelos con los números que quedan, para poner');
  });

  it('turna la que se adapta con las generales; si falta un grupo, usa el otro', () => {
    const ids = (vs: Variante[]) => Array.from({ length: 8 }, (_, i) => elegirVariante(vs, i)?.id).join('');
    expect(ids(VARIANTES)).toBe('PKPLPMPN');
    expect(ids(VARIANTES.filter(seAdapta))).toBe('PPPPPPPP');
    expect(ids(VARIANTES.filter((v) => !seAdapta(v)))).toBe('KKLLMMNN');
    expect(elegirVariante([], 0)).toBeUndefined();
  });

  it('en Navidad y Año Nuevo no sale nada', () => {
    expect(['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01'].every(esFechaSinEnvios)).toBe(true);
    expect(esFechaSinEnvios('2026-12-23')).toBe(false);
  });
});

describe('Captación: la tanda', () => {
  it('manda un mensaje y deja la charla guardada', async () => {
    const { svc, prisma, whatsapp } = armar();
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400001', 'orbita_captacion_k', expect.anything());
    expect(prisma.message.create).toHaveBeenCalled();
  });

  it('las cargadas a mano van antes que las de mejor puntaje, pero no sin permiso', async () => {
    const buena = lead({ id: 'buena', resenas: '4.8★ (200)', fuente: 'Google Maps auto' });
    const aMano = lead({ id: 'a-mano', telefono: '03757 40-0002', resenas: null, fuente: 'Manual (Mateo)' });
    const con = armar({ leads: [buena, aMano] });
    await con.svc.enviarTanda(AHORA);
    expect(con.whatsapp.enviarPlantilla.mock.calls[0][1]).toBe('5493757400002');
    const sin = armar({ leads: [buena, { ...aMano, permisoAt: null }] });
    await sin.svc.enviarTanda(AHORA);
    expect(sin.whatsapp.enviarPlantilla.mock.calls[0][1]).toBe('5493757400001');
  });

  it('le escribe primero a la de mejor puntaje, no a la más vieja', async () => {
    const { svc, whatsapp } = armar({ leads: [
      lead({ resenas: null }),
      lead({ id: 'l2', negocio: 'Tienda Dos', telefono: '03757 40-0002', localidad: 'Posadas', resenas: '4.7★ (90)' }),
    ] });
    await svc.enviarTanda(AHORA);
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400002', expect.anything(), expect.anything());
  });

  it('a la tarde hay otra tanda y las variantes se turnan', async () => {
    const tarde = new Date('2027-01-12T20:30:00.000Z'); // 17:30
    const { svc, whatsapp } = armar({ nuevosHoy: 1, lote: [AHORA] });
    await svc.enviarTanda(tarde);
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', expect.anything(), 'orbita_captacion_k', expect.anything());
  });

  it('si Meta no deja crear una, la tanda sale igual con las demás', async () => {
    const { svc, whatsapp } = armar();
    whatsapp.estadoPlantilla.mockImplementation(async (_biz: string, nombre: string) => (nombre.endsWith('_p') ? null : { estado: nombre.includes('muestra') ? 'PENDING' : 'APPROVED' }));
    whatsapp.asegurarPlantilla.mockRejectedValue(new Error('Meta: (#100) Invalid parameter'));
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', expect.anything(), 'orbita_captacion_k', expect.anything());
  });

  it('con las de la muestra aprobadas salen solo esas, una y una, y también el segundo mensaje', async () => {
    const { svc, whatsapp } = armar({ muestra: true });
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
    expect(MUESTRAS.map((v) => v.nombre)).toContain(whatsapp.enviarPlantilla.mock.calls[0][2]);
    const contactada = lead({ id: 'l9', envioAt: new Date('2027-01-05T13:00:00.000Z'), waId: '5493757400009', telefono: '3757 40-0009' });
    const conSegundo = armar({ muestra: true, leads: [], segundos: [contactada] });
    expect(await conSegundo.svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
    expect(conSegundo.whatsapp.enviarPlantilla.mock.calls[0][2]).toBe(MUESTRA_SEGUNDO.nombre);
  });

  it('espera a que Meta termine de revisar las nuevas: no salen las de antes ni una sola de las nuevas', async () => {
    const { svc, whatsapp } = armar();
    whatsapp.estadoPlantilla.mockImplementation(async (_biz: string, nombre: string) => ({ estado: nombre.endsWith('_n') || nombre.includes('muestra') ? 'PENDING' : 'APPROVED' }));
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 0, motivo: 'plantilla-en-revision' });
    whatsapp.estadoPlantilla.mockImplementation(async (_biz: string, nombre: string) => ({ estado: /_[k-p]$|muestra/.test(nombre) ? 'REJECTED' : 'APPROVED' }));
    expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 0, motivo: 'plantilla-sin-aprobar' });
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('arranca el lunes 21/12; antes solo le pide las plantillas a Meta, y en Nochebuena no sale', async () => {
    const antes = armar();
    antes.whatsapp.estadoPlantilla.mockResolvedValue(null);
    antes.whatsapp.asegurarPlantilla.mockResolvedValue({ estado: 'PENDING' });
    expect(await antes.svc.enviarTanda(new Date('2026-12-19T12:30:00.000Z'))).toEqual({ enviados: 0, motivo: 'fuera-de-fecha' });
    expect(antes.whatsapp.asegurarPlantilla).toHaveBeenCalledTimes(VARIANTES.length + SEGUNDOS.length + CIERRES.length + MUESTRAS.length + 4); // Navidad, la de quien ya tiene web, y el segundo y el vencimiento de la muestra
    expect(await armar().svc.enviarTanda(new Date('2026-12-24T12:30:00.000Z'))).toEqual({ enviados: 0, motivo: 'fuera-de-fecha' });
    expect(await armar().svc.enviarTanda(new Date('2026-12-21T21:00:00.000Z'))).toEqual({ enviados: 1 }); // lunes 18:00
  });

  it('Navidad: en revisión no frena nada; aprobada sale pareja con las otras cinco hasta Reyes', async () => {
    const lunes = new Date('2026-12-21T21:00:00.000Z');
    const enRevision = armar();
    enRevision.whatsapp.estadoPlantilla.mockImplementation(async (_b: string, n: string) => ({ estado: n === NAVIDAD.nombre || n.includes('muestra') ? 'PENDING' : 'APPROVED' }));
    expect(await enRevision.svc.enviarTanda(lunes)).toEqual({ enviados: 1 });
    expect(enRevision.whatsapp.enviarPlantilla.mock.calls[0][2]).toMatch(/_[k-p]$/);

    // Uno y uno: sale la que menos salió desde el arranque (lo que ya salió lo dice whatsapp_plantillas_enviadas).
    const usadas: string[] = [];
    for (let n = 0; n < 12; n++) {
      const t = armar({ plantillas: usadas.map((plantilla) => ({ plantilla })) });
      await t.svc.enviarTanda(new Date('2026-12-22T12:30:00.000Z'));
      usadas.push(t.whatsapp.enviarPlantilla.mock.calls[0][2]);
    }
    expect(usadas.map((u) => u.replace('orbita_captacion_', ''))).toEqual(['k', 'l', 'm', 'n', 'p', 'navidad', 'k', 'l', 'm', 'n', 'p', 'navidad']);
    // Si una ya salió de más (como la de Navidad mientras era la única), las otras la alcanzan.
    expect(laQueMenosSalio([...VARIANTES, NAVIDAD], { orbita_captacion_navidad: 9, orbita_captacion_k: 1 })?.id).toBe('L');

    const soloNavidad = armar();
    soloNavidad.whatsapp.estadoPlantilla.mockImplementation(async (_b: string, n: string) => ({ estado: n === NAVIDAD.nombre ? 'APPROVED' : 'REJECTED' }));
    await soloNavidad.svc.enviarTanda(new Date('2026-12-22T12:30:00.000Z'));
    expect(soloNavidad.whatsapp.enviarPlantilla.mock.calls[0][2]).toBe(NAVIDAD.nombre);

    const reyes = armar({ plantillas: VARIANTES.map((v) => ({ plantilla: v.nombre })) });
    await reyes.svc.enviarTanda(new Date('2027-01-06T12:30:00.000Z'));
    expect(reyes.whatsapp.enviarPlantilla.mock.calls[0][2]).toBe(NAVIDAD.nombre);
    const despues = armar();
    await despues.svc.enviarTanda(new Date('2027-01-07T12:30:00.000Z'));
    expect(despues.whatsapp.enviarPlantilla.mock.calls[0][2]).not.toBe(NAVIDAD.nombre);
    expect(despues.whatsapp.asegurarPlantilla).not.toHaveBeenCalledWith('emp', expect.objectContaining({ name: NAVIDAD.nombre }));

    const cierre = plantillaDeVariante(CIERRE_DEMO);
    expect(cierre.components.map((c) => c.type)).toEqual(['BODY', 'FOOTER', 'BUTTONS']);
    expect(JSON.stringify(cierre)).toContain('"text":"Sí, armala"');
    expect(mensajeDeVariante(CIERRE_DEMO, { negocio: 'Mia Mia Boutique', localidad: 'Posadas', subrubro: 'Boutique' }).texto)
      .toMatch(/^¿Qué te pareció la tienda de ejemplo\? La de Mia Mia Boutique puede quedar igual, mostrando las prendas con sus talles y precios\./);

    const p = plantillaDeVariante(NAVIDAD);
    expect(p.components.map((c) => c.type)).toEqual(['BODY', 'FOOTER', 'BUTTONS']);
    expect(NAVIDAD.cuerpo).toMatch(/^[^{]/);
    expect(NAVIDAD.cuerpo).toMatch(/[^}]$/);
    expect(esExplicativa(NAVIDAD.cuerpo)).toBe(true);
    expect(mensajeDeVariante(NAVIDAD, { negocio: 'Tienda Uno', localidad: 'Posadas' }).texto).toContain('queremos que Tienda Uno arranque el año');
  });

  it('sigue el plan de gastos: con 280 mensajes de diciembre y enero frena y avisa; en febrero, sin presupuesto cargado, también', async () => {
    const lleno = armar();
    lleno.prisma.marketingLead.count.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => ('envioAt' in where && !('OR' in where) ? 200 : 80));
    expect(await lleno.svc.enviarTanda(AHORA)).toEqual({ enviados: 0, motivo: 'presupuesto-agotado' });
    expect(lleno.prisma.marketingWhatsappBot.update.mock.calls[0][0].data.captacionPausa).toContain('280 mensajes');
    expect(lleno.mail.sendCustomEmail).toHaveBeenCalledTimes(1);
    expect(lleno.whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    const rango = lleno.prisma.marketingLead.count.mock.calls.map(([q]) => q.where).find((w) => 'envioAt' in w);
    expect(rango.envioAt).toEqual({ gte: new Date('2026-12-21T03:00:00.000Z'), lte: new Date('2027-02-01T02:59:59.999Z') });

    const casi = armar();
    casi.prisma.marketingLead.count.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => ('OR' in where ? 0 : 139));
    expect(await casi.svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });

    const febrero = armar();
    expect(await febrero.svc.enviarTanda(new Date('2027-02-02T12:30:00.000Z'))).toEqual({ enviados: 0, motivo: 'sin-presupuesto' });
    expect(febrero.prisma.marketingWhatsappBot.update.mock.calls[0][0].data.captacionPausa).toContain('Febrero: $43.000');
  });

  it('no escribe a quien no tiene permiso cargado', async () => {
    const { svc, whatsapp } = armar({ leads: [lead({ permisoAt: null })] });
    await svc.enviarTanda(AHORA);
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('no escribe a un número que ya es cliente', async () => {
    const { svc, whatsapp } = armar({ conocidos: ['+54 9 3757 40-0001'] });
    await svc.enviarTanda(AHORA);
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('apagada no le pide ninguna plantilla a Meta', async () => {
    const { svc, whatsapp } = armar({ cfg: { captacionActiva: false } });
    whatsapp.estadoPlantilla.mockResolvedValue(null);
    await svc.enviarTanda(AHORA);
    expect(whatsapp.asegurarPlantilla).not.toHaveBeenCalled();
  });

  it('respeta el cupo del día, el horario, el domingo, el apagado y la pausa', async () => {
    for (const [o, cuando] of [
      [{ nuevosHoy: 10 }, AHORA],
      [{}, new Date('2027-01-12T11:00:00.000Z')], // 08:00
      [{}, new Date('2027-01-12T19:30:00.000Z')], // 16:30
      [{}, new Date('2027-01-12T22:00:00.000Z')], // 19:00
      [{}, new Date('2027-01-17T13:00:00.000Z')], // domingo
      [{}, new Date('2027-12-24T13:00:00.000Z')], // Nochebuena
      [{ cfg: { captacionActiva: false } }, AHORA],
      [{ cfg: { captacionPausa: 'algo' } }, AHORA],
      [{ cfg: { activo: false } }, AHORA],
    ] as const) {
      const { svc, whatsapp } = armar(o);
      await svc.enviarTanda(cuando);
      expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    }
  });

  it('se frena sola si piden la baja 2 de los últimos o si Meta baja la calidad', async () => {
    for (const o of [{ ultimos: [{ bajaAt: new Date() }, { bajaAt: new Date() }, { bajaAt: null }] }, { calidad: 'YELLOW' }]) {
      const { svc, prisma, whatsapp, mail } = armar(o);
      expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 0, motivo: 'pausada' });
      expect(prisma.marketingWhatsappBot.update).toHaveBeenCalled();
      expect(mail.sendCustomEmail).toHaveBeenCalled();
      expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    }
  });

  describe('el lote de 40', () => {
    const lleno = (cuando: string) => Array.from({ length: 40 }, () => new Date(cuando));

    it('con 40 enviados no sale ninguno más y espera las respuestas', async () => {
      const { svc, prisma, whatsapp } = armar({ lote: lleno('2027-01-11T20:00:00.000Z') });
      expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 0, motivo: 'lote-esperando-respuestas' });
      expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
      expect(prisma.marketingWhatsappBot.update).not.toHaveBeenCalled();
    });

    it('a las 24 h sigue sola y manda el resultado de cada mensaje', async () => {
      const { svc, prisma, whatsapp, mail } = armar({
        lote: lleno('2027-01-18T12:55:00.000Z'),
        plantillas: [{ plantilla: 'orbita_captacion_k', waId: '5493757400001', estado: 'read' }, { plantilla: 'orbita_captacion_l', waId: '5493757400002', estado: 'failed' }],
      });
      expect(await svc.enviarTanda(new Date('2027-01-19T13:00:00.000Z'))).toEqual({ enviados: 1 });
      expect(prisma.marketingWhatsappBot.update).not.toHaveBeenCalled();
      expect(mail.sendCustomEmail).toHaveBeenCalledTimes(1);
      expect(mail.sendCustomEmail.mock.calls[0][2]).toContain('Terminó el lote: 2 enviados, 1 leídos, 0 respondieron');
      expect(mail.sendCustomEmail.mock.calls[0][2]).toContain('orbita_captacion_k: 1 enviados, 0 no llegaron, 1 leídos');
      expect(whatsapp.enviarPlantilla).toHaveBeenCalledTimes(1);
    });

    it('si el correo del lote falla, el mensaje igual cuenta como enviado', async () => {
      const { svc, mail } = armar({ lote: lleno('2027-01-18T12:55:00.000Z') });
      mail.sendCustomEmail.mockRejectedValue(new Error('sin red'));
      expect(await svc.enviarTanda(new Date('2027-01-19T13:00:00.000Z'))).toEqual({ enviados: 1 });
    });

    it('con el lote siguiente empezado sigue sin repetir el correo, y a los 80 vuelve a esperar', async () => {
      const uno = armar({ lote: [...lleno('2027-01-16T12:55:00.000Z'), new Date('2027-01-19T12:55:00.000Z')] });
      expect(await uno.svc.enviarTanda(new Date('2027-01-19T13:00:00.000Z'))).toEqual({ enviados: 1 });
      expect(uno.mail.sendCustomEmail).not.toHaveBeenCalled();
      const ochenta = armar({ lote: [...lleno('2027-01-16T12:55:00.000Z'), ...lleno('2027-01-19T12:55:00.000Z')] });
      expect(await ochenta.svc.enviarTanda(new Date('2027-01-19T13:00:00.000Z'))).toEqual({ enviados: 0, motivo: 'lote-esperando-respuestas' });
    });

    it('los domingos no sale nada, aunque el lote ya haya esperado', async () => {
      const { svc, whatsapp, mail } = armar({ lote: lleno('2027-01-15T12:55:00.000Z') });
      expect(await svc.enviarTanda(new Date('2027-01-17T13:00:00.000Z'))).toEqual({ enviados: 0, motivo: 'fuera-de-horario' });
      expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
      expect(mail.sendCustomEmail).not.toHaveBeenCalled();
    });

    it('seguir sola no afloja el freno: 2 bajas entre los últimos 20 la paran igual', async () => {
      const { svc, whatsapp, prisma } = armar({ lote: lleno('2027-01-18T12:55:00.000Z'), ultimos: [{ bajaAt: AHORA }, { bajaAt: AHORA }] });
      expect(await svc.enviarTanda(new Date('2027-01-19T13:00:00.000Z'))).toEqual({ enviados: 0, motivo: 'pausada' });
      expect(prisma.marketingWhatsappBot.update.mock.calls[0][0].data.captacionPausa).toMatch(/pidieron la baja/);
      expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    });

    it('lo enviado antes de volver a prenderla no cuenta para el lote nuevo', async () => {
      const { svc } = armar({ cfg: { captacionDesde: new Date('2027-01-18T12:00:00.000Z') }, lote: lleno('2027-01-12T13:00:00.000Z') });
      expect(await svc.enviarTanda(new Date('2027-01-19T13:00:00.000Z'))).toEqual({ enviados: 1 });
    });
  });

  describe('el segundo mensaje', () => {
    const contactada = { ...lead({ id: 'l2', negocio: 'Tienda Dos' }), waId: '5493757400002', envioAt: new Date('2027-01-06T13:00:00.000Z'), recordatorioAt: null };

    it('sale cuando no quedan tiendas nuevas, y queda anotado', async () => {
      const { svc, prisma, whatsapp } = armar({ leads: [], segundos: [contactada] });
      expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
      expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400002', 'orbita_captacion_s', expect.anything());
      expect(prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { recordatorioAt: AHORA } }));
    });

    it('se intercala con las nuevas: de cada 7, 3 son segundos, y si faltan de unos van los otros', async () => {
      const lote = { primeros: 0, segundos: 0 };
      const orden = Array.from({ length: 280 }, () => { const s = tocaSegundo(lote); lote[s ? 'segundos' : 'primeros'] += 1; return s ? 'S' : 'N'; }).join('');
      expect(orden.slice(0, 7)).toBe('NNSNSNS');
      expect(lote).toEqual({ primeros: 160, segundos: 120 });

      const conDos = armar({ segundos: [contactada], lote: [AHORA, AHORA] });
      await conDos.svc.enviarTanda(AHORA);
      expect(conDos.whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400002', 'orbita_captacion_s', expect.anything());
      const sinSegundos = armar({ lote: [AHORA, AHORA] });
      await sinSegundos.svc.enviarTanda(AHORA);
      expect(sinSegundos.whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400001', expect.stringMatching(/_[k-p]$/), expect.anything());
    });

    it('pide 5 días desde lo último, sin respuesta ni baja, y el recordatorio viejo no lo impide', async () => {
      const { svc, prisma } = armar({ leads: [], segundos: [] });
      await svc.enviarTanda(AHORA);
      const where = prisma.marketingLead.findMany.mock.calls.map(([q]) => q.where as Record<string, unknown>).find((w) => w.estado === 'CONTACTADO');
      const hasta = new Date('2027-01-07T13:00:00.000Z');
      expect(where).toMatchObject({ envioAt: { lte: hasta }, respondioAt: null, bajaAt: null, envioError: null, OR: [{ recordatorioAt: null }, { recordatorioAt: { lt: new Date('2026-12-21T03:00:00.000Z') } }] });
    });

    describe('a quien ya tiene página web', () => {
      const conWeb = { ...contactada, webActual: 'tiendados.com.ar' };
      const W = 'orbita_captacion_ya_tienen_web';

      it('le va su mensaje en lugar del segundo de siempre', async () => {
        const { svc, whatsapp } = armar({ leads: [], segundos: [conWeb] });
        expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 1 });
        expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400002', W, expect.anything());
      });

      it('una sola vez: si ya la recibió, no va ninguna más', async () => {
        const { svc, whatsapp } = armar({ leads: [], segundos: [conWeb], plantillas: [{ plantilla: W, waId: '5493757400002' }] });
        expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 0, motivo: 'sin-pendientes' });
        expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
      });

      it('si ya se sabe, va como primer mensaje; sin aprobar, espera y pasa la siguiente', async () => {
        const nuevaConWeb = lead({ webActual: 'tiendauno.com.ar', resenas: '5.0★ (300)' });
        const a = armar({ leads: [nuevaConWeb] });
        await a.svc.enviarTanda(AHORA);
        expect(a.whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400001', W, expect.anything());

        const b = armar({ leads: [nuevaConWeb, lead({ id: 'l3', telefono: '03757 40-0003' })] });
        b.whatsapp.estadoPlantilla.mockImplementation(async (_biz: string, nombre: string) => ({ estado: nombre === W || nombre.includes('muestra') ? 'PENDING' : 'APPROVED' }));
        await b.svc.enviarTanda(AHORA);
        expect(b.whatsapp.enviarPlantilla).toHaveBeenCalledTimes(1);
        expect(b.whatsapp.enviarPlantilla).toHaveBeenCalledWith('emp', '5493757400003', 'orbita_captacion_k', expect.anything());
      });
    });

    it('no le escribe a quien ya es cliente', async () => {
      const { svc, whatsapp } = armar({ leads: [], segundos: [contactada], conocidos: ['3757 400002'] });
      expect(await svc.enviarTanda(AHORA)).toEqual({ enviados: 0, motivo: 'sin-pendientes' });
      expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    });
  });

  it('un rechazo general de Meta frena; uno del número solo lo anota', async () => {
    const general = armar();
    general.whatsapp.enviarPlantilla.mockRejectedValue(Object.assign(new Error('pago'), { code: 131042 }));
    await general.svc.enviarTanda(AHORA);
    expect(general.prisma.marketingWhatsappBot.update).toHaveBeenCalled();

    const delNumero = armar();
    delNumero.whatsapp.enviarPlantilla.mockRejectedValue(Object.assign(new Error('no entregable'), { code: 131026 }));
    await delNumero.svc.enviarTanda(AHORA);
    expect(delNumero.prisma.marketingWhatsappBot.update).not.toHaveBeenCalled();
    expect(delNumero.prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { envioError: 'no entregable' } }));
  });
});

describe('Captación: las respuestas', () => {
  it('después de la baja, un saludo de cierre no se contesta; un hola o una pregunta sí', async () => {
    const lead = (min: number) => ({ aRecordar: { id: 'l1', estado: 'NO_CONTACTAR', respondioAt: AHORA, bajaAt: new Date(AHORA.getTime() - min * 60_000) } });
    for (const t of ['Saludos', 'gracias!', '👍']) expect(await armar(lead(0)).svc.alResponder('5493757400001', t, AHORA)).toBe('despedida');
    for (const t of ['Hola', '¿cuánto sale?']) expect(await armar(lead(0)).svc.alResponder('5493757400001', t, AHORA)).toBe('contactado');
    expect(await armar(lead(3 * 1440)).svc.alResponder('5493757400001', 'Buenas tardes', AHORA)).toBe('contactado');
  });

  it('una baja deja el lead en "no contactar"', async () => {
    const { svc, prisma } = armar({ aRecordar: { id: 'l1', estado: 'CONTACTADO', respondioAt: null, bajaAt: null } });
    expect(await svc.alResponder('5493757400001', 'BAJA', AHORA)).toBe('baja');
    expect(prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estado: 'NO_CONTACTAR' }) }));
  });

  it('el saludo automático del comercio no cuenta como respuesta', async () => {
    const { svc, prisma } = armar({ aRecordar: { id: 'l1', estado: 'CONTACTADO', respondioAt: null, bajaAt: null } });
    expect(await svc.alResponder('5493757400001', 'Gracias por escribirnos, a la brevedad te contestamos', AHORA)).toBe('automatica');
    expect(prisma.marketingLead.updateMany).not.toHaveBeenCalled();
  });

  it('si pasan el link de su página queda en el lead, aunque lo mande el contestador', async () => {
    const { svc, prisma } = armar({ aRecordar: { id: 'l1', estado: 'CONTACTADO', respondioAt: null, bajaAt: null, webActual: 'Solo Instagram' } });
    expect(await svc.alResponder('5493757400001', 'Gracias por escribirnos! Mirá todo en https://www.unatienda.com.ar/', AHORA)).toBe('automatica');
    expect(prisma.marketingLead.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.marketingLead.updateMany).toHaveBeenCalledWith({ where: { id: 'l1' }, data: { webActual: 'unatienda.com.ar' } });
  });

  it('un texto que llega a los segundos de la plantilla es automático; un botón no', async () => {
    const recien = { id: 'l1', estado: 'CONTACTADO', respondioAt: null, bajaAt: null, envioAt: new Date(AHORA.getTime() - 5_000), recordatorioAt: null };
    const a = armar({ aRecordar: recien });
    expect(await a.svc.alResponder('5493757400001', 'Hola! En qué te podemos ayudar?', AHORA)).toBe('automatica');
    expect(a.prisma.marketingLead.updateMany).not.toHaveBeenCalled();
    const b = armar({ aRecordar: recien });
    expect(await b.svc.alResponder('5493757400001', 'Quiero mi tienda', AHORA)).toBe('primera');
    const despues = armar({ aRecordar: { ...recien, envioAt: new Date(AHORA.getTime() - 60_000) } });
    expect(await despues.svc.alResponder('5493757400001', 'Hola! quién habla?', AHORA)).toBe('primera');
  });

  it('si Orbi ve que la primera respuesta era automática, el lead vuelve a quedar sin respuesta', async () => {
    const { svc, prisma } = armar();
    await svc.noFueRespuesta('5493757400001', AHORA);
    expect(prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ estado: 'RESPONDIO', respondioAt: { gte: AHORA } }),
      data: { respondioAt: null, estado: 'CONTACTADO' },
    }));
  });

  it('la primera respuesta lo marca como respondido', async () => {
    const { svc, prisma } = armar({ aRecordar: { id: 'l1', estado: 'CONTACTADO', respondioAt: null, bajaAt: null } });
    expect(await svc.alResponder('543757400001', 'contame más', AHORA)).toBe('primera');
    expect(prisma.marketingLead.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estado: 'RESPONDIO' }) }));
  });
});
