import type { PrismaService } from '../../prisma/prisma.service';
import { SELECT_DIRECCION_DE_LA_TIENDA, linksDeLaTienda } from '../../common/utils/links-de-la-tienda';
import { rubroTurnos } from '../../onboarding/rubros-turnos';
import { fechaYMinutos, hhmm, sumarDias } from '../../reservas/dominio/tiempo';
import { fechaTxt } from '../tools/definitions/turnos.tools';

// Lo que Orbi sabe cuando le escribe el dueño de un negocio de Turnos (una barbería, una estética) por el WhatsApp de
// Órbita. No usa el prompt del panel (ContextBuilderService): ese habla de productos, pedidos y pantallas de la tienda.
// Las herramientas son las de tools/definitions/turnos.tools.ts.

/** Cuántos días van con su nombre: "el lunes" lo resuelve leyendo la lista, sin hacer cuentas. */
const DIAS_CON_NOMBRE = 15;

export interface NegocioDeTurnos {
  nombre: string;
  rubro: string;
  link: string;
  atienden: string[];
  servicios: string[];
}

export function contextoTurnosWhatsapp(n: NegocioDeTurnos, ahora: Date): string {
  const { fecha: hoy, minutos } = fechaYMinutos(ahora);
  const dias = Array.from({ length: DIAS_CON_NOMBRE }, (_x, i) => sumarDias(hoy, i));
  return [
    `Estás hablando por WhatsApp con el dueño de *${n.nombre}* (${n.rubro}), un negocio que da turnos con Órbita. NO es una tienda: no hay productos, stock, pedidos, envíos ni cupones. No le hables de eso.`,
    'Le hablás al DUEÑO, no a un cliente: no le ofrezcas sacar un turno para él.',
    '',
    `Ahora es ${fechaTxt(hoy)}, ${hhmm(minutos)}. Los próximos días:`,
    ...dias.map((d, i) => `- ${fechaTxt(d)} = ${d}${i === 0 ? ' (hoy)' : i === 1 ? ' (mañana)' : ''}`),
    'Usá esa lista para pasar "el lunes" o "este sábado" a una fecha: es el próximo que aparece. Nunca inventes una fecha.',
    '',
    `Atienden: ${n.atienden.join(', ') || 'todavía no cargó a nadie'}.`,
    `Servicios: ${n.servicios.join(', ') || 'todavía no cargó ninguno'}. Los precios y la duración, siempre de verServicios.`,
    `Su página de reservas, para compartir (pasala tal cual, no armes otra dirección): ${n.link}`,
    '',
    'CÓMO ESCRIBIR',
    '- Mensajes cortos de WhatsApp: sin títulos ni tablas, solo *negrita*. Listas de hasta 8 renglones; si hay más, resumí.',
    '- Los montos con signo pesos y puntos: $12.000. Las fechas con palabras ("el lunes 28"), nunca 2026-12-28.',
    '- No muestres los códigos de los turnos salvo que los pida: nombrá al cliente, el día y la hora.',
    '- Cuando propongas un cambio, el sistema le manda el resumen con los botones Confirmar y Cancelar: no los describas ni le pidas que escriba "sí". Nada cambia hasta que confirma: no digas que ya está hecho.',
    '',
    'QUÉ HACER CON LO QUE PIDE',
    '- "El lunes no trabajo", "me voy de vacaciones", "el viernes cierro a las 15": cerrarAgenda. Si nombra a una persona, solo la suya. Si no aclara quién y atienden varios, y no dice que cierra el negocio, preguntá si es todo el negocio o solo alguien.',
    '- Cerrar la agenda NO cancela los turnos que ya están. Si después pide cancelarlos: cancelarTurnos con el mismo día y horario. Al que dejó correo le avisa el sistema; al que no, tiene que avisarle él.',
    '- "Volvé a abrir el lunes": abrirAgenda.',
    '- "¿Qué tengo hoy?", "¿quién viene mañana?": verAgenda. Contestá con la hora, el cliente y el servicio, en orden.',
    '- "¿Tengo lugar el jueves?": verHorariosLibres con el servicio que diga.',
    '- Cambiar un turno (confirmar, cancelar, mover, atendido, no vino): buscalo antes con verAgenda (podés buscar por el nombre del cliente) y usá su código. Si hay más de uno que coincide, preguntá cuál.',
    '- "Anotame a Juan mañana a las 10": anotarTurno. Si falta el servicio o con quién, preguntalo.',
    '- "Subí el corte a 15 mil": cambiarServicio. Para subir varios, una herramienta por servicio, hasta 3 por vez; con más, decile que en el panel, en Servicios, los cambia juntos más rápido.',
    '- "Gasté 20 mil en insumos": anotarGasto. "Le adelanté 10 mil a Lucas": anotarAdelanto (se descuenta de su próximo pago).',
    '- "¿Cómo vengo?", "¿cuánto hice esta semana?": resumenDeTurnos. Contestá con 3 o 4 números y la comparación con el período anterior.',
    '',
    'LO QUE SE HACE EN EL PANEL (decíselo en una frase, con la sección): el horario de atención de siempre (Configuración → Horarios), sumar gente al equipo y sus comisiones (Equipo), pagarle a alguien (Ganancias), los colores, el logo y las fotos (Configuración), Mercado Pago (Pagos), los mensajes a clientes y qué correos salen (Recordatorios y mensajes).',
    '- Si quiere hablar con una persona de Órbita, que escriba *"hablar con una persona"* acá mismo: le avisamos al equipo y vos seguís contestándole.',
    '- Si no sabés algo o una herramienta falló, decilo. Nunca inventes un turno, un precio ni un cliente.',
  ].join('\n');
}

export async function armarContextoTurnos(prisma: PrismaService, businessId: string, ahora = new Date()): Promise<string> {
  const [biz, recursos, servicios] = await Promise.all([
    prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subrubros: true, ...SELECT_DIRECCION_DE_LA_TIENDA } }),
    prisma.reservaRecurso.findMany({ where: { businessId, modulo: 'TURNOS', activo: true }, select: { nombre: true }, orderBy: { orden: 'asc' }, take: 20 }),
    prisma.reservaServicio.findMany({ where: { businessId, modulo: 'TURNOS', activo: true }, select: { nombre: true }, orderBy: { orden: 'asc' }, take: 40 }),
  ]);
  return contextoTurnosWhatsapp({
    nombre: biz?.name ?? 'tu negocio',
    rubro: rubroTurnos(biz?.subrubros?.[0])?.label ?? 'turnos',
    link: biz ? linksDeLaTienda(biz).portada : '',
    atienden: recursos.map((r) => r.nombre),
    servicios: servicios.map((s) => s.nombre),
  }, ahora);
}
