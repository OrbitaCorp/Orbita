import type { LlmEvent, LlmMessage } from '../../src/orbi/llm/llm-adapter.interface';
import { WhatsappAsistenteDelDuenoService } from '../../src/whatsapp/whatsapp-dueno-asistente';
import { esParaLaPortada } from '../../src/whatsapp/whatsapp-dueno-link';
import { ID_CAMBIAR, ID_COMO_BORRADOR, ID_FOTOS_NO, ID_FOTOS_OK, ID_PUBLICAR, MAX_FOTOS_POR_WHATSAPP, borradorVacio, type BorradorProducto } from '../../src/whatsapp/whatsapp-dueno-borrador';
import { WhatsappDuenoPedidosService } from '../../src/whatsapp/whatsapp-dueno-pedidos.service';
import type { MensajeDelDueno, NumeroDelDueno } from '../../src/whatsapp/whatsapp-duenos';

// Orbi cuando le escribe el dueño para cargar un producto: junta las fotos y los textos, la IA arma el borrador con herramientas que
// validan, el sistema muestra el resumen con botones y recién al tocar "Publicar" se crea el producto.

const BIZ = 'biz-1';
const PERSONAL = '5491155556666';
const uso = (): LlmEvent => ({ type: 'usage', usage: { model: 'gemini-3-flash', promptTokens: 1500, completionTokens: 200, provider: 'gemini' } });
const llamada = (name: string, args: Record<string, unknown> = {}, id = `c-${name}`): LlmEvent => ({ type: 'tool_call', call: { id, name, arguments: args } });
const vuelta = (...e: LlmEvent[]): LlmEvent[] => [...e, uso(), { type: 'done' }];
const texto = (t: string) => vuelta({ type: 'text', chunk: t });

interface Opciones {
  borrador?: BorradorProducto | null;
  borradorHace?: number;
  eventos?: LlmEvent[][];
  pack?: boolean;
  usados?: number;
  claim?: number;
  creacion?: unknown;
  yaEstaban?: string[];
  vidriera?: boolean;
  respuestasRecientes?: boolean;
  falloBotones?: boolean;
  /** Orbi del panel (gestión): lo que devuelve su turno. */
  turno?: { texto: string; propuestas: { actionId: string; resumen: string }[]; imagen?: { productoId: string; conPrecio: boolean; fondo?: string } };
  importacion?: unknown;
  /** Lo que ve la IA en cada foto, en orden (null: no la pudo leer). Con esto, el servicio de imágenes está conectado. */
  miradas?: (Record<string, unknown> | null)[];
  /** El producto de la tienda que encuentra por el nombre. */
  producto?: unknown;
  /** El producto del que venían hablando, o el que eligió Orbi. */
  deLaCharla?: unknown;
  suscripcion?: unknown;
  /** Con Orbi del panel conectado (lo que no es cargar un producto va ahí). */
  gestion?: boolean;
  pedidos?: Pick<WhatsappDuenoPedidosService, 'boton'>;
}

function armar(o: Opciones = {}) {
  let reloj = Date.now();
  const mensajes: any[] = [];
  const numero: any = {
    id: 'n1', businessId: BIZ, waId: PERSONAL, nombre: 'Lucía', lastInboundAt: new Date(), lastReplyAt: o.respuestasRecientes ? new Date() : null,
    borrador: o.borrador === null ? null : (o.borrador ?? null), borradorAt: null, createdBy: 'mem-1',
    importacion: o.importacion ?? null, importacionAt: o.importacion ? new Date() : null,
  };
  const esUuid = (x: any) => x && typeof x === 'object';
  const prisma: any = {
    whatsappOwnerMessage: {
      findUnique: jest.fn().mockImplementation(async ({ where }: any) => mensajes.find((m) => m.externalId === where.externalId) ?? (o.yaEstaban?.includes(where.externalId) ? { id: 'previo' } : null)),
      create: jest.fn().mockImplementation(async ({ data }: any) => {
        const fila = { id: `m${mensajes.length + 1}`, createdAt: new Date(++reloj), procesadoAt: null, opcionId: null, ...data, adjuntos: Array.isArray(data.adjuntos) ? data.adjuntos : null };
        mensajes.push(fila);
        return fila;
      }),
      count: jest.fn().mockImplementation(async ({ where }: any) => mensajes.filter((m) => m.direction === where.direction && m.opcionId === where.opcionId).length),
      findFirst: jest.fn().mockImplementation(async ({ where }: any) => (where.id || where.opcionId
        ? mensajes.find((m) => (!where.id || m.id === where.id) && (!where.opcionId || m.opcionId === where.opcionId))
        : where.createdAt
        ? mensajes.find((m) => m.direction === where.direction && m.createdAt > where.createdAt.gt)
        : mensajes.filter((m) => m.direction === where.direction).at(-1)) ?? null),
      findMany: jest.fn().mockImplementation(async ({ where, orderBy, take }: any) => {
        let f = mensajes.filter((m) => m.ownerNumberId === where.ownerNumberId);
        if (where.procesadoAt === null) f = f.filter((m) => m.direction === 'IN' && !m.procesadoAt);
        f = [...f].sort((a, b) => (orderBy.createdAt === 'asc' ? 1 : -1) * (a.createdAt.getTime() - b.createdAt.getTime()));
        return take ? f.slice(0, take) : f;
      }),
      updateMany: jest.fn().mockImplementation(async ({ where, data }: any) => {
        if (typeof where.id === 'string') {
          const uno = mensajes.filter((m) => m.id === where.id && (!where.opcionId || m.opcionId === where.opcionId));
          uno.forEach((m) => Object.assign(m, data));
          return { count: uno.length };
        }
        const f = mensajes.filter((m) => where.id.in.includes(m.id) && !m.procesadoAt);
        f.forEach((m) => Object.assign(m, data));
        return { count: f.length };
      }),
    },
    whatsappOwnerNumber: {
      findFirst: jest.fn().mockImplementation(async () => ({ ...numero })),
      updateMany: jest.fn().mockImplementation(async ({ where, data }: any) => {
        if (where.importacion) { // el "reclamo" de la importación
          if (!numero.importacion) return { count: 0 };
          numero.importacion = null;
          return { count: 1 };
        }
        if ('importacion' in data) {
          numero.importacion = data.importacion && ((data.importacion as { productos?: unknown }).productos || (data.importacion as { ronda?: unknown }).ronda) ? data.importacion : null;
          numero.importacionAt = data.importacionAt;
          return { count: 1 };
        }
        if (where.borrador) { // el "reclamo" del borrador
          if (!numero.borrador || o.claim === 0) return { count: 0 };
          numero.borrador = null;
          return { count: 1 };
        }
        // Prisma.DbNull (el "nulo" de JSON) llega como un objeto sin campos de borrador.
        const { borrador, ...resto } = data;
        Object.assign(numero, resto, 'borrador' in data ? { borrador: borrador && (borrador as { fase?: string }).fase ? borrador : null } : {});
        return { count: 1 };
      }),
    },
    whatsappBotConfig: { findUnique: jest.fn().mockResolvedValue({ topeCreditos: null }) },
    whatsappBotTurn: { create: jest.fn().mockResolvedValue({}) },
    business: { findFirst: jest.fn().mockResolvedValue({ name: 'Rama', subdomain: 'rama' }) },
    subscription: { findUnique: jest.fn().mockResolvedValue(o.suscripcion ?? null) },
    category: { findMany: jest.fn().mockResolvedValue([{ name: 'Ropa' }]) },
  };
  void esUuid;
  const config: any = { get: (k: string) => ({ WHATSAPP_DUENO_ESPERA_MS: '0', WHATSAPP_DUENO_ESPERA_IMAGEN_MS: '0' } as Record<string, string>)[k] };
  const whatsapp: any = {
    guardarFotoDelDueno: jest.fn().mockImplementation(async (_b: string, mediaId: string) => `https://almacen/whatsapp-media/${BIZ}/chats/${mediaId}.jpg`),
    responderAlNumero: jest.fn().mockResolvedValue('wamid.OUT'),
    enviarInteractivoAlNumero: o.falloBotones ? jest.fn().mockRejectedValue(new Error('no acepta botones')) : jest.fn().mockResolvedValue('wamid.BOTONES'),
    enviarImagenAlNumero: jest.fn().mockResolvedValue('wamid.IMG'),
    enviarDocumentoAlNumero: jest.fn().mockResolvedValue('wamid.DOC'),
  };
  const duenos: any = { registrarRespuesta: jest.fn().mockResolvedValue(undefined) };
  const bot: any = { tienePack: jest.fn().mockResolvedValue(o.pack !== false), cupo: jest.fn().mockResolvedValue({ usados: o.usados ?? 0, limite: 2000 }) };
  const productos: any = {
    esVidriera: jest.fn().mockResolvedValue(!!o.vidriera),
    esTurismo: jest.fn().mockResolvedValue(false),
    cargarCategorias: jest.fn().mockResolvedValue([{ id: 'cat-1', name: 'Calzado' }, { id: 'cat-2', name: 'Ropa' }]),
    crearCategoria: jest.fn().mockImplementation(async (n: string) => ({ id: 'cat-n', name: n })),
    crear: jest.fn().mockResolvedValue(o.creacion ?? { ok: true, id: 'abcdef12-0000-4000-8000-000000000000', estado: 'PUBLISHED', fotosSubidas: 2, fotosTotal: 2 }),
    buscarProducto: jest.fn().mockResolvedValue({ ok: true, id: 'abcdef12-0000-4000-8000-000000000000', nombre: 'Remera Lisa', valores: ['Rojo', 'Azul'] }),
    aplicarFotos: jest.fn().mockResolvedValue({ ok: true, subidas: 2, total: 2, borradas: 0 }),
  };
  const vueltas = [...(o.eventos ?? [texto('Hola Lucía, ¿cómo se llama el producto y a qué precio?')])];
  const historiales: LlmMessage[][] = [];
  const llm: any = {
    streamChat: jest.fn().mockImplementation(async function* ({ messages }: { messages: LlmMessage[] }) {
      historiales.push(messages.map((m) => ({ ...m })));
      for (const ev of vueltas.shift() ?? texto('ok')) yield ev;
    }),
  };
  const orbi: any = {
    turno: jest.fn().mockResolvedValue(o.turno ?? { texto: 'Hoy vendiste $10.000.', propuestas: [] }),
    confirmar: jest.fn().mockResolvedValue({ ok: true, mensaje: 'Listo ✅ Cambiar precio' }),
    cancelar: jest.fn().mockResolvedValue('Listo, no hice nada.'),
  };
  const importacion: any = {
    leer: jest.fn().mockResolvedValue({ ok: true, resumen: 'Leí *2 productos* para importar', pendiente: { productos: [{ nombre: 'A' }, { nombre: 'B' }], creadaAt: new Date().toISOString() } }),
    importar: jest.fn().mockResolvedValue({ creados: 2, fallidos: [], categoriasNuevas: [] }),
  };
  whatsapp.mostrarEscribiendo = jest.fn().mockResolvedValue(undefined);
  whatsapp.bajarDocumentoDelDueno = jest.fn().mockResolvedValue(Buffer.from('xlsx'));
  const ruteo: any = { atajoDelDueno: jest.fn().mockResolvedValue(null) };
  const miradas = [...(o.miradas ?? [])];
  const imagenes: any = {
    mirarFoto: jest.fn().mockImplementation(async () => miradas.shift() ?? null),
    trabajar: jest.fn().mockResolvedValue({ ok: true, limpia: `https://almacen/whatsapp-media/${BIZ}/chats/limpia.jpg`, motor: 'ia' }),
    terminar: jest.fn().mockResolvedValue(`https://almacen/whatsapp-media/${BIZ}/chats/placa.jpg`),
    buscarProducto: jest.fn().mockResolvedValue(o.producto ?? {}),
    productoDeLaCharla: jest.fn().mockResolvedValue(o.deLaCharla ?? {}),
    productoPorId: jest.fn().mockResolvedValue(o.deLaCharla ?? {}),
  };
  const soporte: any = { desdeWhatsapp: jest.fn().mockResolvedValue(7) };
  const svc = new WhatsappAsistenteDelDuenoService(
    prisma, config, whatsapp, duenos, bot, productos, llm, importacion, o.gestion ? orbi : undefined, ruteo, undefined, soporte, undefined, undefined, o.miradas ? imagenes : undefined, undefined, o.pedidos as never,
  );
  return { imagenes, soporte, svc, prisma, numero, mensajes, whatsapp, duenos, bot, productos, llm, historiales, orbi, importacion, ruteo };
}

