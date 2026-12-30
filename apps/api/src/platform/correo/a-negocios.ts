import { Prisma, type PlatformMailSender } from '@prisma/client';
import { linksDeLaTienda, SELECT_DIRECCION_DE_LA_TIENDA } from '../../common/utils/links-de-la-tienda';
import { esDestinatarioUnico } from '../../mail/mail.service';
import { nombreDePila } from '../seguimiento/plantillas';

// Escribirle a los negocios desde la cartera (29/12/2026): a uno, a varios o a un grupo entero, sin copiar direcciones.
//
//   - Cada negocio recibe SU correo. Nunca van todos en el mismo «Para»: nadie ve a quién más se le escribió.
//   - A quién se le escribe lo resuelve el servidor a partir del negocio: el panel manda ids, no direcciones. Así este
//     camino no sirve para escribirle a una lista cualquiera, y solo entran los negocios de la cartera (los reales).
//   - El nombre, el negocio y la dirección de la tienda se completan solos en el asunto y en el mensaje.
//   - Sale desde la casilla elegida, con su firma, y cuenta para el mismo tope diario que el resto de Correo; cada uno
//     queda en Enviados y en Actividad, con el negocio al que fue.
//   - El mismo correo no le llega dos veces al mismo negocio: si se repite el pedido (un doble clic, la red que se
//     cortó y no se supo si salió), lo que ya salió hace unos minutos no vuelve a salir.
//
// Lógica pura: se prueba sin base (a-negocios.spec.ts). El envío está en CorreoPlataformaService.

/**
 * Cuántos negocios como mucho en un pedido. Es bajo a propósito: los correos salen de a uno, con una pausa entre uno y
 * otro, y la API está detrás de un proxy que corta a los 60 segundos. Para escribirle a un grupo más grande el panel
 * hace varios pedidos seguidos y va mostrando cuántos salieron.
 */
export const MAX_NEGOCIOS_POR_PEDIDO = 10;

/** Durante cuánto no se le repite a un negocio el mismo correo (mismo asunto y mismo mensaje). */
export const MINUTOS_SIN_REPETIR = 10;

/**
 * Lo que se lee de un negocio para escribirle: a quién y con qué se completa el mensaje. La dueña o el dueño es el
 * mismo que muestra la cartera (el primero con ese rol, sin los accesos de solo lectura): la dirección que se ve ahí es
 * la dirección a la que sale.
 */
export const SELECT_PARA_ESCRIBIR = {
  id: true,
  name: true,
  ...SELECT_DIRECCION_DE_LA_TIENDA,
  members: { where: { readOnly: false, role: { name: 'owner' } }, select: { name: true, email: true }, orderBy: { createdAt: 'asc' }, take: 1 },
  businessConfig: { select: { email: true } },
} satisfies Prisma.BusinessSelect;

export type NegocioParaEscribir = Prisma.BusinessGetPayload<{ select: typeof SELECT_PARA_ESCRIBIR }>;

/**
 * A qué dirección va: la de la cuenta de su dueño/a (es donde le llega todo lo de Órbita) y, si no tiene, el email de
 * contacto que cargó en su tienda. null: no hay a quién escribirle.
 */
export function destinatarioDe(n: Pick<NegocioParaEscribir, 'members' | 'businessConfig'>): string | null {
  for (const email of [n.members[0]?.email, n.businessConfig?.email]) {
    const limpio = email?.trim().toLowerCase();
    if (limpio && esDestinatarioUnico(limpio)) return limpio;
  }
  return null;
}

export const VARIABLES_DE_NEGOCIO = ['nombre', 'negocio', 'tienda', 'remitente'] as const;
export type VariablesDeNegocio = Record<(typeof VARIABLES_DE_NEGOCIO)[number], string>;

export function variablesDeNegocio(n: NegocioParaEscribir, casilla: Pick<PlatformMailSender, 'name'>): VariablesDeNegocio {
  return {
    // Sin el nombre de su dueño/a, el saludo va al negocio («Hola Kiosco Sol:»), como en Seguimiento.
    nombre: nombreDePila(n.members[0]?.name) || n.name,
    negocio: n.name,
    tienda: linksDeLaTienda(n).portada,
    remitente: nombreDePila(casilla.name) || casilla.name,
  };
}

/**
 * Completa {nombre}, {negocio}, {tienda} y {remitente}. Una llave que no es una variable queda como está (el texto lo
 * escribió una persona), y lo que se completa no se vuelve a completar: un negocio que se llame «{tienda}» no arma nada raro.
 */
export function completar(texto: string, v: VariablesDeNegocio): string {
  return texto.replace(/\{(nombre|negocio|tienda|remitente)\}/g, (_, k: keyof VariablesDeNegocio) => v[k]);
}

/** Con qué se reconoce «ese mismo correo a ese mismo negocio». */
export const claveDeCorreo = (businessId: string, asunto: string, cuerpo: string) => JSON.stringify([businessId, asunto.trim(), cuerpo]);

/**
 * Cómo le fue a cada negocio de un pedido. Siempre vuelve uno por cada negocio pedido, en el mismo orden: lo que le
 * pase a uno (no tiene dirección, el proveedor lo rechazó) no frena a los demás y queda dicho acá.
 *
 *   enviado · simulado (un entorno sin proveedor de correo) · sin_email · repetido (ese mismo correo ya le salió hace
 *   unos minutos) · no_esta (no es de la cartera: de prueba, borrado o un id que no existe) · tope (se llegó al máximo
 *   de correos del día) · fallo (no salió: `error` dice por qué).
 */
export interface ResultadoDeNegocio {
  businessId: string;
  /** null solo si no está en la cartera. */
  negocio: string | null;
  /** A qué dirección fue, o iba. null: no tenía ninguna. */
  to: string | null;
  estado: 'enviado' | 'simulado' | 'sin_email' | 'repetido' | 'no_esta' | 'tope' | 'fallo';
  error: string | null;
}

/** Los que ya no hay que volver a intentar: salió, o ya había salido. */
export const salio = (r: Pick<ResultadoDeNegocio, 'estado'>) => r.estado === 'enviado' || r.estado === 'simulado' || r.estado === 'repetido';
