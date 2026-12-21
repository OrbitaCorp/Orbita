import { BadRequestException } from '@nestjs/common';
import {
  noEntraEn, planQueAlcanza, planVigenteDeTurnos, tieneAvanzadoDeTurnos, verificarAgendaNueva, verificarCuentaNueva, verificarEquipoNuevo,
} from '../../src/subscriptions/limites-turnos';

// Lo que deja hacer cada plan de Turnos (src/subscriptions/limites-turnos.ts).
function prismaCon(o: { industry?: string; sub?: Record<string, unknown> | null; profesionales?: number; espacios?: number; cuentas?: number }) {
  const porTipo = [
    ...(o.profesionales ? [{ tipo: 'PROFESIONAL', _count: { _all: o.profesionales } }] : []),
    ...(o.espacios ? [{ tipo: 'ESPACIO', _count: { _all: o.espacios } }] : []),
  ];
  return {
    business: { findUnique: jest.fn().mockResolvedValue({ industry: o.industry ?? 'turnos' }) },
    subscription: { findUnique: jest.fn().mockResolvedValue(o.sub === undefined ? { origin: 'PAID', turnosPlan: 'equipo' } : o.sub) },
    reservaRecurso: { groupBy: jest.fn().mockResolvedValue(porTipo) },
    member: { count: jest.fn().mockResolvedValue(o.cuentas ?? 0) },
  } as any;
}

describe('plan que rige', () => {
  it('una tienda no tiene plan de Turnos (y no se lee su suscripción)', async () => {
    const prisma = prismaCon({ industry: 'tienda' });
    await expect(planVigenteDeTurnos(prisma, 'b1')).resolves.toBeNull();
    expect(prisma.subscription.findUnique).not.toHaveBeenCalled();
  });

  it('la prueba y las cortesías son Centro; pagando, el elegido; sin elegir, Independiente', async () => {
    await expect(planVigenteDeTurnos(prismaCon({ sub: { origin: 'COMP', turnosPlan: 'independiente' } }), 'b1')).resolves.toBe('centro');
    await expect(planVigenteDeTurnos(prismaCon({ sub: null }), 'b1')).resolves.toBe('centro');
    await expect(planVigenteDeTurnos(prismaCon({}), 'b1')).resolves.toBe('equipo');
    await expect(planVigenteDeTurnos(prismaCon({ sub: { origin: 'PAID', turnosPlan: null } }), 'b1')).resolves.toBe('independiente');
  });
});

describe('Avanzado', () => {
  const con = (sub: Record<string, unknown> | null, industry = 'turnos') => tieneAvanzadoDeTurnos(prismaCon({ sub, industry }), 'b1');

  it('no depende del tamaño: quien atiende solo lo tiene si lo contrató', async () => {
    await expect(con({ origin: 'PAID', turnosPlan: 'independiente', turnosAvanzado: true })).resolves.toBe(true);
    await expect(con({ origin: 'PAID', turnosPlan: 'independiente', turnosAvanzado: false })).resolves.toBe(false);
    await expect(con({ origin: 'PAID', turnosPlan: 'equipo', turnosAvanzado: false })).resolves.toBe(false);
  });

  it('Centro lo trae y en la prueba está todo', async () => {
    await expect(con({ origin: 'PAID', turnosPlan: 'centro', turnosAvanzado: false })).resolves.toBe(true);
    await expect(con({ origin: 'COMP', turnosPlan: 'independiente', turnosAvanzado: false })).resolves.toBe(true);
  });

  it('una tienda no tiene el de Turnos', async () => {
    await expect(con({ origin: 'PAID', turnosAvanzado: true }, 'tienda')).resolves.toBe(false);
  });
});

