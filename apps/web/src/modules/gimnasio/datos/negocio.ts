// Lo que cambió en la demo de Gimnasio, guardado en el navegador: la
// configuración del negocio, las inscripciones que se hicieron desde el sitio
// o el panel, los check-in, los socios nuevos y sus planes. Sin backend, este
// archivo es el hilo que une el sitio, la reserva, "Mis clases" y el panel.
//
// Dos reglas viven acá, para que valgan igual desde el sitio y desde el panel:
// - La lista de espera avanza sola: cuando alguien cancela una clase llena, el
//   primero que esperaba pasa a reservado; si el dueño le sube el cupo a una
//   clase en la grilla, pasan los que entren en los lugares nuevos.
// - El pack se descuenta al reservar: una clase reservada con el pack resta
//   una; si se cancela a tiempo (antes del plazo del negocio), vuelve. Quien
//   pasa de la lista de espera a reservado también la descuenta.
// Como en la API, nadie pasa de la lista de espera a una clase que ya empezó
// o a un día sin clases: recibiría un lugar que no puede usar.
import { useSyncExternalStore } from 'react'
import { AHORA, COLORES_EQUIPO, HOY, cupoDe, diaBloqueado, inscripcionesDe, lugaresDe, negocioDe, planDe, rubroPorKey, sociosDe, type ClaseSemanal, type EstadoInscripcion, type Inscripcion, type NegocioGym, type Pago, type Plan, type Profe, type Socio } from './index'
import { diaSemana, diasEntre, sumarDias } from '@/lib/reservas/fechas'

export interface DemoGym {
  negocios: Record<string, Partial<NegocioGym>>
  inscripciones: Record<string, Inscripcion[]>
  cambios: Record<string, Partial<Inscripcion>>
  socios: Record<string, Socio[]>
  cambiosSocio: Record<string, Partial<Socio>>
  alta: string | null
}

const INICIAL: DemoGym = { negocios: {}, inscripciones: {}, cambios: {}, socios: {}, cambiosSocio: {}, alta: null }
const CLAVE = 'orbita_gimnasio_demo'

let cache: DemoGym = INICIAL
let leido = false
const oyentes = new Set<() => void>()

// ─── Lo guardado, con la forma que espera la demo ────────────────────────────
// Lo del navegador puede venir de otra versión de la demo o tocado a mano: lo
// que no tiene la forma esperada se descarta pieza por pieza. La demo nunca se
// rompe por un dato raro; a lo sumo, esa pieza vuelve a lo de ejemplo.

type Crudo = Record<string, unknown>
const esObjeto = (x: unknown): x is Crudo => !!x && typeof x === 'object' && !Array.isArray(x)
const esTexto = (x: unknown): x is string => typeof x === 'string'
const esNumero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const ESTADOS: readonly EstadoInscripcion[] = ['reservada', 'asistio', 'ausente', 'cancelada', 'espera']

/** Lo mínimo que tiene que traer cada elemento de las listas del negocio para que las pantallas lo puedan dibujar. */
const FORMA_DEL_NEGOCIO: Record<string, (e: Crudo) => boolean> = {
  actividades: e => esTexto(e.id) && esTexto(e.nombre) && esNumero(e.duracion) && esNumero(e.cupo),
  profes: e => esTexto(e.id) && esTexto(e.nombre),
  clases: e => esTexto(e.id) && esTexto(e.actividadId) && esNumero(e.dia) && esNumero(e.inicio) && esNumero(e.cupo),
  planes: e => esTexto(e.id) && esTexto(e.tipo) && esTexto(e.nombre) && esNumero(e.precio),
  bloqueos: e => esTexto(e.id) && esTexto(e.desde) && esTexto(e.hasta),
  calendariosExternos: e => esTexto(e.id) && esTexto(e.nombre),
}
const OBJETOS_DEL_NEGOCIO = ['apertura', 'dueno', 'mensajes', 'pagos']

