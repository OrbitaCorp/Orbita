// Los planes de Turnos, con los textos que lee el dueño (14/12). La regla y
// los precios por defecto son los de la API (src/subscriptions/planes-turnos.ts):
// los precios vigentes llegan con la oferta pública (getOfertaPublica().turnos)
// y se editan en Superadmin → Precios.
//
// Tres tamaños con el mismo nombre en todos los rubros, porque es lo primero
// que un dueño sabe de su negocio: si atiende solo, con un equipo o si es un
// centro. El plan es solo el tamaño. Lo que Órbita hace sola por el negocio
// (Orbi contestando, "te toca volver", tarjeta de fidelidad, catálogo) es el
// Avanzado, que se suma a cualquier tamaño: quien atiende solo puede querer
// todo. En Centro ya viene. El precio de los planes cambia por grupo de rubros
// (belleza, profesionales con consultorio, que es la familia "Salud", y
// bienestar y clases); el del Avanzado es el mismo en todos los rubros, y sale
// menos en Independiente que en Equipo.
import { ofreceFidelidad } from './avanzado'
import { ofreceCatalogo } from './catalogo'
import { ofreceMembresias } from './membresias'
import type { FamiliaId, RubroTurnos } from '.'

export type GrupoTurnos = 'belleza' | 'profesionales' | 'bienestar'
export type PlanTurnos = 'independiente' | 'equipo' | 'centro'
/** Los nueve precios de los planes y lo que suma el Avanzado, en cualquier rubro: en Equipo (`avanzado`) y en Independiente. */
export type PreciosTurnos = Record<GrupoTurnos, Record<PlanTurnos, number>> & { avanzado: number; avanzadoIndependiente: number }

export const PLANES_TURNOS: PlanTurnos[] = ['independiente', 'equipo', 'centro']
export const GRUPOS_TURNOS: GrupoTurnos[] = ['belleza', 'profesionales', 'bienestar']

export const esPlanTurnos = (v: unknown): v is PlanTurnos => PLANES_TURNOS.includes(v as PlanTurnos)

/** Copia de PRECIOS_TURNOS_POR_DEFECTO de la API: se muestran hasta que llega la oferta (o si la API no responde). */
export const PRECIOS_TURNOS_POR_DEFECTO: PreciosTurnos = {
  belleza: { independiente: 12900, equipo: 24900, centro: 39900 },
  profesionales: { independiente: 15900, equipo: 29900, centro: 49900 },
  bienestar: { independiente: 12900, equipo: 24900, centro: 39900 },
  avanzado: 7000,
  avanzadoIndependiente: 5000,
}

/** El Avanzado viene con Centro, sin pagarlo aparte. */
export const avanzadoIncluido = (plan: PlanTurnos) => plan === 'centro'

/** Lo que suma el Avanzado en cada plan. En Centro no se cobra: ahí va el de Equipo, solo como referencia. */
export const preciosDelAvanzado = (p: Pick<PreciosTurnos, 'avanzado' | 'avanzadoIndependiente'>): Record<PlanTurnos, number> =>
  ({ independiente: p.avanzadoIndependiente, equipo: p.avanzado, centro: p.avanzado })

/** Lo mismo, con lo que manda la API de un negocio. Una anterior trae un solo precio para todos los planes, o ninguno (null). */
export function avanzadoPorPlan(t: { preciosAvanzado?: Record<PlanTurnos, number>; precioAvanzado?: number }): Record<PlanTurnos, number> | null {
  if (t.preciosAvanzado) return t.preciosAvanzado
  return t.precioAvanzado === undefined ? null : { independiente: t.precioAvanzado, equipo: t.precioAvanzado, centro: t.precioAvanzado }
}

/** Lo que sale por mes: el plan y, si se suma y no viene incluido, el Avanzado de ese plan. Igual que montoDeTurnos de la API. */
export const montoTurnos = (precios: Record<PlanTurnos, number>, preciosAvanzado: Record<PlanTurnos, number>, plan: PlanTurnos, avanzado: boolean) =>
  precios[plan] + (avanzado && !avanzadoIncluido(plan) ? preciosAvanzado[plan] : 0)

export const AGENDAS_POR_PLAN: Record<PlanTurnos, number> = { independiente: 1, equipo: 5, centro: 15 }

