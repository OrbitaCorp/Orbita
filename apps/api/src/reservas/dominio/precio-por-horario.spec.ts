import {
  ajusteDe, conAjuste, diaLunesCero, precioConReglas, precioPorHora, precioTurnosSeguidos, redondearCien, reglasDePrecio,
} from './precio-por-horario';

// Los mismos casos que apps/web/src/lib/reservas/__tests__/precio.test.ts: el sitio muestra un número y el
// servidor tiene que cobrar ese mismo número. Los días van como los guarda el panel: 0 = lunes.

describe('reservas · precio por horario (canchas)', () => {
  const reglas = [
    { dias: [0, 1, 2, 3], desde: 9 * 60, hasta: 12 * 60, ajuste: -15 },
    { dias: [], desde: 19 * 60, hasta: 22 * 60, ajuste: 20 },
  ];

  it('aplica la franja que corresponde al día y a la hora de inicio', () => {
    expect(ajusteDe(0, 10 * 60, reglas)).toBe(-15);
    expect(ajusteDe(5, 10 * 60, reglas)).toBe(0); // sábado: la primera regla no aplica
    expect(ajusteDe(5, 20 * 60, reglas)).toBe(20); // la segunda vale todos los días
    expect(ajusteDe(5, 22 * 60, reglas)).toBe(0); // el final no entra
  });

  it('cobra por hora con la duración y el ajuste', () => {
    expect(precioPorHora(45000, 60, 5, 20 * 60, reglas)).toEqual({ base: 45000, ajuste: 20, final: 54000 });
    expect(precioPorHora(45000, 90, 5, 16 * 60, reglas)).toEqual({ base: 67500, ajuste: 0, final: 67500 });
    expect(precioPorHora(36000, 60, 0, 10 * 60, reglas).final).toBe(30600);
  });

  it('redondea el ajuste sin errores de coma flotante', () => {
    const pico = [{ dias: [], desde: 19 * 60, hasta: 22 * 60, ajuste: 15 }];
    expect(precioPorHora(45000, 60, 5, 19 * 60, pico).final).toBe(51800);
    expect(conAjuste(45000, 15)).toBe(51750);
    expect(conAjuste(52000, -15)).toBe(44200);
    expect(redondearCien(12349)).toBe(12300);
  });

  it('cobra cada turno seguido con el ajuste de su propia franja', () => {
    const iguales = precioTurnosSeguidos(45000, 60, 2, 0, 9 * 60, reglas);
    expect(iguales.tramos).toEqual([{ inicio: 9 * 60, fin: 11 * 60, ajuste: -15, base: 90000, final: 76500 }]);
    expect(iguales.final).toBe(precioPorHora(45000, 120, 0, 9 * 60, reglas).final);
    const cruza = precioTurnosSeguidos(45000, 60, 2, 0, 11 * 60, reglas);
    expect(cruza.tramos.map((t) => [t.inicio, t.fin, t.ajuste, t.final])).toEqual([[660, 720, -15, 38300], [720, 780, 0, 45000]]);
    expect(cruza.final).toBe(83300);
    expect(cruza.base).toBe(90000);
    expect(precioTurnosSeguidos(45000, 60, 3, 5, 21 * 60, reglas).final).toBe(54000 + 90000);
    expect(precioTurnosSeguidos(40000, 90, 2, 5, 17 * 60 + 30, reglas).tramos.map((t) => [t.inicio, t.ajuste])).toEqual([[1050, 0], [1140, 20]]);
    expect(precioTurnosSeguidos(45000, 60, 0, 0, 600, reglas)).toEqual({ base: 0, final: 0, tramos: [] });
  });

  it('el día del motor (0 = domingo) pasa al del panel (0 = lunes)', () => {
    expect(diaLunesCero(0)).toBe(6); // domingo
    expect(diaLunesCero(1)).toBe(0); // lunes
    expect(diaLunesCero(6)).toBe(5); // sábado
  });

  it('precioConReglas: sin reglas, null (el motor cobra como siempre)', () => {
    expect(precioConReglas(8000, 60, 2, '2026-11-10', 600, [])).toBeNull();
  });

  it('precioConReglas: el día de la fecha en Argentina, la tarifa por hora derivada del precio del turno', () => {
    // El martes 10/11/2026 es el 1 del panel. −20 % de 10 a 12 los martes.
    const martes = [{ dias: [1], desde: 600, hasta: 720, ajuste: -20 }];
    expect(precioConReglas(8000, 60, 1, '2026-11-10', 600, martes)).toBe(6400);
    expect(precioConReglas(8000, 60, 2, '2026-11-10', 660, martes)).toBe(6400 + 8000);
    // El miércoles no aplica.
    expect(precioConReglas(8000, 60, 1, '2026-11-11', 600, martes)).toBe(8000);
  });

  it('precioConReglas: con una regla que no aplica da lo mismo que precio × turnos, también con turnos de 90', () => {
    const nunca = [{ dias: [6], desde: 0, hasta: 60, ajuste: 50 }];
    for (const turnos of [1, 2, 3]) expect(precioConReglas(56300, 90, turnos, '2026-11-10', 600, nunca)).toBe(56300 * turnos);
    for (const turnos of [1, 2, 3, 4]) expect(precioConReglas(40000, 60, turnos, '2026-11-10', 600, nunca)).toBe(40000 * turnos);
  });

  it('reglasDePrecio lee con cuidado: lo mal formado se descarta, y hasta 50 reglas', () => {
    expect(reglasDePrecio({ reglasPrecio: [{ dias: [0, 1], desde: 540, hasta: 720, ajuste: -15 }] })).toEqual([{ dias: [0, 1], desde: 540, hasta: 720, ajuste: -15 }]);
    expect(reglasDePrecio({ reglasPrecio: [{ dias: ['lunes'], desde: 540, hasta: 720, ajuste: -15 }, { dias: [], desde: 540, hasta: 720, ajuste: 'mucho' }, { dias: [], desde: 720, hasta: 540, ajuste: 10 }, { dias: [9], desde: 0, hasta: 60, ajuste: 10 }, { dias: [], desde: 0, hasta: 60, ajuste: -150 }] })).toEqual([]);
    expect(reglasDePrecio(null)).toEqual([]);
    expect(reglasDePrecio({ reglasPrecio: 'no' })).toEqual([]);
    expect(reglasDePrecio({ reglasPrecio: Array.from({ length: 60 }, () => ({ dias: [], desde: 0, hasta: 60, ajuste: 10 })) })).toHaveLength(50);
  });
});
