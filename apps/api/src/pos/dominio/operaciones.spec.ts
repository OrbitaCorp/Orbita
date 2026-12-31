import { leerOperacion, OperacionInvalida, type OpDocumento, type OpVenta } from './operaciones';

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
  const pesada = (precio: number, medida: unknown, over = {}) => ({ renglones: [{ varianteId: B, nombre: 'Asado', cantidad: 1, precio, medida, ...over }], pagos: [{ metodo: 'CASH', monto: precio }] });
  it('por kilo: el renglón es uno por su importe, con lo que pesó', () => {
    expect(venta(pesada(12345, { unidad: 'KG', milesimas: 1250, precio: 9876 }))).toMatchObject({ total: 12345, renglones: [{ cantidad: 1, precio: 12345, medida: { unidad: 'KG', milesimas: 1250, precio: 9876 } }] });
    // "Dame $5.000": el peso va redondeado al gramo y el importe es el justo.
    expect(venta(pesada(5000, { unidad: 'KG', milesimas: 506, precio: 9876 }))).toMatchObject({ total: 5000 });
    expect(venta()).toMatchObject({ renglones: [{ medida: null }] });
  });
  it.each([
    ['un importe que no sale del peso', pesada(9000, { unidad: 'KG', milesimas: 1250, precio: 9876 })],
    ['un peso con decimales de gramo', pesada(12345, { unidad: 'KG', milesimas: 1250.5, precio: 9876 })],
    ['una unidad que no existe', pesada(12345, { unidad: 'LB', milesimas: 1250, precio: 9876 })],
    ['dos de un renglón pesado', pesada(12345, { unidad: 'KG', milesimas: 1250, precio: 9876 }, { cantidad: 2 })],
  ])('rechaza: %s', (_n, o) => {
    expect(() => venta(o)).toThrow(OperacionInvalida);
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

describe('leerOperacion: lo de cada rubro', () => {
  const uno = { varianteId: B, nombre: 'x', cantidad: 1, precio: 1000 };
  it('el número de serie va en su renglón, de a una unidad', () => {
    const con = (cantidad: number) => ({ renglones: [{ ...uno, cantidad, serie: ' 356 ' }], pagos: [{ metodo: 'CASH', monto: 1000 * cantidad }] });
    expect(venta(con(1)).renglones[0].serie).toBe('356');
    expect(() => venta(con(2))).toThrow(OperacionInvalida);
  });
  it('un cambio paga hasta lo que vale lo devuelto; también puede ser solo una devolución', () => {
    const devueltos = [{ varianteId: B, nombre: 'Remera', cantidad: 1, precio: 600 }];
    expect(venta({ renglones: [uno], devueltos, cambio: 600, pagos: [{ metodo: 'CASH', monto: 400 }] })).toMatchObject({ total: 1000, cambio: 600 });
    expect(venta({ renglones: [], devueltos, pagos: [] })).toMatchObject({ total: 0, cambio: 0, devueltos: [{ cantidad: 1, precio: 600 }] });
    expect(() => venta({ renglones: [uno], devueltos, cambio: 700, pagos: [{ metodo: 'CASH', monto: 300 }] })).toThrow('El cambio descuenta más');
  });
  it('la seña cuenta como paga, y tiene que decir de qué encargo es', () => {
    expect(venta({ renglones: [uno], documentoId: B, sena: 300, pagos: [{ metodo: 'QR', monto: 700 }] })).toMatchObject({ documentoId: B, sena: 300 });
    expect(() => venta({ renglones: [uno], sena: 300, pagos: [{ metodo: 'QR', monto: 700 }] })).toThrow('de qué encargo');
  });
  const doc = (o: Record<string, unknown> = {}) => leer({ tipo: 'documento', clase: 'ENCARGO', nombre: ' Marta ', renglones: [uno], ...o }) as OpDocumento;
  it('un encargo: el total lo calcula la API y la fecha de entrega puede ser futura', () => {
    expect(doc({ total: 1, descuento: 100, sena: { metodo: 'CASH', monto: 300 }, entrega: '2027-01-05T13:00:00Z' })).toMatchObject({ nombre: 'Marta', total: 900, sena: { monto: 300 }, entrega: new Date('2027-01-05T13:00:00Z'), vence: null });
    expect(doc({ clase: 'PRESUPUESTO', vence: '2027-02-28' })).toMatchObject({ sena: null, vence: '2027-02-28' });
  });
  it.each([
    ['sin nombre', { nombre: ' ' }], ['sin productos', { renglones: [] }], ['de una clase que no existe', { clase: 'REMITO' }], ['con una seña mayor que el total', { sena: { metodo: 'CASH', monto: 1001 } }],
    ['con un descuento mayor que el total', { descuento: 1001 }], ['que vale hasta un día que no existe', { vence: '2027-02-31' }], ['con una entrega que no es una fecha', { entrega: 'mañana' }],
  ])('rechaza un encargo %s', (_n, o) => { expect(() => doc(o)).toThrow(OperacionInvalida); });
  it('sin decir en cuál de las cajas (una versión anterior) es la principal', () => {
    expect([venta().puesto, venta({ puesto: ' Caja 2 ' }).puesto]).toEqual(['', 'Caja 2']);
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
