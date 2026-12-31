import type { PrismaService } from '../../prisma/prisma.service';
import { numeroWhatsApp } from '../../whatsapp/plantillas';
import { mismoNumero } from './whatsapp-ventas.service';

/**
 * A qué celular escribirle al dueño de una tienda desde el número de Órbita. Hay dos: el WhatsApp de atención de la tienda
 * (el del reporte semanal) y los suyos: con el que creó la tienda (`deAlta`) y los que vinculó para hablarle a Orbi, el
 * último que usó primero. `primero` dice cuál se prefiere; si ese no hay o no sirve, va el otro. Nunca uno conectado a Órbita: entraría a la bandeja de esa tienda y le
 * contestaría su propio Orbi.
 */
export async function numeroDelDueno(
  prisma: Pick<PrismaService, 'whatsappOwnerNumber' | 'whatsappConnection'>,
  businessId: string,
  o: { deAtencion?: string | null; deAlta?: string | null; primero: 'atencion' | 'suyo' },
): Promise<string | null> {
  const [vinculados, conexiones] = await Promise.all([
    prisma.whatsappOwnerNumber.findMany({ where: { businessId }, orderBy: [{ lastInboundAt: { sort: 'desc', nulls: 'last' } }], select: { waId: true } }),
    prisma.whatsappConnection.findMany({ where: { status: 'ACTIVE' }, select: { displayPhone: true } }),
  ]);
  return elegirNumeroDelDueno({ ...o, vinculados: vinculados.map((v) => v.waId), conectados: conexiones.map((c) => c.displayPhone ?? '') });
}

/** La misma regla con los datos ya leídos, para resolver muchos negocios de una (superadmin → Seguimiento). */
export function elegirNumeroDelDueno(o: {
  deAtencion?: string | null; deAlta?: string | null; vinculados: readonly string[]; conectados: readonly string[]; primero: 'atencion' | 'suyo';
}): string | null {
  const suyos = [...(o.deAlta ? [o.deAlta] : []), ...o.vinculados];
  const atencion = numeroWhatsApp(o.deAtencion);
  const candidatos = o.primero === 'atencion' ? [atencion, ...suyos] : [...suyos, atencion];
  return candidatos.find((n): n is string => !!n && !o.conectados.some((c) => mismoNumero(c, n))) ?? null;
}
