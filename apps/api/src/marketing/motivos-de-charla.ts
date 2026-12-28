// Por qué el equipo tiene una charla de las cuentas de Órbita (WhatsApp o Instagram). Queda en conversations.bot_motivo,
// se muestra en el superadmin y decide qué dice el aviso al teléfono (whatsapp-ventas/aviso-al-telefono.ts).

// La pasó Orbi.
export const MOTIVO_PIDIO_PERSONA = 'Pidió hablar con una persona.';
export const MOTIVO_SIN_RESPUESTA = 'El bot no supo responder y la pasó al equipo.';
export const MOTIVO_PROPUESTA = 'No parece una consulta para abrir una tienda: puede ser una propuesta o una invitación.';
export const MOTIVO_TURISMO_CON_TIENDA = 'Ya tiene un espacio con este número y quiere una página de turismo: armársela.';
export const MOTIVO_OTRO_RUBRO = 'Pidió un rubro que todavía no se crea por WhatsApp; el pedido pasó al equipo.';

// La tomó alguien del equipo.
export const MOTIVO_ESCRIBIO_EL_EQUIPO = 'Respondió alguien del equipo, así que el bot dejó de contestar en esta charla.';
export const MOTIVO_PAUSA_MANUAL = 'Pausada manualmente desde el panel.';
