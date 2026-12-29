import { resumirCaja } from './caja';

const base = { montoInicial: 10000, pagos: [], cobrosFiado: [], devoluciones: [], ingresos: [], retiros: [] };

describe('resumirCaja', () => {
  it('recién abierta, espera el monto inicial', () => {
    expect(resumirCaja(base)).toMatchObject({ esperado: 10000, porMedio: [] });
  });
  it('solo el efectivo suma al cajón', () => {
    const r = resumirCaja({ ...base, pagos: [{ metodo: 'CASH', monto: 5000 }, { metodo: 'QR', monto: 8000 }], cobrosFiado: [{ metodo: 'CASH', monto: 1000 }, { metodo: 'TRANSFER', monto: 2000 }] });
    expect(r.esperado).toBe(16000);
    expect(r.porMedio).toEqual([{ metodo: 'QR', monto: 8000 }, { metodo: 'CASH', monto: 6000 }, { metodo: 'TRANSFER', monto: 2000 }]);
  });
  it('la seña de un encargo entra el día que se toma', () => {
    const r = resumirCaja({ ...base, senas: [{ metodo: 'CASH', monto: 2000 }, { metodo: 'QR', monto: 500 }] });
    expect(r).toMatchObject({ efectivoSenas: 2000, esperado: 12000 });
    expect(r.porMedio).toEqual([{ metodo: 'CASH', monto: 2000 }, { metodo: 'QR', monto: 500 }]);
  });
  it('ingresos y retiros mueven el cajón', () => {
    expect(resumirCaja({ ...base, ingresos: [2000], retiros: [500.5, 499.5] }).esperado).toBe(11000);
  });
  it('anular una venta de la misma caja la deja como si no hubiera pasado', () => {
    const pago = [{ metodo: 'CASH', monto: 3000 }];
    expect(resumirCaja({ ...base, pagos: pago, devoluciones: pago })).toMatchObject({ esperado: 10000, porMedio: [] });
  });
  it('anular una venta de otra caja saca la plata de esta', () => {
    expect(resumirCaja({ ...base, devoluciones: [{ metodo: 'CASH', monto: 3000 }] }).esperado).toBe(7000);
  });
  it('no arrastra centavos', () => {
    expect(resumirCaja({ ...base, montoInicial: 0, pagos: Array.from({ length: 10 }, () => ({ metodo: 'CASH', monto: 0.1 })) }).esperado).toBe(1);
  });
});
