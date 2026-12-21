// El formulario de WhatsApp (WhatsApp Flow) para sacar un turno: se abre dentro del chat, con pantallas para elegir el
// servicio, con quién, el día y la hora, y confirmar con el nombre. Todo pasa en UN mensaje del negocio (el que lo abre)
// y uno de la persona al terminar; elegir en las pantallas no son mensajes. Los datos de cada pantalla los da nuestro
// endpoint (WhatsappFlowsService): servicios, días con lugar y horarios libres salen del motor de reservas, igual que en
// el sitio, y al confirmar el turno se saca ahí mismo.
//
// Es el mismo formulario para todos los negocios: Órbita lo crea y lo publica en la cuenta de WhatsApp de cada uno
// (cada cuenta tiene el suyo, con su id) y lo que cambia (los servicios, los horarios) viene del endpoint.

/** El nombre con que se guarda en la cuenta del negocio (y en whatsapp_plantillas, junto a las plantillas). */
export const NOMBRE_FLOW_RESERVA = 'orbita_flow_reserva_turno';

/** Estado del formulario en whatsapp_plantillas: publicado (se usa) o con error (se reintenta al día siguiente). */
export const FLOW_PUBLICADO = 'PUBLISHED';
export const FLOW_CON_ERROR = 'ERROR';

const texto = (ejemplo: string) => ({ type: 'string', __example__: ejemplo });
const opciones = (ejemplo: { id: string; title: string; description?: string }[]) => ({
  type: 'array',
  items: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' } } },
  __example__: ejemplo,
});
const SERVICIO = texto('3f2a…');
const PROFESIONAL = texto('*');
const DIA = texto('2026-12-04');
const HORA = texto('570');

/** El JSON del formulario (Flow JSON). Los nombres de pantalla los usa el endpoint; SUCCESS lo reserva WhatsApp para cerrar. */
export function flowDeReserva() {
  return {
    version: '6.0',
    data_api_version: '3.0',
    routing_model: { SERVICIO: ['PROFESIONAL', 'DIA'], PROFESIONAL: ['DIA'], DIA: ['HORA'], HORA: ['CONFIRMAR'], CONFIRMAR: [] },
    screens: [
      {
        id: 'SERVICIO',
        title: 'Sacá tu turno',
        data: { servicios: opciones([{ id: 's1', title: 'Corte', description: '30 min · $12.000' }]) },
        layout: {
          type: 'SingleColumnLayout',
          children: [
            { type: 'RadioButtonsGroup', name: 'servicio', label: '¿Qué servicio querés?', required: true, 'data-source': '${data.servicios}' },
            { type: 'Footer', label: 'Seguir', 'on-click-action': { name: 'data_exchange', payload: { paso: 'servicio', servicio: '${form.servicio}' } } },
          ],
        },
      },
      {
        id: 'PROFESIONAL',
        title: '¿Con quién?',
        data: { servicio: SERVICIO, profesionales: opciones([{ id: '*', title: 'Con quien sea', description: 'El primer horario libre' }]) },
        layout: {
          type: 'SingleColumnLayout',
          children: [
            { type: 'RadioButtonsGroup', name: 'profesional', label: '¿Con quién?', required: true, 'data-source': '${data.profesionales}' },
            { type: 'Footer', label: 'Seguir', 'on-click-action': { name: 'data_exchange', payload: { paso: 'profesional', servicio: '${data.servicio}', profesional: '${form.profesional}' } } },
          ],
        },
      },
      {
        id: 'DIA',
        title: '¿Qué día?',
        data: { servicio: SERVICIO, profesional: PROFESIONAL, dias: opciones([{ id: '2026-12-04', title: 'Vie 04/12', description: '6 horarios libres' }]) },
        layout: {
          type: 'SingleColumnLayout',
          children: [
            { type: 'RadioButtonsGroup', name: 'dia', label: '¿Qué día?', required: true, 'data-source': '${data.dias}' },
            {
              type: 'Footer', label: 'Seguir',
              'on-click-action': { name: 'data_exchange', payload: { paso: 'dia', servicio: '${data.servicio}', profesional: '${data.profesional}', dia: '${form.dia}' } },
            },
          ],
        },
      },
      {
        id: 'HORA',
        title: '¿A qué hora?',
        data: { servicio: SERVICIO, profesional: PROFESIONAL, dia: DIA, horas: opciones([{ id: '570', title: '09:30', description: 'Con Martín' }]) },
        layout: {
          type: 'SingleColumnLayout',
          children: [
            // Desplegable: puede haber más horarios que los 20 de una lista de opciones.
            { type: 'Dropdown', name: 'hora', label: 'Horario', required: true, 'data-source': '${data.horas}' },
            {
              type: 'Footer', label: 'Seguir',
              'on-click-action': { name: 'data_exchange', payload: { paso: 'hora', servicio: '${data.servicio}', profesional: '${data.profesional}', dia: '${data.dia}', hora: '${form.hora}' } },
            },
          ],
        },
      },
      {
        id: 'CONFIRMAR',
        title: 'Confirmá tu turno',
        terminal: true,
        data: {
          servicio: SERVICIO, profesional: texto('aaaa…'), dia: DIA, hora: HORA,
          resumen: texto('Corte con Martín, viernes 4 de diciembre a las 09:30. Sale $12.000.'),
          nombre: texto('Ana Pérez'),
        },
        layout: {
          type: 'SingleColumnLayout',
          children: [
            { type: 'TextBody', text: '${data.resumen}' },
            { type: 'TextInput', name: 'nombre', label: 'Tu nombre y apellido', 'input-type': 'text', required: true, 'init-value': '${data.nombre}' },
            {
              type: 'Footer', label: 'Confirmar turno',
              'on-click-action': {
                name: 'data_exchange',
                // El resumen viaja para poder volver a mostrar la pantalla con un aviso si el motor no deja reservar.
                payload: { paso: 'confirmar', servicio: '${data.servicio}', profesional: '${data.profesional}', dia: '${data.dia}', hora: '${data.hora}', resumen: '${data.resumen}', nombre: '${form.nombre}' },
              },
            },
          ],
        },
      },
    ],
  };
}