let seq = 0;
const NUMERO: NumeroDelDueno = { id: 'n1', waId: PERSONAL, nombre: 'Lucía', lastInboundAt: new Date(), lastReplyAt: null };
const msg = (extra: Partial<MensajeDelDueno> = {}): MensajeDelDueno => ({ businessId: BIZ, canalId: BIZ, numero: NUMERO, messageId: `wamid.${++seq}`, tipo: 'text', texto: 'hola', ...extra });
const foto = (mediaId: string, pie = ''): MensajeDelDueno => msg({ tipo: 'image', mediaId, texto: pie });

const completo = (extra: Partial<BorradorProducto> = {}): BorradorProducto => ({
  ...borradorVacio(), nombre: 'Zapatillas Nike', precio: 45000, categoria: { id: 'cat-1', nombre: 'Calzado' }, stock: 3, fotos: [{ url: `https://almacen/whatsapp-media/${BIZ}/chats/f1.jpg` }], fase: 'CONFIRMANDO', ...extra,
});

describe('el saludo automático del WhatsApp Business del dueño', () => {
  it('no se contesta (pasó con Venus Style al recibir el aviso, 16/12)', async () => {
    const t = armar();
    await t.svc.atender([msg({ texto: 'Holaa! 🛍️ ✨ Gracias por escribir a Venus Style.\n\nEn un ratito te respondemos 🖤 Mientras tanto, podés chusmear nuestra tienda online' })]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero).not.toHaveBeenCalled();
    expect(t.whatsapp.enviarInteractivoAlNumero).not.toHaveBeenCalled();
  });
});

describe('los botones de un pedido', () => {
  it('atiende los de dos pedidos tocados seguidos y manda los botones que siguen', async () => {
    const boton = jest.fn().mockImplementation(async (_b: string, _m: string, id: string) => (id.endsWith('o-1') ? { texto: 'Confirmado 1', botones: [['enviado', 'Ya lo envié']] } : { texto: 'Cancelado 2' }));
    const t = armar({ gestion: true, pedidos: { boton } });
    await t.svc.atender([msg({ tipo: 'button', texto: 'Confirmar pedido', opcionId: 'dueno-pedido:ok:o-1' }), msg({ tipo: 'interactive', texto: 'Cancelar', opcionId: 'dueno-pedido:avisar:o-2' })]);
    expect(boton.mock.calls).toEqual([[BIZ, 'mem-1', 'dueno-pedido:ok:o-1'], [BIZ, 'mem-1', 'dueno-pedido:avisar:o-2']]);
    expect(t.whatsapp.enviarInteractivoAlNumero.mock.calls[0][2].action.buttons[0].reply).toEqual({ id: 'dueno-pedido:enviado:o-1', title: 'Ya lo envié' });
    expect(t.whatsapp.responderAlNumero).toHaveBeenCalledWith(BIZ, PERSONAL, 'Cancelado 2', expect.any(Date));
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });
});

describe('armar el producto', () => {
  it('con fotos y datos sueltos, la IA los guarda y el sistema muestra el resumen con los tres botones', async () => {
    const t = armar({
      eventos: [vuelta(llamada('actualizar_borrador', { nombre: 'Zapatillas Nike', precio: 45000, stock: 3, categoria: 'calzado', descripcion: 'Zapatillas Nike cómodas.' }))],
    });
    await t.svc.atender([foto('img1'), foto('img2', 'zapatillas nike 45 mil, 3 en stock')]);

    expect(t.llm.streamChat).toHaveBeenCalledTimes(1); // solo la extracción: el resumen lo muestra el sistema, sin conversar
    // Lo manda el sistema, no el modelo: con botones y el resumen validado.
    expect(t.whatsapp.enviarInteractivoAlNumero).toHaveBeenCalledTimes(1);
    const [biz, waId, interactivo] = t.whatsapp.enviarInteractivoAlNumero.mock.calls[0];
    expect([biz, waId]).toEqual([BIZ, PERSONAL]);
    expect(interactivo.action.buttons.map((b: any) => b.reply.id)).toEqual([ID_PUBLICAR, ID_COMO_BORRADOR, ID_CAMBIAR]);
    expect(interactivo.action.buttons.map((b: any) => b.reply.title)).toEqual(['Publicar', 'Guardar borrador', 'Cambiar']);
    expect(interactivo.body.text).toContain('*Zapatillas Nike*');
    expect(interactivo.body.text).toContain('Fotos: 2');
    expect(t.whatsapp.responderAlNumero).not.toHaveBeenCalled(); // el texto del modelo no se manda además del resumen
    // El borrador quedó guardado, esperando confirmación, con las dos fotos.
    expect(t.numero.borrador).toMatchObject({ nombre: 'Zapatillas Nike', precio: 45000, stock: 3, fase: 'CONFIRMANDO', categoria: { id: 'cat-1' } });
    expect(t.numero.borrador.fotos).toHaveLength(2);
    expect(t.productos.crear).not.toHaveBeenCalled(); // nada se crea sin que el dueño lo confirme
  });

  it('con solo fotos, la IA pregunta lo que falta y las fotos quedan en el borrador', async () => {
    const t = armar({ eventos: [texto('Recibí las fotos 📸 ¿Cómo se llama el producto y a qué precio?')] });
    await t.svc.atender([foto('a'), foto('b'), foto('c')]);
    expect(t.whatsapp.responderAlNumero).toHaveBeenCalledWith(BIZ, PERSONAL, expect.stringContaining('¿Cómo se llama'), expect.any(Date));
    expect(t.numero.borrador.fotos).toHaveLength(3);
    expect(t.historiales[0].at(-1)?.content.match(/\[mandó una foto\]/g)).toHaveLength(3); // la IA sabe que llegaron
    expect(t.historiales[0][0].content).toContain('llegaron 3 fotos');
  });

  it('las fotos se guardan con la dirección de la carpeta del negocio y las guarda el servicio de WhatsApp', async () => {
    const t = armar();
    await t.svc.atender([foto('mediaX')]);
    expect(t.whatsapp.guardarFotoDelDueno).toHaveBeenCalledWith(BIZ, 'mediaX', BIZ);
    expect(t.numero.borrador.fotos[0].url).toContain(`/${BIZ}/chats/mediaX.jpg`);
  });

  it('no pasa de 10 fotos por producto y avisa', async () => {
    const t = armar({ eventos: [texto('Listo.')] });
    await t.svc.atender(Array.from({ length: MAX_FOTOS_POR_WHATSAPP + 2 }, (_, i) => foto(`f${i}`)));
    expect(t.numero.borrador.fotos).toHaveLength(MAX_FOTOS_POR_WHATSAPP);
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('las 2 de más');
  });

  it('un dato inválido que manda la IA vuelve como error y no entra al borrador', async () => {
    const t = armar({ eventos: [vuelta(llamada('actualizar_borrador', { nombre: 'Remera', precio: '45 mil' })), texto('¿A qué precio, en números?')] });
    await t.svc.atender([msg({ texto: 'remera a 45 mil' })]);
    expect(t.numero.borrador).toMatchObject({ nombre: 'Remera' });
    expect(t.numero.borrador.precio).toBeUndefined();
    // La conversación se entera de lo que el sistema no pudo guardar, para resolverlo con el dueño.
    expect(t.historiales[1][0].content).toContain('NO pudo guardar');
    expect(t.historiales[1][0].content).toContain('El precio tiene que ser un número');
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('¿A qué precio');
  });

  it('el estado actual del borrador va en el prompt, para que la IA no tenga que acordarse', async () => {
    const t = armar({ borrador: completo({ fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() }) });
    await t.svc.atender([msg({ texto: 'ponele 50 mil' })]);
    expect(t.historiales[0][0].content).toContain('"nombre":"Zapatillas Nike"');
    expect(t.historiales[0][0].content).toContain('"precio":45000');
  });

  it('un borrador que quedó quieto más de 2 horas arranca de cero', async () => {
    const t = armar({ borrador: { ...completo(), actualizadoEn: new Date(Date.now() - 3 * 3600_000).toISOString() } });
    await t.svc.atender([msg({ texto: 'hola' })]);
    expect(t.historiales[0][0].content).toContain('"nombre":null');
  });

  it('descartar_borrador lo borra del número', async () => {
    const t = armar({ borrador: completo({ fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() }), eventos: [texto(''), vuelta(llamada('descartar_borrador')), texto('Listo, lo descarté.')] });
    await t.svc.atender([msg({ texto: 'no, mejor cancelá' })]);
    expect(t.numero.borrador).toBeNull();
  });
});

