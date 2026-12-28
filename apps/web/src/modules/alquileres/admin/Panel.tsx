// Panel del negocio de Alquileres (demo): el armazón estándar del panel de
// Órbita (LayoutPanel) con todas las secciones en la barra lateral, por modo
// (ver navegacion.ts): lo de hoy (la agenda, qué hay libre, la gente o los
// eventos, los ingresos y las ganancias de Airbnb), lo que se alquila (con las palabras del rubro:
// canchas o salas, salones o quinchos, propiedades o deptos), las reglas de la
// reserva, los calendarios externos y la configuración del negocio. Cambia
// de pantalla con ?vista= (y ?tab= adentro de Configuración); la reserva o el
// cliente abiertos en un modal viajan en ?reserva= y ?cliente=, así la
// campanita, el buscador e Ingresos los abren desde cualquier parte.
//
// Mientras llegan los datos cada sección muestra su silueta (SkeletonVista):
// en la demo es una espera fingida en la primera carga (useCargaSimulada).
//
// Todo lo que se toca acá vive en el almacén de la demo (datos/negocio.ts):
// una reserva que se confirma en el panel se ve en "Mis reservas", y una que
// se hace desde el sitio aparece acá (y en la campanita). Eso es con el origen
// de la demo, el de fábrica; el panel de un negocio real monta el origen de la
// API de reservas (datos/origen), que por ahora solo lee.
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { Ban, Banknote, Blocks, Building2, CalendarCheck, CalendarDays, CalendarSearch, Clock, Contact, HandCoins, Home, Link2, ListChecks, LogIn, LogOut, MessageSquare, Package, Palette, PartyPopper, Settings, ShieldCheck, Sparkles, Sun, Tag, Trophy, Wallet, type LucideIcon } from 'lucide-react'
import { EspaciosEnReservas } from '@/components/cuenta/EspaciosEnReservas'
import LayoutPanel, { type AvisoNav, type ItemBusqueda, type ItemNav } from '@/design-system/reservas/LayoutPanel'
import { Modal, Nota, Vacio, useAviso } from '@/design-system/reservas/piezas'
import { SkeletonVista, useCargaSimulada, type FormaSkeleton } from '@/design-system/reservas/skeleton'
import { DIAS_CORTOS, MESES_CORTOS, diaSemana, fechaCorta, hhmm, partes, rangoTxt } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { AHORA, HOY, capital, clientePorId, codigoDe, cuenta, duracionEstadiaTxt, pagadoDe, fechaDeReserva, palabrasDe, reservasDelDia, rolDe, rubroPorKey, tituloEvento, unidadPorId, unidadesDe, type Bloqueo, type CambioReserva, type NegocioAlquiler, type Reserva } from '../datos'
import { hace } from '../datos/textos'
import { avisoDeCalendario, ejecutar, fechasPorDelante, unaPorVez } from './acciones'
import { useOrigenAlquileres } from '../datos/origen'
import { motivoDe } from '../datos/origen/aviso'
import { hayCambiosSinGuardar } from '@/design-system/reservas/sinGuardar'
import { ruta } from '../storefront/Sitio'
import { debeCorregirRuta, resolverRuta, seccionesDelRubro, type TabConfiguracion, type Vista } from './navegacion'
import { AccesosDeReserva } from './modulos/accesos'
import { personasDe, unirVisitas, visitasDe } from '../datos/fidelidad'
import { EstiloPanelAlquileres } from './piezas'
import { reservasDe } from './ListaReservas'
import { esModulo, infoDeModulo, modulosOfrecidos, modulosPrendidos, type ModuloId } from '../datos/modulos'
import { liberados, tituloDeHueco } from '../datos/huecos'
import { deTipo, type DatosDe, type NuevaSerie } from '../datos/registros'
import { DE_LA_RESERVA, ICONOS_DE_MODULO, MODULOS_PANTALLAS } from './modulos'
import Modulos from './modulos/Modulos'
import { reservasConPack } from './modulos/Packs'
import Hoy from './Hoy'
import Reservas from './Reservas'
import Disponibilidad from './Disponibilidad'
import Clientes from './Clientes'
import Eventos from './Eventos'
import Ingresos from './Ingresos'
import Estadisticas from './Estadisticas'
import Negocio from './configuracion/Negocio'
import Horarios from './configuracion/Horarios'
import Equipo from './configuracion/Equipo'
import Reglas from './configuracion/Reglas'
import Canchas from './configuracion/Canchas'
import Extras from './configuracion/Extras'
import Precios from './configuracion/Precios'
import Salones from './configuracion/Salones'
import Paquetes from './configuracion/Paquetes'
import Propiedades from './configuracion/Propiedades'
import Temporadas from './configuracion/Temporadas'
import Bloqueos from './configuracion/Bloqueos'
import Mensajes from './configuracion/Mensajes'
import Pagos from './configuracion/Pagos'
import Apariencia from './configuracion/Apariencia'
import Calendarios from './configuracion/Calendarios'
import Airbnb from './configuracion/Airbnb'
import GananciasAirbnb from './configuracion/GananciasAirbnb'