export const NOMBRE_GRUPO: Record<GrupoTurnos, string> = {
  belleza: 'Belleza y cuidado personal',
  profesionales: 'Profesionales y consultorios',
  bienestar: 'Bienestar y clases',
}

export const NOMBRE_PLAN: Record<PlanTurnos, string> = { independiente: 'Independiente', equipo: 'Equipo', centro: 'Centro' }

export function grupoDeFamilia(f: FamiliaId): GrupoTurnos {
  return f === 'salud' ? 'profesionales' : f === 'belleza' ? 'belleza' : 'bienestar'
}

// Cómo se cuentan las agendas en cada rubro: personas en los que se agenda por
// profesional, espacios en los que se agenda por sala o cabina.
const UNIDAD: Record<string, [string, string]> = {
  barberia: ['barbero', 'barberos'],
  peluqueria: ['estilista', 'estilistas'],
  estilista: ['estilista', 'estilistas'],
  maquillaje: ['maquilladora', 'maquilladoras'],
  estetica: ['cabina', 'cabinas'],
  unas: ['manicura', 'manicuras'],
  pestanas: ['lashista', 'lashistas'],
  depilacion: ['cabina', 'cabinas'],
  spa: ['sala', 'salas'],
  tatuajes: ['artista', 'artistas'],
  clinica: ['consultorio', 'consultorios'],
  electro: ['equipo', 'equipos'],
  clases: ['profe', 'profes'],
}

/** "1 barbero", "hasta 5 barberos", "hasta 15 consultorios". */
export function agendasTxt(rubro: RubroTurnos, plan: PlanTurnos): string {
  const [uno, varios] = UNIDAD[rubro.key] ?? ['profesional', 'profesionales']
  const n = AGENDAS_POR_PLAN[plan]
  return n === 1 ? `1 ${uno}` : `Hasta ${n} ${varios}`
}

// Los rubros que cuentan espacios o equipos, no personas: ahí se pregunta cuántos tiene.
const PREGUNTA_ESPACIOS: Record<string, string> = {
  estetica: '¿Cuántas cabinas tenés?', depilacion: '¿Cuántas cabinas tenés?', spa: '¿Cuántas salas tenés?',
  clinica: '¿Cuántos consultorios tenés?', electro: '¿Cuántos equipos tenés?',
}
/** La única pregunta del alta sobre el plan, con las palabras del rubro. */
export const preguntaTamano = (rubro: Pick<RubroTurnos, 'key'>) => PREGUNTA_ESPACIOS[rubro.key] ?? '¿Cuántos atienden?'

/** La respuesta de cada plan a esa pregunta: "Solo yo", "Hasta 5 barberos", "1 cabina". */
export const tamanoTxt = (rubro: RubroTurnos, plan: PlanTurnos) =>
  plan === 'independiente' && !PREGUNTA_ESPACIOS[rubro.key] ? 'Solo yo' : agendasTxt(rubro, plan)

// El plan que el alta deja marcado en cada rubro: el tamaño más común del
// rubro, no el más caro. Se cambia con un toque.
const RECOMENDADO: Record<string, PlanTurnos> = {
  barberia: 'equipo', peluqueria: 'equipo', estetica: 'equipo', depilacion: 'equipo', spa: 'equipo',
  odonto: 'equipo', 'medicina-estetica': 'equipo', electro: 'equipo',
  'centro-medico': 'centro', clinica: 'centro',
}
export function planRecomendado(rubro: RubroTurnos): PlanTurnos {
  return RECOMENDADO[rubro.key] ?? 'independiente'
}

// A quién le rinde el Avanzado desde el primer mes: los rubros donde el mismo
// cliente vuelve cada tanto o donde el WhatsApp no para. En una sesión de todas
// las semanas (psicología, clases) o un trabajo de una vez (tatuajes), el plan
// solo alcanza, y es lo que se le dice.
const CON_AVANZADO = new Set([
  'estilista', 'unas', 'pestanas', 'podologia', 'nutricion',
  'barberia', 'peluqueria', 'estetica', 'depilacion', 'spa', 'electro',
  'odonto', 'medicina-estetica',
])
export const avanzadoRecomendado = (rubro: Pick<RubroTurnos, 'key'>) => CON_AVANZADO.has(rubro.key)