describe('confirmar y crear', () => {
  const conResumen = (o: Opciones = {}) => armar({ ...o, borrador: completo({ actualizadoEn: new Date().toISOString() }) });

  it('"Publicar" crea el producto publicado con el servicio del formulario y contesta con el link', async () => {
    const t = conResumen();
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Publicar', opcionId: ID_PUBLICAR })]);
    expect(t.llm.streamChat).not.toHaveBeenCalled(); // un botón no pasa por la IA
    expect(t.productos.crear).toHaveBeenCalledWith(BIZ, expect.objectContaining({ nombre: 'Zapatillas Nike', precio: 45000 }), true);
    const respuesta = t.whatsapp.responderAlNumero.mock.calls[0][2];
    expect(respuesta).toContain('ya está publicado');
    expect(respuesta).toContain('https://rama.orbita.site/p/abcdef12');
    expect(t.numero.borrador).toBeNull();
  });

  it('un "sí" suelto con el resumen a la vista también publica', async () => {
    const t = conResumen();
    await t.svc.atender([msg({ texto: 'dale' })]);
    expect(t.productos.crear).toHaveBeenCalledWith(BIZ, expect.anything(), true);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
  });

  it('"Guardar borrador" lo crea como borrador y lo aclara', async () => {
    const t = conResumen({ creacion: { ok: true, id: 'p-1', estado: 'DRAFT', fotosSubidas: 1, fotosTotal: 1 } });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Guardar borrador', opcionId: ID_COMO_BORRADOR })]);
    expect(t.productos.crear).toHaveBeenCalledWith(BIZ, expect.anything(), false);
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('quedó guardado como borrador');
  });

  it('tocar dos veces el botón no crea dos productos', async () => {
    const t = conResumen({ claim: 0 });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Publicar', opcionId: ID_PUBLICAR })]);
    expect(t.productos.crear).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('ya se cargó');
  });

  it('si el formulario lo rechaza (por ejemplo, nombre repetido), el dueño lo sabe y el borrador no se pierde', async () => {
    const t = conResumen({ creacion: { ok: false, error: 'Ya existe un producto con ese nombre' } });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Publicar', opcionId: ID_PUBLICAR })]);
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('Ya existe un producto con ese nombre');
    expect(t.numero.borrador).toMatchObject({ nombre: 'Zapatillas Nike', fase: 'RECOLECTANDO' });
  });

  it('avisa si no pudo guardar todas las fotos', async () => {
    const t = conResumen({ creacion: { ok: true, id: 'p-1', estado: 'PUBLISHED', fotosSubidas: 1, fotosTotal: 3 } });
    await t.svc.atender([msg({ texto: 'sí' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('solo pude guardar 1 de 3 fotos');
  });

  it('"Cambiar" pregunta qué cambiar, sin gastar IA, y vuelve a recolectar', async () => {
    const t = conResumen();
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Cambiar', opcionId: ID_CAMBIAR })]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('qué querés cambiar');
    expect(t.numero.borrador.fase).toBe('RECOLECTANDO');
  });

  it('un "Publicar" viejo, cuando el resumen ya no es el vigente, no publica', async () => {
    const t = armar({ borrador: completo({ fase: 'RECOLECTANDO', actualizadoEn: new Date().toISOString() }), eventos: [texto('¿Querés que te muestre el resumen de nuevo?')] });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Publicar', opcionId: ID_PUBLICAR })]);
    expect(t.productos.crear).not.toHaveBeenCalled();
  });

  it('con fotos nuevas después del resumen, un "sí" no publica sin que lo vea de nuevo', async () => {
    const t = conResumen();
    t.llm.streamChat.mockImplementationOnce(async function* () { for (const e of texto('Sumé la foto. ¿Lo publico?')) yield e; });
    await t.svc.atender([foto('nueva'), msg({ texto: 'dale' })]);
    expect(t.productos.crear).not.toHaveBeenCalled();
  });

  it('si WhatsApp no deja mandar los botones, el resumen va en texto con "sí"', async () => {
    const t = armar({ falloBotones: true, eventos: [vuelta(llamada('actualizar_borrador', { nombre: 'Remera', precio: 9000, stock: 2, categoria: 'ropa' }))] });
    await t.svc.atender([msg({ texto: 'remera 9000, 2 unidades, ropa' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('Respondé *sí* para publicarlo');
  });
});

describe('cuándo no hace nada o avisa', () => {
  it('un mensaje que ya se procesó (Meta reintenta) no se procesa de nuevo', async () => {
    const t = armar({ yaEstaban: ['wamid.repetido'] });
    await t.svc.atender([msg({ messageId: 'wamid.repetido' })]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero).not.toHaveBeenCalled();
  });

  it('si llegó otro mensaje mientras esperaba, deja el turno a ese', async () => {
    const t = armar();
    const primero = msg({ texto: 'zapatillas' });
    // Un mensaje más nuevo entra justo mientras el primero espera.
    const original = t.prisma.whatsappOwnerMessage.findFirst;
    t.prisma.whatsappOwnerMessage.findFirst = jest.fn().mockImplementation(async (args: any) => {
      await t.prisma.whatsappOwnerMessage.create({ data: { businessId: BIZ, ownerNumberId: 'n1', externalId: 'wamid.mas-nuevo', direction: 'IN', tipo: 'text', texto: 'nike' } });
      return original(args);
    });
    await t.svc.atender([primero]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
  });

  it('varios mensajes seguidos se atienden en un solo turno de la IA', async () => {
    const t = armar({ eventos: [vuelta(llamada('actualizar_borrador', { nombre: 'Zapatillas Nike', precio: 45000 })), texto('Dale, ¿en qué categoría va?')] });
    await t.svc.atender([msg({ texto: 'zapatillas nike' }), foto('a'), msg({ texto: '45 mil' })]);
    expect(t.llm.streamChat).toHaveBeenCalledTimes(2); // extraer + conversar, una sola vez para los tres mensajes
    expect(t.historiales[0].at(-1)?.content).toContain('zapatillas nike');
    expect(t.historiales[0].at(-1)?.content).toContain('45 mil');
  });

  it('sin el paquete Avanzado explica que es una función del paquete (una vez por hora)', async () => {
    const t = armar({ pack: false });
    await t.svc.atender([msg()]);
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('son del plan *Avanzado*');
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    const seguido = armar({ pack: false, respuestasRecientes: true });
    await seguido.svc.atender([msg()]);
    expect(seguido.whatsapp.responderAlNumero).not.toHaveBeenCalled();
  });

  it('con el cupo del mes agotado no gasta IA y lo manda al panel', async () => {
    const t = armar({ usados: 5000 });
    await t.svc.atender([msg()]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('cupo mensual');
  });

  it('un audio (o video) todavía no se entiende: se lo dice sin gastar IA', async () => {
    const t = armar();
    await t.svc.atender([msg({ tipo: 'audio', texto: '' })]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('entiendo texto, fotos y archivos de Excel');
  });

  it('si la IA falla, contesta con un aviso y no pierde las fotos', async () => {
    const t = armar();
    t.llm.streamChat.mockImplementation(async function* () { throw new Error('429'); });
    await t.svc.atender([foto('a'), foto('b')]);
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('Tuve un problema');
    expect(t.numero.borrador.fotos).toHaveLength(2);
    expect(t.prisma.whatsappBotTurn.create.mock.calls[0][0].data).toMatchObject({ status: 'error', errorCategory: 'modelo' });
  });

  it('si desvincularon el número mientras tanto, no hace nada', async () => {
    const t = armar();
    t.prisma.whatsappOwnerNumber.findFirst.mockResolvedValue(null);
    await t.svc.atender([msg()]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
  });

  it('si no puede contestar (ventana vencida, token) no tira', async () => {
    const t = armar();
    t.whatsapp.responderAlNumero.mockRejectedValue(new Error('token vencido'));
    await expect(t.svc.atender([msg()])).resolves.toBeUndefined();
  });
});

describe('cuentas', () => {
  it('cada turno de la IA queda anotado con su costo, junto con el resto de Orbi en WhatsApp', async () => {
    const t = armar();
    await t.svc.atender([msg({ texto: 'hola' })]);
    const turno = t.prisma.whatsappBotTurn.create.mock.calls[0][0].data;
    expect(turno).toMatchObject({ businessId: BIZ, conversationId: null, status: 'ok', rounds: 2 }); // extraer + conversar
    expect(turno.credits).toBeGreaterThan(0);
  });

  it('lo que Orbi contesta queda en la charla del dueño (memoria), no en la bandeja de clientes', async () => {
    const t = armar({ eventos: [texto(''), texto('¿Cómo se llama?')] });
    await t.svc.atender([msg({ texto: 'quiero cargar un producto' })]);
    expect(t.mensajes.map((m) => m.direction)).toEqual(['IN', 'OUT']);
    expect(t.mensajes[1]).toMatchObject({ direction: 'OUT', texto: '¿Cómo se llama?', externalId: 'wamid.OUT' });
    expect(t.duenos.registrarRespuesta).toHaveBeenCalledWith(BIZ, 'n1');
  });
});

describe('manejar la tienda (Orbi del panel)', () => {
  it('un pedido que no es cargar un producto va a Orbi del panel, con el miembro que vinculó el número', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ texto: '¿cuánto vendí hoy?' })]);
    expect(t.llm.streamChat).not.toHaveBeenCalled(); // no pasa por el armado de productos
    expect(t.orbi.turno).toHaveBeenCalledWith(expect.objectContaining({ businessId: BIZ, memberId: 'mem-1', mensaje: '¿cuánto vendí hoy?' }));
    expect(t.whatsapp.responderAlNumero).toHaveBeenCalledWith(BIZ, PERSONAL, 'Hoy vendiste $10.000.', expect.any(Date));
  });

  it('cada cambio propuesto llega con Confirmar y Cancelar, y el botón lleva solo el id', async () => {
    const t = armar({ gestion: true, turno: { texto: 'Te dejo el cambio:', propuestas: [{ actionId: 'acc-1', resumen: 'Cambiar "Remera": precio a $5000' }] } });
    await t.svc.atender([msg({ texto: 'poné la remera a 5000' })]);
    const [, , interactivo] = t.whatsapp.enviarInteractivoAlNumero.mock.calls[0];
    expect(interactivo.body.text).toBe('Cambiar "Remera": precio a $5000');
    expect(interactivo.action.buttons.map((b: any) => [b.reply.id, b.reply.title])).toEqual([['dueno-ok:acc-1', 'Confirmar'], ['dueno-no:acc-1', 'Cancelar']]);
  });

  it('tocar Confirmar aplica la acción y tocar Cancelar la descarta', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Confirmar', opcionId: 'dueno-ok:acc-1' })]);
    expect(t.orbi.confirmar).toHaveBeenCalledWith('acc-1', BIZ, 'mem-1');
    expect(t.whatsapp.responderAlNumero).toHaveBeenLastCalledWith(BIZ, PERSONAL, 'Listo ✅ Cambiar precio', expect.any(Date));
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Cancelar', opcionId: 'dueno-no:acc-2' })]);
    expect(t.orbi.cancelar).toHaveBeenCalledWith('acc-2', BIZ, 'mem-1');
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('un "sí" escrito confirma el último cambio propuesto', async () => {
    const t = armar({ gestion: true, turno: { texto: '', propuestas: [{ actionId: 'acc-9', resumen: 'Pausar el cupón "VERANO"' }] } });
    await t.svc.atender([msg({ texto: 'pausá el cupón verano' })]);
    await t.svc.atender([msg({ texto: 'sí' })]);
    expect(t.orbi.confirmar).toHaveBeenCalledWith('acc-9', BIZ, 'mem-1');
    expect(t.orbi.turno).toHaveBeenCalledTimes(1);
  });

  it('"cargar un producto" va al armado con fotos, no a Orbi del panel', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ texto: 'quiero cargar un producto nuevo' })]);
    expect(t.llm.streamChat).toHaveBeenCalled();
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('por el número de Órbita: contesta por ese número, y las fotos van a la carpeta de la tienda', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ canalId: 'orbita', texto: '¿cuántos pedidos tengo?' })]);
    expect(t.whatsapp.responderAlNumero).toHaveBeenCalledWith('orbita', PERSONAL, 'Hoy vendiste $10.000.', expect.any(Date));
    await t.svc.atender([msg({ canalId: 'orbita', tipo: 'image', mediaId: 'f9', texto: '' })]);
    expect(t.whatsapp.guardarFotoDelDueno).toHaveBeenCalledWith('orbita', 'f9', BIZ);
  });

  it('por el número de Órbita, "quiero pagar" lo resuelve la empresa', async () => {
    const t = armar({ gestion: true });
    t.ruteo.atajoDelDueno.mockResolvedValueOnce(['Para activar tu plan abrí este link']);
    await t.svc.atender([msg({ canalId: 'orbita', texto: 'quiero pagar' })]);
    expect(t.ruteo.atajoDelDueno).toHaveBeenCalledWith(BIZ, PERSONAL, { texto: 'quiero pagar' });
    expect(t.orbi.turno).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero).toHaveBeenCalledWith('orbita', PERSONAL, 'Para activar tu plan abrí este link', expect.any(Date));
  });

  it('el botón "Quiero pagar" del aviso se contesta aunque haya un producto a medio cargar', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ canalId: 'orbita', texto: 'quiero cargar un producto nuevo' })]);
    t.llm.streamChat.mockClear();
    t.ruteo.atajoDelDueno.mockResolvedValueOnce(['Para activar el plan abrí este link']);
    await t.svc.atender([msg({ canalId: 'orbita', tipo: 'button', texto: 'Quiero pagar' })]);
    expect(t.whatsapp.responderAlNumero).toHaveBeenLastCalledWith('orbita', PERSONAL, 'Para activar el plan abrí este link', expect.any(Date));
    expect(t.llm.streamChat).not.toHaveBeenCalled();
  });

  it('con varias tiendas, "cambiar de tienda" manda la lista para elegir', async () => {
    const t = armar({ gestion: true });
    const tiendas = [{ numeroId: 'n1', businessId: BIZ, nombre: 'Rama' }, { numeroId: 'n2', businessId: 'biz-2', nombre: 'Otra' }];
    await t.svc.atender([msg({ canalId: 'orbita', texto: 'cambiar de tienda', tiendas })]);
    const [, , interactivo] = t.whatsapp.enviarInteractivoAlNumero.mock.calls[0];
    expect(interactivo.type).toBe('list');
    expect(interactivo.action.sections[0].rows.map((r: any) => r.id)).toEqual(['dueno-tienda:n1', 'dueno-tienda:n2']);
  });
});

