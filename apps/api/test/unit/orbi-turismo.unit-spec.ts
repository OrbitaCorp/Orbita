import 'reflect-metadata';
import {
  ActualizarSobreNosotrosTurismoTool,
  CambiarPlantillaTurismoTool,
  GestionarChoferesTurismoTool,
  GestionarVehiculosTurismoTool,
  ListarTestimoniosTool,
  ModerarTestimonioTool,
} from '../../src/orbi/tools/definitions/turismo.tools';
import { OrbiSurface } from '../../src/orbi/dto/orbi-chat.dto';
import { OrbiParaElDuenoService, contextoTurismoWhatsapp, limpiarResumenParaWhatsapp } from '../../src/orbi/whatsapp/orbi-para-el-dueno.service';
import { aplicarCambios, borradorVacio, resumenDelBorrador } from '../../src/whatsapp/whatsapp-dueno-borrador';
import {
  WhatsappAsistenteDelDuenoService,
  esCambioDeFotoEnBorrador,
  esFotoParaChofer,
  esFotoParaFlota,
  esFotoParaSobreNosotros,
  esPedidoDeCarga,
  ultimoMensajePidioFotoChofer,
  ultimoMensajePidioFotoFlota,
  ultimoMensajePidioFotoSobreNosotros,
} from '../../src/whatsapp/whatsapp-dueno-asistente';
import { MENSAJE_DERIVADO_A_HUMANO } from '../../src/whatsapp/whatsapp-dueno-feedback';
import { HerramientasDelDueno } from '../../src/whatsapp/whatsapp-dueno-tools';
import { turnoDelDueno } from '../../src/whatsapp/whatsapp-dueno-turno';
import {
  ID_LOTE_CONSULTAR,
  ID_LOTE_CORREGIR,
  ID_LOTE_PRECIOS,
  aplicarCorreccionesAlLote,
  aplicarPreciosAlLote,
  esLoteVisualDeDestinos,
  parsearRespuestaVision,
  resumenDelLote,
  type LoteTurismoPendiente,
} from '../../src/whatsapp/whatsapp-turismo-lote';

