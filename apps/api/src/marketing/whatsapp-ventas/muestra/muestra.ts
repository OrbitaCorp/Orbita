import { randomInt } from 'crypto';
import { fechaArgentina } from '../../../common/utils/hora-argentina';
import { nombreDicho } from '../../../whatsapp/whatsapp-dueno-tanda';
import { precioContestado } from '../../../whatsapp/whatsapp-dueno-imagen';
import { DEJARLA_FUNCIONANDO, VER_UN_EJEMPLO, LES_MANDO_FOTOS, TENGO_UNA_DUDA } from '../../captacion/mensajes';
import { DUDA } from '../seguimiento';
import { RUBRO_OTRO, RUBRO_TURISMO, aSubdominio, esOtroRubro, rubrosPorPalabras } from '../alta/rubros';

// La muestra con las fotos del comercio (pedido de Mateo, 23/12/2026): reglas y textos, sin base ni Nest. El que la arma es
// muestra-whatsapp.service.ts.

export const FOTOS_PEDIDAS = 5;
/** Con estas ya se arma; las que lleguen después se suman. */
export const FOTOS_MINIMAS = 3;
export const MAX_FOTOS = 12;
export const DIAS_DE_MUESTRA = 7;
/** Freno de abuso: muy por encima de lo que puede traer la captación en un día. */
export const MUESTRAS_POR_DIA = 40;
export const FOTOS_MIRADAS_POR_DIA = 300;

const HORA_MS = 3_600_000;
/** Dijo que la quería y no mandó las fotos (o mandó menos de las que hacen falta). */
export const SILENCIO_FOTOS_MS = 3 * HORA_MS;
/** Ya tiene la muestra y no contestó: mientras todavía la está mirando. */
export const SILENCIO_LISTA_MS = HORA_MS;
/** Dentro de las 24 h de WhatsApp se le puede escribir sin plantilla (y sin costo). */
export const LIMITE_GRATIS_MS = 23 * HORA_MS;

export const BOTON_MUESTRA = { QUIERO: 'MUESTRA_QUIERO', EJEMPLO: 'MUESTRA_EJEMPLO', DEJARLA: 'MUESTRA_DEJARLA' } as const;

/** Las fotos que vinieron en un mensaje, con lo que escribió al pie. */
export interface FotoDeLaMuestra {
  url: string;
  dicho?: string;
}

export function fotosDelMensaje(m: { text: string; attachments: unknown }): FotoDeLaMuestra[] {
  if (!Array.isArray(m.attachments)) return [];
  const pie = m.text.trim();
  return m.attachments.flatMap((a) => {
    const { tipo, url } = (a ?? {}) as { tipo?: unknown; url?: unknown };
    return tipo === 'image' && typeof url === 'string' ? [{ url, ...(pie && !/^\[.*\]$/.test(pie) ? { dicho: pie } : {}) }] : [];
  });
}

// ── La tienda de la muestra ─────────────────────────────────────────────────

/** "BOMBÓN Indumentaria femenina - Puerto Iguazú" → "BOMBÓN Indumentaria femenina": los de Google Maps traen de más. */
export function nombreLimpio(nombre: string): string {
  const primero = nombre.replace(/\s+/g, ' ').trim().split(/\s+[-|–—•·/]\s+/)[0].trim();
  return (primero.length >= 2 ? primero : nombre.trim()).slice(0, 60).trim();
}

const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';
/** `muestra-<negocio>-<al azar>`: el final no se puede adivinar, así solo entra quien tiene el link. */
export function subdominioDeMuestra(negocio: string, azar: () => number = () => randomInt(LETRAS.length)): string {
  const nombre = aSubdominio(negocio).slice(0, 30).replace(/^-+|-+$/g, '');
  const final = Array.from({ length: 8 }, () => LETRAS[azar()]).join('');
  return ['muestra', nombre, final].filter(Boolean).join('-');
}

/** Los rubros de tienda que salen de la categoría del lead ("Tienda de ropa"). Sin nada reconocible, "De todo un poco". */
export function rubrosDeLaMuestra(subrubro: string | null | undefined): string[] {
  const rubros = subrubro ? rubrosPorPalabras(subrubro).filter((r) => r !== RUBRO_TURISMO && !esOtroRubro(r)) : [];
  return rubros.length ? rubros : [RUBRO_OTRO];
}

/** Vence a la medianoche del día 7: así el aviso del día anterior puede decir "mañana" a cualquier hora. */
export function vencimientoDe(lista: Date): Date {
  return new Date(new Date(`${fechaArgentina(lista)}T23:59:59.000-03:00`).getTime() + DIAS_DE_MUESTRA * 24 * HORA_MS);
}

/** ¿Hoy es el día anterior al vencimiento? */
export const venceManana = (vence: Date, ahora: Date) => fechaArgentina(new Date(vence.getTime() - 24 * HORA_MS)) === fechaArgentina(ahora);