describe('un negocio de Turnos', () => {
  const tiendas = [
    { numeroId: 'n1', businessId: BIZ, nombre: 'Barbería Lucho', rubro: 'Barbería', esTurnos: true },
    { numeroId: 'n2', businessId: 'biz-2', nombre: 'Venus', rubro: 'Tienda', esTurnos: false },
  ];
  const deTurnos = (extra: Partial<MensajeDelDueno> = {}) => msg({ canalId: 'orbita', esTurnos: true, ...extra });

  it('lo que pide va a Orbi, nunca al armado de un producto', async () => {
    const t = armar({ gestion: true, turno: { texto: '', propuestas: [{ actionId: 'a-1', resumen: 'Cerrar la agenda el lunes' }] } });
    await t.svc.atender([deTurnos({ texto: 'cargar producto: corte 5000' })]);
    expect(t.orbi.turno).toHaveBeenCalledWith(expect.objectContaining({ businessId: BIZ, mensaje: 'cargar producto: corte 5000' }));
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.whatsapp.enviarInteractivoAlNumero.mock.calls[0][2].body.text).toBe('Cerrar la agenda el lunes');
  });

  it('una foto sola no arma nada: le dice que se cargan en el panel', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([deTurnos({ tipo: 'image', mediaId: 'f1', texto: '' })]);
    expect(t.whatsapp.responderAlNumero).toHaveBeenCalledWith('orbita', PERSONAL, expect.stringContaining('en el panel'), expect.any(Date));
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('sin el Avanzado, lo cuenta con palabras de Turnos', async () => {
    const t = armar({ gestion: true, pack: false });
    await t.svc.atender([deTurnos({ texto: '¿qué tengo hoy?' })]);
    const dicho = t.whatsapp.responderAlNumero.mock.calls[0][2];
    expect(dicho).toContain('agenda');
    expect(dicho).not.toMatch(/producto|tienda|stock/i);
  });

  it('con varios negocios y sin decir cuál, pregunta con la lista y deja lo que escribió pendiente', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([deTurnos({ texto: 'el lunes no trabajo', tiendas, preguntarNegocio: true })]);
    const lista = t.whatsapp.enviarInteractivoAlNumero.mock.calls[0][2];
    expect(lista.body.text).toBe('¡Hola! ¿Con cuál de tus negocios seguimos?');
    expect(lista.action.sections[0].rows).toEqual([
      { id: 'dueno-tienda:n1', title: 'Barbería Lucho', description: 'Barbería' },
      { id: 'dueno-tienda:n2', title: 'Venus', description: 'Tienda' },
    ]);
    expect(t.orbi.turno).not.toHaveBeenCalled();
    expect(t.mensajes.find((m) => m.direction === 'IN').procesadoAt).toBeNull();

    // Elige: se atiende lo que ya había pedido, sin que lo repita.
    await t.svc.atender([deTurnos({ tipo: 'interactive', texto: 'Barbería Lucho', opcionId: 'dueno-tienda:n1', tiendas })]);
    expect(t.orbi.turno).toHaveBeenCalledWith(expect.objectContaining({ mensaje: 'el lunes no trabajo' }));
  });

  it('si solo había saludado, al elegir le pregunta qué necesita', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([deTurnos({ texto: 'hola', tiendas, preguntarNegocio: true })]);
    await t.svc.atender([deTurnos({ texto: 'la barbería', tiendas })]);
    expect(t.whatsapp.responderAlNumero).toHaveBeenCalledWith('orbita', PERSONAL, expect.stringContaining('ahora estás manejando *Barbería Lucho*'), expect.any(Date));
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('con varios negocios, lo que confirma dice en cuál', async () => {
    const t = armar({ gestion: true, turno: { texto: '', propuestas: [{ actionId: 'a-1', resumen: 'Cerrar la agenda el lunes' }] } });
    await t.svc.atender([deTurnos({ texto: 'el lunes no trabajo', tiendas })]);
    expect(t.whatsapp.enviarInteractivoAlNumero.mock.calls[0][2].body.text).toBe('*Barbería Lucho*\nCerrar la agenda el lunes');
  });
});

describe('importar muchos productos', () => {
  it('un Excel se baja con el número que lo recibió, se lee y se muestra el resumen con Importar y Cancelar', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ tipo: 'document', texto: '', documento: { mediaId: 'doc1', nombre: 'productos.xlsx' } })]);
    expect(t.whatsapp.bajarDocumentoDelDueno).toHaveBeenCalledWith(BIZ, 'doc1', expect.any(Number));
    expect(t.importacion.leer).toHaveBeenCalledWith(BIZ, { archivo: expect.any(Buffer), nombre: 'productos.xlsx' });
    const [, , interactivo] = t.whatsapp.enviarInteractivoAlNumero.mock.calls[0];
    expect(interactivo.action.buttons.map((b: any) => b.reply.title)).toEqual(['Importar', 'Cancelar']);
    expect(t.numero.importacion.productos).toHaveLength(2);
    expect(t.importacion.importar).not.toHaveBeenCalled(); // nada se crea sin el botón
  });

  it('un archivo que no es Excel ni csv no se baja', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ tipo: 'document', texto: '', documento: { mediaId: 'doc2', nombre: 'foto.pdf' } })]);
    expect(t.whatsapp.bajarDocumentoDelDueno).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('.xlsx');
  });

  it('las filas pegadas de una planilla también se importan', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ texto: 'Remera\tRopa\t5000\nBuzo\tRopa\t9000' })]);
    expect(t.importacion.leer).toHaveBeenCalledWith(BIZ, { texto: 'Remera\tRopa\t5000\nBuzo\tRopa\t9000' });
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('Importar crea los productos una sola vez', async () => {
    const t = armar({ gestion: true, importacion: { productos: [{ nombre: 'A' }, { nombre: 'B' }], creadaAt: new Date().toISOString() } });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Importar', opcionId: 'dueno-importar' })]);
    expect(t.importacion.importar).toHaveBeenCalledTimes(1);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('Importé *2 productos*');
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Importar', opcionId: 'dueno-importar' })]);
    expect(t.importacion.importar).toHaveBeenCalledTimes(1);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('ya se hizo o venció');
  });
});

describe('fotos para un producto que ya existe', () => {
  const pendientes = (extra: Partial<BorradorProducto> = {}): BorradorProducto => ({
    ...borradorVacio(), fotos: [{ url: `https://almacen/whatsapp-media/${BIZ}/chats/f1.jpg` }, { url: `https://almacen/whatsapp-media/${BIZ}/chats/f2.jpg` }],
    fase: 'CONFIRMANDO', destino: { productoId: 'abcdef12-0000-4000-8000-000000000000', nombre: 'Remera Lisa', modo: 'reemplazar', valor: 'Rojo' }, ...extra,
  });

  it('con el nombre del producto en el mensaje, la IA lo apunta y el sistema pide Confirmar o Cancelar', async () => {
    const t = armar({
      eventos: [texto(''), vuelta(llamada('fotos_para_producto_existente', { producto: 'remera lisa', modo: 'reemplazar', valor: 'rojo' }))],
    });
    await t.svc.atender([foto('a', 'fotos nuevas de la remera lisa roja'), foto('b')]);
    expect(t.productos.buscarProducto).toHaveBeenCalledWith(BIZ, 'remera lisa');
    const interactivo = t.whatsapp.enviarInteractivoAlNumero.mock.calls.at(-1)[2];
    expect(interactivo.action.buttons.map((b: any) => b.reply.id)).toEqual([ID_FOTOS_OK, ID_FOTOS_NO]);
    expect(interactivo.body.text).toContain('Cambiar las fotos de Rojo de *Remera Lisa* por estas 2 fotos');
    expect(t.numero.borrador).toMatchObject({ fase: 'CONFIRMANDO', destino: { modo: 'reemplazar', valor: 'Rojo' } });
    expect(t.productos.aplicarFotos).not.toHaveBeenCalled();
  });

  it('Confirmar las sube una sola vez y contesta con el link', async () => {
    const t = armar({ borrador: pendientes() });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Confirmar', opcionId: ID_FOTOS_OK })]);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.productos.aplicarFotos).toHaveBeenCalledWith(BIZ, expect.objectContaining({ productoId: 'abcdef12-0000-4000-8000-000000000000', modo: 'reemplazar' }), expect.any(Array));
    const r = t.whatsapp.responderAlNumero.mock.calls[0][2];
    expect(r).toContain('Cambié las 2 fotos de Rojo en *Remera Lisa*');
    expect(r).toContain('https://rama.orbita.site/p/abcdef12');
    expect(t.numero.borrador).toBeNull();
    // Un segundo toque no las sube de nuevo.
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Confirmar', opcionId: ID_FOTOS_OK })]);
    expect(t.productos.aplicarFotos).toHaveBeenCalledTimes(1);
  });

  it('un "sí" escrito también confirma', async () => {
    const t = armar({ borrador: pendientes() });
    await t.svc.atender([msg({ texto: 'si' })]);
    expect(t.productos.aplicarFotos).toHaveBeenCalledTimes(1);
    expect(t.productos.crear).not.toHaveBeenCalled();
  });

  it('Cancelar las descarta sin tocar el producto', async () => {
    const t = armar({ borrador: pendientes() });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Cancelar', opcionId: ID_FOTOS_NO })]);
    expect(t.productos.aplicarFotos).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('no cambié ninguna foto');
    expect(t.numero.borrador).toBeNull();
  });

  it('la leyenda de la foto queda con ella y asigna el color si el producto nuevo ya tiene variantes', async () => {
    const conColores = { ...borradorVacio(), opciones: [{ nombre: 'Color', valores: ['Rojo', 'Azul'] }], variantes: [{ valores: ['Rojo'] }, { valores: ['Azul'] }] } as BorradorProducto;
    const t = armar({ borrador: conColores, eventos: [texto('¿Cómo se llama?')] });
    await t.svc.atender([foto('a', 'la azul')]);
    expect(t.numero.borrador.fotos).toEqual([{ url: `https://almacen/whatsapp-media/${BIZ}/chats/a.jpg`, leyenda: 'la azul', valor: 'Azul' }]);
  });
});

