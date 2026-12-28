import {
  alRetomar, aplicarCobertura, cobertura, conPago, contarUsos, cuenta, leerMembresias, leerPlan, marcaDe, MEMBRESIAS_DE_FABRICA, mesDe, situacionDe, sumarMeses, usoDelMes,
  type Marca, type PlanMembresia, type Vigencia,
} from '../../src/reservas/dominio/membresias-turnos';

// Membresías por mes de Turnos: las cuentas (dominio/membresias-turnos.ts).
const plan = (x: Partial<PlanMembresia> = {}): PlanMembresia => ({
  id: 'p', nombre: 'Clásica', precio: 20000, incluye: [{ id: 'r1', servicios: ['corte'], cantidad: 2 }], dias: null, desde: null, hasta: null, recursos: null,
  seJuntan: false, descuento: 0, beneficios: '', activo: true, ...x,
});
const viva = (x: Partial<Vigencia> = {}): Vigencia => ({ estado: 'ACTIVA', desde: '2026-12-12', meses: 1, hasta: '2027-01-11', tanda: 0, ...x });
const marca = (periodo: string, renglon = 'r1'): Marca => ({ id: 'm', periodo, renglon, precioLista: 9000, senaLista: 0 });
const t = (fecha: string, x: { minutos?: number; servicioId?: string | null; recursoId?: string } = {}) => ({ fecha, minutos: 600, servicioId: 'corte', recursoId: 'ana', ...x });

describe('leer lo guardado', () => {
  it('sin nada, de fábrica', () => expect(leerMembresias(undefined)).toEqual(MEMBRESIAS_DE_FABRICA));
  it('un plan sin nombre o que no da nada no es un plan', () => {
    expect(leerPlan({ id: 'a', nombre: ' ', incluye: [{ id: 'r', servicios: [], cantidad: 1 }] })).toBeNull();
    expect(leerPlan({ id: 'a', nombre: 'Nada', incluye: [] })).toBeNull();
    expect(leerPlan({ id: 'a', nombre: 'Solo descuento', descuento: 20 })).toMatchObject({ descuento: 20, incluye: [] });
  });
  it('todos los días o un horario al revés es lo mismo que sin límite', () => {
    const p = leerPlan({ ...plan(), dias: [0, 1, 2, 3, 4, 5, 6], desde: 900, hasta: 600, recursos: [] });
    expect([p!.dias, p!.desde, p!.hasta, p!.recursos]).toEqual([null, null, null, null]);
  });
});

describe('el tiempo', () => {
  it('el mes corre desde el día que pagó, y fin de mes no se pasa', () => {
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(sumarMeses('2026-01-31', 2)).toBe('2026-03-31');
    expect([mesDe('2026-12-12', '2027-01-11'), mesDe('2026-12-12', '2027-01-12'), mesDe('2026-01-31', '2026-02-28'), mesDe('2026-12-12', '2028-12-12')]).toEqual([0, 1, 1, 24]);
  });
  it('pagar antes o en los días de gracia sigue de corrido', () => {
    expect(conPago(viva(), { fecha: '2027-01-05', meses: 1, cambiaDePlan: false }, 3)).toEqual({ desde: '2026-12-12', meses: 2, hasta: '2027-02-11', tanda: 0, cubreDesde: '2027-01-12' });
    expect(conPago(viva(), { fecha: '2027-01-14', meses: 1, cambiaDePlan: false }, 3).hasta).toBe('2027-02-11');
  });
  it('vencida o con otro plan arranca el día que paga', () => {
    expect(conPago(viva(), { fecha: '2027-01-15', meses: 3, cambiaDePlan: false }, 3)).toEqual({ desde: '2027-01-15', meses: 3, hasta: '2027-04-14', tanda: 1, cubreDesde: '2027-01-15' });
    expect(conPago(viva(), { fecha: '2026-12-20', meses: 1, cambiaDePlan: true }, 3)).toMatchObject({ desde: '2026-12-20', tanda: 1 });
    expect(conPago(viva({ desde: null, hasta: null, meses: 0 }), { fecha: '2026-12-20', meses: 1, cambiaDePlan: false }, 3)).toMatchObject({ desde: '2026-12-20', tanda: 0 });
  });
  it('la situación', () => {
    const c = { gracia: 3, avisoDias: 3 };
    expect(['2026-12-20', '2027-01-08', '2027-01-11', '2027-01-12', '2027-01-14', '2027-01-15'].map((h) => situacionDe(viva(), h, c)))
      .toEqual(['AL_DIA', 'POR_VENCER', 'POR_VENCER', 'EN_GRACIA', 'EN_GRACIA', 'VENCIDA']);
    expect(situacionDe(viva({ hasta: null }), '2027-01-01', c)).toBe('SIN_PAGAR');
    expect(situacionDe(viva({ estado: 'PAUSADA' }), '2030-01-01', c)).toBe('PAUSADA');
  });
  it('al retomarla se corre lo que estuvo parada', () => expect(alRetomar({ desde: '2026-12-12', hasta: '2027-01-11' }, '2026-12-20', '2026-12-30')).toEqual({ desde: '2026-12-22', hasta: '2027-01-21' }));
});