/** "barbero", "cabina", "profesional": lo que cuenta el plan en ese rubro. */
export const unidadTxt = (rubro: Pick<RubroTurnos, 'key'>) => (UNIDAD[rubro.key] ?? ['profesional'])[0]
/** Uno y varios: ["barbero", "barberos"]. */
export const unidadesTxt = (rubro: Pick<RubroTurnos, 'key'>): [string, string] => UNIDAD[rubro.key] ?? ['profesional', 'profesionales']

/**
 * Qué gana el negocio con cada tamaño, para el alta (PlanDelAlta.tsx). Solo lo
 * que el sistema hace hoy: cuentas con rol (Equipo), comisiones (Ganancias) y la
 * elección del profesional al reservar.
 */
export function ventajasDelTamano(rubro: RubroTurnos, plan: PlanTurnos): string[] {
  if (plan === 'independiente') return sumaDelPlan(rubro, plan)
  if (plan === 'centro') return ['Todo lo del plan Equipo, con más lugar', 'El Avanzado incluido', 'Te ayudamos a cargar tu equipo y tus servicios']
  const porEspacio = !!PREGUNTA_ESPACIOS[rubro.key]
  return [
    porEspacio ? 'Una agenda para cada lugar, con turnos a la vez' : `Cada ${unidadTxt(rubro)} entra con su usuario y ve su propia agenda`,
    porEspacio ? 'Un usuario para cada persona de tu equipo, con su rol' : 'Vos decidís qué puede ver y hacer cada uno, según su rol',
    'Las comisiones y lo que le toca a cada uno, ya calculado',
    ...(porEspacio ? [] : [`Tus ${rubro.familia === 'salud' ? 'pacientes' : 'clientes'} eligen con quién atenderse`]),
  ]
}

/** Si elige un tamaño más chico que el que dijo tener: qué queda afuera. null si le alcanza. */
export function avisoDeTamano(rubro: RubroTurnos, declarado: PlanTurnos | null, elegido: PlanTurnos): string | null {
  if (!declarado || PLANES_TURNOS.indexOf(elegido) >= PLANES_TURNOS.indexOf(declarado)) return null
  const dijo = `Nos dijiste «${tamanoTxt(rubro, declarado)}».`
  if (elegido !== 'independiente') return `${dijo} Con este plan entran ${AGENDAS_POR_PLAN[elegido]}: a los demás no los vas a poder sumar.`
  return PREGUNTA_ESPACIOS[rubro.key]
    ? `${dijo} Con este plan hay una sola agenda: no vas a poder dar dos turnos a la vez, y tu equipo no tiene usuario propio.`
    : `${dijo} Con este plan hay una sola agenda: los demás no tienen usuario ni turnos propios, y no se puede elegir con quién atenderse.`
}

/**
 * Qué suma cada plan sobre el anterior. Lo de todos los planes va aparte
 * (incluyeTodos), así cada tarjeta dice solo lo que la diferencia.
 */
export function sumaDelPlan(rubro: RubroTurnos, plan: PlanTurnos): string[] {
  const clientes = { Paciente: 'pacientes', 'Alumno/a': 'alumnos', Consultante: 'consultantes' }[rubro.cliente] ?? 'clientes'
  if (plan === 'independiente') return ['Tu agenda y tu página de reservas', `Turnos y ${clientes} sin límite`, 'Recordatorios por email y WhatsApp']
  if (plan === 'equipo') return ['Una cuenta para cada uno, con sus permisos', 'Cada uno ve solo su agenda', 'Comisiones y lo que le toca a cada uno']
  // La carga asistida la hace el equipo de Órbita.
  return ['El Avanzado incluido: Orbi contesta tu WhatsApp y saca turnos', 'Te ayudamos a cargar tu equipo y tus servicios']
}

/** Lo que trae el Avanzado en ese rubro (admin/avanzado). Solo lo que ya existe. */
export function sumaDelAvanzado(rubro: Pick<RubroTurnos, 'key' | 'familia'>): string[] {
  return [
    'Orbi contesta tu WhatsApp y saca turnos, también por audio',
    'Aviso de «te toca volver» cuando se cumple el tiempo de cada cliente',
    ...(ofreceFidelidad(rubro) ? ['Tarjeta de fidelidad virtual'] : []),
    ...(ofreceMembresias(rubro) ? ['Membresías: pagan por mes en vez de por turno'] : []),
    'Un QR fijo para tu mostrador',
    ...(ofreceCatalogo(rubro) ? ['Catálogo de tus productos en tu página'] : []),
  ]
}

