import { leerOperacion, OperacionInvalida, type OpVenta } from './operaciones';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const AHORA = new Date('2026-12-28T15:00:00Z');
const leer = (o: Record<string, unknown>) => leerOperacion({ id: A, fecha: '2026-12-28T14:00:00Z', ...o }, AHORA);
const venta = (o: Record<string, unknown> = {}) =>
  leer({ tipo: 'venta', renglones: [{ varianteId: B, nombre: 'Yerba', cantidad: 2, precio: 1500.5 }], pagos: [{ metodo: 'CASH', monto: 3001 }], ...o }) as OpVenta;

describe('leerOperacion: ventas', () => {
  it('calcula el total de los renglones, no le cree a la caja', () => {
    expect(venta({ total: 1 })).toMatchObject({ subtotal: 3001, descuento: 0, total: 3001, fiado: 0 });
  });
  it('suma en centavos: tres renglones de 0,10 dan 0,30', () => {
    const r = { varianteId: B, nombre: 'x', cantidad: 1, precio: 0.1 };
    expect(venta({ renglones: [r, r, r], pagos: [{ metodo: 'QR', monto: 0.3 }] }).total).toBe(0.3);
  });
  it('acepta pago mixto con una parte fiada', () => {
    expect(venta({ pagos: [{ metodo: 'CASH', monto: 1000 }, { metodo: 'TRANSFER', monto: 1001 }], fiado: 1000, clienteId: B })).toMatchObject({ fiado: 1000, clienteId: B });
  });
  it('acepta un renglón de importe libre', () => {
    expect(venta({ renglones: [{ varianteId: null, nombre: 'Varios', cantidad: 1, precio: 500 }], pagos: [{ metodo: 'CASH', monto: 500 }] }).renglones[0].varianteId).toBeNull();
  });
  it('acepta un descuento que deja la venta en cero', () => {
    expect(venta({ descuento: 3001, pagos: [] }).total).toBe(0);
  });
  it.each([
    ['sin renglones', { renglones: [] }],
    ['cantidad con decimales', { renglones: [{ varianteId: B, nombre: 'x', cantidad: 1.5, precio: 1 }] }],
    ['cantidad en cero', { renglones: [{ varianteId: B, nombre: 'x', cantidad: 0, precio: 1 }] }],
    ['precio negativo', { renglones: [{ varianteId: B, nombre: 'x', cantidad: 1, precio: -1 }] }],
    ['precio que no es un número', { renglones: [{ varianteId: B, nombre: 'x', cantidad: 1, precio: NaN }] }],
    ['lo cobrado no llega al total', { pagos: [{ metodo: 'CASH', monto: 3000 }] }],
    ['lo cobrado se pasa del total', { pagos: [{ metodo: 'CASH', monto: 3002 }] }],
    ['fiado sin cliente', { pagos: [], fiado: 3001 }],
    ['descuento mayor que la venta', { descuento: 4000, pagos: [] }],
    ['medio que no existe', { pagos: [{ metodo: 'CHEQUE', monto: 3001 }] }],
    ['nota de crédito, que no es de mostrador', { pagos: [{ metodo: 'CREDIT_NOTE', monto: 3001 }] }],
    ['recibió menos efectivo del que cobra', { recibido: 2000 }],
  ])('rechaza: %s', (_n, o) => {
    expect(() => venta(o)).toThrow(OperacionInvalida);
  });
  const conPromo = (promo: number, monto: number, over = {}) => ({ renglones: [{ varianteId: B, nombre: 'Cola', cantidad: 2, precio: 1000, promo }], promos: [{ id: B, nombre: '2x1', monto }], pagos: [{ metodo: 'CASH', monto: 2000 - promo }], ...over });
  it('las promociones se restan aparte del descuento a mano', () => {
    expect(venta(conPromo(1000, 1000))).toMatchObject({ subtotal: 2000, descuento: 0, total: 1000, promos: [{ id: B, nombre: '2x1', monto: 1000 }] });
    expect(venta(conPromo(1000, 1000, { descuento: 100, pagos: [{ metodo: 'QR', monto: 900 }] }))).toMatchObject({ descuento: 100, total: 900 });
  });
  it('sin promociones (una caja con la versión anterior) es una venta común', () => {
    expect(venta()).toMatchObject({ promos: [], renglones: [{ promo: 0 }] });
  });
  it.each([
    ['la promoción no coincide con los renglones', conPromo(1000, 900)],
    ['la promoción vale más que el producto', conPromo(2500, 2500, { pagos: [] })],
    ['la promoción y el descuento juntos pasan la venta', conPromo(1500, 1500, { descuento: 600, pagos: [] })],
    ['una promoción sin id', conPromo(1000, 1000, { promos: [{ nombre: '2x1', monto: 1000 }] })],
  ])('rechaza: %s', (_n, o) => {
    expect(() => venta(o)).toThrow(OperacionInvalida);
  });
  it('lo recibido solo se guarda si hubo efectivo', () => {
    expect(venta({ recibido: 5000 }).recibido).toBe(5000);
    expect(venta({ recibido: 5000, pagos: [{ metodo: 'QR', monto: 3001 }] }).recibido).toBeNull();
  });
});

describe('leerOperacion: lo demás', () => {
  it('una fecha en el futuro queda en ahora: el reloj de la caja puede estar adelantado', () => {
    expect(leer({ tipo: 'abrir_caja', montoInicial: 0, fecha: '2027-01-15T00:00:00Z' }).fecha).toEqual(AHORA);
  });
  it('una fecha vieja se respeta: puede haber estado días sin internet', () => {
    expect(leer({ tipo: 'abrir_caja', montoInicial: 0, fecha: '2026-12-20T10:00:00Z' }).fecha.toISOString()).toBe('2026-12-20T10:00:00.000Z');
  });
  it('un retiro necesita monto y motivo', () => {
    expect(leer({ tipo: 'movimiento', clase: 'RETIRO', monto: 100, concepto: ' Hielo ' })).toMatchObject({ concepto: 'Hielo', cajaId: null });
    expect(() => leer({ tipo: 'movimiento', clase: 'RETIRO', monto: 0, concepto: 'Hielo' })).toThrow(OperacionInvalida);
    expect(() => leer({ tipo: 'movimiento', clase: 'RETIRO', monto: 100, concepto: ' ' })).toThrow(OperacionInvalida);
    expect(() => leer({ tipo: 'movimiento', clase: 'OTRO', monto: 100, concepto: 'x' })).toThrow(OperacionInvalida);
  });
  it('sin id, sin fecha o de un tipo que no existe, no entra', () => {
    expect(() => leerOperacion({ tipo: 'abrir_caja', montoInicial: 1, fecha: '2026-12-28' }, AHORA)).toThrow(OperacionInvalida);
    expect(() => leerOperacion({ tipo: 'abrir_caja', montoInicial: 1, id: A }, AHORA)).toThrow(OperacionInvalida);
    expect(() => leer({ tipo: 'borrar_todo' })).toThrow(OperacionInvalida);
    expect(() => leerOperacion(null)).toThrow(OperacionInvalida);
  });
});
