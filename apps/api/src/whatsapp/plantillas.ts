// Las plantillas de mensajes que Órbita crea en la cuenta de WhatsApp Business
// de cada negocio. WhatsApp solo deja escribirle a alguien que no escribió en
// las últimas 24 h con una plantilla que Meta aprobó antes: el recordatorio de
// una reserva es eso.
//
// Una por módulo, porque el botón lleva a la ruta de "mi reserva" de cada uno
// (RUTA_MI_RESERVA) y el texto dice qué se reservó. El link va al subdominio
// de Órbita del negocio, como los emails: la parte fija de la dirección queda
// en la plantilla y el enlace personal de la reserva es la variable.
//
// Reglas de Meta que esto cumple: nombre en minúsculas y guiones bajos; las
// variables no van al principio ni al final del texto; cada una lleva su
// ejemplo; y un valor no puede tener saltos de línea, tabulaciones ni más de
// cuatro espacios seguidos (limpiarParametro).
import type { ReservaModulo } from '@prisma/client';
import { RUTA_MI_RESERVA } from '../reservas/reservas-avisos.service';

export const IDIOMA = 'es_AR';

const QUE: Record<ReservaModulo, string> = { TURNOS: 'turno', ALQUILERES: 'reserva', GIMNASIO: 'clase' };

/** El nombre de la plantilla de recordatorio de un módulo, en Meta. */
export const nombreRecordatorio = (modulo: ReservaModulo) => `orbita_recordatorio_${QUE[modulo]}`;

const cuerpo = (modulo: ReservaModulo) =>
  `Hola {{1}}, te recordamos tu ${QUE[modulo]} en {{2}}: {{3}}. Si no podés ir, cancelalo o cambialo desde el botón, así el lugar le queda a otra persona.`;

const baseDelLink = (subdominio: string, modulo: ReservaModulo) => `https://${subdominio}.orbita.site${RUTA_MI_RESERVA[modulo]}/`;

/** Lo que se manda a Meta para crear la plantilla de recordatorio en la cuenta de un negocio. */
export function plantillaRecordatorio(modulo: ReservaModulo, subdominio: string) {
  return {
    name: nombreRecordatorio(modulo),
    language: IDIOMA,
    category: 'UTILITY',
    components: [
      { type: 'BODY', text: cuerpo(modulo), example: { body_text: [['Ana', 'Barbería Norte', 'Corte con Martín, viernes 4 de diciembre a las 10:00']] } },
      { type: 'BUTTONS', buttons: [{ type: 'URL', text: `Ver mi ${QUE[modulo]}`, url: `${baseDelLink(subdominio, modulo)}{{1}}`, example: [`${baseDelLink(subdominio, modulo)}Ab3x9KqLmNoPqRsTuVwXyZ0123456789`] }] },
    ],
  };
}

/** Un valor para una variable: sin saltos de línea ni tabulaciones, sin espacios de más y no vacío. */
export const limpiarParametro = (s: string, porDefecto = '-') => s.replace(/[\n\r\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 300) || porDefecto;

/** Los componentes del mensaje que se manda con la plantilla de recordatorio. */
export function componentesRecordatorio(v: { nombre: string; negocio: string; queYCuando: string; token: string }) {
  return [
    { type: 'body', parameters: [v.nombre, v.negocio, v.queYCuando].map((text) => ({ type: 'text', text: limpiarParametro(text) })) },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: v.token }] },
  ];
}

/**
 * El número para WhatsApp de un teléfono de Argentina como lo carga la gente:
 * 549 + código de área + número. Si no se puede saber cuál es (sin código de
 * área, con el 15 en el medio, de otro país), null: mejor no mandar que
 * escribirle a otro. Lo mismo que hace el panel (modules/turnos/datos/mensajes.ts).
 */
export function numeroWhatsApp(telefono?: string | null): string | null {
  const d = (telefono ?? '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('549')) return d;
  if (d.length === 12 && d.startsWith('54') && d[2] !== '9') return `549${d.slice(2)}`;
  const local = d.startsWith('0') ? d.slice(1) : d;
  if (local.length === 10 && !local.startsWith('54')) return `549${local}`;
  return null;
}

/** Los estados de Meta en los que la plantilla todavía puede cambiar (se vuelve a preguntar). */
export const EN_REVISION: readonly string[] = ['PENDING', 'IN_APPEAL', 'PENDING_DELETION'];