/**
 * Lo que tiene cualquier plan: se dice una sola vez, abajo de las tarjetas. La regla para quien falta va acá y no en el
 * Avanzado: que no te falten es lo primero que tiene que resolver una agenda.
 */
export const INCLUYE_TODOS = 'En todos los planes: seña con Mercado Pago, lista de espera, regla para quien falta y sin comisión por turno.'

/** Lo que hizo el Avanzado en un período (GET /subscription/turnos-resultados). */
export interface ResultadosAvanzado { mensajes: number; turnos: number; avisos: number; premios: number
  /** Premios canjeados con puntos. Opcional: una API anterior no lo manda. */
  canjes?: number
  /** Pagos de membresías que se anotaron. Una API anterior no lo manda. */
  membresias?: number }

const cuantos = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-AR')} ${n === 1 ? uno : varios}`

/** "Orbi contestó 42 mensajes y sacó 9 turnos. Salieron 4 avisos…". null si todavía no hizo nada: no se muestra un cero. */
export function fraseDeResultados(r: ResultadosAvanzado | null | undefined): string | null {
  if (!r) return null
  const orbi = [
    ...(r.mensajes > 0 ? [`contestó ${cuantos(r.mensajes, 'mensaje', 'mensajes')}`] : []),
    ...(r.turnos > 0 ? [`sacó ${cuantos(r.turnos, 'turno', 'turnos')}`] : []),
  ]
  const frases = [
    ...(orbi.length ? [`Orbi ${orbi.join(' y ')}.`] : []),
    ...(r.avisos > 0 ? [`${r.avisos === 1 ? 'Salió' : 'Salieron'} ${cuantos(r.avisos, 'aviso', 'avisos')} de «te toca volver».`] : []),
    ...(r.premios > 0 ? [`La tarjeta de fidelidad dio ${cuantos(r.premios, 'turno de premio', 'turnos de premio')}.`] : []),
    ...(r.canjes ? [`${r.canjes === 1 ? 'Se canjeó' : 'Se canjearon'} ${cuantos(r.canjes, 'premio', 'premios')} con puntos.`] : []),
    ...(r.membresias ? [`${r.membresias === 1 ? 'Se cobró' : 'Se cobraron'} ${cuantos(r.membresias, 'mes', 'meses')} de membresía.`] : []),
  ]
  return frases.length ? frases.join(' ') : null
}

// ─── El plan en el panel ──────────────────────────────────────────────────────
// La API pone los límites (subscriptions/limites-turnos.ts). Esto es para que el
// panel lo diga antes, en lugar de dejar completar un formulario que va a fallar.

/** El plan de un negocio real, para el panel. */
export interface PlanDelPanel {
  /** El que rige hoy: en la prueba gratis es Centro, aunque haya elegido otro. */
  vigente: PlanTurnos
  /** El que eligió: es el que va a pagar. */
  elegido: PlanTurnos
  /** Lo que sale cada uno por mes en su grupo de rubros. */
  precios: Record<PlanTurnos, number>
  /** El Avanzado: si hoy lo puede usar (contratado, por Centro o por la prueba), si lo contrató y cuánto suma por mes en el plan que eligió. */
  avanzado: { vigente: boolean; elegido: boolean; precio: number }
  /** Solo en los últimos días de la prueba gratis: cuándo termina y lo que hizo el Avanzado. */
  finDePrueba?: { vence: string; resultados: ResultadosAvanzado | null } | null
}

/** Qué decir del plan en una pantalla: `frena` cuando ya no puede sumar, `prueba` cuando puede solo porque está en la prueba. */
export interface AvisoDePlan { tipo: 'frena' | 'prueba'; titulo: string; texto: string }

const pesosPorMes = (n: number) => `$${n.toLocaleString('es-AR')} por mes`
const siguientePlan = (p: PlanTurnos): PlanTurnos | null => PLANES_TURNOS[PLANES_TURNOS.indexOf(p) + 1] ?? null

