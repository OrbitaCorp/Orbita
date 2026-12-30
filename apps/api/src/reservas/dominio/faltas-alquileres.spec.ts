import { esLaMisma, estaFrenada, FALTAS_DE_FABRICA, leerFicha, reglaDeFaltas, telefonoComparable } from './faltas-alquileres';

const datos = (faltas: unknown, prendido: unknown = true) => ({ alquileres: { modulos: { faltas: prendido }, faltas } });
const falta = (id: string, telefono = '3757 55-0101') => ({ id, clienteId: null, telefono, email: null });

describe('la regla de faltas', () => {
  it('sin el módulo prendido no hay regla; prendido sin nada guardado, la de fábrica', () => {
    expect(reglaDeFaltas(null)).toBeNull();
    expect(reglaDeFaltas(datos({ tope: 2 }, false))).toBeNull();
    expect(reglaDeFaltas(datos({ tope: 2 }, 'si'))).toBeNull();
    expect(reglaDeFaltas(datos(undefined))).toEqual(FALTAS_DE_FABRICA);
    expect(reglaDeFaltas(datos({ tope: -1, meses: 999 }))).toEqual(FALTAS_DE_FABRICA);
    expect(reglaDeFaltas(datos({ tope: 0, meses: 12 }))).toEqual({ tope: 0, meses: 12 });
  });
});

describe('quién es', () => {
  it('el mismo teléfono escrito distinto es la misma persona; uno muy corto o vacío no compara', () => {
    expect(telefonoComparable('+54 9 3757 550101')).toBe(telefonoComparable('3757 55-0101'));
    expect(telefonoComparable('123')).toBeNull();
    expect(esLaMisma({ telefono: '' }, { telefono: '' })).toBe(false);
    expect(esLaMisma({ clienteId: null }, { clienteId: null })).toBe(false);
    expect(esLaMisma({ email: 'A@x.com ' }, { email: 'a@x.com' })).toBe(true);
    expect(esLaMisma({ clienteId: 'c1', telefono: '1' }, { clienteId: 'c1' })).toBe(true);
  });
});

describe('estaFrenada', () => {
  const regla = { tope: 2, meses: 6 };
  const yo = { clienteId: 'c1', telefono: '+54 9 3757 550101' };
  it('recién al llegar al tope, y sin contar las de otro ni las perdonadas', () => {
    expect(estaFrenada(regla, yo, [falta('a')], [])).toBe(false);
    expect(estaFrenada(regla, yo, [falta('a'), falta('b', '3757 99-9999')], [])).toBe(false);
    expect(estaFrenada(regla, yo, [falta('a'), falta('b')], [])).toBe(true);
    expect(estaFrenada(regla, yo, [falta('a'), falta('b')], [leerFicha({ clienteId: 'c1', perdonadas: ['a'] })])).toBe(false);
  });
  it('bloqueada a mano no pasa aunque no tenga faltas; con tope 0 las faltas solas no frenan', () => {
    expect(estaFrenada({ tope: 0, meses: 6 }, yo, [falta('a'), falta('b')], [])).toBe(false);
    expect(estaFrenada({ tope: 0, meses: 6 }, yo, [], [leerFicha({ clienteId: 'c1', bloqueado: true })])).toBe(true);
    expect(estaFrenada(regla, { clienteId: 'c2', telefono: '3757 11-1111' }, [], [leerFicha({ clienteId: 'c1', telefono: '3757 55-0101', bloqueado: true })])).toBe(false);
  });
});