describe('agendas', () => {
  it('Equipo deja la quinta y no la sexta', async () => {
    await expect(verificarAgendaNueva(prismaCon({ profesionales: 4 }), 'b1', 'PROFESIONAL')).resolves.toBeUndefined();
    await expect(verificarAgendaNueva(prismaCon({ profesionales: 5 }), 'b1', 'PROFESIONAL')).rejects.toThrow(/hasta 5 agendas.*pasá a Centro/);
  });

  it('con profesionales, las cabinas no cuentan; sin profesionales, los espacios sí', async () => {
    await expect(verificarAgendaNueva(prismaCon({ profesionales: 5, espacios: 9 }), 'b1', 'ESPACIO')).resolves.toBeUndefined();
    await expect(verificarAgendaNueva(prismaCon({ espacios: 5 }), 'b1', 'ESPACIO')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('una clase u otro tipo no es una agenda de Turnos', async () => {
    const prisma = prismaCon({ profesionales: 50 });
    await expect(verificarAgendaNueva(prisma, 'b1', 'CLASE')).resolves.toBeUndefined();
    expect(prisma.business.findUnique).not.toHaveBeenCalled();
  });

  it('en la prueba entran 15', async () => {
    const prueba = { origin: 'COMP', turnosPlan: 'independiente' };
    await expect(verificarAgendaNueva(prismaCon({ sub: prueba, profesionales: 14 }), 'b1', 'PROFESIONAL')).resolves.toBeUndefined();
    await expect(verificarAgendaNueva(prismaCon({ sub: prueba, profesionales: 15 }), 'b1', 'PROFESIONAL')).rejects.toThrow(/Centro incluye hasta 15.*Escribinos/);
  });
});

describe('cuentas del equipo', () => {
  it('Independiente no tiene; Equipo, hasta 5', async () => {
    await expect(verificarCuentaNueva(prismaCon({ sub: { origin: 'PAID', turnosPlan: 'independiente' } }), 'b1')).rejects.toThrow(/no incluye cuentas del equipo.*Equipo/);
    await expect(verificarCuentaNueva(prismaCon({ cuentas: 4 }), 'b1')).resolves.toBeUndefined();
    await expect(verificarCuentaNueva(prismaCon({ cuentas: 5 }), 'b1')).rejects.toThrow(/hasta 5 cuentas/);
  });

  it('en una tienda no hay tope', async () => {
    await expect(verificarCuentaNueva(prismaCon({ industry: 'tienda', cuentas: 40 }), 'b1')).resolves.toBeUndefined();
  });
});

describe('lo que ya tiene contra un plan', () => {
  it('dice qué sobra y cuál es el plan más chico donde entra', () => {
    expect(noEntraEn('equipo', { agendas: 5, cuentas: 5 })).toBeNull();
    expect(noEntraEn('independiente', { agendas: 1, cuentas: 1 })).toMatch(/1 cuenta del equipo/);
    expect(planQueAlcanza({ agendas: 3, cuentas: 0 })).toBe('equipo');
    expect(planQueAlcanza({ agendas: 20, cuentas: 0 })).toBeNull();
  });
});

describe('el equipo guardado en la config', () => {
  const datos = (n: number) => ({ turnos: { equipo: { personas: Array.from({ length: n }, (_, i) => ({ id: `p${i}` })), roles: [] } } });
  const solo = { sub: { origin: 'PAID', turnosPlan: 'independiente' } };

  it('Independiente no suma gente, pero edita y saca la que ya tenía', async () => {
    await expect(verificarEquipoNuevo(prismaCon(solo), 'b1', datos(1), datos(2))).rejects.toThrow(/plan Independiente.*no incluye equipo.*Pasá a Equipo/);
    await expect(verificarEquipoNuevo(prismaCon(solo), 'b1', datos(0), datos(1))).resolves.toBeUndefined();
    await expect(verificarEquipoNuevo(prismaCon(solo), 'b1', datos(3), datos(3))).resolves.toBeUndefined();
    await expect(verificarEquipoNuevo(prismaCon(solo), 'b1', datos(3), datos(2))).resolves.toBeUndefined();
  });

  it('la prueba, Equipo y Centro suman; el primer guardado y lo que no es del equipo ni se miran', async () => {
    await expect(verificarEquipoNuevo(prismaCon({ sub: { origin: 'COMP', turnosPlan: 'independiente' } }), 'b1', datos(1), datos(2))).resolves.toBeUndefined();
    await expect(verificarEquipoNuevo(prismaCon({}), 'b1', datos(1), datos(4))).resolves.toBeUndefined();
    const prisma = prismaCon(solo);
    await verificarEquipoNuevo(prisma, 'b1', null, datos(4));
    await verificarEquipoNuevo(prisma, 'b1', datos(1), { turnos: { mensajes: {} } });
    expect(prisma.business.findUnique).not.toHaveBeenCalled();
  });
});
