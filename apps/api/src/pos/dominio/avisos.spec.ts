import { readFileSync } from 'fs';
import { join } from 'path';
import {
  AVISOS_POS, CLAVES_AVISOS, HITOS_VENCE, asuntoDeLaManana, avisosPosibles, cortar, fiadoParaMirar, hayDiferencia, quedoAbierta, recienFalta,
} from './avisos';
import { nombreDelRol, queHace } from './permisos';

const AHORA = new Date('2027-01-05T10:00:00Z');
const hace = (horas: number) => new Date(AHORA.getTime() - horas * 3_600_000);

describe('los avisos del punto de venta', () => {
  it('cada quien, solo lo que su rol le deja ver', () => {
    const con = (...permissions: string[]) => avisosPosibles({ roleName: 'x', permissions }, []);
    expect(avisosPosibles({ roleName: 'owner', permissions: [] }, [])).toEqual(CLAVES_AVISOS);
    expect(con('pos.sell')).toEqual(['caja']);
    expect(con('pos.sell', 'pos.products')).toEqual(['caja', 'encargos', 'vencimientos', 'reponer']);
    expect(con('pos.sell', 'pos.reports')).toEqual(['caja', 'cobros', 'anulaciones']);
    expect(avisosPosibles({ roleName: 'owner', permissions: [] }, ['caja', 'reponer'])).not.toEqual(expect.arrayContaining(['reponer']));
  });

  it('la lista del panel es la misma', () => {
    const web = readFileSync(join(__dirname, '../../../../web/src/modules/pos/datos/avisos.ts'), 'utf8');
    expect([...web.matchAll(/\{ id: '(\w+)', titulo/g)].map((m) => m[1]).sort()).toEqual(Object.keys(AVISOS_POS).sort());
    const texto = web.match(/id: 'vencimientos'.*?ayuda: '([^']+)'/)![1];
    for (const d of HITOS_VENCE.filter(Boolean)) expect(texto).toContain(String(d));
  });

  it('el asunto nombra hasta tres cosas', () => {
    const p = (...cortos: string[]) => asuntoDeLaManana('Kiosco Sol', cortos.map((corto) => ({ corto })));
    expect(p('1 encargo')).toBe('Kiosco Sol: 1 encargo');
    expect(p('1 encargo', '3 productos por vencer')).toBe('Kiosco Sol: 1 encargo y 3 productos por vencer');
    expect(p('a', 'b', 'c')).toBe('Kiosco Sol: a, b y c');
    expect(p('a', 'b', 'c', 'd')).toBe('Kiosco Sol: a, b y algo más');
  });

  it('para reponer: solo lo que cruzó su mínimo en el último día', () => {
    expect(recienFalta({ hay: 2, minimo: 2, movio: -1 })).toBe(true);
    expect(recienFalta({ hay: 1, minimo: 2, movio: -1 })).toBe(false); // ayer ya estaba en el mínimo
    expect(recienFalta({ hay: 0, minimo: 5, movio: 0 })).toBe(false);
    expect(recienFalta({ hay: 6, minimo: 5, movio: -10 })).toBe(false);
  });

  it('una caja olvidada se avisa al otro día y no para siempre', () => {
    expect([2, 15, 16, 40, 87, 88].map((h) => quedoAbierta(hace(h), AHORA))).toEqual([false, false, true, true, true, false]);
  });

  it('una diferencia chica es el redondeo del cambio', () => {
    expect([null, 0, 499, -499, 500, -500].map(hayDiferencia)).toEqual([false, false, false, false, true, true]);
  });

  it('fiado: pasó su límite o hace un mes que no se mueve', () => {
    const c = { saldo: 5000, limite: null as number | null, ultimo: hace(24) };
    expect(fiadoParaMirar(c, AHORA)).toBeNull();
    expect(fiadoParaMirar({ ...c, limite: 4000 }, AHORA)).toBe('pasó su límite');
    expect(fiadoParaMirar({ ...c, ultimo: hace(24 * 31) }, AHORA)).toBe('sin moverse hace 31 días');
    expect(fiadoParaMirar({ saldo: 0, limite: 0, ultimo: hace(24 * 90) }, AHORA)).toBeNull();
  });

  it('corta en diez y dice cuántas quedaron', () => {
    const { filas, mas } = cortar(Array.from({ length: 13 }, (_, i) => ({ nombre: `${i}`, dato: '' })));
    expect([filas.length, mas]).toEqual([10, 3]);
  });
});

describe('el rol, dicho a esa persona', () => {
  it('con las palabras del panel', () => {
    expect(['owner', 'empleado', 'encargada'].map(nombreDelRol)).toEqual(['Propietario', 'Cajero', 'Encargada']);
    expect(queHace(['pos.sell'])).toBe('Podés vender, fiar y manejar la caja.');
    expect(queHace(['pos.sell', 'pos.discount', 'pos.reports'])).toBe('Podés vender y manejar la caja, y también hacer descuentos; y ver reportes y cierres.');
    expect(queHace(['pos.manage'])).toMatch(/^Podés hacer todo/);
  });
});
