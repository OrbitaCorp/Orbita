// Un mismo celular puede ser dueño de varios negocios de Órbita (una tienda, una barbería, un centro de estética). Por el
// WhatsApp de Órbita Orbi tiene que saber de cuál le habla antes de cambiar nada: al empezar una charla pregunta con cuál
// siguen, salvo que el mensaje ya lo diga («en la barbería el lunes no trabajo»). Acá está la parte pura: cómo se llama
// cada negocio, cuál nombró y qué puede hacer Orbi en cada uno. La elección vive en whatsapp-duenos.ts (elegirNegocio).

import { rubroTurnos } from '../onboarding/rubros-turnos';

/** Pasado este tiempo sin escribir, es una charla nueva: con varios negocios se vuelve a preguntar. */
export const CHARLA_NUEVA_MS = 6 * 60 * 60 * 1000;

/** Los módulos que Orbi todavía no maneja por este chat. */
export const MODULOS_SIN_ORBI_DEL_DUENO = ['alquileres', 'gimnasio', 'pos'];

export interface NegocioParaElegir {
  tienda: string;
  /** "Tienda", "Barbería", "Centro de estética"… */
  rubro: string;
  esTurnos: boolean;
}

export function rubroDelNegocio(industry: string | null | undefined, subrubros: readonly string[] | null | undefined): string {
  const i = (industry ?? '').toLowerCase();
  if (i === 'turnos') return rubroTurnos(subrubros?.[0])?.label ?? 'Turnos';
  return i === 'turismo' ? 'Turismo' : 'Tienda';
}

const limpio = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const contiene = (texto: string, frase: string) => frase.length > 0 && ` ${texto} `.includes(` ${frase} `);

// Palabras de los rubros que no distinguen a un negocio de otro: «Consulta médica particular», «Estilista independiente».
const VACIAS = new Set(['centro', 'independiente', 'particular', 'consulta', 'clases', 'cuidado', 'estudio', 'para', 'servicio', 'servicios', 'turnos']);

function palabrasDelRubro(n: NegocioParaElegir): string[] {
  if (!n.esTurnos) return [limpio(n.rubro), 'tienda', 'tienda online', 'negocio online'];
  return ['turnos', 'agenda', ...limpio(n.rubro).split(' ').filter((p) => p.length >= 4 && !VACIAS.has(p))];
}

/**
 * Los negocios que nombra el mensaje, por su nombre o (`conRubro`) por su rubro. Gana el nombre: «Tienda Luna» no es
 * cualquier tienda. Vacío si no nombra ninguno; varios si no alcanza para saber cuál.
 */
export function negociosNombrados<T extends NegocioParaElegir>(texto: string | undefined, negocios: readonly T[], conRubro: boolean): T[] {
  const t = limpio(texto ?? '');
  if (!t) return [];
  const porNombre = negocios.filter((n) => limpio(n.tienda).length >= 3 && contiene(t, limpio(n.tienda)));
  if (porNombre.length > 0 || !conRubro) return porNombre;
  return negocios.filter((n) => palabrasDelRubro(n).some((p) => contiene(t, p)));
}

/** ¿El mensaje es solo el nombre o el rubro de ese negocio («la barbería»)? Entonces está contestando cuál, y nada más. */
export function esSoloElNegocio(texto: string | undefined, n: NegocioParaElegir): boolean {
  const t = limpio(texto ?? '').replace(/^(?:(?:con|en|de|a|para|la|el|mi|los|las)\s+)+/, '');
  return !!t && (t === limpio(n.tienda) || t === limpio(n.rubro) || palabrasDelRubro(n).includes(t));
}

const EN_LA_TIENDA = [
  'Cargar un producto: mandame una foto con el nombre y el precio.',
  'Cambiar precios, stock, descuentos y cupones: pedímelo como a una persona.',
  'Ver pedidos y ventas.',
  'Importar muchos productos: mandame el Excel o pegá las filas.',
];
const EN_TURNOS = [
  'Preguntarme cómo viene tu agenda o qué horarios tenés libres.',
  'Avisarme que un día no trabajás: cierro la agenda.',
  'Anotar, mover o cancelar turnos.',
  'Cambiar el precio o la duración de un servicio.',
  'Anotar gastos y adelantos, y ver cuánto facturaste.',
];

/** Lo que el dueño puede hacer por el WhatsApp de Órbita: se le muestra al vincularse, con código o solo por su celular. */
export function quePodesHacer(negocios: readonly Pick<NegocioParaElegir, 'esTurnos'>[]): string {
  const lista = (items: string[]) => items.map((i) => `• ${i}`).join('\n');
  const turnos = negocios.some((n) => n.esTurnos);
  const tienda = negocios.length === 0 || negocios.some((n) => !n.esTurnos);
  const que = turnos && tienda ? `*En tu tienda*\n${lista(EN_LA_TIENDA)}\n\n*En tus turnos*\n${lista(EN_TURNOS)}` : lista(turnos ? EN_TURNOS : EN_LA_TIENDA);
  return `Desde este chat podés:\n${que}\n\nTodo cambio te lo confirmo antes de hacerlo.`;
}
