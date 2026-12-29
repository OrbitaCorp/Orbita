// 20. Meta rechazó una plantilla del WhatsApp de Órbita (notificaciones-app/avisos-del-equipo.ts). Las de un negocio las
// ve su dueño en el panel.

import type { AvisoAlEquipo } from '../notificaciones-app/avisos-del-equipo';

// Los motivos que manda Meta (rejected_reason). Uno que no está acá no se muestra: el nombre en inglés no ayuda a nadie.
const POR_QUE: Readonly<Record<string, string>> = {
  ABUSIVE_CONTENT: 'el texto puede resultar ofensivo',
  INCORRECT_CATEGORY: 'corresponde a otra categoría',
  INVALID_FORMAT: 'el formato no es válido',
  PROMOTIONAL: 'el contenido es publicitario',
  SCAM: 'el texto puede parecer una estafa',
  TAG_CONTENT_MISMATCH: 'el idioma o la categoría no coinciden con el texto',
};

/** Se piden varias juntas y Meta las contesta juntas: en una hora es un solo aviso, que dice cuántas van. */
export function avisoDePlantillaRechazada(nombre: string, motivo: string | null): AvisoAlEquipo {
  const porQue = motivo ? POR_QUE[motivo] : undefined;
  return {
    evento: 'plantilla_rechazada',
    titulo: 'Plantilla rechazada por Meta',
    cuerpo: `${nombre}: ${porQue ? `${porQue}. Hay` : 'hay'} que corregirla para poder usarla.`,
    asunto: 'plantillas',
    esperaMs: 60 * 60_000,
    agrupa: 'plantillas rechazadas',
  };
}
