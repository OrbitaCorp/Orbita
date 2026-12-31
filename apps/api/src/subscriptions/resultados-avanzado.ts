// Lo que el Avanzado de Turnos hizo por un negocio desde una fecha: es lo que se
// le muestra al terminar la prueba gratis (Suscripción y /activar) para que
// decida con sus propios números si se lo queda. Solo cuenta lo que ya quedó
// guardado, sin estimar cuánta plata "ahorró".
import type { PrismaService } from '../prisma/prisma.service';

export interface ResultadosAvanzado {
  /** Mensajes de clientes que contestó Orbi. */
  mensajes: number;
  /** Turnos que sacó Orbi por WhatsApp (los que después se cancelaron no cuentan). */
  turnos: number;
  /** Avisos de "te toca volver" que salieron. */
  avisos: number;
  /** Turnos de premio de la tarjeta de fidelidad. */
  premios: number;
  /** Premios que se llevaron con puntos (la otra forma de la tarjeta). */
  canjes: number;
  /** Pagos de membresías que se anotaron. */
  membresias: number;
}

export async function resultadosDelAvanzado(
  prisma: Pick<PrismaService, 'message' | 'reserva' | 'reservaPuntos' | 'turnosMembresiaPago'>,
  businessId: string,
  desde: Date,
): Promise<ResultadosAvanzado> {
  const turno = { businessId, modulo: 'TURNOS' as const };
  const enPie = { notIn: ['CANCELADA' as const, 'VENCIDA' as const] };
  const [mensajes, turnos, avisos, premios, canjes, membresias] = await Promise.all([
    prisma.message.count({ where: { viaOrbi: true, createdAt: { gte: desde }, conversation: { businessId } } }),
    // Los que saca Orbi llevan el canal en `datos` (orbi/atencion/turnos.ts).
    prisma.reserva.count({ where: { ...turno, estado: enPie, createdAt: { gte: desde }, datos: { path: ['canal'], equals: 'whatsapp' } } }),
    // La marca del aviso queda en la última visita (ReservasAvanzadoService.marcarAvisado), que puede ser de antes.
    prisma.reserva.count({
      where: { ...turno, AND: [{ datos: { path: ['volver', 'ok'], equals: true } }, { datos: { path: ['volver', 'en'], gte: desde.toISOString() } }] },
    }),
    prisma.reserva.count({ where: { ...turno, estado: enPie, createdAt: { gte: desde }, datos: { path: ['fidelidad', 'canje'], equals: true } } }),
    prisma.reservaPuntos.count({ where: { businessId, tipo: 'CANJE', createdAt: { gte: desde } } }),
    prisma.turnosMembresiaPago.count({ where: { businessId, createdAt: { gte: desde } } }),
  ]);
  return { mensajes, turnos, avisos, premios, canjes, membresias };
}
