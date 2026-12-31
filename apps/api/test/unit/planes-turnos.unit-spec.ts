import {
  claveTurnos, copiarPrecios, montoDeTurnos, errorDePreciosTurnos, grupoDeRubro, leerClaveTurnos, preciosDelAvanzado, PRECIOS_TURNOS_POR_DEFECTO,
} from '../../src/subscriptions/planes-turnos';
import { leerModulosAlta, moduloDelRubro } from '../../src/onboarding/modulos-alta';

// Los planes de Turnos (planes-turnos.ts) y los interruptores del alta (modulos-alta.ts).
describe('planes de Turnos', () => {
  it('los precios de fábrica pasan sus propias reglas', () => {
    expect(errorDePreciosTurnos(PRECIOS_TURNOS_POR_DEFECTO, 15)).toBeNull();
  });

  it('cada plan tiene que costar más que el anterior, en cada grupo', () => {
    const p = copiarPrecios(PRECIOS_TURNOS_POR_DEFECTO);
    p.profesionales.equipo = p.profesionales.independiente;
    expect(errorDePreciosTurnos(p, 15)).toMatch(/Profesionales: Equipo tiene que costar más/);
    const q = copiarPrecios(PRECIOS_TURNOS_POR_DEFECTO);
    q.belleza.centro = 1000;
    expect(errorDePreciosTurnos(q, 15)).toMatch(/Belleza: Centro/);
  });

  it('el Avanzado se suma al plan (menos en Independiente que en Equipo), y en Centro ya viene', () => {
    const { belleza } = PRECIOS_TURNOS_POR_DEFECTO;
    const avanzado = preciosDelAvanzado(PRECIOS_TURNOS_POR_DEFECTO);
    expect(montoDeTurnos(belleza, avanzado, 'independiente', true)).toBe(17900);
    expect(montoDeTurnos(belleza, avanzado, 'equipo', true)).toBe(31900);
    expect(montoDeTurnos(belleza, avanzado, 'centro', true)).toBe(39900);
    expect(montoDeTurnos(belleza, avanzado, 'independiente', false)).toBe(12900);
  });

  it('Equipo con Avanzado no puede salir más que Centro', () => {
    const p = { ...copiarPrecios(PRECIOS_TURNOS_POR_DEFECTO), avanzado: 15000 };
    expect(errorDePreciosTurnos(p, 15)).toMatch(/Belleza: Equipo con Avanzado/);
    expect(errorDePreciosTurnos({ ...p, avanzado: 0 }, 15)).toMatch(/mayor a cero/);
    expect(errorDePreciosTurnos({ ...copiarPrecios(PRECIOS_TURNOS_POR_DEFECTO), avanzadoIndependiente: 0 }, 15)).toMatch(/mayor a cero/);
  });

  it('ninguno por debajo del mínimo de Mercado Pago', () => {
    const p = copiarPrecios(PRECIOS_TURNOS_POR_DEFECTO);
    p.bienestar.independiente = 10;
    expect(errorDePreciosTurnos(p, 15)).toMatch(/menos de \$15/);
  });

  it('la clave de plan_prices va y vuelve, y no confunde las de Tienda', () => {
    expect(leerClaveTurnos(claveTurnos('belleza', 'equipo'))).toEqual({ grupo: 'belleza', plan: 'equipo' });
    expect(leerClaveTurnos('mensualAvanzado')).toBeNull();
    expect(leerClaveTurnos('turnos.avanzado')).toBeNull();
    expect(leerClaveTurnos('turnos.avanzado.independiente')).toBeNull();
    expect(leerClaveTurnos('turnos.belleza.premium')).toBeNull();
  });

  it('cada rubro cae en su grupo', () => {
    expect(grupoDeRubro('psico')).toBe('profesionales');
    expect(grupoDeRubro('clinica')).toBe('profesionales');
    expect(grupoDeRubro('clases')).toBe('bienestar');
    expect(grupoDeRubro('barberia')).toBe('belleza');
    expect(grupoDeRubro(undefined)).toBe('belleza');
  });
});

describe('módulos abiertos en el alta', () => {
  const prismaCon = (filas: { modulo: string; activo: boolean }[]) => ({ altaModulo: { findMany: jest.fn().mockResolvedValue(filas) } }) as any;

  it('sin filas: solo Tienda', async () => {
    await expect(leerModulosAlta(prismaCon([]))).resolves.toEqual({ tienda: true, turnos: false, alquileres: false, gimnasio: false, traslados: true, pos: false });
  });

  it('lo prendido en el superadmin manda, salvo un módulo sin alta real', async () => {
    const r = await leerModulosAlta(prismaCon([{ modulo: 'turnos', activo: true }, { modulo: 'tienda', activo: false }, { modulo: 'gimnasio', activo: true }, { modulo: 'traslados', activo: true }]));
    expect(r).toEqual({ tienda: false, turnos: true, alquileres: false, gimnasio: false, traslados: true, pos: false });
  });

  it('el alta de Turnos crea Turnos, la de Traslados (turismo) Traslados y la del punto de venta, un punto de venta; cualquier otra, una tienda', () => {
    expect(moduloDelRubro('turnos')).toBe('turnos');
    expect(moduloDelRubro('turismo')).toBe('traslados');
    expect(moduloDelRubro('tienda')).toBe('tienda');
    expect(moduloDelRubro('pos')).toBe('pos');
    expect(moduloDelRubro(undefined)).toBe('tienda');
  });
});
