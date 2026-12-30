import {
  useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type KeyboardEvent as TeclaEvent, type ReactNode,
} from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import {
  ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Copy, Plus, Save, Undo2, X,
} from 'lucide-react'
import { Chip, Empty, ErrorBox, PageHeader, btnGhost, btnPrimary, inputStyle } from './ui'
import { inline, MarkdownInforme, MD_CSS, srcSeguro } from './MarkdownInforme'
import CrearNegocioAlquileres from './CrearNegocioAlquileres'
import { CICLO, PERSONAS, PLANES, type ConPlan, type Persona, type PlanModulo, type Tarea } from './modulos/plan'
import { AVISO_SESION, ENTRADAS, type Entrada, type TipoEntrada } from './modulos/entradas'
import { DECISIONES } from './modulos/decisiones'
import { CARPETAS_COMPARTIDAS, REGLAS_COMPARTIDO } from './modulos/compartido'
import { AVISOS_MODULO, COMO_SE_TRABAJA } from './modulos/reglas'
import { accionesModulos, idTarea, useEstadoModulos, type EstadoModulos, type Horizonte } from './modulos/estado'

// Módulos (super admin → Interno → Módulos): el plan de trabajo de los módulos
// nuevos (Turnos, Gimnasio y Alquileres), su auditoría y sus decisiones.
//
// Solo visual, sin API (pedido de Ale, 26/10/2026): los datos son archivos de
// la web, en ./modulos/ (plan.ts, entradas.ts y decisiones.ts), y lo que cada
// uno tilda, confirma o carga, y el horizonte elegido, queda en su navegador
// (estado.ts). La pantalla lo avisa: "Se guarda en este navegador".
//
// Reglas:
//   - Una tarea se tilda solo con su entrada de auditoría.
//   - Una entrada generada en sesión queda "Pendiente de confirmación" hasta
//     que la confirma su responsable, y confirmarla tilda las tareas que
//     documenta: es el mismo "lo hice yo", no hay que decirlo dos veces. Una
//     entrada con `confirmada` en el código está confirmada para todos.
//   - Una decisión abierta (decisiones.ts) no se confirma: la decide quien
//     figura, y entonces pasa a entradas.ts como decisión tomada.
//   - En 1 mes las tareas se reubican por `semana1m` y las que quedan afuera
//     van a "Queda para el próximo ciclo"; lo hecho no se pierde al cambiar.
//   - El estado de cada semana (pendiente, en curso, hecha, atrasada) sale de
//     sus tareas; no se guarda en ningún lado.
//
// Vive en la URL como el resto del superadmin:
// ?seccion=modulos&modulo=gimnasio&vista=auditoria.

type Slug = 'tienda' | ConPlan
type Vista = 'plan' | 'auditoria' | 'resumen'
type EstadoTarea = 'hecha' | 'por-confirmar' | 'pendiente'

export interface DefModulo { slug: Slug; nombre: string; persona: Persona | null }

// El orden de las tarjetas. Tienda no tiene plan: ya está en producción.
const MODULOS: DefModulo[] = [
  { slug: 'tienda', nombre: 'Tienda', persona: null },
  { slug: 'turnos', nombre: 'Turnos', persona: 'Mateo' },
  { slug: 'gimnasio', nombre: 'Gimnasio', persona: 'Ale' },
  { slug: 'alquileres', nombre: 'Alquileres', persona: 'Alan' },
]
const esConPlan = (v: unknown): v is ConPlan => v === 'turnos' || v === 'gimnasio' || v === 'alquileres'

const VISTAS: { id: Vista; label: string }[] = [
  { id: 'plan', label: 'Plan' },
  { id: 'auditoria', label: 'Auditoría' },
  { id: 'resumen', label: 'Resumen' },
]

// El tipo de cada entrada. Las decisiones son las tomadas (entradas.ts) y las
// abiertas (decisiones.ts): las dos van en el mismo filtro.
const TIPOS: { id: TipoEntrada; label: string; filtro: string }[] = [
  { id: 'tarea', label: 'Tarea', filtro: 'Tarea hecha' },
  { id: 'diseño', label: 'Diseño', filtro: 'Cambio de diseño' },
  { id: 'decisión', label: 'Decisión', filtro: 'Decisión' },
]

// ─── Fechas (ISO AAAA-MM-DD, siempre en UTC para no correrse un día) ─────────

const DIA_MS = 86_400_000
const RE_ISO = /^\d{4}-\d{2}-\d{2}$/
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

function aUtc(iso: string): number {
  const [a, m, d] = iso.split('-').map(Number)
  return Date.UTC(a, m - 1, d)
}
function sumarDias(iso: string, n: number): string {
  return new Date(aUtc(iso) + n * DIA_MS).toISOString().slice(0, 10)
}
function diasEntre(desde: string, hasta: string): number {
  return Math.round((aUtc(hasta) - aUtc(desde)) / DIA_MS)
}
// Lunes = 0 … domingo = 6. El 1/1/1970 fue jueves.
function indiceDia(iso: string): number {
  return (Math.floor(aUtc(iso) / DIA_MS) + 3) % 7
}
const lunesDe = (inicio: string, semana: number) => sumarDias(inicio, (semana - 1) * 7)
const corta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const larga = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const conDia = (iso: string) => `${DIAS_LARGOS[indiceDia(iso)]} ${larga(iso)}`

// "Hoy" en el navegador. Sale de un store externo y no de un new Date() en el
// render: en el servidor no hay hoy (null → "…" hasta hidratar) y la regla de
// pureza del React Compiler no se rompe. Se vuelve a mirar cada minuto, así
// una pestaña que queda abierta de un día para otro se pone al día sola.
function hoyLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function suscribirHoy(avisar: () => void) {
  const id = window.setInterval(avisar, 60_000)
  return () => window.clearInterval(id)
}
const hoyServidor = () => null

// El aviso con que nace toda entrada generada en sesión (AVISO_SESION, en
// entradas.ts). Es texto fijo del informe: una vez confirmada la entrada,
// "pendiente de confirmación" ya no es cierto.
const AVISO_CONFIRMADA = '> **Generada en sesión y confirmada por el responsable.**'
export function informeVisible(informe: string, confirmada: boolean): string {
  return confirmada ? informe.replace(AVISO_SESION, AVISO_CONFIRMADA) : informe
}

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// ─── Modelo derivado de un módulo ─────────────────────────────────────────────

// Todas las entradas: las del código (entradas.ts y decisiones.ts) y las
// cargadas en este navegador. Si una cargada acá repite la key de una del
// código, vale la del código.
export function todasLasEntradas(estado: EstadoModulos): Entrada[] {
  const delCodigo = [...ENTRADAS, ...DECISIONES]
  const keys = new Set(delCodigo.map((e) => e.key))
  return [...delCodigo, ...estado.nuevas.filter((e) => !keys.has(e.key))]
}

// Confirmada para todos (en el código) o en este navegador; null = pendiente.
export interface Confirmacion { dia: string; local: boolean }
export function confirmacionDe(e: Entrada, estado: EstadoModulos): Confirmacion | null {
  if (e.abierta) return null
  if (e.confirmada) return { dia: e.confirmada, local: false }
  const dia = estado.confirmadas[e.key]
  return dia ? { dia, local: true } : null
}

export interface DatosModulos { planes: PlanModulo[]; entradas: Entrada[]; estado: EstadoModulos }

interface TareaVista {
  // La tarea con su `auditoria` resuelta: la del plan o la vinculada en este navegador.
  tarea: Tarea
  hecha: boolean
  // Hecha para todos: su entrada está confirmada en el código.
  fija: boolean
  // Fecha y semana en el horizonte elegido; null = fuera del ciclo de 1 mes.
  dia: string | null
  semana: number | null
  entrada: Entrada | null
  // Su entrada ya está confirmada (en el código o en este navegador).
  confirmada: boolean
  estado: EstadoTarea
  atraso: number
}

interface Semana { n: number; titulo: string; desde: string; hasta: string; tareas: TareaVista[]; comprimidas: number[] }

interface Modulo {
  def: DefModulo
  plan: PlanModulo | null
  horizonte: Horizonte
  fin: string
  semanas: Semana[]
  // Las tareas que entran en el horizonte elegido, y todas (con las de afuera).
  tareas: TareaVista[]
  todas: TareaVista[]
  fuera: TareaVista[]
  entradas: Entrada[]
  abiertas: Entrada[]
  hechas: number
  porConfirmar: number
  atrasadas: TareaVista[]
  diasAtraso: number
}

