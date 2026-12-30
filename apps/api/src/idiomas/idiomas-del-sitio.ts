import type { PrismaService } from '../prisma/prisma.service';

/** Además del español, que es el del dueño. */
export const IDIOMAS = ['en', 'pt'] as const;
export type Idioma = (typeof IDIOMAS)[number];
export const esIdioma = (x: string): x is Idioma => (IDIOMAS as readonly string[]).includes(x);

/** El paquete Avanzado vigente. */
export async function tieneAvanzado(prisma: Pick<PrismaService, 'businessAddon'>, businessId: string): Promise<boolean> {
  const addon = await prisma.businessAddon.findFirst({
    where: { businessId, type: 'ADVANCED', isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    select: { id: true },
  });
  return !!addon;
}

/** En qué idiomas se puede ver la página: los que prendió el dueño, mientras tenga el Avanzado. */
export async function idiomasDelSitio(prisma: Pick<PrismaService, 'businessAddon' | 'siteLanguage'>, businessId: string): Promise<Idioma[]> {
  const filas = await prisma.siteLanguage.findMany({ where: { businessId }, select: { language: true } });
  const prendidos = IDIOMAS.filter((i) => filas.some((f) => f.language === i));
  return prendidos.length > 0 && (await tieneAvanzado(prisma, businessId)) ? prendidos : [];
}
