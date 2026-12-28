// Las charlas de las cuentas de Órbita (su WhatsApp y su Instagram): de qué negocio son y cuáles no son de clientes.

import type { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { cuentaInstagramDe } from '../../instagram/cuenta-instagram';
import { sociosDe } from '../../marketing/whatsapp-ventas/whatsapp-ventas.service';
import { negocioDeLaEmpresa } from '../sistema/conexiones';

export interface Empresa {
  businessId: string;
  /** Los números de los socios: le escriben a Orbi para preguntar por Órbita. */
  socios: string[];
  /** La cuenta de Instagram conectada: las charlas de una anterior no se pueden contestar. null: no filtra. */
  instagram: string | null;
}

export async function leerEmpresa(prisma: PrismaService, config: ConfigService): Promise<Empresa | null> {
  const businessId = await negocioDeLaEmpresa(prisma, config);
  if (!businessId) return null;
  const [bot, instagram] = await Promise.all([
    prisma.marketingWhatsappBot.findUnique({ where: { businessId }, select: { socios: true } }),
    cuentaInstagramDe(prisma, businessId),
  ]);
  return { businessId, socios: sociosDe(bot?.socios).map((s) => s.numero), instagram };
}

/** Sus charlas con clientes. Las de Instagram no tienen número: un NOT con la lista de los socios las dejaría afuera. */
export const charlasConClientes = ({ businessId, socios }: Empresa) =>
  ({
    businessId,
    ...(socios.length ? { customer: { OR: [{ whatsappId: null }, { whatsappId: { notIn: socios } }] } } : {}),
  }) satisfies Prisma.ConversationWhereInput;