function vistaDeTarea(base: Tarea, modulo: ConPlan, horizonte: Horizonte, porKey: Map<string, Entrada>, estado: EstadoModulos, hoy: string | null): TareaVista {
  const auditoria = base.auditoria ?? estado.vinculos[idTarea(modulo, base.id)]
  const tarea = auditoria ? { ...base, auditoria } : base
  // Una decisión abierta no documenta tareas: si alguna apuntara a una, no cuenta.
  const encontrada = auditoria ? (porKey.get(auditoria) ?? null) : null
  const entrada = encontrada && !encontrada.abierta ? encontrada : null
  const fija = !!entrada?.confirmada
  const hecha = fija || estado.tildadas[idTarea(modulo, base.id)] === true
  const confirmada = !!entrada && (!!entrada.confirmada || !!estado.confirmadas[entrada.key])
  const est: EstadoTarea = hecha ? 'hecha' : entrada ? 'por-confirmar' : 'pendiente'
  let dia: string | null = base.dia
  let semana: number | null = base.semana
  if (horizonte === '1m') {
    // En 1 mes la tarea va a su semana1m, el mismo día de la semana.
    semana = base.semana1m
    dia = semana === null ? null : sumarDias(lunesDe(CICLO.lunes, semana), indiceDia(base.dia))
  }
  // Atrasada = sin hacer ni documentar y con la fecha ya pasada. Lo
  // documentado en sesión ya está hecho: le falta la firma, no el trabajo.
  const atraso = est === 'pendiente' && dia && hoy && dia < hoy ? diasEntre(dia, hoy) : 0
  return { tarea, hecha, fija, dia, semana, entrada, confirmada, estado: est, atraso }
}

export function armarModulo(def: DefModulo, datos: DatosModulos, hoy: string | null): Modulo {
  const plan = datos.planes.find((p) => p.modulo === def.slug) ?? null
  const horizonte: Horizonte = plan ? (datos.estado.horizonte[plan.modulo] ?? '2m') : '2m'
  const fin = horizonte === '1m' ? CICLO.fin1m : CICLO.fin2m
  const porKey = new Map(datos.entradas.map((e) => [e.key, e]))
  const entradas = datos.entradas
    .filter((e) => e.modulo === def.slug)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.titulo.localeCompare(b.titulo))
  const todas = plan ? plan.tareas.map((t) => vistaDeTarea(t, plan.modulo, horizonte, porKey, datos.estado, hoy)) : []
  const tareas = todas.filter((t) => t.semana !== null)
  const cantidad = Math.max(1, Math.ceil((diasEntre(CICLO.lunes, fin) + 1) / 7))
  const titulos = plan ? (horizonte === '1m' ? plan.semanas1m : plan.semanas) : []
  const semanas: Semana[] = []
  for (let n = 1; n <= cantidad; n++) {
    const desde = lunesDe(CICLO.lunes, n)
    const deLaSemana = tareas
      .filter((t) => t.semana === n)
      .sort((a, b) => (a.dia ?? '').localeCompare(b.dia ?? '') || a.tarea.dia.localeCompare(b.tarea.dia))
    const comprimidas = Array.from(new Set(deLaSemana.map((t) => t.tarea.semana).filter((s) => s !== n))).sort((a, b) => a - b)
    semanas.push({ n, titulo: titulos[n - 1]?.trim() || `Semana ${n}`, desde, hasta: sumarDias(desde, 4), tareas: deLaSemana, comprimidas })
  }
  const atrasadas = tareas.filter((t) => t.atraso > 0).sort((a, b) => b.atraso - a.atraso)
  return {
    def, plan, horizonte, fin, semanas, tareas, todas, entradas, atrasadas,
    fuera: todas.filter((t) => t.semana === null),
    abiertas: entradas.filter((e) => e.abierta),
    hechas: tareas.filter((t) => t.estado === 'hecha').length,
    porConfirmar: tareas.filter((t) => t.estado === 'por-confirmar').length,
    diasAtraso: atrasadas[0]?.atraso ?? 0,
  }
}

type EstadoSemana = 'hecha' | 'atrasada' | 'en-curso' | 'pendiente'
// El primer día visible de una semana: la primera del ciclo arranca un jueves
// (CICLO.inicio) aunque se cuente desde su lunes.
const primerDia = (s: Semana) => (s.desde < CICLO.inicio ? CICLO.inicio : s.desde)
export function estadoSemana(s: Semana, hoy: string | null): EstadoSemana {
  if (s.tareas.length > 0 && s.tareas.every((t) => t.estado === 'hecha')) return 'hecha'
  if (s.tareas.some((t) => t.atraso > 0)) return 'atrasada'
  if (s.tareas.some((t) => t.estado !== 'pendiente') || (hoy !== null && hoy >= primerDia(s) && hoy <= s.hasta)) return 'en-curso'
  return 'pendiente'
}
const ESTADO_SEMANA: Record<EstadoSemana, { label: string; tone: 'green' | 'amber' | 'blue' | 'gray' }> = {
  hecha: { label: 'Hecha', tone: 'green' },
  atrasada: { label: 'Atrasada', tone: 'amber' },
  'en-curso': { label: 'En curso', tone: 'blue' },
  pendiente: { label: 'Pendiente', tone: 'gray' },
}

// La próxima semana con algo sin hacer que todavía no terminó.
export function proximoHito(m: Modulo, hoy: string | null): Semana | null {
  const abiertas = m.semanas.filter((s) => s.tareas.some((t) => t.estado !== 'hecha'))
  return abiertas.find((s) => hoy === null || s.hasta >= hoy) ?? abiertas[0] ?? null
}

// ─── Pestaña ──────────────────────────────────────────────────────────────────

interface Guardar { tarea: Tarea | null; entrada: Entrada }

export function TabModulos() {
  const router = useRouter()
  const hoy = useSyncExternalStore(suscribirHoy, hoyLocal, hoyServidor)
  const estado = useEstadoModulos()
  const entradas = todasLasEntradas(estado)
  const modulos = MODULOS.map((def) => armarModulo(def, { planes: PLANES, entradas, estado }, hoy))

  const abierto = esConPlan(router.query.modulo) ? router.query.modulo : null
  const vista: Vista = router.query.vista === 'auditoria' || router.query.vista === 'resumen' ? router.query.vista : 'plan'
  const ir = (modulo: ConPlan | null, v: Vista = 'plan') => {
    const q = modulo ? `&modulo=${modulo}${v !== 'plan' ? `&vista=${v}` : ''}` : ''
    void router.push(`/superadmin?seccion=modulos${q}`, undefined, { shallow: true })
  }

  // Al volver a la lista (con "Volver a Módulos" o con Atrás) el foco va a la
  // tarjeta del módulo de donde se venía: si no, caía en <body> y con teclado
  // o lector de pantalla había que arrancar de nuevo desde arriba.
  const anteriorRef = useRef<ConPlan | null>(null)
  useEffect(() => {
    if (!abierto && anteriorRef.current) document.getElementById(`mo-abrir-${anteriorRef.current}`)?.focus()
    anteriorRef.current = abierto
  }, [abierto])

  // Confirmar una entrada tilda las tareas que documenta, en cualquier plan.
  const confirmar = (e: Entrada) => {
    const tareas = modulos.flatMap((m) => m.todas.filter((t) => t.tarea.auditoria === e.key).map((t) => ({ modulo: m.def.slug as ConPlan, id: t.tarea.id })))
    accionesModulos.confirmar(e.key, hoy ?? hoyLocal(), tareas)
  }
  const tildar = (modulo: ConPlan, t: TareaVista, hecha: boolean) => {
    // Tildar una tarea cuya entrada sigue pendiente es confirmarla: se hace
    // por la entrada, que tilda la tarea de paso.
    if (hecha && t.entrada && !t.confirmada) return confirmar(t.entrada)
    accionesModulos.tildar(modulo, t.tarea.id, hecha)
  }
  // Alta desde la hoja: la entrada nace pendiente, como las de sesión, y si
  // vino de una tarea, la tarea queda vinculada (documentada, falta confirmar).
  const guardarEntrada = (modulo: ConPlan, { tarea, entrada }: Guardar) =>
    accionesModulos.agregar(entrada, tarea ? { modulo, id: tarea.id } : undefined)

  const actual = abierto ? modulos.find((m) => m.def.slug === abierto) : undefined

  return (
    <div className="sa-pantalla">
      <style>{MD_CSS}</style>

      {actual ? (
        <VistaModulo
          modulo={actual}
          vista={vista}
          hoy={hoy}
          estado={estado}
          keysUsadas={new Set(entradas.map((e) => e.key))}
          onIr={(v) => ir(actual.def.slug as ConPlan, v)}
          onVolver={() => ir(null)}
          onHorizonte={(h) => accionesModulos.horizonte(actual.def.slug as ConPlan, h)}
          onTildar={(t, hecha) => tildar(actual.def.slug as ConPlan, t, hecha)}
          onConfirmar={confirmar}
          onDesconfirmar={(e) => accionesModulos.desconfirmar(e.key)}
          onGuardarEntrada={(g) => guardarEntrada(actual.def.slug as ConPlan, g)}
        />
      ) : (
        <>
          <div className="pr-cab">
            <PageHeader title="Módulos" />
            <AvisoGuardado />
          </div>
          {/* Primero lo que se está construyendo; lo que ya está en producción, al final. */}
          <ul className="pr-modulos">
            {[...modulos.filter((m) => m.plan), ...modulos.filter((m) => !m.plan)].map((m) => (
              <FilaModulo key={m.def.slug} modulo={m} hoy={hoy} onAbrir={esConPlan(m.def.slug) && m.plan ? () => { window.scrollTo({ top: 0 }); ir(m.def.slug as ConPlan) } : undefined} />
            ))}
          </ul>
          <div className="pr-pantalla-notas">
            <ComoSeTrabaja />
            <Compartido />
          </div>
        </>
      )}
    </div>
  )
}

