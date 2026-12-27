// Los primeros pasos del panel de Turnos: lo que se le muestra a quien recién crea su negocio, igual que en Tienda
// (ventas/panel/ayuda/primerosPasos.ts) pero con los pasos y las palabras de cada rubro. Lógica pura, sin React: la
// pantalla la arma PrimerosPasosTurnos.tsx.
//
//   servicios → (equipo o espacios) → página → primer turno → cierre → Orbi por WhatsApp → confirmar el email
//
// Qué cambia según el rubro:
//   - por profesional (barbería, psicología) el segundo paso es sumar al equipo; por sala o cabina (estética, spa,
//     clínica), cargar los espacios. Quien eligió el plan Independiente no lo tiene: atiende solo.
//   - las palabras: barberos, lashistas o profes; clientes o pacientes; cabinas, consultorios o equipos.
//   - la seña: si el rubro o el negocio la pide, se dice sobre qué se calcula y dónde se cobra online.
//
// Cuándo un paso está hecho: cuando la persona toca seguir en su pantalla, o cuando hizo algo ahí y se fue. Editar un
// servicio no lo cierra: casi siempre va a querer cambiar otro.
import { espaciosTxt, esSalud, pideSena, type RubroTurnos } from '../datos'
import { clientesTxt } from '../datos/equipo'
import { unidadesTxt, type PlanTurnos } from '../datos/planes'
import type { Vista } from './secciones'

export type PasoTurnos = 'servicios' | 'equipo' | 'espacios' | 'pagina' | 'turno'
const TODOS: readonly PasoTurnos[] = ['servicios', 'equipo', 'espacios', 'pagina', 'turno']

/** Después de los pasos. `fin` = ya no se muestra nada. */
const TRAMOS = ['pasos', 'cierre', 'orbi', 'correo', 'fin'] as const
export type TramoTurnos = (typeof TRAMOS)[number]

// ─── Lo que se recuerda en este dispositivo ─────────────────────────────────

export interface EstadoGuia {
  /** Tocó seguir (o «Ahora no») en ese paso. */
  hechos: PasoTurnos[]
  /** Hizo algo en la pantalla del paso: queda hecho cuando se va de ahí. */
  tocados: PasoTurnos[]
  /** Ya vio la guía: la sigue aunque en el medio le entre su primer turno. */
  enCurso: boolean
  tramo: TramoTurnos
  /** Hasta cuándo (ms) la dejó con «Más tarde». */
  pospuestoHasta: number
  /** ?ayuda=probar: la recorre como si el negocio fuera nuevo, sin mirar lo que ya tiene cargado. No toca ningún dato. */
  probando: boolean
}

export const GUIA_VACIA: EstadoGuia = { hechos: [], tocados: [], enCurso: false, tramo: 'pasos', pospuestoHasta: 0, probando: false }
export const POSPONER_GUIA_MS = 24 * 60 * 60 * 1000

const clave = (negocioId: string) => `orbita:primeros-pasos-turnos:${negocioId}`
const pasosValidos = (v: unknown): PasoTurnos[] => (Array.isArray(v) ? TODOS.filter(p => v.includes(p)) : [])

/** Tolerante: un valor roto vuelve a la guía vacía. */
export function parsearGuia(crudo: string | null): EstadoGuia {
  if (!crudo) return GUIA_VACIA
  try {
    const o = JSON.parse(crudo) as Partial<EstadoGuia> | null
    return {
      hechos: pasosValidos(o?.hechos), tocados: pasosValidos(o?.tocados), enCurso: o?.enCurso === true,
      tramo: TRAMOS.find(t => t === o?.tramo) ?? 'pasos',
      pospuestoHasta: typeof o?.pospuestoHasta === 'number' ? o.pospuestoHasta : 0, probando: o?.probando === true,
    }
  } catch {
    return GUIA_VACIA
  }
}

export function leerGuia(negocioId: string): EstadoGuia {
  try { return parsearGuia(window.localStorage.getItem(clave(negocioId))) } catch { return GUIA_VACIA }
}
export function guardarGuia(negocioId: string, e: EstadoGuia): void {
  try { window.localStorage.setItem(clave(negocioId), JSON.stringify(e)) } catch { /* sin storage, la guía se repite */ }
}

// ─── Qué pasos tiene cada negocio y en cuál va ──────────────────────────────

/** `elegido`: el plan que dijo en el alta (cuántos atienden). null = no se sabe: no se le pide sumar a nadie. */
export function pasosDe(rubro: Pick<RubroTurnos, 'modo'>, elegido: PlanTurnos | null): PasoTurnos[] {
  const conMas = elegido !== null && elegido !== 'independiente'
  return ['servicios', ...(conMas ? [rubro.modo === 'recurso' ? 'espacios' as const : 'equipo' as const] : []), 'pagina', 'turno']
}

