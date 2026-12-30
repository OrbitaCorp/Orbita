import { createHash } from 'node:crypto';

/**
 * El punto de venta que Órbita le pide a cada negocio que cree en SU ARCA.
 *
 * Es la prueba de que el CUIT es suyo: solo quien entra a esa cuenta puede
 * crear un punto de venta, y el número es distinto en cada negocio. Si ARCA lo
 * muestra para el CUIT cargado, el negocio se habilita solo (sin superadmin).
 * Cargar el CUIT de otro no alcanza: ese otro no va a crear este número.
 *
 * Sale del id del negocio (no hace falta guardarlo y no cambia nunca). Cuatro
 * cifras: entra en cualquier formulario de ARCA y es fácil de tipear.
 */
export function puntoVentaAsignado(businessId: string): number {
  return 1000 + (createHash('sha256').update(`arca-pv:${businessId}`).digest().readUInt32BE(0) % 9000);
}
