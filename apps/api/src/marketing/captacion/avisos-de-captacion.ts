// Lo que le llega al teléfono del equipo sobre la captación por WhatsApp: los avisos 18, 19 y 21 de la lista de los
// socios (notificaciones-app/avisos-del-equipo.ts, donde está quién los recibe, qué pantalla abren y si suenan). Acá, el
// texto y cuándo se repiten. El correo de siempre, con el detalle, sigue saliendo aparte.

import type { PrismaService } from '../../prisma/prisma.service';
import type { AvisoAlEquipo } from '../../notificaciones-app/avisos-del-equipo';
import { cuantos, enLista } from '../../notificaciones-app/vigilancia/textos';

/** 18. Terminó el lote del día. Uno por día, aunque la tarea que lo manda corra dos veces. */
export function avisoDeLote(fecha: string, n: { enviados: number; leidos: number; respondieron: number; bajas: number }): AvisoAlEquipo {
  return {
    evento: 'captacion_lote',
    titulo: `Captación de hoy: ${cuantos(n.enviados, 'mensaje enviado', 'mensajes enviados')}`,
    cuerpo: `${enLista([cuantos(n.leidos, 'leído', 'leídos'), cuantos(n.respondieron, 'respuesta', 'respuestas'), cuantos(n.bajas, 'baja', 'bajas')])}.`,
    asunto: 'captacion-lote',
    unaVez: `captacion-lote:${fecha}`,
  };
}

// Los códigos de Meta que frenan la captación y que se pueden explicar. El detalle, en inglés, queda en el correo y en el panel.
const RECHAZOS: Readonly<Record<number, string>> = {
  190: 'Se cortó la conexión con WhatsApp',
  368: 'Meta suspendió por un tiempo la cuenta de WhatsApp',
  131031: 'Meta bloqueó la cuenta de WhatsApp',
  131042: 'Meta no pudo cobrar los mensajes: hay que revisar el medio de pago',
  131048: 'Meta limitó los envíos: hubo personas que los bloquearon o los marcaron como spam',
};
export const motivoDelRechazo = (codigo: number) => RECHAZOS[codigo] ?? `Meta rechazó un envío (código ${codigo})`;

/** 19. La captación se frenó sola, con el motivo. Dos corridas a la vez pueden frenarla juntas: sale uno. */
export function avisoDeFreno(motivo: string): AvisoAlEquipo {
  return { evento: 'captacion_frenada', titulo: 'Captación en pausa', cuerpo: `${motivo}.`, asunto: 'captacion-freno', esperaMs: 10 * 60_000 };
}

const CALIDADES = { GREEN: { orden: 3, nombre: 'verde' }, YELLOW: { orden: 2, nombre: 'amarilla' }, RED: { orden: 1, nombre: 'roja' } } as const;
type Calidad = keyof typeof CALIDADES;
const esCalidad = (c: unknown): c is Calidad => typeof c === 'string' && c in CALIDADES;

/** Dónde queda la última calidad que se le vio al número (tabla avisos_equipo_estado). */
export const CLAVE_CALIDAD = 'calidad-del-numero';

/**
 * 21. Meta bajó la calidad del número. Compara con la última que se vio y la deja anotada: avisa solo si bajó. La primera
 * vez no hay con qué comparar, y con lo que Meta todavía no calificó (UNKNOWN) no hace nada.
 *
 * La mira la captación antes de cada envío, y ahí se frena por eso (`frenada`: el aviso ya lo dice); y cada 5 minutos,
 * ConexionesService (notificaciones-app/sistema).
 */
export async function avisoDeCalidad(prisma: PrismaService, calidad: string | null, { frenada }: { frenada: boolean }): Promise<AvisoAlEquipo | null> {
  if (!esCalidad(calidad)) return null;
  const fila = await prisma.avisoEquipoEstado.findUnique({ where: { clave: CLAVE_CALIDAD } });
  const anterior = (fila?.valor as { calidad?: unknown } | null | undefined)?.calidad;
  if (anterior === calidad) return null;
  const valor = { calidad };
  await prisma.avisoEquipoEstado.upsert({ where: { clave: CLAVE_CALIDAD }, create: { clave: CLAVE_CALIDAD, valor }, update: { valor } });
  if (!fila || !esCalidad(anterior) || CALIDADES[calidad].orden > CALIDADES[anterior].orden) return null;
  return {
    evento: 'calidad_del_numero',
    titulo: 'Bajó la calidad del número de WhatsApp',
    cuerpo: `Pasó a ${CALIDADES[calidad].nombre}. ${frenada ? 'La captación ya quedó en pausa.' : 'Conviene pausar los envíos.'}`,
    asunto: CLAVE_CALIDAD,
    // De cuál venía y desde cuándo: con dos corridas a la vez sale uno, y si sube y vuelve a bajar sale otro.
    unaVez: `calidad:${calidad}:${fila.actualizadoEn.getTime()}`,
  };
}