describe('carga masiva: plantilla, listas, Excel acomodado y fotos de a uno', () => {
  const pendienteAcomodada = () => ({
    acomodado: true,
    creadaAt: new Date().toISOString(),
    productos: [
      { nombre: 'Remera lisa', categoria: 'Ropa', fila: 1, input: { name: 'Remera lisa', basePrice: 15000, status: 'DRAFT', options: [{ name: 'Talle', values: ['S', 'M'] }], variants: [{ price: 15000, optionValues: ['S'], initialStock: 2 }, { price: 15000, optionValues: ['M'], initialStock: 5 }] } },
      { nombre: 'Gorra', categoria: 'Accesorios', fila: 2, input: { name: 'Gorra', basePrice: 9000, cost: 4000, status: 'DRAFT', variants: [{ price: 9000, optionValues: [], initialStock: 3 }] } },
    ],
  });

  it('"mandame la plantilla" manda el Excel de la plantilla como archivo, sin pasar por la IA', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ texto: 'me mandás la plantilla para cargar productos?' })]);
    expect(t.whatsapp.enviarDocumentoAlNumero).toHaveBeenCalledWith(BIZ, PERSONAL, expect.objectContaining({ nombre: 'plantilla-productos.xlsx', buffer: expect.any(Buffer) }), expect.stringContaining('plantilla'), expect.any(Date));
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('si no se puede mandar el archivo, le dice dónde bajarla en el panel', async () => {
    const t = armar({ gestion: true });
    t.whatsapp.enviarDocumentoAlNumero.mockRejectedValueOnce(new Error('Meta'));
    await t.svc.atender([msg({ texto: 'pasame el formato del excel' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('Descargar plantilla');
  });

  it('una lista escrita (bloc de notas) va a la importación, no a Orbi del panel', async () => {
    const t = armar({ gestion: true });
    const lista = 'Remera lisa S M L 15000\nBuzo canguro 28 mil\nGorra $9.000';
    await t.svc.atender([msg({ texto: lista })]);
    expect(t.importacion.leer).toHaveBeenCalledWith(BIZ, { texto: lista });
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('leo la lista');
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('lo que escribe con el archivo le llega a la lectura (categoría o ganancia para todos)', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ tipo: 'document', texto: 'todos van en Ropa', documento: { mediaId: 'doc9', nombre: 'lista.xlsx' } })]);
    expect(t.importacion.leer).toHaveBeenCalledWith(BIZ, { archivo: expect.any(Buffer), nombre: 'lista.xlsx', pistas: 'todos van en Ropa' });
  });

  it('si Orbi lo acomodó, el resumen ofrece "Ver en Excel" y el botón manda la plantilla con sus productos', async () => {
    const t = armar({ gestion: true });
    t.importacion.leer.mockResolvedValueOnce({ ok: true, resumen: 'Leí *2 productos*', pendiente: pendienteAcomodada(), usos: [] });
    await t.svc.atender([msg({ tipo: 'document', texto: '', documento: { mediaId: 'doc3', nombre: 'stock.xlsx' } })]);
    const [, , interactivo] = t.whatsapp.enviarInteractivoAlNumero.mock.calls[0];
    expect(interactivo.action.buttons.map((b: any) => b.reply.title)).toEqual(['Importar', 'Ver en Excel', 'Cancelar']);

    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Ver en Excel', opcionId: 'dueno-ver-excel' })]);
    const [, , archivo] = t.whatsapp.enviarDocumentoAlNumero.mock.calls[0];
    expect(archivo.nombre).toBe('productos-acomodados.xlsx');
    // Es la plantilla de verdad: la importación del panel la vuelve a leer igual.
    const { leerExcel, armarProductos } = await import('../../src/products/importacion/excel-productos');
    const lectura = armarProductos(await leerExcel(archivo.buffer));
    expect(lectura.productos.map((p) => p.nombre)).toEqual(['Remera lisa', 'Gorra']);
    expect(lectura.productos[1].input.cost).toBe(4000);
    expect(t.importacion.importar).not.toHaveBeenCalled();
  });

  it('después de importar pide las fotos de cada producto nuevo, de a uno, y las suma a ese producto', async () => {
    const t = armar({ gestion: true, importacion: { productos: [{ nombre: 'Remera' }, { nombre: 'Buzo' }], creadaAt: new Date().toISOString() } });
    t.importacion.importar.mockResolvedValueOnce({ creados: 2, nuevos: [{ id: 'p1', nombre: 'Remera' }, { id: 'p2', nombre: 'Buzo' }], fallidos: [], categoriasNuevas: [] });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Importar', opcionId: 'dueno-importar' })]);
    const pedido = t.whatsapp.enviarInteractivoAlNumero.mock.calls.at(-1)[2];
    expect(pedido.body.text).toContain('*Remera* (1 de 2)');
    expect(pedido.action.buttons.map((b: any) => b.reply.title)).toEqual(['Saltar', 'Terminar']);

    await t.svc.atender([foto('r1'), foto('r2')]);
    expect(t.productos.aplicarFotos).toHaveBeenCalledWith(BIZ, { productoId: 'p1', nombre: 'Remera', modo: 'agregar' }, [
      { url: expect.stringContaining('r1.jpg') }, { url: expect.stringContaining('r2.jpg') },
    ]);
    expect(t.llm.streamChat).not.toHaveBeenCalled(); // no arma un producto nuevo con esas fotos
    expect(t.whatsapp.enviarInteractivoAlNumero.mock.calls.at(-1)[2].body.text).toContain('*Buzo* (2 de 2)');

    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Saltar', opcionId: 'dueno-fotos-saltar' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('Quedan 1 sin fotos');
    expect(t.numero.importacion).toBeNull();
  });

  it('"terminar" corta la ronda en cualquier momento', async () => {
    const t = armar({ gestion: true, importacion: { ronda: { productos: [{ id: 'p1', nombre: 'Remera' }, { id: 'p2', nombre: 'Buzo' }], indice: 0, conFotos: 0 }, creadaAt: new Date().toISOString() } });
    await t.svc.atender([msg({ texto: 'terminar' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('Quedan 2 sin fotos');
    expect(t.numero.importacion).toBeNull();
    expect(t.productos.aplicarFotos).not.toHaveBeenCalled();
  });
});

describe('consejos para mejorar la tienda', () => {
  it('"¿cómo mejoro mi tienda?" contesta la revisión de la tienda, sin IA (pedido del 18/12)', async () => {
    const t = armar({ gestion: true });
    t.prisma.product = { findMany: jest.fn().mockResolvedValue([
      { name: 'Termo Stanley', description: null, categoryId: null, _count: { images: 0 } },
      { name: 'Mate imperial', description: 'Mate de calabaza forrado en cuero, con virola de alpaca.', categoryId: 'c1', _count: { images: 3 } },
    ]) };
    t.prisma.storefrontConfig = { findFirst: jest.fn().mockResolvedValue({ logoUrl: null, heroSlides: [] }) };
    t.prisma.category = { ...(t.prisma.category ?? {}), count: jest.fn().mockResolvedValue(1) };
    t.prisma.discount = { count: jest.fn().mockResolvedValue(0) };
    t.prisma.businessConfig = { findFirst: jest.fn().mockResolvedValue({ instagram: 'pausaymates' }) };
    await t.svc.atender([msg({ texto: 'Qué consejos me das para mejorar la tienda?' })]);
    const enviado = t.whatsapp.responderAlNumero.mock.calls.at(-1)[2] as string;
    expect(enviado).toContain('«Termo Stanley» no tiene foto');
    expect(enviado).toContain('logo');
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('"mejorá la foto del termo" es un cambio, no un pedido de consejos: sigue a Orbi', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ texto: 'mejorá la foto del termo en la tienda' })]);
    expect(t.orbi.turno).toHaveBeenCalled();
  });
});