function negocioGuardado(x: unknown): Partial<NegocioGym> {
  if (!esObjeto(x)) return {}
  const n: Crudo = { ...x }
  for (const [k, sirve] of Object.entries(FORMA_DEL_NEGOCIO)) {
    if (!(k in n)) continue
    if (Array.isArray(n[k])) n[k] = (n[k] as unknown[]).filter(e => esObjeto(e) && sirve(e))
    else delete n[k]
  }
  for (const k of ['salas', 'galeria']) if (k in n) { if (Array.isArray(n[k])) n[k] = (n[k] as unknown[]).filter(esTexto); else delete n[k] }
  for (const k of OBJETOS_DEL_NEGOCIO) if (k in n && !esObjeto(n[k])) delete n[k]
  return n as Partial<NegocioGym>
}

/** Una lista por rubro, con los elementos que tienen la forma mínima. */
function listasPorRubro<T>(x: unknown, sirve: (e: Crudo) => boolean): Record<string, T[]> {
  if (!esObjeto(x)) return {}
  const out: Record<string, T[]> = {}
  for (const [rubro, lista] of Object.entries(x)) if (Array.isArray(lista)) out[rubro] = lista.filter(e => esObjeto(e) && sirve(e)) as T[]
  return out
}

/** Los cambios por id (de inscripciones o de socios): objetos; un estado que no existe no se aplica. */
function cambiosPorId<T>(x: unknown): Record<string, T> {
  if (!esObjeto(x)) return {}
  const out: Record<string, T> = {}
  for (const [id, c] of Object.entries(x)) {
    if (!esObjeto(c)) continue
    const { estado, ...resto } = c
    out[id] = (estado === undefined || ESTADOS.includes(estado as EstadoInscripcion) ? c : resto) as T
  }
  return out
}

/** Lo guardado en el navegador, como lo usa la demo (ver arriba). */
export function almacenSano(x: unknown): DemoGym {
  if (!esObjeto(x)) return INICIAL
  return {
    negocios: esObjeto(x.negocios) ? Object.fromEntries(Object.entries(x.negocios).map(([r, n]) => [r, negocioGuardado(n)])) : {},
    inscripciones: listasPorRubro<Inscripcion>(x.inscripciones, e => esTexto(e.id) && esTexto(e.claseId) && esTexto(e.fecha) && esTexto(e.socioId) && esTexto(e.creada) && ESTADOS.includes(e.estado as EstadoInscripcion)),
    cambios: cambiosPorId<Partial<Inscripcion>>(x.cambios),
    socios: listasPorRubro<Socio>(x.socios, e => esTexto(e.id) && esTexto(e.nombre) && esTexto(e.telefono)),
    cambiosSocio: cambiosPorId<Partial<Socio>>(x.cambiosSocio),
    alta: esTexto(x.alta) ? x.alta : null,
  }
}

function leer(): DemoGym {
  if (leido) return cache
  leido = true
  try {
    const crudo = window.localStorage.getItem(CLAVE)
    // Sin nada guardado (o si en otra pestaña se reinició la demo), lo de ejemplo.
    cache = crudo ? almacenSano(JSON.parse(crudo)) : INICIAL
  } catch { /* sin almacenamiento o JSON roto: queda lo que había en memoria */ }
  return cache
}

function escribir(n: DemoGym) {
  cache = n
  leido = true
  try {
    if (n === INICIAL) window.localStorage.removeItem(CLAVE)
    else window.localStorage.setItem(CLAVE, JSON.stringify(n))
  } catch { /* cuota llena: queda en memoria */ }
  oyentes.forEach(f => f())
}

function suscribir(f: () => void) {
  oyentes.add(f)
  // Otra pestaña cambió la demo (o la reinició, o se borró todo el almacén: key null): se vuelve a leer.
  const alCambiar = (e: StorageEvent) => { if (e.key === CLAVE || e.key === null) { leido = false; leer(); f() } }
  window.addEventListener('storage', alCambiar)
  return () => { oyentes.delete(f); window.removeEventListener('storage', alCambiar) }
}

export function negocioDelDemo(demo: DemoGym, rubro: string): NegocioGym {
  const n = { ...negocioDe(rubroPorKey(rubro)), ...demo.negocios[rubro] }
  // Un equipo guardado antes de que los profes tuvieran color y actividades ({ id, nombre }) se completa al leer.
  const guardados = n.profes as (Partial<Profe> & Pick<Profe, 'id' | 'nombre'>)[]
  return { ...n, profes: guardados.map((p, i) => ({ color: COLORES_EQUIPO[i % COLORES_EQUIPO.length], actividades: [], ...p })) }
}

