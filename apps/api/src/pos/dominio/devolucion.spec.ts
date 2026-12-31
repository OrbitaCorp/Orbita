import { comoSeDevuelve, repartir } from './devolucion';

describe('devolver parte de una venta', () => {
  it('reparte al centavo y siempre suma el importe', () => {
    expect(repartir(100, [1, 1, 1])).toEqual([33.33, 33.34, 33.33]);
    expect(repartir(0, [5, 5])).toEqual([0, 0]);
    expect(repartir(50, [0, 0])).toEqual([0, 50]);
    expect(repartir(750, [3000, 1000])).toEqual([562.5, 187.5]);
  });

  it('primero descuenta lo que el cliente debía por esa venta', () => {
    expect(comoSeDevuelve(1000, 0)).toEqual({ fiado: 0, enMano: 1000 });
    expect(comoSeDevuelve(1000, 400)).toEqual({ fiado: 400, enMano: 600 });
    expect(comoSeDevuelve(1000, 5000)).toEqual({ fiado: 1000, enMano: 0 });
    expect(comoSeDevuelve(1000, -10)).toEqual({ fiado: 0, enMano: 1000 });
  });
});