const ICONOS: Record<Vista, LucideIcon> = {
  hoy: ListChecks,
  reservas: CalendarDays, disponibilidad: CalendarSearch, clientes: Contact, eventos: PartyPopper, ingresos: HandCoins, ganancias: Banknote,
  unidades: Trophy, extras: Sparkles, horarios: Clock, precios: Tag, salones: Building2, paquetes: Package, propiedades: Home, temporadas: Sun,
  reglas: ShieldCheck, bloqueos: Ban, mensajes: MessageSquare, pagos: Wallet, apariencia: Palette, calendarios: Link2, configuracion: Settings, modulos: Blocks, ...ICONOS_DE_MODULO,
}

/** La silueta de cada sección mientras cargan sus datos: la forma de la pantalla que viene después. */
const FORMAS: Partial<Record<Vista, FormaSkeleton>> = {
  hoy: 'lista',
  reservas: 'agenda', disponibilidad: 'lista', clientes: 'lista', eventos: 'tabla', ingresos: 'tablero', ganancias: 'formulario',
  unidades: 'formulario', extras: 'formulario', horarios: 'formulario', precios: 'formulario', salones: 'formulario', paquetes: 'formulario', propiedades: 'formulario', temporadas: 'formulario',
  reglas: 'formulario', bloqueos: 'formulario', mensajes: 'formulario', pagos: 'formulario', apariencia: 'formulario', calendarios: 'formulario', configuracion: 'formulario',
}

/** El "hoy" del header: "Sáb 14 nov · 10:40". Se arma al dibujar: en la demo es un día fijo, en el panel real es hoy (usarHoyReal). */
const fechaDelHeader = () => `${DIAS_CORTOS[diaSemana(HOY)]} ${partes(HOY).dia} ${MESES_CORTOS[partes(HOY).mes - 1]} · ${hhmm(AHORA)}`

/** "Cancha 2 · sáb 14 nov 17:00" o "Cabaña Arrayán · 14 al 19 de noviembre": dónde y cuándo, para los avisos y el buscador. */
function cuandoDe(n: NegocioAlquiler, r: Reserva) {
  const u = unidadPorId(n, r.unidadId)?.nombre ?? n.nombre
  return r.entrada && r.salida ? `${u} · ${rangoTxt(r.entrada, r.salida)}` : `${u} · ${fechaCorta(r.fecha ?? HOY)} ${hhmm(r.inicio ?? 0)}`
}