// Lo que se marca en Módulos no sale de este navegador (modulos/estado.ts): el
// aviso queda siempre a la vista, chico, para que nadie crea que lo ve el resto.
function AvisoGuardado() {
  return (
    <p className="pr-guardado">Se guarda en este navegador: lo que tildás, confirmás o cargás acá no lo ven los demás.</p>
  )
}

// ─── Notas plegables: cómo se trabaja y lo compartido ─────────────────────────
// Texto para leer, con el título y el resumen siempre a la vista. En la lista de
// módulos van abiertas; dentro de un módulo, plegadas al costado del plan, con
// la nota dirigida a su responsable.
function Plegable({ id, titulo, lema, resumen, abiertoAlInicio, children }: {
  id: string
  titulo: string
  lema: string
  resumen: ReactNode
  abiertoAlInicio: boolean
  children: ReactNode
}) {
  const [abierto, setAbierto] = useState(abiertoAlInicio)
  return (
    <section className="pr-nota" data-abierta={abierto ? '' : undefined} aria-labelledby={`${id}-titulo`}>
      <div className="pr-nota-cab">
        <div>
          <h3 id={`${id}-titulo`}>{titulo}</h3>
          <p className="pr-nota-lema">{lema}</p>
        </div>
        <button type="button" className="pr-accion" aria-expanded={abierto} aria-controls={`${id}-cuerpo`} onClick={() => setAbierto((a) => !a)}>
          {abierto ? 'Ocultar' : 'Ver todo'} <ChevronDown size={16} strokeWidth={2} aria-hidden />
        </button>
      </div>
      <p className="pr-nota-resumen">{resumen}</p>
      <div id={`${id}-cuerpo`} className="pr-nota-cuerpo" hidden={!abierto}>
        {children}
      </div>
    </section>
  )
}

// Cómo se trabaja en el ciclo (pedido de Ale, 04/11/2026: cada uno dueño de su
// módulo, libre de cambiar y mejorar, con alcance y de forma profesional). Los
// datos viven en modulos/reglas.ts; el aviso propio del módulo va arriba de todo.
function ComoSeTrabaja({ modulo }: { modulo?: Modulo }) {
  const aviso = modulo && esConPlan(modulo.def.slug) ? AVISOS_MODULO[modulo.def.slug] : null
  return (
    <Plegable
      id="mo-como"
      titulo="Cómo se trabaja en el ciclo 2"
      lema="Cada uno, dueño de su módulo"
      abiertoAlInicio={!modulo}
      resumen={modulo
        ? <><strong>{modulo.plan?.responsable ?? modulo.def.persona} decide {modulo.def.nombre}</strong> como crea mejor, es libre de cambiar y mejorar lo que quiera de su módulo, y cada decisión abierta se responde en Auditoría. Lo que toca plata, producción de Tienda o a los tres módulos lo decide Ale.</>
        : <>Cada responsable decide su módulo como crea mejor y es libre de cambiar, agregar o mejorar lo que quiera; el plan marca el camino y el ritmo. Las decisiones de cada módulo se responden en su Auditoría y Claude las registra; lo que toca plata, producción de Tienda o a los tres módulos lo decide Ale.</>}
    >
      {aviso && (
        <div className="pr-corrido">
          <div role="note"><b>Antes de tocar {modulo!.def.nombre}: </b>{aviso}</div>
        </div>
      )}
      <ol className="pr-corrido pr-reglas" aria-label="Reglas del ciclo">
        {COMO_SE_TRABAJA.map((r) => (
          <li key={r.titulo}><b>{r.titulo}</b><span>{r.texto}</span></li>
        ))}
      </ol>
      {!modulo && (
        <>
          <h4 className="sa-subtitulo">Antes de tocar cada módulo</h4>
          <div className="pr-corrido">
            {(Object.keys(AVISOS_MODULO) as ConPlan[]).map((slug) => (
              <div key={slug} role="note"><b>{PLANES.find((p) => p.modulo === slug)?.nombre ?? slug}: </b>{AVISOS_MODULO[slug]}</div>
            ))}
          </div>
        </>
      )}
    </Plegable>
  )
}

// Lo compartido entre los tres módulos (pedido de Ale, 04/11/2026): qué
// carpetas comparten Turnos, Alquileres y Gimnasio, dónde están las reglas y
// que si alguien actualiza algo ahí lo actualiza para los tres, "a cada uno
// para que sepan". Los datos viven en modulos/compartido.ts.
function Compartido({ modulo }: { modulo?: Modulo }) {
  const otros = modulo ? PLANES.filter((p) => p.modulo !== modulo.def.slug).map((p) => `${p.nombre} (${p.responsable})`) : []
  return (
    <Plegable
      id="mo-compartido"
      titulo="Lo compartido entre Turnos, Alquileres y Gimnasio"
      lema="Un cambio, los tres módulos"
      abiertoAlInicio={!modulo}
      resumen={modulo
        ? <><strong>{modulo.def.nombre} no vive solo:</strong> estas {CARPETAS_COMPARTIDAS.length} carpetas son también de {otros.join(' y ')}. Lo que cambiés ahí les cambia a ellos en el acto, y lo que ellos cambien te cambia a vos. Las reglas de cada carpeta están en su README; antes de tocar, avisá.</>
        : <>Los tres módulos son independientes (ninguno importa de otro), pero el motor de reservas, el cliente de su API, las cuentas de calendario y de plata, el kit visual y el vocabulario del manual de Orbi son uno solo, en estas {CARPETAS_COMPARTIDAS.length} carpetas. Lo que se actualiza ahí se actualiza para los tres. Las reglas de cada una están en su README; acá, lo que todos tienen que saber.</>}
    >
      <ol className="pr-corrido pr-numeradas" aria-label="Reglas para tocar lo compartido">
        {REGLAS_COMPARTIDO.map((r) => <li key={r}>{r}</li>)}
      </ol>
      <div className="pr-carpetas">
        {CARPETAS_COMPARTIDAS.map((c) => (
          <article key={c.ruta} className="pr-carpeta" aria-label={c.nombre}>
            <b>{c.nombre}</b>
            <span className="pr-ruta">{c.ruta}</span>
            <p>{c.que}</p>
            <dl>
              <dt>Lo usan</dt><dd>{c.usan}</dd>
              <dt>Reglas</dt><dd>{c.reglas}</dd>
              <dt>Probar</dt><dd>{c.probar}</dd>
            </dl>
          </article>
        ))}
      </div>
    </Plegable>
  )
}

// ─── Un módulo en la lista ────────────────────────────────────────────────────
// Un renglón por módulo, con todo en la misma columna para compararlos de un
// vistazo. El botón es el nombre y su ::after cubre el renglón entero (un
// <button> no puede envolver bloques, y así el lector de pantalla lee el
// contenido en vez de un "Abrir Turnos" sin más).

