// 25. Se cortó la conexión de nuestro WhatsApp, Instagram o Mercado Pago (../avisos-del-equipo.ts): qué dice el aviso y
// cuándo es el mismo corte. Quién lo mira: conexiones.service.ts. Es solo por las cuentas de Órbita: las de un negocio las
// arregla su dueño desde su panel.

import { createHash } from 'crypto';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../prisma/prisma.service';
import { diaYHoraArgentina } from '../../common/utils/hora-argentina';
import type { AvisoAlEquipo } from '../avisos-del-equipo';

const NEGOCIO_POR_DEFECTO = 'negocio';

/** El negocio con el que Órbita atiende su WhatsApp y su Instagram (MARKETING_NEGOCIO, como en captacion.service.ts). */
export async function negocioDeLaEmpresa(prisma: PrismaService, config: ConfigService): Promise<string | null> {
  const subdomain = config.get<string>('MARKETING_NEGOCIO')?.trim().toLowerCase() || NEGOCIO_POR_DEFECTO;
  const n = await prisma.business.findFirst({ where: { subdomain, deletedAt: null }, select: { id: true } });
  return n?.id ?? null;
}

// Con el permiso vencido los mensajes de WhatsApp pueden seguir entrando (Meta los manda por otro lado): lo que falla
// seguro es contestar. En Instagram la conexión se da de baja entera. Mercado Pago no tiene pantalla en el superadmin (la
// clave está en Secret Manager): abre Negocios, que es donde se ven los pagos.
const CUENTAS = {
  WhatsApp: { clave: 'whatsapp', pasa: 'no salen mensajes', arreglo: 'Hay que volver a conectarlo.', en: { canal: 'whatsapp' } },
  Instagram: { clave: 'instagram', pasa: 'no entran ni salen mensajes', arreglo: 'Hay que volver a conectarlo.', en: { canal: 'instagram' } },
  'Mercado Pago': { clave: 'mercadopago', pasa: 'no se puede cobrar ni ver los pagos', arreglo: 'Hay que cargar un permiso nuevo.', en: { seccion: 'negocios' } },
} as const;
export type Cuenta = keyof typeof CUENTAS;

/**
 * Qué conexión se cortó: cuándo se tocó por última vez su fila (al volver a conectarla cambia) o, si no tiene una, el
 * permiso. Del permiso queda una huella: no se puede volver para atrás.
 */
const claveDelCorte = (cual: Cuenta, conexion: Date | string) =>
  `conexion:${CUENTAS[cual].clave}:${conexion instanceof Date ? conexion.getTime() : createHash('sha256').update(conexion).digest('hex').slice(0, 16)}`;

/** Sale una sola vez por corte, aunque se lo vuelva a encontrar cada 5 minutos: otro sale recién si se conecta y se corta de nuevo. */
export function avisoDeConexionCortada(cual: Cuenta, conexion: Date | string, desde: Date): AvisoAlEquipo {
  const { clave, pasa, arreglo, en } = CUENTAS[cual];
  return {
    evento: 'conexion_cortada',
    titulo: `Se desconectó el ${cual} de Órbita`,
    cuerpo: `Desde las ${diaYHoraArgentina(desde).hhmm} ${pasa}. ${arreglo}`,
    en,
    asunto: `conexion:${clave}`,
    unaVez: claveDelCorte(cual, conexion),
  };
}

/** Alguien la desconectó desde el panel: no es un corte. Queda como ya avisado. Nunca tira: a lo sumo sale un aviso de más. */
export async function laDesconectaronAMano(prisma: PrismaService, cual: Cuenta, conexion: { updatedAt: Date }): Promise<void> {
  try {
    await prisma.avisoEquipoEnviado.createMany({ data: [{ asunto: claveDelCorte(cual, conexion.updatedAt), enviadoEn: new Date() }], skipDuplicates: true });
  } catch {
    /* la desconexión ya quedó hecha */
  }
}
