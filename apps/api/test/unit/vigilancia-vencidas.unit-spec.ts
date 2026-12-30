// «Suscripción vencida» (src/notificaciones-app/vigilancia/vencidas.ts): qué dice y a qué hora sale. Que salga una sola vez está en
// vigilancia.unit-spec.ts.
import { textoDelAviso } from '../../src/notificaciones-app/avisos-del-equipo';
import { avisoDeVencida, avisoDeVencidas, claveDeLaVencida, esHoraDeLasVencidas, type SuscripcionVencida } from '../../src/notificaciones-app/vigilancia/vencidas';
import { avisoDePago } from '../../src/subscriptions/avisos-al-telefono';

const LUNA = { id: 'b1', name: 'Tienda Luna' };
// Venció el domingo 27/12/2026 a las 15 de Argentina: la marca la medianoche del lunes.
const VENCIO = new Date('2026-12-27T18:00:00Z');
const LUNES_A_LAS_9 = new Date('2026-12-28T12:00:00Z');
const DIA = 86_400_000;
const vencida = (over: Partial<SuscripcionVencida> = {}): SuscripcionVencida => ({ id: 's1', origin: 'COMP', esPrueba: true, gracePeriodDays: 7, currentPeriodEnd: VENCIO, business: LUNA, ...over });

describe('una', () => {
  const cuerpo = (over: Partial<SuscripcionVencida>, dias = 0) => avisoDeVencida(vencida(over), new Date(LUNES_A_LAS_9.getTime() + dias * DIA)).cuerpo;

  it('dice de quién es, qué se le terminó y cuánto tiempo tiene, y abre su ficha', () => {
    expect(avisoDeVencida(vencida(), LUNES_A_LAS_9)).toEqual({
      evento: 'suscripcion_vencida',
      titulo: 'Suscripción vencida: Tienda Luna',
      cuerpo: 'Terminó la prueba gratis. Tiene 7 días para elegir un plan antes de que se suspenda.',
      negocioId: 'b1',
      asunto: 'pago:b1',
      unaVez: 'vencida:s1:2026-12-27T18:00:00.000Z',
    });
    expect(cuerpo({ esPrueba: false })).toBe('Terminó la cortesía. Tiene 7 días para elegir un plan antes de que se suspenda.');
    expect(cuerpo({ origin: 'PAID', esPrueba: false })).toBe('No registró el pago del nuevo período. Tiene 7 días para hacerlo antes de que se suspenda.');
    // Una prueba que ya pagó alguna vez no deja de ser un plan pago (Subscription.esPrueba queda en true).
    expect(cuerpo({ origin: 'PAID', esPrueba: true })).toMatch(/^No registró el pago/);
  });

  it('cuenta los días que quedan, hasta el último', () => {
    expect(cuerpo({}, 3)).toContain('Tiene 4 días para');
    expect(cuerpo({}, 6)).toContain('Tiene 1 día para');
    expect(cuerpo({ gracePeriodDays: 4 }, 1)).toContain('Tiene 3 días para');
    // Se cumplió la gracia y la medianoche todavía no pasó.
    for (const dias of [7, 9]) expect(cuerpo({}, dias)).toBe('Terminó la prueba gratis. Se suspende hoy a la medianoche si no paga.');
  });

  it('es una por período, y el pago que llega después la reemplaza en el teléfono', () => {
    const otroPeriodo = vencida({ currentPeriodEnd: new Date(VENCIO.getTime() + 30 * DIA) });
    expect(claveDeLaVencida(otroPeriodo)).not.toBe(claveDeLaVencida(vencida()));
    expect(avisoDeVencida(vencida(), LUNES_A_LAS_9).unaVez).toBe(avisoDeVencida(vencida(), new Date(LUNES_A_LAS_9.getTime() + 2 * DIA)).unaVez);
    expect(avisoDeVencida(vencida(), LUNES_A_LAS_9).asunto).toBe(avisoDePago(LUNA, { pagoId: '9', monto: 1, plan: 'mensual' }).asunto);
  });
});

describe('varias juntas', () => {
  const varias = (cuantas: number, nombre = (n: number) => `Tienda ${n}`) =>
    avisoDeVencidas(Array.from({ length: cuantas }, (_, i) => vencida({ id: `s${i + 1}`, business: { id: `b${i + 1}`, name: nombre(i + 1) } })));

  it('dice cuántas son y los nombres', () => {
    expect(varias(4)).toEqual({
      evento: 'suscripcion_vencida',
      titulo: '4 suscripciones vencidas',
      cuerpo: 'Tienda 1, Tienda 2, Tienda 3 y Tienda 4. Todavía pueden pagar antes de que se suspendan.',
      unaVez: 'varias:vencida:s1:2026-12-27T18:00:00.000Z',
    });
    expect(varias(12)).toMatchObject({ titulo: '12 suscripciones vencidas', cuerpo: 'Tienda 1, Tienda 2, Tienda 3, Tienda 4 y 8 más. Todavía pueden pagar antes de que se suspendan.' });
  });

  it('con nombres larguísimos no se corta al final', () => {
    const aviso = varias(150, (n) => `${n} ${'Distribuidora mayorista del litoral '.repeat(4)}`);
    expect(textoDelAviso(aviso).cuerpo).toBe(aviso.cuerpo);
    expect(aviso.cuerpo).toMatch(/… y 146 más\. Todavía pueden pagar antes de que se suspendan\.$/);
  });
});

it.each([
  ['00:05', false], ['08:55', false], ['09:00', true], ['14:30', true], ['21:59', true], ['22:00', false],
])('a las %s: %s', (hora, sale) => {
  expect(esHoraDeLasVencidas(new Date(`2026-12-28T${hora}:00-03:00`))).toBe(sale);
});
