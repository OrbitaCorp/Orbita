import { AvisoPedidoWhatsappService, productosEnTexto, type EventoPedidoNuevo } from '../../src/marketing/whatsapp-ventas/aviso-pedido.service';
import { componentesPedidoNuevo, plantillaPedidoNuevo } from '../../src/whatsapp/plantillas';

// Orbi le avisa al dueño por WhatsApp que entró un pedido: una plantilla para envío a domicilio y otra para retiro.

const EMPRESA = 'empresa-1';
const EVENTO: EventoPedidoNuevo = {
  businessId: 'tienda-1', orderId: 'pedido-9', orderNumber: 1042, customerName: 'Ana', total: 38500, desdeLaTienda: true,
  items: [{ name: 'Remera básica · M', quantity: 2 }, { name: 'Gorra', quantity: 1 }],
};

function armar(o: {
  entrega?: 'DELIVERY' | 'PICKUP' | null; pack?: boolean; estado?: string | null; matriz?: unknown; deAtencion?: string | null;
  vinculados?: string[]; conectados?: string[]; isDemo?: boolean; duenosActivo?: boolean;
} = {}) {
  const prisma = {
    order: {
      findFirst: jest.fn().mockResolvedValue({
        onlineOrderDetails: { shippingMethod: o.entrega === undefined ? 'DELIVERY' : o.entrega },
        business: {
          name: 'Nébula Moda', isDemo: o.isDemo ?? false,
          businessConfig: { whatsapp: o.deAtencion === undefined ? '3757 123456' : o.deAtencion },
          notificationConfig: o.matriz ? { matrix: o.matriz } : null,
        },
      }),
    },
    whatsappOwnerNumber: { findMany: jest.fn().mockResolvedValue((o.vinculados ?? []).map((waId) => ({ waId }))) },
    whatsappConnection: { findMany: jest.fn().mockResolvedValue((o.conectados ?? []).map((displayPhone) => ({ displayPhone }))) },
  };
  const whatsapp = {
    estadoPlantilla: jest.fn().mockResolvedValue(o.estado === null ? null : { estado: o.estado ?? 'APPROVED', motivo: null }),
    asegurarPlantilla: jest.fn().mockResolvedValue({ estado: 'PENDING', motivo: null }),
    enviarPlantilla: jest.fn().mockResolvedValue('wamid.1'),
  };
  const bot = { tienePack: jest.fn().mockResolvedValue(o.pack ?? true) };
  const ventas = { negocioId: jest.fn().mockResolvedValue(EMPRESA), duenosPorEsteNumero: jest.fn().mockResolvedValue(o.duenosActivo ?? true) };
  return { svc: new AvisoPedidoWhatsappService(prisma as never, whatsapp as never, bot as never, ventas as never), prisma, whatsapp, bot };
}

describe('plantillas de pedido nuevo', () => {
  it.each(['DELIVERY', 'PICKUP'] as const)('%s cumple las reglas de Meta', (entrega) => {
    const p = plantillaPedidoNuevo(entrega, 'https://orbita.site');
    const cuerpo = p.components[0] as { text: string; example: { body_text: string[][] } };
    expect(p.category).toBe('UTILITY');
    expect(p.name).toMatch(/^[a-z_]+$/);
    expect(cuerpo.text.match(/\{\{\d\}\}/g)).toEqual(['{{1}}', '{{2}}', '{{3}}', '{{4}}', '{{5}}']);
    expect(cuerpo.example.body_text[0]).toHaveLength(5);
    expect(cuerpo.text.startsWith('{{') || cuerpo.text.endsWith('}}')).toBe(false);
    const boton = (p.components[1] as { buttons: { url: string; text: string }[] }).buttons[0];
    expect(boton).toMatchObject({ text: 'Ver pedido', url: 'https://orbita.site/ver-pedido/{{1}}' });
  });

  it('cada una dice cómo se entrega', () => {
    const texto = (e: 'DELIVERY' | 'PICKUP') => (plantillaPedidoNuevo(e, 'x').components[0] as { text: string }).text;
    expect(texto('DELIVERY')).toContain('con envío a domicilio');
    expect(texto('PICKUP')).toContain('para retirar en el local');
  });

  it('el link lleva los dos ids juntos y el nombre del cliente va sin saltos de línea', () => {
    const c = componentesPedidoNuevo({ tienda: 'T', numero: 7, cliente: 'Ana\nhttp://x', total: '$1', productos: 'P', businessId: 'b-1', orderId: 'o-1' });
    expect(c[1].parameters[0].text).toBe('b-1_o-1');
    expect(c[0].parameters[2].text).toBe('Ana http://x');
  });
});

