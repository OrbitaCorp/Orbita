import { DURACION_MAXIMA_MS, errorDeVentana, estaVigente, programacionVigente, proximoCambio, type Ventana } from './vigencia';

// Las fechas van como las manda el panel: días en hora de Argentina (UTC-3).
const dia = (d: string) => new Date(`${d}T00:00:00-03:00`);
const AHORA = new Date('2026-12-10T15:00:00-03:00');

const ventana = (id: string, desde: string, hasta: string, o: Partial<Ventana> = {}): Ventana => ({
  id, desde: dia(desde), hasta: dia(hasta), activa: true, createdAt: dia('2026-11-01'), ...o,
});

describe('estaVigente', () => {
  it('el comienzo entra y el final no', () => {
    const navidad = ventana('navidad', '2026-12-08', '2026-12-26');
    expect(estaVigente(navidad, dia('2026-12-08'))).toBe(true);
    expect(estaVigente(navidad, new Date(dia('2026-12-08').getTime() - 1))).toBe(false);
    expect(estaVigente(navidad, new Date(dia('2026-12-26').getTime() - 1))).toBe(true);
    expect(estaVigente(navidad, dia('2026-12-26'))).toBe(false);
  });

  it('apagada no cuenta aunque sea su fecha', () => {
    expect(estaVigente(ventana('x', '2026-12-08', '2026-12-26', { activa: false }), AHORA)).toBe(false);
  });
});

describe('programacionVigente', () => {
  it('sin nada vigente devuelve null', () => {
    expect(programacionVigente([], AHORA)).toBeNull();
    expect(programacionVigente([ventana('reyes', '2027-01-02', '2027-01-07')], AHORA)).toBeNull();
    expect(programacionVigente([ventana('vieja', '2026-10-01', '2026-11-01')], AHORA)).toBeNull();
  });

  it('si se pisan dos, gana la que empezó más tarde', () => {
    const diciembre = ventana('diciembre', '2026-12-01', '2027-01-01');
    const navidad = ventana('navidad', '2026-12-08', '2026-12-26');
    expect(programacionVigente([diciembre, navidad], AHORA)?.id).toBe('navidad');
    expect(programacionVigente([navidad, diciembre], AHORA)?.id).toBe('navidad');
    // Antes y después de la corta, vuelve la larga.
    expect(programacionVigente([diciembre, navidad], dia('2026-12-05'))?.id).toBe('diciembre');
    expect(programacionVigente([diciembre, navidad], dia('2026-12-28'))?.id).toBe('diciembre');
  });

  it('a igual comienzo gana la que se creó última', () => {
    const a = ventana('a', '2026-12-08', '2026-12-26', { createdAt: dia('2026-11-01') });
    const b = ventana('b', '2026-12-08', '2026-12-20', { createdAt: dia('2026-11-15') });
    expect(programacionVigente([a, b], AHORA)?.id).toBe('b');
    expect(programacionVigente([b, a], AHORA)?.id).toBe('b');
  });

  it('una apagada no le gana a una prendida', () => {
    const prendida = ventana('prendida', '2026-12-01', '2027-01-01');
    const apagada = ventana('apagada', '2026-12-08', '2026-12-26', { activa: false });
    expect(programacionVigente([prendida, apagada], AHORA)?.id).toBe('prendida');
  });
});

describe('proximoCambio', () => {
  it('es el borde futuro más cercano: un final o un comienzo', () => {
    const navidad = ventana('navidad', '2026-12-08', '2026-12-26');
    const anioNuevo = ventana('anio-nuevo', '2026-12-20', '2027-01-02');
    expect(proximoCambio([navidad, anioNuevo], AHORA)).toEqual(dia('2026-12-20'));
    expect(proximoCambio([navidad], AHORA)).toEqual(dia('2026-12-26'));
  });

  it('ignora lo apagado y lo que ya pasó', () => {
    expect(proximoCambio([ventana('vieja', '2026-10-01', '2026-11-01')], AHORA)).toBeNull();
    expect(proximoCambio([ventana('off', '2026-12-20', '2026-12-26', { activa: false })], AHORA)).toBeNull();
    expect(proximoCambio([], AHORA)).toBeNull();
  });
});

describe('errorDeVentana', () => {
  it('acepta una ventana futura normal', () => {
    expect(errorDeVentana(dia('2026-12-08'), dia('2026-12-26'), AHORA)).toBeNull();
    // Ya empezó pero no terminó: se puede crear igual, arranca en el momento.
    expect(errorDeVentana(dia('2026-12-01'), dia('2026-12-26'), AHORA)).toBeNull();
  });

  it('rechaza fechas inválidas, al revés, de más de un año o que ya pasaron', () => {
    expect(errorDeVentana(new Date('nada'), dia('2026-12-26'), AHORA)).toMatch(/no son válidas/);
    expect(errorDeVentana(dia('2026-12-26'), dia('2026-12-08'), AHORA)).toMatch(/posterior/);
    expect(errorDeVentana(dia('2026-12-26'), dia('2026-12-26'), AHORA)).toMatch(/posterior/);
    expect(errorDeVentana(dia('2026-12-08'), new Date(dia('2026-12-08').getTime() + DURACION_MAXIMA_MS + 1), AHORA)).toMatch(/más de un año/);
    expect(errorDeVentana(dia('2026-11-01'), dia('2026-11-30'), AHORA)).toMatch(/ya pasó/);
  });
});