export const DONDE: Record<PasoTurnos, { vista: Vista; tab?: string }> = {
  servicios: { vista: 'servicios' }, equipo: { vista: 'equipo' }, espacios: { vista: 'espacios' },
  pagina: { vista: 'configuracion', tab: 'apariencia' }, turno: { vista: 'agenda' },
}

export interface EntradaGuia {
  estado: EstadoGuia
  pasos: PasoTurnos[]
  vista: Vista
  tab?: string
  /** Cuántas agendas (personas o espacios) hay cargadas, si hay turnos y si hay clientes. */
  agendas: number
  hayTurnos: boolean
  hayClientes: boolean
  /** El paso que se acaba de terminar en esta pantalla: el siguiente se ofrece ahí mismo. */
  recien: PasoTurnos | null
  ahora: number
}

export type VistaGuia =
  | { tipo: 'nada' }
  /** Tarjeta que pide el paso, en el Resumen (o donde se terminó el anterior). */
  | { tipo: 'modal'; paso: PasoTurnos }
  /** Franja fina, adentro de la pantalla del paso. */
  | { tipo: 'tira'; paso: PasoTurnos }
  | { tipo: 'cierre' } | { tipo: 'orbi' } | { tipo: 'correo' }

const enSuPantalla = (paso: PasoTurnos, e: Pick<EntradaGuia, 'vista' | 'tab'>) =>
  DONDE[paso].vista === e.vista && (!DONDE[paso].tab || DONDE[paso].tab === e.tab)

export function pasoHecho(paso: PasoTurnos, e: EntradaGuia): boolean {
  if (e.estado.hechos.includes(paso)) return true
  if (paso === 'turno') return !e.estado.probando && e.hayTurnos
  if (enSuPantalla(paso, e)) return false
  if (e.estado.tocados.includes(paso)) return true
  return (paso === 'equipo' || paso === 'espacios') && !e.estado.probando && e.agendas > 1
}

export function decidirGuia(e: EntradaGuia): VistaGuia {
  const { estado } = e
  if (estado.tramo === 'fin') return { tipo: 'nada' }
  // Un negocio que ya venía andando no necesita que le expliquen lo que hace todos los días.
  if (!estado.enCurso && !estado.probando && (e.hayTurnos || e.hayClientes)) return { tipo: 'nada' }
  const aca = e.recien !== null && enSuPantalla(e.recien, e)
  const enInicio = e.vista === 'resumen'
  if (estado.tramo !== 'pasos') return enInicio || (aca && estado.tramo === 'cierre') ? { tipo: estado.tramo } : { tipo: 'nada' }
  const paso = e.pasos.find(p => !pasoHecho(p, e))
  if (!paso) return enInicio || aca ? { tipo: 'cierre' } : { tipo: 'nada' }
  if (enSuPantalla(paso, e)) return { tipo: 'tira', paso }
  if (aca) return { tipo: 'modal', paso }
  return enInicio && estado.pospuestoHasta <= e.ahora ? { tipo: 'modal', paso } : { tipo: 'nada' }
}

// ─── Lo que dice ────────────────────────────────────────────────────────────

export interface CopyPaso {
  /** El nombre corto, en la barra de avance. */
  nombre: string
  titulo: string
  texto: string
  boton: string
  despues: string
  /** La franja, ya en la pantalla. */
  tira: string
  /** El botón de la franja que da por hecho el paso. */
  seguir: string
  /** El botón que se resalta al llegar (data-ayuda). Sin esto, la pantalla queda nítida: hay que leerla. */
  foco?: { objetivo: string; texto: string }
}