export function sociosDelDemo(demo: DemoGym, rubro: string): Socio[] {
  const base = sociosDe(negocioDe(rubroPorKey(rubro)))
  return [...base, ...(demo.socios[rubro] ?? [])].map(s => (demo.cambiosSocio[s.id] ? { ...s, ...demo.cambiosSocio[s.id] } : s))
}

export function inscripcionesDelDemo(demo: DemoGym, rubro: string): Inscripcion[] {
  const n = negocioDe(rubroPorKey(rubro))
  const base = inscripcionesDe(n, sociosDe(n))
  return [...base, ...(demo.inscripciones[rubro] ?? [])].map(i => (demo.cambios[i.id] ? { ...i, ...demo.cambios[i.id] } : i))
}

// ─── El pack ─────────────────────────────────────────────────────────────────

/**
 * Suma `delta` clases por cada lugar de la inscripción a las que le quedan al
 * socio, si la pagó con su pack (quien viene con una amiga usa dos). Devuelve
 * los cambios de socio a guardar (o los mismos si no aplica). Nunca baja de 0
 * ni pasa lo que trae el pack.
 */
function ajustarPack(d: DemoGym, rubro: string, i: Inscripcion, delta: number): Record<string, Partial<Socio>> {
  const socio = sociosDelDemo(d, rubro).find(s => s.id === i.socioId)
  const plan = planDe(negocioDelDemo(d, rubro), i.planId)
  if (!socio || plan?.tipo !== 'pack' || socio.planId !== plan.id || socio.clasesRestantes === null) return d.cambiosSocio
  const restantes = Math.min(plan.clases ?? Infinity, Math.max(0, socio.clasesRestantes + delta * lugaresDe(i)))
  return { ...d.cambiosSocio, [socio.id]: { ...d.cambiosSocio[socio.id], clasesRestantes: restantes } }
}

/** Si una inscripción se cancela antes del plazo del negocio (en horas antes del inicio). */
function aTiempo(n: NegocioGym, i: Inscripcion): boolean {
  const clase = n.clases.find(c => c.id === i.claseId)
  if (!clase) return true
  const horas = diasEntre(HOY, i.fecha) * 24 + (clase.inicio - AHORA) / 60
  return horas >= n.cancelaHastaHoras
}

/** La lista de espera de una clase en una fecha, en orden de llegada. */
export const enEspera = (todas: Inscripcion[], claseId: string, fecha: string) =>
  todas.filter(i => i.claseId === claseId && i.fecha === fecha && i.estado === 'espera').sort((a, b) => a.creada.localeCompare(b.creada) || a.id.localeCompare(b.id))

/**
 * A quién le toca el lugar que deja `la` al liberarse: al primero de la lista de espera, si la clase todavía no empezó
 * y ese día hay clases. Igual que la API (reservas.service.ts, promoverEspera): a quien espera no se le da un lugar
 * que ya no puede usar. Sin lista de espera, a nadie.
 */
export function quienPasa(n: NegocioGym, todas: Inscripcion[], la: Inscripcion): Inscripcion | undefined {
  if (la.estado !== 'reservada' || n.listaDeEspera === false || diaBloqueado(n, la.fecha)) return undefined
  const clase = n.clases.find(c => c.id === la.claseId)
  const empezo = la.fecha < HOY || (la.fecha === HOY && (clase?.inicio ?? 0) <= AHORA)
  return empezo ? undefined : enEspera(todas, la.claseId, la.fecha)[0]
}

/**
 * Los planes que quedan al guardar Planes y precios. El que se quitó pero alguien todavía tiene vigente sigue
 * guardado, apagado y marcado como quitado: a esa persona le vale hasta que venza (con la API, cada alumno guarda la
 * foto de su plan), y ya no se muestra ni se vende.
 */
function conLosQueSiguen(antes: NegocioGym, planes: Plan[], socios: Socio[]): Plan[] {
  const quedan = new Set(planes.map(p => p.id))
  const enUso = antes.planes.filter(p => !quedan.has(p.id) && socios.some(s => s.planId === p.id && !!s.vence && s.vence >= HOY))
  return [...planes, ...enUso.map(p => ({ ...p, activo: false, quitado: true }))]
}

