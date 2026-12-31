import { codigoDeCupon, descuentoDelCupon, porQueNoVale, type Cupon } from './cupones';

const cupon: Cupon = { id: 'c', codigo: 'VERANO10', porcentaje: 10, monto: null, minimo: null, desde: null, hasta: null, usosMax: null, usos: 0, activo: true };
const hoy = { dia: '2027-01-10', base: 5000 };

describe('cupones', () => {
  it('se escribe de cualquier manera', () => expect(codigoDeCupon(' verano 10 ')).toBe('VERANO10'));

  it('descuenta un porcentaje o un importe, y nunca más que la cuenta', () => {
    expect(descuentoDelCupon(cupon, 1999.99)).toBe(200);
    expect(descuentoDelCupon({ porcentaje: null, monto: 1500 }, 5000)).toBe(1500);
    expect(descuentoDelCupon({ porcentaje: null, monto: 1500 }, 800)).toBe(800);
    expect(descuentoDelCupon(cupon, -5)).toBe(0);
  });

  it('dice por qué no entra', () => {
    expect(porQueNoVale(cupon, hoy)).toBeNull();
    expect(porQueNoVale({ ...cupon, activo: false }, hoy)).toMatch(/pausado/);
    expect(porQueNoVale({ ...cupon, desde: '2027-01-11' }, hoy)).toMatch(/no empezó/);
    expect(porQueNoVale({ ...cupon, hasta: '2027-01-10' }, hoy)).toBeNull();
    expect(porQueNoVale({ ...cupon, hasta: '2027-01-09' }, hoy)).toMatch(/venció/);
    expect(porQueNoVale({ ...cupon, usosMax: 2, usos: 2 }, hoy)).toMatch(/usó/);
    expect(porQueNoVale({ ...cupon, minimo: 5000.01 }, hoy)).toMatch(/Vale desde/);
    expect(porQueNoVale({ ...cupon, minimo: 5000 }, hoy)).toBeNull();
  });
});
