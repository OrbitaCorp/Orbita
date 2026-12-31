import type { MemberContext } from '../../common/types/auth-context.type';

/** Quién pide y desde qué sucursal. Cada computadora sabe en cuál está y lo manda en un encabezado; sin él, la principal. */
export interface MiembroPos extends MemberContext { sucursalId?: string }

/**
 * Cómo se llama una caja para los cobros con QR y posnet, que se guardan por caja: en la principal es su nombre (así
 * estaban las que ya había); en las otras lleva adelante cuál es, porque dos sucursales pueden tener una «Caja 2».
 * La misma cuenta está en el navegador (web, datos/motor.ts).
 */
export const claveDeCaja = (puesto: string, otraSucursal: string | null): string => (otraSucursal ? `${otraSucursal.slice(0, 8)}/${puesto}` : puesto);
/** El nombre de la caja, sin la sucursal: es lo que se muestra en el posnet y en la cuenta de quien cobra. */
export const nombreDeClave = (clave: string): string => clave.replace(/^[0-9a-f]{8}\//, '');