function FilaModulo({ modulo: m, hoy, onAbrir }: { modulo: Modulo; hoy: string | null; onAbrir?: () => void }) {
  const enProduccion = m.def.slug === 'tienda'
  return (
    <li className="pr-modulo" data-toca={onAbrir ? '' : undefined} data-sin-plan={m.plan ? undefined : ''}>
      <h3>
        {onAbrir
          ? <button type="button" id={`mo-abrir-${m.def.slug}`} onClick={onAbrir} className="pr-abrir">{m.def.nombre}</button>
          : m.def.nombre}
      </h3>
      <p className="pr-modulo-quien">
        {m.plan ? `${m.plan.responsable} · en desarrollo` : enProduccion ? 'Sin responsable · en producción' : `${m.def.persona ?? 'Sin responsable'} · en desarrollo`}
      </p>
      {!m.plan ? <p className="pr-modulo-fin">Sin plan en este ciclo.</p> : (
        <>
          <Avance hechas={m.hechas} total={m.tareas.length} etiqueta={`Progreso de ${m.def.nombre}`} semanas={m.semanas} hoy={hoy} />
          <Semaforo hoy={hoy} dias={m.diasAtraso} />
          <p className="pr-modulo-fin">Fin estimado {larga(m.fin)} · {m.horizonte === '1m' ? '1 mes' : '2 meses'}</p>
          {(m.abiertas.length > 0 || m.porConfirmar > 0) && (
            <div className="pr-modulo-falta">
              {m.abiertas.length > 0 && <span><b>{m.abiertas.length}</b> {m.abiertas.length === 1 ? 'decisión abierta' : 'decisiones abiertas'}</span>}
              {m.porConfirmar > 0 && <span data-por-confirmar=""><b>{m.porConfirmar}</b> por confirmar</span>}
            </div>
          )}
          <ChevronRight size={16} strokeWidth={2} aria-hidden />
        </>
      )}
    </li>
  )
}

// Hechas sobre planeadas. Con `semanas`, cada tramo es una semana del plan y
// mide lo que pesan sus tareas: lleno lo hecho, en claro lo que falta confirmar,
// y una marca abajo en la semana de hoy. Va siempre en azul: el atraso lo dicen
// las palabras del semáforo, no un segundo color.
function Avance({ hechas, total, etiqueta, nombre, semanas, hoy = null }: {
  hechas: number; total: number; etiqueta: string; nombre?: string; semanas?: Semana[]; hoy?: string | null
}) {
  const pct = total ? Math.round((hechas / total) * 100) : 0
  return (
    <div className="sa-medidor pr-avance">
      <b>{nombre ?? `${hechas} de ${total} tareas`}</b>
      <span>{nombre ? `${hechas} de ${total} · ${pct}%` : `${pct}%`}</span>
      <div role="progressbar" data-semanas={semanas ? '' : undefined} aria-label={etiqueta} aria-valuemin={0} aria-valuemax={total} aria-valuenow={hechas} aria-valuetext={`${hechas} de ${total} tareas hechas`}>
        {semanas ? semanas.filter((s) => s.tareas.length > 0).map((s) => {
          const parte = (estado: EstadoTarea) => `${(s.tareas.filter((t) => t.estado === estado).length / s.tareas.length) * 100}%`
          const deHoy = hoy !== null && hoy >= s.desde && hoy <= sumarDias(s.desde, 6)
          return (
            <span key={s.n} data-hoy={deHoy ? '' : undefined} title={`Semana ${s.n}${deHoy ? ', la de hoy' : ''}`} style={{ flexGrow: s.tareas.length }}>
              <i style={{ width: parte('hecha') }} />
              <i data-falta="" style={{ width: parte('por-confirmar') }} />
            </span>
          )
        }) : <i style={{ width: `${pct}%` }} />}
      </div>
    </div>
  )
}

function Semaforo({ hoy, dias }: { hoy: string | null; dias: number }) {
  if (hoy === null) return <span className="sa-estado" data-tono="gray" aria-label="Calculando atraso">…</span>
  if (dias === 0) return <Chip text="Al día" tone="green" dot />
  return <Chip text={`Atrasado ${dias} ${dias === 1 ? 'día' : 'días'}`} tone="amber" dot />
}

// ─── Cómo viene ───────────────────────────────────────────────────────────────
// El avance del módulo en un renglón, igual en las tres solapas.
function ComoViene({ modulo: m, hoy }: { modulo: Modulo; hoy: string | null }) {
  return (
    <section className="pr-viene" aria-label={`Cómo viene ${m.def.nombre}`}>
      <Avance hechas={m.hechas} total={m.tareas.length} etiqueta={`Progreso de ${m.def.nombre}`} semanas={m.semanas} hoy={hoy} />
      {m.porConfirmar > 0 && <span className="pr-por-confirmar" data-por-confirmar=""><b>{m.porConfirmar}</b> por confirmar</span>}
      <Semaforo hoy={hoy} dias={m.diasAtraso} />
    </section>
  )
}

// ─── Vista de un módulo ───────────────────────────────────────────────────────

interface PropsVista {
  modulo: Modulo
  vista: Vista
  hoy: string | null
  estado: EstadoModulos
  keysUsadas: Set<string>
  onIr: (v: Vista) => void
  onVolver: () => void
  onHorizonte: (h: Horizonte) => void
  onTildar: (t: TareaVista, hecha: boolean) => void
  onConfirmar: (e: Entrada) => void
  onDesconfirmar: (e: Entrada) => void
  onGuardarEntrada: (g: Guardar) => void
}

