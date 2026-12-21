import 'reflect-metadata';
import type { LlmEvent } from '../../src/orbi/llm/llm-adapter.interface';
import { OrbiParaElDuenoService, limpiarResumenParaWhatsapp } from '../../src/orbi/whatsapp/orbi-para-el-dueno.service';
import { HACER_IMAGEN, pedirImagen } from '../../src/orbi/whatsapp/imagen-para-el-dueno';

// Orbi contestó "no te puedo enviar ni generar imágenes desde este chat" tres minutos después de mandar una (20/12/2026): el modelo
// no sabía que existían. Ahora tiene la herramienta y la guía.

const PRODUCTOS = [{ id: 'p-1', name: 'Mate de algarrobo' }, { id: 'p-2', name: 'Mate camionero' }];
const ID = 'b-1';

function armar(vueltas: LlmEvent[][], industry = 'mates') {
  const pedidos: { messages: { content: string }[]; tools?: { name: string }[] }[] = [];
  const llm = {
    streamChat: jest.fn().mockImplementation(async function* (p: (typeof pedidos)[number]) {
      pedidos.push({ messages: p.messages.map((m) => ({ ...m })), tools: p.tools });
      for (const ev of vueltas.shift() ?? []) yield ev;
    }),
  };
  const prisma = {
    member: { findFirst: jest.fn().mockResolvedValue({ id: 'm-1', email: 'a@b.test', readOnly: false, role: { name: 'owner', rolePermissions: [] } }) },
    business: { findUnique: jest.fn().mockResolvedValue({ industry, subdomain: 'rama' }) },
    product: { findMany: jest.fn().mockResolvedValue(PRODUCTOS), count: jest.fn().mockResolvedValue(3) },
    storefrontConfig: { findUnique: jest.fn().mockResolvedValue(null) },
  };
  const registry = { getTools: jest.fn().mockReturnValue([]), proponer: jest.fn().mockResolvedValue(null), requiereConfirmacion: jest.fn().mockReturnValue(false), execute: jest.fn() };
  const svc = new OrbiParaElDuenoService(
    llm as never, { get: () => undefined } as never, prisma as never,
    { armarPrompt: jest.fn().mockResolvedValue({ sistema: 'S', contexto: 'C' }) } as never,
    registry as never, { rechazar: jest.fn() } as never, { consumir: jest.fn().mockResolvedValue(true), devolver: jest.fn() } as never,
    { registrar: jest.fn() } as never, { exigirDisponible: jest.fn(), registrarOk: jest.fn(), avisoDeFalla: jest.fn().mockResolvedValue(undefined) } as never,
    { motivoDeBloqueo: jest.fn().mockResolvedValue(null) } as never,
  );
  const pedir = (puedeHacerImagenes = true) => svc.turno({ businessId: ID, memberId: 'm-1', mensaje: 'dale', historial: [], puedeHacerImagenes });
  return { pedir, pedidos, registry };
}

const llamada = (args: Record<string, unknown>): LlmEvent[] => [{ type: 'tool_call', call: { id: 'c1', name: HACER_IMAGEN, arguments: args } } as LlmEvent, { type: 'done' } as LlmEvent];
const dice = (chunk: string): LlmEvent[] => [{ type: 'text', chunk } as LlmEvent, { type: 'done' } as LlmEvent];

describe('Orbi por WhatsApp puede hacer la imagen de un producto', () => {
  it('la pide con la herramienta: vuelve el producto y no el "dale, te la armo"', async () => {
    const t = armar([llamada({ producto: 'mates de algarrobo' }), dice('Dale, te la armo.')]);
    expect(await t.pedir()).toEqual({ texto: '', propuestas: [], imagen: { productoId: 'p-1', conPrecio: true } });
    expect(t.registry.execute).not.toHaveBeenCalled();
    expect(t.pedidos[0].tools?.map((x) => x.name)).toContain(HACER_IMAGEN);
    expect(JSON.stringify(t.pedidos[0].messages)).toContain('NUNCA digas que no podés generar');
  });

  it('en Turismo, o si no están las imágenes, ni se la ofrece', async () => {
    for (const [industry, puede] of [['turismo', true], ['mates', false]] as const) {
      const t = armar([dice('Hola')], industry);
      expect(await t.pedir(puede)).toEqual({ texto: 'Hola', propuestas: [] });
      expect((t.pedidos[0].tools ?? []).map((x) => x.name)).not.toContain(HACER_IMAGEN);
    }
  });

  it('un producto que no existe o un nombre que encaja con dos: se lo dice al modelo con las opciones', async () => {
    const anotar = jest.fn();
    const prisma = { product: { findMany: jest.fn().mockResolvedValue(PRODUCTOS) } } as never;
    const r = await pedirImagen({ producto: 'mate' }, ID, prisma, anotar);
    expect(r).toMatchObject({ success: false, error: expect.stringContaining('preguntale cuál'), data: { opciones: expect.arrayContaining(['Mate de algarrobo', 'Mate camionero']) } });
    expect((await pedirImagen({}, ID, prisma, anotar)).success).toBe(false);
    expect(anotar).not.toHaveBeenCalled();
    await pedirImagen({ producto: 'Mate camionero', conPrecio: false, fondo: 'madera' }, ID, prisma, anotar);
    expect(anotar).toHaveBeenCalledWith({ productoId: 'p-2', conPrecio: false, fondo: 'madera' });
  });

  it('el texto, como se lee en WhatsApp: la negrita sin asteriscos de más y los precios con punto', () => {
    expect(limpiarResumenParaWhatsapp('Tocá **Confirmar**. Queda en *oferta*.')).toBe('Tocá *Confirmar*. Queda en *oferta*.');
    expect(limpiarResumenParaWhatsapp('precio a $18000, anterior $20000')).toBe('precio a $18.000, anterior $20.000');
    expect(limpiarResumenParaWhatsapp('$800, $18.000 y $1234.5')).toBe('$800, $18.000 y $1234.5');
  });
});
