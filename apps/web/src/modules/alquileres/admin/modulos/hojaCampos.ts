// Qué se anota en la hoja de cada subrubro y qué tareas se sugieren. Puro.
// Las claves son las que se guardan (y las de datos/ejemplos.ts): cambiar una
// deja lo ya anotado como "otros datos".
import type { DatosDe, EstadoDe } from '../../datos/registros'

export interface CampoDeHoja { id: string; label: string; ayuda?: string; largo?: boolean; opciones?: string[] }
type Molde = { campos: CampoDeHoja[]; tareas: string[] }

const MENU: CampoDeHoja = { id: 'menu', label: 'Menú', largo: true }
const ALERGIAS: CampoDeHoja = { id: 'alergias', label: 'Alergias y comidas especiales', ayuda: 'Preguntalo siempre. Si no hay, escribí «Ninguna».' }
const PERSONAS: CampoDeHoja = { id: 'personas', label: 'Personas' }
const CONTACTO: CampoDeHoja = { id: 'contacto', label: 'Contacto ese día', ayuda: 'Nombre y teléfono.' }
const CUMPLE: Molde = {
  campos: [ALERGIAS, MENU, { id: 'tematica', label: 'Temática' }, { id: 'llegada', label: 'Qué trae la familia', ayuda: 'Torta, cotillón, bebidas.', largo: true }],
  tareas: ['Confirmar cuántos vienen', 'Inflar globos', 'Preparar el menú', 'Preparar la mesa dulce', 'Limpiar baños'],
}
const EMPRESA: Molde = {
  campos: [PERSONAS, { id: 'armado', label: 'Cómo se arma la sala', opciones: ['Auditorio', 'Aula', 'Mesa en U', 'Mesa de directorio'] }, { id: 'empresa', label: 'Empresa' }, { id: 'equipos', label: 'Equipos', ayuda: 'Proyector, micrófonos, rotafolio.', largo: true }],
  tareas: ['Armar la sala', 'Probar pantalla y sonido', 'Dejar agua y café', 'Revisar el aire y las luces'],
}
const GENERAL: Molde = {
  campos: [PERSONAS, CONTACTO, { id: 'detalle', label: 'Qué hay que preparar', largo: true }],
  tareas: ['Limpiar y ordenar', 'Revisar luces y equipos'],
}
const MOLDES: Record<string, Molde> = {
  'salon-cumples': CUMPLE, pelotero: CUMPLE, auditorio: EMPRESA, 'sala-reuniones': EMPRESA,
  'salon-eventos': {
    campos: [ALERGIAS, MENU, { id: 'proveedores', label: 'Proveedores', ayuda: 'Uno por renglón, con su teléfono.', largo: true }, { id: 'cronograma', label: 'Cronograma', ayuda: 'A qué hora va cada cosa.', largo: true }],
    tareas: ['Confirmar cuántos vienen', 'Confirmar proveedores', 'Armar mesas y manteles', 'Prueba de sonido y luces', 'Separar los menús especiales'],
  },
  estudio: {
    campos: [{ id: 'tipo', label: 'Tipo de sesión', opciones: ['Producto', 'Retrato', 'Moda', 'Video', 'Podcast', 'Música'] }, PERSONAS, CONTACTO, { id: 'tecnico', label: 'Técnico o asistente', ayuda: 'Quién va y desde qué hora.' }],
    tareas: ['Montar el fondo', 'Probar luces y sonido', 'Avisar al técnico', 'Dejar agua y café'],
  },
}
export const moldeDeHoja = (rubro: string): Molde => (Object.hasOwn(MOLDES, rubro) ? MOLDES[rubro] : GENERAL)

/** Los campos de ese subrubro y, al final, lo que haya anotado con otra clave: nada de lo guardado se pierde. */
export function camposDeHoja(rubro: string, guardados: Record<string, string>): CampoDeHoja[] {
  const suyos = moldeDeHoja(rubro).campos
  const otros = Object.keys(guardados).filter(k => guardados[k]?.trim() && !suyos.some(c => c.id === k))
  return [...suyos, ...otros.map(id => ({ id, label: id.charAt(0).toUpperCase() + id.slice(1), largo: true }))]
}
export const pideAlergias = (rubro: string) => moldeDeHoja(rubro).campos.includes(ALERGIAS)
/** "Ninguna", "no": se preguntó y no hay. Cualquier otra cosa es una alergia. */
export const sinAlergias = (t: string) => /^(no|no hay|ninguna|ninguno|nada|sin alergias)\.?$/i.test(t.trim())

type Tarea = DatosDe['hoja']['tareas'][number]
export const pendientesDe = (ts: Tarea[]) => ts.filter(t => !t.hecha).length
/** Con tareas, la hoja está lista cuando están todas; sin ninguna, queda como estaba. */
export const estadoDeHoja = (ts: Tarea[], antes: EstadoDe<'hoja'> = 'abierta'): EstadoDe<'hoja'> => (ts.length ? (pendientesDe(ts) ? 'abierta' : 'lista') : antes)
export const alternarTarea = (ts: Tarea[], id: string): Tarea[] => ts.map(t => (t.id === id ? { ...t, hecha: !t.hecha } : t))

/** Los teléfonos escritos en un texto ("DJ Leo 3757 55-0190 · Flores Abril"), con el nombre que tienen adelante. */
export function telefonosDe(texto: string): { nombre: string; telefono: string }[] {
  return texto.split(/[\n·;,]/).flatMap(t => {
    const m = /\+?\d[\d\s()-]{6,}\d/.exec(t)
    return m ? [{ nombre: t.slice(0, m.index).replace(/[\s:–-]+$/, '').trim() || m[0].trim(), telefono: m[0].trim() }] : []
  })
}
