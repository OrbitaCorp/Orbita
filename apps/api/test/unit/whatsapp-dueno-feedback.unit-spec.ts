import { MENSAJE_DERIVADO_A_HUMANO, esPedidoDeHumano, gracias, tipoDeFeedback } from '../../src/whatsapp/whatsapp-dueno-feedback';
import { SupportService } from '../../src/support/support.service';

// Lo que un dueño le cuenta a Orbi por WhatsApp sobre Órbita: queda en Soporte del superadmin y se avisa por mail
// (pedido de Mateo, 14/12).

describe('tipoDeFeedback', () => {
  it.each([
    'Encontré un error al cargar las fotos',
    'no me deja cargar productos desde el celular',
    'la tienda anda mal desde ayer',
    'Se colgó el panel cuando quise pagar',
    'tengo un problema con los pedidos',
    'Quiero reportar un bug en el checkout',
  ])('"%s" es un error', (t) => {
    expect(tipoDeFeedback(t)).toBe('error');
  });

  it.each([
    'Tengo una sugerencia: que se puedan cargar videos',
    'Estaría bueno que el reporte llegue a la noche',
    'podrían agregar envíos por Andreani',
    'me gustaría que se pueda pagar con transferencia',
  ])('"%s" es una sugerencia', (t) => {
    expect(tipoDeFeedback(t)).toBe('sugerencia');
  });

  it.each([
    'Poné la remera negra sin stock',
    'cuántas ventas tuve hoy',
    'subí 10% los precios de calzado',
    'quiero pagar',
    'error', // solo, sin nada que anotar
    '¿qué pedidos no se pagaron?',
    undefined,
  ])('"%s" no es un reporte', (t) => {
    expect(tipoDeFeedback(t)).toBeNull();
  });

  it('la respuesta lleva el número de consulta', () => {
    expect(gracias('error', 41)).toContain('consulta #41');
    expect(gracias('sugerencia', 42)).toContain('consulta #42');
  });
});

describe('SupportService.desdeWhatsapp', () => {
  function armar(abierta: { id: string } | null = null) {
    const prisma = {
      business: { findUnique: jest.fn().mockResolvedValue({ name: 'Venus', subdomain: 'venus' }) },
      member: { findFirst: jest.fn().mockResolvedValue({ id: 'm-1', name: 'Eugenia', email: 'e@x.com' }) },
      supportRequest: {
        findFirst: jest.fn().mockResolvedValue(abierta),
        create: jest.fn().mockResolvedValue({ id: 'r-1', number: 41, subject: 'Error por WhatsApp: x', category: 'TECNICO', contactPhone: '+5493757314451', businessId: 'b-1', memberId: 'm-1' }),
        update: jest.fn().mockResolvedValue({ id: 'r-0', number: 40, subject: 'Error por WhatsApp: y', category: 'TECNICO', contactPhone: '+5493757314451', businessId: 'b-1', memberId: 'm-1' }),
      },
    };
    const mail = { sendSupportRequest: jest.fn().mockResolvedValue(true) };
    return { svc: new SupportService(prisma as any, mail as any, {} as any), prisma, mail };
  }

  it('abre una consulta de WhatsApp colgada del propietario y avisa a contacto@orbita-corp.com', async () => {
    const { svc, prisma, mail } = armar();
    await expect(svc.desdeWhatsapp('b-1', '5493757314451', 'No me deja cargar fotos', 'error')).resolves.toBe(41);
    expect(prisma.supportRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ source: 'WHATSAPP', businessId: 'b-1', memberId: 'm-1', category: 'TECNICO', contactPhone: '+5493757314451' }),
    }));
    expect(mail.sendSupportRequest).toHaveBeenCalledWith('contacto@orbita-corp.com', expect.objectContaining({ number: 41, businessName: 'Venus', message: 'No me deja cargar fotos' }), expect.anything());
  });

  it('si ya hay una abierta de las últimas 2 horas, se suma al hilo', async () => {
    const { svc, prisma, mail } = armar({ id: 'r-0' });
    await expect(svc.desdeWhatsapp('b-1', '5493757314451', 'y tampoco el precio', 'error')).resolves.toBe(40);
    expect(prisma.supportRequest.create).not.toHaveBeenCalled();
    expect(prisma.supportRequest.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'r-0' } }));
    expect(mail.sendSupportRequest).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ isReply: true }), expect.anything());
  });

  it('una sugerencia va como "Otra consulta"', async () => {
    const { svc, prisma } = armar();
    await svc.desdeWhatsapp('b-1', '5493757314451', 'Estaría bueno que haya modo oscuro', 'sugerencia');
    expect(prisma.supportRequest.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ category: 'OTRO' }) }));
  });

  it('si el mail falla, la consulta queda igual', async () => {
    const { svc, mail } = armar();
    mail.sendSupportRequest.mockRejectedValue(new Error('resend caído'));
    await expect(svc.desdeWhatsapp('b-1', '5493757314451', 'Encontré un error', 'error')).resolves.toBe(41);
  });
});

import { BOTON_AVISO_QUE_PUEDO_HACER, mensajeAvisoTiendaPorWhatsapp, plantillaAvisoTiendaPorWhatsapp } from '../../src/whatsapp/plantillas';
import { esBotonDelAviso } from '../../src/whatsapp/whatsapp.service';

describe('aviso a los dueños: la tienda se maneja por WhatsApp', () => {
  it('la plantilla es de marketing, con la tienda como única variable y el botón de respuesta', () => {
    const p = plantillaAvisoTiendaPorWhatsapp();
    expect(p.category).toBe('MARKETING');
    expect(p.components[0].text).toContain('{{1}}');
    expect(p.components[0].text).not.toMatch(/^\{\{|\}\}$/); // Meta rechaza una variable al principio o al final
    expect(p.components[1].buttons).toEqual([{ type: 'QUICK_REPLY', text: BOTON_AVISO_QUE_PUEDO_HACER }]);
  });

  it('el mensaje lleva el nombre de la tienda y habla de errores e ideas', () => {
    const m = mensajeAvisoTiendaPorWhatsapp('Venus  Style\n');
    expect(m.componentes).toEqual([{ type: 'body', parameters: [{ type: 'text', text: 'Venus Style' }] }]);
    expect(m.texto).toContain('tu tienda Venus Style');
    expect(m.texto).toContain('error');
  });

  it('reconoce el botón tocado, o escrito igual', () => {
    expect(esBotonDelAviso({ type: 'button', button: { text: 'Ver qué puedo hacer' } })).toBe(true);
    expect(esBotonDelAviso({ type: 'text', text: { body: ' ver qué puedo hacer ' } })).toBe(true);
    expect(esBotonDelAviso({ type: 'text', text: { body: 'qué puedo hacer con descuentos' } })).toBe(false);
  });
});

describe('esPedidoDeHumano', () => {
  it.each([
    'Consulta humana',
    'consulta humana por favor',
    'Quiero hablar con una persona',
    'necesito atención humana',
    'Pasame con un asesor',
    'hablar con alguien',
  ])('"%s" pide consulta humana', (t) => {
    expect(esPedidoDeHumano(t)).toBe(true);
  });

  it.each([
    'Atención personalizada',
    'Traslado para 4 personas',
    'Cargar producto nuevo',
    'Mandame un mensaje',
    undefined,
  ])('"%s" no es pedido de humano', (t) => {
    expect(esPedidoDeHumano(t)).toBe(false);
  });

  it('el mensaje de derivación no manda a Configuración ni Soporte', () => {
    expect(MENSAJE_DERIVADO_A_HUMANO).not.toMatch(/Configuraci[oó]n|Soporte/i);
  });
});
