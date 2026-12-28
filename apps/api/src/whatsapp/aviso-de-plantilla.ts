// 20. Meta rechazó una plantilla del WhatsApp de Órbita (notificaciones-app/avisos-del-equipo.ts). Las de un negocio las
// ve su dueño en el panel.

import type { AvisoAlEquipo } from '../notificaciones-app/avisos-del-equipo';

// Los motivos que manda Meta (rejected_reason). Uno que no está acá no se muestra: el nombre en inglés no ayuda a nadie.
const POR_QUE: Readonly<Record<string, string>> = {
  ABUSIVE_CONTENT: 'dice que el texto puede molestar',
  INCORRECT_CATEGORY: 'dice que va en otra categoría',
  INVALID_FORMAT: 'dice que el formato está mal',
  PROMOTIONAL: 'dice que es publicidad',
  SCAM: 'dice que parece una estafa',
  TAG_CONTENT_MISMATCH: 'dice que el idioma o la categoría no coinciden con el texto',
};

/** Se piden varias juntas y Meta las contesta juntas: en una hora es un solo aviso, que dice cuántas van. */
export function avisoDePlantillaRechazada(nombre: string, motivo: string | null): AvisoAlEquipo {
  const porQue = motivo ? POR_QUE[motivo] : undefined;
  return {
    evento: 'plantilla_rechazada',
    titulo: 'Meta rechazó una plantilla',
    cuerpo: `${nombre}: ${porQue ? `${porQue}. Hay` : 'hay'} que corregirla para poder usarla`,
    asunto: 'plantillas',
    esperaMs: 60 * 60_000,
    agrupa: 'plantillas rechazadas',
  };
}