export function copyDelPaso(paso: PasoTurnos, rubro: RubroTurnos): CopyPaso {
  const clientes = clientesTxt(rubro)
  if (paso === 'servicios') {
    const ejemplo = rubro.servicios[0]?.nombre
    return {
      nombre: 'Servicios',
      titulo: 'Revisá tus servicios y precios',
      texto: `Es lo que ven tus ${clientes} al reservar${ejemplo ? ` (por ejemplo, «${ejemplo}»)` : ''}. Fijate que el precio sea el tuyo y que la duración alcance: es lo que ocupa cada turno en tu agenda.${pideSena(rubro) ? ' La seña también se calcula sobre ese precio.' : ''}`,
      boton: 'Ver mis servicios', despues: 'Más tarde',
      tira: 'Tocá "Editar" en los que quieras cambiar, o "Nuevo servicio" si falta alguno.',
      seguir: 'Ya están bien',
    }
  }
  if (paso === 'equipo') {
    const [uno, varios] = unidadesTxt(rubro)
    return {
      nombre: 'Equipo',
      titulo: `Sumá ${varios === 'profesionales' ? 'a los demás profesionales' : `a tu equipo de ${varios}`}`,
      texto: `Vos ya estás. Cada ${uno} que sumes tiene su agenda, con sus días y su horario, y recibe un email para entrar y ver sus turnos.`,
      boton: 'Ir a Equipo', despues: 'Ahora no',
      tira: 'Tocá "Invitar miembro" y cargá su nombre y su email. Podés sumar a los que quieras.',
      seguir: 'Seguir',
      foco: { objetivo: 'turnos-invitar', texto: 'Tocá acá para sumar a alguien' },
    }
  }
  if (paso === 'espacios') {
    const espacios = espaciosTxt(rubro)
    return {
      nombre: espacios,
      titulo: `Cargá tus ${espacios.charAt(0).toLowerCase()}${espacios.slice(1)}`,
      texto: `Ya hay uno cargado. Cada espacio es una columna de tu agenda, así nunca se pisan dos turnos en el mismo lugar.`,
      boton: `Ir a ${espacios}`, despues: 'Ahora no',
      tira: 'Agregá los que falten con el botón de arriba, y ponele a cada uno su nombre.',
      seguir: 'Seguir',
      foco: { objetivo: 'turnos-espacio', texto: 'Tocá acá para agregar otro' },
    }
  }
  if (paso === 'pagina') {
    return {
      nombre: 'Tu página',
      titulo: 'Elegí cómo se ve tu página',
      texto: `Es donde reservan tus ${clientes}. Hay plantillas pensadas para ${rubro.label.toLowerCase()}: elegí una, y si querés ponele tu foto y tu color.`,
      boton: 'Elegir una plantilla', despues: 'Ahora no',
      tira: 'Elegí una plantilla y tocá "Guardar cambios" para publicarla.',
      seguir: 'Dejarla como está',
    }
  }
  return {
    nombre: 'Primer turno',
    titulo: 'Agendá tu primer turno',
    texto: `Cargá el próximo que tengas con ${esSalud(rubro) ? 'un paciente' : 'un cliente'}. Si todavía no hay ninguno, hacé uno de prueba a tu nombre para ver cómo queda, y después lo cancelás.`,
    boton: 'Agendar un turno', despues: 'Ahora no',
    tira: 'Tocá "Nuevo turno" (en el celular, el + de abajo) o un horario libre de la agenda.',
    seguir: 'Ahora no',
    foco: { objetivo: 'turnos-nuevo', texto: 'Tocá acá para agendarlo' },
  }
}

/** El cierre: lo que más va a usar. Los nombres son los del menú (lo comprueba el test). */
export function copyDelCierre(rubro: RubroTurnos, elegido: PlanTurnos | null) {
  const solo = elegido === null || elegido === 'independiente'
  return {
    titulo: 'Ya tenés lo principal',
    texto: 'Pasales tu link de reservas y empezá a recibir turnos. Esto es lo que más vas a usar, y está en el menú.',
    puntos: [
      { nombre: 'Agenda', texto: 'Tus turnos por día, semana o mes.' },
      { nombre: esSalud(rubro) ? 'Pacientes' : 'Clientes', texto: 'La ficha de cada uno, con su historial.' },
      { nombre: 'Ganancias', texto: solo ? 'Lo que facturaste y tus gastos.' : 'Lo que facturó cada uno y lo que le toca cobrar.' },
      ...(pideSena(rubro) ? [{ nombre: 'Pagos', texto: 'Conectá Mercado Pago y la seña se paga al reservar.' }] : []),
      { nombre: 'Recordatorios y mensajes', texto: 'El aviso antes del turno, para que no se olviden.' },
      { nombre: 'Reglas de reserva', texto: `Con cuánta anticipación reservan${pideSena(rubro) ? ', la seña' : ''} y hasta cuándo cancelan.` },
      { nombre: 'Configuración', texto: 'Tus horarios, los días que no abrís y tu plan.' },
    ],
  }
}

/** Orbi por WhatsApp, con ejemplos del rubro. */
export function copyDeOrbi(rubro: RubroTurnos) {
  const ejemplo = rubro.servicios[0]?.nombre ?? 'un servicio'
  return {
    titulo: 'Manejá tu agenda por WhatsApp',
    texto: 'Escribile a Orbi, el asistente de Órbita, como le escribirías a un empleado. Te reconoce por el celular que cargaste, y antes de cambiar algo te pide que lo confirmes.',
    puntos: [
      { nombre: 'Preguntale', texto: '«¿Qué turnos tengo mañana?»' },
      { nombre: 'Avisale', texto: '«El viernes a la tarde no atiendo»' },
      { nombre: 'Pedile', texto: `«Cambiá el precio de ${ejemplo}»` },
    ],
  }
}