function VistaModulo(p: PropsVista) {
  const { modulo: m, vista, hoy } = p
  const tituloRef = useRef<HTMLHeadingElement>(null)
  // Al entrar a un módulo el foco va al título: con lector de pantalla, la
  // vista nueva se anuncia en vez de quedar el foco en una tarjeta que ya no está.
  useEffect(() => { tituloRef.current?.focus() }, [m.def.slug])

  // Hoja de nueva entrada: null = cerrada; `tarea` = vino de "Registrar en auditoría".
  const [hoja, setHoja] = useState<{ tarea: Tarea | null } | null>(null)
  const [crearNegocio, setCrearNegocio] = useState(false)
  // Entrada a la que llevó "Ver entrada" desde el plan o el resumen: se abre y se muestra.
  const [enfocar, setEnfocar] = useState<string | null>(null)

  const irA = (v: Vista, entrada?: string) => {
    setEnfocar(entrada ?? null)
    p.onIr(v)
  }
  const teclaTabs = (e: TeclaEvent<HTMLDivElement>) => {
    const i = VISTAS.findIndex((v) => v.id === vista)
    const destino = e.key === 'ArrowRight' ? (i + 1) % VISTAS.length : e.key === 'ArrowLeft' ? (i + VISTAS.length - 1) % VISTAS.length : e.key === 'Home' ? 0 : e.key === 'End' ? VISTAS.length - 1 : -1
    if (destino < 0) return
    e.preventDefault()
    irA(VISTAS[destino].id)
    document.getElementById(`mo-tab-${VISTAS[destino].id}`)?.focus()
  }

  return (
    <>
      {crearNegocio && <CrearNegocioAlquileres onCerrar={() => setCrearNegocio(false)} />}
      <button type="button" onClick={p.onVolver} className="pr-volver">
        <ChevronLeft size={17} strokeWidth={2} aria-hidden /> Volver a Módulos
      </button>

      <div className="pr-vista-cab">
        <div>
          <h2 ref={tituloRef} tabIndex={-1}>{m.def.nombre}</h2>
          <p>
            En desarrollo · Responsable: <strong>{m.plan?.responsable ?? m.def.persona ?? 'Sin responsable'}</strong>
            {m.plan && <> · Fin estimado {larga(m.fin)}</>}
          </p>
        </div>
        {m.plan && (
          <div className="pr-horizonte">
            <span id="mo-horizonte">Horizonte</span>
            <div className="sa-segmentos" role="radiogroup" aria-labelledby="mo-horizonte">
              {(['2m', '1m'] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  role="radio"
                  aria-checked={m.horizonte === h}
                  data-selected={m.horizonte === h ? 'true' : undefined}
                  onClick={() => m.horizonte !== h && p.onHorizonte(h)}
                >
                  {h === '2m' ? '2 meses' : '1 mes'}
                </button>
              ))}
            </div>
          </div>
        )}
        {/* La demo de Alquileres está abierta en producción solo para superadmin (modules/alquileres/demo/SoloEquipo). */}
        {m.def.slug === 'alquileres' && (
          <div className="sa-varios" style={{ gridColumn: '1 / -1' }}>
            <Link href="/alquileres-demo" className="ds-hover" style={{ ...btnGhost, textDecoration: 'none' }}>
              Abrir la demo <ArrowRight size={15} strokeWidth={2} aria-hidden />
            </Link>
            {/* Un negocio real de Alquileres, mientras el alta pública lo tenga en "Próximamente". */}
            <button type="button" onClick={() => setCrearNegocio(true)} className="ds-hover" style={btnGhost}>
              <Plus size={15} strokeWidth={2} aria-hidden /> Crear negocio de Alquileres
            </button>
          </div>
        )}
      </div>

      {m.plan && <ComoViene modulo={m} hoy={hoy} />}

      <div className="pr-vista">
        <div className="pr-centro">
          {!m.plan ? <Empty text="Este módulo no tiene plan en este ciclo." /> : (
            <>
              <div className="sa-solapas pr-vistas" role="tablist" aria-label={`Vista de ${m.def.nombre}`} onKeyDown={teclaTabs}>
                {VISTAS.map((v) => (
                  <button
                    key={v.id}
                    id={`mo-tab-${v.id}`}
                    type="button"
                    role="tab"
                    aria-selected={vista === v.id}
                    aria-controls="mo-panel"
                    tabIndex={vista === v.id ? 0 : -1}
                    onClick={() => irA(v.id)}
                  >
                    {v.label}{v.id === 'auditoria' && m.entradas.length > 0 && <em>{m.entradas.length}</em>}
                  </button>
                ))}
              </div>
              <div id="mo-panel" role="tabpanel" aria-labelledby={`mo-tab-${vista}`} tabIndex={0} className="pr-panel">
                {vista === 'plan' && (
                  <PanelPlan
                    modulo={m}
                    hoy={hoy}
                    onTildar={p.onTildar}
                    onRegistrar={(tarea) => setHoja({ tarea })}
                    onVerEntrada={(key) => irA('auditoria', key)}
                  />
                )}
                {vista === 'auditoria' && (
                  <PanelAuditoria
                    modulo={m}
                    estado={p.estado}
                    enfocar={enfocar}
                    onConfirmar={p.onConfirmar}
                    onDesconfirmar={p.onDesconfirmar}
                    onNueva={() => setHoja({ tarea: null })}
                  />
                )}
                {vista === 'resumen' && <PanelResumen modulo={m} hoy={hoy} onVerEntrada={(key) => irA('auditoria', key)} />}
              </div>
            </>
          )}
        </div>

        <div className="pr-lado">
          <ComoSeTrabaja modulo={m} />
          <Compartido modulo={m} />
          <AvisoGuardado />
        </div>
      </div>

      {hoja && m.plan && (
        <HojaNuevaEntrada
          modulo={m}
          tarea={hoja.tarea}
          hoy={hoy}
          keysUsadas={p.keysUsadas}
          onCerrar={() => setHoja(null)}
          onGuardar={(g) => {
            p.onGuardarEntrada(g)
            setHoja(null)
          }}
        />
      )}
    </>
  )
}

// ─── Plan ─────────────────────────────────────────────────────────────────────

function PanelPlan({ modulo: m, hoy, onTildar, onRegistrar, onVerEntrada }: {
  modulo: Modulo
  hoy: string | null
  onTildar: (t: TareaVista, hecha: boolean) => void
  onRegistrar: (tarea: Tarea) => void
  onVerEntrada: (key: string) => void
}) {
  const dosMeses = m.horizonte === '2m'
  const fila = (t: TareaVista) => (
    <FilaTarea key={t.tarea.id} t={t} onTildar={onTildar} onRegistrar={onRegistrar} onVerEntrada={onVerEntrada} />
  )
  return (
    <>
      <p className="pr-intro">
        Inicio <strong>{conDia(CICLO.inicio)}</strong> · Fin estimado <strong>{conDia(m.fin)}</strong> · Horizonte{' '}
        <strong>{dosMeses ? '2 meses' : '1 mes'}</strong> ({m.semanas.length} semanas).{' '}
        Una tarea se tilda con su entrada de auditoría.
      </p>

      <div className="pr-semanas">
        {m.semanas.map((s) => <SemanaPlan key={`${m.horizonte}-${s.n}`} s={s} hoy={hoy} fila={fila} />)}
      </div>

      {m.fuera.length > 0 && (
        <section className="sa-bloque" aria-labelledby="mo-fuera">
          <div className="sa-bloque-cab">
            <div>
              <h3 id="mo-fuera">Queda para el próximo ciclo</h3>
              <p>Con el horizonte de 1 mes estas tareas no entran. Vuelven a su semana con 2 meses.</p>
            </div>
          </div>
          <div className="sa-bloque-cuerpo">{m.fuera.map(fila)}</div>
        </section>
      )}
    </>
  )
}

// Una semana del plan, con sus días y sus tareas.
function SemanaPlan({ s, hoy, fila }: { s: Semana; hoy: string | null; fila: (t: TareaVista) => ReactNode }) {
  const como = estadoSemana(s, hoy)
  const estado = ESTADO_SEMANA[como]
  const hechas = s.tareas.filter((t) => t.estado === 'hecha').length
  return (
    <section className="pr-semana" data-estado={como} aria-labelledby={`mo-semana-${s.n}`}>
      <div className="pr-semana-cab">
          <div>
            <h3 id={`mo-semana-${s.n}`}>Semana {s.n} · {s.titulo}</h3>
            <small>
              {corta(primerDia(s))} al {corta(s.hasta)}
              {s.comprimidas.length > 0 && <> · suma lo de las semanas {s.comprimidas.join(', ')} del plan de 2 meses</>}
            </small>
          </div>
          <span className="pr-semana-n">{hechas} de {s.tareas.length}</span>
          <Chip text={estado.label} tone={estado.tone} dot />
      </div>
        <div className="pr-dias">
          {[0, 1, 2, 3, 4].map((i) => {
            const dia = sumarDias(s.desde, i)
            // Antes del inicio del ciclo no hay días que mostrar (la semana 1 arranca un jueves).
            if (dia < CICLO.inicio) return null
            const deHoy = s.tareas.filter((t) => t.dia === dia)
            return (
              <div key={dia} className="pr-dia" data-hoy={hoy === dia ? '' : undefined} data-vacio={deHoy.length === 0 ? '' : undefined}>
                <div className="pr-dia-nombre">{DIAS[i]} <span>{corta(dia)}{hoy === dia ? ' · hoy' : ''}</span></div>
                <div>{deHoy.length === 0 ? <p className="pr-dia-nada">Sin tareas</p> : deHoy.map(fila)}</div>
              </div>
            )
          })}
        </div>
    </section>
  )
}

const ESTADO_TAREA: Record<EstadoTarea, { label: string; tono: 'gray' | 'blue' | 'amber' }> = {
  hecha: { label: 'Hecha', tono: 'gray' },
  'por-confirmar': { label: 'Documentada · falta confirmar', tono: 'blue' },
  pendiente: { label: 'Pendiente', tono: 'gray' },
}

// Con la entrada ya confirmada no falta confirmar nada: alguien la destildó.
function estadoDeTarea(t: TareaVista): { label: string; tono: 'gray' | 'blue' | 'amber' } {
  if (t.atraso > 0) return { label: `Atrasada ${t.atraso} ${t.atraso === 1 ? 'día' : 'días'}`, tono: 'amber' }
  if (t.estado === 'por-confirmar' && t.confirmada) return { ...ESTADO_TAREA['por-confirmar'], label: 'Documentada · falta tildar' }
  return ESTADO_TAREA[t.estado]
}

