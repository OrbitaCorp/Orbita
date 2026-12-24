// Lo propio del alta de un negocio de Turnos por WhatsApp: el horario y los servicios escritos con sus palabras, y lo que
// se le pasa a OnboardingService.sembrarTurnos (lo mismo que arma el alta web en apps/web/src/modules/onboarding/alta/
// altaTurnos.ts). Aparte de la charla para poder probarlo solo.
//
// El horario y los servicios los interpreta la IA (devuelve JSON, se valida acá). Si la IA no contesta, un lector simple
// entiende lo más común ("lunes a viernes de 9 a 18", "Corte 30 min 12000"); si tampoco, se vuelve a preguntar.

import { errorDeHorario } from '../../../reservas/dominio/horario';
import type { AltaTurnosDto } from '../../../onboarding/dto/alta-turnos.dto';
import type { PlanTurnos } from '../../../subscriptions/planes-turnos';
import { primerEspacioDe, type RubroTurnosApi } from '../../../onboarding/rubros-turnos';
import { normalizar } from './rubros';

export type Horario = Record<string, [number, number][]>;

export interface ServicioDeAlta {
  nombre: string;
  duracionMinutos: number;
  precio: number;
}

/** Lo que se propone de entrada: lunes a sábado, de 9 a 13 y de 16 a 20 (el mismo horario de ejemplo de la web). */
export const HORARIO_SUGERIDO: Horario = Object.fromEntries(
  ['1', '2', '3', '4', '5', '6'].map((d) => [d, [[540, 780], [960, 1200]] as [number, number][]]),
);

/** El color de la primera agenda: el mismo con el que el panel pinta la primera (altaTurnos.ts de la web). */
const COLOR_PRIMERA = '#3B82F6';
const MAX_SERVICIOS = 30;

// ── Horario ─────────────────────────────────────────────────────────────────

const NOMBRE_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** De lunes a domingo, como se lee una semana. */
const ORDEN = [1, 2, 3, 4, 5, 6, 0];

