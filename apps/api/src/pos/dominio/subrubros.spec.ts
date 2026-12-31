import { CLAVES_SUBRUBROS, MODULOS_POS, SUBRUBROS_POS, esSubrubroPos, modulosDe } from './subrubros';

describe('subrubros del POS', () => {
  it('son 13 y ninguna función queda sin subrubro', () => {
    expect(CLAVES_SUBRUBROS).toHaveLength(13);
    const usadas = new Set(Object.values(SUBRUBROS_POS).flat());
    expect(MODULOS_POS.filter((m) => !usadas.has(m))).toEqual([]);
  });

  it('quien elige varios recibe la suma, sin repetir', () => {
    expect(modulosDe(['kiosco', 'verduleria'])).toEqual(['peso', 'fiado', 'promos', 'venc', 'merma', 'precios', 'prov']);
    expect(modulosDe(['kiosco', 'almacen']).filter((m) => m === 'fiado')).toHaveLength(1);
  });

  it('lo que no es un subrubro no cuenta', () => {
    expect(modulosDe(['indumentaria', 'toString'])).toEqual([]);
    expect(['constructor', '', null, 3].some(esSubrubroPos)).toBe(false);
  });
});
