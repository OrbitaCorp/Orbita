// Panel del negocio de Turnos (demo): el armazón compartido de los paneles de
// reservas (design-system/reservas/LayoutPanel, el estándar de Tienda) con el
// menú armado según quién mira, y cambia de pantalla con ?vista= (y ?tab= para
// las sub-secciones de Configuración), igual que el panel de Tienda.
//
// Todo lo que se puede operar tiene su lugar en la barra lateral: Resumen y
// Agenda (Hoy); Clientes, Servicios, Equipo, Espacios y Ganancias (Negocio);
// Reglas de reserva, Recordatorios y mensajes y Pagos (Reservas); y
// Configuración (datos, horarios, apariencia, dominio, suscripción) y
// Avanzado. Los links viejos que apuntaban adentro de Configuración
// (?vista=configuracion&tab=servicios) se redirigen a la sección nueva.
//
// Las pantallas de Reservas no son solo formularios: Pagos lista las señas
// que faltan cobrar (y el menú las cuenta) y Recordatorios muestra cómo vino
// la confirmación de hoy; las dos salen de la misma agenda que todo lo demás.
//
// Los datos con que arranca salen del origen (datos/origen): los de ejemplo en
// /turnos-demo, la API de reservas en el panel de un negocio real. Las
// pantallas no saben de dónde vienen: reciben todo por props desde acá.
//
// Acá vive todo lo que se puede tocar (turnos, clientes, servicios, equipo,
// roles, pagos): son copias en memoria de lo que trajo el origen, así lo que
// se agrega en una pantalla aparece en las otras. Las escrituras se conectan
// al origen sección por sección (plan de Turnos en Módulos): Servicios ya
// guarda ahí (en la API, /reservas/servicios). Lo demás todavía queda en
// memoria y al recargar vuelve a como estaba. En la demo, los servicios
// pausados quedan además en el navegador (datos/negocio.ts) porque el sitio de
// la demo tiene que dejar de ofrecerlos.
//
// El horario es uno solo para todo el panel: el del negocio (semanaDe) y,
// adentro, los días y las horas de cada agenda. De ahí salen la grilla de la
// agenda, los horarios libres, los huecos y la ocupación.
//
// "Ver el panel como…" muestra este mismo panel con los ojos de alguien del
// equipo: el menú, la agenda, los clientes y las ganancias se recortan a lo que
// su rol le permite. Es la forma de ver, sin cuentas de verdad, que cada
// persona tiene su propio panel.
import type { ResultadoCuenta } from '../datos/origen/cuentasApi'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { LayoutDashboard, CalendarDays, Users, Contact, Settings, Sparkles, BellRing, UserX, Ban, CalendarClock, HandCoins, LayoutGrid, Eye, CalendarCog, CalendarPlus, Menu, Bell, Wallet, Receipt, UserPlus, type LucideIcon } from 'lucide-react'
import { EspaciosDelNegocio } from '@/components/cuenta/EspaciosDelNegocio'
import type { Espacio } from '@/lib/auth/espacios'
import type { PedidoMostrador } from '@/lib/reservasApi/turnos'
import { useEsCelular } from '@/design-system/app/barraApp'
import LayoutPanel, { type AppPanel, type ItemNav, type AvisoNav, type ItemBusqueda } from '@/design-system/reservas/LayoutPanel'
import { useAviso, Vacio } from '@/design-system/reservas/piezas'
import { SkeletonVista, useCargaSimulada, type FormaSkeleton } from '@/design-system/reservas/skeleton'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { useRubroDemo } from '@/modules/turnos/demo/BarraDemo'
import { useNegocioDemo } from '@/modules/turnos/datos/negocio'
import { ESTADO_TURNO, RUBROS_TURNOS, espaciosTxt, rubroPorKey, semanaDe, tramosDeRecurso, esSalud, horaTxt, duracionTxt, pesos, pideSena, senaDe, type EstadoTurno, type Turno, type Cliente, type Recurso, type RubroTurnos } from '@/modules/turnos/datos'
import { AHORA, fijarReloj, restar, type Semana, type Tramo } from '@/modules/turnos/horario'
import ResumenDia from './KPIs'
import ListaEspera from './ListaEspera'
import PedidosMostrador, { quePide, usePedidosMostrador } from './PedidosMostrador'
import Agenda from './Agenda'
import DetalleTurno from './Turnos'
import Facturas from './Facturas'
import { arcaTurnos } from '@/lib/api'
import Servicios from './Servicios'
import Equipo from './Equipo'
import Espacios, { CSS_ESPACIOS } from './Espacios'
import Ganancias from './Ganancias'
import { CSS_PAGO } from './PagoPersona'
import Clientes, { pluralCliente } from './Clientes'
import NuevoTurno, { type ClienteNuevo } from './NuevoTurno'
import type { AccionesDeCobro } from './CobrosTurno'
import PorConfirmar from './PorConfirmar'
import CerrarRato from './CerrarRato'
import Apariencia from './configuracion/Apariencia'
import Negocio from './configuracion/Negocio'
import Horarios from './configuracion/Horarios'
import Reservas from './configuracion/Reservas'
import Mensajes from './configuracion/Mensajes'
import Pagos from './configuracion/Pagos'
import { Dominio, Suscripcion } from './configuracion/Cuenta'
import AvanzadoTurnos from './avanzado/AvanzadoTurnos'
import AvisoPlan from './AvisoPlan'
import NovedadesTurnos from './NovedadesTurnos'
import ComentariosPiloto from './ComentariosPiloto'
import MasTurnos from './MasTurnos'
import { altasDe, conBarra, pestanaActiva, pestanasDe, SECCION_DE_ALTA, volverA, type Alta, type PantallaApp } from './appMovil'
import { usePrimerosPasosTurnos } from './PrimerosPasosTurnos'
import { TutorialTurnosProvider, useTutorialTurnos } from './TutorialTurnos'
import { funcionesDe } from './avanzado/datosAvanzado'
import { avisoDeAgendas, avisoDeEquipo, avisoDeFinDePrueba, type PlanDelPanel } from '../datos/planes'
import { CSS_UI_CONFIG } from './configuracion/ui'
import { claveDeFormas } from './formas'
import { CSS_FORMAS, ClaveFormas } from './VerComo'
import { SUBS_CONFIG, TABS_VIEJAS, type TabConfig } from './configuracion/datos'
import { CSS_PIEZAS_PANEL, MensajeWhatsApp } from './piezasPanel'
import { aEstaHora, ahoraCorto, cuandoTxt, entraEnSuLugar, fechaLarga, horariosLibres, indiceDia, libresPorTramo, loHace, tieneTelefono, type MensajeWA, type NuevoTurnoPre, type ServicioBase, type ServicioPanel, type TurnoAgenda } from '../datos/agenda'
import { clientesDeLaAgenda, hoyISO, sumarPago, pagadoHastaDe, pagadoHastaInicial, sinPagosHasta, plata, puedeDe, taparTelefono, type Pago, type PagoEquipo, type Persona, type Rol, type VerComo } from '../datos/equipo'
import { cubiertosHoy, pendienteDe, type Movimiento, type MovimientoNuevo } from '../datos/movimientos'
import type { AvisosGuardados } from '../datos/avisos'
import { armarMensaje, plantillaDe, plantillasDeFabrica, type Plantillas } from '../datos/mensajes'
import { mismosEntre, mismosTurnos, pedirResumenes, resumenesDeAgenda, type AgendaLocal, type PorAgenda, type Resumenes } from '../datos/resumen'
import { useDatosPanel, useOrigenTurnos, type DatosPanel, type FuenteAgenda, type Recordatorio } from '../datos/origen'
import { ahoraArgentina, principalDe, unidasA, type EnEspera, type Unidos } from '../datos/origen/mapear'
import { seccionesVisibles, type Vista } from './secciones'
import { useEnApp } from '@/lib/app/enApp'

// Las hojas que comparten varias pantallas se montan una sola vez acá; lo propio de cada pantalla lo monta ella.
const CSS_PANEL = CSS_UI_CONFIG + CSS_FORMAS + CSS_PIEZAS_PANEL + CSS_ESPACIOS + CSS_PAGO + `
  /* La franja de "estás viendo el panel de otra persona". */
  .tu-como { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; flex-shrink: 0; padding: 8px 16px; font-size: 13px; line-height: 1.4; color: var(--chip-primary-fg); background: var(--color-primary-bg); border-bottom: 1px solid var(--color-border); }
  .tu-como > svg { flex-shrink: 0; }
  .tu-como > span { flex: 1; min-width: 200px; }
  .tu-como b { font-weight: 600; }
`

/** Cuántos días para cada lado de hoy se arman de una: los mismos que trae la API (VENTANA_DIAS). */
const DIAS_ARMADOS = 62
/** Cada cuánto se vuelve a pedir el Resumen abierto (con la API). */
const RESUMEN_CADA_MS = 2 * 60_000

type Agenda = { atiende: number[]; horario: string; dias: string }
// La silueta de cada sección mientras llegan sus datos: la forma de la pantalla que viene
// después. Resumen y Ganancias son indicadores con gráficos y listas; la Agenda, la grilla del
// día; Clientes y Servicios, un buscador y una tabla; Equipo, Espacios y Avanzado, una grilla
// de tarjetas; el resto, formularios de configuración (en Configuración, todas las pestañas).
const FORMAS: Record<Vista, FormaSkeleton> = {
  resumen: 'tablero', agenda: 'agenda', clientes: 'tabla', servicios: 'tabla', equipo: 'tarjetas-icono', espacios: 'tarjetas-icono', ganancias: 'tablero',
  reglas: 'formulario', mensajes: 'formulario', pagos: 'formulario', facturas: 'formulario', configuracion: 'formulario', avanzado: 'tarjetas-icono',
}
const esVista = (v: string): v is Vista => v in FORMAS

/** El rubro de otro espacio de la cuenta, si también es de Turnos ("Barbería"). */
const rubroDeEspacio = (e: Espacio) => (e.industry === 'turnos' ? RUBROS_TURNOS.find(r => e.subrubros.includes(r.key))?.label : undefined)

/** El negocio real del panel (pages/panel/turnos.tsx): su rubro de Turnos (Business.subrubros) y su nombre. */
export interface NegocioReal {
  rubro: string
  nombre: string
  /** Su subdominio: <slug>.orbita.site. */
  slug: string
  /** Con qué cuenta se entró. `completo`: el dueño o un administrador, que ven todo. */
  cuenta?: { memberId: string; email: string; completo: boolean }
}

/**
 * El rubro con la identidad del negocio real. Sin esto, las pantallas que muestran su nombre
 * (Apariencia, el cartel del mostrador, los ejemplos de Avanzado) ponían el del negocio de ejemplo.
 */
export function rubroDelPanel(real: Pick<NegocioReal, 'rubro' | 'nombre' | 'slug'>): RubroTurnos {
  const base = rubroPorKey(real.rubro)
  return {
    ...base,
    alta: {
      real: true, rubro: base.key, nombre: real.nombre, slug: real.slug, descripcion: '', telefono: '', instagram: '', logo: null,
      modalidades: [], direccion: '', ciudad: '', zonas: '', horarios: [], servicios: [], sena: base.sena,
    },
  }
}

export default function PanelTurnos({ real }: { real?: NegocioReal }) {
  const [demo] = useRubroDemo()
  // Un negocio real es de su rubro, no del ?rubro= de la demo.
  const rubro = useMemo(() => (real ? rubroDelPanel(real) : demo), [real, demo])
  // key: cada rubro arranca con sus propios datos de ejemplo, sin arrastrar lo
  // que se cargó en otro. Y si para este rubro se hizo el alta, el panel se arma
  // de nuevo con ese negocio (nombre, servicios, horarios) en lugar del de muestra.
  // Los tutoriales de cada módulo son del panel de verdad: la demo pública no los ofrece.
  return (
    <TutorialTurnosProvider activo={!!real}>
      <ClaveFormas.Provider value={claveDeFormas(real?.cuenta?.memberId)}>
        <PanelDeRubro key={rubro.alta ? `${rubro.key}:alta` : rubro.key} rubro={rubro} real={real} />
      </ClaveFormas.Provider>
    </TutorialTurnosProvider>
  )
}