/** Dos productos no se pueden llamar igual: "Remera negra", "Remera negra 2". */
export function nombreLibre(nombre: string, usados: string[]): string {
  const tomados = new Set(usados.map((u) => u.toLowerCase()));
  if (!tomados.has(nombre.toLowerCase())) return nombre;
  let i = 2;
  while (tomados.has(`${nombre} ${i}`.toLowerCase())) i++;
  return `${nombre} ${i}`;
}

/** Lo que dijo de un producto ("Remera negra 25 mil", "25000", "Remera talle 42"): qué hay que cambiarle. */
export function cambiosDe(dicho: string): { nombre?: string; precio?: number } {
  const contestado = precioContestado(dicho);
  // Un número chico es un talle o una medida, no un precio.
  const precio = typeof contestado === 'number' && contestado >= PRECIO_MINIMO ? contestado : undefined;
  const nombre = nombreDicho(dicho);
  return { ...(nombre ? { nombre: precio === undefined ? dicho.replace(/\s+/g, ' ').trim().slice(0, 120) : nombre } : {}), ...(precio !== undefined ? { precio } : {}) };
}
const PRECIO_MINIMO = 100;

/** El pie de la foto: el nombre vale si parece un nombre ("Remera negra 25 mil"), no si es un mensaje ("hola, estas son las que vendo"). */
export function cambiosDelPie(pie: string): { nombre?: string; precio?: number } {
  const c = cambiosDe(pie);
  const esNombre = pie.trim().split(/\s+/).length <= 7 && !/[?¿!¡]|\b(hola|buenas|gracias|estas?|estos?|aca|ahi|mando|paso|son|foto|fotos)\b/i.test(pie);
  return { ...(c.nombre && esNombre ? { nombre: c.nombre } : {}), ...(c.precio !== undefined ? { precio: c.precio } : {}) };
}

// ── Textos ──────────────────────────────────────────────────────────────────
// De a uno y cortos, en plural como las plantillas de la captación.

export const PIDE_NOMBRE = 'Dale! ¿Cómo se llama el negocio? Así la muestra sale con su nombre.';

export const PIDE_FOTOS =
  `Genial! Mándenme por acá ${FOTOS_PEDIDAS} fotos de sus productos, una por producto. Con las del celular alcanza.\n\n` +
  'Si quieren que se vea el precio, escríbanlo en la foto. Yo pongo los nombres y en unos minutos les paso el link.';

export const faltanFotos = (tengo: number) => {
  const faltan = FOTOS_MINIMAS - tengo;
  return `Me ${tengo === 1 ? 'llegó 1 foto' : `llegaron ${tengo} fotos`}. Con ${faltan === 1 ? 'una más' : `${faltan} más`} ya se las armo.`;
};

export const armando = (fotos: number) => `Recibí ${fotos} fotos. Dame un par de minutos que la armo.`;

export const PREGUNTA = '¿La dejamos funcionando?';

export interface ProductoMostrado {
  nombre: string;
  precio: number;
}

/** Los mensajes de cuando está lista. El último va con los botones. */
export function muestraLista(o: { negocio: string; url: string; productos: ProductoMostrado[]; vence: Date; dias: number; precio: string }): string[] {
  const sinPrecio = o.productos.some((p) => !p.precio);
  return [
    `Listo! Así quedaría la tienda de ${o.negocio}: ${o.url}`,
    `Los nombres los puse mirando las fotos:\n${enLista(o.productos)}\n\n` +
      (sinPrecio
        ? 'Si quieren que se vean los precios o cambiar un nombre, escríbanme el número, por ejemplo: 1: 25000.'
        : 'Si quieren cambiar un nombre o un precio, escríbanme el número, por ejemplo: 1: 25000.') +
      ' Y si mandan más fotos, las sumo.',
    `Es una muestra: la ve solo quien tenga el link y vence el ${fechaLarga(o.vence)}. Si les gusta, la dejan funcionando con ${o.dias} días gratis, sin tarjeta, y después ${o.precio}.\n\n${PREGUNTA}`,
  ];
}

export const enLista = (productos: ProductoMostrado[]) => productos.map((p, i) => `${i + 1}. ${p.nombre}${p.precio ? `, $${Math.round(p.precio).toLocaleString('es-AR')}` : ''}`).join('\n');

export const sumadas = (cuantas: number, url: string) => `Listo, sumé ${cuantas === 1 ? '1 producto' : `${cuantas} productos`} a la muestra: ${url}\n\n${PREGUNTA}`;
export const cambiada = (url: string) => `Listo, ya está cambiado. Mírenla de nuevo: ${url}\n\n${PREGUNTA}`;
export const NO_ENTRAN_MAS = `En la muestra entran hasta ${MAX_FOTOS} productos. Si la dejan funcionando, después cargan todos los que quieran.\n\n${PREGUNTA}`;
export const DE_NUEVO = 'Acá la tienen de nuevo';
export const SUMAR_FOTOS = 'Para sumar productos, mándenme más fotos por acá.';
export const MUCHO_PEDIDO = 'Hoy estamos armando muchas muestras. Ya tengo sus fotos: se la paso por acá apenas esté.';
export const NO_SE_PUDO = 'Se me complicó armarla. Ya tengo sus fotos: lo vuelvo a intentar y les paso el link por acá.';
export const NO_LA_QUIERE = 'Dale, sin problema. Ya apagué la muestra. Si más adelante quieren verla de nuevo, me escriben por acá.';
export const NO_LA_QUIERE_SIN_FOTOS = 'Dale, sin problema. Si más adelante quieren verla, me escriben por acá.';

