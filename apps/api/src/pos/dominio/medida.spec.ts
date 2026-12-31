import { aGuardar, aMostrar, coincide, enTexto, importeDe, milesimasDe, salidaDeStock } from './medida';

describe('por kilo y por metro', () => {
  it('del peso al importe y del importe al peso', () => {
    expect(importeDe(9876, 1250)).toBe(12345);
    expect(importeDe(9999.99, 333)).toBe(3330);
    expect(milesimasDe(5000, 9876)).toBe(506);
    expect(milesimasDe(0.01, 99999)).toBe(1);
  });
  it('un importe pedido justo coincide con su peso, para cualquier precio', () => {
    for (const precio of [1, 99.5, 850, 9876, 45999.99, 250000]) for (const importe of [100, 1234.56, 5000, 99999]) {
      expect(coincide(importe, { unidad: 'KG', milesimas: milesimasDe(importe, precio), precio })).toBe(true);
    }
    expect(coincide(6000, { unidad: 'KG', milesimas: 506, precio: 9876 })).toBe(false);
  });
  it('el stock se guarda en milésimas solo si es por medida', () => {
    expect([aGuardar(12.5, 'KG'), aGuardar(12, null), aMostrar(12500, 'M'), aMostrar(12, null)]).toEqual([12500, 12, 12.5, 12]);
  });
  it('lo que baja del stock sigue a cómo se cuenta hoy el producto', () => {
    const medida = { unidad: 'KG' as const, milesimas: 1250, precio: 100 };
    expect(salidaDeStock({ cantidad: 1, medida }, 'KG')).toBe(1250);
    expect(salidaDeStock({ cantidad: 3, medida: null }, null)).toBe(3);
    expect(salidaDeStock({ cantidad: 3, medida: null }, 'KG')).toBe(3000);
    expect(salidaDeStock({ cantidad: 1, medida }, null)).toBe(1);
  });
  it('cómo se dice', () => {
    expect([enTexto({ unidad: 'KG', milesimas: 1250 }), enTexto({ unidad: 'KG', milesimas: 50 }), enTexto({ unidad: 'M', milesimas: 2500 }), enTexto({ unidad: 'M', milesimas: 10000 })]).toEqual(['1,250 kg', '0,050 kg', '2,5 m', '10 m']);
  });
});