const hora = (min: number) => (min % 60 === 0 ? `${Math.floor(min / 60)}` : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`);
const tramosEnTexto = (tramos: [number, number][]) => tramos.map(([a, b]) => `de ${hora(a)} a ${hora(b)}`).join(' y ');

/** "lunes a sábado, de 9 a 13 y de 16 a 20; domingo, de 10 a 14": los días seguidos con el mismo horario, juntos. */
export function horarioEnTexto(h: Horario): string {
  const grupos: { dias: number[]; tramos: string }[] = [];
  for (const d of ORDEN) {
    const tramos = [...(h[String(d)] ?? [])].sort((a, b) => a[0] - b[0]);
    if (!tramos.length) continue;
    const texto = tramosEnTexto(tramos);
    const ultimo = grupos[grupos.length - 1];
    const seguido = ultimo && ORDEN.indexOf(ultimo.dias[ultimo.dias.length - 1]) === ORDEN.indexOf(d) - 1;
    if (ultimo && seguido && ultimo.tramos === texto) ultimo.dias.push(d);
    else grupos.push({ dias: [d], tramos: texto });
  }
  return grupos
    .map((g) => {
      const dias = g.dias.length === 1 ? NOMBRE_DIA[g.dias[0]]
        : g.dias.length === 2 ? `${NOMBRE_DIA[g.dias[0]]} y ${NOMBRE_DIA[g.dias[1]]}`
          : `${NOMBRE_DIA[g.dias[0]]} a ${NOMBRE_DIA[g.dias[g.dias.length - 1]]}`;
      return `${dias}, ${g.tramos}`;
    })
    .join('; ');
}

/** Un horario válido para guardar (errorDeHorario de reservas), o null. Ordena los tramos y descarta los días vacíos. */
export function horarioValido(h: unknown): Horario | null {
  if (!h || typeof h !== 'object' || Array.isArray(h)) return null;
  const limpio: Horario = {};
  for (const [d, tramos] of Object.entries(h as Record<string, unknown>)) {
    if (!Array.isArray(tramos)) return null;
    if (tramos.length) limpio[d] = [...(tramos as [number, number][])].sort((a, b) => a[0] - b[0]);
  }
  return errorDeHorario(limpio) ? null : limpio;
}

/** `actual`: el horario que se le propuso, en texto. Puede escribir el suyo entero o pedir un cambio sobre ese. */
export function promptDeHorario(actual: string): string {
  return [
    'HORARIO. Convertí el horario de atención que escribió la persona a JSON.',
    `Se le propuso: ${actual}. Puede escribir su horario completo o pedir un cambio sobre ese ("los sábados no", "los martes desde las 10"): devolvé el horario final.`,
    'Días: 0 = domingo, 1 = lunes … 6 = sábado. Cada día, sus tramos [desde, hasta] en minutos desde las 0 h (9:30 = 570, 20 h = 1200). Un día que no atiende no va.',
    '"Lunes a viernes" son los días 1 a 5; si dice "de corrido" es un solo tramo; si nombra mañana y tarde, son dos.',
    'Respondé SOLO con JSON, sin texto alrededor: {"horario": {"1": [[540, 780], [960, 1200]]}} o {"horario": null} si no se entiende.',
  ].join('\n');
}

export function horarioDeRespuesta(respuesta: string): Horario | null {
  const json = respuesta.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    return horarioValido((JSON.parse(json) as { horario?: unknown }).horario);
  } catch {
    return null;
  }
}

const DIA_DE: Record<string, number> = {
  domingo: 0, domingos: 0, dom: 0, lunes: 1, lun: 1, martes: 2, mar: 2, miercoles: 3, mier: 3, mie: 3,
  jueves: 4, jue: 4, viernes: 5, vie: 5, sabado: 6, sabados: 6, sab: 6,
};
const RE_DIA = '(domingos?|dom|lunes|lun|martes|mar|miercoles|mier|mie|jueves|jue|viernes|vie|sabados?|sab)';

/** Los días que nombra un pedazo de texto: "lunes a viernes", "martes y jueves", "todos los días". */
function diasDe(t: string): number[] {
  if (/\btodos los dias\b/.test(t)) return [0, 1, 2, 3, 4, 5, 6];
  const rango = new RegExp(`\\b${RE_DIA}\\b\\s*(?:a|al|-|hasta)\\s*\\b${RE_DIA}\\b`).exec(t);
  if (rango) {
    const desde = ORDEN.indexOf(DIA_DE[rango[1]]);
    const hasta = ORDEN.indexOf(DIA_DE[rango[2]]);
    if (hasta >= desde) return ORDEN.slice(desde, hasta + 1);
  }
  return [...t.matchAll(new RegExp(`\\b${RE_DIA}\\b`, 'g'))].map((m) => DIA_DE[m[1]]);
}

/** Los tramos que nombra un pedazo de texto: "de 9 a 13 y de 16:30 a 20 hs". */
function tramosDe(t: string): [number, number][] {
  const min = (h: string, m?: string) => Number(h) * 60 + Number(m ?? 0);
  return [...t.matchAll(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(?:hs?|horas)?\s*(?:a|al|-|hasta)\s*(?:las\s*)?(\d{1,2})(?:[:.](\d{2}))?\s*(?:hs?|horas)?\b/g)]
    .map((m) => [min(m[1], m[2]), min(m[3], m[4])] as [number, number])
    .filter(([a, b]) => a < b && b <= 1440);
}

/** Lector sin IA: "lunes a viernes de 9 a 13 y de 16 a 20, sábados de 9 a 13". null si no se entiende. */
export function horarioDeTexto(texto: string): Horario | null {
  const t = normalizar(texto).replace(/[()]/g, ' ');
  // Cada pedazo es "días + horas". Se corta en comas, puntos y comas, saltos de línea y en " y " cuando sigue un día.
  // (Sin grupos que capturen: split los metería en el resultado.)
  const dia = RE_DIA.replace("(", "(?:");
  const partes = t.split(new RegExp(`[,;\\n]|\\s+y\\s+(?=(?:los\\s+)?${dia}\\b)`)).map((p) => p.trim()).filter(Boolean);
  const h: Horario = {};
  let dias: number[] = [];
  // Días sin horario todavía ("martes" en "martes y jueves de 14 a 20"): esperan las horas del pedazo que sigue.
  let pendientes: number[] = [];
  for (const p of partes) {
    const nuevos = diasDe(p);
    const tramos = tramosDe(p);
    if (nuevos.length && !tramos.length) {
      pendientes = [...pendientes, ...nuevos];
      continue;
    }
    if (nuevos.length) dias = [...pendientes, ...nuevos];
    else if (pendientes.length) dias = pendientes;
    pendientes = [];
    if (!tramos.length || !dias.length) continue;
    for (const d of dias) h[String(d)] = tramos;
  }
  return horarioValido(h);
}

// ── Servicios ───────────────────────────────────────────────────────────────

export const serviciosDelRubro = (r: RubroTurnosApi): ServicioDeAlta[] =>
  r.servicios.map((s) => ({ nombre: s.nombre, duracionMinutos: s.duracion, precio: s.precio }));

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`;

/** Los que se listan en el chat: el texto de un mensaje con botones no puede pasar de 1024 letras. */
const SERVICIOS_A_LA_VISTA = 12;

/** Una línea por servicio: "- Corte clásico (30 min): $12.000". Si son muchos, los primeros y cuántos más. */
export function serviciosEnTexto(servicios: ServicioDeAlta[]): string {
  const lineas = servicios
    .slice(0, SERVICIOS_A_LA_VISTA)
    .map((s) => `- ${s.nombre.slice(0, 50)} (${s.duracionMinutos} min): ${s.precio > 0 ? pesos(s.precio) : 'sin cargo'}`);
  const resto = servicios.length - SERVICIOS_A_LA_VISTA;
  return [...lineas, ...(resto > 0 ? [`- y ${resto} más`] : [])].join('\n');
}

/** Los servicios que se pueden guardar (los topes de ServicioAltaDto), o null si no queda ninguno bien. */
export function serviciosValidos(v: unknown): ServicioDeAlta[] | null {
  if (!Array.isArray(v)) return null;
  const ok = v.flatMap((x) => {
    const o = x as { nombre?: unknown; duracionMinutos?: unknown; precio?: unknown } | null;
    const nombre = typeof o?.nombre === 'string' ? o.nombre.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    const duracion = Math.round(Number(o?.duracionMinutos));
    const precio = Math.round(Number(o?.precio ?? 0));
    if (!nombre || !Number.isFinite(duracion) || duracion < 5 || duracion > 1440) return [];
    if (!Number.isFinite(precio) || precio < 0 || precio > 100_000_000) return [];
    return [{ nombre, duracionMinutos: duracion, precio }];
  });
  return ok.length ? ok.slice(0, MAX_SERVICIOS) : null;
}

export function promptDeServicios(actuales: ServicioDeAlta[]): string {
  return [
    'SERVICIOS. La persona está armando la lista de servicios de su negocio de turnos. Esta es la lista que tiene ahora:',
    ...actuales.map((s) => `- ${s.nombre}, ${s.duracionMinutos} minutos, $${s.precio}`),
    'Puede escribir su lista completa (reemplaza a la de arriba) o pedir cambios sobre ella (cambiar un precio o una duración, sacar o sumar un servicio). Devolvé la lista final.',
    'Precios en pesos enteros ("15 mil" = 15000, "15.000" = 15000). Duración en minutos ("1 hora" = 60). Si no dice la duración de un servicio nuevo, usá 30; si no dice el precio, 0.',
    'Respondé SOLO con JSON, sin texto alrededor: {"servicios":[{"nombre":"Corte","duracionMinutos":30,"precio":12000}]} o {"servicios": null} si no se entiende.',
  ].join('\n');
}

export function serviciosDeRespuesta(respuesta: string): ServicioDeAlta[] | null {
  const json = respuesta.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    return serviciosValidos((JSON.parse(json) as { servicios?: unknown }).servicios);
  } catch {
    return null;
  }
}

