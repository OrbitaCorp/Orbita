import type { ExpoPush } from '../../src/notificaciones-app/expo-push';
import { NotificacionesEquipoService } from '../../src/notificaciones-app/notificaciones-equipo.service';
import type { PrismaService } from '../../src/prisma/prisma.service';

interface Guardado { evento: string; asunto: string; titulo: string; cuerpo: string; ir: string }
type Donde = { where: { asunto?: string } };

/**
 * El envío al teléfono del equipo entero (NotificacionesEquipoService), con las marcas y el historial en memoria y Expo de
 * mentira: para probar qué pasa con un aviso cuando Expo no lo toma. Le suma a `prisma` las tablas que usa.
 */
export function envioAlEquipo(prisma: object) {
  const enviados = new Set<string>();
  const historial: Guardado[] = [];
  const telefono = { id: 'd-1', token: 'ExponentPushToken[inventado]', plataforma: 'ios', ticketId: null, ticketEn: null };
  Object.assign(prisma, {
    platformAdmin: { findMany: async () => [{ id: 'a-1', role: 'SUPERADMIN', avisosApagados: [], dispositivos: [telefono] }] },
    dispositivoEquipo: { update: async () => ({}), deleteMany: async () => ({ count: 0 }) },
    avisoEquipoEnviado: {
      createMany: async ({ data }: { data: { asunto: string }[] }) => {
        const nuevos = data.filter(({ asunto }) => !enviados.has(asunto));
        nuevos.forEach(({ asunto }) => enviados.add(asunto));
        return { count: nuevos.length };
      },
      deleteMany: async ({ where }: Donde) => ({ count: Number(enviados.delete(where.asunto ?? '')) }),
      findMany: async ({ where }: { where: { asunto: { in: string[] } } }) => where.asunto.in.filter((a) => enviados.has(a)).map((asunto) => ({ asunto })),
      count: async ({ where }: Donde) => Number(enviados.has(where.asunto ?? '')),
    },
    avisoEquipoRecibido: {
      createMany: async ({ data }: { data: Guardado[] }) => ({ count: historial.push(...data) }),
      deleteMany: async ({ where }: Donde) => {
        const quedan = historial.filter((h) => !where.asunto || h.asunto !== where.asunto);
        return { count: historial.splice(0, historial.length, ...quedan).length - quedan.length };
      },
      findMany: async () => [],
      count: async ({ where }: Donde) => historial.filter((h) => h.asunto === where.asunto).length,
    },
  });
  const expo = { enviar: jest.fn().mockResolvedValue([{ status: 'ok', id: 'tk-1' }]), recibos: jest.fn().mockResolvedValue({}) };
  return { equipo: new NotificacionesEquipoService(prisma as PrismaService, expo as unknown as ExpoPush), expo, historial };
}
