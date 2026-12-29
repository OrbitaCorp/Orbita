import { quedaDeCada } from './vencimientos';

const lotes = [{ id: 'febrero', vence: '2027-02-10', cantidad: 10 }, { id: 'enero', vence: '2027-01-05', cantidad: 6 }];
const queda = (stock: number | null) => Object.fromEntries(quedaDeCada(stock, lotes).map((l) => [l.id, l.queda]));

describe('lo que queda de cada vencimiento', () => {
  it('sale primero lo que vence primero', () => {
    expect(quedaDeCada(16, lotes).map((l) => l.id)).toEqual(['enero', 'febrero']);
    expect(queda(16)).toEqual({ enero: 6, febrero: 10 });
    expect(queda(12)).toEqual({ enero: 2, febrero: 10 });
    expect(queda(4)).toEqual({ enero: 0, febrero: 4 });
  });
  it('con stock en menos no queda nada, y si hay de más no inventa', () => {
    expect(queda(-3)).toEqual({ enero: 0, febrero: 0 });
    expect(queda(500)).toEqual({ enero: 6, febrero: 10 });
  });
  it('si no se le lleva el stock, muestra lo que entró', () => { expect(queda(null)).toEqual({ enero: 6, febrero: 10 }); });
});
