import type { Prisma } from '@prisma/client';

// El módulo de cada negocio, para separarlos en el Superadmin (pedido de Mateo, 16/12/2026): los rubros que están por
// salir (Turnos, Gimnasio, Alquileres, POS) no se mezclan con las tiendas. No hay una columna "módulo" en Business: un
// negocio de Turnos, Alquileres o Gimnasio es el que tiene su ReservaConfig (una por módulo); sin ninguna, es una
// tienda. POS todavía no existe como módulo: el filtro está para cuando exista y hoy no trae ninguno.
export const MODULOS_NEGOCIO = ['TIENDA', 'TURNOS', 'ALQUILERES', 'GIMNASIO', 'POS'] as const;
export type ModuloNegocio = (typeof MODULOS_NEGOCIO)[number];

export function filtroDeModulo(modulo: ModuloNegocio): Prisma.BusinessWhereInput {
  switch (modulo) {
    case 'TIENDA':
      return { reservasConfig: { none: {} } };
    case 'TURNOS':
    case 'ALQUILERES':
    case 'GIMNASIO':
      return { reservasConfig: { some: { modulo } } };
    case 'POS':
      // Ningún negocio puede tener un id vacío: la lista sale vacía hasta que POS sea un módulo.
      return { id: { in: [] } };
  }
}

/** El módulo de un negocio a partir de sus ReservaConfig (un negocio tiene uno solo; si hubiera más, manda el primero). */
export function moduloDe(configs: { modulo: string }[] | undefined): ModuloNegocio {
  const m = configs?.[0]?.modulo;
  return m === 'TURNOS' || m === 'ALQUILERES' || m === 'GIMNASIO' ? m : 'TIENDA';
}