describe('Orbi Turismo (tools + WhatsApp dueño)', () => {
  const ctx = {
    businessId: 'biz-turismo',
    userId: 'user-1',
    surface: OrbiSurface.PANEL,
    permissions: ['config.edit', 'catalog.view'],
  };

  it('CambiarPlantillaTurismoTool valida, describe y aplica la plantilla', async () => {
    const bizService = { setTurismoTemplate: jest.fn().mockResolvedValue({ homeTemplate: 'turismo-postal' }) };
    const tool = new CambiarPlantillaTurismoTool(bizService as never);

    expect((await tool.validarArgs({ template: 'vidriera' })).ok).toBe(false);
    expect((await tool.validarArgs({ template: 'turismo-postal' })).ok).toBe(true);
    expect(tool.describirAccion({ template: 'turismo-postal' })).toContain('Postal Inmersiva');

    const res = await tool.execute({ template: 'turismo-postal' }, ctx);
    expect(res.success).toBe(true);
    expect(bizService.setTurismoTemplate).toHaveBeenCalledWith('biz-turismo', { template: 'turismo-postal' });
  });

  it('ListarTestimoniosTool y ModerarTestimonioTool respetan aislamiento multi-tenant', async () => {
    const testService = {
      listForPanel: jest.fn().mockResolvedValue({
        items: [{ id: 't-1', authorName: 'Laura', authorOrigin: 'CABA', serviceName: 'Cataratas', rating: 5, text: 'Excelente', status: 'PENDING' }],
        counts: { PENDING: 1, APPROVED: 0, HIDDEN: 0 },
      }),
      updateStatus: jest.fn().mockResolvedValue({ id: 't-1', status: 'APPROVED' }),
    };
    const prismaMock = {
      testimonial: {
        findFirst: jest.fn().mockResolvedValue({ id: 't-1', authorName: 'Laura', rating: 5 }),
      },
    };

    const listar = new ListarTestimoniosTool(testService as never);
    const listRes = await listar.execute({ status: 'PENDING' }, ctx);
    expect(listRes.success).toBe(true);
    expect(testService.listForPanel).toHaveBeenCalledWith('biz-turismo', 'PENDING');

    const moderar = new ModerarTestimonioTool(testService as never, prismaMock as never);
    expect(await moderar.describirAccion({ testimonialId: 't-1', status: 'APPROVED' }, ctx)).toContain('Laura');
    const modRes = await moderar.execute({ testimonialId: 't-1', status: 'APPROVED' }, ctx);
    expect(modRes.success).toBe(true);
    expect(testService.updateStatus).toHaveBeenCalledWith('biz-turismo', 't-1', { status: 'APPROVED' });
  });

  it('borrador de WhatsApp en Turismo acepta precio 0 (A consultar) y lo resume bien', () => {
    const b0 = borradorVacio();
    const { borrador, errores } = aplicarCambios(
      b0,
      { nombre: 'Cataratas lado Argentino', precio: 0, descripcion: 'Traslado ida y vuelta desde el hotel.' },
      new Date(),
      { esTurismo: true },
    );
    expect(errores).toEqual([]);
    expect(borrador.precio).toBe(0);

    const resumen = resumenDelBorrador({ ...borrador, categoria: { id: 'c1', nombre: 'Argentina' } }, { esTurismo: true });
    expect(resumen).toContain('A consultar por WhatsApp');
    expect(resumen).toContain('Zona / Categoría: Argentina');
    expect(resumen).not.toContain('Stock');
  });

  it('esPedidoDeCarga detecta destinos y traslados además de productos', () => {
    expect(esPedidoDeCarga('quiero cargar un destino')).toBe(true);
    expect(esPedidoDeCarga('subir traslado al aeropuerto')).toBe(true);
    expect(esPedidoDeCarga('qué plantillas tenés')).toBe(false);
  });

  it('ActualizarSobreNosotrosTurismoTool valida, describe ambos campos y guarda en BusinessesService', async () => {
    const bizService = {
      updateTurismoSobreNosotros: jest.fn().mockResolvedValue({
        sobreTexto: 'Soy Damaris, manejo un Corolla 2023 en Iguazú.',
        sobreImagen: 'https://almacen.test/chofer.jpg',
      }),
    };
    const tool = new ActualizarSobreNosotrosTurismoTool(bizService as never);

    expect((await tool.validarArgs({})).ok).toBe(false);
    expect((await tool.validarArgs({ sobreImagen: 'no-es-url' })).ok).toBe(false);
    expect((await tool.validarArgs({ sobreTexto: 'x'.repeat(801) })).ok).toBe(false);
    expect(
      (await tool.validarArgs({
        sobreTexto: 'Soy Damaris, manejo un Corolla 2023.',
        sobreImagen: 'https://almacen.test/chofer.jpg',
      })).ok,
    ).toBe(true);

    const desc = tool.describirAccion({
      sobreTexto: 'Soy Damaris',
      sobreImagen: 'https://almacen.test/chofer.jpg',
    });
    expect(desc).toContain('Soy Damaris');
    expect(desc).toContain('https://almacen.test/chofer.jpg');

    const res = await tool.execute(
      { sobreTexto: '  Soy Damaris, manejo un Corolla 2023. ', sobreImagen: 'https://almacen.test/chofer.jpg' },
      ctx,
    );
    expect(res.success).toBe(true);
    expect(bizService.updateTurismoSobreNosotros).toHaveBeenCalledWith('biz-turismo', {
      sobreTexto: 'Soy Damaris, manejo un Corolla 2023.',
      sobreImagen: 'https://almacen.test/chofer.jpg',
    });
  });

  it('detecta fotos de Sobre nosotros por caption o por pregunta previa del asistente', () => {
    expect(esFotoParaSobreNosotros('esta es la foto de mi auto para sobre nosotros')).toBe(true);
    expect(esFotoParaSobreNosotros('foto del chofer con el taxi')).toBe(true);
    expect(esFotoParaSobreNosotros('foto de Cataratas del Iguazú')).toBe(false);

    expect(
      ultimoMensajePidioFotoSobreNosotros('Mandame una foto tuya o de tu auto para cambiar la sección Sobre nosotros.'),
    ).toBe(true);
    expect(ultimoMensajePidioFotoSobreNosotros('¿Cómo se llama este destino?')).toBe(false);
  });

  it('contextoTurismoWhatsapp incluye estado en vivo, énfasis en Sobre nosotros y credenciales del panel', () => {
    const prompt = contextoTurismoWhatsapp({
      subdomain: 'destino-iguazu',
      emailDuena: 'damariscura005@gmail.com',
      destinosCount: 0,
      tieneHistoriaPropia: false,
      tieneFotoSobreNosotros: false,
    });
    expect(prompt).toContain('https://destino-iguazu.orbita.site/admin');
    expect(prompt).toContain('damariscura005@gmail.com');
    expect(prompt).toContain('FALTA CAMBIAR');
    expect(prompt).toContain('actualizarSobreNosotrosTurismo');
    expect(prompt).toContain('Destinos cargados: 0');
  });

  it('rutea fotos de Sobre nosotros en Turismo a Orbi (orbi.turno) y fotos normales de destinos al borrador', async () => {
    let seq = 0;
    const mensajes: any[] = [];
    const numero: any = {
      id: 'n1',
      businessId: 'biz-turismo',
      waId: '5493757367481',
      nombre: 'Damaris',
      lastInboundAt: new Date(),
      lastReplyAt: null,
      borrador: null,
      borradorAt: null,
      createdBy: 'mem-1',
      importacion: null,
      importacionAt: null,
    };
    const prisma: any = {
      whatsappOwnerMessage: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => {
          const fila = { id: `m${++seq}`, createdAt: new Date(), procesadoAt: null, opcionId: null, ...data, adjuntos: data.adjuntos ?? null };
          mensajes.push(fila);
          return fila;
        }),
        findFirst: jest.fn().mockImplementation(async ({ where }: any) => (
          where.createdAt
            ? mensajes.find((m) => m.direction === where.direction && m.createdAt > where.createdAt.gt)
            : mensajes.filter((m) => m.direction === where.direction).at(-1)
        ) ?? null),
        findMany: jest.fn().mockImplementation(async ({ where }: any) =>
          where.procesadoAt === null ? mensajes.filter((m) => m.direction === 'IN' && !m.procesadoAt) : [...mensajes].reverse(),
        ),
        updateMany: jest.fn().mockImplementation(async ({ where, data }: any) => {
          mensajes.filter((m) => where.id.in.includes(m.id)).forEach((m) => Object.assign(m, data));
          return { count: 1 };
        }),
      },
      whatsappOwnerNumber: {
        findFirst: jest.fn().mockResolvedValue(numero),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      whatsappBotConfig: { findUnique: jest.fn().mockResolvedValue({ topeCreditos: null }) },
      whatsappBotTurn: { create: jest.fn().mockResolvedValue({}) },
      business: { findFirst: jest.fn().mockResolvedValue({ name: 'Destino Iguazú', subdomain: 'destino-iguazu', industry: 'turismo' }) },
      category: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const whatsapp: any = {
      guardarFotoDelDueno: jest.fn().mockResolvedValue('https://almacen.test/corolla.jpg'),
      responderAlNumero: jest.fn().mockResolvedValue('wamid.out'),
      enviarInteractivoAlNumero: jest.fn().mockResolvedValue('wamid.btn'),
      mostrarEscribiendo: jest.fn().mockResolvedValue(undefined),
    };
    const orbi: any = {
      turno: jest.fn().mockResolvedValue({ texto: 'Genial, la guardo en Sobre nosotros.', propuestas: [] }),
    };
    const llm: any = {
      streamChat: jest.fn().mockImplementation(async function* () {
        yield { type: 'text', chunk: 'Recibí la foto de Cataratas.' };
        yield { type: 'usage', usage: { model: 'gemini-3-flash', promptTokens: 100, completionTokens: 20, provider: 'gemini' } };
        yield { type: 'done' };
      }),
    };
    const svc = new WhatsappAsistenteDelDuenoService(
      prisma,
      { get: (k: string) => (k === 'WHATSAPP_DUENO_ESPERA_MS' ? '0' : undefined) } as never,
      whatsapp,
      { registrarRespuesta: jest.fn().mockResolvedValue(undefined) } as never,
      { tienePack: jest.fn().mockResolvedValue(true), cupo: jest.fn().mockResolvedValue({ usados: 0, limite: 2000 }) } as never,
      { esVidriera: jest.fn().mockResolvedValue(true), esTurismo: jest.fn().mockResolvedValue(true), cargarCategorias: jest.fn().mockResolvedValue([]) } as never,
      llm,
      undefined,
      orbi,
      undefined,
    );

    await svc.atender([
      {
        businessId: 'biz-turismo',
        canalId: 'biz-turismo',
        numero: { id: 'n1', waId: '5493757367481', nombre: 'Damaris', lastInboundAt: new Date(), lastReplyAt: null },
        messageId: 'wamid.1',
        tipo: 'image',
        mediaId: 'media-1',
        texto: 'esta es la foto de mi auto para sobre nosotros',
      },
    ]);

    expect(orbi.turno).toHaveBeenCalledWith(
      expect.objectContaining({
        businessId: 'biz-turismo',
        mensaje: expect.stringContaining('https://almacen.test/corolla.jpg'),
      }),
    );
    expect(llm.streamChat).not.toHaveBeenCalled();

    await svc.atender([
      {
        businessId: 'biz-turismo',
        canalId: 'biz-turismo',
        numero: { id: 'n1', waId: '5493757367481', nombre: 'Damaris', lastInboundAt: new Date(), lastReplyAt: null },
        messageId: 'wamid.2',
        tipo: 'image',
        mediaId: 'media-2',
        texto: 'Cataratas del Iguazú',
      },
    ]);

    expect(llm.streamChat).toHaveBeenCalled();
    expect(orbi.turno).toHaveBeenCalledTimes(1);
  });

  it('esLoteVisualDeDestinos distingue lote de fotos vs varias fotos de un mismo destino', () => {
    expect(esLoteVisualDeDestinos(1, '')).toBe(false);
    expect(esLoteVisualDeDestinos(3, '')).toBe(true);
    expect(esLoteVisualDeDestinos(4, 'cargame estos destinos a consultar')).toBe(true);
    expect(esLoteVisualDeDestinos(3, 'Cataratas lado argentino 25 mil')).toBe(false);
  });

  it('parsearRespuestaVision agrupa fotos, limpia markdown y marca fotos omitidas como inciertas', () => {
    const urls = ['https://u/1.jpg', 'https://u/2.jpg', 'https://u/3.jpg', 'https://u/4.jpg'];
    const crudo = `\`\`\`json
{"destinos":[{"nombre":"Cataratas del Iguazú — Lado Argentino","categoria":"Argentina","descripcion":"Circuito tradicional.","fotosIndices":[1,2]},{"nombre":"Hito Tres Fronteras","categoria":"Excursiones","descripcion":"Atardecer en el hito.","fotosIndices":[3]}]}
\`\`\``;
    const res = parsearRespuestaVision(crudo, urls);
    expect(res).toHaveLength(3);
    expect(res[0]).toMatchObject({ nombre: 'Cataratas del Iguazú — Lado Argentino', fotos: [urls[0], urls[1]], precio: null });
    expect(res[1]).toMatchObject({ nombre: 'Hito Tres Fronteras', fotos: [urls[2]] });
    expect(res[2]).toMatchObject({ incierto: true, fotos: [urls[3]] });
  });

  it('aplicarPreciosAlLote, aplicarCorreccionesAlLote y resumenDelLote funcionan en lote', () => {
    const base: LoteTurismoPendiente = {
      loteTurismo: true,
      fase: 'ELIGIENDO_TARIFA',
      creadaAt: new Date().toISOString(),
      destinos: [
        { nombre: 'Cataratas Argentino', categoria: 'Argentina', descripcion: 'Paseo completo.', precio: null, fotos: ['https://u/1.jpg'] },
        { nombre: 'Cataratas Brasil', categoria: 'Brasil', descripcion: 'Vista panorámica.', precio: null, fotos: ['https://u/2.jpg'], incierto: true },
        { nombre: 'Aeropuerto Foz', categoria: 'Aeropuertos', descripcion: 'Traslado directo.', precio: null, fotos: ['https://u/3.jpg'] },
      ],
    };

    const resumenInicial = resumenDelLote(base);
    expect(resumenInicial).toContain('1. *Cataratas Argentino* (Argentina)');
    expect(resumenInicial).toContain('⚠️');
    expect(resumenInicial.length).toBeLessThanOrEqual(1024);

    const pTodos = aplicarPreciosAlLote(base.destinos, 'todos a consultar');
    expect(pTodos.ok).toBe(true);
    if (pTodos.ok) {
      expect(pTodos.todosAConsultar).toBe(true);
      expect(pTodos.destinos.every((d) => d.precio === 0)).toBe(true);
    }

    const pMix = aplicarPreciosAlLote(base.destinos, '1: 25000, 2: 40 mil');
    expect(pMix.ok).toBe(true);
    if (pMix.ok) {
      expect(pMix.todosAConsultar).toBe(false);
      expect(pMix.destinos.map((d) => d.precio)).toEqual([25000, 40000, 0]);
    }

    expect(aplicarPreciosAlLote(base.destinos, 'hola').ok).toBe(false);

    const corr = aplicarCorreccionesAlLote(base.destinos, '2: Represa de Itaipú (Brasil)\nsacar 3');
    expect(corr.ok).toBe(true);
    if (corr.ok) {
      expect(corr.destinos).toHaveLength(2);
      expect(corr.destinos[1]).toMatchObject({ nombre: 'Represa de Itaipú', categoria: 'Brasil', incierto: false });
    }
  });

  it('lote visual en WhatsappAsistenteDelDuenoService analiza 3 fotos y publica una sola vez al confirmar Todos a consultar', async () => {
    let seq = 0;
    const mensajes: any[] = [];
    const numero: any = {
      id: 'n1',
      businessId: 'biz-turismo',
      waId: '5493757367481',
      nombre: 'Damaris',
      lastInboundAt: new Date(),
      lastReplyAt: null,
      borrador: null,
      borradorAt: null,
      createdBy: 'mem-1',
      importacion: null,
      importacionAt: null,
    };
    const prisma: any = {
      whatsappOwnerMessage: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => {
          const fila = { id: `m${++seq}`, createdAt: new Date(), procesadoAt: null, opcionId: null, ...data, adjuntos: data.adjuntos ?? null };
          mensajes.push(fila);
          return fila;
        }),
        findFirst: jest.fn().mockImplementation(async ({ where }: any) => (
          where.createdAt
            ? mensajes.find((m) => m.direction === where.direction && m.createdAt > where.createdAt.gt)
            : mensajes.filter((m) => m.direction === where.direction).at(-1)
        ) ?? null),
        findMany: jest.fn().mockImplementation(async ({ where }: any) =>
          where.procesadoAt === null ? mensajes.filter((m) => m.direction === 'IN' && !m.procesadoAt) : [...mensajes].reverse(),
        ),
        updateMany: jest.fn().mockImplementation(async ({ where, data }: any) => {
          mensajes.filter((m) => where.id.in.includes(m.id)).forEach((m) => Object.assign(m, data));
          return { count: 1 };
        }),
      },
      whatsappOwnerNumber: {
        findFirst: jest.fn().mockImplementation(async () => ({ ...numero })),
        updateMany: jest.fn().mockImplementation(async ({ where, data }: any) => {
          if (where.importacion) {
            if (!numero.importacion) return { count: 0 };
            numero.importacion = null;
            numero.importacionAt = null;
            return { count: 1 };
          }
          if ('importacion' in data) {
            numero.importacion = data.importacion?.loteTurismo ? data.importacion : null;
            numero.importacionAt = data.importacionAt ?? null;
          }
          return { count: 1 };
        }),
      },
      whatsappBotConfig: { findUnique: jest.fn().mockResolvedValue({ topeCreditos: null }) },
      whatsappBotTurn: { create: jest.fn().mockResolvedValue({}) },
      business: { findFirst: jest.fn().mockResolvedValue({ name: 'Destino Iguazú', subdomain: 'destino-iguazu', industry: 'turismo' }) },
      category: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const whatsapp: any = {
      guardarFotoDelDueno: jest.fn().mockImplementation(async (_c: string, mId: string) => `https://almacen.test/${mId}.jpg`),
      responderAlNumero: jest.fn().mockResolvedValue('wamid.out'),
      enviarInteractivoAlNumero: jest.fn().mockResolvedValue('wamid.btn'),
      mostrarEscribiendo: jest.fn().mockResolvedValue(undefined),
    };
    const loteDetectado: LoteTurismoPendiente = {
      loteTurismo: true,
      fase: 'ELIGIENDO_TARIFA',
      creadaAt: new Date().toISOString(),
      destinos: [
        { nombre: 'Cataratas del Iguazú', categoria: 'Argentina', descripcion: 'Paseo completo.', precio: null, fotos: ['https://almacen.test/f1.jpg'] },
        { nombre: 'Hito Tres Fronteras', categoria: 'Excursiones', descripcion: 'Vista al río.', precio: null, fotos: ['https://almacen.test/f2.jpg'] },
        { nombre: 'Minas de Wanda', categoria: 'Argentina', descripcion: 'Piedras semipreciosas.', precio: null, fotos: ['https://almacen.test/f3.jpg'] },
      ],
    };
    const turismoLote: any = {
      analizarFotos: jest.fn().mockResolvedValue({ ok: true, lote: loteDetectado, usos: [], omitidas: 0 }),
      publicarLote: jest.fn().mockResolvedValue({
        creados: loteDetectado.destinos.map((d) => ({ nombre: d.nombre, precio: 0, fotos: 1 })),
        fallidos: [],
      }),
    };
    const svc = new WhatsappAsistenteDelDuenoService(
      prisma,
      { get: (k: string) => (k === 'WHATSAPP_DUENO_ESPERA_MS' ? '0' : undefined) } as never,
      whatsapp,
      { registrarRespuesta: jest.fn().mockResolvedValue(undefined) } as never,
      { tienePack: jest.fn().mockResolvedValue(true), cupo: jest.fn().mockResolvedValue({ usados: 0, limite: 2000 }) } as never,
      { esVidriera: jest.fn().mockResolvedValue(true), esTurismo: jest.fn().mockResolvedValue(true), cargarCategorias: jest.fn().mockResolvedValue([]) } as never,
      { streamChat: jest.fn() } as never,
      undefined,
      { turno: jest.fn() } as never,
      undefined,
      undefined,
      undefined,
      turismoLote,
    );

    const num: any = { id: 'n1', waId: '5493757367481', nombre: 'Damaris', lastInboundAt: new Date(), lastReplyAt: null };
    await svc.atender([
      { businessId: 'biz-turismo', canalId: 'biz-turismo', numero: num, messageId: 'w.1', tipo: 'image', mediaId: 'f1', texto: '' },
      { businessId: 'biz-turismo', canalId: 'biz-turismo', numero: num, messageId: 'w.2', tipo: 'image', mediaId: 'f2', texto: '' },
      { businessId: 'biz-turismo', canalId: 'biz-turismo', numero: num, messageId: 'w.3', tipo: 'image', mediaId: 'f3', texto: '' },
    ]);

    expect(turismoLote.analizarFotos).toHaveBeenCalledWith(
      'biz-turismo',
      ['https://almacen.test/f1.jpg', 'https://almacen.test/f2.jpg', 'https://almacen.test/f3.jpg'],
      '',
    );
    expect(whatsapp.enviarInteractivoAlNumero).toHaveBeenCalledTimes(1);
    const btnIds = whatsapp.enviarInteractivoAlNumero.mock.calls[0][2].action.buttons.map((b: any) => b.reply.id);
    expect(btnIds).toEqual([ID_LOTE_CONSULTAR, ID_LOTE_PRECIOS, ID_LOTE_CORREGIR]);

    // Primer clic en Todos a consultar publica; segundo clic no duplica.
    await svc.atender([
      { businessId: 'biz-turismo', canalId: 'biz-turismo', numero: num, messageId: 'w.4', tipo: 'interactive', opcionId: ID_LOTE_CONSULTAR, texto: 'Todos a consultar' },
    ]);
    await svc.atender([
      { businessId: 'biz-turismo', canalId: 'biz-turismo', numero: num, messageId: 'w.5', tipo: 'interactive', opcionId: ID_LOTE_CONSULTAR, texto: 'Todos a consultar' },
    ]);

    expect(turismoLote.publicarLote).toHaveBeenCalledTimes(1);
    expect(turismoLote.publicarLote).toHaveBeenCalledWith('biz-turismo', loteDetectado, true);
  });

  it('turnoDelDueno en Turismo con prefiereConsultar autocompleta precio 0 y muestra resumen sin preguntar tarifa', async () => {
    const herramientas = new HerramientasDelDueno(borradorVacio(), {
      categorias: async () => [{ id: 'cat-ar', name: 'Argentina' }],
      crearCategoria: async (n) => ({ id: 'cat-n', name: n }),
      buscarProducto: async () => ({ ok: false, error: 'no' }),
      vidriera: true,
      esTurismo: true,
    });
    const llm: any = {
      streamChat: jest.fn().mockImplementation(async function* () {
        yield {
          type: 'tool_call',
          call: { id: 'c1', name: 'actualizar_borrador', arguments: { nombre: 'Minas de Wanda', categoria: 'Argentina' } },
        };
        yield { type: 'usage', usage: { model: 'gemini-3-flash', promptTokens: 100, completionTokens: 20, provider: 'gemini' } };
        yield { type: 'done' };
      }),
    };

    const res = await turnoDelDueno({
      llm,
      herramientas,
      historial: [{ role: 'user', content: 'Minas de Wanda, en Argentina' }],
      hayTexto: true,
      tienda: 'Destino Iguazú',
      nombreDelDueno: 'Damaris',
      vidriera: true,
      esTurismo: true,
      prefiereConsultar: true,
      categorias: ['Argentina'],
      fotosNuevas: 1,
    });

    expect(res.texto).toBe('');
    expect(herramientas.pidioResumen).toBe(true);
    expect(herramientas.borrador.precio).toBe(0);
    expect(llm.streamChat).toHaveBeenCalledTimes(1);
  });

  it('cuando la dueña pide "Consulta humana" por el WhatsApp de Órbita, pausa a Orbi, avisa por mail y no manda a Soporte', async () => {
    let seq = 0;
    const mensajes: any[] = [];
    const prisma: any = {
      whatsappOwnerMessage: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => {
          const fila = { id: `m${++seq}`, createdAt: new Date(), procesadoAt: null, opcionId: null, ...data, adjuntos: null };
          mensajes.push(fila);
          return fila;
        }),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockImplementation(async () => mensajes.filter((m) => m.direction === 'IN' && !m.procesadoAt)),
        updateMany: jest.fn().mockImplementation(async ({ where, data }: any) => {
          mensajes.filter((m) => where.id.in.includes(m.id)).forEach((m) => Object.assign(m, data));
          return { count: 1 };
        }),
      },
      whatsappOwnerNumber: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'n1',
          businessId: 'biz-turismo',
          waId: '5493757367481',
          nombre: 'Damaris',
          lastInboundAt: new Date(),
          lastReplyAt: null,
          borrador: null,
          borradorAt: null,
          createdBy: 'mem-1',
          importacion: null,
          importacionAt: null,
        }),
      },
    };
    const whatsapp: any = {
      responderAlNumero: jest.fn().mockResolvedValue('wamid.out'),
      enviarInteractivoAlNumero: jest.fn(),
    };
    const orbi: any = { turno: jest.fn() };
    const llm: any = { streamChat: jest.fn() };
    const ruteo: any = { derivarDuenoAHumano: jest.fn().mockResolvedValue(true) };

    const svc = new WhatsappAsistenteDelDuenoService(
      prisma,
      { get: (k: string) => (k === 'WHATSAPP_DUENO_ESPERA_MS' ? '0' : undefined) } as never,
      whatsapp,
      { registrarRespuesta: jest.fn().mockResolvedValue(undefined) } as never,
      { tienePack: jest.fn().mockResolvedValue(true), cupo: jest.fn() } as never,
      {} as never,
      llm,
      undefined,
      orbi,
      ruteo,
    );

    await svc.atender([
      {
        businessId: 'biz-turismo',
        canalId: 'biz-orbita-empresa',
        numero: { id: 'n1', waId: '5493757367481', nombre: 'Damaris', lastInboundAt: new Date(), lastReplyAt: null },
        messageId: 'w.humano.1',
        tipo: 'text',
        texto: 'Consulta humana',
      },
    ]);

    expect(ruteo.derivarDuenoAHumano).toHaveBeenCalledWith(
      'biz-orbita-empresa',
      'biz-turismo',
      '5493757367481',
      'Damaris',
      'Consulta humana',
    );
    expect(whatsapp.responderAlNumero).toHaveBeenCalledWith(
      'biz-orbita-empresa',
      '5493757367481',
      MENSAJE_DERIVADO_A_HUMANO,
      expect.any(Date),
    );
    expect(whatsapp.responderAlNumero.mock.calls[0][2]).not.toMatch(/Configuraci[oó]n|Soporte|admin/i);
    expect(orbi.turno).not.toHaveBeenCalled();
    expect(llm.streamChat).not.toHaveBeenCalled();
  });

  it('GestionarChoferesTurismoTool valida, describe cada campo y llama a BusinessesService', async () => {
    const bizService = {
      gestionarTurismoChoferes: jest.fn().mockResolvedValue({
        activo: true,
        total: 1,
        choferes: [{ id: 'c1', nombre: 'Chófer 01 — Damaris' }],
      }),
    };
    const tool = new GestionarChoferesTurismoTool(bizService as never);

    expect((await tool.validarArgs({ accion: 'agregar' })).ok).toBe(false);
    expect((await tool.validarArgs({ accion: 'agregar', nombre: 'Chófer 01', foto: 'invalida' })).ok).toBe(false);
    expect(
      (await tool.validarArgs({
        accion: 'agregar',
        nombre: 'Chófer 01 — Damaris',
        vehiculo: 'Chevrolet Spin',
        foto: 'https://almacen.test/spin.jpg',
      })).ok,
    ).toBe(true);

    const desc = tool.describirAccion({
      accion: 'agregar',
      nombre: 'Chófer 01 — Damaris',
      vehiculo: 'Chevrolet Spin',
      foto: 'https://almacen.test/spin.jpg',
    });
    expect(desc).toContain('Agregar chofer');
    expect(desc).toContain('Chófer 01 — Damaris');
    expect(desc).toContain('Chevrolet Spin');
    expect(desc).toContain('https://almacen.test/spin.jpg');

    const res = await tool.execute(
      { accion: 'agregar', nombre: 'Chófer 01 — Damaris', vehiculo: 'Chevrolet Spin', foto: 'https://almacen.test/spin.jpg' },
      ctx,
    );
    expect(res.success).toBe(true);
    expect(bizService.gestionarTurismoChoferes).toHaveBeenCalledWith('biz-turismo', {
      accion: 'agregar',
      nombre: 'Chófer 01 — Damaris',
      vehiculo: 'Chevrolet Spin',
      foto: 'https://almacen.test/spin.jpg',
    });
  });

  it('GestionarVehiculosTurismoTool valida, muestra todo lo que va a guardar y no inventa datos', async () => {
    const biz = { gestionarTurismoVehiculos: jest.fn().mockResolvedValue({ total: 1, vehiculos: ['Chevrolet Spin'] }) };
    const tool = new GestionarVehiculosTurismoTool(biz as never);
    expect((await tool.validarArgs({ accion: 'agregar' })).ok).toBe(false);
    expect((await tool.validarArgs({ accion: 'agregar', nombre: 'Spin', pasajeros: 200 })).ok).toBe(false);
    expect((await tool.validarArgs({ accion: 'agregar', nombre: 'Spin', foto: 'no-es-url' })).ok).toBe(false);
    expect((await tool.validarArgs({ accion: 'actualizar', nombre: 'Spin' })).ok).toBe(false);
    expect((await tool.validarArgs({ accion: 'eliminar', nombre: 'Spin' })).ok).toBe(true);
    const args = { accion: 'agregar', nombre: ' Chevrolet Spin ', pasajeros: 6, foto: 'https://cdn.test/spin.jpg' };
    expect((await tool.validarArgs(args)).ok).toBe(true);
    expect(tool.describirAccion(args)).toBe('Agregar vehículo Chevrolet Spin (pasajeros: 6 · foto: https://cdn.test/spin.jpg)');
    expect((await tool.execute(args, ctx)).success).toBe(true);
    // Ni valijas ni aire: no los dijo.
    expect(biz.gestionarTurismoVehiculos).toHaveBeenCalledWith('biz-turismo', { accion: 'agregar', nombre: 'Chevrolet Spin', pasajeros: 6, foto: 'https://cdn.test/spin.jpg' });
  });

  it('una foto del auto va a la flota cuando lo dice o cuando Orbi se la acaba de pedir para eso', () => {
    for (const t of ['para la flota', 'esta es de mi flota', 'sumá esta camioneta', 'agregar un vehículo', 'va para vehículos']) expect(esFotoParaFlota(t)).toBe(true);
    for (const t of ['foto de mi auto para sobre nosotros', 'el auto del chofer Juan', 'Cataratas del Iguazú', 'foto de mi auto']) expect(esFotoParaFlota(t)).toBe(false);
    expect(ultimoMensajePidioFotoFlota('Mandame una foto del auto para la flota')).toBe(true);
    expect(ultimoMensajePidioFotoFlota('Mandame una foto tuya o de tu vehículo para Sobre nosotros')).toBe(false);
  });

  it('detecta fotos de Choferes y nunca las mezcla con Sobre nosotros ni destinos', () => {
    expect(esFotoParaChofer('Chófer 01')).toBe(true);
    expect(esFotoParaChofer('esta es la foto del chofer Damaris')).toBe(true);
    expect(esFotoParaChofer('foto del chofer para sobre nosotros')).toBe(false);
    expect(esFotoParaChofer('Cataratas del Iguazú')).toBe(false);

    expect(ultimoMensajePidioFotoChofer('¿Querés activar la sección de Choferes? Mandame una foto y el nombre.')).toBe(true);
    expect(ultimoMensajePidioFotoChofer('Mandame una foto para Sobre nosotros')).toBe(false);
    expect(esCambioDeFotoEnBorrador('otra foto para Ciudad del Este')).toBe(true);
    expect(esCambioDeFotoEnBorrador('Aeropuerto Foz')).toBe(false);
  });

  it('no mezcla fotos viejas: "Chófer 01" va a Choferes y un destino nuevo con caption distinto reinicia el borrador anterior', async () => {
    let seq = 0;
    const mensajes: any[] = [];
    const borradorParaguay: any = {
      ...borradorVacio(),
      nombre: 'Ciudad del Este, Paraguay',
      precio: 0,
      categoria: { id: 'cat-py', nombre: 'Paraguay' },
      fotos: [
        { url: 'https://almacen.test/puente-amistad.jpg' },
        { url: 'https://almacen.test/shopping-py.jpg' },
      ],
      fase: 'CONFIRMANDO',
      actualizadoEn: new Date().toISOString(),
    };
    const numero: any = {
      id: 'n1',
      businessId: 'biz-turismo',
      waId: '5493757367481',
      nombre: 'Damaris',
      lastInboundAt: new Date(),
      lastReplyAt: null,
      borrador: borradorParaguay,
      borradorAt: new Date(),
      createdBy: 'mem-1',
      importacion: null,
      importacionAt: null,
    };
    const prisma: any = {
      whatsappOwnerMessage: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }: any) => {
          const fila = { id: `m${++seq}`, createdAt: new Date(), procesadoAt: null, opcionId: null, ...data, adjuntos: data.adjuntos ?? null };
          mensajes.push(fila);
          return fila;
        }),
        findFirst: jest.fn().mockImplementation(async ({ where }: any) => (
          where.createdAt
            ? mensajes.find((m) => m.direction === where.direction && m.createdAt > where.createdAt.gt)
            : mensajes.filter((m) => m.direction === where.direction).at(-1)
        ) ?? null),
        findMany: jest.fn().mockImplementation(async ({ where }: any) =>
          where.procesadoAt === null ? mensajes.filter((m) => m.direction === 'IN' && !m.procesadoAt) : [...mensajes].reverse(),
        ),
        updateMany: jest.fn().mockImplementation(async ({ where, data }: any) => {
          mensajes.filter((m) => where.id.in.includes(m.id)).forEach((m) => Object.assign(m, data));
          if (data.borrador) numero.borrador = data.borrador;
          return { count: 1 };
        }),
      },
      whatsappOwnerNumber: {
        findFirst: jest.fn().mockImplementation(async () => ({ ...numero })),
        updateMany: jest.fn().mockImplementation(async ({ data }: any) => {
          if ('borrador' in data) numero.borrador = data.borrador?.fase ? data.borrador : null;
          return { count: 1 };
        }),
      },
      whatsappBotConfig: { findUnique: jest.fn().mockResolvedValue({ topeCreditos: null }) },
      whatsappBotTurn: { create: jest.fn().mockResolvedValue({}) },
      business: { findFirst: jest.fn().mockResolvedValue({ name: 'Destino Iguazú', subdomain: 'destino-iguazu', industry: 'turismo' }) },
      category: { findMany: jest.fn().mockResolvedValue([{ name: 'Aeropuertos' }]) },
    };
    const whatsapp: any = {
      guardarFotoDelDueno: jest.fn().mockImplementation(async (_c: string, mId: string) => `https://almacen.test/${mId}.jpg`),
      responderAlNumero: jest.fn().mockResolvedValue('wamid.out'),
      enviarInteractivoAlNumero: jest.fn().mockResolvedValue('wamid.btn'),
      mostrarEscribiendo: jest.fn().mockResolvedValue(undefined),
    };
    const orbi: any = {
      turno: jest.fn().mockResolvedValue({ texto: 'Sumo a Chófer 01 a tu sección de Choferes.', propuestas: [] }),
    };
    const llm: any = {
      streamChat: jest.fn().mockImplementation(async function* () {
        yield { type: 'text', chunk: '¿En qué zona va Aeropuerto Foz?' };
        yield { type: 'usage', usage: { model: 'gemini-3-flash', promptTokens: 100, completionTokens: 20, provider: 'gemini' } };
        yield { type: 'done' };
      }),
    };
    const svc = new WhatsappAsistenteDelDuenoService(
      prisma,
      { get: (k: string) => (k === 'WHATSAPP_DUENO_ESPERA_MS' ? '0' : undefined) } as never,
      whatsapp,
      { registrarRespuesta: jest.fn().mockResolvedValue(undefined) } as never,
      { tienePack: jest.fn().mockResolvedValue(true), cupo: jest.fn().mockResolvedValue({ usados: 0, limite: 2000 }) } as never,
      { esVidriera: jest.fn().mockResolvedValue(true), esTurismo: jest.fn().mockResolvedValue(true), cargarCategorias: jest.fn().mockResolvedValue([]) } as never,
      llm,
      undefined,
      orbi,
      undefined,
    );

    const num = { id: 'n1', waId: '5493757367481', nombre: 'Damaris', lastInboundAt: new Date(), lastReplyAt: null };
    await svc.atender([
      { businessId: 'biz-turismo', canalId: 'biz-turismo', numero: num, messageId: 'w.chofer', tipo: 'image', mediaId: 'spin', texto: 'Chófer 01' },
    ]);

    expect(orbi.turno).toHaveBeenCalledWith(
      expect.objectContaining({
        mensaje: expect.stringContaining('sección Choferes: https://almacen.test/spin.jpg'),
      }),
    );
    expect(llm.streamChat).not.toHaveBeenCalled();

    // Si en vez de chofer manda un destino distinto estando Paraguay abierto en CONFIRMANDO, arranca limpio sin las 2 fotos viejas.
    await svc.atender([
      { businessId: 'biz-turismo', canalId: 'biz-turismo', numero: num, messageId: 'w.foz', tipo: 'image', mediaId: 'foz', texto: 'Aeropuerto Foz' },
    ]);
    expect(numero.borrador.fotos).toEqual([{ url: 'https://almacen.test/foz.jpg', leyenda: 'Aeropuerto Foz' }]);
  });

  it('contextoTurismoWhatsapp incluye estado e instrucciones de la sección opcional Choferes', () => {
    const prompt = contextoTurismoWhatsapp({
      subdomain: 'destino-iguazu',
      emailDuena: 'damariscura005@gmail.com',
      destinosCount: 3,
      tieneHistoriaPropia: true,
      tieneFotoSobreNosotros: true,
      choferesActivo: false,
      choferesCount: 0,
      choferesNombres: [],
    });
    expect(prompt).toContain('gestionarChoferesTurismo');
    expect(prompt).toContain('Sección opcional "Choferes"');
    expect(prompt).toContain('desactivada');
  });

  it('limpiarResumenParaWhatsapp oculta URLs crudas de storage y conserva links públicos', () => {
    expect(
      limpiarResumenParaWhatsapp(
        'Agregar chofer (nombre: Chófer 03 — Ever · vehículo: Volkswagen Virtus · foto: https://dgergykdihtvsglfumsb.supabase.co/storage/v1/object/public/whatsapp-media/cc309c04/chats/12aee.jpg)',
      ),
    ).toBe('Agregar chofer (nombre: Chófer 03 — Ever · vehículo: Volkswagen Virtus · con foto)');

    expect(
      limpiarResumenParaWhatsapp('Actualizar "Sobre nosotros" (foto: https://dgergykdihtvsglfumsb.supabase.co/storage/v1/object/public/whatsapp-media/auto.jpg)'),
    ).toBe('Actualizar "Sobre nosotros" (con foto)');

    expect(
      limpiarResumenParaWhatsapp('Verlo en https://destino-iguazu.orbita.site'),
    ).toBe('Verlo en https://destino-iguazu.orbita.site');
  });

  it('OrbiParaElDuenoService.confirmar oculta URL cruda de foto y suma link de la página en Turismo', async () => {
    const tool = new GestionarChoferesTurismoTool({
      gestionarTurismoChoferes: jest.fn().mockResolvedValue({ activo: true, total: 1 }),
    } as never);
    const accion = {
      id: 'act-1',
      businessId: 'biz-turismo',
      tool: 'gestionarChoferesTurismo',
      args: {
        accion: 'agregar',
        nombre: 'Chófer 03 — Ever',
        vehiculo: 'Volkswagen Virtus',
        foto: 'https://dgergykdihtvsglfumsb.supabase.co/storage/v1/object/public/whatsapp-media/cc309c04/chats/12aee.jpg',
      },
      summary:
        'Agregar chofer (nombre: Chófer 03 — Ever · vehículo: Volkswagen Virtus · foto: https://dgergykdihtvsglfumsb.supabase.co/storage/v1/object/public/whatsapp-media/cc309c04/chats/12aee.jpg)',
      turnId: 'turn-1',
    };
    const prisma: any = {
      member: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'mem-1',
          email: 'damariscura005@gmail.com',
          readOnly: false,
          role: { name: 'owner', rolePermissions: [{ permission: { code: 'config.edit' } }] },
        }),
      },
      business: {
        findUnique: jest.fn().mockResolvedValue({ subdomain: 'destino-iguazu' }),
      },
    };
    const svc = new OrbiParaElDuenoService(
      {} as never,
      { get: () => undefined } as never,
      prisma,
      {} as never,
      {
        sigueVigente: jest.fn().mockResolvedValue(true),
        execute: jest.fn().mockImplementation(async (_name: string, args: Record<string, unknown>, execCtx: any) =>
          tool.execute(args, execCtx),
        ),
      } as never,
      {
        consumir: jest.fn().mockResolvedValue({ tipo: 'ok', accion }),
        resolver: jest.fn().mockResolvedValue(undefined),
      } as never,
      {} as never,
      { contarDesenlace: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
      {} as never,
    );

    const res = await svc.confirmar('act-1', 'biz-turismo', 'mem-1');
    expect(res.ok).toBe(true);
    expect(res.mensaje).toContain('Listo ✅ Agregar chofer (nombre: Chófer 03 — Ever · vehículo: Volkswagen Virtus · con foto)');
    expect(res.mensaje).toContain('https://destino-iguazu.orbita.site');
    expect(res.mensaje).not.toContain('supabase.co');
  });
});
