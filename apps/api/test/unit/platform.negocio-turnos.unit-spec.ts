import { BadRequestException, ConflictException } from '@nestjs/common';
import { NegociosTurnosService } from '../../src/platform/negocios-turnos.service';

// Crear un negocio de Turnos desde Superadmin: la entrada de los pilotos, con cortesía hasta la fecha elegida.

const DIA = 86_400_000;

function makePrisma(o: { negocioExistente?: unknown; miembroExistente?: unknown } = {}) {
  const tx = {
    business: { create: jest.fn().mockResolvedValue({ id: 'biz-1', name: 'Barbería Sur', subdomain: 'barberia-sur' }) },
    branch: { create: jest.fn() },
    role: { create: jest.fn(({ data }: { data: { name: string } }) => Promise.resolve({ id: `rol-${data.name}` })) },
    rolePermission: { createMany: jest.fn() },
    member: { create: jest.fn().mockResolvedValue({ id: 'mem-1', email: 'ana@ejemplo.invalid' }) },
    businessConfig: { create: jest.fn() },
    storefrontConfig: { create: jest.fn() },
    notificationConfig: { create: jest.fn() },
    subscription: { create: jest.fn() },
    reservaConfig: { create: jest.fn(), findUnique: jest.fn().mockResolvedValue(null) },
    reservaRecurso: { create: jest.fn() },
    reservaServicio: { createMany: jest.fn() },
    platformAdminLog: { create: jest.fn() },
  };
  return {
    business: { findUnique: jest.fn().mockResolvedValue(o.negocioExistente ?? null) },
    member: { findFirst: jest.fn().mockResolvedValue(o.miembroExistente ?? null) },
    permission: { upsert: jest.fn(), findMany: jest.fn().mockResolvedValue([{ id: 'p1', code: 'reservas.view' }]) },
    // Turnos está cerrado en el alta: esta puerta no lo mira.
    altaModulo: { findMany: jest.fn().mockResolvedValue([{ modulo: 'turnos', activo: false }]) },
    $transaction: jest.fn((cb: (t: unknown) => Promise<unknown>) => cb(tx)),
    _tx: tx,
  };
}

const dto = (cambios: object = {}) => ({
  nombre: 'Barbería Sur', subdominio: 'Barberia-Sur', rubro: 'barberia', plan: 'equipo' as const,
  duenoNombre: 'Ana Ríos', duenoEmail: 'Ana@Ejemplo.invalid', contrasena: 'una-clave-larga-123',
  cortesiaHasta: new Date(Date.now() + 90 * DIA).toISOString(), motivo: ' Piloto ', ...cambios,
});
const crear = (prisma: unknown, d = dto(), equipo?: unknown) => new NegociosTurnosService(prisma as any, equipo as any).crear('admin-1', d);

describe('NegociosTurnosService.crear (unit)', () => {
  it('crea el negocio publicado, con su rubro y sin ocultarlo, aunque el alta de Turnos esté cerrada', async () => {
    const prisma = makePrisma();
    const res = await crear(prisma);
    const negocio = prisma._tx.business.create.mock.calls[0][0].data;
    expect(negocio).toMatchObject({ subdomain: 'barberia-sur', industry: 'turnos', subrubros: ['barberia'], isActive: true, operatesPhysical: true });
    expect(negocio).not.toHaveProperty('hiddenFromSearch');
    expect(res).toMatchObject({ business: { id: 'biz-1' }, owner: { email: 'ana@ejemplo.invalid', cuentaExistente: false } });
  });

  it('deja la cortesía hasta la fecha elegida, con el plan que se le ofrece al terminar, y queda registrado', async () => {
    const prisma = makePrisma();
    const d = dto();
    await crear(prisma, d);
    const sub = prisma._tx.subscription.create.mock.calls[0][0].data;
    expect(sub).toMatchObject({ businessId: 'biz-1', origin: 'COMP', status: 'ACTIVE', turnosPlan: 'equipo', grantedBy: 'admin-1', grantReason: 'Piloto' });
    expect(sub.currentPeriodEnd.toISOString()).toBe(d.cortesiaHasta);
    expect(sub).not.toHaveProperty('esPrueba');
    const log = prisma._tx.platformAdminLog.create.mock.calls[0][0].data;
    expect(log).toMatchObject({ adminId: 'admin-1', action: 'create_turnos_business', targetId: 'biz-1' });
    expect(JSON.stringify(log)).not.toContain('una-clave-larga-123');
  });

  it('nace con la agenda del dueño, el horario y los servicios del rubro', async () => {
    const prisma = makePrisma();
    await crear(prisma);
    expect(prisma._tx.reservaConfig.create.mock.calls[0][0].data).toMatchObject({ businessId: 'biz-1', modulo: 'TURNOS', activo: true });
    expect(prisma._tx.reservaRecurso.create.mock.calls[0][0].data).toMatchObject({ tipo: 'PROFESIONAL', nombre: 'Ana Ríos', memberId: 'mem-1' });
    expect(prisma._tx.reservaServicio.createMany.mock.calls[0][0].data.length).toBeGreaterThan(2);
  });

  it('en un rubro por sala, la primera agenda es un espacio', async () => {
    const prisma = makePrisma();
    await crear(prisma, dto({ rubro: 'estetica' }));
    const agenda = prisma._tx.reservaRecurso.create.mock.calls[0][0].data;
    expect(agenda).toMatchObject({ tipo: 'ESPACIO', nombre: 'Cabina 1' });
    expect(agenda).not.toHaveProperty('memberId');
  });

  it('a quien ya tiene cuenta le suma el espacio con su contraseña de siempre', async () => {
    const prisma = makePrisma({ miembroExistente: { id: 'm', passwordHash: 'hash-de-siempre' } });
    const res = await crear(prisma);
    expect(prisma._tx.member.create.mock.calls[0][0].data.passwordHash).toBe('hash-de-siempre');
    expect(res.owner.cuentaExistente).toBe(true);
  });

  it('rechaza un rubro que no es de Turnos, una fecha mala o un subdominio en uso, sin crear nada', async () => {
    const malas = [
      dto({ rubro: 'canchas' }), dto({ cortesiaHasta: 'mañana' }), dto({ cortesiaHasta: new Date(Date.now() - DIA).toISOString() }),
      dto({ cortesiaHasta: new Date(Date.now() + 900 * DIA).toISOString() }),
    ];
    for (const d of malas) {
      const prisma = makePrisma();
      await expect(crear(prisma, d)).rejects.toThrow(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    }
    const ocupado = makePrisma({ negocioExistente: { id: 'otro' } });
    await expect(crear(ocupado)).rejects.toThrow(ConflictException);
    expect(ocupado.$transaction).not.toHaveBeenCalled();
  });

  it('le avisa al resto del equipo en el teléfono', async () => {
    const prisma = { ...makePrisma(), platformAdmin: { findUnique: jest.fn().mockResolvedValue({ name: 'Sol' }) } };
    const avisos: any[] = [];
    await crear(prisma, dto({ cortesiaHasta: new Date(Date.now() + 30 * DIA).toISOString() }), { avisar: async (armar: () => Promise<unknown>) => { avisos.push(await armar()); } });
    expect(avisos[0]).toMatchObject({ evento: 'negocio_nuevo', titulo: 'Negocio nuevo: Barbería Sur', salvo: 'admin-1' });
    expect(avisos[0].cuerpo).toMatch(/^Turnos \(Barbería\), con cortesía hasta el .+\. Lo creó Sol desde el superadmin\.$/);
  });
});
