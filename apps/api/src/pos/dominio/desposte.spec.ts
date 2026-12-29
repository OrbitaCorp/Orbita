import { costosPorKilo } from './desposte';

describe('el costo de cada corte', () => {
  it('todos quedan con el mismo margen', () => {
    // 10 kg de asado a $10.000 y 10 kg de osobuco a $5.000: se venden $150.000 y costaron $75.000, la mitad.
    expect(costosPorKilo(75_000, [{ milesimas: 10_000, precio: 10_000 }, { milesimas: 10_000, precio: 5_000 }])).toEqual([5_000, 2_500]);
  });
  it('lo repartido suma lo que costó', () => {
    const cortes = [{ milesimas: 12_345, precio: 9_990 }, { milesimas: 7_800, precio: 15_500 }, { milesimas: 20_100, precio: 4_200 }];
    const costos = costosPorKilo(312_450, cortes);
    expect(Math.abs(costos.reduce((t, c, i) => t + (c * cortes[i].milesimas) / 1000, 0) - 312_450)).toBeLessThan(1);
  });
  it('sin precios se reparte por kilo, y sin kilos no se divide por cero', () => {
    expect(costosPorKilo(1_000, [{ milesimas: 1_000, precio: 0 }, { milesimas: 3_000, precio: 0 }])).toEqual([250, 250]);
    expect(costosPorKilo(1_000, [])).toEqual([]);
  });
});
