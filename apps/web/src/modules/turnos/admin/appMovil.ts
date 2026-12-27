// El panel de Turnos como app en el celular: qué pestañas lleva la barra de abajo, cuál está activa, en qué
// pantallas se ve y adónde lleva la flecha del encabezado. Módulo puro (sin React), como el de Tienda
// (layouts/components/appMovil.ts). Lo dibuja LayoutPanel (prop `app`) y lo arma PanelTurnos.
//
// La barra tiene Resumen, Agenda, el "+", la gente (clientes o pacientes) y Más. Lo que no está en la barra
// cuelga de Más. En los formularios de configuración no hay barra: ahí manda su botón de guardar.
import type { Vista } from './secciones'

/** Las secciones y, además, la pantalla "Más" (?vista=mas): solo existe en el celular. */
export type PantallaApp = Vista | 'mas'

/** Qué va en el lugar de los clientes si su rol no los ve: lo primero de esta lista que sí vea. */
const TERCERA: Vista[] = ['clientes', 'ganancias', 'servicios', 'equipo']

/** Las pestañas de la barra para lo que ve quien mira, en orden. "Más" va siempre: ahí está cerrar sesión. */
export function pestanasDe(visibles: Vista[]): PantallaApp[] {
  const tercera = TERCERA.find(v => visibles.includes(v))
  return [...(['resumen', 'agenda'] as const).filter(v => visibles.includes(v)), ...(tercera ? [tercera] : []), 'mas']
}

export const pestanaActiva = (pantalla: PantallaApp, visibles: Vista[]): PantallaApp => (pestanasDe(visibles).includes(pantalla) ? pantalla : 'mas')

const FORMULARIOS: PantallaApp[] = ['reglas', 'mensajes', 'pagos', 'configuracion']

/** ¿Va la barra de abajo? `enFuncion`: hay abierta una función del Avanzado, que también es un formulario. */
export const conBarra = (pantalla: PantallaApp, enFuncion = false): boolean => !FORMULARIOS.includes(pantalla) && !(pantalla === 'avanzado' && enFuncion)

/** Adónde vuelve la flecha del encabezado, o null en la entrada de una pestaña. */
export function volverA(pantalla: PantallaApp, visibles: Vista[], enFuncion = false): PantallaApp | null {
  if (pantalla === 'avanzado' && enFuncion) return 'avanzado'
  return pestanasDe(visibles).includes(pantalla) ? null : 'mas'
}

/** Lo que se puede crear desde el "+", y en qué sección se abre su formulario (el turno se abre donde se esté). */
export type Alta = 'cliente' | 'servicio' | 'gasto' | 'persona' | 'espacio'
export const SECCION_DE_ALTA: Record<Alta, Vista> = { cliente: 'clientes', servicio: 'servicios', gasto: 'ganancias', persona: 'equipo', espacio: 'espacios' }

/** Qué ofrece el "+": solo lo que esta persona puede hacer y su plan permite. `puede` sale de los mismos permisos que los botones de cada pantalla. */
export const altasDe = (visibles: Vista[], puede: Record<Alta, boolean>): Alta[] =>
  (Object.keys(SECCION_DE_ALTA) as Alta[]).filter(a => puede[a] && visibles.includes(SECCION_DE_ALTA[a]))