/** A «Ver un ejemplo»: el link y, enseguida, la de ellos. */
export const conEjemplo = (demo: string): string[] => [
  `Esta es una tienda de ejemplo, la pueden recorrer como si fueran un cliente: ${demo}`,
  `Y la de ustedes la armo con sus fotos: mándenme ${FOTOS_PEDIDAS} por acá, una por producto, y les paso el link.`,
];

/** A quien preguntó algo antes de mandar las fotos y no siguió, si no lo escribe la IA. */
export const RETOMA_LA_MUESTRA = 'Hola, ¿te quedó alguna duda? Si querés ver cómo quedaría tu tienda, mandanos por acá 5 fotos de tus productos y te la armamos. Es gratis y sin compromiso.';
export const HOLA = 'Hola! ¿Les armo la muestra con sus productos? Es gratis: mandan unas fotos por acá y les paso el link.';
export const SOLO_FOTOS = 'Para la muestra solo puedo usar fotos. ¿Me la mandan como foto?';

// Los seguimientos: cada uno va una sola vez.
export const recordarFotos = (o: { tengo: number; negocio: string | null }) =>
  o.tengo > 0
    ? `Hola, quedó pendiente la muestra${o.negocio ? ` de ${o.negocio}` : ''}. ${faltanFotos(o.tengo)}`
    : `Hola, cuando puedan mándenme las fotos y armo la muestra${o.negocio ? ` de ${o.negocio}` : ''}. Con ${FOTOS_MINIMAS} sacadas con el celular alcanza, no hace falta que estén perfectas.`;
export const RECORDAR_NOMBRE = 'Hola, para armar la muestra me falta saber cómo se llama el negocio.';
export const preguntarQueLesParecio = (o: { negocio: string; url: string; dias: number }) =>
  `Hola, ¿pudieron ver la muestra de ${o.negocio}? ${o.url}\n\nSi les gusta, queda funcionando con ${o.dias} días gratis, sin tarjeta: ya tiene sus productos y le pueden cambiar lo que quieran.\n\n${PREGUNTA}`;
export const avisarQueVence = (o: { negocio: string; url: string; dias: number }) =>
  `Hola, mañana vence la muestra de ${o.negocio}: ${o.url}\n\nSi quieren que quede funcionando son ${o.dias} días gratis, sin tarjeta.\n\n${PREGUNTA}`;

/** Al terminar el alta: qué pasó con lo de la muestra. */
export const productosPasados = (n: number) =>
  `Ya le pasé ${n === 1 ? 'el producto' : `los ${n} productos`} de la muestra, no hace falta cargarlos de nuevo. A los que no tienen precio se lo ponés desde el panel. Ahora te consultan por WhatsApp; si querés que te compren con carrito y pago, también se activa ahí.`;

export const BOTONES_LISTA = [
  { id: BOTON_MUESTRA.DEJARLA, titulo: DEJARLA_FUNCIONANDO },
  { id: DUDA, titulo: TENGO_UNA_DUDA },
];
export const BOTONES_OFERTA = [
  { id: BOTON_MUESTRA.QUIERO, titulo: LES_MANDO_FOTOS },
  { id: BOTON_MUESTRA.EJEMPLO, titulo: VER_UN_EJEMPLO },
  { id: DUDA, titulo: TENGO_UNA_DUDA },
];

const fechaLarga = (d: Date) => d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' });

/** Lo que la IA tiene que saber de la persona cuando pregunta algo con una muestra de por medio. */
export function contextoParaLaIa(o: { estado: 'ofrecida' | 'esperando' | 'lista'; tengo?: number; url?: string; vence?: Date | null }): string {
  if (o.estado === 'lista') {
    return `ya le armaste una muestra de su tienda con sus fotos (${o.url}), que ve solo quien tiene el link${o.vence ? ` y vence el ${fechaLarga(o.vence)}` : ''}. Contestale lo que pregunta, corto. Si le gusta, que escriba «dejarla funcionando» y la terminan por este chat. No le ofrezcas la demo ni armar otra.`;
  }
  const cuantas = o.tengo ? ` Ya mandó ${o.tengo}.` : '';
  return `le ofreciste armarle gratis una muestra de su tienda online con las fotos que mande por este chat: hacen falta ${FOTOS_MINIMAS} o más.${cuantas} No tiene que registrarse, ni cargar nada, ni poner tarjeta. Contestale lo que pregunta, corto, y cerrá recordándole que mande las fotos por acá, salvo que agradezca, se despida o diga que no quiere o que no puede: ahí no se lo recuerdes ni insistas con la muestra. No le ofrezcas la demo ni que la arme solo en la web.`;
}
