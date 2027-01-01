import type { MemberContext } from '../../common/types/auth-context.type';
import { puede, type TareaPos } from './permisos';

// Los correos del punto de venta. Son dos: el de la mañana, uno por persona con todo junto, y el de un cierre que no
// coincide, en el momento. Cada parte se apaga por separado: el dueño para todos (PosConfig.avisosApagados) y cada quien
// para sí (Member.posAvisosApagados). La lista con sus textos está en apps/web/src/modules/pos/datos/avisos.ts; un test
// compara las dos.
//
// El resumen de la semana va por WhatsApp al teléfono del negocio (src/weekly-reports/). El dueño lo apaga en el mismo lugar.
export const AVISO_SEMANA = 'semana';

/** Cada aviso con la tarea que hay que tener para recibirlo: a nadie le llega algo que en el panel no puede ver. null: todos. */
export const AVISOS_POS = {
  /** Una caja que quedó abierta o cerró con diferencia. Quien no ve los cierres recibe solo la que abrió y no cerró. */
  caja: null,
  /** Un cobro que entró y no tiene venta, o Clover desconectado. */
  cobros: 'reportes',
  /** Lo que otra persona anuló o devolvió ayer. */
  anulaciones: 'reportes',
  /** Lo que hay que entregar hoy. */
  encargos: 'productos',
  vencimientos: 'productos',
  /** Lo que bajó de su mínimo. */
  reponer: 'productos',
  /** Los lunes: quién pasó su límite o hace mucho que no se mueve. */
  fiado: 'clientes',
  /** Los lunes: lo que se les debe. */
  proveedores: 'compras',
} as const satisfies Record<string, TareaPos | null>;
export type AvisoPos = keyof typeof AVISOS_POS;
export const CLAVES_AVISOS = Object.keys(AVISOS_POS) as AvisoPos[];
/** Lo que el dueño puede apagar para todo el negocio. */
export const APAGABLES: readonly string[] = [...CLAVES_AVISOS, AVISO_SEMANA];

type Quien = Pick<MemberContext, 'roleName' | 'permissions'>;
/** Los que su rol le deja recibir y el dueño no apagó. */
export const avisosPosibles = (q: Quien, delNegocio: readonly string[]): AvisoPos[] =>
  CLAVES_AVISOS.filter((a) => { const tarea = AVISOS_POS[a]; return !delNegocio.includes(a) && (tarea === null || puede(q, tarea)); });

// ─── El correo de la mañana ──────────────────────────────────────────────────

export interface Fila { nombre: string; dato: string }
/** Una parte del correo. Va solo si trae algo nuevo: lo mismo todos los días se deja de leer. */
export interface Parte {
  aviso: AvisoPos;
  /** Cómo se cuenta en el asunto: «2 encargos». */
  corto: string;
  titulo: string;
  filas: Fila[];
  /** Cuántas quedaron afuera del correo. */
  mas: number;
  /** La sección del panel donde se resuelve (?vista=). */
  vista: string;
  boton: string;
}

export const MAX_FILAS = 10;
export const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
export const cortar = (filas: Fila[]) => ({ filas: filas.slice(0, MAX_FILAS), mas: Math.max(0, filas.length - MAX_FILAS) });

const enLista = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] ?? '');
/** «Kiosco Sol: 2 encargos, 3 productos por vencer y 1 caja sin cerrar». Hasta tres: el resto se ve adentro. */
export function asuntoDeLaManana(negocio: string, partes: Pick<Parte, 'corto'>[]): string {
  const cortos = partes.map((p) => p.corto);
  return `${negocio}: ${enLista(cortos.length > 3 ? [...cortos.slice(0, 2), 'algo más'] : cortos)}`;
}

// ─── Qué es nuevo ────────────────────────────────────────────────────────────

/** Bajó de su mínimo en el último día: ayer estaba por encima. `movio`: la suma de sus entradas y salidas de ese día. */
export const recienFalta = (s: { hay: number; minimo: number; movio: number }): boolean => s.hay <= s.minimo && s.hay - s.movio > s.minimo;

/** Con cuántos días se avisa de un vencimiento: al entrar en la lista del panel, tres días antes y el mismo día. */
export const HITOS_VENCE: readonly number[] = [15, 3, 0];
export const DIAS_VENCE = HITOS_VENCE[0];

const HORA = 60 * 60_000;
/** Un turno largo o de noche no es un olvido. Y a los tres días se deja de repetir. */
export const quedoAbierta = (abiertaEn: Date, ahora: Date): boolean => {
  const horas = (ahora.getTime() - abiertaEn.getTime()) / HORA;
  return horas >= 16 && horas < 88;
};

/** Menos que esto es el redondeo del cambio. */
export const DIFERENCIA_MINIMA = 500;
export const hayDiferencia = (d: number | null): d is number => d !== null && Math.abs(d) >= DIFERENCIA_MINIMA;

const DIAS_QUIETO = 30;
/** Fiado para mirar: pasó su límite, o hace un mes que no compra ni paga. */
export function fiadoParaMirar(c: { saldo: number; limite: number | null; ultimo: Date | null }, ahora: Date): string | null {
  if (c.saldo <= 0) return null;
  if (c.limite !== null && c.saldo > c.limite) return 'pasó su límite';
  const dias = c.ultimo ? Math.floor((ahora.getTime() - c.ultimo.getTime()) / (24 * HORA)) : 0;
  return dias >= DIAS_QUIETO ? `sin moverse hace ${dias} días` : null;
}
