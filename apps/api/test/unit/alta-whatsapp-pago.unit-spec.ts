import { BOTON_NO_PAGAR, BOTON_PAGAR, esBotonDePago, esNoQuierePagar, esPedidoDePago } from '../../src/marketing/whatsapp-ventas/alta/pago';
import { mensajePruebaVencida, plantillaPruebaVencida } from '../../src/whatsapp/plantillas';

describe('pagar el plan por WhatsApp: qué se entiende', () => {
  it.each([
    BOTON_PAGAR, 'quiero pagar', '¿Cómo hago para pagar?', 'pasame el link para pagar', 'link de pago', '¿cómo pago?', 'cómo pago el plan', 'quisiera abonar',
    'activar mi plan', 'quiero activar el plan', 'quiero renovar la suscripción', 'cuánto debo', 'se me venció la prueba', 'se me terminaron los días gratis', 'dónde pago la mensualidad',
    'quiero pagar el plan, ya tengo clientes',
  ])('pide pagar: %s', (t) => expect(esPedidoDePago(t)).toBe(true));

  it.each([
    BOTON_NO_PAGAR, 'no quiero pagar', 'qué pedidos están pendientes de pago', 'un cliente quiere pagar en efectivo', '¿cómo pagó María?', 'cómo puedo pagarle a mi proveedor',
    'no quiero que me paguen por la página', 'cargá un producto de 15 mil', 'cómo activo los medios de pago', 'quiero ver las ventas',
  ])('no pide pagar: %s', (t) => expect(esPedidoDePago(t)).toBe(false));

  it('los dos botones del aviso se reconocen', () => {
    expect([BOTON_PAGAR, BOTON_NO_PAGAR, 'no quiero pagar.'].every(esBotonDePago)).toBe(true);
    expect(esBotonDePago('cómo pago')).toBe(false);
    expect(esNoQuierePagar(BOTON_NO_PAGAR)).toBe(true);
    expect(esNoQuierePagar(BOTON_PAGAR)).toBe(false);
  });

  it('la plantilla cumple lo que pide Meta: no empieza ni termina con un dato y los botones entran', () => {
    const p = plantillaPruebaVencida([BOTON_PAGAR, BOTON_NO_PAGAR]) as { components: { text?: string; buttons?: { type: string; text: string }[] }[] };
    const cuerpo = p.components[0].text ?? '';
    expect(cuerpo).not.toMatch(/^{{|}}$/);
    expect(p.components[1].buttons?.map((b) => b.text)).toEqual(['Quiero pagar', 'No quiero pagar']);
    for (const b of p.components[1].buttons ?? []) expect(b.text.length).toBeLessThanOrEqual(25);
    expect(mensajePruebaVencida({ negocio: 'Ropa Lucía', hasta: '9 de enero' }).texto).toBe(cuerpo.replace('{{1}}', 'Ropa Lucía').replace('{{2}}', '9 de enero'));
  });
});