describe('el link del catálogo', () => {
  it('"Me pasas el link del catálogo" contesta con la dirección real, sin IA (pedido del 18/12)', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ texto: 'Me pasas el link del catálogo' })]);
    const enviado = t.whatsapp.responderAlNumero.mock.calls.at(-1)[2] as string;
    expect(enviado).toContain('https://rama.orbita.site/catalogo');
    expect(enviado).not.toContain('Ir a la tienda');
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('con un dominio propio activo, pasa ese', async () => {
    const t = armar({ gestion: true });
    t.prisma.business.findFirst.mockResolvedValue({ industry: 'Indumentaria', subdomain: 'rama', isActive: true, isPaused: false, customDomains: [{ domain: 'rama.com.ar' }] });
    await t.svc.atender([msg({ texto: 'pasame el link de mi tienda' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('https://rama.com.ar/catalogo');
  });

  it('con un producto a medio armar, contesta el link y el borrador queda como estaba', async () => {
    const borrador = completo({ fase: 'RECOLECTANDO' });
    const t = armar({ gestion: true, borrador });
    await t.svc.atender([msg({ texto: 'me pasás el link del catálogo?' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('/catalogo');
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.numero.borrador).toMatchObject({ nombre: 'Zapatillas Nike', precio: 45000 });
  });

  it('el link de pago no es el de la tienda: sigue a Orbi', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([msg({ texto: 'cómo saco el link de pago de la tienda' })]);
    expect(t.orbi.turno).toHaveBeenCalled();
  });
});

// ── Solo con el plan Avanzado (19/12/2026) ───────────────────────────────────

describe('la portada, el logo y los colores: el link del panel', () => {
  it('una foto «para la portada» no arranca un producto', async () => {
    const t = armar({ gestion: true, miradas: [{ nombre: 'Mate' }] });
    await t.svc.atender([msg({ tipo: 'image', mediaId: 'p1', texto: 'poné esta en la portada' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls.map((x: unknown[]) => x[2])).toEqual([
      expect.stringContaining('https://rama.orbita.site/admin/ventas/configuracion?vista=apariencia'),
    ]);
    expect(t.imagenes.mirarFoto).not.toHaveBeenCalled();
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('distingue la portada de la tienda de la foto principal de un producto', () => {
    for (const x of ['poné esta en la portada', 'para la portada', 'esta es para el banner', 'foto para la portada de mi tienda', 'este es para el logo', 'cambiame el logo']) expect([x, esParaLaPortada(x, true)]).toEqual([x, true]);
    for (const x of ['Portada', 'Portada: musculosa over crudo', 'para la portada de la remera negra', 'remera con logo', 'gorra negra 15000 para la portada', 'para la portada\nremera azul', 'foto nueva del mate', '']) expect([x, esParaLaPortada(x, true)]).toEqual([x, false]);
    // Sin foto, solo si pide cambiarla.
    for (const x of ['quiero cambiar la portada', 'cómo cambio la foto de la portada?', 'sacá el banner']) expect([x, esParaLaPortada(x, false)]).toEqual([x, true]);
    for (const x of ['pasame el link de la portada', 'me gusta la portada']) expect([x, esParaLaPortada(x, false)]).toEqual([x, false]);
  });
});

describe('sin el plan Avanzado, por el número de Órbita', () => {
  const orbita = (t: string) => msg({ canalId: 'orbita', texto: t });
  const dicho = (t: ReturnType<typeof armar>, i = -1) => t.whatsapp.responderAlNumero.mock.calls.at(i)[2] as string;

  it('con el plan normal: lo lamenta, dice qué incluye el Avanzado y cómo cambiarlo, sin gastar IA', async () => {
    const t = armar({ gestion: true, pack: false });
    await t.svc.atender([orbita('¿cuántos pedidos tengo?')]);
    expect(dicho(t)).toMatch(/^Lo lamento, \*Rama\* tiene el plan normal/);
    expect(dicho(t)).toContain('Configuración → Suscripción');
    expect(t.orbi.turno).not.toHaveBeenCalled();
    expect(t.llm.streamChat).not.toHaveBeenCalled();
  });

  it('si ya se lo explicó hace poco, contesta más corto (no se queda callado)', async () => {
    const t = armar({ gestion: true, pack: false, respuestasRecientes: true });
    await t.svc.atender([orbita('subí el precio de la remera')]);
    expect(dicho(t)).toContain('plan normal');
    expect(dicho(t).length).toBeLessThan(260);
  });

  it('con la prueba vencida habla de la prueba y de "quiero pagar", no del plan normal', async () => {
    const t = armar({ gestion: true, pack: false, suscripcion: { esPrueba: true, origin: 'COMP' } });
    await t.svc.atender([orbita('hola')]);
    expect(dicho(t)).toContain('se terminaron los días de prueba');
    expect(dicho(t)).toContain('*quiero pagar*');
    expect(dicho(t)).not.toContain('plan normal');
  });

  it('pagar, hablar con una persona y avisar de un error siguen andando', async () => {
    const t = armar({ gestion: true, pack: false });
    t.ruteo.atajoDelDueno.mockResolvedValueOnce(['Para activar tu plan abrí este link']);
    await t.svc.atender([orbita('quiero pagar')]);
    expect(dicho(t)).toBe('Para activar tu plan abrí este link');
    await t.svc.atender([orbita('quiero hablar con una persona')]);
    expect(t.soporte.desdeWhatsapp).toHaveBeenCalledWith(BIZ, PERSONAL, 'quiero hablar con una persona', 'persona');
    await t.svc.atender([orbita('encontré un error en la página')]);
    expect(t.soporte.desdeWhatsapp).toHaveBeenCalled();
  });

  it('una foto tampoco arranca el armado', async () => {
    const t = armar({ pack: false, miradas: [{ nombre: 'Mate' }] });
    await t.svc.atender([msg({ canalId: 'orbita', tipo: 'image', mediaId: 'm1', texto: '' })]);
    expect(t.imagenes.mirarFoto).not.toHaveBeenCalled();
    expect(t.numero.borrador).toBeNull();
  });
});

// ── Lo que nos cuenta: se anota, sale el correo y Orbi sigue ─────────────────

describe('pide ayuda o una persona, o contesta lo que le preguntó Orbi', () => {
  const orbita = (t: string) => msg({ canalId: 'orbita', texto: t });
  const dichos = (t: ReturnType<typeof armar>) => t.whatsapp.responderAlNumero.mock.calls.map((c: unknown[]) => c[2] as string);
  const preguntado = async (motivo: string, o: Opciones = {}) => {
    const t = armar({ gestion: true, ...o });
    await t.prisma.whatsappOwnerMessage.create({ data: { businessId: BIZ, ownerNumberId: 'n1', direction: 'OUT', texto: '¿…?', opcionId: `cuenta:${motivo}`, procesadoAt: new Date() } });
    return t;
  };

  it('«necesito ayuda»: le pregunta, anota lo que cuenta e intenta resolverlo', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([orbita('Necesito ayuda')]);
    expect(dichos(t)).toEqual([expect.stringContaining('¿En qué te puedo ayudar?')]);
    expect(t.soporte.desdeWhatsapp).not.toHaveBeenCalled();
    await t.svc.atender([orbita('no me deja cargar el precio de las remeras')]);
    expect(t.soporte.desdeWhatsapp.mock.calls).toEqual([[BIZ, PERSONAL, 'no me deja cargar el precio de las remeras', 'ayuda']]);
    expect(dichos(t)[1]).toContain('consulta #7');
    expect(t.orbi.turno).toHaveBeenCalledTimes(1);
    // Lo siguiente ya es una charla común: no se vuelve a anotar.
    await t.svc.atender([orbita('¿cuánto vendí hoy?')]);
    expect(t.soporte.desdeWhatsapp).toHaveBeenCalledTimes(1);
    expect(t.orbi.turno).toHaveBeenCalledTimes(2);
  });

  it('pide una persona: avisa en el momento, le pregunta para qué y Orbi no se calla', async () => {
    const t = armar({ gestion: true });
    await t.svc.atender([orbita('quiero hablar con una persona')]);
    expect(t.soporte.desdeWhatsapp).toHaveBeenCalledWith(BIZ, PERSONAL, 'quiero hablar con una persona', 'persona');
    expect(dichos(t)[0]).toContain('¿Sobre qué es?');
    await t.svc.atender([orbita('¿cuánto vendí hoy?')]);
    expect(t.orbi.turno).toHaveBeenCalled();
  });

  it('una sugerencia sin el Avanzado también queda, y no le vende el plan', async () => {
    const t = await preguntado('mejora', { pack: false });
    await t.svc.atender([orbita('que se pueda poner un video en la portada')]);
    expect(t.soporte.desdeWhatsapp).toHaveBeenCalledWith(BIZ, PERSONAL, expect.stringContaining('un video'), 'mejora');
    expect(dichos(t)).toEqual([expect.stringMatching(/consulta #7.*¿Te puedo ayudar en algo más\?/s)]);
  });

  it('una captura entra con su foto, y no arranca a cargar un producto', async () => {
    const t = await preguntado('ayuda', { miradas: [{ nombre: 'Mate' }] });
    await t.svc.atender([msg({ canalId: 'orbita', tipo: 'image', mediaId: 'cap', texto: 'me sale esto' })]);
    expect(t.soporte.desdeWhatsapp).toHaveBeenCalledWith(BIZ, PERSONAL, expect.stringMatching(/me sale esto\nMandó una foto: https:.*cap\.jpg/), 'ayuda');
    expect(t.imagenes.mirarFoto).not.toHaveBeenCalled();
    expect(t.orbi.turno).not.toHaveBeenCalled();
  });

  it('un saludo, un audio o «nada» no son la respuesta', async () => {
    const t = await preguntado('ayuda');
    await t.svc.atender([orbita('hola')]);
    await t.svc.atender([msg({ canalId: 'orbita', tipo: 'audio', texto: undefined })]);
    await t.svc.atender([orbita('nada, gracias')]);
    expect(dichos(t)).toEqual([expect.stringContaining('¿En qué'), expect.stringContaining('escrito'), expect.stringContaining('Cualquier cosa')]);
    expect(t.soporte.desdeWhatsapp).not.toHaveBeenCalled();
  });

  it('«quiero pagar» va al link; que no pudo pagar, se anota', async () => {
    const t = await preguntado('decidir');
    t.ruteo.atajoDelDueno.mockResolvedValueOnce(['Tu link']);
    await t.svc.atender([orbita('quiero pagar')]);
    expect(dichos(t)).toEqual(['Tu link']);
    const u = await preguntado('ayuda');
    u.ruteo.atajoDelDueno.mockResolvedValue(['Tu link']);
    await u.svc.atender([orbita('quise pagar y me tira error')]);
    expect(u.soporte.desdeWhatsapp).toHaveBeenCalled();
  });

  it('si no se pudo anotar no dice que sí, y vuelve a escuchar', async () => {
    const t = await preguntado('salida');
    t.soporte.desdeWhatsapp.mockResolvedValueOnce(null);
    await t.svc.atender([orbita('no tuve tiempo')]);
    expect(dichos(t)[0]).toContain('no lo pude anotar');
    await t.svc.atender([orbita('no tuve tiempo')]);
    expect(dichos(t)[1]).toContain('consulta #7');
  });
});

// ── Orbi se anticipa con la foto ─────────────────────────────────────────────

describe('propone el nombre y la categoría desde la foto', () => {
  const MATE = { nombre: 'Mate imperial de cuero', descripcion: 'Mate forrado en cuero.', categoria: { id: 'cat-2', nombre: 'Ropa' }, mano: true };

  it('una foto sola: propone y pregunta solo el precio y el stock, sin pasar por la conversación', async () => {
    const t = armar({ miradas: [MATE] });
    await t.svc.atender([foto('m1')]);
    const r = t.whatsapp.responderAlNumero.mock.calls[0][2] as string;
    expect(r).toContain('Por la foto parece *Mate imperial de cuero*. Lo pongo en *Ropa*.');
    expect(r).toContain('¿A qué precio lo vendés y cuántos tenés?');
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    expect(t.numero.borrador).toMatchObject({ nombre: 'Mate imperial de cuero', categoria: { id: 'cat-2' }, descripcion: 'Mate forrado en cuero.' });
  });

  it('lo que dice el dueño pisa lo que se vio', async () => {
    const t = armar({ miradas: [MATE], eventos: [vuelta(llamada('actualizar_borrador', { nombre: 'Mate camionero', precio: 35000, stock: 2 }))] });
    await t.svc.atender([foto('m1', 'mate camionero 35 mil, tengo 2')]);
    expect(t.numero.borrador).toMatchObject({ nombre: 'Mate camionero', precio: 35000, stock: 2, categoria: { id: 'cat-2' } });
  });

  it('si la foto no se pudo leer, sigue como siempre; y una foto para otro producto no se mira', async () => {
    const t = armar({ miradas: [null] });
    await t.svc.atender([foto('m1')]);
    expect(t.llm.streamChat).toHaveBeenCalled();
    const otra = armar({ miradas: [MATE] });
    await otra.svc.atender([foto('m1', 'cambiá la foto de la remera lisa')]);
    expect(otra.imagenes.mirarFoto).not.toHaveBeenCalled();
  });
});

// ── La imagen para publicar ──────────────────────────────────────────────────

describe('la imagen para publicar, a pedido', () => {
  const MATE = { nombre: 'Mate imperial', categoria: { id: 'cat-2', nombre: 'Ropa' }, mano: true };
  const botones = (t: ReturnType<typeof armar>) => t.whatsapp.enviarInteractivoAlNumero.mock.calls.at(-1)[2].action.buttons.map((b: any) => b.reply) as { id: string; title: string }[];

  it('con el precio: la arma, la manda suelta y ofrece los tres botones', async () => {
    const t = armar({ miradas: [MATE] });
    await t.svc.atender([foto('m1', 'Me podrías hacer una imagen para publicarlo con el precio? Sale 35 mil')]);
    expect(t.imagenes.trabajar).toHaveBeenCalledWith(BIZ, expect.objectContaining({ nombre: 'Mate imperial', precio: 35000, conPrecio: true, limpiar: true }), false);
    expect(t.whatsapp.enviarImagenAlNumero).toHaveBeenCalledWith(BIZ, PERSONAL, expect.stringContaining('placa.jpg'), expect.stringContaining('Miralo bien'), expect.any(Date));
    expect(botones(t).map((b) => b.title)).toEqual(['Usarla en mi tienda', 'Hacer otra', 'Sin precio']);
    expect(botones(t).every((b) => b.title.length <= 20)).toBe(true);
    expect(t.numero.borrador).toBeNull();
  });

  it('sin el precio lo pregunta, y el número que contesta alcanza', async () => {
    const t = armar({ miradas: [MATE] });
    await t.svc.atender([foto('m1', 'haceme una imagen para publicarlo con el precio')]);
    expect(t.imagenes.trabajar).not.toHaveBeenCalled();
    expect(t.whatsapp.enviarInteractivoAlNumero.mock.calls[0][2].body.text).toContain('¿Qué precio');
    await t.svc.atender([msg({ texto: '35000' })]);
    expect(t.imagenes.trabajar).toHaveBeenCalledWith(BIZ, expect.objectContaining({ precio: 35000, conPrecio: true }), false);
  });

  it('"Usarla en mi tienda" arranca el producto con lo que ya se sabe, una sola vez; "Sin precio" no gasta otra', async () => {
    const t = armar({ miradas: [MATE] });
    await t.svc.atender([foto('m1', 'haceme un flyer, 35 mil')]);
    const [usar, , sinPrecio] = botones(t);
    await t.svc.atender([msg({ tipo: 'interactive', opcionId: sinPrecio.id, texto: '' })]);
    expect(t.imagenes.trabajar).toHaveBeenCalledTimes(1);
    expect(t.imagenes.terminar).toHaveBeenLastCalledWith(BIZ, expect.objectContaining({ conPrecio: false }));
    await t.svc.atender([msg({ tipo: 'interactive', opcionId: usar.id, texto: '' })]);
    expect(t.numero.borrador).toMatchObject({ nombre: 'Mate imperial', precio: 35000, fotos: [{ url: expect.stringContaining('limpia.jpg') }] });
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('¿Cuántas unidades tenés?');
    t.numero.borrador = null;
    await t.svc.atender([msg({ tipo: 'interactive', opcionId: usar.id, texto: '' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('ya la usamos');
  });

  it('de un producto de la tienda usa su foto y su precio, y al usarla queda de principal', async () => {
    const t = armar({ gestion: true, miradas: [MATE], producto: { producto: { id: 'abcdef12-1', nombre: 'Termo Stanley', precio: 90000, foto: `https://almacen/whatsapp-media/${BIZ}/productos/t.jpg` } } });
    await t.svc.atender([msg({ texto: 'haceme una placa del termo stanley' })]);
    expect(t.imagenes.trabajar).toHaveBeenCalledWith(BIZ, expect.objectContaining({ nombre: 'Termo Stanley', precio: 90000 }), false);
    await t.svc.atender([msg({ texto: 'usala' })]);
    expect(t.productos.aplicarFotos).toHaveBeenCalledWith(BIZ, expect.objectContaining({ productoId: 'abcdef12-1', modo: 'agregar', principal: true }), [{ url: expect.stringContaining('limpia.jpg') }]);
  });

  const ALGARROBO = { producto: { id: 'abcdef12-2', nombre: 'Mate de algarrobo', precio: 18000, foto: `https://almacen/whatsapp-media/${BIZ}/productos/a.jpg` } };

  it('"una imagen de eso" después de cambiar un producto: la hace de ese producto, con el precio nuevo, y no pasa por la IA', async () => {
    const t = armar({ gestion: true, miradas: [MATE], deLaCharla: ALGARROBO, turno: { texto: 'Listo ✅ Cambiar "Mate de algarrobo": precio a $18.000', propuestas: [] } });
    await t.svc.atender([foto('m1', 'haceme un flyer del mate camionero, 34500')]);
    await t.svc.atender([msg({ texto: 'poné en oferta los mates de algarrobo' })]);
    await t.svc.atender([msg({ texto: 'Me puedes pasar una imagen de eso para publicarlo como historia' })]);
    expect(t.imagenes.trabajar).toHaveBeenLastCalledWith(BIZ, expect.objectContaining({ nombre: 'Mate de algarrobo', precio: 18000, conPrecio: true }), false);
    expect(t.imagenes.productoDeLaCharla.mock.calls[0][1]).toContain('Listo ✅ Cambiar "Mate de algarrobo": precio a $18.000');
    expect(t.imagenes.productoDeLaCharla.mock.calls[0][1]).not.toContain('haceme un flyer del mate camionero, 34500'); // la foto vieja corta ahí
    expect(t.orbi.turno).toHaveBeenCalledTimes(1);
  });

  it('si nombra algo que no está en la tienda, no la hace de lo anterior', async () => {
    const t = armar({ gestion: true, miradas: [], deLaCharla: ALGARROBO });
    await t.svc.atender([msg({ texto: 'haceme una placa del termo rojo' })]);
    expect(t.imagenes.productoDeLaCharla).not.toHaveBeenCalled();
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('Mandame la foto');
  });

  it('con una imagen recién hecha, "ahora una del termo" es del termo', async () => {
    const t = armar({ gestion: true, miradas: [MATE, MATE], producto: { producto: { id: 'abcdef12-1', nombre: 'Termo Stanley', precio: 90000, foto: `https://almacen/whatsapp-media/${BIZ}/productos/t.jpg` } } });
    await t.svc.atender([foto('m1', 'haceme un flyer, 35 mil')]);
    await t.svc.atender([msg({ texto: 'ahora haceme una imagen del termo stanley' })]);
    expect(t.imagenes.trabajar).toHaveBeenLastCalledWith(BIZ, expect.objectContaining({ nombre: 'Termo Stanley', precio: 90000 }), false);
  });

  it('con una frase que no se reconoce, la pide Orbi: se arma igual y no manda un texto vacío', async () => {
    const t = armar({ gestion: true, miradas: [MATE], deLaCharla: ALGARROBO, turno: { texto: '', propuestas: [], imagen: { productoId: 'abcdef12-2', conPrecio: true, fondo: 'madera' } } });
    await t.svc.atender([msg({ texto: 'dale' })]);
    expect(t.orbi.turno).toHaveBeenCalledWith(expect.objectContaining({ puedeHacerImagenes: true }));
    expect(t.imagenes.trabajar).toHaveBeenCalledWith(BIZ, expect.objectContaining({ nombre: 'Mate de algarrobo', precio: 18000, conPrecio: true, estilo: 'madera' }), false);
    expect(t.whatsapp.responderAlNumero.mock.calls.map((x: any) => x[2])).toEqual([expect.stringContaining('la estoy armando')]);
  });

  it('sin foto ni producto, la pide; y lo que no es un pedido de imagen no se toca', async () => {
    const t = armar({ gestion: true, miradas: [] });
    await t.svc.atender([msg({ texto: 'me podés hacer un flyer?' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls[0][2]).toContain('Mandame la foto');
    const otra = armar({ miradas: [MATE] });
    await otra.svc.atender([foto('m1', 'mate imperial 35 mil')]);
    expect(otra.imagenes.trabajar).not.toHaveBeenCalled();
    expect(otra.numero.borrador.fotos[0].url).toContain('m1.jpg'); // la foto queda como la mandó
  });
});

// ── Varios productos juntos ──────────────────────────────────────────────────

describe('varios productos de una, por foto', () => {
  const leido = (nombres: string[]) => ({ ok: true, resumen: 'Leí', usos: [], pendiente: { creadaAt: new Date().toISOString(), productos: nombres.map((nombre, i) => ({ nombre, categoria: 'Ropa', fila: i + 1, input: {} })) } });

  it('tres fotos sin texto: pregunta; "Uno por foto" las mira, pide los precios y arma la lista con cada foto en su producto', async () => {
    const t = armar({ miradas: [{ nombre: 'Remera negra' }, { nombre: 'Buzo gris' }, null] });
    await t.svc.atender([foto('a'), foto('b'), foto('c')]);
    expect(t.whatsapp.enviarInteractivoAlNumero.mock.calls[0][2].action.buttons.map((b: any) => b.reply.title)).toEqual(['Del mismo', 'Uno por foto']);
    expect(t.imagenes.mirarFoto).not.toHaveBeenCalled();

    await t.svc.atender([msg({ tipo: 'interactive', opcionId: 'tanda-varios', texto: '' })]);
    const pedido = t.whatsapp.responderAlNumero.mock.calls.at(-1)[2] as string;
    expect(pedido).toContain('1. *Remera negra*');
    expect(pedido).toContain('3. No me di cuenta qué es');

    t.importacion.leer.mockResolvedValueOnce(leido(['Remera negra', 'Buzo gris', 'Gorra trucker']));
    await t.svc.atender([msg({ texto: '1: 25000, tengo 3\n2: 40 mil, 1 en S y 2 en M\n3: Gorra trucker 12000' })]);
    const [, fuente] = t.importacion.leer.mock.calls[0];
    expect(fuente.publicar).toBe(true);
    expect(fuente.texto.split('\n')).toEqual(['- Remera negra: 25000 / tengo 3', '- Buzo gris: 40 mil / 1 en S y 2 en M', '- Gorra trucker: 12000']);
    expect(t.numero.importacion.productos.map((p: any) => p.fotos[0].slice(-5))).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
  });

  it('"Del mismo" sigue con el armado de siempre', async () => {
    const t = armar({ miradas: [{ nombre: 'Remera negra' }] });
    await t.svc.atender([foto('a'), foto('b'), foto('c')]);
    await t.svc.atender([msg({ tipo: 'interactive', opcionId: 'tanda-mismo', texto: '' })]);
    expect(t.numero.borrador).toMatchObject({ nombre: 'Remera negra' });
    expect(t.numero.borrador.fotos).toHaveLength(3);
    expect(t.numero.importacion).toBeNull();
  });

  it('cada foto con su nombre y precio: no pregunta nada', async () => {
    const t = armar({ miradas: [] });
    await t.svc.atender([foto('a', 'Remera God Bless blanca 45 mil, tengo 2'), foto('b', 'Remera God Bless negra $45.000 stock 1')]);
    expect(t.imagenes.mirarFoto).not.toHaveBeenCalled();
    expect(t.importacion.leer).toHaveBeenCalledWith(BIZ, expect.objectContaining({ texto: expect.stringContaining('Remera God Bless negra') }));
  });

  it('dos fotos con un solo texto (el caso de las remeras) siguen siendo un producto', async () => {
    const t = armar({ miradas: [{ nombre: 'Remera' }] });
    await t.svc.atender([foto('a', 'Nombre: God Bless negro'), foto('b')]);
    expect(t.numero.importacion).toBeNull();
    expect(t.numero.borrador.fotos).toHaveLength(2);
  });

  it('al importar, las fotos van solas y la ronda pide solo las que faltan', async () => {
    const t = armar({ miradas: [], importacion: { productos: [{ nombre: 'A' }, { nombre: 'B' }], creadaAt: new Date().toISOString() } });
    t.importacion.importar.mockResolvedValueOnce({ creados: 2, fallidos: [], categoriasNuevas: [], nuevos: [{ id: 'p1', nombre: 'A', fotos: ['u1'] }, { id: 'p2', nombre: 'B' }] });
    await t.svc.atender([msg({ tipo: 'interactive', opcionId: 'dueno-importar', texto: '' })]);
    expect(t.productos.aplicarFotos).toHaveBeenCalledWith(BIZ, expect.objectContaining({ productoId: 'p1' }), [{ url: 'u1' }]);
    expect(t.whatsapp.enviarInteractivoAlNumero.mock.calls.at(-1)[2].body.text).toContain('Mandame las fotos de *B* (1 de 1)');
  });

  it('una pregunta suelta mientras faltan los precios se contesta y no corta la tanda', async () => {
    const t = armar({ gestion: true, miradas: [], importacion: { tanda: 'PRECIOS', productos: [{ fotos: ['u1'], nombre: 'A' }, { fotos: ['u2'], nombre: 'B' }] } });
    await t.svc.atender([msg({ texto: '¿cuánto vendí hoy?' })]);
    expect(t.orbi.turno).toHaveBeenCalled();
    expect(t.numero.importacion.tanda).toBe('PRECIOS');
  });
});

describe('sugerir mandar varios juntos', () => {
  const cargar = async (t: ReturnType<typeof armar>) => {
    t.numero.borrador = completo();
    t.numero.borradorAt = new Date();
    await t.svc.atender([msg({ tipo: 'interactive', opcionId: ID_PUBLICAR, texto: '' })]);
  };
  const sugeridas = (t: ReturnType<typeof armar>) => t.whatsapp.enviarInteractivoAlNumero.mock.calls.filter((x: any) => x[2].action.buttons[0].reply.id === 'tanda-si').length;

  it('al tercer producto de a uno, una sola vez; y "Sigo de a uno" lo respeta', async () => {
    const t = armar({ miradas: [] });
    await cargar(t);
    await cargar(t);
    expect(sugeridas(t)).toBe(0);
    await cargar(t);
    expect(sugeridas(t)).toBe(1);
    await t.svc.atender([msg({ tipo: 'interactive', opcionId: 'tanda-no', texto: '' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('seguimos de a uno');
    await cargar(t);
    expect(sugeridas(t)).toBe(1);
  });

  it('"Mandar varias": explica cómo, y las fotos que siguen van como tanda aunque sean dos', async () => {
    const t = armar({ miradas: [{ nombre: 'Remera' }, { nombre: 'Buzo' }] });
    await t.svc.atender([msg({ tipo: 'interactive', opcionId: 'tanda-si', texto: '' })]);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('una por producto');
    await t.svc.atender([foto('a'), foto('b')]);
    expect(t.whatsapp.responderAlNumero.mock.calls.at(-1)[2]).toContain('Veo 2 productos');
  });
});

describe('el aviso de un álbum de fotos', () => {
  it('no contesta "solo entiendo texto" si las fotos entran enseguida', async () => {
    const t = armar({ miradas: [] });
    const original = t.prisma.whatsappOwnerMessage.findFirst.getMockImplementation();
    let consultas = 0;
    t.prisma.whatsappOwnerMessage.findFirst.mockImplementation(async (a: any) => (a.where.createdAt && a.where.direction === 'IN' && ++consultas === 2 ? { id: 'foto' } : original(a)));
    await t.svc.atender([msg({ tipo: 'unsupported', texto: '' })]);
    expect(t.whatsapp.responderAlNumero).not.toHaveBeenCalled();
  });
});

describe('fotos de otro producto con uno a medio cargar (Te Falta Calle, 22/12)', () => {
  const gris = (extra: Partial<BorradorProducto> = {}) => completo({ nombre: 'Musculosa over gris', precio: 40000, stock: undefined, categoria: { id: 'cat-2', nombre: 'Ropa' }, fase: 'RECOLECTANDO', ...extra });
  const negras = () => [foto('n1', 'Musculosa over negro'), foto('n2', 'Portada'), foto('n3')];
  const textos = (t: ReturnType<typeof armar>) => t.mensajes.filter((x) => x.direction === 'OUT').map((x) => x.texto as string);

  it('no las mezcla: termina la gris, la publica con su foto y sigue sola con la negra', async () => {
    const t = armar({ borrador: gris(), eventos: [vuelta(llamada('actualizar_borrador', { stock: 1 }))], miradas: [{ nombre: 'Musculosa Negra Oversize', descripcion: 'De corte amplio.', categoria: { id: 'cat-2', nombre: 'Ropa' } }] });
    await t.svc.atender([...negras(), msg({ texto: 'Único talle, publicar' })]);
    // La IA que arma la gris no ve el nombre de la negra (antes le cambiaba el nombre).
    expect(JSON.stringify(t.historiales[0].slice(1))).not.toContain('over negro');
    expect(t.numero.borrador).toMatchObject({ nombre: 'Musculosa over gris', stock: 1, fase: 'CONFIRMANDO', fotos: [{}], siguientes: [{ nombre: 'Musculosa over negro' }] });
    expect(textos(t).at(-1)).toContain('Esas 3 fotos parecen de otro producto (*Musculosa over negro*)');

    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Publicar', opcionId: ID_PUBLICAR })]);
    expect(t.productos.crear).toHaveBeenCalledWith(BIZ, expect.objectContaining({ nombre: 'Musculosa over gris', fotos: [expect.anything()] }), true);
    expect(t.numero.borrador).toMatchObject({ nombre: 'Musculosa over negro', descripcion: 'De corte amplio.', categoria: { nombre: 'Ropa' }, fase: 'RECOLECTANDO' });
    expect(t.numero.borrador.precio).toBeUndefined();
    expect(t.numero.borrador.siguientes).toBeUndefined();
    expect(t.numero.borrador.fotos.map((f: { url: string }) => f.url.split('/').pop())).toEqual(['n2.jpg', 'n1.jpg', 'n3.jpg']);
    expect(textos(t).at(-1)).toBe('Ahora seguimos con *Musculosa over negro* (3 fotos).\n\n¿A qué precio lo vendés y cuántos tenés?');
  });

  it('si solo llegaron esas fotos, avisa con el botón y pregunta lo que falta del actual, sin IA', async () => {
    const t = armar({ borrador: gris() });
    await t.svc.atender(negras());
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    const enviado = t.whatsapp.enviarInteractivoAlNumero.mock.calls[0][2];
    expect(enviado.body.text).toContain('¿Cuántas unidades tenés?');
    expect(enviado.action.buttons[0].reply.title).toBe('Son del mismo');

    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Son del mismo', opcionId: enviado.action.buttons[0].reply.id })]);
    expect(t.numero.borrador.fotos).toHaveLength(4);
    expect(t.numero.borrador.siguientes).toBeUndefined();
    expect(textos(t).at(-1)).toContain('Listo, sumé esas 3 fotos a *Musculosa over gris*.');
  });

  it('si el actual ya estaba completo, lo que escribió después es del otro y se usa al llegarle el turno', async () => {
    const t = armar({ borrador: gris({ stock: 1, fase: 'CONFIRMANDO' }), eventos: [vuelta(llamada('actualizar_borrador', { precio: 42000, stock: 2, categoria: 'Ropa' }))] });
    await t.svc.atender([...negras(), msg({ texto: '42 mil, tengo 2' })]);
    expect(t.numero.borrador).toMatchObject({ nombre: 'Musculosa over gris', precio: 40000, stock: 1, fase: 'CONFIRMANDO' });
    await t.svc.atender([msg({ tipo: 'interactive', texto: 'Publicar', opcionId: ID_PUBLICAR })]);
    expect(t.numero.borrador).toMatchObject({ nombre: 'Musculosa over negro', precio: 42000, stock: 2, fase: 'CONFIRMANDO' });
    expect(t.numero.borrador.fotos).toHaveLength(3);
  });

  it('si descarta el actual, sigue con el que esperaba', async () => {
    const t = armar({ borrador: gris(), eventos: [vuelta(), vuelta(llamada('descartar_borrador')), texto('Listo, lo descarté.')] });
    await t.svc.atender(negras());
    await t.svc.atender([msg({ texto: 'mejor descartá este' })]);
    expect(t.numero.borrador).toMatchObject({ nombre: 'Musculosa over negro' });
  });

  it('si ya estaban mezcladas y dice que son dos, no muestra el resumen con todas: conversa y las separa', async () => {
    const t = armar({
      borrador: completo({ nombre: 'Musculosa over negro', fotos: ['a', 'b', 'c', 'd'].map((url) => ({ url })) }),
      eventos: [
        vuelta(llamada('actualizar_borrador', { nombre: 'Musculosa over gris' })),
        vuelta(llamada('separar_fotos', { numeros: [3, 4], nombre: 'Musculosa over negro' }), llamada('mostrar_resumen')),
        texto(''),
      ],
    });
    await t.svc.atender([msg({ texto: 'Este es la gris, las fotos de la negra son otro producto' })]);
    expect(t.numero.borrador).toMatchObject({ nombre: 'Musculosa over gris', fotos: [{ url: 'a' }, { url: 'b' }], siguientes: [{ nombre: 'Musculosa over negro', fotos: [{ url: 'c' }, { url: 'd' }] }] });
  });
});