export default function Panel() {
  const router = useRouter()
  // Los datos salen del origen del contexto: la demo por defecto, la API en el panel de un negocio real (datos/origen).
  const origen = useOrigenAlquileres()
  const n = origen.useDatos()
  const { tipo, negocio, clientes, listo } = n
  const conPack = reservasConPack(n.registros ?? [])
  // Lo que se usó de un pack ya se pagó con el pack: fuera de sus módulos, esa reserva no debe nada.
  const reservas = conPack.size ? n.reservas.map(r => (conPack.has(r.id) ? { ...r, total: pagadoDe(r), sena: 0, nota: ['Cubierta con un pack', r.nota].filter(Boolean).join(' · ') } : r)) : n.reservas
  const [avisar, aviso] = useAviso()
  // El "ahora" de la campanita, tomado al abrir el panel: alcanza para decir "hace 12 min".
  const [ahoraMs] = useState(() => Date.now())
  const palabras = palabrasDe(negocio)
  // La espera fingida es solo de la demo (ver skeleton.tsx); con la API se espera a que lleguen los datos.
  const simulada = useCargaSimulada()
  const cargando = (origen.tipo === 'demo' && simulada) || !listo
  // Cada modo arranca con su propio estado de pantalla, y todo se vuelve a
  // montar una vez cuando llegan los datos (en la demo, cuando el navegador
  // lee lo guardado): los formularios siembran su estado con el negocio, y al
  // recargar se quedaban con el de ejemplo.
  const k = `${tipo}:${listo ? 'guardado' : 'fabrica'}`
  // El panel de un negocio real muestra solo lo que ya guarda en la API (navegacion.ts).
  const real = origen.tipo === 'api'
  // Los formularios siembran su estado con el negocio: después de guardar en la API se vuelven a montar con lo que quedó.
  const kForm = `${k}:${n.version ?? 0}`
  // Las ganancias de Airbnb las importa el servidor: si la API todavía no tiene esa ruta, la sección no se ofrece.
  const secciones = seccionesDelRubro(negocio, palabras, real, n.registros !== null).filter(s => s.id !== 'ganancias' || !!n.ganancias)
  const r = resolverRuta(router.query, tipo, real, secciones)
  const { vista, tab } = r
  const reservaAbierta = typeof router.query.reserva === 'string' ? router.query.reserva : null
  const clienteAbierto = typeof router.query.cliente === 'string' ? router.query.cliente : null
  const subActual = tab ? secciones.find(s => s.id === vista)?.subs?.find(s => s.id === tab) : undefined
  const nombreVista = subActual?.label ?? secciones.find(s => s.id === vista)?.label

  // ── Antes de irse con cambios sin guardar ──
  // Lo que quedó esperando la respuesta: a dónde iba. Vale para el menú, los botones que llevan a otra sección, el
  // buscador y el botón atrás; cerrar o recargar la pestaña lo pregunta el navegador.
  const [pendiente, setPendiente] = useState<{ seguir: () => void } | null>(null)
  const preguntarAntes = (seguir: () => void) => { if (hayCambiosSinGuardar()) setPendiente({ seguir }); else seguir() }
  const saliendo = useRef(false)
  // La entrada del historial de esta pantalla, como la dejó Next, para poder reponerla.
  const entrada = useRef<unknown>(null)
  useEffect(() => { entrada.current = window.history.state }, [router.asPath])
  const alVolver = useEffectEvent(() => {
    if (saliendo.current || !hayCambiosSinGuardar()) { saliendo.current = false; return true }
    // El navegador ya se movió: se agrega de nuevo esta pantalla encima y se pregunta. Con router.push no alcanza: al
    // ser la misma dirección, Next reemplaza el paso en vez de agregarlo, y el siguiente "atrás" salía del panel.
    window.history.pushState(entrada.current, '', router.asPath)
    setPendiente({ seguir: () => { saliendo.current = true; router.back() } })
    return false
  })
  useEffect(() => {
    router.beforePopState(() => alVolver())
    const alCerrar = (e: BeforeUnloadEvent) => { if (hayCambiosSinGuardar()) e.preventDefault() }
    window.addEventListener('beforeunload', alCerrar)
    return () => { router.beforePopState(() => true); window.removeEventListener('beforeunload', alCerrar) }
  }, [router])

  // ── Navegación: todo viaja en la URL ──
  // Cambiar de sección o abrir una ficha suma un paso al historial: el botón atrás del celular vuelve a lo anterior
  // en vez de salir del panel. Cerrar una ficha es volver ese paso.
  const irA = (v: Vista, t?: TabConfiguracion, extra: Record<string, string> = {}, como: 'push' | 'replace' = 'push') => {
    const { tab: _t, reserva: _r, cliente: _c, de: _d, ...resto } = router.query
    void _t; void _r; void _c; void _d
    const query = { ...resto, vista: v, ...(t ? { tab: t } : {}), ...extra }
    const moverse = () => { void router[como]({ pathname: router.pathname, query }, undefined, { shallow: true }) }
    // La misma sección no es irse: los cambios sin guardar siguen ahí.
    if (v !== vista || (t ?? tab) !== tab) preguntarAntes(moverse)
    else moverse()
  }
  const ir = (id: string, t?: string) => irA(id as Vista, t as TabConfiguracion | undefined)
  // Un link viejo (?vista=configuracion&tab=reglas, ?vista=salon) o una sección de otro modo: la URL se reescribe una vez.
  const corregir = useEffectEvent(() => irA(r.vista, r.tab, {}, 'replace'))
  const hayQueCorregir = debeCorregirRuta(r, listo)
  useEffect(() => { if (hayQueCorregir) corregir() }, [hayQueCorregir, r.vista, r.tab])
  // La ficha que se abrió desde esta pantalla: esa se cierra volviendo atrás. Una que venía en el link, sacándola de la URL.
  const fichaAbierta = useRef<string | null>(null)
  const ficha = (clave: 'reserva' | 'cliente', id: string | null) => {
    const { [clave]: actual, ...resto } = router.query
    if (!id && actual && fichaAbierta.current === actual) { fichaAbierta.current = null; router.back(); return }
    fichaAbierta.current = id
    void router[id ? 'push' : 'replace']({ pathname: router.pathname, query: { ...resto, ...(id ? { [clave]: id } : {}) } }, undefined, { shallow: true, scroll: false })
  }
  const abrirReserva = (id: string | null) => ficha('reserva', id)
  const abrirCliente = (id: string | null) => ficha('cliente', id)
  /** Desde cualquier sección: a la agenda con esa reserva abierta. */
  const verReserva = (id: string) => irA('reservas', undefined, { reserva: id })

  // ── La barra lateral ──
  const pendientes = reservas.filter(x => x.estado === 'pendiente' && fechaDeReserva(x) >= HOY).sort((a, b) => fechaDeReserva(a).localeCompare(fechaDeReserva(b)))
  // En un negocio real, hasta que llegan los datos no se sabe el rubro: no se muestra el menú de otro.
  const sinRubro = real && cargando
  const items: ItemNav[] = sinRubro ? [] : secciones.map(s => ({ id: s.id, label: s.label, Icon: ICONOS[s.id], grupo: s.grupo, subs: s.subs, badge: !cargando && s.id === 'reservas' && pendientes.length ? pendientes.length : undefined }))
  const nombre = (x: Reserva) => clientePorId(x.clienteId, clientes)?.nombre ?? '—'

  // ── La campanita: lo que pide atención hoy ──
  const avisos: AvisoNav[] = []
  // Lo que se reservó en la demo (desde el sitio o a mano) es la novedad de verdad: entra sin leer.
  for (const x of (n.demo?.reservas[tipo] ?? []).slice(-3).reverse()) {
    avisos.push({ id: `nueva-${x.id}`, Icon: CalendarCheck, titulo: `${x.meses ? 'Nuevo contrato' : 'Nueva reserva'}: ${nombre(x)}`, detalle: cuandoDe(negocio, x), cuando: `Hoy ${hhmm(AHORA)}`, nueva: true, onAbrir: () => verReserva(x.id) })
  }
  // Un lugar que se liberó es plata que se pierde por hora: va antes que las señas.
  for (const h of modulosPrendidos(negocio).some(m => m.id === 'huecos') && n.registros ? liberados(negocio, reservas, HOY, AHORA).slice(0, 2) : []) {
    avisos.push({ id: `hueco-${h.de}`, Icon: ICONOS.huecos, tono: 'aviso', titulo: `Se liberó ${unidadPorId(negocio, h.unidadId)?.nombre ?? ''}`, detalle: `${tituloDeHueco(h, HOY)} · ofrecelo a otros`, cuando: pesos(h.precio), nueva: true, onAbrir: () => irA('huecos', undefined, { de: h.de! }) })
  }
  pendientes.slice(0, 3).forEach((x, i) => {
    avisos.push({ id: `sena-${x.id}`, Icon: Wallet, tono: 'aviso', titulo: `Seña pendiente: ${tipo === 'bloque' ? tituloEvento(x.evento) : nombre(x)}`, detalle: `${pesos(x.sena)} · ${cuandoDe(negocio, x)}`, cuando: `Reservada el ${fechaCorta(x.creada)}`, nueva: i === 0, onAbrir: () => verReserva(x.id) })
  })
  if (tipo === 'estadia') {
    const horaDe = (x: Reserva, entrada: boolean) => { const p = negocio.propiedades.find(y => y.id === x.unidadId); return hhmm(entrada ? p?.checkIn ?? 15 * 60 : p?.checkOut ?? 10 * 60) }
    for (const x of reservas.filter(x => x.estado !== 'cancelada' && x.entrada === HOY)) avisos.push({ id: `llega-${x.id}`, Icon: LogIn, tono: 'ok', titulo: `${x.meses ? 'Entra' : 'Llega'} hoy: ${nombre(x)}`, detalle: `${cuandoDe(negocio, x)} · ${x.meses ? duracionEstadiaTxt(x) : cuenta(x.huespedes ?? 1, 'huésped', 'huéspedes')}`, cuando: `Desde las ${horaDe(x, true)}`, nueva: true, onAbrir: () => verReserva(x.id) })
    for (const x of reservas.filter(x => x.estado !== 'cancelada' && x.salida === HOY)) avisos.push({ id: `sale-${x.id}`, Icon: LogOut, titulo: `Sale hoy: ${nombre(x)}`, detalle: cuandoDe(negocio, x), cuando: `Hasta las ${horaDe(x, false)}`, onAbrir: () => verReserva(x.id) })
  } else {
    const hoy = reservasDelDia(reservas, HOY).filter(x => (x.fin ?? 0) > AHORA)
    if (hoy.length) {
      avisos.push(tipo === 'bloque'
        ? { id: 'hoy', Icon: PartyPopper, titulo: `Hoy: ${tituloEvento(hoy[0].evento)}`, detalle: `${unidadPorId(negocio, hoy[0].unidadId)?.nombre ?? ''} · ${cuenta(hoy[0].evento?.invitados ?? 0, 'invitado', 'invitados')} · a las ${hhmm(hoy[0].inicio ?? 0)}`, cuando: 'Hoy', onAbrir: () => verReserva(hoy[0].id) }
        : { id: 'hoy', Icon: CalendarDays, titulo: `Hoy quedan ${cuenta(hoy.length, 'reserva', 'reservas')}`, detalle: `La próxima a las ${hhmm(hoy[0].inicio ?? 0)} en ${unidadPorId(negocio, hoy[0].unidadId)?.nombre ?? ''}`, cuando: 'Hoy', onAbrir: () => irA('reservas') })
    }
  }
  for (const c of negocio.calendariosExternos) {
    const suyos = fechasPorDelante(negocio.bloqueos, c.id, HOY)
    // En un negocio real se dice hace cuánto se bajó de verdad, y si falló no se dice "sincronizado".
    const cuando = c.ultimaSyncEn ? capital(hace(c.ultimaSyncEn, ahoraMs)) : `Hoy ${hhmm(AHORA)}`
    avisos.push({ id: `cal-${c.id}`, Icon: Link2, ...avisoDeCalendario(c, { fechas: suyos, propiedad: unidadPorId(negocio, c.unidadId)?.nombre ?? '', cuando }), onAbrir: () => irA('calendarios') })
  }

  // ── El buscador (Ctrl K): secciones, gente, lo de hoy y lo que se alquila ──
  const busqueda: ItemBusqueda[] = secciones.flatMap<ItemBusqueda>(s => s.subs
    ? s.subs.map(sub => ({ id: `ir-${s.id}-${sub.id}`, grupo: 'Ir a', titulo: `${s.label} › ${sub.label}`, Icon: ICONOS[s.id], onElegir: () => irA(s.id, sub.id) }))
    : [{ id: `ir-${s.id}`, grupo: 'Ir a', titulo: s.label, detalle: s.grupo, Icon: ICONOS[s.id], onElegir: () => irA(s.id) }])
  if (tipo !== 'bloque') {
    const conReserva = new Set(reservas.map(x => x.clienteId))
    for (const c of clientes.filter(c => conReserva.has(c.id))) busqueda.push({ id: `cl-${c.id}`, grupo: capital(palabras.clientes), titulo: c.nombre, detalle: c.telefono, Icon: Contact, onElegir: () => irA('clientes', undefined, { cliente: c.id }) })
  }
  const deHoy = tipo === 'estadia'
    // Todas, también las que ya pasaron y las canceladas: se busca por nombre o por código. Primero lo que viene.
    ? [...reservasDe('proximas', reservas), ...reservasDe('pasadas', reservas), ...reservasDe('canceladas', reservas)]
    : tipo === 'bloque'
      ? reservas.filter(x => (x.estado === 'pendiente' || x.estado === 'confirmada') && (x.fecha ?? '') >= HOY).sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? '')).slice(0, 30)
      : reservasDelDia(reservas, HOY)
  for (const x of deHoy) busqueda.push({ id: `r-${x.id}`, grupo: tipo === 'estadia' ? 'Reservas' : tipo === 'bloque' ? 'Próximos eventos' : 'Reservas de hoy', titulo: tipo === 'bloque' ? tituloEvento(x.evento) : nombre(x), detalle: tipo === 'bloque' ? `${nombre(x)} · ${cuandoDe(negocio, x)}` : `${cuandoDe(negocio, x)}${tipo === 'estadia' ? ` · ${codigoDe(x)}${x.estado === 'cancelada' ? ' · cancelada' : ''}` : ''}`, Icon: CalendarCheck, onElegir: () => verReserva(x.id) })
  const vistaUnidades: Vista = tipo === 'cancha' ? 'unidades' : tipo === 'bloque' ? 'salones' : 'propiedades'
  for (const u of unidadesDe(negocio)) busqueda.push({ id: `u-${u.id}`, grupo: capital(palabras.unidades), titulo: u.nombre, detalle: u.detalle, Icon: ICONOS[vistaUnidades], onElegir: () => irA(vistaUnidades) })

  // ── Quién usa el panel: el dueño del negocio de la demo ──
  const dueno = negocio.equipo[0]
  const usuario = dueno ? { id: dueno.id, nombre: dueno.nombre, rol: rolDe(dueno), color: '#2563EB' } : undefined

  // ── Lo que escriben las secciones ──
  // En la demo la escritura es al instante; con la API es un pedido que puede fallar. El aviso sale
  // cuando terminó: "guardado" si salió bien, o el motivo de la API si no (un 409, una regla del negocio).
  const conflictosDeAirbnb = negocio.calendariosExternos.flatMap(c => c.conflictos ?? [])
  // Devuelve si quedó hecho, para la pantalla que necesita saberlo (acciones.ts).
  // Con la API, de a una por vez: un doble clic en Guardar no manda dos veces lo mismo (acciones.ts).
  const [deAUna] = useState(() => unaPorVez())
  const hacer = (accion: () => void | Promise<void>, texto?: string, detalle?: string) => (real ? deAUna(() => ejecutar(accion, avisar, { real, texto, detalle })) : ejecutar(accion, avisar, { real, texto, detalle }))
  const onGuardar = (cambio: Partial<NegocioAlquiler>, texto?: string, detalle?: string) => { void hacer(() => n.configurar(tipo, cambio), texto ?? 'Cambios guardados', detalle) }
  // Devuelve por qué no se pudo, o null si quedó: las ventanas que cargan o cambian una reserva no se cierran hasta saberlo.
  const conMotivo = async (accion: () => void | Promise<void>, texto?: string, detalle?: string): Promise<string | null> => {
    let motivo = 'Todavía se está guardando lo anterior. Probá de nuevo en un momento.'
    const hecha = await hacer(async () => { try { await accion() } catch (e) { motivo = motivoDe(e); throw e } }, texto, detalle)
    return hecha ? null : motivo
  }
  const cambiar = (id: string, cambio: CambioReserva, texto?: string) => conMotivo(() => n.cambiarReserva(id, cambio), texto)
  const reservar = (x: Reserva, c: Parameters<typeof n.reservar>[2]) =>
    conMotivo(() => n.reservar(tipo, x, c), x.meses ? 'Contrato agendado' : 'Reserva agendada', real ? 'Ya figura en la agenda.' : 'Ya figura en la agenda y en Mis reservas.')
  const bloquear = (b: Bloqueo) => void hacer(() => n.agregarBloqueo(tipo, b), tipo === 'estadia' ? 'Fechas bloqueadas' : 'Día bloqueado', tipo === 'estadia' ? 'No se van a poder reservar.' : 'No se va a poder reservar.')
  const quitarBloqueo = (id: string) => void hacer(() => n.quitarBloqueo(tipo, id), 'Bloqueo quitado')
  // Varios de una (un día en todas las canchas): con la API es una sola escritura, con una recarga y un aviso.
  // En la demo cada una es al instante, como siempre.
  const { agregarBloqueos, quitarBloqueos } = n
  const bloquearVarios = (bs: Bloqueo[]) => {
    if (agregarBloqueos && bs.length > 1) void hacer(() => agregarBloqueos(tipo, bs), tipo === 'estadia' ? 'Fechas bloqueadas' : 'Día bloqueado', tipo === 'estadia' ? 'No se van a poder reservar.' : 'No se va a poder reservar.')
    else bs.forEach(bloquear)
  }
  const quitarVarios = (ids: string[]) => {
    if (quitarBloqueos && ids.length > 1) void hacer(() => quitarBloqueos(tipo, ids), 'Bloqueo quitado')
    else ids.forEach(quitarBloqueo)
  }

  // ── Los módulos del subrubro ──
  const deReserva = typeof router.query.de === 'string' ? router.query.de : undefined
  const { modulos: mod } = n
  const Pantalla = esModulo(vista) ? MODULOS_PANTALLAS[vista] : null
  /** Desde la ficha de una reserva, a lo que cada módulo tiene anotado de ella. */
  const prendido = (id: string) => n.registros !== null && modulosPrendidos(negocio).some(m => m.id === id)
  const conFidelidad = prendido('fidelidad'), conFaltas = prendido('faltas')
  // Quién juntó para un premio y quién faltó: se cuenta solo si alguno de los dos módulos está prendido.
  const personas = (conFidelidad || conFaltas) && listo ? personasDe(negocio, unirVisitas(n.historial ?? [], visitasDe(n.reservas, clientes, HOY, AHORA)), n.registros ?? [], n.reservas, HOY) : []
  // Un turno fijo o un alquiler por mes cargado desde una reserva: si su módulo estaba apagado se prende, para que se vea.
  const seOfrece = (id: ModuloId) => n.registros !== null && modulosOfrecidos(negocio.rubro).some(m => m.id === id)
  const conSuModulo = async (id: ModuloId, hacer: () => Promise<string | null>) => {
    const motivo = await hacer()
    if (motivo === null && !prendido(id)) await conMotivo(() => n.configurar(tipo, { modulos: { ...negocio.modulos, [id]: true } }), 'Quedó agendado', `Lo vas a encontrar en «${infoDeModulo(negocio.rubro, id).label}».`)
    return motivo
  }
  const nuevaSerie = seOfrece('fijos') ? (s: NuevaSerie) => conSuModulo('fijos', () => conMotivo(() => mod.crearSerie(s), 'Turno fijo agendado', 'Las próximas semanas ya figuran en la agenda.')) : undefined
  const nuevoContrato = tipo === 'estadia' && seOfrece('contratos') ? (recursoId: string, datos: DatosDe['contrato']) => conSuModulo('contratos', () => conMotivo(() => mod.crear({ tipo: 'contrato', estado: 'vigente', recursoId, datos }), 'Alquiler por mes guardado', 'Esas fechas ya no se pueden reservar.')) : undefined
  const series = deTipo(n.registros ?? [], 'serie')
  const serieDe = (id: string) => series.find(s => s.datos.turnos.some(t => t.reservaId === id))?.datos.turnos.flatMap(t => (t.reservaId ? [t.reservaId] : [])) ?? []
  const accesos = n.registros ? modulosPrendidos(negocio).filter(m => DE_LA_RESERVA.includes(m.id)).map(m => ({ id: m.id, label: m.label, Icon: ICONOS[m.id] })) : []

  return (
    <AccesosDeReserva.Provider value={{ accesos, onIr: (id, reservaId) => irA(id, undefined, { de: reservaId }), personas, conFidelidad, conFaltas, crearSerie: nuevaSerie, crearContrato: nuevoContrato, serieDe, onOfrecer: prendido('huecos') && n.registros ? id => irA('huecos', undefined, { de: id }) : undefined }}>
    <LayoutPanel producto="Alquileres" negocio={negocio.nombre} rubro={sinRubro ? undefined : rubroPorKey(negocio.rubro).label} fecha={fechaDelHeader()} items={items} activo={vista} tab={tab} onIr={ir} sitio={real ? '/' : ruta('inicio', tipo)}
      avisos={cargando ? [] : avisos} busqueda={busqueda} buscar={sinRubro ? 'Buscar' : `Buscar ${palabras.clientes === 'eventos' ? 'eventos' : palabras.clientes}, reservas o secciones`} usuario={usuario} pieCuenta={real ? <EspaciosEnReservas /> : undefined} cargando={cargando} sinTira>
      <EstiloPanelAlquileres />
      {n.soloLectura && !n.error && <div style={{ marginBottom: 16 }}><Nota tono="info"><span>Prueba con la API: lo que cambies acá todavía no se guarda.</span></Nota></div>}
      {/* Un guardado que falló por la mitad dejó canchas con el turno o los extras de antes: se dice, y se termina con un toque. */}
      {real && !n.error && !cargando && (n.canchasPendientes ?? 0) > 0 && (
        <div style={{ marginBottom: 16 }}>
          <Nota tono="aviso">
            <span style={{ flex: 1, minWidth: 0 }}><b>{cuenta(n.canchasPendientes ?? 0, `${palabras.unidad} quedó`, `${palabras.unidades} quedaron`)} con el turno o los extras de antes.</b> Un guardado no llegó a terminar: hasta que termine, ahí no se van a poder cargar reservas bien.</span>
            <button type="button" className="rv-btn rv-btn--sm" onClick={() => onGuardar({})}>Terminar de guardar</button>
          </Nota>
        </div>
      )}
      {n.error ? (
        <Vacio titulo="No pudimos traer los datos del panel" texto={n.error} accion={<button type="button" className="rv-btn rv-btn--sm" onClick={n.reintentar}>Reintentar</button>} />
      ) : cargando ? <SkeletonVista forma={sinRubro && typeof router.query.vista !== 'string' ? 'lista' : FORMAS[vista] ?? 'lista'} nombre={sinRubro ? 'el panel' : nombreVista} /> : (
        <>
          {/* Airbnb y Órbita tomaron las mismas noches (entraron entre una sincronización y la otra): se dice arriba de todo, con el código. */}
          {(vista === 'reservas' || vista === 'hoy') && real && conflictosDeAirbnb.length > 0 && (
            <div className="rv-pagina" style={{ paddingBottom: 0 }}>
              <Nota tono="aviso">
                <span style={{ flex: 1, minWidth: 0 }}><b>Airbnb tiene reservadas noches que también tenés acá.</b> {conflictosDeAirbnb.map(x => `${rangoTxt(x.entrada, x.salida)} (código ${x.codigo})`).join(' · ')}. Decidí con cuál te quedás: acá no se cancela nada solo.</span>
                <button type="button" className="rv-btn rv-btn--sm" onClick={() => irA('calendarios')}>Ver en Airbnb</button>
              </Nota>
            </div>
          )}
          {vista === 'hoy' && <Hoy key={k} negocio={negocio} reservas={reservas} clientes={clientes} reservaAbierta={reservaAbierta} onAbrirReserva={abrirReserva} onCambiar={cambiar} onVerCalendario={() => irA('reservas')} onReservar={reservar} onCargar={() => irA(vistaUnidades)}
            conLimpieza={prendido('limpieza')} onVerContratos={() => irA('contratos')}
            llaves={n.registros ? { registros: n.registros, crear: x => conMotivo(() => mod.crear(x)), cambiar: (x, c) => conMotivo(() => mod.cambiar(x, c)), borrar: x => conMotivo(() => mod.borrar(x)) } : undefined} />}
          {vista === 'reservas' && <Reservas key={k} negocio={negocio} reservas={reservas} clientes={clientes} reservaAbierta={reservaAbierta} onAbrirReserva={abrirReserva} onCambiar={cambiar} onReservar={reservar} onBloqueo={bloquear} onQuitarBloqueo={quitarBloqueo} onBloqueos={bloquearVarios} onQuitarBloqueos={quitarVarios} onCargar={() => irA(vistaUnidades)} />}
          {vista === 'disponibilidad' && <Disponibilidad key={k} negocio={negocio} reservas={reservas} clientes={clientes} onReservar={reservar} onCambiar={cambiar} onCargar={() => irA(vistaUnidades)} enlace={real && typeof window !== 'undefined' ? window.location.origin : null} />}
          {vista === 'eventos' && <Eventos key={k} negocio={negocio} reservas={reservas} clientes={clientes} abierta={reservaAbierta} onAbrir={abrirReserva} onCambiar={cambiar} />}
          {vista === 'clientes' && <Clientes key={k} negocio={negocio} reservas={reservas} clientes={clientes} abierto={clienteAbierto} onAbrir={abrirCliente} onAbrirReserva={verReserva} />}
          {vista === 'ingresos' && tipo !== 'estadia' && <Ingresos key={k} negocio={negocio} reservas={reservas} clientes={clientes} onAbrirReserva={verReserva} />}
          {/* La estadía tiene su propia pantalla: Estadísticas (ocupación, canales, Airbnb). */}
          {vista === 'ingresos' && tipo === 'estadia' && (
            <Estadisticas key={k} negocio={negocio} reservas={reservas} clientes={clientes} onAbrirReserva={verReserva}
              onImportarGanancias={n.ganancias ? () => irA('ganancias') : undefined} />
          )}
          {vista === 'ganancias' && (n.ganancias
            // key = k: lee todo de lo que llega; con kForm, importar la remontaba y se perdía el aviso de lo hecho.
            ? <GananciasAirbnb key={k} negocio={negocio} ganancias={n.ganancias} avisar={avisar} onVerEstadisticas={() => irA('ingresos')} onIrAPropiedades={() => irA('propiedades')} />
            : <Vacio titulo="Las ganancias de Airbnb no están disponibles ahora" texto="No pudimos traerlas del servidor. Probá de nuevo en un rato." accion={<button type="button" className="rv-btn rv-btn--sm" onClick={n.reintentar}>Reintentar</button>} />)}
          {vista === 'unidades' && <Canchas key={kForm} negocio={negocio} reservas={reservas} onGuardar={onGuardar} real={real} />}
          {vista === 'extras' && <Extras key={kForm} negocio={negocio} reservas={reservas} onGuardar={onGuardar} />}
          {/* En un negocio real por hora, Horarios es una sección (Configuración no se muestra); en la demo sigue adentro de Configuración. */}
          {vista === 'horarios' && <Horarios key={kForm} negocio={negocio} onGuardar={onGuardar} conDireccion />}
          {vista === 'precios' && <Precios key={kForm} negocio={negocio} onGuardar={onGuardar} />}
          {vista === 'salones' && <Salones key={k} negocio={negocio} reservas={reservas} onGuardar={onGuardar} onIr={irA} />}
          {vista === 'paquetes' && <Paquetes key={k} negocio={negocio} reservas={reservas} onGuardar={onGuardar} />}
          {vista === 'propiedades' && <Propiedades key={kForm} negocio={negocio} onGuardar={onGuardar} onIr={irA} real={real} />}
          {vista === 'temporadas' && <Temporadas key={kForm} negocio={negocio} onGuardar={onGuardar} />}
          {vista === 'reglas' && <Reglas key={kForm} negocio={negocio} onGuardar={onGuardar} onIr={irA} />}
          {vista === 'bloqueos' && <Bloqueos key={k} negocio={negocio} reservas={reservas} onBloqueo={bloquear} onQuitarBloqueo={quitarBloqueo} onBloqueos={bloquearVarios} onQuitarBloqueos={quitarVarios} onIr={irA} />}
          {vista === 'mensajes' && <Mensajes key={k} negocio={negocio} reservas={reservas} clientes={clientes} onGuardar={onGuardar} onAviso={avisar} />}
          {vista === 'apariencia' && <Apariencia key={kForm} negocio={negocio} onGuardar={onGuardar} sitio={real ? '/' : ruta('inicio', tipo)} />}
          {vista === 'pagos' && <Pagos key={kForm} negocio={negocio} onGuardar={onGuardar} onIr={irA} real={real} />}
          {vista === 'calendarios' && real && (
            // key = k y no kForm: la pantalla lee todo de `negocio`, así que no hace falta volver a montarla cuando llegan
            // datos nuevos. Con kForm, cada conectar o sincronizar la devolvía a la primera propiedad.
            <Airbnb key={k} negocio={negocio}
              onConectar={c => hacer(() => n.agregarCalendario(tipo, c, []), 'Calendario conectado', 'Ya se bajaron las noches que Airbnb tiene tomadas.')}
              onDesconectar={id => hacer(() => n.quitarCalendario(tipo, id), 'Calendario desconectado', 'Las noches que venían de Airbnb quedaron libres.')}
              onSincronizar={id => hacer(() => n.sincronizarCalendario(tipo, id), 'Calendario sincronizado')}
              onVerReserva={verReserva} onIrAGanancias={n.ganancias ? () => irA('ganancias') : undefined} />
          )}
          {vista === 'calendarios' && !real && <Calendarios key={k} negocio={negocio} reservas={reservas} onCalendario={(c, b) => { n.agregarCalendario(tipo, c, b); avisar('Calendario conectado', `${b.length} ${b.length === 1 ? 'fecha bloqueada' : 'fechas bloqueadas'}. Demo: sincronización simulada.`) }} onQuitarCalendario={id => { n.quitarCalendario(tipo, id); avisar('Calendario desconectado') }} />}
          {vista === 'modulos' && <Modulos key={`${k}:${negocio.rubro}`} negocio={negocio} onGuardar={onGuardar} onIr={irA} />}
          {Pantalla && esModulo(vista) && (
            <Pantalla key={`${k}:${negocio.rubro}:${vista}:${deReserva ?? ''}`} negocio={negocio} reservas={n.reservas} clientes={clientes} real={real} modulo={infoDeModulo(negocio.rubro, vista)} registros={n.registros ?? []} reservaInicial={deReserva}
              crear={(r, texto) => conMotivo(() => mod.crear(r), texto)} cambiar={(r, c, texto) => conMotivo(() => mod.cambiar(r, c), texto)} borrar={(r, texto) => conMotivo(() => mod.borrar(r), texto)}
              crearSerie={s => conMotivo(() => mod.crearSerie(s), 'Quedó agendado', 'Las próximas semanas ya figuran en la agenda.')} terminarSerie={r => conMotivo(() => mod.terminarSerie(r), 'Quedó terminado', 'Lo que quedaba por delante sin pagar quedó libre.')}
              onCambiarReserva={cambiar} onVerReserva={verReserva} onReservar={reservar} personas={personas} onConfigurar={(c, texto) => conMotivo(() => n.configurar(tipo, c), texto)} />
          )}
          {vista === 'configuracion' && tab === 'negocio' && <Negocio key={k} negocio={negocio} onGuardar={onGuardar} />}
          {vista === 'configuracion' && tab === 'horarios' && <Horarios key={k} negocio={negocio} onGuardar={onGuardar} />}
          {vista === 'configuracion' && tab === 'equipo' && <Equipo key={k} negocio={negocio} onGuardar={onGuardar} />}
        </>
      )}
      {aviso}
      {pendiente && (
        <Modal titulo="Tenés cambios sin guardar" bajada="Si salís ahora, se pierden." ancho={440} onCerrar={() => setPendiente(null)}
          pie={<>
            <button type="button" className="rv-btn rv-btn--peligro" onClick={() => { setPendiente(null); pendiente.seguir() }}>Salir sin guardar</button>
            <button type="button" className="rv-btn rv-btn--primario" onClick={() => setPendiente(null)}>Seguir editando</button>
          </>}>
          <p style={{ margin: 0 }}>Para conservarlos, seguí editando y tocá «Guardar cambios».</p>
        </Modal>
      )}
    </LayoutPanel>
    </AccesosDeReserva.Provider>
  )
}
