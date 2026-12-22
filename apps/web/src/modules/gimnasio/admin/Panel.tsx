// Panel del gimnasio, con el armazón del panel de Tienda (LayoutPanel): la
// barra lateral con todas las secciones a la vista, agrupadas en Hoy (Clases,
// Alumnos, Ingresos), Negocio (Equipo, Actividades y salas, Planes y precios)
// y Reservas (Reglas, Días sin clases, Recordatorios y mensajes, Pagos), más
// Calendarios y Configuración (Datos del negocio, Horarios).
//
// La URL dice dónde se está: ?rubro=&vista=&tab= y, dentro de una sección, lo
// que abrió (?clase=, ?dia=, ?ver=, ?socio=): un aviso de la campanita o el
// buscador llegan directo a una ficha, y el link se puede compartir. Los
// links viejos (?vista=configuracion&tab=planes) siguen abriendo lo correcto:
// se redirigen a la sección nueva.
//
// Los datos y las acciones salen del origen (datos/origen): la demo, con todo
// en el navegador (un check-in hecho acá se ve en "Mis clases"), o la API de
// reservas con la sesión del panel. Con la API, el día y la hora son los de
// verdad, el rubro y el sitio son los del negocio, lo que la API rechaza se
// avisa con su mensaje, y las secciones que todavía no guardan allá lo dicen
// en la franja de arriba.
import { useEffect, useEffectEvent } from 'react'
import { useRouter } from 'next/router'
import { BellRing, CalendarDays, CalendarOff, CalendarRange, CloudOff, HandCoins, Hourglass, MessageCircle, RefreshCw, Settings, Shapes, SlidersHorizontal, Tag, UserRound, UserX, Users, Wallet } from 'lucide-react'
import LayoutPanel, { type AvisoNav, type ItemBusqueda, type ItemNav } from '@/design-system/reservas/LayoutPanel'
import { Vacio, useAviso } from '@/design-system/reservas/piezas'
import { SkeletonVista, useCargaSimulada, type FormaSkeleton } from '@/design-system/reservas/skeleton'
import { DIAS_CORTOS, MESES_CORTOS, diaSemana, diasEntre, esISO, fechaCorta, hhmm, minFecha, partes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { ESTADO_PLAN, clasesDelDia, clasesSinProfe, colorDe, cupoDe, estadoPlanDe, planActualDe, type NegocioGym } from '../datos'
import { LIMITE_DIAS, useGimnasio, type Resultado, type SeccionGimnasio } from '../datos/origen'
import { RelojProvider, type Reloj } from '../datos/reloj'
import { useRubroDemo } from '../demo/BarraDemo'
import { ruta } from '../storefront/Sitio'
import { rutaDelNegocio } from '../storefront/rutas'
import { CSS_PANEL } from './piezas'
import Clases from './Clases'
import Socios from './Socios'
import Ingresos from './Ingresos'
import Equipo from './Equipo'
import Actividades from './configuracion/Actividades'
import Planes from './configuracion/Planes'
import Reglas from './configuracion/Reglas'
import Bloqueos from './configuracion/Bloqueos'
import Mensajes from './configuracion/Mensajes'
import Pagos from './configuracion/Pagos'
import Calendarios from './configuracion/Calendarios'
import Negocio from './configuracion/Negocio'
import Horarios from './configuracion/Horarios'

const SUBS_CONFIG = [{ id: 'negocio', label: 'Datos del negocio' }, { id: 'horarios', label: 'Horarios' }]
// La silueta de cada sección mientras llegan sus datos: la forma de la pantalla que viene
// después. Clases es la tira de días con lo del día (y la grilla semanal, columnas por día);
// Alumnos, indicadores, buscador y tabla; Ingresos, indicadores y gráficos; Equipo, tarjetas;
// el resto son formularios de 880 px (Planes también: una tarjeta con sus campos por plan).
const FORMAS: Record<SeccionGimnasio, FormaSkeleton> = {
  clases: 'agenda', socios: 'lista', ingresos: 'tablero', equipo: 'tarjetas-icono', actividades: 'formulario', planes: 'formulario',
  reglas: 'formulario', bloqueos: 'formulario', mensajes: 'formulario', pagos: 'formulario', calendarios: 'formulario', configuracion: 'formulario',
}
const esVista = (v: string): v is SeccionGimnasio => v in FORMAS
/** Las pestañas que Configuración tenía antes y hoy son secciones propias: el link viejo abre la nueva. */
const PESTANA_VIEJA: Record<string, SeccionGimnasio> = { actividades: 'actividades', planes: 'planes', reglas: 'reglas', bloqueos: 'bloqueos', calendarios: 'calendarios' }
const q1 = (v: unknown) => (typeof v === 'string' ? v : '')
/** "Sáb 14 nov · 10:40": el día y la hora del panel, en el header. */
const fechaDelHeader = ({ hoy, ahora }: Reloj) => `${DIAS_CORTOS[diaSemana(hoy)]} ${partes(hoy).dia} ${MESES_CORTOS[partes(hoy).mes - 1]} · ${hhmm(ahora)}`
const mensajeDe = (e: unknown) => (e instanceof Error && e.message ? e.message : 'No se pudo guardar. Probá de nuevo.')
/** "vence hoy", "vence mañana" o "vence en 5 días": el aviso de la campanita. */
const venceTxt = (dias: number) => (dias <= 0 ? 'vence hoy' : dias === 1 ? 'vence mañana' : `vence en ${dias} días`)
/**
 * El texto largo si entra, el corto si no: el buscador del header mide 220 px y la bajada de "Tu sitio", el ancho de
 * la barra lateral. Con "Participantes" los textos largos quedaban cortados ("Buscar participantes, clases o s…").
 */
const siEntra = (largo: string, corto: string, max: number) => (largo.length <= max ? largo : corto)

export default function Panel() {
  const router = useRouter()
  const [rubroDemo] = useRubroDemo()
  const g = useGimnasio(rubroDemo)
  // El rubro con el que se habla: el de la demo (?rubro=) o, con la API, el del negocio.
  const rubro = g.rubro
  const { negocio, inscripciones, socios, reloj, acciones } = g
  const { hoy, ahora } = reloj
  const [avisar, aviso] = useAviso()
  // La espera fingida de la demo (la de la API es de verdad): la primera carga muestra la silueta.
  const simulada = useCargaSimulada()
  const r = rubro

  // Lo que más conviene mirar al entrar: las clases de hoy con gente esperando
  // o ya completas, los planes que vencen en 7 días y las clases que quedaron sin profe.
  const deHoy = clasesDelDia(negocio, hoy).map(c => ({ ...c, k: cupoDe(c, hoy, inscripciones) }))
  const esperando = deHoy.reduce((s, c) => s + c.k.espera, 0)
  const porVencer = socios.filter(s => estadoPlanDe(s, hoy) === 'por-vencer').sort((a, b) => (a.vence ?? '').localeCompare(b.vence ?? ''))
  const sinProfe = clasesSinProfe(negocio)

  const items: ItemNav[] = [
    { id: 'clases', label: 'Clases', Icon: CalendarDays, grupo: 'Hoy', badge: esperando || undefined },
    { id: 'socios', label: r.socios, Icon: Users, grupo: 'Hoy', badge: porVencer.length || undefined },
    { id: 'ingresos', label: 'Ingresos', Icon: HandCoins, grupo: 'Hoy' },
    { id: 'equipo', label: 'Equipo', Icon: UserRound, grupo: 'Negocio' },
    { id: 'actividades', label: 'Actividades y salas', Icon: Shapes, grupo: 'Negocio' },
    { id: 'planes', label: 'Planes y precios', Icon: Tag, grupo: 'Negocio' },
    { id: 'reglas', label: 'Reglas de reserva', Icon: SlidersHorizontal, grupo: 'Reservas' },
    { id: 'bloqueos', label: 'Días sin clases', Icon: CalendarOff, grupo: 'Reservas' },
    { id: 'mensajes', label: 'Recordatorios y mensajes', Icon: MessageCircle, grupo: 'Reservas' },
    { id: 'pagos', label: 'Pagos', Icon: Wallet, grupo: 'Reservas' },
    { id: 'calendarios', label: 'Calendarios (.ics)', Icon: CalendarRange },
    { id: 'configuracion', label: 'Configuración', Icon: Settings, subs: SUBS_CONFIG },
  ]

  const pedida = q1(router.query.vista) || 'clases'
  const tabQ = q1(router.query.tab)
  const viejo = pedida === 'configuracion' ? PESTANA_VIEJA[tabQ] : undefined
  const vista: SeccionGimnasio = viejo ?? (esVista(pedida) && items.some(i => i.id === pedida) ? pedida : 'clases')
  const tab = vista === 'configuracion' ? (SUBS_CONFIG.some(s => s.id === tabQ) ? tabQ : 'negocio') : undefined
  // La query se arma de cero: lo que abrió una sección (?clase=, ?socio=) no viaja a la siguiente.
  // El origen viaja siempre: con ?origen=api, todas las secciones siguen sobre la API.
  const origenQ = q1(router.query.origen)
  const ir = (id: string, t?: string, extra: Record<string, string> = {}) => {
    void router.replace({ pathname: router.pathname, query: { rubro: rubro.key, ...(origenQ ? { origen: origenQ } : {}), vista: id, ...(t ? { tab: t } : {}), ...extra } }, undefined, { shallow: true, scroll: false })
  }
  // El link viejo se corrige en la barra de direcciones, para que lo que se copie ya sea el nuevo.
  useEffect(() => {
    if (viejo) void router.replace({ pathname: router.pathname, query: { rubro: rubro.key, ...(origenQ ? { origen: origenQ } : {}), vista: viejo } }, undefined, { shallow: true, scroll: false })
  }, [viejo, router, rubro.key, origenQ])

  // Con la API, el día que se mira tiene que estar leído: si cae fuera de la ventana, el origen la agranda. En Clases
  // es el día de la URL (hoy si no hay: al volver a hoy, es hoy lo que se sigue releyendo); en Días sin clases, el
  // último día cerrado que viene, para poder contar las reservas que quedaron adentro de cada uno.
  const diaQ = q1(router.query.dia)
  const ultimoCerrado = negocio.bloqueos.reduce<ISO | null>((m, b) => { const u = sumarDias(b.hasta, -1); return u >= hoy && (!m || u > m) ? u : m }, null)
  const aMirar: ISO = vista === 'bloqueos' && ultimoCerrado ? minFecha(ultimoCerrado, sumarDias(hoy, LIMITE_DIAS)) : esISO(diaQ) ? diaQ : hoy
  const verFecha = useEffectEvent((f: ISO) => g.verFecha(f))
  useEffect(() => { verFecha(aMirar) }, [aMirar])

  const avisos: AvisoNav[] = [
    ...deHoy.filter(c => c.k.espera > 0).map(c => ({
      id: `espera-${c.id}`, Icon: Hourglass, tono: 'aviso' as const, nueva: true, cuando: `Hoy ${hhmm(c.inicio)}`,
      titulo: `${c.k.espera} ${c.k.espera === 1 ? 'persona espera' : 'personas esperan'} lugar en ${c.actividad?.nombre ?? 'una clase'}`,
      detalle: 'Si alguien cancela, pasa solo. También podés subirle el cupo a la clase.',
      onAbrir: () => ir('clases', undefined, { clase: c.id }),
    })),
    ...porVencer.slice(0, 5).map(s => ({
      id: `vence-${s.id}`, Icon: BellRing, tono: 'primario' as const, nueva: !!s.vence && diasEntre(hoy, s.vence) <= 3, cuando: s.vence ? `Vence el ${fechaCorta(s.vence)}` : '',
      titulo: `El plan de ${s.nombre} ${venceTxt(s.vence ? diasEntre(hoy, s.vence) : 0)}`,
      detalle: `${planActualDe(negocio, s, hoy)?.nombre ?? 'Plan'} · avisale para que renueve`,
      onAbrir: () => ir('socios', undefined, { socio: s.id }),
    })),
    ...deHoy.filter(c => c.k.lleno && c.k.espera === 0 && c.inicio > ahora).map(c => ({
      id: `llena-${c.id}`, Icon: Users, tono: 'ok' as const, cuando: `Hoy ${hhmm(c.inicio)}`,
      titulo: `${c.actividad?.nombre ?? 'La clase'} de las ${hhmm(c.inicio)} está completa`,
      detalle: `${c.k.cupo} de ${c.k.cupo} lugares tomados.`,
      onAbrir: () => ir('clases', undefined, { clase: c.id }),
    })),
    ...(sinProfe.length ? [{
      id: 'sin-profe', Icon: UserX, tono: 'error' as const, nueva: true, cuando: 'Grilla semanal',
      titulo: `${sinProfe.length} ${sinProfe.length === 1 ? 'clase de la grilla quedó' : 'clases de la grilla quedaron'} sin profe`,
      detalle: 'Asignales a alguien desde la grilla o sumá a alguien al equipo.',
      onAbrir: () => ir('clases', undefined, { ver: 'grilla' }),
    }] : []),
  ]

  const busqueda: ItemBusqueda[] = [
    ...items.flatMap(i => (i.subs
      ? i.subs.map(s => ({ id: `ir-${i.id}-${s.id}`, grupo: 'Ir a', titulo: s.label, detalle: i.label, Icon: i.Icon, onElegir: () => ir(i.id, s.id) }))
      : [{ id: `ir-${i.id}`, grupo: 'Ir a', titulo: i.label, detalle: i.grupo, Icon: i.Icon, onElegir: () => ir(i.id) }])),
    ...deHoy.map(c => ({
      id: `clase-${c.id}`, grupo: 'Clases de hoy', titulo: `${c.actividad?.nombre ?? 'Clase'} · ${hhmm(c.inicio)}`, Icon: CalendarDays,
      detalle: `${c.profe?.nombre ?? 'Sin profe'}${c.sala ? ` · ${c.sala}` : ''} · ${c.k.anotados} de ${c.k.cupo}${c.k.espera ? ` · ${c.k.espera} en espera` : ''}`,
      onElegir: () => ir('clases', undefined, { clase: c.id }),
    })),
    ...negocio.profes.map(p => ({
      id: `profe-${p.id}`, grupo: 'Equipo', titulo: p.nombre, Icon: UserRound,
      detalle: p.actividades.map(a => negocio.actividades.find(x => x.id === a)?.nombre).filter(Boolean).join(', ') || 'Sin actividades',
      onElegir: () => ir('equipo'),
    })),
    ...socios.map(s => {
      const estado = estadoPlanDe(s, hoy)
      return {
        id: `socio-${s.id}`, grupo: r.socios, titulo: s.nombre, Icon: Users,
        detalle: [s.telefono || 'Sin celular', ESTADO_PLAN[estado].label, planActualDe(negocio, s, hoy)?.nombre].filter(Boolean).join(' · '),
        onElegir: () => ir('socios', undefined, { socio: s.id }),
      }
    }),
  ]

  // "Tu sitio": el de la demo o, con la API, el del negocio (por su subdominio).
  const quienes = r.socios.toLowerCase()
  const armazon = {
    producto: 'Gimnasio', rubro: r.label, fecha: fechaDelHeader(reloj), activo: vista, tab, onIr: ir,
    sitio: g.tipo === 'api' ? rutaDelNegocio(negocio.slug)('inicio', rubro.key) : ruta('inicio', rubro.key),
    sitioDetalle: siEntra(`Donde reservan tus ${quienes}`, 'Donde reservan tus clases', 26),
  }

  // Lo que el armazón muestra del negocio: el nombre, quién mira y el buscador. Antes de
  // tener los datos, nada: sería el de ejemplo.
  const delNegocio = g.listo
    ? { negocio: negocio.nombre, usuario: { id: 'yo', nombre: g.usuario.nombre, rol: g.usuario.rol, color: colorDe(g.usuario.nombre || negocio.nombre) }, busqueda, buscar: siEntra(`Buscar ${quienes} o clases`, `Buscar ${quienes}`, 24) }
    : { negocio: '' }

  // Con la API, una franja dice que el panel es el de un negocio real y si la sección
  // que se mira todavía no guarda allá (se ve con lo que se puede armar de las reservas).
  // Si la última lectura falló, eso va primero: lo que se ve puede no ser lo que hay guardado.
  // De Configuración guarda Horarios y no los datos del negocio: la franja habla de la pestaña que se mira.
  const conectadas = [
    ...items.filter(i => esVista(i.id) && !i.subs && g.guarda(i.id)).map(i => i.label),
    ...SUBS_CONFIG.filter(s => g.guarda('configuracion', s.id)).map(s => s.label),
  ]
  const yaGuardan = conectadas.length > 1 ? `${conectadas.slice(0, -1).join(', ')} y ${conectadas[conectadas.length - 1]}` : conectadas[0] ?? ''
  const franja = g.tipo === 'api' && g.listo ? (
    g.desactualizado ? (
      <div className="gip-franja" data-tono="aviso" role="status">
        <CloudOff size={15} aria-hidden />
        <span><b>No pudimos actualizar los datos.</b> Lo que ves puede estar viejo: actualizá antes de seguir.</span>
        <button type="button" className="rv-btn rv-btn--sm" onClick={g.actualizar}><RefreshCw size={14} aria-hidden /> Actualizar</button>
      </div>
    ) : (
      <div className="gip-franja" role="status">
        {g.guarda(vista, tab)
          ? <span><b>{negocio.nombre}</b> · conectado a la API de reservas: lo que cambies acá queda guardado.</span>
          // Ingresos no guarda nada: con la API de Gimnasio se arma con las ventas y las reservas de verdad (lo que
          // todavía no se ve lo dice adentro). Decir "no guarda… datos de ejemplo" ahí era falso.
          : vista === 'ingresos' && g.puede.eligePago
            ? <span><b>{negocio.nombre}</b> · conectado a la API de reservas: Ingresos se arma con las ventas y las reservas de verdad.</span>
            : <><CloudOff size={15} aria-hidden /><span><b>Esta sección todavía no guarda en la API.</b> Muestra lo que se puede armar con las reservas o datos de ejemplo; lo que cambies no queda guardado. Ya guardan: {yaGuardan}.</span></>}
      </div>
    )
  ) : undefined

  // En una carga completa de la demo el primer render todavía tiene el negocio de ejemplo
  // (ver useHidratado), y con la API los datos todavía no llegaron: las secciones esperan.
  // Si no, los formularios arrancaban con el ejemplo y al guardar pisaban lo del dueño.
  // Mientras tanto, en el lugar de la sección va su silueta y el menú va sin contadores ni
  // avisos: llegan con los datos. Nada que después cambie.
  const cargando = !g.listo || (g.tipo === 'demo' && simulada)
  if (cargando) {
    const sinMenu = items.map(i => ({ ...i, badge: undefined }))
    return (
      <LayoutPanel {...armazon} {...delNegocio} items={sinMenu} cargando={!g.error}>
        <style>{CSS_PANEL}</style>
        {g.error
          ? <div className="rv-pagina"><Vacio titulo="No pudimos abrir el panel" texto={g.error} accion={<button type="button" className="rv-btn rv-btn--primario" onClick={g.reintentar}>Reintentar</button>} /></div>
          : <SkeletonVista forma={FORMAS[vista]} nombre={tab ? SUBS_CONFIG.find(s => s.id === tab)?.label : items.find(i => i.id === vista)?.label} />}
      </LayoutPanel>
    )
  }

  /**
   * Corre una acción del origen y avisa cómo salió: el mensaje de éxito con lo
   * que contó el origen ("El primero de la lista ya tiene su lugar."), o el
   * error tal como lo dijo la API. Contesta si salió bien: quien la pidió
   * (un formulario) decide con eso si se cierra o se queda con lo cargado.
   */
  const hacer = (accion: Promise<Resultado>, exito?: string, detalle?: string): Promise<boolean> =>
    accion.then(
      res => { if (exito) avisar(exito, res.detalle ?? detalle); return true },
      (e: unknown) => { avisar(mensajeDe(e), undefined, 'error'); return false },
    )
  const noGuarda = (): Promise<boolean> => {
    avisar('Todavía no se guarda en la API', 'Esta sección no está conectada: lo que cambiaste no quedó guardado.', 'error')
    return Promise.resolve(false)
  }
  /** Guardar desde una sección (o una de sus pestañas): si con este origen todavía no guarda, se avisa y no se manda nada. */
  const guardarDesde = (seccion: SeccionGimnasio, pestana?: string) => (cambio: Partial<NegocioGym>, msj = 'Cambios guardados', detalle?: string): Promise<boolean> =>
    (g.guarda(seccion, pestana) ? hacer(acciones.configurar(cambio), msj, detalle) : noGuarda())

  return (
    <LayoutPanel {...armazon} {...delNegocio} items={items} avisos={avisos} franja={franja}>
      <style>{CSS_PANEL}</style>
      <RelojProvider reloj={reloj}>
        {/* Con la API, mientras se guarda y se vuelve a leer, la sección no se toca: lo que se ve puede estar viejo. */}
        <div className="gip-seccion" data-ocupado={g.ocupado || undefined} aria-busy={g.ocupado || undefined}>
        {vista === 'clases' && (
          // Lo que se escribió al cargar la clase (una actividad, un profe o una sala nuevos) viaja con la grilla.
          <Clases key={rubro.key} negocio={negocio} inscripciones={inscripciones} socios={socios} puede={g.puede}
            onCambiar={(id, cambio, msj) => hacer(acciones.cambiarInscripcion(id, cambio), msj)}
            onCancelar={(id, msj) => hacer(acciones.cancelar(id), msj ?? 'Lugar liberado')}
            onInscribir={(i, msj, nuevo) => hacer(acciones.inscribir(i, nuevo), msj ?? 'Anotado')}
            onDefinirPago={(id, pago, msj) => hacer(acciones.definirPago(id, pago), msj ?? 'Listo')}
            onGuardarGrilla={(clases, msj, catalogo) => hacer(acciones.configurar({ clases, ...catalogo }), msj ?? 'Grilla guardada')} />
        )}
        {vista === 'socios' && (
          <Socios key={rubro.key} negocio={negocio} inscripciones={inscripciones} socios={socios} puede={g.puede}
            onAgregar={s => (g.guarda('socios') ? hacer(acciones.agregarSocio(s), `${s.nombre.trim().split(/\s+/)[0]} ya está entre tus ${r.socios.toLowerCase()}`, 'Ya puede reservar.') : noGuarda())}
            onAsignar={(s, plan) => (g.guarda('socios') ? hacer(acciones.asignarPlan(s.id, plan.id), `${plan.nombre} asignado a ${s.nombre.trim().split(/\s+/)[0]}`) : noGuarda())}
            onQuitarPlan={(s, plan) => (g.guarda('socios') ? hacer(acciones.quitarPlan(s.id, plan.id), `${s.nombre.trim().split(/\s+/)[0]} ya no tiene ${plan.nombre}`) : noGuarda())}
            onAvisar={avisar} />
        )}
        {/* Con la API, Ingresos pide que estén leídos los días del período que muestra y del que compara. */}
        {vista === 'ingresos' && <Ingresos key={rubro.key} negocio={negocio} inscripciones={inscripciones} socios={socios} puede={g.puede} leidoDesde={g.leidoDesde} onPeriodo={g.verPeriodo} />}
        {vista === 'equipo' && <Equipo key={rubro.key} negocio={negocio} onGuardar={guardarDesde('equipo')} />}
        {vista === 'actividades' && <Actividades key={rubro.key} negocio={negocio} inscripciones={inscripciones} onGuardar={guardarDesde('actividades')} onIrEquipo={() => ir('equipo')} />}
        {/* La clave lleva los planes guardados: al guardar uno nuevo (la API le da su id) el formulario arranca de lo guardado. */}
        {vista === 'planes' && <Planes key={`${rubro.key}:${negocio.planes.map(p => p.id).join()}`} negocio={negocio} socios={socios} onGuardar={guardarDesde('planes')} />}
        {vista === 'reglas' && <Reglas key={rubro.key} negocio={negocio} esperaPasaAlSubirCupo={g.puede.esperaPasaAlSubirCupo} onGuardar={guardarDesde('reglas')} />}
        {vista === 'bloqueos' && <Bloqueos key={rubro.key} negocio={negocio} inscripciones={inscripciones} leidoHasta={g.leidoHasta} onVerDia={dia => ir('clases', undefined, dia === hoy ? {} : { dia })} onGuardar={guardarDesde('bloqueos')} />}
        {vista === 'mensajes' && <Mensajes key={rubro.key} negocio={negocio} socios={socios} onGuardar={guardarDesde('mensajes')} onAvisar={avisar} />}
        {vista === 'pagos' && <Pagos key={rubro.key} negocio={negocio} socios={socios} onGuardar={guardarDesde('pagos')} onIrMensajes={() => ir('mensajes')} />}
        {vista === 'calendarios' && <Calendarios key={rubro.key} negocio={negocio} onGuardar={guardarDesde('calendarios')} />}
        {vista === 'configuracion' && tab === 'negocio' && <Negocio key={rubro.key} negocio={negocio} onGuardar={guardarDesde('configuracion', 'negocio')} />}
        {vista === 'configuracion' && tab === 'horarios' && <Horarios key={rubro.key} negocio={negocio} onGuardar={guardarDesde('configuracion', 'horarios')} />}
        </div>
      </RelojProvider>
      {aviso}
    </LayoutPanel>
  )
}
