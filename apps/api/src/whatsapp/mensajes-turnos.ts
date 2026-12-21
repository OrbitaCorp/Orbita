import { createHash } from 'node:crypto';
import { IDIOMA, limpiarParametro } from './plantillas';

// Los mensajes de WhatsApp de Turnos que el dueño escribe (Recordatorios y
// mensajes → "Mensajes por WhatsApp"), convertidos en plantillas de Meta para
// que salgan solos. Sin esto, el dueño los manda a mano desde su WhatsApp con
// un toque (eso sigue andando para todos, con o sin WhatsApp Business).
//
// Fuera de las 24 h de la última charla, Meta solo deja mandar plantillas
// aprobadas, y cada texto distinto es una plantilla distinta: el dueño la
// manda a revisión ("Enviar a revisión de Meta") y, hasta que Meta la
// aprueba, sale la anterior aprobada (o ninguna). El nombre lleva un resumen
// del texto: el mismo texto es la misma plantilla, no se duplica.
//
// Salen solos solo los de después del turno: "Gracias por venir", "No vino" y
// "Turno cancelado". Los de antes (pedir que confirme, recordatorio) ya los
// cubre el recordatorio automático.

export const AUTOMATICOS = ['completado', 'ausente', 'cancelado'] as const;
export type Automatico = typeof AUTOMATICOS[number];
export const esAutomatico = (x: unknown): x is Automatico => typeof x === 'string' && (AUTOMATICOS as readonly string[]).includes(x);

/** El estado de la reserva que dispara cada mensaje. */
export const ESTADO_DE: Record<Automatico, 'COMPLETADA' | 'AUSENTE' | 'CANCELADA'> = {
  completado: 'COMPLETADA', ausente: 'AUSENTE', cancelado: 'CANCELADA',
};

/** Lo mismo que el panel (modules/turnos/datos/mensajes.ts → VARIABLES). */
export const VARIABLES = ['nombre', 'servicio', 'cuando', 'negocio', 'link'] as const;
export type Variable = typeof VARIABLES[number];

const MAX_TEXTO = 600;

export interface Convertido {
  /** El cuerpo para Meta, con {{1}}, {{2}}… en el orden en que aparecen los datos. */
  cuerpo: string;
  /** Qué dato va en cada {{n}} (uno por aparición). */
  variables: Variable[];
}

/**
 * El texto del dueño como cuerpo de plantilla. Meta no acepta que empiece o termine con un dato ni dos datos pegados:
 * si empieza con uno se le pone "Hola " adelante, si termina con uno se le pone un punto, y entre dos pegados un
 * espacio. Tira con un mensaje para el dueño si el texto no sirve (vacío, largo, con un dato que no existe).
 */
export function convertir(texto: string): Convertido {
  let t = texto.replace(/\r\n/g, '\n').trim();
  if (!t) throw new Error('El mensaje está vacío.');
  if (t.length > MAX_TEXTO) throw new Error(`El mensaje puede tener hasta ${MAX_TEXTO} caracteres.`);
  const desconocido = [...t.matchAll(/\{([a-zA-Z]+)\}/g)].map((m) => m[1]).find((v) => !(VARIABLES as readonly string[]).includes(v));
  if (desconocido) throw new Error(`{${desconocido}} no es un dato que se pueda completar.`);
  if (/\{\{|\}\}/.test(t)) throw new Error('El mensaje no puede tener llaves dobles.');
  if (/\n{3,}/.test(t)) t = t.replace(/\n{3,}/g, '\n\n');
  if (/^\{[a-z]+\}/.test(t)) t = `Hola ${t}`;
  if (/\{[a-z]+\}$/.test(t)) t = `${t}.`;
  t = t.replace(/\}\{/g, '} {');
  const variables: Variable[] = [];
  const cuerpo = t.replace(/\{([a-z]+)\}/g, (_, v: Variable) => {
    variables.push(v);
    return `{{${variables.length}}}`;
  });
  return { cuerpo, variables };
}