/** Lector sin IA: un servicio por línea, con su duración y su precio ("Corte, 30 min, $12.000"). Reemplaza la lista. */
export function serviciosDeTexto(texto: string): ServicioDeAlta[] | null {
  const lineas = texto.split(/\n|;/).map((l) => l.trim()).filter(Boolean);
  const servicios: ServicioDeAlta[] = [];
  for (const linea of lineas) {
    const t = normalizar(linea);
    const minutos = /(\d+)\s*(?:min|minutos|')/.exec(t);
    const horas = /(\d+(?:[.,]5)?)\s*(?:h|hs|hora|horas)\b/.exec(t);
    const duracion = minutos ? Number(minutos[1]) : horas ? Math.round(Number(horas[1].replace(',', '.')) * 60) : null;
    const sinDuracion = t.replace(/(\d+)\s*(?:min|minutos|')/, ' ').replace(/(\d+(?:[.,]5)?)\s*(?:h|hs|hora|horas)\b/, ' ');
    const mil = /(\d+(?:[.,]\d+)?)\s*mil\b/.exec(sinDuracion);
    const numero = /\$?\s*(\d{1,3}(?:\.\d{3})+|\d{3,})/.exec(sinDuracion);
    const precio = mil ? Math.round(Number(mil[1].replace(',', '.')) * 1000) : numero ? Number(numero[1].replace(/\./g, '')) : null;
    const nombre = linea.split(/[,:\-–(]|\d|\$/)[0].trim();
    if (!nombre || duracion === null || precio === null) return null;
    servicios.push({ nombre, duracionMinutos: duracion, precio });
  }
  return serviciosValidos(servicios);
}

// ── Lo que se siembra ───────────────────────────────────────────────────────

/**
 * Lo que recibe sembrarTurnos, como lo arma el alta web: la primera agenda es la del dueño en los rubros por profesional
 * (con su nombre) y el primer espacio en los rubros por sala.
 */
export function altaTurnosDe(rubro: RubroTurnosApi, d: { horario: Horario; servicios: ServicioDeAlta[]; sena: number; nombreDueno: string; plan?: PlanTurnos }): AltaTurnosDto {
  const persona = rubro.modo === 'profesional';
  return {
    rubro: rubro.key,
    horario: d.horario,
    senaPorcentaje: Math.round(Math.min(100, Math.max(0, d.sena))),
    agenda: persona
      ? { tipo: 'PROFESIONAL', nombre: d.nombreDueno.trim().slice(0, 120) || rubro.profesional, rol: rubro.profesional, color: COLOR_PRIMERA }
      : { tipo: 'ESPACIO', nombre: primerEspacioDe(rubro), rol: 'Espacio', color: COLOR_PRIMERA },
    servicios: d.servicios.slice(0, MAX_SERVICIOS),
    ...(d.plan ? { plan: d.plan } : {}),
  };
}

const NUMEROS: Record<string, number> = { uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15 };

/** "Solo yo", "somos 3", "dos cabinas" → el tamaño. null = no se entiende (lo mira la IA o se vuelve a preguntar). */
export function tamanoDeTexto(texto: string): PlanTurnos | null {
  const t = normalizar(texto).replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 6) return null;
  if (/^mas de (5|cinco)\b/.test(t)) return 'centro';
  const cifra = /\b(\d{1,2})\b/.exec(t);
  const palabra = t.split(' ').find((p) => NUMEROS[p] && !(p === 'una' || p === 'uno')) ?? t.split(' ').find((p) => NUMEROS[p]);
  const n = cifra ? Number(cifra[1]) : palabra ? NUMEROS[palabra] : null;
  // "Yo y otro", "con mi socia": no dice cuántos, pero no es uno solo. Con "solo somos 3" manda el número.
  if (n !== null) return n < 1 ? null : n === 1 ? 'independiente' : n <= 5 ? 'equipo' : 'centro';
  if (/\b(socio|socia|empleado|empleada|otro|otra|equipo|varios|varias)\b/.test(t)) return null;
  return /^(solo|sola|yo)\b|\b(solo yo|yo solo|yo sola|trabajo solo|trabajo sola|atiendo solo|atiendo sola|yo nomas)\b/.test(t) ? 'independiente' : null;
}
