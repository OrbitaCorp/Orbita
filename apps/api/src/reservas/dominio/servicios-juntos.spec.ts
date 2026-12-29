import { deMasDe, nombreJunto, partesDe } from './servicios-juntos';

const corte = { id: 'a', nombre: 'Corte', duracionMinutos: 30, precio: 100 };
const barba = { id: 'b', nombre: 'Barba', duracionMinutos: 20, precio: 50 };

describe('servicios juntos', () => {
  it('lee las partes de la foto y los que se sumaron', () => {
    const foto = { id: 'a', nombre: nombreJunto([corte, barba]), partes: [corte, barba] };
    expect(foto.nombre).toBe('Corte + Barba');
    expect(partesDe(foto)).toEqual([corte, barba]);
    expect(deMasDe(foto)).toEqual(['b']);
  });
  it('un turno de un solo servicio, o una foto rota, no tiene partes', () => {
    expect(partesDe(corte)).toBeNull();
    expect(partesDe({ partes: [corte] })).toBeNull();
    expect(partesDe({ partes: [corte, null] })).toBeNull();
    expect(deMasDe(null)).toBeUndefined();
  });
});