/** El nombre de la plantilla en Meta: el mensaje y un resumen del texto (el mismo texto, el mismo nombre). */
export const nombreDe = (id: Automatico, cuerpo: string) =>
  `orbita_turno_${id}_${createHash('sha256').update(cuerpo).digest('hex').slice(0, 10)}`;

const EJEMPLO: Record<Variable, (negocio: string, sub: string) => string> = {
  nombre: () => 'Ana',
  servicio: () => 'corte',
  cuando: () => 'mañana a las 15:30',
  negocio: (n) => n,
  link: (_, sub) => `https://${sub}.orbita.site/reserva`,
};

/** Lo que se manda a Meta para crear la plantilla en la cuenta del negocio. */
export function plantillaDeTurno(id: Automatico, c: Convertido, negocio: { nombre: string; subdominio: string }) {
  const componente: Record<string, unknown> = { type: 'BODY', text: c.cuerpo };
  if (c.variables.length) componente.example = { body_text: [c.variables.map((v) => EJEMPLO[v](negocio.nombre, negocio.subdominio))] };
  return { name: nombreDe(id, c.cuerpo), language: IDIOMA, category: 'UTILITY', components: [componente] };
}

/** Los componentes del mensaje, con los datos de la reserva en el orden de la plantilla. */
export function componentesDeTurno(variables: Variable[], valores: Record<Variable, string>) {
  if (!variables.length) return [];
  return [{ type: 'body', parameters: variables.map((v) => ({ type: 'text', text: limpiarParametro(valores[v]) })) }];
}

/** Como el panel: "hoy a las 15:30", "ayer a las…", "mañana a las…" o "el jueves 18 de diciembre a las…" (hora de Argentina). */
export function cuandoRelativo(inicio: Date, ahora: Date): string {
  const zona = 'America/Argentina/Buenos_Aires';
  const dia = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(d);
  const hora = new Intl.DateTimeFormat('es-AR', { timeZone: zona, hour: '2-digit', minute: '2-digit', hour12: false }).format(inicio);
  const dif = Math.round((Date.parse(dia(inicio)) - Date.parse(dia(ahora))) / 86_400_000);
  if (dif === 0) return `hoy a las ${hora}`;
  if (dif === 1) return `mañana a las ${hora}`;
  if (dif === -1) return `ayer a las ${hora}`;
  const largo = new Intl.DateTimeFormat('es-AR', { timeZone: zona, weekday: 'long', day: 'numeric', month: 'long' }).format(inicio).replace(',', '');
  return `el ${largo} a las ${hora}`;
}

// ─── Lo guardado (ReservaConfig.datos.turnos.whatsappAuto) ──────────────────

/** Una plantilla mandada a Meta: su nombre, el texto del dueño y qué dato va en cada lugar. */
export interface EnMeta { nombre: string; texto: string; variables: Variable[] }

export interface MensajeAuto {
  activo: boolean;
  /** La última que se mandó a revisión. */
  actual: EnMeta | null;
  /** La que estaba aprobada cuando se mandó la actual: sale mientras Meta revisa la nueva. */
  anterior: EnMeta | null;
}

export type Automaticos = Record<Automatico, MensajeAuto>;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function leerEnMeta(v: unknown): EnMeta | null {
  const o = obj(v);
  if (!o || typeof o.nombre !== 'string' || typeof o.texto !== 'string' || !Array.isArray(o.variables)) return null;
  const variables = o.variables.filter((x): x is Variable => (VARIABLES as readonly string[]).includes(x as string));
  return variables.length === o.variables.length ? { nombre: o.nombre, texto: o.texto, variables } : null;
}

/** Lo guardado en `datos` de la config de Turnos (lo que no tiene forma, apagado y sin plantilla). */
export function leerAutomaticos(datos: unknown): Automaticos {
  const w = obj(obj(obj(datos)?.turnos)?.whatsappAuto) ?? {};
  const out = {} as Automaticos;
  for (const id of AUTOMATICOS) {
    const m = obj(w[id]) ?? {};
    out[id] = { activo: m.activo === true, actual: leerEnMeta(m.actual), anterior: leerEnMeta(m.anterior) };
  }
  return out;
}
