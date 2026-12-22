import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PlatformService } from '../../src/platform/platform.service';
import { UpsertPlatformAdminDto } from '../../src/platform/dto/upsert-platform-admin.dto';

// Permisos por persona (29/11/2026): un superadmin le habilita a alguien del equipo que no lo es una
// parte puntual del panel sin cambiarle el rol. Hoy uno solo, «sitio» (Superadmin → Sitio web), para
// poder darle o no a Mili (marketing) la posibilidad de publicar orbita.site. El guard está probado en
// platform.rol-marketing.unit-spec.ts; acá, cómo se guardan y qué rastro dejan.

const MILI = { id: 'mili', name: 'Mili', email: 'mili@orbita-corp.com', role: 'MARKETING', isActive: true, permisos: [] as string[] };

function armar(admin: Record<string, unknown> | null) {
  const prisma = {
    platformAdmin: {
      findUnique: jest.fn().mockResolvedValue(admin),
      findMany: jest.fn().mockResolvedValue(admin ? [admin] : []),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...admin, ...data })),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'nuevo', ...data })),
    },
    platformAdminLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const svc = new PlatformService(prisma as never, {} as never, {} as never, {} as never);
  return { svc, prisma };
}

const dto = (over: Partial<UpsertPlatformAdminDto> = {}): UpsertPlatformAdminDto => ({ name: 'Mili', email: MILI.email, role: 'MARKETING', ...over });
const datosDelUpdate = (prisma: ReturnType<typeof armar>['prisma']) => prisma.platformAdmin.update.mock.calls[0][0].data;
const detallesDelLog = (prisma: ReturnType<typeof armar>['prisma']) => prisma.platformAdminLog.create.mock.calls[0][0].data.details;

describe('Permisos por persona del panel de plataforma (unit)', () => {
  it('darle el permiso del sitio a alguien de marketing lo guarda y deja rastro de que se le dio', async () => {
    const { svc, prisma } = armar(MILI);
    await svc.updateAdmin('ceo', 'mili', dto({ permisos: ['sitio'] }));
    expect(datosDelUpdate(prisma).permisos).toEqual(['sitio']);
    expect(detallesDelLog(prisma)).toEqual({ role: 'MARKETING', permisosDados: ['sitio'] });
  });

  it('sacárselo también queda registrado', async () => {
    const { svc, prisma } = armar({ ...MILI, permisos: ['sitio'] });
    await svc.updateAdmin('ceo', 'mili', dto({ permisos: [] }));
    expect(datosDelUpdate(prisma).permisos).toEqual([]);
    expect(detallesDelLog(prisma)).toEqual({ role: 'MARKETING', permisosSacados: ['sitio'] });
  });

  it('sin permisos en el pedido no se tocan: editarle el cargo no se los saca', async () => {
    const { svc, prisma } = armar({ ...MILI, permisos: ['sitio'] });
    await svc.updateAdmin('ceo', 'mili', dto({ jobTitle: 'Marketing' }));
    expect(datosDelUpdate(prisma)).not.toHaveProperty('permisos');
    expect(detallesDelLog(prisma)).toEqual({ role: 'MARKETING' });
  });

  it('a un superadmin no se le guardan permisos: ya puede todo, y si deja de serlo no hereda los viejos', async () => {
    const editar = armar({ ...MILI, permisos: ['sitio'] });
    await editar.svc.updateAdmin('ceo', 'mili', dto({ role: 'SUPERADMIN', permisos: ['sitio'] }));
    expect(datosDelUpdate(editar.prisma).permisos).toEqual([]);

    const crear = armar(null);
    await crear.svc.createAdmin('ceo', dto({ email: 'nueva@orbita-corp.com', role: 'SUPERADMIN', permisos: ['sitio'] }));
    expect(crear.prisma.platformAdmin.create.mock.calls[0][0].data.permisos).toEqual([]);
  });

  it('crear a alguien de marketing con el permiso ya puesto', async () => {
    const { svc, prisma } = armar(null);
    await svc.createAdmin('ceo', dto({ email: 'nueva@orbita-corp.com', permisos: ['sitio'] }));
    expect(prisma.platformAdmin.create.mock.calls[0][0].data.permisos).toEqual(['sitio']);
    expect(prisma.platformAdminLog.create.mock.calls[0][0].data.details).toEqual({ email: 'nueva@orbita-corp.com', role: 'MARKETING', permisos: ['sitio'] });
  });

  it('la lista de admins trae los permisos de cada uno', async () => {
    const { svc } = armar({ ...MILI, permisos: ['sitio'], createdAt: new Date(), lastAccessAt: null });
    const [a] = await svc.listAdmins();
    expect(a.permisos).toEqual(['sitio']);
  });

  it('el formulario solo acepta permisos que existen, sin repetir', async () => {
    const errores = async (permisos: unknown) => (await validate(plainToInstance(UpsertPlatformAdminDto, { ...dto(), permisos }))).map((e) => e.property);
    expect(await errores(['sitio'])).toEqual([]);
    expect(await errores(undefined)).toEqual([]);
    expect(await errores(['sitio', 'todo'])).toEqual(['permisos']);
    expect(await errores(['sitio', 'sitio'])).toEqual(['permisos']);
    expect(await errores('sitio')).toEqual(['permisos']);
  });
});
