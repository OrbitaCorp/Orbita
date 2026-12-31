import { datosParaElSitio, sinClavesDeModulo } from './datos-del-modulo';

describe('datos de una reserva: lo que escribe un módulo no entra de afuera ni sale al sitio', () => {
  it('saca datos.gimnasio de un pedido y deja lo demás', () => {
    expect(sinClavesDeModulo({ gimnasio: { pago: 'plan', suscripcionId: 'x' }, huespedes: 4 })).toEqual({ huespedes: 4 });
  });

  it('si solo traía lo del módulo, no queda nada que guardar', () => {
    expect(sinClavesDeModulo({ gimnasio: { pago: 'prueba' } })).toBeUndefined();
    expect(sinClavesDeModulo({ fidelidad: { canje: true, puntos: 900 } })).toBeUndefined();
    expect(sinClavesDeModulo({ membresia: { id: 'de-otro', renglon: 'r1', precioLista: 1 } })).toBeUndefined();
  });

  it('lo que no es un objeto no se guarda', () => {
    expect(sinClavesDeModulo(undefined)).toBeUndefined();
    expect(sinClavesDeModulo(null)).toBeUndefined();
    expect(sinClavesDeModulo(['gimnasio'])).toBeUndefined();
    expect(sinClavesDeModulo('gimnasio')).toBeUndefined();
  });

  it('el sitio ve lo suyo, sin el plan ni la suscripción del alumno', () => {
    expect(datosParaElSitio({ gimnasio: { pago: 'plan', suscripcionId: 's1', planId: 'p1' } })).toBeNull();
    expect(datosParaElSitio({ gimnasio: { pago: 'plan' }, origen: 'instagram' })).toEqual({ origen: 'instagram' });
    expect(datosParaElSitio(null)).toBeNull();
  });
});
