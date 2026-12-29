import type { Prisma } from '@prisma/client';

// El módulo de cada negocio, para separarlos en el Superadmin (pedido de Mateo, 16/12/2026): los rubros que están por
// salir (Turnos, Gimnasio, Alquileres, POS) no se mezclan con las tiendas. No hay una columna "módulo" en Business: un
// negocio de Turnos, Alquileres o Gimnasio es el que tiene su ReservaConfig (una por módulo); sin ninguna, es una
// tienda. El de POS es el que tiene su PosConfig (28/12/2026); tener Tienda y POS a la vez está sin decidir.
export const MODULOS_NEGOCIO = ['TIENDA', 'TURNOS', 'ALQUILERES', 'GIMNASIO', 'POS'] as const;
export type ModuloNegocio = (typeof MODULOS_NEGOCIO)[number];

/** Un negocio que es una tienda: sin reservas ni punto de venta. También lo usan los avisos que hablan de productos y visitas. */
export const SOLO_TIENDAS = { reservasConfig: { none: {} }, posConfig: { is: null } } satisfies Prisma.BusinessWhereInput;

export function filtroDeModulo(modulo: ModuloNegocio): Prisma.BusinessWhereInput {
  switch (modulo) {
    case 'TIENDA':
      return SOLO_TIENDAS;
    case 'TURNOS':
    case 'ALQUILERES':
    case 'GIMNASIO':
      return { reservasConfig: { some: { modulo } } };
    case 'POS':
      return { posConfig: { isNot: null } };
  }
}

/** El módulo de un negocio a partir de su PosConfig y sus ReservaConfig (un negocio tiene uno solo; si hubiera más, manda el primero). */
export function moduloDe(configs: { modulo: string }[] | undefined, posConfig?: unknown): ModuloNegocio {
  if (posConfig) return 'POS';
  const m = configs?.[0]?.modulo;
  return m === 'TURNOS' || m === 'ALQUILERES' || m === 'GIMNASIO' ? m : 'TIENDA';
}
