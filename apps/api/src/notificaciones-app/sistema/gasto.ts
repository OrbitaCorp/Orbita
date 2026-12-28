// 26. El gasto del mes llegó al 50, al 80 o al 100% del presupuesto (../avisos-del-equipo.ts). Google Cloud le manda
// varias veces por día lo que va del mes a la función que frena la API (deploy/budget-guard), y ella lo pasa por acá
// antes de frenar: con la API en mantenimiento ya no hay quien avise.

import type { PrismaService } from '../../prisma/prisma.service';
import type { AvisoAlEquipo } from '../avisos-del-equipo';

/** De mayor a menor: si entre dos mensajes pasó dos, se avisa el más alto. */
const UMBRALES = [100, 80, 50] as const;

export interface GastoDelMes {
  /** En dólares: lo que va del mes y el presupuesto. */
  costo: number;
  presupuesto: number;
  /** 'AAAA-MM' */
  mes: string;
}

const dolares = (n: number) => `US$ ${n.toLocaleString('es-AR', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
const clave = (mes: string, umbral: number) => `gasto:${mes}:${umbral}`;

/** Uno por umbral y por mes. null si todavía no llegó al primero, o si ya se avisó de uno más alto (Google corrige para abajo). */
export async function avisoDeGasto(prisma: PrismaService, { costo, presupuesto, mes }: GastoDelMes): Promise<AvisoAlEquipo | null> {
  const umbral = UMBRALES.find((u) => costo >= (presupuesto * u) / 100);
  if (!umbral) return null;
  const masAltos = UMBRALES.filter((u) => u > umbral).map((u) => clave(mes, u));
  if (masAltos.length && (await prisma.avisoEquipoEnviado.count({ where: { asunto: { in: masAltos } } }))) return null;
  const van = `Van ${dolares(costo)} de ${dolares(presupuesto)} presupuestados.`;
  return {
    evento: umbral === 100 ? 'gasto_al_tope' : 'gasto_del_mes',
    titulo: `El gasto del mes llegó al ${umbral}%`,
    cuerpo: umbral === 100 ? `${van} La API se detiene ahora y Órbita queda en mantenimiento.` : `${van} Al 100% la API se detiene sola.`,
    asunto: 'gasto',
    unaVez: clave(mes, umbral),
  };
}
