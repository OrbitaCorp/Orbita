import { minutosAbiertos, seMidePorTiempo } from './ocupacion';
import { instante } from './tiempo';

// Lunes a viernes de 9 a 13 y de 16 a 20 (8 horas); sábados de 9 a 13.
const PARTIDO: [number, number][] = [[540, 780], [960, 1200]];
const HORARIO = { '1': PARTIDO, '2': PARTIDO, '3': PARTIDO, '4': PARTIDO, '5': PARTIDO, '6': [[540, 780]] as [number, number][] };
const bloqueo = (fecha: string, desde = 0, hasta = 1440) => ({ inicio: instante(fecha, desde), fin: instante(fecha, hasta) });

// El 30/11/2026 es lunes.
describe('minutosAbiertos', () => {
  it('un día y una semana, sin contar el corte del mediodía ni el domingo', () => {
    expect(minutosAbiertos(HORARIO, '2026-11-30', '2026-11-30', [])).toBe(480);
    expect(minutosAbiertos(HORARIO, '2026-12-06', '2026-12-06', [])).toBe(0);
    expect(minutosAbiertos(HORARIO, '2026-11-30', '2026-12-06', [])).toBe(5 * 480 + 240);
  });

  it('descuenta un feriado entero, un rato y unas vacaciones de varios días', () => {
    expect(minutosAbiertos(HORARIO, '2026-12-01', '2026-12-01', [bloqueo('2026-12-01')])).toBe(0);
    expect(minutosAbiertos(HORARIO, '2026-12-01', '2026-12-01', [bloqueo('2026-12-01', 600, 660)])).toBe(420);
    const vacaciones = { inicio: instante('2026-12-02', 0), fin: instante('2026-12-04', 1440) };
    expect(minutosAbiertos(HORARIO, '2026-11-30', '2026-12-06', [vacaciones])).toBe(2 * 480 + 240);
  });

  it('dos bloqueos que se pisan, o que caen en el corte, no descuentan de más', () => {
    expect(minutosAbiertos(HORARIO, '2026-12-01', '2026-12-01', [bloqueo('2026-12-01', 600, 700), bloqueo('2026-12-01', 660, 720)])).toBe(360);
    expect(minutosAbiertos(HORARIO, '2026-12-01', '2026-12-01', [bloqueo('2026-12-01', 780, 960)])).toBe(480);
  });

  it('sin horario, nada', () => {
    expect(minutosAbiertos(null, '2026-11-30', '2026-12-06', [])).toBe(0);
  });
});

it('por tiempo se miden las agendas, las canchas y los salones; no las clases ni los alojamientos', () => {
  expect(['PROFESIONAL', 'ESPACIO', 'CANCHA', 'SALON', 'CLASE', 'ALOJAMIENTO'].filter(seMidePorTiempo)).toEqual(['PROFESIONAL', 'ESPACIO', 'CANCHA', 'SALON']);
});