describe('productosEnTexto', () => {
  it('lista lo que entra y cuenta el resto, sin cortar un nombre', () => {
    expect(productosEnTexto(EVENTO.items)).toBe('2 × Remera básica · M, 1 × Gorra');
    const muchos = Array.from({ length: 12 }, (_, i) => ({ name: `Producto con nombre largo ${i + 1}`, quantity: 1 }));
    const t = productosEnTexto(muchos);
    expect(t.length).toBeLessThan(210);
    expect(t).toMatch(/Producto con nombre largo \d y \d+ productos más$/);
  });
});

describe('AvisoPedidoWhatsappService', () => {
  it('con envío manda la plantilla de envío al WhatsApp de atención, desde la empresa', async () => {
    const { svc, whatsapp } = armar();
    await svc.alEntrarUnPedido(EVENTO);
    const [desde, numero, nombre, componentes] = whatsapp.enviarPlantilla.mock.calls[0];
    expect([desde, numero, nombre]).toEqual([EMPRESA, '5493757123456', 'orbita_pedido_envio']);
    expect(componentes[0].parameters.map((x: { text: string }) => x.text)).toEqual(['Nébula Moda', '1042', 'Ana', '$38.500', '2 × Remera básica · M, 1 × Gorra']);
    expect(componentes[1].parameters[0].text).toBe('tienda-1_pedido-9');
  });

  it('con retiro manda la de retiro', async () => {
    const { svc, whatsapp } = armar({ entrega: 'PICKUP' });
    await svc.alEntrarUnPedido(EVENTO);
    expect(whatsapp.enviarPlantilla.mock.calls[0][2]).toBe('orbita_pedido_retiro');
  });

  it.each([
    ['sin el plan Avanzado', { pack: false }],
    ['si el dueño lo apagó', { matriz: { nuevo_pedido: { panel: true, email: true, whatsapp_orbi: false } } }],
    ['sin entrega elegida (pedido de Orbi por chat)', { entrega: null }],
    ['con la plantilla en revisión', { estado: 'PENDING' }],
    ['en la demo', { isDemo: true }],
    ['con Orbi para dueños apagado', { duenosActivo: false }],
    ['sin ningún número', { deAtencion: null }],
  ])('no manda nada %s', async (_, o) => {
    const { svc, whatsapp } = armar(o);
    await svc.alEntrarUnPedido(EVENTO);
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('un `whatsapp: false` de las matrices viejas no lo apaga', async () => {
    const { svc, whatsapp } = armar({ matriz: { nuevo_pedido: { panel: true, email: true, whatsapp: false } } });
    await svc.alEntrarUnPedido(EVENTO);
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledTimes(1);
  });

  it('un pedido que el dueño cargó a mano no avisa ni toca la base', async () => {
    const { svc, prisma, whatsapp } = armar();
    await svc.alEntrarUnPedido({ ...EVENTO, desdeLaTienda: false });
    expect(prisma.order.findFirst).not.toHaveBeenCalled();
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('si el WhatsApp de atención está conectado a Órbita, va al número desde el que el dueño habla con Orbi', async () => {
    const { svc, whatsapp } = armar({ conectados: ['+54 9 3757 12-3456'], vinculados: ['5493757999888'] });
    await svc.alEntrarUnPedido(EVENTO);
    expect(whatsapp.enviarPlantilla.mock.calls[0][1]).toBe('5493757999888');
  });

  it('si Meta falla no rompe el pedido', async () => {
    const { svc, whatsapp } = armar();
    whatsapp.enviarPlantilla.mockRejectedValue(new Error('meta'));
    await expect(svc.alEntrarUnPedido(EVENTO)).resolves.toBeUndefined();
  });

  it('prepararPlantillas pide las dos una sola vez', async () => {
    const nueva = armar({ estado: null });
    await expect(nueva.svc.prepararPlantillas()).resolves.toEqual({ orbita_pedido_envio: 'PENDING', orbita_pedido_retiro: 'PENDING' });
    expect(nueva.whatsapp.asegurarPlantilla).toHaveBeenCalledTimes(2);
    const rechazada = armar({ estado: 'REJECTED' });
    await rechazada.svc.prepararPlantillas();
    expect(rechazada.whatsapp.asegurarPlantilla).not.toHaveBeenCalled();
  });
});