/**
 * Con la grilla nueva ya guardada en `d`: en las clases a las que se les subió
 * el cupo, los primeros de la lista de espera pasan a reservado en las fechas
 * que vienen (hasta donde llega la reserva anticipada, salvo los días sin
 * clases), y su pack se descuenta.
 */
function pasarPorCupoNuevo(d: DemoGym, rubro: string, antes: ClaseSemanal[]): DemoGym {
  const n = negocioDelDemo(d, rubro)
  const agrandadas = n.clases.filter(c => { const vieja = antes.find(x => x.id === c.id); return !!vieja && c.cupo > vieja.cupo })
  if (!agrandadas.length) return d
  let actual = d
  for (let k = 0; k <= n.anticipacionDias; k++) {
    const fecha = sumarDias(HOY, k)
    if (diaBloqueado(n, fecha)) continue
    for (const c of agrandadas.filter(x => x.dia === diaSemana(fecha) && (k > 0 || x.inicio > AHORA))) {
      const todas = inscripcionesDelDemo(actual, rubro)
      const pasan = enEspera(todas, c.id, fecha).slice(0, cupoDe(c, fecha, todas).libres)
      for (const i of pasan) {
        actual = { ...actual, cambios: { ...actual.cambios, [i.id]: { ...actual.cambios[i.id], estado: 'reservada' } }, cambiosSocio: ajustarPack(actual, rubro, i, -1) }
      }
    }
  }
  return actual
}

/**
 * Lo que se puede hacer en la demo. No dependen de React: leen y escriben el
 * almacén directo (por eso se prueban solas, ver __tests__/reglas.test.ts), y
 * useDemoGym las devuelve junto con el estado para que las pantallas se
 * redibujen al cambiar.
 */
