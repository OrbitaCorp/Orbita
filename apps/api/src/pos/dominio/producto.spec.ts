import { codigoPropio, escalasDe, numeroPropio } from './producto';

describe('códigos propios', () => {
  it('son EAN-13 válidos, de uso interno y uno distinto por número', () => {
    const codigos = [1, 2, 99, 1234567890].map(codigoPropio);
    for (const c of codigos) {
      expect(c).toMatch(/^04\d{11}$/);
      expect([...c].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0) % 10).toBe(0);
    }
    expect(new Set(codigos).size).toBe(4);
    expect(codigos.map(numeroPropio)).toEqual([1, 2, 99, 1234567890]);
  });
  it('uno de fábrica o de la balanza no cuenta como propio', () => {
    expect(['7790895000997', '2100120003504', '04123', ''].map(numeroPropio)).toEqual([0, 0, 0, 0]);
  });
});

it('los precios por cantidad: solo los que tiene, y el nombre no pasa del largo que entra', () => {
  expect(escalasDe({ id: 'a', nombre: 'Lata' })).toEqual([]);
  const e = escalasDe({ id: 'a', nombre: 'L'.repeat(120), docena: 1000, bulto: { unidades: 24, precio: 1900 } });
  expect(e.map((x) => [x.unidades, x.precio, x.nombre.length])).toEqual([[12, 1000, 60], [24, 1900, 60]]);
});
