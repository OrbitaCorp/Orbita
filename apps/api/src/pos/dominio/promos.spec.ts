import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aplicarPromos, estaVigente, type Promo } from './promos';

type Renglon = [string | null, number, number, string?, boolean?];
interface Caso { nombre: string; renglones: Renglon[]; promos: Partial<Promo>[]; escalas?: [string, number, number][]; porRenglon: number[]; aplicadas?: number[] }
const { casos, dias } = JSON.parse(readFileSync(join(__dirname, 'promos.casos.json'), 'utf8')) as {
  casos: Caso[]; dias: { nombre: string; promo: Partial<Promo>; fecha: string; semana: number; vale: boolean }[];
};
const promo = (p: Partial<Promo>, i = 0): Promo => ({ id: `p${i}`, nombre: `Promo ${i}`, lleva: 2, paga: 1, descuento: 100, combina: false, variantes: [], categorias: [], desde: null, hasta: null, dias: [], activa: true, ...p });

describe('promociones por cantidad (los mismos casos que la caja)', () => {
  it.each(casos.map((c) => [c.nombre, c] as const))('%s', (_n, c) => {
    const categoria = new Map(c.renglones.map(([id, , , cat]) => [id, cat ?? 'k']));
    const r = aplicarPromos(c.renglones.map(([varianteId, cantidad, precio, , medida]) => ({ varianteId, cantidad, precio, medida })), c.promos.map(promo), (id) => categoria.get(id) ?? null, (c.escalas ?? []).map(([varianteId, unidades, precio]) => ({ varianteId, unidades, precio, nombre: `x${unidades}` })));
    expect(r.porRenglon).toEqual(c.porRenglon);
    if (c.aplicadas) expect(r.promos.map((p) => p.id)).toEqual(c.aplicadas.map((i) => `p${i}`));
    // Lo que dice cada promoción y lo que se descontó en cada renglón es la misma plata.
    expect(Math.round(r.promos.reduce((t, p) => t + p.monto * 100, 0))).toBe(Math.round(c.porRenglon.reduce((t, m) => t + m * 100, 0)));
  });
  it.each(dias.map((d) => [d.nombre, d] as const))('días: %s', (_n, d) => {
    expect(estaVigente(promo(d.promo), d)).toBe(d.vale);
  });
});
