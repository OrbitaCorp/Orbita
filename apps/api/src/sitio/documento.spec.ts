import { DocumentoInvalido, LIMITES_CONFIG, LIMITES_TEMATICA, revisarConfig, revisarDocumento, revisarTematica } from './documento';

const motivoDe = (fn: () => unknown): DocumentoInvalido => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DocumentoInvalido) return e;
    throw e;
  }
  throw new Error('Se esperaba DocumentoInvalido y no se tiró nada');
};

describe('revisarDocumento', () => {
  it('devuelve una copia con lo mismo cuando el documento es JSON simple', () => {
    const original = { titulo: 'Tu negocio,', activo: true, orden: ['a', 'b'], hero: { n: 3, nada: null } };
    const copia = revisarDocumento(original, LIMITES_CONFIG);
    expect(copia).toEqual(original);
    expect(copia).not.toBe(original);
    expect(copia.hero).not.toBe(original.hero);
  });

  it('la raíz tiene que ser un objeto', () => {
    for (const malo of [null, undefined, 'texto', 3, ['a'], new Date()]) {
      expect(motivoDe(() => revisarDocumento(malo, LIMITES_CONFIG)).motivo).toBe('Se esperaba un objeto');
    }
  });

  it('rechaza las claves con las que se ensucia un prototipo', () => {
    const conProto = JSON.parse('{"hero":{"__proto__":{"esAdmin":true}}}') as unknown;
    expect(motivoDe(() => revisarDocumento(conProto, LIMITES_CONFIG)).ruta).toBe('hero.__proto__');
    expect(motivoDe(() => revisarDocumento({ constructor: { a: 1 } }, LIMITES_CONFIG)).ruta).toBe('constructor');
    expect(motivoDe(() => revisarDocumento({ a: { prototype: 1 } }, LIMITES_CONFIG)).ruta).toBe('a.prototype');
    // Y después de revisar, el prototipo de los objetos sigue limpio.
    expect(({} as Record<string, unknown>).esAdmin).toBeUndefined();
  });

  it('rechaza nombres de campo raros', () => {
    for (const clave of ['', '1uno', 'con espacio', 'con.punto', 'con$signo', 'x'.repeat(41)]) {
      expect(() => revisarDocumento({ [clave]: 1 }, LIMITES_CONFIG)).toThrow(DocumentoInvalido);
    }
    expect(() => revisarDocumento({ 'como-funciona': 1, cta_2: 2, Titulo: 3 }, LIMITES_CONFIG)).not.toThrow();
  });

  it('rechaza lo que no es JSON: funciones, fechas, clases, números que no son números', () => {
    class Rara { x = 1 }
    for (const valor of [() => 1, new Date(), new Rara(), NaN, Infinity, Symbol('s'), BigInt(1)]) {
      expect(() => revisarDocumento({ a: valor }, LIMITES_CONFIG)).toThrow(DocumentoInvalido);
    }
  });

  it('no guarda los campos sin definir', () => {
    expect(revisarDocumento({ a: 1, b: undefined }, LIMITES_CONFIG)).toEqual({ a: 1 });
  });

  it('saca los caracteres de control de los textos y deja saltos de línea y tabulaciones', () => {
    const sucio = `uno${String.fromCharCode(0)}dos${String.fromCharCode(27)}[31m\ntres\tcuatro${String.fromCharCode(127)}`;
    expect(revisarDocumento({ t: sucio }, LIMITES_CONFIG).t).toBe('unodos[31m\ntres\tcuatro');
  });

  it('corta por texto largo, lista larga, demasiados campos y demasiados niveles', () => {
    expect(motivoDe(() => revisarDocumento({ t: 'x'.repeat(LIMITES_CONFIG.maxTexto + 1) }, LIMITES_CONFIG)).motivo).toMatch(/texto demasiado largo/);
    expect(motivoDe(() => revisarDocumento({ l: new Array(LIMITES_CONFIG.maxLista + 1).fill(1) }, LIMITES_CONFIG)).motivo).toMatch(/lista demasiado larga/);
    const muchos = Object.fromEntries(Array.from({ length: LIMITES_CONFIG.maxClaves + 1 }, (_, i) => [`c${i}`, 1]));
    expect(motivoDe(() => revisarDocumento({ o: muchos }, LIMITES_CONFIG)).motivo).toMatch(/demasiados campos/);

    let hondo: Record<string, unknown> = { fin: 1 };
    for (let i = 0; i < LIMITES_CONFIG.maxProfundidad; i++) hondo = { a: hondo };
    expect(motivoDe(() => revisarDocumento(hondo, LIMITES_CONFIG)).motivo).toMatch(/demasiados niveles/);
  });

  it('justo en el límite de niveles todavía entra', () => {
    let hondo: Record<string, unknown> = { fin: 1 };
    for (let i = 0; i < LIMITES_CONFIG.maxProfundidad - 1; i++) hondo = { a: hondo };
    expect(() => revisarDocumento(hondo, LIMITES_CONFIG)).not.toThrow();
  });

  it('corta por tamaño total aunque cada parte esté dentro de su límite', () => {
    const lista = Array.from({ length: 30 }, () => 'x'.repeat(1_900));
    expect(motivoDe(() => revisarDocumento({ a: lista }, LIMITES_CONFIG)).motivo).toMatch(/demasiado grande/);
  });

  it('dice dónde está el problema', () => {
    expect(motivoDe(() => revisarDocumento({ faq: [{ pregunta: 'ok' }, { pregunta: () => 1 }] }, LIMITES_CONFIG)).ruta).toBe('faq[1].pregunta');
  });
});

describe('revisarConfig', () => {
  it('acepta contenido y temática, y los completa vacíos si faltan', () => {
    expect(revisarConfig({})).toEqual({ contenido: {}, tematica: {} });
    expect(revisarConfig({ v: 1, contenido: { hero: { titulo: 'Hola' } } })).toEqual({ v: 1, contenido: { hero: { titulo: 'Hola' } }, tematica: {} });
  });

  it('no deja pasar partes que no existen ni partes con forma equivocada', () => {
    expect(motivoDe(() => revisarConfig({ contenido: {}, otra: {} })).ruta).toBe('otra');
    expect(motivoDe(() => revisarConfig({ contenido: 'texto' })).ruta).toBe('contenido');
    expect(motivoDe(() => revisarConfig({ tematica: ['a'] })).ruta).toBe('tematica');
  });
});

describe('revisarTematica', () => {
  it('tiene un tope de tamaño más chico que la config entera', () => {
    const texto = 'x'.repeat(1_900);
    const grande = { a: Array.from({ length: 8 }, () => texto) };
    expect(LIMITES_TEMATICA.maxBytes).toBeLessThan(LIMITES_CONFIG.maxBytes);
    expect(() => revisarTematica(grande)).toThrow(/demasiado grande/);
    expect(() => revisarDocumento(grande, LIMITES_CONFIG)).not.toThrow();
  });
});