export const accionesGym = {
  reiniciar: () => escribir(INICIAL),
  configurar: (rubro: string, cambio: Partial<NegocioGym>) => {
    const d = leer()
    const antes = negocioDelDemo(d, rubro)
    // Un plan quitado que alguien todavía usa sigue guardado hasta que le venza (ver conLosQueSiguen).
    const planes = cambio.planes ? conLosQueSiguen(antes, cambio.planes, sociosDelDemo(d, rubro)) : undefined
    const nuevo: DemoGym = { ...d, negocios: { ...d.negocios, [rubro]: { ...d.negocios[rubro], ...cambio, ...(planes ? { planes } : {}) } } }
    // Si cambió la grilla y alguna clase tiene más cupo, la lista de espera avanza sola.
    escribir(cambio.clases ? pasarPorCupoNuevo(nuevo, rubro, antes.clases) : nuevo)
  },
  /**
   * Una inscripción nueva (reserva o lista de espera), con el socio si es
   * nuevo. Si queda reservada y se paga con el pack, el pack se descuenta.
   */
  inscribir: (rubro: string, i: Inscripcion, socio?: Socio) => {
    const d = leer()
    const nuevo = socio && !(d.socios[rubro] ?? []).some(s => s.id === socio.id) ? socio : undefined
    const socios = nuevo ? { ...d.socios, [rubro]: [...(d.socios[rubro] ?? []), nuevo] } : d.socios
    escribir({
      ...d,
      inscripciones: { ...d.inscripciones, [rubro]: [...(d.inscripciones[rubro] ?? []), i] },
      socios,
      cambiosSocio: i.estado === 'reservada' ? ajustarPack({ ...d, socios }, rubro, i, -1) : d.cambiosSocio,
    })
  },
  /** Un cambio de estado o de datos de una inscripción, sin reglas (check-in, faltó). */
  cambiarInscripcion: (id: string, cambio: Partial<Inscripcion>) => {
    const d = leer()
    escribir({ ...d, cambios: { ...d.cambios, [id]: { ...d.cambios[id], ...cambio } } })
  },
  /**
   * Igual que cambiarInscripcion, pero sabiendo el rubro: si alguien pasa de
   * la lista de espera a reservado ("Darle el lugar"), su pack se descuenta.
   */
  cambiarInscripcionEn: (rubro: string, id: string, cambio: Partial<Inscripcion>) => {
    const d = leer()
    const la = inscripcionesDelDemo(d, rubro).find(i => i.id === id)
    const promovida = la && la.estado === 'espera' && cambio.estado === 'reservada'
    escribir({
      ...d,
      cambios: { ...d.cambios, [id]: { ...d.cambios[id], ...cambio } },
      cambiosSocio: promovida ? ajustarPack(d, rubro, la, -1) : d.cambiosSocio,
    })
  },
  /**
   * Cancela una inscripción. Si la clase estaba llena y hay gente esperando,
   * la primera en la lista pasa a reservada (si la clase todavía no empezó y
   * ese día hay clases: ver quienPasa): así la lista de espera avanza sola.
   * Con pack: cancelada a tiempo, la clase vuelve; la de quien pasa de la lista, se descuenta.
   */
  cancelar: (rubro: string, id: string) => {
    const d = leer()
    const n = negocioDelDemo(d, rubro)
    const todas = inscripcionesDelDemo(d, rubro)
    const la = todas.find(i => i.id === id)
    if (!la) return
    const cambios: Record<string, Partial<Inscripcion>> = { ...d.cambios, [id]: { ...d.cambios[id], estado: 'cancelada' } }
    let cambiosSocio = d.cambiosSocio
    if (la.estado === 'reservada') {
      if (aTiempo(n, la)) cambiosSocio = ajustarPack(d, rubro, la, +1)
      const siguiente = quienPasa(n, todas, la)
      if (siguiente) {
        cambios[siguiente.id] = { ...cambios[siguiente.id], estado: 'reservada' }
        cambiosSocio = ajustarPack({ ...d, cambiosSocio }, rubro, siguiente, -1)
      }
    }
    escribir({ ...d, cambios, cambiosSocio })
  },
  /**
   * Cambia con qué se paga un lugar ya reservado (`planId` es el plan con el que queda: el del socio, la clase suelta
   * o la de prueba). Si sale del pack, la clase vuelve; si entra, se descuenta. En la lista de espera no se toca el pack.
   */
  definirPago: (rubro: string, id: string, pago: Pago, planId: string | null) => {
    const d = leer()
    const la = inscripcionesDelDemo(d, rubro).find(i => i.id === id)
    if (!la) return
    const ocupa = la.estado === 'reservada' || la.estado === 'asistio' || la.estado === 'ausente'
    const sinLaVieja = ocupa ? ajustarPack(d, rubro, la, +1) : d.cambiosSocio
    const conLaNueva = ocupa ? ajustarPack({ ...d, cambiosSocio: sinLaVieja }, rubro, { ...la, planId }, -1) : sinLaVieja
    escribir({ ...d, cambios: { ...d.cambios, [id]: { ...d.cambios[id], pago, planId } }, cambiosSocio: conLaNueva })
  },
  agregarSocio: (rubro: string, s: Socio) => {
    const d = leer()
    escribir({ ...d, socios: { ...d.socios, [rubro]: [...(d.socios[rubro] ?? []), s] } })
  },
  cambiarSocio: (id: string, cambio: Partial<Socio>) => {
    const d = leer()
    escribir({ ...d, cambiosSocio: { ...d.cambiosSocio, [id]: { ...d.cambiosSocio[id], ...cambio } } })
  },
  marcarAlta: (rubro: string | null) => escribir({ ...leer(), alta: rubro }),
}

/** El estado de la demo tal como está ahora, fuera de un componente (las pruebas lo usan). */
export const leerDemo = (): DemoGym => leer()

export function useDemoGym() {
  const demo = useSyncExternalStore(suscribir, leer, () => INICIAL)
  return { demo, ...accionesGym }
}

const sinCambios = () => () => {}

/**
 * Si el almacén ya se leyó del navegador. En una carga completa (recargar,
 * entrar por un link) el primer render es el de la hidratación y usa la foto
 * del servidor, que es el negocio de ejemplo; recién en el render siguiente
 * llega lo guardado. Lo que arma su estado una sola vez con lo que recibe (los
 * formularios de Configuración, la reserva que viene con ?clase=) tiene que
 * esperar a esto o volver a montarse cuando cambia: si no, se queda con el
 * ejemplo y al guardar pisa lo del dueño.
 */
export const useHidratado = () => useSyncExternalStore(sinCambios, () => true, () => false)
