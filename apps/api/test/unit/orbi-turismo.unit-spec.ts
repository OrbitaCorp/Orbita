import 'reflect-metadata';
import {
  ActualizarSobreNosotrosTurismoTool,
  CambiarPlantillaTurismoTool,
  ListarTestimoniosTool,
  ModerarTestimonioTool,
} from '../../src/orbi/tools/definitions/turismo.tools';
import { OrbiSurface } from '../../src/orbi/dto/orbi-chat.dto';
import { contextoTurismoWhatsapp } from '../../src/orbi/whatsapp/orbi-para-el-dueno.service';
import { aplicarCambios, borradorVacio, resumenDelBorrador } from '../../src/whatsapp/whatsapp-dueno-borrador';
import {
  WhatsappAsistenteDelDuenoService,
  esFotoParaSobreNosotros,
  esPedidoDeCarga,
  ultimoMensajePidioFotoSobreNosotros,
} from '../../src/whatsapp/whatsapp-dueno-asistente';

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
});