describe('lo que cubre', () => {
  it('cubre hasta gastar las del mes, y al mes siguiente arranca de nuevo', () => {
    const m = viva({ meses: 2, hasta: '2027-02-11' });
    expect(cobertura(m, plan(), t('2026-12-15'), contarUsos([]), 0)).toEqual({ tipo: 'incluido', renglon: 'r1', periodo: '0.0', quedan: 1 });
    const dos = contarUsos([marca('0.0'), marca('0.0')]);
    expect(cobertura(m, plan(), t('2026-12-28'), dos, 0)).toBeNull();
    expect(cobertura(m, plan(), t('2027-01-12'), dos, 0)).toMatchObject({ periodo: '0.1', quedan: 1 });
  });
  it('fuera de lo pago no, salvo los días de gracia', () => {
    expect(cobertura(viva(), plan(), t('2027-01-13'), contarUsos([]), 0)).toBeNull();
    expect(cobertura(viva(), plan(), t('2027-01-13'), contarUsos([]), 3)).toMatchObject({ tipo: 'incluido' });
    expect(cobertura(viva({ hasta: null, desde: null }), plan(), t('2027-01-13'), contarUsos([]), 3)).toBeNull();
    expect(cobertura(viva({ estado: 'PAUSADA' }), plan(), t('2026-12-15'), contarUsos([]), 3)).toBeNull();
  });
  it('respeta el día, la hora y con quién', () => {
    const p = plan({ dias: [1, 2, 3], desde: 540, hasta: 780, recursos: ['ana'] });
    // El 14/12/2026 es lunes y el 18, viernes.
    expect(cobertura(viva(), p, t('2026-12-14'), contarUsos([]), 0)).toMatchObject({ tipo: 'incluido' });
    for (const x of [t('2026-12-18'), t('2026-12-14', { minutos: 780 }), t('2026-12-14', { recursoId: 'leo' })]) expect(cobertura(viva(), p, x, contarUsos([]), 0)).toBeNull();
  });
  it('sin límite nunca se acaba, y lo que no incluye lleva el descuento', () => {
    const p = plan({ incluye: [{ id: 'r1', servicios: ['corte'], cantidad: 0 }], descuento: 20 });
    expect(cobertura(viva(), p, t('2026-12-15'), contarUsos(Array(50).fill(marca('0.0'))), 0)).toMatchObject({ tipo: 'incluido', quedan: null });
    expect(cobertura(viva(), p, t('2026-12-15', { servicioId: 'barba' }), contarUsos([]), 0)).toEqual({ tipo: 'descuento', pct: 20 });
  });
  it('gasta primero el renglón más justo', () => {
    const p = plan({ incluye: [{ id: 'libre', servicios: [], cantidad: 1 }, { id: 'cortes', servicios: ['corte'], cantidad: 1 }] });
    expect(cobertura(viva(), p, t('2026-12-15'), contarUsos([]), 0)).toMatchObject({ renglon: 'cortes' });
    expect(cobertura(viva(), p, t('2026-12-15'), contarUsos([marca('0.0', 'cortes')]), 0)).toMatchObject({ renglon: 'libre' });
  });
  it('si se juntan, pasa al mes siguiente lo que sobró, pero no más de un mes', () => {
    const p = plan({ seJuntan: true });
    const r = p.incluye[0];
    expect(cuenta(p, r, 0, 1, contarUsos([marca('0.0')]))).toEqual({ total: 3, usados: 0, quedan: 3 });
    expect(cuenta(p, r, 0, 6, contarUsos([])).total).toBe(4);
    expect(cuenta(plan(), r, 0, 1, contarUsos([])).total).toBe(2);
  });
});

describe('el precio y la marca', () => {
  it('incluido sale 0 y guarda lo que valía', () => {
    const a = aplicarCobertura({ tipo: 'incluido', renglon: 'r1', periodo: '0.0', quedan: 1 }, 'm', { precio: 9000, sena: 2000 }, 'lista');
    expect(a).toEqual({ precio: 0, sena: 0, marca: { id: 'm', periodo: '0.0', renglon: 'r1', precioLista: 9000, senaLista: 2000, comision: 9000 } });
    expect(marcaDe({ membresia: a.marca })).toEqual(a.marca);
    expect(marcaDe({ membresia: { id: 'm' } })).toBeNull();
  });
  it('con descuento baja el precio y la seña en proporción', () => expect(aplicarCobertura({ tipo: 'descuento', pct: 20 }, 'm', { precio: 10000, sena: 5000 }, 'lista')).toMatchObject({ precio: 8000, sena: 4000 }));
});

describe('cómo viene el mes', () => {
  it('dice cuántas usó y hasta cuándo; en pausa queda como estaba', () => {
    const usos = contarUsos([marca('0.0')]);
    expect(usoDelMes(viva(), plan(), usos, '2026-12-20', 0)).toEqual({ hasta: '2027-01-11', renglones: [{ renglon: 'r1', servicios: ['corte'], total: 2, usados: 1, quedan: 1 }] });
    expect(usoDelMes(viva(), plan(), usos, '2027-03-01', 0)).toBeNull();
    expect(usoDelMes({ ...viva({ estado: 'PAUSADA' }), pausadaEl: '2026-12-20' }, plan(), usos, '2027-03-01', 0)).toMatchObject({ hasta: '2027-01-11' });
  });
});
