// Lo que el panel hace con una escritura y cómo la cuenta: fuera de Panel.tsx
// para poder probarlo sin pantalla.
import type { AvisoNav } from '@/design-system/reservas/LayoutPanel'
import type { ISO } from '@/lib/reservas/fechas'
import { cuenta, type Bloqueo, type CalendarioExterno } from '../datos'
import { deCalendario } from '../datos/negocio'
import { HechoConAviso } from '../datos/origen/aviso'

/** El aviso que se va solo (useAviso del kit). */
export type Avisar = (titulo: string, descripcion?: string, variante?: 'success' | 'error') => void

/**
 * Corre una escritura del panel y avisa cómo salió. En la demo es al
 * instante; en un negocio real va a la API y vuelve a cargar, así que se dice
 * "Guardando…" mientras tanto y el resultado lo reemplaza.
 *
 * Devuelve si quedó hecha, para que la pantalla sepa qué hacer después (no
 * vaciar el campo de un enlace que la API rechazó, por ejemplo). Un rechazo
 * se avisa como error, con el motivo de la API. Lo que se hizo con una
 * salvedad (HechoConAviso) también es un aviso de error, pero cuenta como hecho.
 */
export async function ejecutar(accion: () => void | Promise<void>, avisar: Avisar, o: { real: boolean; texto?: string; detalle?: string }): Promise<boolean> {
  if (o.real) avisar('Guardando…')
  try {
    await accion()
    if (o.texto) avisar(o.texto, o.detalle)
    return true
  } catch (e) {
    const motivo = e instanceof Error && e.message ? e.message : 'Probá de nuevo.'
    if (e instanceof HechoConAviso) {
      avisar(e.titulo, motivo, 'error')
      return true
    }
    avisar('No se pudo guardar', motivo, 'error')
    return false
  }
}

/**
 * Cuántos bloqueos de un calendario externo siguen por delante (todavía no terminaron). Los que ya pasaron
 * se conservan como historia para las Estadísticas, pero no son "fechas bloqueadas": no bloquean nada.
 */
export const fechasPorDelante = (bloqueos: Bloqueo[], calendarioId: string, hoy: ISO) =>
  bloqueos.filter(b => b.origen === 'ical' && deCalendario(b, calendarioId) && b.hasta > hoy).length

/**
 * De a una escritura por vez: mientras una está en curso (va a la API y vuelve a cargar), otra no arranca y
 * devuelve false. Sin esto, un doble clic en "Guardar cambios" mandaba dos veces lo mismo, y una cancha o
 * una propiedad nueva se creaba dos veces. Solo para el panel real: en la demo cada escritura es al instante.
 */
export function unaPorVez(): <T>(accion: () => Promise<T>) => Promise<T | false> {
  let enCurso = false
  return async accion => {
    if (enCurso) return false
    enCurso = true
    try {
      return await accion()
    } finally {
      enCurso = false
    }
  }
}

/** Lo que dice la campanita de un calendario conectado: que está al día, o que no se pudo bajar y por qué. */
export function avisoDeCalendario(c: CalendarioExterno, o: { fechas: number; propiedad: string; cuando: string }): Pick<AvisoNav, 'tono' | 'titulo' | 'detalle' | 'cuando'> {
  if (c.error) return { tono: 'aviso', titulo: `${c.nombre}: no se pudo sincronizar`, detalle: [o.propiedad, c.error].filter(Boolean).join(' · '), cuando: o.cuando }
  return { titulo: `${c.nombre}: sincronizado`, detalle: `${cuenta(o.fechas, 'fecha bloqueada', 'fechas bloqueadas')} en ${o.propiedad}`, cuando: o.cuando }
}