function PanelDeRubro({ rubro: rubroBase, real }: { rubro: RubroTurnos; real?: NegocioReal }) {
  const router = useRouter()
  // Mismo nombre que muestra el sitio público de ese rubro; el de un negocio real, el suyo.
  const negocio = real?.nombre || temaDe(rubroBase).nombre
  const { demo, guardar: guardarDemo } = useNegocioDemo()
  // De dónde salen los datos: la demo por defecto, la API en el panel de un negocio real.
  const origen = useOrigenTurnos()
  const carga = useDatosPanel(origen, rubroBase)
  // En la demo la espera de la API es fingida. Como el panel se monta por rubro (la key en
  // PanelTurnos), cambiar de rubro vuelve a mostrar la silueta: es cargar otro negocio.
  const simulada = useCargaSimulada()
  const cargando = !carga.datos || (origen.tipo === 'demo' && simulada)

  // Lo que se edita en el panel arranca con lo que trae el origen (la demo o la API, datos/origen)
  // y de ahí en más vive acá, en memoria. Mientras llega, todo vacío y la silueta en pantalla.
  const [recursos, setRecursos] = useState<Recurso[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [serviciosBase, setServicios] = useState<ServicioBase[]>([])
  const [roles, setRoles] = useState<Rol[]>([])
  const [personas, setPersonas] = useState<Persona[]>([])
  const [cargados, setCargados] = useState<DatosPanel | null>(null)
  const [semanaGuardada, setSemanaGuardada] = useState<Semana | null>(null)
  // El equipo como quedó guardado en el origen (JSON), para saber cuándo hay que volver a guardarlo.
  const [equipoGuardado, setEquipoGuardado] = useState<string | null>(null)
  // El reloj del panel: null es el de la demo; con la API, el de Argentina (ver fijarReloj en horario.ts).
  const [reloj, setReloj] = useState<{ hoy: string; minutos: number } | null>(null)
  // Lo que se hizo con los turnos en este panel, encima de lo que trajo el origen.
  const [cambios, setCambios] = useState<Record<string, Partial<Turno>>>({})
  const [agregados, setAgregados] = useState<TurnoAgenda[]>([])
  // Turnos de ejemplo que se movieron a otro día: en el suyo ya no van.
  const [ocultos, setOcultos] = useState<string[]>([])
  // Los turnos que se dieron en este panel (a mano o desde la lista de espera): son los "nuevos" de la campanita.
  const [nuevos, setNuevos] = useState<string[]>([])
  // Las plantillas de WhatsApp que el dueño cambió (las demás, de fábrica): con la API, las de la config.
  const [plantillas, setPlantillas] = useState<Partial<Plantillas>>({})
  const [correos, setCorreos] = useState<AvisosGuardados>({})
  const [recordatorio, setRecordatorio] = useState<Recordatorio>({ canal: 'NINGUNO', horas: 24 })
  // Los pagos al equipo registrados en Ganancias (con la API, guardados): de ahí sale hasta cuándo
  // está al día cada uno; quien no tiene ninguno, hasta el último cierre según cada cuánto cobra.
  const [pagosEquipo, setPagosEquipo] = useState<PagoEquipo[]>([])
  // Con la API: las fichas de clientes unidas a otra (sus turnos se ven en la que queda).
  const [unidos, setUnidos] = useState<Unidos>({})
  // Con la API, la agenda que se volvió a traer después de la carga (ver "La agenda al día").
  const [agendaNueva, setAgendaNueva] = useState<FuenteAgenda | null>(null)
  if (carga.datos && carga.datos !== cargados) {
    // Se ajusta durante el render (no en un efecto), así la primera pantalla ya sale con los datos.
    setCargados(carga.datos)
    setRecursos(carga.datos.recursos)
    setClientes(carga.datos.clientes)
    setServicios(carga.datos.servicios)
    setRoles(carga.datos.roles)
    setPersonas(carga.datos.personas)
    setSemanaGuardada(null)
    setEquipoGuardado(JSON.stringify({ personas: carga.datos.personas, roles: carga.datos.roles }))
    setReloj(carga.datos.reloj ?? null)
    // Los días de los turnos se cuentan desde hoy: si cambió el día, los de ayer ya no sirven.
    setCambios({})
    setAgregados([])
    setOcultos([])
    setNuevos([])
    setAgendaNueva(null)
    setPlantillas(carga.datos.mensajes ?? {})
    setCorreos(carga.datos.avisos ?? {})
    setRecordatorio(carga.datos.recordatorio ?? { canal: 'NINGUNO', horas: 24 })
    setPagosEquipo(carga.datos.pagosEquipo ?? [])
    setUnidos(carga.datos.unidos ?? {})
  }
  const agenda = agendaNueva ?? cargados?.agenda ?? null
  // Antes que cualquier cálculo de este render y de las pantallas: es idempotente.
  fijarReloj(reloj)
  // Con la API la hora avanza: cada minuto se actualiza; si cambió el día, se vuelve a cargar
  // (los días de la agenda se cuentan desde el de la carga).
  const tic = useEffectEvent(() => {
    const ahora = ahoraArgentina()
    if (reloj && ahora.hoy !== reloj.hoy) carga.reintentar()
    else setReloj(ahora)
  })
  useEffect(() => {
    if (!reloj) return
    const id = setInterval(tic, 60_000)
    return () => clearInterval(id)
  }, [reloj])
  // En un negocio real la seña es la de sus reglas, no la típica del rubro de la demo.
  const rubro = useMemo(() => (cargados?.senaPct !== undefined ? { ...rubroBase, sena: cargados.senaPct, senaFija: cargados.senaFija ?? 0 } : rubroBase), [rubroBase, cargados])
  // El horario del negocio. En la demo cambia apenas se guarda otro en Configuración → Horarios;
  // con la API, es el que devolvió el último guardado o, si no, el que trajo la carga.
  const semana = useMemo(() => semanaGuardada ?? (agenda ? agenda.semana(rubro) : semanaDe(rubro)), [semanaGuardada, agenda, rubro])
  // Los pausados de la demo viven en el navegador (el sitio los lee de ahí); los de la API llegan marcados.
  const nombresPausados = useMemo(() => (origen.tipo === 'demo' && demo.pausados?.rubro === rubro.key ? demo.pausados.nombres : []), [origen.tipo, demo.pausados, rubro.key])
  const servicios: ServicioPanel[] = useMemo(() => serviciosBase.map(({ pausado, ...s }) => ({ ...s, estado: pausado || nombresPausados.includes(s.nombre) ? 'pausado' : 'activo' })), [serviciosBase, nombresPausados])
  const serviciosActivos = servicios.filter(s => s.estado === 'activo')
  // Como quién se está mirando el panel. null = el dueño, con todo.
  const [comoElegido, setComo] = useState<VerComo | null>(null)
  // Quien entra con su cuenta del equipo ve el panel con su rol, siempre (no es un "ver como" del dueño).
  // Se lo reconoce por su cuenta o, si se sumó antes de las cuentas, por su mail. Sin ficha en el equipo, no ve nada.
  const cuentaEquipo = real?.cuenta && !real.cuenta.completo ? real.cuenta : null
  const miPersona = cuentaEquipo
    ? personas.find(p => p.memberId === cuentaEquipo.memberId) ?? personas.find(p => !!p.email && p.email.toLowerCase() === cuentaEquipo.email.toLowerCase()) ?? null
    : null
  const comoFijo: VerComo | null = !cuentaEquipo ? null : miPersona ? { rolId: miPersona.rolId, personaId: miPersona.id } : { rolId: 'sin-equipo' }
  const como = comoFijo ?? comoElegido

  // Los turnos de cada día (0 = hoy): los de ejemplo, más los agendados acá, con
  // sus cambios. Se arman una vez para dos meses para atrás y dos para adelante:
  // la agenda del mes y las ganancias miran muchos días a la vez.
  const porDia = useMemo(() => {
    // Un turno que el origen devolvió después de una acción (con la API, el mismo id) reemplaza al que trajo la carga.
    const propios = new Set(agregados.map(t => t.id))
    const deOrigen = (dia: number): TurnoAgenda[] => (agenda ? agenda.delDia(dia, recursos, semana).filter(t => !propios.has(t.id)) : [])
    const armar = (dia: number): TurnoAgenda[] => [...deOrigen(dia), ...agregados.filter(t => t.dia === dia)]
      .filter(t => !ocultos.includes(t.id) && recursos.some(r => r.id === t.recursoId))
      // Un turno de una ficha unida a otra es de la que queda.
      .map(t => ({ ...t, ...cambios[t.id], clienteId: principalDe(unidos, t.clienteId) }))
    const dias = new Map<number, TurnoAgenda[]>()
    for (let d = -DIAS_ARMADOS; d <= DIAS_ARMADOS; d++) dias.set(d, armar(d))
    return { dias, armar }
  }, [agenda, recursos, semana, agregados, ocultos, cambios, unidos])
  const delDia = (dia: number): TurnoAgenda[] => {
    const lista = porDia.dias.get(dia) ?? porDia.armar(dia)
    // Con el reloj real, "En curso" sigue la hora sin volver a cargar.
    return dia === 0 && reloj ? lista.map(t => aEstaHora(t, reloj.minutos)) : lista
  }
  /** En qué tramos atiende una agenda un día (contado desde hoy), sin feriados, vacaciones ni bloqueos. */
  const jornada = (recursoId: string, dia: number): Tramo[] => {
    const r = recursos.find(x => x.id === recursoId)
    return r ? restar(tramosDeRecurso(r, semana, indiceDia(dia)), agenda?.cerrado?.(recursoId, dia) ?? []) : []
  }

  // ── Quién mira ──
  const rolDe = (id: string) => roles.find(r => r.id === id)
  const puede = puedeDe(como, roles)
  const rolComo = como ? rolDe(como.rolId) ?? null : null
  const yo = como?.personaId ? personas.find(p => p.id === como.personaId) ?? null : null
  // Lo "propio" de quien mira: su agenda. Un rol sin nadie adentro se mira con la primera agenda, de muestra.
  const miRecurso = !como ? undefined : yo ? yo.recursoId : rolComo?.atiende ? recursos[0]?.id : undefined
  const soloMiAgenda = puede('agenda.ver') === 'propio'
  const recursosVista = puede('agenda.ver') === 'no' ? [] : soloMiAgenda ? recursos.filter(r => r.id === miRecurso) : recursos
  const delDiaVista = (dia: number): TurnoAgenda[] => (puede('agenda.ver') === 'no' ? [] : soloMiAgenda ? delDia(dia).filter(t => t.recursoId === miRecurso) : delDia(dia))
  const turnos = delDiaVista(0)
  const editaTurno = (t: Turno) => puede('agenda.editar') === 'todo' || (puede('agenda.editar') === 'propio' && t.recursoId === miRecurso)
  const puedeAgendar = puede('agenda.editar') !== 'no'
  const recursosAgendables = puede('agenda.editar') === 'propio' ? recursos.filter(r => r.id === miRecurso) : recursosVista
  const verContacto = puede('clientes.contacto') !== 'no'
  const verNumeros = puede('reportes.ver') !== 'no'
  const clientesVista = puede('clientes.ver') === 'todo' ? clientes
    : puede('clientes.ver') === 'propio' ? clientes.filter(c => clientesDeLaAgenda(miRecurso, delDia).has(c.id)) : []
  const telefonoDe = (c: Cliente) => (verContacto ? c.telefono : taparTelefono(c.telefono))

  // El plan de Órbita: qué se puede sumar (Equipo, Espacios, Avanzado) y si hay con quién repartir (Ganancias). Si no se puede
  // leer (alguien del equipo, un error), no se frena nada acá: los límites los pone la API.
  const [plan, setPlan] = useState<PlanDelPanel | null>(null)
  const [vueltaPlan, setVueltaPlan] = useState(0)
  const [planFallo, setPlanFallo] = useState(false)
  useEffect(() => {
    if (!origen.plan || cuentaEquipo) return
    let vivo = true
    origen.plan().then(p => { if (vivo) setPlan(p) }, () => { if (vivo) setPlanFallo(true) })
    return () => { vivo = false }
  }, [origen, cuentaEquipo, vueltaPlan])
  const sinEquipo = plan?.vigente === 'independiente'
  const finDePrueba = avisoDeFinDePrueba(plan)
  // Dentro de la app de celular no se ofrece nada pago (las tiendas de apps no lo permiten, lib/app/enApp.ts): los
  // avisos de plan de Equipo, Espacios y Avanzado traen el precio y «Ver planes», así que ahí no van; el de fin de
  // prueba avisa la fecha, sin el precio ni el botón.
  const enLaApp = useEnApp()
  const verPlanes = enLaApp ? undefined : () => ir('configuracion', 'suscripcion')

  const [abiertoEn, setAbiertoEn] = useState<{ id: string; dia: number } | null>(null)
  const abierto = abiertoEn ? delDia(abiertoEn.dia).find(t => t.id === abiertoEn.id) ?? null : null
  const [clienteSel, setClienteSel] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState<NuevoTurnoPre | null>(null)
  const [mensaje, setMensaje] = useState<MensajeWA | null>(null)

  // Aviso de la pantalla: confirma cada acción (nada se guarda, es la demo).
  const [avisar, aviso] = useAviso()
  // Numerador para lo que se crea en la demo (turnos, clientes). Arranca alto para no pisar los ids de ejemplo.
  const serie = useRef(1000)

  // Sube con cada cambio en los turnos o en el horario: los indicadores y la agenda se piden de nuevo.
  const [vueltaTurnos, setVueltaTurnos] = useState(0)

  // Lo que falta confirmar: en un negocio real, de hoy en adelante; en la demo, lo de hoy.
  const enOrden = (d: number) => [...delDiaVista(d)].sort((a, b) => a.inicio - b.inicio)
  const loQueViene = origen.tipo === 'demo' ? enOrden(0) : Array.from({ length: DIAS_ARMADOS + 1 }, (_, d) => enOrden(d)).flat()
  const porConfirmar = loQueViene.filter(t => t.estado === 'pendiente')
  const pendientes = porConfirmar.length
  // Señas por cobrar: los turnos de las próximas dos semanas que todavía no la pagaron. Solo si el
  // negocio pide seña; es lo que Pagos lista para cobrar y lo que cuenta el badge del menú.
  const senasPendientes: TurnoAgenda[] = pideSena(rubro)
    ? Array.from({ length: 14 }, (_, d) => delDia(d).filter(t => !t.senaPagada && (t.estado === 'confirmado' || t.estado === 'pendiente') && (d > 0 || t.inicio > AHORA)).sort((a, b) => a.inicio - b.inicio)).flat()
    : []
  // Qué secciones hay sale de secciones.ts (la tabla rubro → sidebar); acá cada una toma su nombre,
  // su ícono y su badge. Quien puede configurar las tiene todas; el resto, las que su rol permite.
  // Facturas: en un negocio real, y solo si el servidor puede facturar con ARCA.
  const [hayFacturas, setHayFacturas] = useState(false)
  const miraFacturas = origen.tipo !== 'demo' && puede('config.editar') !== 'no'
  useEffect(() => {
    if (!miraFacturas) return
    let vivo = true
    arcaTurnos.estado().then(e => { if (vivo) setHayFacturas(e.disponible) }, () => {})
    return () => { vivo = false }
  }, [miraFacturas])
  const visibles = seccionesVisibles(rubro.modo, puede).filter(s => s !== 'facturas' || (miraFacturas && hayFacturas))
  const veSeccion = (s: Vista) => visibles.includes(s)
  const enConfig = puede('config.editar') !== 'no'
  const negocioTxt = enConfig ? 'Negocio' : puede('equipo.editar') !== 'no' || puede('clientes.ver') === 'todo' ? 'El negocio' : 'Lo tuyo'
  const ITEM: Record<Vista, Omit<ItemNav, 'id'>> = {
    resumen: { label: 'Resumen', Icon: LayoutDashboard, grupo: 'Hoy' },
    agenda: { label: soloMiAgenda ? 'Mi agenda' : 'Agenda', Icon: CalendarDays, badge: pendientes || undefined, grupo: 'Hoy' },
    clientes: { label: puede('clientes.ver') === 'propio' ? `Mis ${pluralCliente(rubro).toLowerCase()}` : pluralCliente(rubro), Icon: Contact, grupo: negocioTxt },
    servicios: { label: 'Servicios', Icon: rubro.Icon, grupo: negocioTxt },
    equipo: { label: 'Equipo', Icon: Users, grupo: negocioTxt },
    espacios: { label: espaciosTxt(rubro), Icon: LayoutGrid, grupo: negocioTxt },
    ganancias: { label: puede('ganancias.ver') === 'propio' ? 'Mis ganancias' : 'Ganancias', Icon: HandCoins, grupo: negocioTxt },
    facturas: { label: 'Facturas', Icon: Receipt, grupo: negocioTxt },
    reglas: { label: 'Reglas de reserva', Icon: CalendarCog, grupo: 'Reservas' },
    mensajes: { label: 'Recordatorios y mensajes', Icon: Bell, grupo: 'Reservas' },
    pagos: { label: 'Pagos', Icon: Wallet, grupo: 'Reservas', badge: senasPendientes.length || undefined },
    configuracion: { label: 'Configuración', Icon: Settings, subs: SUBS_CONFIG },
    avanzado: { label: 'Avanzado', Icon: Sparkles },
  }
  const items: ItemNav[] = visibles.map(id => ({ id, ...ITEM[id] }))

  // ── Qué pantalla se ve: ?vista= y, en Configuración, ?tab= ──
  const vistaQuery = typeof router.query.vista === 'string' ? router.query.vista : 'resumen'
  const tabQuery = typeof router.query.tab === 'string' ? router.query.tab : ''
  // Los links viejos (?vista=configuracion&tab=servicios) abren la sección nueva y se corrigen en la barra.
  const redirigida = vistaQuery === 'configuracion' && TABS_VIEJAS[tabQuery] ? TABS_VIEJAS[tabQuery] : null
  const pedida = redirigida ?? vistaQuery
  // Una vista que este rol no tiene (?vista=ganancias para quien no las ve) cae en el resumen.
  const vista: Vista = esVista(pedida) && items.some(i => i.id === pedida) ? pedida : 'resumen'
  // "Más" (MasTurnos.tsx): del celular, donde hace de menú.
  const enMas = pedida === 'mas'
  const pantallaApp: PantallaApp = enMas ? 'mas' : vista
  const tab: TabConfig = SUBS_CONFIG.some(s => s.id === tabQuery) ? (tabQuery as TabConfig) : 'negocio'
  // Cómo se llama lo que está mirando, para las notas de un negocio piloto.
  const subPantalla = vista === 'configuracion' ? SUBS_CONFIG.find(s => s.id === tab)?.label : undefined
  const nombrePantalla = enMas ? 'Más' : subPantalla ? `Configuración: ${subPantalla}` : ITEM[vista].label

  // Cambia la URL (y nada más). La sub-sección de Configuración y la función abierta de Avanzado son
  // de esa sección: al cambiar de sección se van. Si no, "Avanzado" en el menú no volvía al hub desde
  // una función, y al volver más tarde se abría la última función en vez del hub.
  // En el celular cada pantalla queda en el historial: el botón atrás del teléfono vuelve a la anterior, como en una app.
  const celular = useEsCelular()
  const navegar = (v: string, t?: string, enHistorial = celular) => {
    const { tab: _t, funcion: _f, ver: _v, ...resto } = router.query
    void _t; void _f; void _v
    const destino = { pathname: router.pathname, query: { ...resto, vista: v, ...(t ? { tab: t } : {}) } }
    void (enHistorial ? router.push : router.replace)(destino, undefined, { shallow: true })
  }
  const ir = (v: string, t?: string) => { setClienteSel(null); navegar(v, t) }
  // Un link viejo se corrige en la barra apenas carga. Solo toca la URL: cambiar estado acá adentro
  // encadenaría otro render (y no hay ficha abierta todavía que cerrar).
  const redirigir = useEffectEvent((v: string) => navegar(v, undefined, false))
  useEffect(() => { if (redirigida) redirigir(redirigida) }, [redirigida])

  // Lo que se eligió en el "+": la sección entra con ese formulario abierto (`n` la monta de nuevo si ya se estaba ahí).
  const [alta, setAlta] = useState<{ que: Alta; n: number; pendiente: boolean } | null>(null)
  // Una vez abierto se consume: volver a esa sección más tarde no lo abre otra vez.
  const altaALaVista = !!alta?.pendiente && !enMas && vista === SECCION_DE_ALTA[alta.que]
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (altaALaVista) setAlta(a => a && { ...a, pendiente: false }) }, [altaALaVista])
  // Qué día y qué agenda se miran en la Agenda: el "+" da el turno ahí.
  const mirando = useRef<NuevoTurnoPre>({})
  const alMirar = useCallback((pre: NuevoTurnoPre) => { mirando.current = pre }, [])

  const nombreDe = (id: string) => clientes.find(c => c.id === id)?.nombre ?? '—'
  const pila = (id: string) => nombreDe(id).split(' ')[0]
  const abrir = (t: TurnoAgenda) => setAbiertoEn({ id: t.id, dia: t.dia ?? 0 })
  // Cerrar un rato: quien arma los horarios, cualquier agenda; el resto, las que maneja.
  const [cierre, setCierre] = useState<{ dia: number; recursoId?: string } | null>(null)
  const recursosCerrables = puede('config.editar') !== 'no' ? recursos : recursosAgendables
  const agendar = (pre: NuevoTurnoPre = {}) => { setAbiertoEn(null); setClienteSel(null); setNuevo(pre) }

  // ── Los primeros pasos de quien recién crea su negocio (PrimerosPasosTurnos.tsx) ──
  const guia = usePrimerosPasosTurnos({
    activa: !!real?.cuenta?.completo && !como && !enMas && !!cargados && !cargando && (!!plan || planFallo),
    rubro, elegido: plan?.elegido ?? null, vista, tab: vista === 'configuracion' ? tab : undefined,
    agendas: recursos.length, hayTurnos: [...porDia.dias.values()].some(l => l.length > 0), hayClientes: clientes.length > 0,
    onIr: ir, onAgendar: () => agendar(), enlaceReserva: () => enlaceReserva(),
  })

  // ── El tutorial de cada módulo y de cada formulario (TutorialTurnos.tsx) ──
  const sinInvitar = avisoDeEquipo(plan)?.tipo === 'frena'
  const soloEnGanancias = sinEquipo && personas.length <= 1
  const propiasGanancias = puede('ganancias.ver') === 'propio'
  const puedeLiquidar = puede('ganancias.liquidar') !== 'no'
  const quienMira = useMemo(
    () => ({ sinInvitar, solo: soloEnGanancias, puedeAgendar, propiaAgenda: soloMiAgenda, propiasGanancias, puedeLiquidar }),
    [sinInvitar, soloEnGanancias, puedeAgendar, soloMiAgenda, propiasGanancias, puedeLiquidar],
  )
  // Una función del Avanzado abre su pantalla solo si el plan la incluye (lo mismo que decide AvanzadoTurnos).
  const funcion = funcionesDe(rubro, !!real).find(f => f.id === router.query.funcion && (f.enTodos || !plan || plan.avanzado.vigente))
  const tutorial = useTutorialTurnos({
    rubro, quien: quienMira,
    pantalla: enMas ? 'mas' : vista === 'configuracion' ? `configuracion/${tab}` : vista === 'avanzado' && funcion ? `avanzado/${funcion.id}` : vista,
    libre: !!cargados && !cargando && !carga.error && !guia.enCurso && !comoElegido && (!cuentaEquipo || !!miPersona),
  })

  // ── Turnos ──
  // Con la API cada acción va al origen y el turno queda como lo devolvió (sin cambios locales encima).
  const aplicar = (t: TurnoAgenda) => {
    setVueltaTurnos(n => n + 1)
    setAgregados(a => [...a.filter(x => x.id !== t.id), t])
    setCambios(c => { const resto = { ...c }; delete resto[t.id]; return resto })
  }
  /** Qué se le dice al dueño sobre el aviso al cliente: en la demo, que se le avisó; con la API, si le llega por email o no. */
  const avisoA = (t: Pick<TurnoAgenda, 'conEmail'> | null | undefined, quien: string) =>
    !quien ? undefined : origen.tipo === 'demo' ? `Le avisamos a ${quien}.` : t?.conEmail ? `Le avisamos a ${quien} por email.` : `${quien} no dejó email: avisale vos.`
  const cambiarEstado = async (id: string, estado: EstadoTurno, turno = abierto, opciones?: { quedaSena?: boolean }) => {
    if (origen.turnos) {
      let r: Awaited<ReturnType<typeof origen.turnos.estado>>
      try { r = await origen.turnos.estado(id, estado, opciones) } catch (e) { noSePudo('No se cambió el turno', e); return }
      aplicar(r.turno)
      if (r.promovido) {
        // Alguien esperaba ese horario y la API le dio el lugar: su turno aparece y sale de la lista.
        aplicar(r.promovido)
        setVueltaEspera(n => n + 1)
        avisar('Turno cancelado', `El lugar pasó a ${nombreDe(r.promovido.clienteId)}, que estaba en la lista de espera. ${avisoA(r.promovido, pila(r.promovido.clienteId)) ?? ''}`.trim())
        return
      }
    } else setCambios(c => ({ ...c, [id]: { ...c[id], estado } }))
    const quien = turno ? pila(turno.clienteId) : ''
    if (estado === 'confirmado') avisar('Turno confirmado', avisoA(turno, quien))
    else if (estado === 'completado') avisar('Turno atendido', 'Quedó en el historial.')
    else if (estado === 'ausente') avisar('Marcado como ausente', quien ? `Queda anotado en la ficha de ${quien}.` : undefined)
    else if (estado === 'cancelado') avisar('Turno cancelado', !turno?.pagado ? 'El horario volvió a quedar libre.' : opciones?.quedaSena ? `Te quedás con los ${pesos(turno.pagado)} que ya pagó.` : `Acordate de devolverle ${pesos(turno.pagado)}.`)
  }
  /** Un «Atendido» o un «Ausente» marcado por error vuelve a estar confirmado. */
  const reabrirTurno = async (t: TurnoAgenda) => {
    if (origen.turnos) {
      try { aplicar(await origen.turnos.reabrir(t.id)) } catch (e) { noSePudo('No se pudo deshacer', e); return }
    } else setCambios(c => ({ ...c, [t.id]: { ...c[t.id], estado: 'confirmado' } }))
    avisar('Deshecho', 'El turno vuelve a estar confirmado.')
  }
  /** Una corrección del turno en el origen: lo deja como volvió y avisa. Dice si se pudo. */
  const corregir = async (hacer: () => Promise<TurnoAgenda>, listo: string, detalle: string | undefined, fallo: string): Promise<boolean> => {
    try { aplicar(await hacer()) } catch (e) { noSePudo(fallo, e); return false }
    avisar(listo, detalle)
    return true
  }
  const cobroDe = (t: TurnoAgenda): AccionesDeCobro | undefined => {
    const o = origen.turnos
    return o && {
      cobrar: (monto, metodo) => corregir(() => o.cobrar(t.id, monto, metodo), 'Cobro registrado', `${pesos(monto)} de ${nombreDe(t.clienteId)}`, 'No se registró el cobro'),
      cobros: o.cobros,
      anular: c => corregir(() => o.anularCobro(t.id, c.id), 'Cobro deshecho', `${pesos(c.monto)} · ${c.metodo}`, 'No se deshizo el cobro'),
    }
  }
  const cambiarPrecio = async (t: TurnoAgenda, precio: number): Promise<boolean> => {
    const o = origen.turnos
    if (o) return corregir(() => o.precio(t.id, precio), 'Precio cambiado', `Ahora sale ${pesos(precio)}.`, 'No se cambió el precio')
    setCambios(c => ({ ...c, [t.id]: { ...c[t.id], precio } }))
    avisar('Precio cambiado', `Ahora sale ${pesos(precio)}.`)
    return true
  }
  /** El mismo cambio para varios. Van de a uno, y si la API corta uno, los que ya pasaron quedan. */
  const cambiarVarios = async (ts: TurnoAgenda[], estado: EstadoTurno) => {
    const hechos: TurnoAgenda[] = []
    let fallo: unknown = null
    if (origen.turnos) {
      for (const t of ts) {
        try { hechos.push((await origen.turnos.estado(t.id, estado)).turno) } catch (e) { fallo = e; break }
      }
      hechos.forEach(aplicar)
    } else {
      setCambios(c => ({ ...c, ...Object.fromEntries(ts.map(t => [t.id, { ...c[t.id], estado }])) }))
      hechos.push(...ts)
    }
    const que = estado === 'confirmado' ? 'confirmados' : 'atendidos'
    if (fallo) noSePudo(`Quedaron ${que} ${hechos.length} de ${ts.length}`, fallo)
    else avisar(`${hechos.length} turnos ${que}`)
  }
  /**
   * Mover un turno: a otro horario del mismo día, o a otro día (ahí deja el suyo y aparece en el nuevo).
   * Arrastrándolo en la agenda puede pasar a otra agenda (`recursoId`) y su detalle no se abre.
   */
  const moverTurno = async (t: TurnoAgenda, aDia: number, inicio: number, { recursoId = t.recursoId, abrirlo = true }: { recursoId?: string; abrirlo?: boolean } = {}) => {
    const quien = pila(t.clienteId)
    const cambiaAgenda = recursoId !== t.recursoId
    const conQuien = cambiaAgenda ? `, ${rubro.modo === 'profesional' ? 'con' : 'en'} ${recursos.find(r => r.id === recursoId)?.nombre ?? ''}` : ''
    if (origen.turnos) {
      let movido: TurnoAgenda
      try { movido = await origen.turnos.mover(t.id, aDia, inicio, cambiaAgenda ? recursoId : undefined) } catch (e) { noSePudo('No se movió el turno', e); return }
      aplicar(movido)
      if (abrirlo) setAbiertoEn({ id: movido.id, dia: movido.dia ?? aDia })
      avisar('Turno reprogramado', `Pasó ${aDia === 0 ? 'a hoy' : aDia === 1 ? 'a mañana' : `al ${fechaLarga(aDia).toLowerCase()}`}, ${horaTxt(inicio)}${conQuien}. ${avisoA(movido, quien)}`)
      return
    }
    if (aDia === (t.dia ?? 0)) {
      setCambios(c => ({ ...c, [t.id]: { ...c[t.id], recursoId, inicio, estado: 'confirmado' } }))
      avisar('Turno reprogramado', `Pasó a las ${horaTxt(inicio)}${conQuien}. Le avisamos a ${quien}.`)
      return
    }
    const id = `n${++serie.current}`
    setOcultos(o => [...o, t.id])
    setAgregados(a => [...a.filter(x => x.id !== t.id), { ...t, id, recursoId, dia: aDia, inicio, estado: 'confirmado' }])
    if (abrirlo) setAbiertoEn({ id, dia: aDia })
    avisar('Turno reprogramado', `Pasó ${aDia === 0 ? 'a hoy' : aDia === 1 ? 'a mañana' : `al ${fechaLarga(aDia).toLowerCase()}`}, ${horaTxt(inicio)}${conQuien}. Le avisamos a ${quien}.`)
  }
  /** El mismo turno con otro servicio: cambian lo que dura y lo que sale. Devuelve si se pudo. */
  const cambiarServicio = async (t: TurnoAgenda, s: ServicioPanel): Promise<boolean> => {
    if (origen.turnos) {
      let r: Awaited<ReturnType<typeof origen.turnos.servicio>>
      try { r = await origen.turnos.servicio(t.id, s.id) } catch (e) { noSePudo('No se cambió el servicio', e); return false }
      aplicar(r.turno)
      const cuanto = r.turno.membresia === 'incluido' ? 'Incluido en su membresía.' : `Sale ${pesos(r.turno.precio)}.`
      const pagoDeMas = r.deMas > 0 ? ` Ya había pagado ${pesos(r.deMas)} de más: arreglalo con ${pila(t.clienteId) || 'la persona'}.` : ''
      const porVenir = (t.dia ?? 0) > 0 || ((t.dia ?? 0) === 0 && t.inicio > AHORA)
      avisar(`Ahora es ${s.nombre}`, [`${cuanto}${pagoDeMas}`, porVenir ? avisoA(r.turno, pila(t.clienteId)) : ''].filter(Boolean).join(' '))
      return true
    }
    setCambios(c => ({ ...c, [t.id]: { ...c[t.id], servicio: s.nombre, duracion: s.duracion, precio: s.precio } }))
    avisar(`Ahora es ${s.nombre}`, `Sale ${pesos(s.precio)}.`)
    return true
  }
  const registrarSena = async (t: TurnoAgenda) => {
    if (origen.turnos) {
      try { aplicar(await origen.turnos.sena(t.id)) } catch (e) { noSePudo('No se registró la seña', e); return }
    } else setCambios(c => ({ ...c, [t.id]: { ...c[t.id], senaPagada: true } }))
    avisar('Seña registrada', `${pesos(t.sena ?? senaDe(t.precio, rubro))} de ${nombreDe(t.clienteId)}`)
  }
  const crearTurno = async (t: Omit<TurnoAgenda, 'id'>, clienteNuevo?: ClienteNuevo) => {
    // Alguien que vino sin turno: queda atendido y se abre su detalle, para cobrarle.
    const yaVino = (t.dia ?? 0) < 0 || ((t.dia ?? 0) === 0 && t.inicio + t.duracion <= AHORA)
    if (origen.turnos) {
      const existente = clientes.find(c => c.id === t.clienteId)
      const quien = clienteNuevo ?? existente
      if (!quien) { avisar('Falta a quién', 'Elegí a alguien de la lista o cargá uno nuevo.'); return }
      const servicioId = t.servicioId ?? servicios.find(s => s.nombre === t.servicio)?.id
      const email = clienteNuevo ? clienteNuevo.email : existente?.email
      let creado: TurnoAgenda
      try {
        creado = await origen.turnos.crear(t, { ...(existente && !clienteNuevo ? { id: existente.id } : {}), nombre: quien.nombre, telefono: tieneTelefono(quien.telefono) ? quien.telefono : undefined, ...(email ? { email } : {}) }, servicioId)
      } catch (e) { noSePudo('No se dio el turno', e); return }
      if (clienteNuevo && !clientes.some(c => c.id === creado.clienteId)) {
        setClientes(cs => [...cs, { id: creado.clienteId, nombre: clienteNuevo.nombre, telefono: clienteNuevo.telefono || 'Sin teléfono', ...(clienteNuevo.email ? { email: clienteNuevo.email } : {}), visitas: 0, ultima: '—', gastado: 0 }])
      }
      let sinMarcar = false
      if (yaVino) try { creado = (await origen.turnos.estado(creado.id, 'completado')).turno } catch { sinMarcar = true }
      aplicar(creado)
      if (!yaVino) setNuevos(n => [...n, creado.id])
      // Era alguien que vino sin turno: su pedido queda respondido y en su celular lo ve.
      const pedidoId = nuevo?.pedidoId
      if (pedidoId) origen.avanzado?.responderPedido(pedidoId, 'aceptar').then(() => mostrador.sacar(pedidoId), () => mostrador.releer())
      setNuevo(null)
      guia.hizo('turno')
      if (yaVino) {
        setAbiertoEn({ id: creado.id, dia: creado.dia ?? 0 })
        avisar('Quedó anotado', sinMarcar ? 'Falta marcarlo atendido.' : `${quien.nombre} · ${cuandoTxt(creado.dia ?? 0)} a las ${horaTxt(creado.inicio)}`)
        return
      }
      avisar('Turno agendado', `${quien.nombre} · ${cuandoTxt(creado.dia ?? 0)} a las ${horaTxt(creado.inicio)}`)
      return
    }
    const sello = ++serie.current
    const clienteId = clienteNuevo ? `c${sello}` : t.clienteId
    if (clienteNuevo) {
      setClientes(cs => [...cs, { id: clienteId, nombre: clienteNuevo.nombre, telefono: clienteNuevo.telefono || 'Sin teléfono', visitas: 0, ultima: '—', gastado: 0, ...(esSalud(rubro) ? { obraSocial: 'Particular' } : {}) }])
    }
    setAgregados(a => [...a, { ...t, id: `n${sello}`, clienteId, ...(yaVino ? { estado: 'completado' as const } : {}) }])
    if (!yaVino) setNuevos(n => [...n, `n${sello}`])
    setNuevo(null)
    if (yaVino) setAbiertoEn({ id: `n${sello}`, dia: t.dia ?? 0 })
    avisar('Turno agendado', `${clienteNuevo?.nombre ?? nombreDe(clienteId)} · ${cuandoTxt(t.dia ?? 0)} a las ${horaTxt(t.inicio)}`)
  }
  /** Dónde reserva un cliente: en un negocio real, en su sitio (<slug>.orbita.site/reserva). */
  const enlaceReserva = () => `${window.location.origin}${real ? '/reserva' : `/turnos-demo/reserva?rubro=${encodeURIComponent(rubro.key)}`}`
  // WhatsApp a un cliente: el texto sale del estado del turno. El envío es
  // simulado (MensajeWhatsApp): la demo nunca le escribe a un teléfono.
  const escribirPorTurno = async (t: TurnoAgenda) => {
    const c = clientes.find(x => x.id === t.clienteId)
    if (!c) return
    const pila = c.nombre.split(' ')[0]
    const d = t.dia ?? 0
    const cuando = `${d === 0 ? 'hoy' : d === 1 ? 'mañana' : d === -1 ? 'ayer' : `el ${fechaLarga(d).toLowerCase()}`} a las ${horaTxt(t.inicio)}`
    // El texto es la plantilla del estado del turno (Recordatorios y mensajes), con sus datos.
    const id = plantillaDe(t.estado)
    // A un turno que sigue en pie se le manda su dirección: ahí lo ve, lo mueve o lo cancela.
    let link = enlaceReserva()
    const enPie = (t.estado === 'confirmado' || t.estado === 'pendiente') && (d > 0 || (d === 0 && t.inicio > AHORA))
    if (enPie && origen.turnos) try { link = await origen.turnos.enlace(t.id) } catch { /* el de reservar sirve igual */ }
    const texto = armarMensaje(plantillas[id] ?? plantillasDeFabrica()[id], { nombre: pila, servicio: t.servicio, cuando, negocio, link })
    setMensaje({ titulo: `Escribirle a ${pila}`, para: c.nombre, telefono: tieneTelefono(c.telefono) ? c.telefono : undefined, texto })
  }
  /** Guarda las plantillas en el origen (la config); si falla, el error trae su mensaje y quedan las de antes. */
  const guardarMensajes = async (p: Partial<Plantillas>) => {
    await origen.mensajes?.guardar(p)
    setPlantillas(p)
  }
  const guardarRecordatorio = async (r: Recordatorio) => {
    await origen.mensajes?.recordatorio(r)
    setRecordatorio(r)
  }
  const guardarCorreos = async (a: AvisosGuardados) => {
    await origen.mensajes?.avisos(a)
    setCorreos(a)
  }
  const escribirACliente = (c: Cliente) => setMensaje({
    titulo: `Escribirle a ${c.nombre.split(' ')[0]}`, para: c.nombre, telefono: tieneTelefono(c.telefono) ? c.telefono : undefined,
    texto: `¡Hola ${c.nombre.split(' ')[0]}! Te escribimos de ${negocio}. `,
  })
  /** El próximo turno de alguien, de ahora en adelante (mira las próximas tres semanas). */
  const proximoDe = (clienteId: string): TurnoAgenda | null => {
    for (let d = 0; d <= 21; d++) {
      const t = delDiaVista(d)
        .filter(x => x.clienteId === clienteId && (x.estado === 'confirmado' || x.estado === 'pendiente') && (d > 0 || x.inicio > AHORA))
        .sort((a, b) => a.inicio - b.inicio)[0]
      if (t) return t
    }
    return null
  }
  /** El próximo turno de cada uno, de una sola pasada por las tres semanas que vienen: la columna de la lista de Clientes. */
  const proximosDeTodos = () => {
    const out = new Map<string, TurnoAgenda>()
    for (let d = 0; d <= 21; d++) {
      for (const t of delDiaVista(d).filter(x => (x.estado === 'confirmado' || x.estado === 'pendiente') && (d > 0 || x.inicio > AHORA)).sort((a, b) => a.inicio - b.inicio)) {
        if (!out.has(t.clienteId)) out.set(t.clienteId, t)
      }
    }
    return out
  }
  /** Lo que alguien ya tuvo: sus turnos atendidos (o a los que faltó) de los últimos dos meses, del más reciente al más viejo. Es la misma agenda, no una lista aparte. */
  const historialDe = (clienteId: string): TurnoAgenda[] => {
    const out: TurnoAgenda[] = []
    for (let d = 0; d >= -62; d--) {
      out.push(...delDiaVista(d).filter(x => x.clienteId === clienteId && (x.estado === 'completado' || x.estado === 'ausente')).sort((a, b) => b.inicio - a.inicio))
    }
    return out
  }

  // Con la API, la ficha de un cliente trae todo lo que tuvo (no solo los dos meses de la agenda).
  // Se pide al abrirla y otra vez después de cada cambio de un turno; mientras llega, la de la agenda.
  const [historialApi, setHistorialApi] = useState<{ clave: string; lista: TurnoAgenda[] } | null>(null)
  const claveHistorial = clienteSel && origen.historialCliente ? `${clienteSel}|${vueltaTurnos}|${reloj?.hoy ?? ''}` : null
  useEffect(() => {
    const pedir = origen.historialCliente
    if (!claveHistorial || !clienteSel || !pedir) return
    let vivo = true
    pedir([clienteSel, ...unidasA(unidos, clienteSel)]).then(lista => { if (vivo) setHistorialApi({ clave: claveHistorial, lista }) }, () => { /* queda el de la agenda */ })
    return () => { vivo = false }
  }, [origen, clienteSel, claveHistorial, unidos])
  const historialDeSiempre = (clienteId: string) => !!historialApi && historialApi.clave === claveHistorial && clienteSel === clienteId
  const historialFicha = (clienteId: string): TurnoAgenda[] => {
    if (!historialDeSiempre(clienteId)) return historialDe(clienteId)
    // Lo mismo que la agenda: quien no la ve no ve turnos, y quien ve solo la suya, solo lo que atendió.
    if (puede('agenda.ver') === 'no') return []
    return historialApi!.lista.map(t => ({ ...t, clienteId: clienteId })).filter(t => !soloMiAgenda || t.recursoId === miRecurso)
  }
  // Un turno de antes de la agenda se ve en la ficha, pero no se abre: la agenda no lo tiene.
  const enLaAgenda = (t: TurnoAgenda) => delDia(t.dia ?? 0).some(x => x.id === t.id)

  // ── Altas, cambios y bajas de lo demás ──
  const guardar = <T extends { id: string }>(lista: T[], item: T) => (lista.some(x => x.id === item.id) ? lista.map(x => (x.id === item.id ? item : x)) : [...lista, item])
  // Los servicios se guardan en el origen (la API, o nada en la demo) y recién si sale bien cambian en
  // el panel: si la API dice que no (un nombre repetido, sin permiso), el aviso trae su mensaje y
  // todo queda como estaba. En la demo, los pausados además se llevan por nombre en el navegador:
  // es lo que lee el sitio de la demo.
  const enDemo = origen.tipo === 'demo'
  const setPausados = (nombres: string[]) => { if (enDemo) guardarDemo({ pausados: { rubro: rubro.key, nombres: [...new Set(nombres)] } }) }
  const aBase = (s: ServicioPanel, pausado = s.estado === 'pausado'): ServicioBase =>
    ({ id: s.id, nombre: s.nombre, duracion: s.duracion, precio: s.precio, online: s.online, ...(s.recursoIds?.length ? { recursoIds: s.recursoIds } : {}), ...(pausado ? { pausado: true } : {}) })
  const noSePudo = (titulo: string, e: unknown) => avisar(titulo, e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')

  // La lista de espera: solo con un origen que la tenga (la API). Se vuelve a traer después de cada
  // cambio que la toca (darle el lugar, quitar a alguien, una cancelación que se la dio a otro).
  const [esperas, setEsperas] = useState<EnEspera[]>([])
  const [vueltaEspera, setVueltaEspera] = useState(0)
  useEffect(() => {
    if (!origen.turnos || !cargados) return
    let vivo = true
    origen.turnos.espera().then(l => { if (vivo) setEsperas(l) }, () => { /* sin lista: la agenda se usa igual */ })
    return () => { vivo = false }
  }, [origen.turnos, cargados, vueltaEspera])
  const darLugar = async (e: EnEspera) => {
    if (!origen.turnos) return
    let t: TurnoAgenda
    try { t = await origen.turnos.darLugar(e.id) } catch (err) { noSePudo('No se le dio el lugar', err); setVueltaEspera(n => n + 1); return }
    if (!clientes.some(c => c.id === t.clienteId)) setClientes(cs => [...cs, { id: t.clienteId, nombre: e.nombre, telefono: e.telefono ?? 'Sin teléfono', visitas: 0, ultima: '—', gastado: 0 }])
    aplicar(t)
    setNuevos(n => [...n, t.id])
    setVueltaEspera(n => n + 1)
    avisar('Lugar asignado', `${e.nombre} · ${cuandoTxt(t.dia ?? 0)} a las ${horaTxt(t.inicio)}. ${e.conEmail ? 'Le avisamos por email.' : 'No dejó email: avisale vos.'}`)
  }
  // Lo que se pidió con el QR del mostrador: solo en un negocio real con el Avanzado, y para quien puede dar turnos.
  const mostrador = usePedidosMostrador(origen.avanzado, !!cargados && puedeAgendar && !!plan?.avanzado.vigente, vista === 'avanzado')
  const darTurnoA = (p: PedidoMostrador) => {
    const ficha = p.cliente && clientes.find(c => c.id === principalDe(unidos, p.cliente?.id ?? ''))
    agendar({ dia: 0, servicioId: p.datos.servicioId, pedidoId: p.id, ...(ficha ? { clienteId: ficha.id } : { nuevo: { nombre: p.nombre, telefono: verContacto ? p.telefono ?? '' : '' } }) })
  }
  const quitarDeEspera = async (e: EnEspera) => {
    if (!origen.turnos) return
    try { await origen.turnos.quitarDeEspera(e.id) } catch (err) { noSePudo('No se lo sacó de la lista', err); return }
    setEsperas(l => l.filter(x => x.id !== e.id))
    avisar('Salió de la lista de espera', e.nombre)
  }

  // ── Los indicadores del Resumen y la agenda al día ──
  // Con la API, los indicadores se piden al abrir el Resumen y después de cada cambio. Si cuentan
  // otros turnos que los del panel (entró una reserva desde el sitio, alguien cambió algo desde otra
  // computadora), se vuelve a traer la agenda: lo que se lee arriba es lo que se ve en la lista. Si
  // en el medio se hace otro cambio, la respuesta se descarta y se pide de nuevo.
  const [resumen, setResumen] = useState<{ datos: Resumenes | null; error: string | null }>({ datos: null, error: null })
  const [agendaVieja, setAgendaVieja] = useState(false)
  const enResumen = vista === 'resumen'
  const hoyReal = reloj?.hoy
  const agendaLocal: AgendaLocal = { agendas: recursos.map(r => r.id), turnosDelDia: delDia, jornada }
  const compararAgenda = useEffectEvent((datos: Resumenes) => { if (!mismosTurnos(datos, agendaLocal)) setAgendaVieja(true) })
  // Con el Resumen o la Agenda abiertos y sin tocar nada, se vuelve a pedir cada 2 minutos mientras la pestaña está
  // a la vista, y apenas se vuelve a ella: así entra lo que se reservó desde el sitio o desde otra computadora.
  const [pulsoResumen, setPulsoResumen] = useState(0)
  useEffect(() => {
    if (!origen.resumen || !(enResumen || vista === 'agenda') || !cargados) return
    const latir = () => { if (document.visibilityState === 'visible') setPulsoResumen(n => n + 1) }
    const id = setInterval(latir, RESUMEN_CADA_MS)
    document.addEventListener('visibilitychange', latir)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', latir) }
  }, [origen, enResumen, vista, cargados])
  useEffect(() => {
    const pedir = origen.resumen
    if (!pedir || !enResumen || !cargados) return
    let vivo = true
    pedirResumenes(pedir).then(
      datos => { if (vivo) { setResumen({ datos, error: null }); compararAgenda(datos) } },
      (e: unknown) => { if (vivo) setResumen({ datos: null, error: e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.' }) },
    )
    return () => { vivo = false }
  }, [origen, enResumen, cargados, hoyReal, vueltaTurnos, pulsoResumen])
  // La Agenda abierta mira todo lo que viene con un solo pedido: si no coincide, se trae de nuevo.
  const enAgenda = vista === 'agenda'
  const compararLoQueViene = useEffectEvent((datos: PorAgenda) => { if (!mismosEntre(datos, agendaLocal, [0, DIAS_ARMADOS])) setAgendaVieja(true) })
  useEffect(() => {
    const pedir = origen.resumen
    if (!pedir || !enAgenda || !cargados) return
    let vivo = true
    pedir(0, DIAS_ARMADOS).then(datos => { if (vivo) compararLoQueViene(datos) }, () => { /* sin aviso: se vuelve a mirar en el próximo pulso */ })
    return () => { vivo = false }
  }, [origen, enAgenda, cargados, hoyReal, vueltaTurnos, pulsoResumen])
  const traerAgenda = useEffectEvent(() => origen.cargar(rubroBase))
  const ponerAlDia = useEffectEvent((d: DatosPanel) => {
    // Justo cambió el día: los turnos se contarían desde otro hoy. El reloj del panel vuelve a cargar todo.
    if (d.reloj?.hoy !== hoyReal) return
    // Lo que entró mientras estaba abierto (del sitio, de WhatsApp, de otra computadora) se avisa.
    const tenia = new Set(Array.from({ length: DIAS_ARMADOS + 1 }, (_, dia) => delDia(dia)).flat().map(t => t.id))
    const entraron = Array.from({ length: DIAS_ARMADOS + 1 }, (_, dia) => d.agenda.delDia(dia, recursosVista, semana)).flat()
      .filter(t => !tenia.has(t.id) && (t.estado === 'confirmado' || t.estado === 'pendiente'))
    if (entraron.length === 1) avisar('Entró un turno', `${d.clientes.find(c => c.id === entraron[0].clienteId)?.nombre ?? entraron[0].servicio} · ${cuandoTxt(entraron[0].dia ?? 0)} a las ${horaTxt(entraron[0].inicio)}`)
    else if (entraron.length > 1) avisar(`Entraron ${entraron.length} turnos`, 'Ya están en la agenda.')
    setAgendaNueva(d.agenda)
    setSemanaGuardada(null)
    // La agenda nueva ya trae lo que se hizo acá; queda solo lo que está más lejos de lo que abarca.
    setAgregados(a => a.filter(t => Math.abs(t.dia ?? 0) > DIAS_ARMADOS))
    setCambios({})
    setClientes(cs => [...cs, ...d.clientes.filter(c => !cs.some(x => x.id === c.id))])
    setAgendaVieja(false)
  })
  useEffect(() => {
    if (!agendaVieja) return
    let vivo = true
    // Si falla, queda la agenda que había y se vuelve a intentar con el próximo cambio, el próximo pulso o al volver al Resumen.
    traerAgenda().then(d => { if (vivo) ponerAlDia(d) }, () => { /* sin aviso: el panel se usa igual */ })
    return () => { vivo = false }
  }, [agendaVieja, enResumen, vueltaTurnos, pulsoResumen])
  const indicadores = !enResumen ? null : origen.resumen ? resumen.datos : resumenesDeAgenda(agendaLocal)

  // Las invitaciones aceptadas: quien ya entró con su cuenta deja de figurar como pendiente.
  // Solo el dueño (o un administrador) ve las cuentas del negocio.
  useEffect(() => {
    const cuentasEq = origen.equipo?.cuentas
    if (!cuentasEq || !cargados || cuentaEquipo) return
    let vivo = true
    cuentasEq.estados().then(estados => {
      if (!vivo) return
      setPersonas(l => (l.some(p => p.memberId && p.pendiente && estados[p.memberId] === 'ACTIVE')
        ? l.map(p => (p.memberId && p.pendiente && estados[p.memberId] === 'ACTIVE' ? (({ pendiente, ...resto }) => { void pendiente; return resto })(p) : p))
        : l))
    }, () => { /* sin permiso para ver las cuentas: quedan como estaban */ })
    return () => { vivo = false }
  }, [origen.equipo, cargados, cuentaEquipo])

  // El equipo (personas, roles, cómo cobra cada uno) se guarda solo cuando cambia, en el origen
  // que lo sepa guardar (la API, en `datos` de la config). Se espera medio segundo para juntar
  // los cambios seguidos; si falla, el aviso lo dice y el próximo cambio vuelve a intentar.
  const guardarEquipo = useEffectEvent((json: string) => {
    origen.equipo?.guardar(personas, roles).then(() => setEquipoGuardado(json), (e: unknown) => noSePudo('No se guardó el equipo', e))
  })
  useEffect(() => {
    if (!origen.equipo || equipoGuardado === null) return
    const json = JSON.stringify({ personas, roles })
    if (json === equipoGuardado) return
    const t = setTimeout(() => guardarEquipo(json), 500)
    return () => clearTimeout(t)
  }, [origen.equipo, personas, roles, equipoGuardado])
  const guardarServicio = async (s: ServicioPanel, silencio?: boolean) => {
    const antes = servicios.find(x => x.id === s.id)
    let guardado: ServicioBase
    try {
      guardado = antes ? await origen.servicios.editar(aBase(s)) : await origen.servicios.crear(aBase(s), servicios.length)
    } catch (e) { noSePudo(antes ? 'No se guardaron los cambios' : 'No se creó el servicio', e); return }
    setServicios(l => (antes ? l.map(x => (x.id === s.id ? guardado : x)) : [...l, guardado]))
    guia.toco('servicios')
    // Un servicio pausado que cambia de nombre sigue pausado.
    if (antes?.estado === 'pausado' && antes.nombre !== s.nombre) setPausados(nombresPausados.map(n => (n === antes.nombre ? s.nombre : n)))
    if (!silencio) avisar(antes ? 'Cambios guardados' : 'Servicio creado', `${guardado.nombre} · ${duracionTxt(guardado.duracion)}`)
  }
  /** Varios precios juntos, de a uno: si uno falla, los demás quedan guardados y se dice cuántos faltaron. */
  const cambiarPrecios = async (precios: { id: string; precio: number }[]) => {
    const guardados: ServicioBase[] = []
    for (const { id, precio } of precios) {
      const s = servicios.find(x => x.id === id)
      if (!s) continue
      try { guardados.push(await origen.servicios.editar(aBase({ ...s, precio }))) } catch { /* se cuenta abajo */ }
    }
    setServicios(l => l.map(x => guardados.find(g => g.id === x.id) ?? x))
    const faltan = precios.length - guardados.length
    avisar(guardados.length ? 'Precios guardados' : 'No se guardaron los precios', faltan ? `${faltan} no se ${faltan === 1 ? 'pudo' : 'pudieron'} cambiar: probá de nuevo.` : `${guardados.length} servicio${guardados.length === 1 ? '' : 's'}`)
  }
  const borrarServicio = async (id: string) => {
    const s = servicios.find(x => x.id === id)
    try { await origen.servicios.borrar(id) } catch (e) { noSePudo('No se eliminó el servicio', e); return }
    setServicios(l => l.filter(x => x.id !== id))
    if (s?.estado === 'pausado') setPausados(nombresPausados.filter(n => n !== s.nombre))
    avisar('Servicio eliminado', s?.nombre)
  }
  /** Pausar saca el servicio del sitio y de Nuevo turno sin borrarlo; reanudar lo devuelve. */
  const pausarServicio = async (id: string, pausado: boolean) => {
    const s = servicios.find(x => x.id === id)
    if (!s) return
    if (pausado && serviciosActivos.length <= 1) { avisar('Es el único servicio activo', 'Sin él no habría nada para reservar. Creá otro antes de pausarlo.'); return }
    let guardado: ServicioBase
    try { guardado = await origen.servicios.editar(aBase(s, pausado)) } catch (e) { noSePudo(pausado ? 'No se pausó el servicio' : 'No se reanudó el servicio', e); return }
    setServicios(l => l.map(x => (x.id === id ? guardado : x)))
    setPausados(pausado ? [...nombresPausados, s.nombre] : nombresPausados.filter(n => n !== s.nombre))
    avisar(pausado ? 'Servicio pausado' : 'Servicio reanudado', pausado ? `${s.nombre} ya no se ofrece en tu sitio ni al dar un turno. Lo reanudás cuando quieras.` : `${s.nombre} vuelve a tu sitio y a Nuevo turno.`)
  }
  // Las agendas (los espacios de Espacios y, en los rubros por profesional, la de cada persona que
  // atiende) también se guardan en el origen, con el mismo criterio que los servicios.
  const ctxAgenda = (rolId?: string) => ({ rubro, semana, ...(rolId ? { rolId } : {}) })
  const guardarRecurso = async (r: Recurso) => {
    const era = recursos.some(x => x.id === r.id)
    let guardado: Recurso
    try {
      guardado = era ? await origen.agendas.editar(r, ctxAgenda()) : await origen.agendas.crear(r, { ...ctxAgenda(), orden: recursos.length })
    } catch (e) { noSePudo(era ? 'No se guardaron los cambios' : 'No se agregó a la agenda', e); return }
    setRecursos(l => (era ? l.map(x => (x.id === r.id ? guardado : x)) : [...l, guardado]))
    guia.toco('espacios')
    avisar(era ? 'Cambios guardados' : 'Agregado a la agenda', `${guardado.nombre} · ${guardado.dias}${guardado.horario ? `, ${guardado.horario}` : ''}`)
  }
  const borrarRecurso = async (id: string) => {
    const r = recursos.find(x => x.id === id)
    // Con reservas por delante la API no la borra: el aviso dice cuántas hay que mover o cancelar.
    try { await origen.agendas.borrar(id) } catch (e) { noSePudo('No se eliminó de la agenda', e); return }
    setRecursos(l => l.filter(x => x.id !== id))
    // Quien atendía ahí se queda sin espacio fijo.
    setPersonas(l => l.map(p => (p.recursoId === id ? { id: p.id, nombre: p.nombre, rolId: p.rolId, email: p.email, telefono: p.telefono, color: p.color, pago: p.pago, ...(p.pendiente ? { pendiente: true } : {}) } : p)))
    avisar('Eliminado de la agenda', r?.nombre)
  }
  // Unir dos fichas de la misma persona: la otra pasa a ser parte de la abierta. Se puede separar.
  const unirClientes = async (otraId: string, aId: string) => {
    const otra = clientes.find(c => c.id === otraId)
    const a = clientes.find(c => c.id === aId)
    if (!origen.clientes || !otra || !a) return
    try {
      const r = await origen.clientes.unir(otraId, aId, { nombre: otra.nombre, telefono: otra.telefono === 'Sin teléfono' ? null : otra.telefono })
      setUnidos(r.unidos); setClientes(r.clientes); setVueltaTurnos(n => n + 1)
      avisar('Fichas unidas', `Lo de ${otra.nombre} ahora está en la ficha de ${a.nombre}.`)
    } catch (e) { noSePudo('No se unieron las fichas', e) }
  }
  const separarCliente = async (clave: string) => {
    const u = unidos[clave]
    if (!origen.clientes || !u) return
    try {
      const r = await origen.clientes.separar(clave)
      setUnidos(r.unidos); setClientes(r.clientes); setVueltaTurnos(n => n + 1)
      avisar('Ficha separada', `${u.nombre} vuelve a tener su ficha.`)
    } catch (e) { noSePudo('No se separó la ficha', e) }
  }

  const fichaDe = (c: Cliente) => ({ nombre: c.nombre, ...(tieneTelefono(c.telefono) ? { telefono: c.telefono } : {}), ...(c.email ? { email: c.email } : {}) })
  /** Suma a alguien a la lista. Devuelve su ficha como quedó guardada, o null si no se pudo. */
  const agregarCliente = async (c: Cliente): Promise<Cliente | null> => {
    let nuevo = c
    if (origen.clientes) {
      try { nuevo = await origen.clientes.crear(fichaDe(c)) } catch (e) { noSePudo('No se pudo agregar', e); return null }
    }
    // Si ese teléfono o ese email ya era de alguien de la lista, vuelve su misma ficha.
    setClientes(l => (l.some(x => x.id === nuevo.id) ? l.map(x => (x.id === nuevo.id ? nuevo : x)) : [...l, nuevo]))
    avisar(`Agregado a tus ${pluralCliente(rubro).toLowerCase()}`, nuevo.nombre)
    return nuevo
  }
  /** Corrige el nombre, el teléfono o el email de alguien. */
  const editarCliente = async (c: Cliente): Promise<Cliente | null> => {
    if (origen.clientes) {
      try {
        const r = await origen.clientes.editar(c.id, fichaDe(c))
        setUnidos(r.unidos); setClientes(r.clientes); setClienteSel(r.clave)
        // Sus turnos también cambian de nombre (y de ficha, si cambió de teléfono).
        setAgendaVieja(true); setVueltaTurnos(n => n + 1)
        avisar('Datos guardados', c.nombre)
        return r.clientes.find(x => x.id === r.clave) ?? { ...c, id: r.clave }
      } catch (e) { noSePudo('No se guardaron los datos', e); return null }
    }
    setClientes(l => l.map(x => (x.id === c.id ? c : x)))
    avisar('Datos guardados', c.nombre)
    return c
  }

  // ── Equipo: personas, roles y pagos ──
  // En los rubros por profesional, quien atiende ES una agenda: guardar a la
  // persona guarda también su columna (nombre, color, días y horario), y eso
  // va al origen. Lo demás de la persona (email, teléfono, cómo cobra) y los
  // roles van a la config de Turnos (origen.equipo), y quien tiene mail tiene
  // además su cuenta para entrar al panel (origen/cuentasApi.ts).
  const sinCuentas = (conAgenda: boolean) => (enDemo ? 'Demo: no se mandó ninguna invitación.'
    : `${conAgenda ? 'Su agenda y sus datos quedaron guardados' : 'Quedó guardado en tu equipo'}. Sin mail no entra al panel: agregáselo cuando quieras.`)
  /** Con la API: invita a quien tiene mail y todavía no tiene cuenta, o le cambia el rol a la suya. */
  const cuentaDe = async (persona: Persona): Promise<{ persona: Persona; clave?: string; yaTenia?: boolean }> => {
    const cuentasEq = origen.equipo?.cuentas
    const rol = rolDe(persona.rolId)
    // En Independiente no hay cuentas del equipo: guardar la ficha de quien atiende no lo invita.
    if (!cuentasEq || !rol || rol.fijo || sinEquipo) return { persona }
    const anotar = (cuentaRolId: string) => { if (rol.cuentaRolId !== cuentaRolId) setRoles(l => l.map(x => (x.id === rol.id ? { ...x, cuentaRolId } : x))) }
    if (persona.email && !persona.memberId) {
      const r = await cuentasEq.invitar(persona, rol)
      anotar(r.cuentaRolId)
      return { persona: { ...persona, memberId: r.memberId, pendiente: true }, clave: r.clave, yaTenia: r.yaTenia }
    }
    const antes = personas.find(x => x.id === persona.id)
    if (persona.memberId && antes && antes.rolId !== persona.rolId) anotar(await cuentasEq.cambiarRol(persona.memberId, rol))
    return { persona }
  }
  const guardarPersona = async (p: Persona, agenda: Agenda | null): Promise<ResultadoCuenta | undefined> => {
    const antes = personas.find(x => x.id === p.id)
    const era = !!antes
    let persona = p
    const fallo = (e: unknown): ResultadoCuenta => ({ error: e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.', noSumado: !era })
    let conAgenda = false
    if (rubro.modo === 'profesional') {
      if (agenda) {
        const existente = p.recursoId ? recursos.find(x => x.id === p.recursoId) : undefined
        const rol = rolDe(p.rolId)
        // El dueño figura en la agenda con su oficio (Barbero), no con "Dueño/a".
        const r: Recurso = { id: p.recursoId ?? `r${++serie.current}`, nombre: p.nombre, rol: rol && !rol.fijo ? rol.nombre : rubro.profesional, color: p.color, ...agenda }
        let guardado: Recurso
        try {
          guardado = existente ? await origen.agendas.editar(r, ctxAgenda(p.rolId)) : await origen.agendas.crear(r, { ...ctxAgenda(p.rolId), orden: recursos.length })
        } catch (e) { noSePudo(era ? 'No se guardaron los cambios' : 'No se sumó al equipo', e); return fallo(e) }
        setRecursos(l => (existente ? l.map(x => (x.id === r.id ? guardado : x)) : [...l, guardado]))
        persona = { ...p, recursoId: guardado.id }
        conAgenda = true
      } else if (p.recursoId) {
        const sinAgenda = p.recursoId
        try { await origen.agendas.borrar(sinAgenda) } catch (e) { noSePudo('No se le sacó la agenda', e); return fallo(e) }
        setRecursos(l => l.filter(x => x.id !== sinAgenda))
        persona = { id: p.id, nombre: p.nombre, rolId: p.rolId, email: p.email, telefono: p.telefono, color: p.color, pago: p.pago, ...(p.pendiente ? { pendiente: true } : {}), ...(p.memberId ? { memberId: p.memberId } : {}), ...(p.desde ? { desde: p.desde } : {}) }
      }
    }
    // La cuenta va después de la agenda: si la invitación falla, la persona igual queda en el equipo.
    let clave: string | undefined
    let yaTenia: boolean | undefined
    let errorCuenta: string | undefined
    if (!enDemo) {
      try { ({ persona, clave, yaTenia } = await cuentaDe(persona)) } catch (e) {
        errorCuenta = fallo(e).error
        // Su cuenta sigue con el rol de antes: la ficha también, para que se pueda volver a intentar.
        if (antes && persona.memberId) persona = { ...persona, rolId: antes.rolId }
      }
    }
    setPersonas(l => guardar(l, persona))
    if (!era) guia.toco('equipo')
    if (errorCuenta) {
      avisar(era ? 'Se guardó, pero no su cuenta' : `${p.nombre} quedó en el equipo, sin invitación`, errorCuenta)
      return { error: errorCuenta }
    }
    if (yaTenia) {
      avisar(era ? 'Cambios guardados' : 'Sumado al equipo', `${p.nombre} ya tenía su cuenta: entra con la misma, con el rol que elegiste.`)
      return { yaTenia }
    }
    if (clave) {
      avisar(era ? 'Invitación enviada' : 'Sumado al equipo', `Le mandamos un mail a ${persona.email} para que entre a su panel.`)
      return { clave }
    }
    // En la demo, el aviso de siempre; con la API, además, qué quedó guardado y qué no.
    const detalle = enDemo ? (era ? p.nombre : `${p.nombre} · ${rolDe(p.rolId)?.nombre ?? ''}${p.email ? `. ${sinCuentas(conAgenda)}` : ''}`)
      : `${p.nombre}${era ? '' : ` · ${rolDe(p.rolId)?.nombre ?? ''}`}.${persona.email ? '' : ` ${sinCuentas(conAgenda)}`}`
    avisar(era ? 'Cambios guardados' : 'Sumado al equipo', detalle)
    return undefined
  }
  const borrarPersona = async (id: string) => {
    const p = personas.find(x => x.id === id)
    // Primero la agenda: con turnos por delante la API dice que no, y así no pierde el acceso quien sigue en el equipo.
    if (rubro.modo === 'profesional' && p?.recursoId) {
      const suAgenda = p.recursoId
      try { await origen.agendas.borrar(suAgenda) } catch (e) { noSePudo(`No se sacó a ${p.nombre} del equipo`, e); return }
      setRecursos(l => l.filter(x => x.id !== suAgenda))
    }
    if (p?.memberId && origen.equipo?.cuentas) {
      try { await origen.equipo.cuentas.quitar(p.memberId) } catch (e) {
        // Su agenda ya no está: queda en la lista, sin ella, para volver a intentarlo.
        if (rubro.modo === 'profesional') setPersonas(l => l.map(x => (x.id === id ? { ...x, recursoId: undefined } : x)))
        noSePudo(`No se le sacó el acceso a ${p.nombre}`, e)
        return
      }
    }
    setPersonas(l => l.filter(x => x.id !== id))
    avisar('Ya no está en el equipo', p?.nombre)
  }
  /** Los turnos que una agenda tiene por delante. */
  const porDelante = (recursoId: string) => Array.from({ length: DIAS_ARMADOS + 1 }, (_, d) => delDia(d)).flat()
    .filter(t => t.recursoId === recursoId && (t.estado === 'confirmado' || t.estado === 'pendiente' || t.estado === 'en-curso'))
  /** Le pasa a otra persona los turnos que alguien tiene por delante, a la misma hora. Los que no entran quedan donde estaban. */
  const pasarTurnos = async (deId: string, aId: string) => {
    const ts = porDelante(deId).filter(t => t.estado !== 'en-curso')
    const a = recursos.find(r => r.id === aId)
    let pasados = 0
    for (const t of ts) {
      const dia = t.dia ?? 0
      if (origen.turnos) {
        try { aplicar(await origen.turnos.mover(t.id, dia, t.inicio, aId)); pasados++ } catch { /* no entra: sigue donde estaba */ }
      } else if (horariosLibres(delDia(dia), jornada(aId, dia), aId, t.duracion, dia).includes(t.inicio)) {
        setCambios(c => ({ ...c, [t.id]: { ...c[t.id], recursoId: aId } })); pasados++
      }
    }
    const quedan = ts.length - pasados
    avisar(pasados ? `${pasados} turno${pasados === 1 ? '' : 's'} para ${a?.nombre ?? ''}` : 'No se pasó ninguno', quedan ? `${quedan} no entra${quedan === 1 ? '' : 'n'} en su agenda: movelo${quedan === 1 ? '' : 's'} a otra hora.` : undefined)
  }
  // Hasta cuándo está pago cada uno. En un negocio real, a quien todavía no se le registró ninguno se le debe desde que empezó.
  const pagadoHasta = ((hasta: Record<string, number>) => Object.fromEntries(personas.map(p => [p.id, hasta[p.id] ?? (enDemo ? pagadoHastaInicial(p) : sinPagosHasta(p, delDia))])))(pagadoHastaDe(pagosEquipo, hoyISO()))
  const guardarRol = async (nuevo: Rol) => {
    const antes = roles.find(x => x.id === nuevo.id)
    const era = !!antes
    // "Volver a como venía" trae el rol de fábrica, sin su rol del negocio: se le conserva.
    const r: Rol = antes?.cuentaRolId ? { ...nuevo, cuentaRolId: antes.cuentaRolId } : nuevo
    setRoles(l => guardar(l, r))
    if (r.cuentaRolId && origen.equipo?.cuentas) {
      try { await origen.equipo.cuentas.sincronizarRol(r) } catch (e) { noSePudo('El rol cambió, pero no los permisos de sus cuentas', e); return }
    }
    // El nombre del rol es lo que se lee debajo de cada agenda: en la API vive en cada agenda.
    if (rubro.modo === 'profesional') {
      const afectadas = recursos.filter(x => x.rol !== r.nombre && personas.some(p => p.recursoId === x.id && p.rolId === r.id))
      try {
        const guardadas = await Promise.all(afectadas.map(x => origen.agendas.editar({ ...x, rol: r.nombre }, ctxAgenda(r.id))))
        setRecursos(l => l.map(x => guardadas.find(g => g.id === x.id) ?? x))
      } catch (e) { noSePudo('El rol cambió, pero no en todas las agendas', e); return }
    }
    avisar(era ? 'Rol actualizado' : 'Rol creado', era ? `${r.nombre}: vale para todos los que lo tienen.` : `${r.nombre}: ya se lo podés dar a alguien del equipo.`)
  }
  const borrarRol = (id: string) => {
    const r = rolDe(id)
    setRoles(l => l.filter(x => x.id !== id))
    if (como?.rolId === id) setComo(null)
    avisar('Rol eliminado', r?.nombre)
  }
  const guardarPago = (personaId: string, pago: Pago) => {
    setPersonas(l => l.map(p => (p.id === personaId ? { ...p, pago } : p)))
    avisar('Forma de pago actualizada', personas.find(p => p.id === personaId)?.nombre)
  }
  const registrarPago = async (personaId: string, monto: number, adelantos: string[]) => {
    const p = personas.find(x => x.id === personaId)
    const cobro = p?.pago?.forma === 'alquiler'
    const nuevo: PagoEquipo = { id: crypto.randomUUID(), personaId, monto, hasta: hoyISO(), ...(adelantos.length ? { adelantos } : {}), ...(p ? { turnos: cubiertosHoy(p, delDia) } : {}) }
    // Con la API se guarda; en la demo queda en la pantalla.
    if (origen.equipo) {
      try { await origen.equipo.pago(nuevo) } catch (e) { noSePudo(cobro ? 'No se registró el cobro' : 'No se registró el pago', e); return }
    }
    setPagosEquipo(l => sumarPago(l, nuevo))
    avisar(cobro ? 'Cobro registrado' : 'Pago registrado', `${plata(monto)} · ${p?.nombre ?? ''}. Queda al día hasta hoy.`)
  }
  const deshacerPago = async (id: string) => {
    const pago = pagosEquipo.find(x => x.id === id)
    const p = personas.find(x => x.id === pago?.personaId)
    const cobro = p?.pago?.forma === 'alquiler'
    if (origen.equipo) {
      try { await origen.equipo.quitarPago(id) } catch (e) { noSePudo(cobro ? 'No se deshizo el cobro' : 'No se deshizo el pago', e); return }
    }
    setPagosEquipo(l => l.filter(x => x.id !== id))
    avisar(cobro ? 'Cobro deshecho' : 'Pago deshecho', `${pago ? plata(pago.monto) : ''} · ${p?.nombre ?? ''}. Vuelve a figurar como pendiente.`)
  }


  // ── Gastos y adelantos (Ganancias) ──
  // Se piden al entrar a Ganancias: seis meses para atrás alcanzan para el período más largo y para un adelanto viejo sin descontar.
  const [movimientos, setMovimientos] = useState<Movimiento[] | null>(null)
  const [errorMovimientos, setErrorMovimientos] = useState<string | null>(null)
  const [vueltaMovimientos, setVueltaMovimientos] = useState(0)
  // En Equipo, para decir cuánto se le debe a alguien antes de sacarlo de la lista.
  const enGanancias = vista === 'ganancias' || (vista === 'equipo' && puede('ganancias.ver') === 'todo')
  useEffect(() => {
    if (!enGanancias || !origen.movimientos) return
    let vivo = true
    origen.movimientos.listar(-180, 0).then(
      l => { if (vivo) { setMovimientos(l); setErrorMovimientos(null) } },
      (e: unknown) => { if (vivo) setErrorMovimientos(e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.') },
    )
    return () => { vivo = false }
  }, [enGanancias, origen, vueltaMovimientos])
  const crearMovimiento = async (m: MovimientoNuevo): Promise<boolean> => {
    if (!origen.movimientos) return false
    try {
      const nuevo = await origen.movimientos.crear(m)
      setMovimientos(l => [...(l ?? []), nuevo])
      avisar(m.tipo === 'ADELANTO' ? 'Adelanto anotado' : 'Gasto anotado', `${plata(nuevo.monto)} · ${nuevo.concepto}`)
      return true
    } catch (e) { noSePudo('No se pudo anotar', e); return false }
  }
  const borrarMovimiento = async (m: Movimiento) => {
    try { await origen.movimientos?.borrar(m.id) } catch (e) { noSePudo('No se pudo borrar', e); return }
    setMovimientos(l => (l ?? []).filter(x => x.id !== m.id))
    avisar(m.tipo === 'ADELANTO' ? 'Adelanto borrado' : 'Gasto borrado', `${plata(m.monto)} · ${m.concepto}`)
  }

  // ── Ver el panel como alguien del equipo ──
  const verComo = (c: VerComo) => {
    const p = c.personaId ? personas.find(x => x.id === c.personaId) : null
    setComo(c)
    setAbiertoEn(null); setNuevo(null); setMensaje(null)
    ir('resumen')
    avisar(p ? `Así ve el panel ${p.nombre.split(' ')[0]}` : `Así se ve con el rol ${rolDe(c.rolId)?.nombre ?? ''}`, 'Volvés a tu panel desde la franja de arriba.')
  }
  const volverAMiPanel = () => {
    setComo(null)
    setAbiertoEn(null); setNuevo(null); setMensaje(null)
    avisar('Volviste a tu panel')
  }
  const dueno = personas.find(p => rolDe(p.rolId)?.fijo)
  const usuario = como
    ? { id: yo?.id ?? 'rol', nombre: yo?.nombre ?? `Rol ${rolComo?.nombre ?? ''}`, rol: rolComo?.nombre ?? '', color: yo?.color ?? '#3B82F6' }
    : { id: dueno?.id ?? 'dueno', nombre: dueno?.nombre ?? negocio, rol: rolDe(dueno?.rolId ?? 'dueno')?.nombre ?? 'Dueño/a', color: dueno?.color ?? '#3B82F6' }
  const cambiarCuenta = (id: string | null) => { const p = id ? personas.find(x => x.id === id) : null; if (p) verComo({ rolId: p.rolId, personaId: p.id }); else volverAMiPanel() }
  const sitio = real ? '/' : `/turnos-demo/negocio?rubro=${encodeURIComponent(rubro.key)}`
  const cuentas = personas.filter(p => !rolDe(p.rolId)?.fijo).map(p => ({ id: p.id, nombre: p.nombre, rol: rolDe(p.rolId)?.nombre ?? 'Sin rol', color: p.color }))

  // ── Campanita y buscador del header ──
  const avisos: AvisoNav[] = [
    ...mostrador.pedidos.map(p => ({ id: `m-${p.id}`, Icon: BellRing, tono: 'aviso' as const, titulo: p.nombre, detalle: quePide(p), cuando: 'Ahora', nueva: true, onAbrir: () => ir('resumen') })),
    ...porConfirmar.slice(0, 20).map(t => ({ id: `p-${t.id}`, Icon: BellRing, tono: 'aviso' as const, titulo: `${nombreDe(t.clienteId)} todavía no confirmó`, detalle: `${horaTxt(t.inicio)} · ${t.servicio}`, cuando: cuandoTxt(t.dia ?? 0), nueva: true, onAbrir: () => abrir(t) })),
    ...agregados.filter(t => nuevos.includes(t.id) && !ocultos.includes(t.id) && recursosVista.some(r => r.id === t.recursoId)).map(t => ({ id: `n-${t.id}`, Icon: CalendarClock, tono: 'primario' as const, titulo: `Turno nuevo de ${nombreDe(t.clienteId)}`, detalle: `${horaTxt(t.inicio)} · ${t.servicio}`, cuando: cuandoTxt(t.dia ?? 0), onAbrir: () => abrir(t) })),
    ...turnos.filter(t => t.estado === 'ausente').map(t => ({ id: `a-${t.id}`, Icon: UserX, tono: 'error' as const, titulo: `${nombreDe(t.clienteId)} no vino a su turno`, detalle: `${horaTxt(t.inicio)} · ${t.servicio}`, cuando: 'Hoy', onAbrir: () => abrir(t) })),
    ...turnos.filter(t => t.estado === 'cancelado').map(t => ({ id: `c-${t.id}`, Icon: Ban, tono: 'primario' as const, titulo: `Se canceló el turno de ${nombreDe(t.clienteId)}`, detalle: `${horaTxt(t.inicio)} · quedó libre`, cuando: 'Hoy', onAbrir: () => abrir(t) })),
  ]
  const busqueda: ItemBusqueda[] = [
    ...items.flatMap(i => (i.subs?.length
      ? i.subs.map(s => ({ id: `ir-${i.id}-${s.id}`, grupo: 'Ir a', titulo: s.label, detalle: i.label, Icon: i.Icon, onElegir: () => ir(i.id, s.id) }))
      : [{ id: `ir-${i.id}`, grupo: 'Ir a', titulo: i.label, detalle: i.grupo, Icon: i.Icon, onElegir: () => ir(i.id) }])),
    ...turnos.map(t => ({ id: `t-${t.id}`, grupo: 'Turnos de hoy', titulo: `${horaTxt(t.inicio)} · ${nombreDe(t.clienteId)}`, detalle: `${t.servicio} · ${recursos.find(r => r.id === t.recursoId)?.nombre ?? ''} · ${ESTADO_TURNO[t.estado].label}`, Icon: CalendarDays, onElegir: () => abrir(t) })),
    ...loQueViene.filter(t => (t.dia ?? 0) > 0 && t.estado !== 'cancelado').map(t => ({ id: `t-${t.id}`, grupo: 'Próximos turnos', titulo: `${cuandoTxt(t.dia ?? 0)} ${horaTxt(t.inicio)} · ${nombreDe(t.clienteId)}`, detalle: `${t.servicio} · ${recursos.find(r => r.id === t.recursoId)?.nombre ?? ''}`, Icon: CalendarDays, onElegir: () => abrir(t) })),
    ...(puede('clientes.ver') !== 'no' ? clientesVista.map(c => ({ id: `c-${c.id}`, grupo: pluralCliente(rubro), titulo: c.nombre, detalle: `${telefonoDe(c)} · ${c.visitas} visita${c.visitas === 1 ? '' : 's'}`, Icon: Contact, onElegir: () => { ir('clientes'); setClienteSel(c.id) } })) : []),
    ...(veSeccion('servicios') ? servicios.map(s => ({ id: `s-${s.id}`, grupo: 'Servicios', titulo: s.nombre, detalle: `${duracionTxt(s.duracion)}${s.estado === 'pausado' ? ' · pausado' : ''}`, Icon: rubro.Icon, onElegir: () => ir('servicios') })) : []),
    ...(veSeccion('equipo') ? personas.map(p => ({ id: `e-${p.id}`, grupo: 'Equipo', titulo: p.nombre, detalle: rolDe(p.rolId)?.nombre, Icon: Users, onElegir: () => ir('equipo') })) : []),
  ]

  // Mover el turno abierto: los próximos días de su agenda y lo que tiene libre cada uno.
  const diasMover = (recursoId: string) => Array.from({ length: DIAS_ARMADOS }, (_, d) => ({ dia: d, cerrado: jornada(recursoId, d).length === 0 }))
  const libresMover = (d: number, recursoId: string) => {
    if (!abierto) return []
    return libresPorTramo(delDia(d), jornada(recursoId, d), recursoId, abierto.duracion, d, abierto.id)
      .map(g => ({ ...g, libres: g.libres.filter(m => !(d === (abierto.dia ?? 0) && m === abierto.inicio && recursoId === abierto.recursoId)) }))
  }
  const servicioDe = (t: TurnoAgenda) => servicios.find(s => (t.servicioId ? s.id === t.servicioId : s.nombre === t.servicio))
  const recursosMover = abierto ? recursosAgendables.filter(r => r.id === abierto.recursoId || loHace(servicioDe(abierto) ?? {}, r.id)) : []

  const config = { rubro, avisar }

  const bandeja = mostrador.pedidos.length > 0 && origen.avanzado ? (
    <PedidosMostrador rubro={rubro} pedidos={mostrador.pedidos} planes={mostrador.planes} avanzado={origen.avanzado} recursos={recursosAgendables} servicios={serviciosActivos} verContacto={verContacto}
      onListo={mostrador.sacar} onReleer={mostrador.releer} onAtendido={() => { setAgendaVieja(true); setVueltaTurnos(n => n + 1) }}
      onDarTurno={darTurnoA} onVerTurno={id => setAbiertoEn({ id, dia: 0 })} avisar={avisar} />
  ) : null

  // ── El panel como app en el celular (appMovil.ts): la barra de abajo, el "+" y la flecha de volver ──
  const puedeAlta: Record<Alta, boolean> = {
    cliente: puedeAgendar,
    servicio: true,
    gasto: !!origen.movimientos && (propiasGanancias ? enDemo || !!comoFijo : puedeLiquidar),
    persona: !sinInvitar,
    espacio: avisoDeAgendas(plan, recursos.length)?.tipo !== 'frena',
  }
  const ALTA: Record<Alta, { label: string; Icon: LucideIcon }> = {
    cliente: { label: esSalud(rubro) ? 'Paciente' : 'Cliente', Icon: UserPlus },
    servicio: { label: 'Servicio', Icon: rubro.Icon },
    gasto: { label: 'Gasto', Icon: Wallet },
    persona: { label: 'Alguien del equipo', Icon: Users },
    espacio: { label: rubro.familia === 'salud' ? 'Consultorio' : rubro.familia === 'deporte' ? 'Equipo' : 'Cabina', Icon: LayoutGrid },
  }
  const altas = altasDe(visibles, puedeAlta)
  const enFuncion = vista === 'avanzado' && !!funcion
  const vuelve = volverA(pantallaApp, visibles, enFuncion)
  const app: AppPanel = {
    pestanas: pestanasDe(visibles).map(p => ({
      id: p, label: p === 'mas' ? 'Más' : ITEM[p].label, Icon: p === 'mas' ? Menu : ITEM[p].Icon,
      badge: p === 'agenda' ? pendientes : 0, badgeTxt: 'por confirmar',
    })),
    activa: pestanaActiva(pantallaApp, visibles),
    onIr: id => ir(id),
    conBarra: conBarra(pantallaApp, enFuncion),
    entrada: pantallaApp === 'resumen',
    titulo: enMas ? 'Más' : vista === 'resumen' ? negocio : enFuncion && funcion ? funcion.label : vista === 'configuracion' ? SUBS_CONFIG.find(s => s.id === tab)?.label ?? 'Configuración' : ITEM[vista].label,
    onVolver: vuelve ? () => ir(vuelve) : undefined,
    crear: !cargando && !carga.error && (puedeAgendar || altas.length > 0) ? {
      principal: puedeAgendar ? { id: 'turno', label: 'Turno', detalle: 'Elegís para quién, el día y la hora', Icon: CalendarPlus, onElegir: () => agendar(vista === 'agenda' && !enMas ? mirando.current : {}) } : undefined,
      opciones: altas.map(a => ({ id: a, ...ALTA[a], onElegir: () => { setAlta({ que: a, n: (alta?.n ?? 0) + 1, pendiente: true }); ir(SECCION_DE_ALTA[a]) } })),
      ayuda: 'turnos-nuevo',
    } : undefined,
  }
  const abreAlta = (a: Alta) => !!alta?.pendiente && alta.que === a
  const claveAlta = alta?.n ?? 0

  return (
    <LayoutPanel
      producto="Turnos"
      sinTira={!!real}
      negocio={negocio}
      rubro={rubro.label}
      menuNegocio={real ? <EspaciosDelNegocio negocio={negocio} rubro={rubro.label} rubroDe={rubroDeEspacio} /> : undefined}
      fecha={real && !reloj ? undefined : ahoraCorto()}
      items={items}
      activo={pantallaApp}
      app={app}
      tab={!enMas && vista === 'configuracion' ? tab : undefined}
      onIr={ir}
      sitio={sitio}
      accion={<>
        {!cargando && !carga.error && tutorial.boton}
        {real?.cuenta?.completo && !como && <NovedadesTurnos enInicio={vista === 'resumen'} abrirSolo={!!cargados && clientes.length > 0 && !guia.enCurso} onIr={ir} />}
      </>}
      avisos={avisos}
      busqueda={busqueda}
      buscar="Buscar turno o cliente"
      usuario={usuario}
      cuentas={cuentaEquipo ? [] : cuentas}
      viendoComo={comoElegido ? usuario.id : null}
      onCuenta={cambiarCuenta}
      franja={cuentaEquipo && !miPersona && cargados ? (
        <div className="tu-como" role="status">
          <Eye size={15} aria-hidden />
          <span>Tu cuenta todavía no está en el equipo de Turnos. Pedile al dueño que te sume en Equipo con <b>{cuentaEquipo.email}</b>.</span>
        </div>
      ) : comoElegido && !cuentaEquipo ? (
        <div className="tu-como" role="status">
          <Eye size={15} aria-hidden />
          <span>Estás viendo el panel como <b>{usuario.nombre}</b>{yo ? <> · {usuario.rol}</> : null}. Ve solo lo que su rol le permite.</span>
          <button type="button" className="rv-btn rv-btn--sm" onClick={volverAMiPanel}>Volver a mi panel</button>
        </div>
      ) : guia.franja}
      cargando={cargando}
    >
      <style>{CSS_PANEL}</style>

      {/* Mientras llegan los datos, la silueta de la sección; las secciones recién se montan con ellos. */}
      {enMas && (carga.error || !cargando) ? (
        <MasTurnos
          negocio={negocio} usuario={usuario} items={items.filter(i => !pestanasDe(visibles).some(p => p === i.id))} busqueda={busqueda} onIr={ir}
          sitio={sitio} real={!!real} rubroDe={rubroDeEspacio}
          cuentas={cuentaEquipo ? [] : cuentas} viendoComo={!!comoElegido && !cuentaEquipo} onCuenta={cambiarCuenta}
        />
      ) : carga.error ? (
        <Vacio titulo="No pudimos abrir el panel" texto={carga.error} accion={<button type="button" className="rv-btn rv-btn--primario" onClick={carga.reintentar}>Reintentar</button>} />
      ) : cargando ? (
        // La Agenda va a todo el ancho, y su silueta también: si no, al llegar los datos la pantalla pega un salto.
        <div style={vista === 'agenda' ? { ['--rv-ancho' as string]: 'none' } : undefined}>
          <SkeletonVista forma={FORMAS[vista]} nombre={vista === 'configuracion' ? SUBS_CONFIG.find(s => s.id === tab)?.label : items.find(i => i.id === vista)?.label} />
        </div>
      ) : (
        <>
          {tutorial.fila}
          {vista === 'resumen' && finDePrueba && <AvisoPlan aviso={verPlanes ? finDePrueba : { ...finDePrueba, texto: '' }} onVerPlanes={verPlanes} />}
          {vista === 'resumen' && bandeja}
          {vista === 'resumen' && (
            <ResumenDia
              negocio={negocio} saludo={como ? (yo?.nombre.split(' ')[0] ?? rolComo?.nombre ?? negocio) : negocio} rubro={rubro} turnos={turnos} clientes={clientes} recursos={recursosVista}
              indicadores={indicadores} error={origen.resumen ? resumen.error : null} onReintentar={() => { setResumen({ datos: null, error: null }); setVueltaTurnos(n => n + 1) }}
              enlaceReserva={enlaceReserva} jornada={id => jornada(id, 0)} duraciones={serviciosActivos.map(s => s.duracion)} puedeAgendar={puedeAgendar} verNumeros={verNumeros}
              onAbrir={abrir} onIr={ir} onNuevo={agendar} onCompartir={setMensaje}
            />
          )}
          {vista === 'agenda' && (
            <Agenda
              rubro={rubro} semana={semana} recursos={recursosVista} turnosDelDia={delDiaVista} jornada={jornada} clientes={clientes} puedeAgendar={puedeAgendar} onAbrir={abrir} onNuevo={agendar}
              onMirar={alMirar} editables={puedeAgendar ? recursosAgendables.map(r => r.id) : []} onMover={(t, d, inicio, recursoId) => moverTurno(t, d, inicio, { recursoId, abrirlo: false })} onEstado={(t, estado) => cambiarEstado(t.id, estado, t)} onVarios={cambiarVarios}
              onCerrarRato={origen.cierres && recursosCerrables.length > 0 ? setCierre : undefined}
              arriba={bandeja || undefined}
              avisos={[
                ...(!enDemo && pendientes > 0 ? [{ id: 'confirmar', titulo: 'Por confirmar', cuantos: porConfirmar.length, lista: (cerrar: () => void) => <PorConfirmar turnos={porConfirmar} recursos={recursosVista} nombreDe={nombreDe} puedeConfirmar={t => editaTurno(t) && ((t.dia ?? 0) > 0 || t.inicio > AHORA)} onAbrir={t => { cerrar(); abrir(t) }} onConfirmar={t => cambiarEstado(t.id, 'confirmado', t)} /> }] : []),
                ...(esperas.length > 0 ? [{ id: 'espera', titulo: 'Lista de espera', cuantos: esperas.length, lista: () => <ListaEspera esperas={esperas} recursos={recursos} puedeEditar={puedeAgendar} verContacto={verContacto} onDarLugar={darLugar} onQuitar={quitarDeEspera} /> }] : []),
              ]}
            />
          )}
          {vista === 'clientes' && (
            <Clientes key={claveAlta} alta={abreAlta('cliente')}
              rubro={rubro} clientes={clientesVista} selId={clienteSel} onSel={setClienteSel}
              proximo={proximoDe} proximos={proximosDeTodos()} historial={historialFicha} deSiempre={historialDeSiempre} abrible={enLaAgenda}
              unidas={id => unidasA(unidos, id).map(clave => ({ clave, nombre: unidos[clave].nombre, telefono: unidos[clave].telefono }))}
              onUnir={origen.clientes && puede('clientes.ver') === 'todo' && verContacto && puedeAgendar ? unirClientes : undefined}
              onSeparar={origen.clientes && puede('clientes.ver') === 'todo' && verContacto && puedeAgendar ? separarCliente : undefined}
              onAbrirTurno={t => { setClienteSel(null); abrir(t) }}
              onAgregar={agregarCliente} onEditar={puedeAgendar && verContacto ? editarCliente : undefined} real={!enDemo} onAgendar={c => agendar({ clienteId: c.id })} onWhatsApp={escribirACliente}
              verContacto={verContacto} verNumeros={verNumeros} puedeAgendar={puedeAgendar} soloLosSuyos={puede('clientes.ver') === 'propio'}
              servicios={serviciosBase} principal={id => principalDe(unidos, id)}
            />
          )}
          {vista === 'servicios' && veSeccion('servicios') && <Servicios key={claveAlta} alta={abreAlta('servicio')} rubro={rubro} servicios={servicios} recursos={recursos} onPrecios={cambiarPrecios} onGuardar={guardarServicio} onBorrar={borrarServicio} onPausar={pausarServicio} />}
          {vista === 'equipo' && veSeccion('equipo') && (
            <Equipo key={claveAlta} alta={abreAlta('persona')}
              rubro={rubro} semana={semana} personas={personas} roles={roles} recursos={recursos} turnos={delDia(0)} jornada={id => jornada(id, 0)}
              onGuardar={guardarPersona} onBorrar={borrarPersona} porDelante={id => porDelante(id).length} onPasarTurnos={pasarTurnos}
              debeA={puede('ganancias.ver') === 'todo' && (movimientos || !origen.movimientos) ? p => pendienteDe(p, pagadoHasta[p.id], pagosEquipo, movimientos ?? [], delDia).neto : undefined} onGuardarRol={guardarRol} onBorrarRol={borrarRol} onVerComo={verComo} real={!enDemo} verPago={puede('ganancias.ver') === 'todo'}
              plan={plan} onVerPlanes={verPlanes}
            />
          )}
          {vista === 'espacios' && veSeccion('espacios') && (
            <Espacios key={claveAlta} alta={abreAlta('espacio')} rubro={rubro} semana={semana} recursos={recursos} turnos={delDia(0)} jornada={id => jornada(id, 0)} personas={personas} onGuardar={guardarRecurso} onBorrar={borrarRecurso} plan={plan} onVerPlanes={verPlanes} />
          )}
          {vista === 'ganancias' && veSeccion('ganancias') && (
            <Ganancias key={claveAlta} alta={abreAlta('gasto')}
              rubro={rubro} personas={puede('ganancias.ver') === 'propio' ? (yo ? [yo] : []) : personas} roles={roles} clientes={clientes} turnosDelDia={delDia}
              pagadoHasta={pagadoHasta}
              pagos={pagosEquipo} onDeshacer={deshacerPago}
              alcance={puede('ganancias.ver') === 'propio' ? 'propio' : 'todo'} puedeLiquidar={puede('ganancias.liquidar') !== 'no'}
              onPagar={registrarPago} onPago={guardarPago} onAvisar={setMensaje}
              pedirCobros={origen.cobros} vuelta={vueltaTurnos} solo={sinEquipo && personas.length <= 1}
              movimientos={movimientos} errorMovimientos={errorMovimientos} onReintentarMovimientos={() => setVueltaMovimientos(n => n + 1)}
              onCrearMovimiento={crearMovimiento} onBorrarMovimiento={borrarMovimiento} esSuCuenta={enDemo || !!comoFijo} recursos={recursos} jornada={jornada}
            />
          )}
          {vista === 'facturas' && <Facturas puedeAnular={puede('caja.cobrar') !== 'no'} />}
          {vista === 'reglas' && <Reservas {...config} servicios={serviciosActivos} />}
          {vista === 'mensajes' && (
            <Mensajes {...config} turnosHoy={turnos} nombreDe={nombreDe} onAbrir={abrir}
              real={origen.mensajes ? { negocio, plantillas, servicio: serviciosActivos[0]?.nombre, enlaceReserva, onGuardar: guardarMensajes, recordatorio, onRecordatorio: guardarRecordatorio, avisos: correos, onAvisos: guardarCorreos, conEquipo: personas.length > 1, plantillaWhatsapp: origen.mensajes.plantillaWhatsapp, onVerPlan: verPlanes } : undefined} />
          )}
          {vista === 'pagos' && <Pagos {...config} real={!enDemo} senas={senasPendientes} nombreDe={nombreDe} onAbrir={abrir} onRegistrar={registrarSena} onIr={ir} />}
          {vista === 'configuracion' && tab === 'negocio' && <Negocio {...config} />}
          {vista === 'configuracion' && tab === 'horarios' && <Horarios {...config} semana={semana} onSemanaGuardada={(s, rs) => { setSemanaGuardada(s); setRecursos(rs); setVueltaTurnos(n => n + 1) }} onDiasCerrados={() => { setAgendaVieja(true); setVueltaTurnos(n => n + 1) }} />}
          {vista === 'configuracion' && tab === 'apariencia' && <Apariencia {...config} onGuardada={() => guia.hizo('pagina')} />}
          {vista === 'configuracion' && tab === 'dominio' && <Dominio {...config} />}
          {vista === 'configuracion' && tab === 'suscripcion' && <Suscripcion {...config} onPlanCambiado={() => setVueltaPlan(n => n + 1)} />}
          {vista === 'avanzado' && <AvanzadoTurnos rubro={rubro} avisar={avisar} servicios={serviciosBase} recursos={recursos} plan={plan} onVerPlanes={verPlanes} />}
        </>
      )}

      {/* key: cada turno abre su detalle con el estado interno (mover, cancelar) de cero */}
      {abierto && (
        <DetalleTurno
          key={abierto.id}
          turno={abierto}
          historial={origen.turnos?.historial}
          rubro={rubro}
          cliente={clientes.find(c => c.id === abierto.clienteId)}
          recurso={recursos.find(r => r.id === abierto.recursoId)}
          diasMover={diasMover}
          libresMover={libresMover}
          puedeEditar={editaTurno(abierto)}
          puedeCobrar={puede('caja.cobrar') !== 'no'}
          conFactura={!enDemo && puede('caja.cobrar') !== 'no'}
          verContacto={verContacto}
          onCerrar={() => setAbiertoEn(null)}
          onEstado={(id, estado, opciones) => cambiarEstado(id, estado, abierto, opciones)}
          onReabrir={() => reabrirTurno(abierto)}
          cobro={cobroDe(abierto)}
          onPrecio={puede('servicios.editar') !== 'no' && editaTurno(abierto) ? precio => cambiarPrecio(abierto, precio) : undefined}
          onNota={origen.turnos && editaTurno(abierto) ? nota => corregir(() => origen.turnos!.nota(abierto.id, nota), nota ? 'Nota guardada' : 'Nota borrada', undefined, 'No se guardó la nota') : undefined}
          recursosMover={recursosMover}
          onMover={(d, inicio, recursoId) => moverTurno(abierto, d, inicio, { recursoId })}
          servicios={serviciosActivos.filter(s => s.id !== servicioDe(abierto)?.id && loHace(s, abierto.recursoId)).map(s => ({ ...s, entra: entraEnSuLugar(delDia(abierto.dia ?? 0), jornada(abierto.recursoId, abierto.dia ?? 0), abierto, s.duracion) }))}
          onServicio={s => cambiarServicio(abierto, s)}
          onSena={() => registrarSena(abierto)}
          onAgendarOtro={() => agendar({ clienteId: abierto.clienteId, recursoId: abierto.recursoId })}
          onWhatsApp={() => void escribirPorTurno(abierto)}
        />
      )}

      {nuevo && <NuevoTurno rubro={rubro} pre={nuevo} clientes={clientesVista.length ? clientesVista : clientes} recursos={recursosAgendables} servicios={serviciosActivos} turnosDelDia={delDia} jornada={jornada} verContacto={verContacto} onCerrar={() => setNuevo(null)} onCrear={crearTurno} />}
      {cierre && origen.cierres && (
        <CerrarRato recursos={recursosCerrables} puedeTodos={puede('config.editar') !== 'no' || puede('agenda.editar') === 'todo'} dia={cierre.dia} recursoId={cierre.recursoId} cierres={origen.cierres}
          onCerrar={() => setCierre(null)} onHecho={(titulo, detalle) => { setAgendaVieja(true); setVueltaTurnos(n => n + 1); avisar(titulo, detalle) }} />
      )}
      {mensaje && <MensajeWhatsApp key={mensaje.texto} mensaje={mensaje} real={!enDemo} onCerrar={() => setMensaje(null)} avisar={avisar} />}
      {guia.encima}
      {tutorial.encima}
      {real?.cuenta && <ComentariosPiloto cuentaId={real.cuenta.memberId} pantalla={nombrePantalla} />}
      {aviso}
    </LayoutPanel>
  )
}
