// Las secciones del panel de Alquileres, por modo, y cómo se lee la URL. Puro
// (sin React ni íconos: los pone Panel.tsx), así se prueba solo.
//
// Contrato de la URL: ?tipo=<modo>&vista=<sección>&tab=<sub-sección de
// Configuración>. Cada modo tiene su barra lateral: lo de hoy (la agenda, qué
// hay libre, la gente o los eventos, los ingresos y, en un alojamiento real,
// las ganancias de Airbnb que se importan), lo que se alquila (las
// canchas, los salones o las propiedades, con sus extras, paquetes y precios),
// las reglas de la reserva (reglas, bloqueos, mensajes, pagos), los calendarios
// externos y la configuración del negocio (datos, horarios, equipo).
//
// Las palabras del grupo de lo que se alquila son las del rubro: "Canchas" en
// un complejo, "Salas" en un estudio de ensayo, "Salones" o "Quinchos" por
// bloque, "Propiedades", "Deptos" o "Cocheras" por período. Sin palabras, las
// del modo.
//
// Los links viejos siguen andando: Configuración tenía adentro Reglas,
// Canchas y extras, Precios, Salón, Propiedades y Calendarios, y hoy cada una
// es una sección; y "salon" (un solo salón) hoy es "salones". resolverRuta
// traduce ?vista=configuracion&tab=reglas a vista=reglas y lo marca con
// `corregir`, para que el panel reescriba la URL.
import type { ModulosElegidos, ModuloId } from '../datos/modulos'
import { modulosOfrecidos, modulosPrendidos, seEsconde } from '../datos/modulos'
import type { Palabras, TipoAlquiler } from '../datos'

export type Vista = 'hoy' | 'reservas' | 'disponibilidad' | 'clientes' | 'eventos' | 'ingresos' | 'ganancias' | 'unidades' | 'extras' | 'horarios' | 'precios' | 'salones' | 'paquetes' | 'propiedades' | 'temporadas' | 'reglas' | 'bloqueos' | 'mensajes' | 'pagos' | 'apariencia' | 'calendarios' | 'configuracion' | 'modulos' | ModuloId
export type TabConfiguracion = 'negocio' | 'horarios' | 'equipo'

export interface SubNav { id: TabConfiguracion; label: string }
export interface SeccionNav { id: Vista; label: string; grupo?: string; subs?: SubNav[] }

const HOY = 'Hoy'
/** En el alojamiento "Hoy" es la primera pantalla: su grupo se llama de otra forma para no repetir. */
const DIA_A_DIA = 'Día a día'
const RESERVAS = 'Reservas'
const TU_NEGOCIO = 'Tu negocio'