function FilaTarea({ t, onTildar, onRegistrar, onVerEntrada }: {
  t: TareaVista
  onTildar: (t: TareaVista, hecha: boolean) => void
  onRegistrar: (tarea: Tarea) => void
  onVerEntrada: (key: string) => void
}) {
  const { tarea: c } = t
  // Se tilda con la entrada cargada; destildar siempre se puede, salvo lo que
  // quedó hecho para todos en el código.
  const habilitada = !t.fija && (t.estado === 'hecha' || t.estado === 'por-confirmar')
  const est = estadoDeTarea(t)
  const idEstado = `mo-est-${c.id}`
  const movida = t.dia && t.dia !== c.dia
  const ayuda = t.fija ? 'Confirmada en el código: está hecha para todos' : habilitada ? undefined : 'Se tilda cuando la tarea tiene su entrada de auditoría'
  return (
    <div className="pr-tarea" data-estado={t.atraso > 0 ? 'atrasada' : t.estado}>
      <label className="pr-check" title={ayuda}>
        <input
          type="checkbox"
          checked={t.hecha}
          disabled={!habilitada}
          aria-describedby={idEstado}
          aria-label={c.texto}
          onChange={(e) => onTildar(t, e.target.checked)}
        />
      </label>
      <div className="pr-tarea-texto">
        <b>{c.texto}</b>
        <p>Listo cuando: {c.criterio}</p>
        {movida && <small>En el plan de 2 meses: {corta(c.dia)}</small>}
        {!t.dia && <small>{corta(c.dia)} en el plan de 2 meses</small>}
      </div>
      <div className="pr-tarea-lado">
        <span id={idEstado} className="sa-estado" data-tono={est.tono}>{est.tono !== 'gray' && <i aria-hidden="true" />}{est.label}</span>
        <span title="Responsable de la tarea">{c.quien}</span>
        {t.estado === 'pendiente' && (
          <button type="button" onClick={() => onRegistrar(c)} className="pr-accion">Registrar en auditoría</button>
        )}
        {t.entrada && (
          <button type="button" onClick={() => onVerEntrada(t.entrada!.key)} className="pr-accion" data-quieta={t.estado === 'hecha' ? '' : undefined}>Ver entrada</button>
        )}
      </div>
    </div>
  )
}

// ─── Auditoría del módulo ─────────────────────────────────────────────────────

function PanelAuditoria({ modulo: m, estado, enfocar, onConfirmar, onDesconfirmar, onNueva }: {
  modulo: Modulo
  estado: EstadoModulos
  enfocar: string | null
  onConfirmar: (e: Entrada) => void
  onDesconfirmar: (e: Entrada) => void
  onNueva: () => void
}) {
  const [filtro, setFiltro] = useState<TipoEntrada | 'todas'>('todas')
  const visibles = m.entradas.filter((e) => filtro === 'todas' || e.tipo === filtro)
  const cuantas = (t: TipoEntrada) => m.entradas.filter((e) => e.tipo === t).length
  // Qué tareas del plan documenta cada entrada (para mostrarlo en la tarjeta).
  const tareasDe = (key: string) => m.todas.filter((t) => t.tarea.auditoria === key).map((t) => t.tarea)

  return (
    <>
      <div className="pr-barra">
        <div className="pr-pildoras" role="group" aria-label="Filtrar por tipo">
          <button type="button" aria-pressed={filtro === 'todas'} onClick={() => setFiltro('todas')}>Todas <em>{m.entradas.length}</em></button>
          {TIPOS.map((t) => (
            <button key={t.id} type="button" aria-pressed={filtro === t.id} onClick={() => setFiltro(t.id)}>
              {t.filtro} <em>{cuantas(t.id)}</em>
            </button>
          ))}
        </div>
        <button type="button" onClick={onNueva} className="ds-hover" style={btnPrimary}>
          <Plus size={16} strokeWidth={2} aria-hidden /> Nueva entrada
        </button>
      </div>

      {visibles.length === 0 ? (
        <Empty text={m.entradas.length === 0 ? 'Este módulo todavía no tiene entradas. Cada tarea hecha, cambio de diseño o decisión va acá.' : 'No hay entradas de ese tipo.'} />
      ) : (
        <div className="pr-entradas">
          {visibles.map((e) => (
            <TarjetaEntrada
              key={e.key}
              entrada={e}
              confirmacion={confirmacionDe(e, estado)}
              tareas={tareasDe(e.key)}
              enfocar={enfocar === e.key}
              respuesta={estado.respuestas[e.key] ?? null}
              onConfirmar={() => onConfirmar(e)}
              onDesconfirmar={() => onDesconfirmar(e)}
              onResponder={(texto) => accionesModulos.responder(e.key, texto, hoyLocal())}
            />
          ))}
        </div>
      )}
    </>
  )
}

