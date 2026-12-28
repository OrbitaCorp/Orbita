// Cómo se dicen los números en los avisos que salen de controlar algo y en los resúmenes.

import type { AvisoAlEquipo } from '../avisos-del-equipo';
import { fmtPesos } from '../../common/utils/pesos';

export const MINUTO = 60_000;
export const HORA = 60 * MINUTO;
export const DIA = 24 * HORA;

/** Lo que se controla cada 5 minutos lleva siempre la clave que hace que salga una sola vez. */
export type AvisoConClave = AvisoAlEquipo & { unaVez: string };

/** «1 charla», «3 charlas». */
export const cuantos = (n: number, uno: string, varios: string): string => `${n.toLocaleString('es-AR')} ${n === 1 ? uno : varios}`;

/** «3 charlas, 2 consultas y 1 prueba». */
export function enLista(partes: readonly string[]): string {
  if (partes.length < 2) return partes[0] ?? '';
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

/** Cuánto pasó, para abajo: «30 minutos», «1 hora», «2 horas», «1 día». */
export function duracion(ms: number): string {
  const minutos = Math.floor(ms / MINUTO);
  if (minutos < 60) return cuantos(Math.floor(minutos / 5) * 5, 'minuto', 'minutos');
  const horas = Math.floor(minutos / 60);
  return horas < 24 ? cuantos(horas, 'hora', 'horas') : cuantos(Math.floor(horas / 24), 'día', 'días');
}

/**
 * Un total en pesos, sin centavos. Desde los diez millones va en palabras: taparDatos() toma ocho números seguidos por un
 * teléfono y los tapa.
 */
export function plata(n: number): string {
  const pesos = Math.round(n);
  return pesos < 10_000_000 ? fmtPesos(pesos) : `$${(pesos / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} millones`;
}