/** Las palabras de cada modo cuando el panel no pasa las del rubro (son las de TIPOS, repetidas acá para no importar íconos). */
const DE_FABRICA: Record<TipoAlquiler, Pick<Palabras, 'unidades' | 'clientes'>> = {
  cancha: { unidades: 'canchas', clientes: 'clientes' },
  bloque: { unidades: 'salones', clientes: 'eventos' },
  estadia: { unidades: 'propiedades', clientes: 'huéspedes' },
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * Lo que el panel real (con la API de reservas) todavía no guarda y por eso no
 * muestra: mensajes y la configuración del negocio y del equipo; y, fuera de la
 * estadía, los calendarios externos. Se suman a medida que se conectan (planes
 * 2026-11-23-alquileres-en-produccion y los de canchas C1 a C3: desde C3 los
 * precios por horario los cobra el servidor).
 */
const SIN_API: Vista[] = ['mensajes', 'configuracion']

/**
 * Lo que solo existe con la API: las ganancias de Airbnb se importan de un
 * archivo que lee el servidor, y la demo no tiene nada parecido. Va al lado de
 * Estadísticas, que es donde se ve esa plata, y no adentro de Airbnb (donde
 * estuvo al principio, abajo de los calendarios, y no se encontraba).
 */
const SOLO_API: Vista[] = ['ganancias']

/** `real`: el panel de un negocio de verdad (origen de la API), con solo lo que ya guarda. La demo no lo pasa. */
export function seccionesDe(tipo: TipoAlquiler, palabras: Pick<Palabras, 'unidades' | 'clientes'> = DE_FABRICA[tipo], real = false): SeccionNav[] {
  const todas = todasLasSecciones(tipo, palabras)
  if (!real) return todas.filter(s => !SOLO_API.includes(s.id))
  // Calendarios: en un alojamiento real es la sincronización con Airbnb (lo único que se conecta), y así se llama.
  // Canchas y salones todavía no conectan ninguno.
  const reales = todas
    .filter(s => !SIN_API.includes(s.id) && (s.id !== 'calendarios' || tipo === 'estadia'))
    .map(s => (s.id === 'calendarios' ? { ...s, label: 'Airbnb' } : s))
  if (tipo !== 'cancha') return reales
  // Lo que se alquila por hora necesita su horario (sin horario no hay turnos), y en el panel real
  // Configuración no se muestra: Horarios es una sección propia, después de lo que se alquila y sus precios.
  const ultima = Math.max(reales.findIndex(s => s.id === 'extras'), reales.findIndex(s => s.id === 'precios'))
  return [...reales.slice(0, ultima + 1), { id: 'horarios', label: 'Horarios', grupo: reales[ultima]?.grupo }, ...reales.slice(ultima + 1)]
}

/**
 * Las secciones de siempre más los módulos del subrubro (datos/modulos.ts): sin lo que ahí sobra, con los prendidos en su
 * propio grupo y la pantalla para prenderlos y apagarlos. `conModulos`: false si la API todavía no los tiene.
 */
export function seccionesDelRubro(n: { tipo: TipoAlquiler; rubro: string; modulos?: ModulosElegidos }, palabras?: Pick<Palabras, 'unidades' | 'clientes'>, real = false, conModulos = true): SeccionNav[] {
  const deSiempre = seccionesDe(n.tipo, palabras, real)
  if (!conModulos || !modulosOfrecidos(n.rubro).length) return deSiempre
  const quedan = deSiempre.filter(s => !seEsconde(n.rubro, s.id))
  const modulos: SeccionNav[] = modulosPrendidos(n).map(m => ({ id: m.id, label: m.label, grupo: TU_NEGOCIO }))
  // Después de lo de todos los días y antes de lo que se configura. Donde no hay agenda (por mes), van primero: son el día a día.
  const corte = quedan.findIndex(s => s.grupo !== quedan[0]?.grupo)
  const donde = seEsconde(n.rubro, 'reservas') ? 0 : corte < 0 ? quedan.length : corte
  const lista = [...quedan.slice(0, donde), ...modulos, ...quedan.slice(donde)]
  const config = lista.findIndex(s => s.id === 'configuracion')
  const pantalla: SeccionNav = { id: 'modulos', label: 'Módulos' }
  return config < 0 ? [...lista, pantalla] : [...lista.slice(0, config), pantalla, ...lista.slice(config)]
}

function todasLasSecciones(tipo: TipoAlquiler, palabras: Pick<Palabras, 'unidades' | 'clientes'>): SeccionNav[] {
  const unidades = capital(palabras.unidades)
  const disponibilidad: SeccionNav = { id: 'disponibilidad', label: 'Qué hay libre', grupo: HOY }
  // En la estadía la sección de la plata es Estadísticas (ocupación, canales, Airbnb); en canchas y salones, Ingresos.
  const ingresos: SeccionNav = { id: 'ingresos', label: tipo === 'estadia' ? 'Estadísticas' : 'Ingresos', grupo: HOY }
  const reglas: SeccionNav = { id: 'reglas', label: 'Reglas de reserva', grupo: RESERVAS }
  const mensajes: SeccionNav = { id: 'mensajes', label: 'Recordatorios y mensajes', grupo: RESERVAS }
  const pagos: SeccionNav = { id: 'pagos', label: 'Pagos y señas', grupo: RESERVAS }
  const calendarios: SeccionNav = { id: 'calendarios', label: 'Calendarios (.ics)' }
  // La estadía no tiene horario de apertura (se entra y se sale a la hora de cada propiedad).
  const configuracion: SeccionNav = {
    id: 'configuracion', label: 'Configuración',
    subs: [{ id: 'negocio', label: 'Datos del negocio' }, ...(tipo !== 'estadia' ? [{ id: 'horarios' as const, label: 'Horarios' }] : []), { id: 'equipo', label: 'Equipo' }],
  }
  if (tipo === 'cancha') {
    return [
      { id: 'reservas', label: 'Reservas', grupo: HOY }, disponibilidad, { id: 'clientes', label: capital(palabras.clientes), grupo: HOY }, ingresos,
      { id: 'unidades', label: unidades, grupo: unidades }, { id: 'extras', label: 'Extras', grupo: unidades }, { id: 'precios', label: 'Precios por horario', grupo: unidades },
      reglas, { id: 'bloqueos', label: 'Días bloqueados', grupo: RESERVAS }, mensajes, pagos,
      calendarios, configuracion,
    ]
  }
  if (tipo === 'bloque') {
    return [
      { id: 'reservas', label: 'Calendario', grupo: HOY }, disponibilidad, { id: 'eventos', label: 'Eventos', grupo: HOY }, ingresos,
      { id: 'salones', label: unidades, grupo: unidades }, { id: 'paquetes', label: 'Paquetes', grupo: unidades }, { id: 'extras', label: 'Extras', grupo: unidades },
      reglas, { id: 'bloqueos', label: 'Días bloqueados', grupo: RESERVAS }, mensajes, pagos,
      calendarios, configuracion,
    ]
  }
  return [
    { id: 'hoy', label: 'Hoy', grupo: DIA_A_DIA }, { id: 'reservas', label: 'Calendario', grupo: DIA_A_DIA }, { ...disponibilidad, grupo: DIA_A_DIA }, { id: 'clientes', label: capital(palabras.clientes), grupo: DIA_A_DIA }, { ...ingresos, grupo: DIA_A_DIA },
    { id: 'ganancias', label: 'Ganancias de Airbnb', grupo: DIA_A_DIA },
    { id: 'propiedades', label: unidades, grupo: unidades }, { id: 'temporadas', label: 'Temporadas y precios', grupo: unidades }, { id: 'bloqueos', label: 'Bloqueos', grupo: unidades },
    reglas, mensajes, pagos,
    // Las plantillas del sitio son de alojamiento; canchas y salones tienen la portada de siempre.
    { id: 'apariencia', label: 'Tu sitio', grupo: 'Página web' },
    calendarios, configuracion,
  ]
}

/** Las pestañas que Configuración tenía adentro y hoy son secciones: el link viejo abre la sección nueva. */
const TABS_VIEJAS: Record<string, Vista> = { reglas: 'reglas', unidades: 'unidades', precios: 'precios', salon: 'salones', propiedades: 'propiedades', calendarios: 'calendarios' }
/** Secciones que cambiaron de nombre: "salon" (cuando había uno solo) hoy es "salones". */
const VISTAS_VIEJAS: Record<string, Vista> = { salon: 'salones' }

export interface Ruta {
  vista: Vista
  /** Solo en Configuración: la sub-sección (la primera si la URL no trae ninguna). */
  tab?: TabConfiguracion
  /** La URL pedía algo que ya no existe (o que no existe en este modo): hay que reescribirla con `vista` y `tab`. */
  corregir: boolean
}

/**
 * Si el panel tiene que reescribir la URL. Solo con los datos ya llegados: con
 * la API, mientras carga el modo es de relleno (canchas) y una sección de
 * otro modo (?vista=propiedades) se "corregiría" a Reservas antes de tiempo.
 */
export const debeCorregirRuta = (ruta: Pick<Ruta, 'corregir'>, listo: boolean) => listo && ruta.corregir

/** La pantalla con la que abre el panel: en el alojamiento, lo que pasa hoy; en lo demás, la agenda. */
export const inicioDe = (tipo: TipoAlquiler): Vista => (tipo === 'estadia' ? 'hoy' : 'reservas')

export function resolverRuta(query: { vista?: string | string[]; tab?: string | string[] }, tipo: TipoAlquiler, real = false, secciones = seccionesDe(tipo, undefined, real)): Ruta {
  // Donde la pantalla de siempre no existe (por mes no hay agenda), abre la primera que haya.
  const inicio = secciones.some(s => s.id === inicioDe(tipo)) ? inicioDe(tipo) : secciones[0].id
  const pedida = typeof query.vista === 'string' ? query.vista : ''
  const tab = typeof query.tab === 'string' ? query.tab : ''
  if (pedida === 'configuracion' && Object.hasOwn(TABS_VIEJAS, tab)) {
    const nueva = TABS_VIEJAS[tab]
    return { vista: secciones.some(s => s.id === nueva) ? nueva : inicio, corregir: true }
  }
  const vieja = Object.hasOwn(VISTAS_VIEJAS, pedida)
  const vista = vieja ? VISTAS_VIEJAS[pedida] : pedida
  const seccion = secciones.find(s => s.id === vista)
  if (!seccion) return { vista: inicio, corregir: pedida !== '' }
  if (!seccion.subs) return { vista: seccion.id, corregir: vieja || tab !== '' }
  const sub = seccion.subs.find(s => s.id === tab)
  return { vista: seccion.id, tab: sub?.id ?? seccion.subs[0].id, corregir: tab !== '' && !sub }
}