function TarjetaEntrada({ entrada: e, confirmacion, tareas, enfocar, respuesta, onConfirmar, onDesconfirmar, onResponder }: {
  entrada: Entrada
  confirmacion: Confirmacion | null
  tareas: Tarea[]
  enfocar: boolean
  /** La respuesta a una decisión abierta guardada en este navegador. */
  respuesta: { texto: string; dia: string } | null
  onConfirmar: () => void
  onDesconfirmar: () => void
  onResponder: (texto: string) => void
}) {
  const [abierta, setAbierta] = useState(enfocar)
  // Lo que se está escribiendo; null = lo guardado (así lo que llega del navegador al hidratar se ve sin un efecto).
  const [borrador, setBorrador] = useState<string | null>(null)
  const texto = borrador ?? respuesta?.texto ?? ''
  const [copiado, setCopiado] = useState(false)
  const copiar = () => {
    const cuerpo = [
      `Decisión de Módulos (superadmin) · ${e.modulo} · "${e.titulo}"`,
      `Key: ${e.key}`,
      `Decide: ${e.quien}`,
      `Respuesta de ${e.quien}${respuesta ? ` (${larga(respuesta.dia)})` : ''}:`,
      texto.trim() || '(sin respuesta todavía)',
      '',
      'Claude: registrala en Auditoría como decisión tomada (entradas.ts, tipo decisión, con su porqué) y cerrala en decisiones.ts.',
    ].join('\n')
    const listo = () => { setCopiado(true); window.setTimeout(() => setCopiado(false), 2500) }
    navigator.clipboard?.writeText(cuerpo).then(listo, () => window.prompt('Copiá este texto para Claude:', cuerpo))
  }
  const ref = useRef<HTMLElement>(null)
  // "Ver entrada" desde el plan: la tarjeta llega abierta y se muestra.
  useEffect(() => {
    if (!enfocar) return
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ref.current?.scrollIntoView({ block: 'start', behavior: quieto ? 'auto' : 'smooth' })
  }, [enfocar])

  const tipo = TIPOS.find((t) => t.id === e.tipo) ?? TIPOS[0]
  const id = sinAcentos(e.key).replace(/[^a-z0-9]+/g, '-')
  const idCuerpo = `mo-entrada-${id}`
  const idTitulo = `mo-entrada-titulo-${id}`

  return (
    <article ref={ref} className="pr-entrada" aria-labelledby={idTitulo}>
      <div className="pr-entrada-cab">
        <div>
          <h3 id={idTitulo}>{e.titulo}</h3>
          <p>{inline(e.foco)}</p>
          <small>
            {tipo.label} · {e.abierta ? 'La decide' : 'Lo hizo'} <b>{e.quien}</b> · {larga(e.fecha)}
            {confirmacion && <> · confirmada el {larga(confirmacion.dia)}{confirmacion.local ? ' en este navegador' : ''}</>}
            {e.origen === 'navegador' && <> · cargada en este navegador</>}
          </small>
          {tareas.length > 0 && <small data-largo="">Documenta: {tareas.map((t) => t.texto).join(' · ')}</small>}
        </div>
        <div className="pr-entrada-lado">
          {e.abierta
            ? <><Chip text={`Abierta · la decide ${e.quien}`} tone="amber" dot />{respuesta && <Chip text="Respondida en este navegador" tone="blue" dot />}</>
            : confirmacion
              ? <Chip text="Confirmada" tone="green" dot />
              : <Chip text="Pendiente de confirmación" tone="amber" dot />}
          <div className="pr-entrada-acc">
            {!e.abierta && !confirmacion && (
              <button type="button" onClick={onConfirmar} className="pr-accion">Confirmar</button>
            )}
            {confirmacion?.local && (
              <button type="button" onClick={onDesconfirmar} className="pr-accion" data-quieta="" aria-label={`Deshacer la confirmación de ${e.titulo}`}>
                <Undo2 size={15} strokeWidth={2} aria-hidden /> Deshacer
              </button>
            )}
            <button type="button" onClick={() => setAbierta((v) => !v)} aria-expanded={abierta} aria-controls={idCuerpo} className="pr-accion" data-quieta="">
              {abierta ? 'Ocultar detalle' : 'Ver detalle'} {abierta ? <ChevronDown size={15} aria-hidden /> : <ChevronRight size={15} aria-hidden />}
            </button>
          </div>
        </div>
      </div>
      {abierta && (
        <div id={idCuerpo} className="pr-entrada-cuerpo" data-decide={e.abierta ? '' : undefined}>
          <MarkdownInforme texto={informeVisible(e.informe, !!confirmacion)} className="pr-lectura" />
          {e.abierta && (
            <div className="pr-respuesta">
              <div>
                <b>Tu respuesta ({e.quien})</b>
                <small>{respuesta ? `Guardada el ${larga(respuesta.dia)} en este navegador` : 'Se guarda en este navegador; copiala para que Claude la registre en Auditoría.'}</small>
              </div>
              <label className="sr-only" htmlFor={`${idCuerpo}-respuesta`}>Tu respuesta a esta decisión</label>
              <textarea
                id={`${idCuerpo}-respuesta`}
                value={texto}
                onChange={(ev) => setBorrador(ev.target.value)}
                placeholder="Qué decidís y por qué. Si es con condiciones o para otro ciclo, decilo acá."
              />
              <div className="pr-respuesta-acc">
                <button type="button" className="ds-hover" style={btnPrimary} onClick={() => { onResponder(texto); setBorrador(null) }} disabled={borrador === null || borrador.trim() === (respuesta?.texto ?? '')}>
                  <Save size={15} strokeWidth={2} aria-hidden /> Guardar
                </button>
                <button type="button" className="ds-hover" style={btnGhost} onClick={copiar} disabled={!texto.trim()}>
                  <Copy size={15} strokeWidth={2} aria-hidden /> {copiado ? 'Copiado' : 'Copiar para Claude'}
                </button>
                <span aria-live="polite">{copiado ? 'Pegalo en tu sesión de Claude Code.' : ''}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  )
}

// ─── Resumen ──────────────────────────────────────────────────────────────────

// El avance y el semáforo están arriba, en lo de hoy: acá van los atrasos (la
// cifra que manda), lo que acompaña y las listas.
function PanelResumen({ modulo: m, hoy, onVerEntrada }: { modulo: Modulo; hoy: string | null; onVerEntrada: (key: string) => void }) {
  const hito = proximoHito(m, hoy)
  const porPersona = PERSONAS
    .map((persona) => {
      const suyas = m.tareas.filter((t) => t.tarea.quien === persona)
      return { persona, total: suyas.length, hechas: suyas.filter((t) => t.estado === 'hecha').length, atrasadas: suyas.filter((t) => t.atraso > 0).length }
    })
    .filter((x) => x.total > 0)
  return (
    <>
      <div className="pr-cifras">
        <p className="pr-cifra">
          <strong>{hoy === null ? '…' : m.atrasadas.length}</strong>
          <span>Atrasos<small><Semaforo hoy={hoy} dias={m.diasAtraso} /></small></span>
        </p>
        <dl>
          <div><dt>Por confirmar</dt><dd>{m.porConfirmar}<small>Documentadas que falta tildar</small></dd></div>
          <div>
            <dt>Próximo hito</dt>
            <dd>{hito ? `Semana ${hito.n}` : 'Todo hecho'}<small>{hito ? `${hito.titulo} · ${corta(hito.desde)} al ${corta(hito.hasta)}` : 'No quedan tareas en este horizonte'}</small></dd>
          </div>
        </dl>
      </div>

      <div className="pr-dos-lados">
        <div>
          <Bloque id="mo-atrasos" titulo="Atrasos">
            {hoy === null && <Empty text="…" />}
            {hoy !== null && m.atrasadas.length === 0 && <Empty text="Nada atrasado: todo lo que ya pasó está hecho o documentado." />}
            {hoy !== null && m.atrasadas.map((t) => (
              <div key={t.tarea.id} className="pr-fila">
                <div><b>{t.tarea.texto}</b><small>{t.dia ? conDia(t.dia) : ''} · {t.tarea.quien}</small></div>
                <span className="sa-ojo">{t.atraso} {t.atraso === 1 ? 'día' : 'días'}</span>
              </div>
            ))}
          </Bloque>

          {hito && (
            <Bloque id="mo-hito" titulo={<>Próximo hito: semana {hito.n} · {hito.titulo}</>} detalle={<>{conDia(hito.desde)} al {conDia(hito.hasta)}</>}>
              {hito.tareas.filter((t) => t.estado !== 'hecha').map((t) => (
                <div key={t.tarea.id} className="pr-fila">
                  <div>{t.tarea.texto}</div>
                  <span className="sa-hora">{t.dia ? `${DIAS[indiceDia(t.dia)]} ${corta(t.dia)}` : ''}</span>
                </div>
              ))}
            </Bloque>
          )}

          <Bloque id="mo-por-persona" titulo="Por responsable">
            {porPersona.length === 0 && <Empty text="El plan no tiene tareas en este horizonte." />}
            {porPersona.map((x) => (
              <div key={x.persona}>
                <Avance hechas={x.hechas} total={x.total} etiqueta={`Progreso de ${x.persona}`} nombre={x.persona} />
                {x.atrasadas > 0 && <div style={{ marginTop: 8 }}><Chip text={`${x.atrasadas} atrasada${x.atrasadas === 1 ? '' : 's'}`} tone="amber" dot /></div>}
              </div>
            ))}
          </Bloque>
        </div>

        {m.abiertas.length > 0 && (
          <div>
            <Bloque id="mo-abiertas" titulo="Decisiones abiertas" detalle="No se destraban con código: las decide la persona que figura.">
              {m.abiertas.map((e) => (
                <div key={e.key} className="pr-fila">
                  <div><b>{e.titulo}</b><small>La decide {e.quien}</small></div>
                  <button type="button" onClick={() => onVerEntrada(e.key)} className="pr-accion" aria-label={`Ver la decisión: ${e.titulo}`}>Ver</button>
                </div>
              ))}
            </Bloque>
          </div>
        )}
      </div>
    </>
  )
}

// Una sección del resumen, con su título enganchado para el lector de pantalla.
function Bloque({ id, titulo, detalle, children }: { id: string; titulo: ReactNode; detalle?: ReactNode; children: ReactNode }) {
  return (
    <section className="sa-bloque" aria-labelledby={id}>
      <div className="sa-bloque-cab"><div><h3 id={id}>{titulo}</h3>{detalle && <p>{detalle}</p>}</div></div>
      <div className="sa-bloque-cuerpo sa-al-ras pr-filas">{children}</div>
    </section>
  )
}

// ─── Nueva entrada (hoja) ─────────────────────────────────────────────────────

export function slugDe(texto: string): string {
  const s = sinAcentos(texto)
    .replace(/^transversal:\s*/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
  return s || 'entrada'
}

// La primera línea con texto de "qué se hizo", sin marcas de Markdown: es lo
// que se ve de la entrada sin abrirla.
export function focoDe(que: string): string {
  const linea = que.split('\n').map((l) => l.replace(/^[\s#>*\-\d.)]+/, '').replace(/[*`_]/g, '').trim()).find(Boolean) ?? ''
  return linea.length > 280 ? `${linea.slice(0, 279)}…` : linea
}

interface CapturasHoja { antes1280: string; despues1280: string; antes390: string; despues390: string }

export function armarInforme(d: { que: string; quien: Persona; fecha: string; archivos: string[]; tipo: TipoEntrada; capturas: CapturasHoja; decision: string; porque: string }): string {
  const partes = ['## Qué se hizo', d.que.trim(), '## Quién', d.quien, '## Cuándo', conDia(d.fecha)]
  if (d.archivos.length) partes.push('## Archivos', d.archivos.map((a) => `- \`${a.replace(/`/g, '')}\``).join('\n'))
  if (d.tipo === 'diseño') {
    const par = (antes: string, despues: string, ancho: string) => `![Antes · ${ancho}](${antes})\n![Después · ${ancho}](${despues})`
    const pares = [par(d.capturas.antes1280, d.capturas.despues1280, '1280')]
    if (d.capturas.antes390 && d.capturas.despues390) pares.push(par(d.capturas.antes390, d.capturas.despues390, '390'))
    partes.push('## Antes / Después', pares.join('\n\n'))
  }
  if (d.tipo === 'decisión') partes.push('## Decisión y porqué', `**Decisión:** ${d.decision.trim()}\n\n**Porqué:** ${d.porque.trim()}`)
  return partes.join('\n\n')
}

function HojaNuevaEntrada({ modulo: m, tarea, hoy, keysUsadas, onCerrar, onGuardar }: {
  modulo: Modulo
  tarea: Tarea | null
  hoy: string | null
  keysUsadas: Set<string>
  onCerrar: () => void
  onGuardar: (g: Guardar) => void
}) {
  const [tipo, setTipo] = useState<TipoEntrada>('tarea')
  const [quien, setQuien] = useState<Persona>(tarea?.quien ?? m.def.persona ?? 'Ale')
  const [fecha, setFecha] = useState(hoy ?? CICLO.inicio)
  const [titulo, setTitulo] = useState(tarea?.texto ?? '')
  const [que, setQue] = useState('')
  const [archivos, setArchivos] = useState('')
  const [capturas, setCapturas] = useState<CapturasHoja>({ antes1280: '', despues1280: '', antes390: '', despues390: '' })
  const [decision, setDecision] = useState('')
  const [porque, setPorque] = useState('')
  const [error, setError] = useState('')
  const primerCampo = useRef<HTMLInputElement>(null)

  // Escape cierra, la página de atrás no scrollea y el foco arranca en el
  // título (y vuelve a donde estaba al cerrar). Corre una sola vez: con
  // onCerrar en las deps se volvía a ejecutar en cada render y le robaba el
  // foco a quien estaba escribiendo.
  const cerrarConEscape = useEffectEvent((e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() })
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => cerrarConEscape(e)
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    primerCampo.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previo?.focus?.()
    }
  }, [])

  const enviar = (e: React.FormEvent) => {
    e.preventDefault()
    const t = titulo.trim()
    if (t.length < 2) return setError('Poné un título.')
    if (t.length > 160) return setError('El título no puede pasar de 160 caracteres.')
    if (!RE_ISO.test(fecha)) return setError('Elegí la fecha en que se hizo.')
    if (que.trim().length < 3) return setError('Contá qué se hizo.')
    if (tipo === 'diseño') {
      if (!capturas.antes1280.trim() || !capturas.despues1280.trim()) return setError('Un cambio de diseño lleva las capturas de antes y después.')
      if (!capturas.antes390.trim() !== !capturas.despues390.trim()) return setError('Las capturas a 390 van de a par: antes y después.')
      const malas = Object.values(capturas).filter((u) => u.trim() && !srcSeguro(u.trim()))
      if (malas.length) return setError('Las capturas tienen que ser un link https:// o una ruta /auditoria/…')
    }
    if (tipo === 'decisión' && (!decision.trim() || !porque.trim())) return setError('Una decisión lleva la opción elegida y el porqué.')

    const base = `auditoria.${m.def.slug}.${fecha}-${slugDe(t)}`
    let key = base
    for (let n = 2; keysUsadas.has(key); n++) key = `${base}-${n}`
    const limpias = Object.fromEntries(Object.entries(capturas).map(([k, v]) => [k, v.trim()])) as unknown as CapturasHoja
    const informe = armarInforme({
      que, quien, fecha, tipo, decision, porque, capturas: limpias,
      archivos: archivos.split('\n').map((a) => a.trim()).filter(Boolean),
    })
    if (informe.length > 80_000) return setError('El informe es demasiado largo (más de 80.000 caracteres).')
    // Con una primera línea de una letra, el resumen es el título.
    const foco = focoDe(que)
    setError('')
    onGuardar({
      tarea,
      entrada: {
        key, modulo: m.def.slug as ConPlan, tipo, transversal: t.startsWith('Transversal: '), titulo: t, foco: foco.length >= 2 ? foco : t,
        quien, fecha, informe, abierta: false, origen: 'navegador', confirmada: null,
      },
    })
  }

  const campo = { ...inputStyle, width: '100%' }
  const area = { ...inputStyle, width: '100%', height: 'auto', padding: '10px 13px', lineHeight: 1.5, resize: 'vertical' as const }
  const captura = (k: keyof CapturasHoja, label: string, ayuda?: string) => (
    <label className="pr-campo">
      {label}
      <input value={capturas[k]} onChange={(e) => setCapturas((c) => ({ ...c, [k]: e.target.value }))} placeholder="/auditoria/modulos/… o https://…" inputMode="url" className="ds-field" style={campo} />
      {ayuda && <small>{ayuda}</small>}
    </label>
  )

  return (
    <div className="sa-velo" onClick={onCerrar}>
      <div className="sa-cuadro" role="dialog" aria-modal="true" aria-labelledby="mo-hoja-titulo" onClick={(e) => e.stopPropagation()} style={{ width: 'min(580px, 100%)' }}>
        <div className="sa-cuadro-cab">
          <h3 id="mo-hoja-titulo">Nueva entrada · {m.def.nombre}</h3>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="ds-hover sa-cuadro-x">
            <X size={18} aria-hidden />
          </button>
        </div>
        <form onSubmit={enviar} className="sa-cuadro-cuerpo">
          <div className="pr-form">
            {tarea && (
              <p className="pr-ayuda">
                Documenta la tarea <strong>{tarea.texto}</strong>. Al guardarla, la tarea queda vinculada y se tilda cuando se confirma la entrada.
              </p>
            )}
            <p className="pr-ayuda">
              Se guarda en este navegador. Para que la vea todo el equipo, pasala a modules/superadmin/modulos/entradas.ts.
            </p>
            {error && <ErrorBox msg={error} />}

            <div className="pr-campo">
              <span id="mo-tipo">Tipo</span>
              <div className="sa-segmentos" role="radiogroup" aria-labelledby="mo-tipo" style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
                {TIPOS.map((x) => (
                  <button key={x.id} type="button" role="radio" aria-checked={tipo === x.id} data-selected={tipo === x.id ? 'true' : undefined} onClick={() => setTipo(x.id)}>{x.label}</button>
                ))}
              </div>
            </div>

            <label className="pr-campo">
              Título
              <input ref={primerCampo} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={160} className="ds-field" style={campo} />
              <small>Si cruza módulos, empezalo con &ldquo;Transversal: &rdquo;.</small>
            </label>

            <div className="pr-dos">
              <label className="pr-campo">
                Quién lo hizo
                <select value={quien} onChange={(e) => setQuien(e.target.value as Persona)} className="ds-field" style={campo}>
                  {PERSONAS.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
                <small>Queda pendiente hasta que la confirme {quien}.</small>
              </label>
              <label className="pr-campo">
                Cuándo
                <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="ds-field" style={campo} />
              </label>
            </div>

            <label className="pr-campo">
              Qué se hizo
              <textarea value={que} onChange={(e) => setQue(e.target.value)} rows={5} className="ds-field" style={area} />
              <small>Markdown. La primera línea es el resumen que se ve sin abrir la entrada.</small>
            </label>

            <label className="pr-campo">
              Archivos tocados
              <textarea value={archivos} onChange={(e) => setArchivos(e.target.value)} rows={3} placeholder="apps/web/src/…/Archivo.tsx:120" spellCheck={false} className="ds-field" style={area} />
              <small>Uno por renglón, con su línea: ruta:línea.</small>
            </label>

            {tipo === 'diseño' && (
              <>
                <div className="pr-dos">
                  {captura('antes1280', 'Antes · 1280')}
                  {captura('despues1280', 'Después · 1280')}
                </div>
                <div className="pr-dos">
                  {captura('antes390', 'Antes · 390 (opcional)')}
                  {captura('despues390', 'Después · 390 (opcional)', 'Las capturas van en apps/web/public/auditoria/modulos/<módulo>/.')}
                </div>
              </>
            )}

            {tipo === 'decisión' && (
              <>
                <label className="pr-campo">
                  Decisión
                  <input value={decision} onChange={(e) => setDecision(e.target.value)} placeholder="La opción elegida" className="ds-field" style={campo} />
                </label>
                <label className="pr-campo">
                  Porqué
                  <textarea value={porque} onChange={(e) => setPorque(e.target.value)} rows={3} className="ds-field" style={area} />
                </label>
              </>
            )}
          </div>
          <div className="sa-acciones pr-pie-fijo">
            <button type="button" onClick={onCerrar} className="ds-hover" style={btnGhost}>Cancelar</button>
            <button type="submit" className="ds-hover" style={btnPrimary}>Guardar entrada</button>
          </div>
        </form>
      </div>
    </div>
  )
}
