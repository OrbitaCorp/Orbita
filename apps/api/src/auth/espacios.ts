// Varios espacios con la misma cuenta (19/12/2026).
//
// Una persona puede tener más de un negocio en Órbita (una tienda y una
// peluquería, por ejemplo) con el mismo email: elige a cuál entrar en el login
// y cambia de uno a otro desde el menú de su cuenta, sin volver a poner la
// contraseña.
//
// No hay una tabla de "usuarios": cada negocio sigue teniendo su propia fila de
// `members`, con sus permisos y sus sesiones. Dos espacios son de la misma
// cuenta cuando tienen el mismo email Y el mismo `passwordHash`, letra por
// letra. El hash lleva una sal al azar, así que dos filas solo lo comparten si
// Órbita lo copió de una a la otra, y eso pasa únicamente después de que la
// persona demostró que sabe la contraseña de las dos (al sumar un espacio en el
// alta, o al entrar con una contraseña que sirve en ambos).
//
// Por qué NO alcanza con el mismo email: el dueño de un negocio puede resetear
// la contraseña de alguien de su equipo y entrar como esa persona. Si el email
// alcanzara, desde ahí pasaría al negocio propio de esa persona. Un reseteo
// hecho por otro cambia el hash de esa sola fila y corta el vínculo. Por lo
// mismo, no se vincula nada por email verificado ni por cuenta de Google.
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';

/** Un espacio de la cuenta, para elegir a cuál entrar. */
export interface EspacioDeCuenta {
  id: string;
  nombre: string;
  subdominio: string;
  industry: string;
  subrubros: string[];
}

/** La respuesta del login cuando la contraseña (o Google) sirve en más de un espacio: todavía no hay sesión. */
export interface ElegirEspacio {
  type: 'elegir_espacio';
  /** Comprobante firmado, de pocos minutos, con los espacios que esta persona ya demostró que son suyos. */
  ticket: string;
  espacios: EspacioDeCuenta[];
}

/** Lo que va firmado en el ticket. `type` propio: AuthGuard lo rechaza como token de acceso. */
export interface TicketEspacios {
  type: 'elegir_espacio';
  /** Miembro y huella de su contraseña: si la cambia mientras elige, el ticket deja de servir. */
  m: { id: string; h: string }[];
  /** La cuenta de Google con la que entró, para vincularla al espacio que elija. */
  g?: string;
}

export const TICKET_ESPACIOS_SEGUNDOS = 5 * 60;

export const huellaDeClave = (passwordHash: string | null): string =>
  createHash('sha256').update(passwordHash ?? '').digest('hex').slice(0, 24);

export const aEspacio = (b: { id: string; name: string; subdomain: string; industry: string; subrubros: string[] }): EspacioDeCuenta => ({
  id: b.id, nombre: b.name, subdominio: b.subdomain, industry: b.industry, subrubros: b.subrubros ?? [],
});

/**
 * Los miembros de la misma cuenta: mismo email y mismo hash. Nunca una
 * contraseña temporal (la puso otra persona), una invitación sin aceptar, el
 * visitante de la demo ni un negocio eliminado.
 */
export const mismaCuenta = (email: string, passwordHash: string): Prisma.MemberWhereInput => ({
  email, passwordHash, hasTempPassword: false, status: 'ACTIVE', readOnly: false, business: { deletedAt: null },
});