/** Equipo: en Independiente no hay equipo que sumar. null = nada que decir (o todavía no se sabe el plan: decide la API). */
export function avisoDeEquipo(plan: PlanDelPanel | null | undefined): AvisoDePlan | null {
  if (!plan) return null
  if (plan.vigente === 'independiente') {
    return {
      tipo: 'frena', titulo: 'Sumá a tu equipo con el plan Equipo',
      texto: `Una cuenta para cada uno, con sus permisos, su agenda y sus comisiones. Hasta ${AGENDAS_POR_PLAN.equipo} agendas, ${pesosPorMes(plan.precios.equipo)}.`,
    }
  }
  if (plan.elegido === 'independiente') {
    return {
      tipo: 'prueba', titulo: 'Estás probando el equipo',
      texto: 'Elegiste Independiente, que es para quien atiende solo. Si sumás gente, al terminar la prueba vas a necesitar el plan Equipo.',
    }
  }
  return null
}

/** Avanzado: qué falta para usarlo o, en la prueba, qué pasa cuando termina. null = lo tiene (o todavía no se sabe). */
export function avisoDeAvanzado(plan: PlanDelPanel | null | undefined): AvisoDePlan | null {
  if (!plan) return null
  const { vigente, elegido, precio } = plan.avanzado
  if (!vigente) {
    return {
      tipo: 'frena', titulo: `Sumá el Avanzado por ${pesosPorMes(precio)}`,
      texto: 'Orbi contesta tu WhatsApp y saca turnos, y tus clientes reciben el aviso de que les toca volver. Se suma a tu plan, sin cambiarlo.',
    }
  }
  if (elegido || avanzadoIncluido(plan.elegido)) return null
  return {
    tipo: 'prueba', titulo: 'Estás probando el Avanzado',
    texto: `Viene en la prueba gratis. Cuando termine, te lo podés quedar por ${pesosPorMes(precio)} más o seguir sin él: lo que configuraste no se borra.`,
  }
}

/** Resumen, los últimos días de la prueba: cuándo termina, qué hizo el Avanzado y cuánto sale seguir. */
export function avisoDeFinDePrueba(plan: PlanDelPanel | null | undefined): AvisoDePlan | null {
  if (!plan?.finDePrueba) return null
  const { vence, resultados } = plan.finDePrueba
  const dia = new Date(vence).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' })
  const frase = fraseDeResultados(resultados)
  const { elegido, precio } = plan.avanzado
  const monto = pesosPorMes(plan.precios[plan.elegido] + (elegido && !avanzadoIncluido(plan.elegido) ? precio : 0))
  const sigue = avanzadoIncluido(plan.elegido) ? `Seguís con ${NOMBRE_PLAN[plan.elegido]}, con el Avanzado incluido, por ${monto}.`
    : elegido ? `Seguís con ${NOMBRE_PLAN[plan.elegido]} + Avanzado por ${monto}.`
      : `Elegiste ${NOMBRE_PLAN[plan.elegido]}, ${monto}. Para que Orbi siga contestando, sumá el Avanzado por ${pesosPorMes(precio)} más.`
  return { tipo: 'frena', titulo: `Tu prueba gratis termina el ${dia}`, texto: [...(frase ? [frase] : []), sigue].join(' ') }
}

/** Las agendas (los espacios, en los rubros por sala o cabina) contra el tope del plan. `cuantas`: las que ya tiene. */
export function avisoDeAgendas(plan: PlanDelPanel | null | undefined, cuantas: number): AvisoDePlan | null {
  if (!plan) return null
  const tope = AGENDAS_POR_PLAN[plan.vigente]
  if (cuantas >= tope) {
    const mas = siguientePlan(plan.vigente)
    return {
      tipo: 'frena', titulo: `Tu plan ${NOMBRE_PLAN[plan.vigente]} incluye ${tope === 1 ? '1 agenda' : `hasta ${tope} agendas`}`,
      texto: mas ? `Con ${NOMBRE_PLAN[mas]} tenés hasta ${AGENDAS_POR_PLAN[mas]}, ${pesosPorMes(plan.precios[mas])}.` : 'Si necesitás más, escribinos y lo vemos.',
    }
  }
  const delElegido = AGENDAS_POR_PLAN[plan.elegido]
  if (plan.vigente !== plan.elegido && cuantas > delElegido) {
    return {
      tipo: 'prueba', titulo: `Tenés más de lo que entra en ${NOMBRE_PLAN[plan.elegido]}`,
      texto: `Durante la prueba no hay problema. Para activar tu plan, elegí uno más grande o dejá ${delElegido === 1 ? 'una sola agenda' : `${delElegido} agendas`}.`,
    }
  }
  return null
}
