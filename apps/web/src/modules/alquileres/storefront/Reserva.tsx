// Reserva pública de Alquileres: el flujo que usa el cliente final.
//   canchas:  cancha → día y horario (una o varias franjas seguidas) → extras → datos → seña → listo
//   salones:  salón (si hay más de uno) → fecha y bloque → paquete e invitados → extras → datos del evento → seña → listo
//   por noche: propiedad → entrada, salida y huéspedes → datos → seña → listo
//   por mes:   propiedad → desde cuándo y cuántos meses → datos → seña → listo
// Se puede entrar con algo ya elegido desde la portada (?unidad=, ?salon=,
// ?fecha=, ?hora=, ?paquete=, ?propiedad=, ?entrada=, ?salida=, ?meses=).
//
// Se reserva sin registrarse: nombre y celular alcanzan. Todo el cálculo de
// disponibilidad y precio es de lib/reservas.
//
// En la demo el "pago" de la seña es simulado y la reserva queda guardada en
// el navegador (aparece en "Mis reservas" y en el panel de ejemplo).
//
// En el sitio de un negocio real (prop `enviar` en la estadía por noche;
// `horarios` y `enviarTurno` en lo que se alquila por hora) el pedido va a la
// API: no hay paso de pago, porque todavía no se cobra online. Los horarios de
// una cancha los da el servidor (horarios.ts): acá no se calculan. La reserva nace pendiente o confirmada según el negocio, y la
// confirmación da el enlace personal para verla o cancelarla. Si las noches se
// ocuparon mientras tanto, se vuelve a elegir fechas con el calendario al día.
import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { festejaCumples, preguntaDelEvento } from '../datos'
import { Avisame, type Avisar } from './Avisame'
import { useRouter } from 'next/router'
import { ArrowRight, CalendarPlus, Check, ChevronLeft, Clock, Lock, MessageCircle, Users } from 'lucide-react'
import { duracionTxt, esISO, fechaLarga, hhmm, rangoTxt, sumarDias, diaSemana, fechaCorta, type ISO } from '@/lib/reservas/fechas'
import { consecutivasDesde, franjasDelDia } from '@/lib/reservas/disponibilidad'
import { pesos, precioBloque, precioPorHora, precioTurnosSeguidos } from '@/lib/reservas/precio'
import { agruparNoches, motivoNoReservable, motivoNoReservableMes, nochesEntre, nochesMaximasDe, precioEstadia, precioMensual, primeraEntradaLibre, salidaMaxima, nochesOcupadas } from '@/lib/reservas/estadia'
import { descargarICS, generarICS } from '@/lib/reservas/ics'
import { AHORA, codigoDe, HOY, aperturaDe, bloqueoEn, bloquesDe, bloquesLibresEn, capital, cuenta, duracionEstadiaTxt, esMensual, mesesTxt, nochesTxt, ocupadoDelDia, palabrasDe, rangosOcupados, salonDe, senaPara, type Cliente, type NegocioAlquiler, type Reserva as ReservaT } from '../datos'
import { CalendarioDia, CalendarioRango, type Rango } from '@/design-system/reservas/Calendario'
import { Campo, Area, Selector } from '@/design-system/reservas/piezas'
import Sitio, { lineaNoches } from './Sitio'
import { rutaMiReserva, useSitio } from './rutas'
import { linkWhatsApp, politicaCancelacion } from '../datos/textos'
import { momentoTxt } from '../datos/origen/mapear'
import { PagarSena } from '@/design-system/reservas/PagarSena'
import type { PedidoDeTurno, PedidoSitio } from '../datos/origen/escribir'
import { soloLoQueViene, type HorariosDelSitio } from './horarios'
import { primerPasoQueFalta } from './pasos'
// Solo los tipos: el sitio real (SitioReal.tsx) es quien habla con la API.
import type { HechaEnSitio as ReservaHecha, ResultadoDelPedido as ResultadoPedido } from '../datos/origen/sitio'

interface P {
  negocio: NegocioAlquiler
  reservas: ReservaT[]
  /** La demo: guarda la reserva en el navegador. */
  onReservar?: (r: ReservaT, c: Cliente) => void
  /** La demo: por qué esa persona no puede reservar (juntó faltas), o null. En el sitio real lo dice la API. */
  frenar?: (telefono: string) => string | null
  /** El sitio real: manda el pedido a la API (la clave del intento la pone quien lo manda). */
  enviar?: (p: Omit<PedidoSitio, 'clave'>) => Promise<ResultadoPedido>
  /** El sitio real por hora: los horarios de una cancha en un día, como los da el servidor. */
  horarios?: HorariosDelSitio
  /** El sitio real por hora: manda el pedido de un turno a la API. */
  enviarTurno?: (p: Omit<PedidoDeTurno, 'clave'>) => Promise<ResultadoPedido>
  /** Anotarse para que le avisen si se libera un lugar ocupado. Falta si el negocio no lo usa. */
  onAvisar?: Avisar
}

type PasoId = 'unidad' | 'cuando' | 'paquete' | 'extras' | 'datos' | 'pago'

const NOMBRE: Record<PasoId, string> = { unidad: 'Qué', cuando: 'Cuándo', paquete: 'Paquete', extras: 'Extras', datos: 'Tus datos', pago: 'Seña' }

interface Datos { nombre: string; telefono: string; email: string; notas: string; agasajado: string; edad: string; invitados: string; huespedes: string }
const DATOS_VACIOS: Datos = { nombre: '', telefono: '', email: '', notas: '', agasajado: '', edad: '', invitados: '', huespedes: '2' }

const q1 = (v: unknown) => (typeof v === 'string' ? v : '')

export default function Reserva({ negocio, reservas, onReservar, frenar, enviar, horarios, enviarTurno, onAvisar }: P) {
  const router = useRouter()
  const { real, ultimoDia, confirmaElNegocio } = useSitio()
  // Nombre de cada grupo de radios y prefijo de los ids que los nombran y describen.
  const prefijo = useId()
  const tipo = negocio.tipo
  const palabras = palabrasDe(negocio)
  const unSalon = tipo === 'bloque' && negocio.salones.length === 1

  // ── Lo que ya viene elegido por la URL (nada en el pasado) ──
  const q = router.query
  const unidadInicial = tipo === 'estadia' ? q1(q.propiedad) : tipo === 'bloque' ? (q1(q.salon) || (unSalon ? negocio.salones[0].id : '')) : q1(q.unidad)
  const fechaQ = (k: string) => { const v = q1(q[k]); return esISO(v) && v >= HOY ? v : null }
  const [unidadId, setUnidadId] = useState<string | null>(unidadInicial || null)
  const [fecha, setFecha] = useState<ISO | null>(fechaQ('fecha'))
  const [horaPedida, setHora] = useState<number | null>(q1(q.hora) ? Number(q1(q.hora)) : null)
  const [franjas, setFranjas] = useState(1)
  const [bloqueId, setBloqueId] = useState<string | null>(null)
  const [paqueteId, setPaqueteId] = useState<string | null>(q1(q.paquete) || null)
  const [extras, setExtras] = useState<string[]>([])
  const [rango, setRango] = useState<Rango>(() => { const entrada = fechaQ('entrada'); const salida = fechaQ('salida'); return { entrada, salida: entrada ? salida : null } })
  const [mes, setMes] = useState<ISO>(fecha ?? rango.entrada ?? HOY)
  // Por mes: desde cuándo y cuántos meses (lo que vino por la URL; si no, la primera fecha libre para el mínimo de la propiedad).
  const primeraLibre = (id: string | null) => { const p = negocio.propiedades.find(x => x.id === id); return p && esMensual(p) && p.mensual ? primeraEntradaLibre(HOY, p.mensual.minMeses, rangosOcupados(negocio, reservas, p.id)) ?? HOY : HOY }
  const [entradaMes, setEntradaMes] = useState<ISO>(() => fechaQ('entrada') ?? primeraLibre(unidadInicial || null))
  const [meses, setMeses] = useState(Number(q1(q.meses)) || 0)
  // Dos huéspedes de entrada, o menos si la propiedad que vino por la URL no los admite.
  const [datos, setDatos] = useState<Datos>(() => {
    const p = tipo === 'estadia' ? negocio.propiedades.find(x => x.id === unidadInicial) : undefined
    return { ...DATOS_VACIOS, huespedes: String(Math.min(Math.max(1, Math.trunc(Number(q1(q.huespedes))) || 2), p?.huespedes ?? 2)) }
  })
  const [intento, setIntento] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [hecha, setHecha] = useState<ReservaT | null>(null)
  // Sitio real: la reserva como la devolvió la API y lo que respondió si falló.
  const [hechaReal, setHechaReal] = useState<ReservaHecha | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)

  // ── Lo elegido ──
  // Sin useMemo: react-compiler memoiza solo, y a mano no se podía (las listas se arman en cada render).
  const unidad = tipo === 'cancha' ? negocio.unidades.find(u => u.id === unidadId) ?? null : null
  const salon = tipo === 'bloque' ? salonDe(negocio, unidadId ?? undefined) ?? null : null
  const depositoSalon = salon?.deposito ?? 0
  const propiedad = tipo === 'estadia' ? negocio.propiedades.find(p => p.id === unidadId) ?? null : null
  const mensual = !!propiedad && esMensual(propiedad) && !!propiedad.mensual
  const paquete = salon?.paquetes.find(p => p.id === paqueteId) ?? null
  // Lo de la cancha elegida: en el sitio real, lo que ella tiene guardado (es lo que cobra el servidor por ella);
  // en la demo, o antes de elegir, lo del negocio.
  const deLaCancha = {
    duracionMin: unidad?.propio?.duracionMin ?? negocio.duracionMin,
    maxFranjas: unidad?.propio?.maxFranjas ?? negocio.maxFranjas,
    extras: unidad?.propio?.extras ?? negocio.extras,
    reglasPrecio: unidad?.propio?.reglasPrecio ?? negocio.reglasPrecio,
  }
  const listaExtras = tipo === 'estadia' ? [] : deLaCancha.extras

  // En el sitio real los horarios de la cancha ese día los da el servidor; en la demo se calculan con lo guardado.
  const delServidor = horarios && unidad && fecha ? horarios.de(unidad.id, fecha) : null
  const faltaPedirlos = !!horarios && !!unidad && !!fecha && delServidor === null
  const pedirHorarios = useEffectEvent(() => { if (horarios && unidad && fecha) horarios.pedir(unidad.id, fecha) })
  // También cuando se olvidaron (después de reservar, o si el horario se ocupó): `faltaPedirlos` vuelve a ser cierto.
  useEffect(() => { if (faltaPedirlos) pedirHorarios() }, [faltaPedirlos, unidadId, fecha])
  const franjasDia = horarios
    ? (delServidor?.estado === 'listo' && fecha ? soloLoQueViene(delServidor.franjas, fecha, HOY, AHORA) : [])
    : fecha && unidad ? franjasDelDia(aperturaDe(negocio, fecha), ocupadoDelDia(negocio, reservas, unidad.id, fecha), { paso: negocio.pasoMin, duracion: deLaCancha.duracionMin, desde: fecha === HOY ? AHORA : undefined }) : []
  // La hora cuenta solo si esa franja está libre: la que viene por la URL (?hora=) pudo haberse tomado.
  const horaLibre = horaPedida !== null && franjasDia.some(f => f.inicio === horaPedida && f.libre)
  const hora = horaLibre ? horaPedida : null
  const maxSeguidas = hora !== null ? Math.min(deLaCancha.maxFranjas, consecutivasDesde(franjasDia, hora, deLaCancha.maxFranjas)) : 0
  const seguidas = Math.min(franjas, Math.max(1, maxSeguidas))
  const bloques = bloquesDe(negocio, salon ?? undefined)
  const bloquesDelDia = fecha && salon ? bloquesLibresEn(negocio, reservas, salon, fecha).map(b => b.id) : []
  const bloque = bloques.find(b => b.id === bloqueId) ?? null
  const ocupadasProp = propiedad ? rangosOcupados(negocio, reservas, propiedad.id) : []
  const tomadas = nochesOcupadas(ocupadasProp)
  const rangoCompleto = !!(rango.entrada && rango.salida)
  const motivoRango = propiedad && !mensual && rangoCompleto ? motivoNoReservable(rango.entrada!, rango.salida!, propiedad.tarifa, ocupadasProp, nochesMaximasDe(propiedad.tarifa)) : null
  const mesesElegidos = mensual ? (meses || propiedad.mensual!.minMeses) : 0
  const motivoMes = mensual ? (entradaMes < HOY ? 'La entrada no puede ser un día que ya pasó.' : motivoNoReservableMes(entradaMes, mesesElegidos, propiedad.mensual!, ocupadasProp)) : null
  const precioMes = mensual && !motivoMes ? precioMensual(entradaMes, mesesElegidos, propiedad.mensual!) : null
  const invitados = Number(datos.invitados || 0)
  const pasaCapacidad = !!salon && invitados > salon.capacidad

  // ── Precio ──
  // `base` es lo principal (la cancha, el paquete, las noches o el primer mes, sin extras ni limpieza): el negocio elige si la seña se calcula sobre eso o sobre el total.
  function calcularPrecio(): { total: number; base: number; detalle: [string, number][] } | null {
    const elegidos = listaExtras.filter(e => extras.includes(e.id)).map(e => [e.nombre, e.precio] as [string, number])
    if (tipo === 'cancha' && unidad && fecha && hora !== null) {
      // Cada turno con el ajuste de su franja: si cambia en el medio (15 a 17 con el descuento hasta las 16), va una línea por tramo.
      const p = precioTurnosSeguidos(unidad.tarifaHora, deLaCancha.duracionMin, seguidas, diaSemana(fecha), hora, deLaCancha.reglasPrecio)
      const lineas = p.tramos.map(t => [`${unidad.nombre} · ${p.tramos.length > 1 ? `${hhmm(t.inicio)} a ${hhmm(t.fin)}` : duracionTxt(t.fin - t.inicio)}${t.ajuste ? ` (${t.ajuste > 0 ? '+' : ''}${t.ajuste}%)` : ''}`, t.final] as [string, number])
      return { total: precioBloque(p.final, listaExtras, extras).total, base: p.final, detalle: [...lineas, ...elegidos] }
    }
    if (tipo === 'bloque' && paquete) return { total: precioBloque(paquete.precio, listaExtras, extras).total, base: paquete.precio, detalle: [[paquete.nombre, paquete.precio], ...elegidos] }
    if (mensual && precioMes) return { total: precioMes.total, base: precioMes.precioMes, detalle: [[`${mesesTxt(precioMes.meses)} × ${pesos(precioMes.precioMes)}`, precioMes.total]] }
    if (tipo === 'estadia' && propiedad && !mensual && rangoCompleto && !motivoRango) {
      const p = precioEstadia(rango.entrada!, rango.salida!, propiedad.tarifa)
      // Una línea por precio: con temporada o fin de semana, un subtotal solo no explicaba el total.
      return { total: p.total, base: p.subtotal, detalle: [...agruparNoches(p.noches).map(lineaNoches), ...(p.limpieza > 0 ? [['Limpieza', p.limpieza] as [string, number]] : [])] }
    }
    return null
  }
  const precio = calcularPrecio()
  const total = precio?.total ?? 0
  const sena = senaPara(negocio, precio?.base ?? 0, total)

  // ── Pasos ──
  // La Seña figura desde el principio si el negocio la cobra: antes aparecía recién al tener un total y la barra de pasos crecía en el medio.
  // En el sitio real la seña se paga después, con la reserva ya tomada: con Mercado Pago o coordinando con el negocio.
  const conSena = !real && negocio.senaPct > 0 && (!precio || sena > 0)
  const pasos: PasoId[] = tipo === 'cancha' ? ['unidad', 'cuando', ...(listaExtras.length ? ['extras' as PasoId] : []), 'datos', ...(conSena ? ['pago' as PasoId] : [])]
    : tipo === 'bloque' ? [...(unSalon ? [] : ['unidad' as PasoId]), 'cuando', 'paquete', ...(listaExtras.length ? ['extras' as PasoId] : []), 'datos', ...(conSena ? ['pago' as PasoId] : [])]
      : ['unidad', 'cuando', 'datos', ...(conSena ? ['pago' as PasoId] : [])]
  // Lo que vino por la URL también se revisa: una hora tomada o un bloque ocupado no dejan seguir.
  const listo: Record<PasoId, boolean> = {
    unidad: tipo === 'cancha' ? !!unidad : tipo === 'bloque' ? !!salon : !!propiedad,
    cuando: tipo === 'cancha' ? !!fecha && horaLibre : tipo === 'bloque' ? !!fecha && !!bloque && bloquesDelDia.includes(bloque.id) : mensual ? !!precioMes : rangoCompleto && !motivoRango,
    paquete: !!paquete && invitados > 0 && invitados <= paquete.hastaInvitados && !pasaCapacidad,
    extras: true, datos: true, pago: true,
  }
  // Arranca en el primer paso que falta: lo que vino por la URL se saltea. Si
  // vino todo (un horario de la portada, las fechas desde la ficha de la
  // propiedad), arranca en Cuándo: ahí se ve lo elegido y todavía se decide
  // cuánto tiempo o cuántos vienen. Antes volvía al primer paso, ya resuelto.
  const [paso, setPaso] = useState(() => {
    const i = pasos.findIndex(p => !listo[p] && p !== 'extras' && p !== 'datos' && p !== 'pago')
    return i >= 0 ? i : Math.max(0, pasos.indexOf('cuando'))
  })
  const actual = pasos[Math.min(paso, pasos.length - 1)]
  const ultimo = paso >= pasos.length - 1

  const titulo = useRef<HTMLHeadingElement>(null)
  const zonaHorarios = useRef<HTMLDivElement>(null)
  const previo = useRef(actual)
  useEffect(() => {
    if (previo.current === actual) return
    previo.current = actual
    titulo.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [actual])

  const errores = validar(datos, tipo, paquete?.hastaInvitados ?? 0, propiedad?.huespedes ?? 0)
  const ir = (p: number) => { if (!enviando) setPaso(Math.max(0, Math.min(p, pasos.length - 1))) }
  const siguiente = () => {
    if (enviando || !listo[actual]) return
    // Un paso anterior dejó de estar listo (el servidor rechazó la reserva y el horario ya no se ofrece): a ese paso.
    const falta = primerPasoQueFalta(pasos, listo, paso)
    if (falta !== null) { ir(falta); return }
    if (actual === 'datos' && Object.keys(errores).length) { setIntento(true); document.getElementById(`alr-${Object.keys(errores)[0]}`)?.focus(); return }
    if (!ultimo) { ir(paso + 1); return }
    confirmar()
  }
  const confirmar = () => {
    if (enviarTurno) {
      if (!unidad || !fecha || hora === null) return
      setEnviando(true)
      setFallo(null)
      enviarTurno({ unidadId: unidad.id, fecha, inicio: hora, duracionMin: deLaCancha.duracionMin * seguidas, extras, nombre: datos.nombre, telefono: datos.telefono, email: datos.email, notas: datos.notas })
        .then(res => {
          if (res.ok) { setHechaReal(res.hecha); return }
          setFallo(res.mensaje)
          // El horario se ocupó: a elegir otro, con los horarios de ese día que el sitio vuelve a pedir.
          if (res.ocupado) { setHora(null); setPaso(Math.max(0, pasos.indexOf('cuando'))) }
        }, () => setFallo('No pudimos mandar tu pedido. Probá de nuevo.'))
        .finally(() => setEnviando(false))
      return
    }
    // En el sitio real nunca se "reserva" en el navegador: sin cómo mandarlo, no se hace nada.
    if (real && !enviar) return
    if (enviar) {
      if (!propiedad || !rango.entrada || !rango.salida) return
      setEnviando(true)
      setFallo(null)
      enviar({ propiedadId: propiedad.id, entrada: rango.entrada, salida: rango.salida, nombre: datos.nombre, telefono: datos.telefono, email: datos.email, notas: datos.notas, huespedes: Number(datos.huespedes || 1) })
        .then(res => {
          if (res.ok) { setHechaReal(res.hecha); return }
          setFallo(res.mensaje)
          // Las noches se ocuparon: a elegir otras, con el calendario que el sitio acaba de volver a pedir.
          if (res.ocupado) { setRango({ entrada: null, salida: null }); setPaso(Math.max(0, pasos.indexOf('cuando'))) }
        }, () => setFallo('No pudimos mandar tu pedido. Probá de nuevo.'))
        .finally(() => setEnviando(false))
      return
    }
    const freno = frenar?.(datos.telefono) ?? null
    if (freno) { setFallo(freno); return }
    setEnviando(true)
    window.setTimeout(() => {
      const id = `n${Date.now().toString(36)}`
      const clienteId = `k${id}`
      const cliente: Cliente = { id: clienteId, nombre: datos.nombre.trim(), telefono: datos.telefono.trim(), email: datos.email.trim() || undefined }
      const base = { id, unidadId: unidadId ?? '', clienteId, creada: HOY, extras, total, sena, senaPagada: sena > 0, saldoPagado: false, estado: 'confirmada' as const, nota: datos.notas.trim() || undefined }
      const r: ReservaT = tipo === 'cancha' && fecha && hora !== null
        ? { ...base, fecha, inicio: hora, fin: hora + deLaCancha.duracionMin * seguidas }
        : tipo === 'bloque' && fecha && bloque
          ? { ...base, fecha, inicio: bloque.inicio, fin: bloque.fin, bloqueId: bloque.id, paqueteId: paquete?.id, evento: { agasajado: datos.agasajado.trim(), edad: datos.edad ? Number(datos.edad) : undefined, invitados: Number(datos.invitados), notas: datos.notas.trim() || undefined }, deposito: salon?.deposito || undefined, depositoRegistrado: false }
          : mensual && precioMes
            ? { ...base, entrada: precioMes.entrada, salida: precioMes.salida, meses: precioMes.meses, huespedes: Number(datos.huespedes || 1), deposito: propiedad.mensual!.deposito || undefined, depositoRegistrado: false }
            : { ...base, entrada: rango.entrada ?? HOY, salida: rango.salida ?? sumarDias(HOY, 1), huespedes: Number(datos.huespedes || 1) }
      onReservar?.(r, cliente)
      setHecha(r)
      setEnviando(false)
    }, sena ? 1600 : 1000)
  }

  if (hechaReal) return <ConfirmacionReal negocio={negocio} hecha={hechaReal} datos={datos} />
  if (hecha) return <Confirmacion negocio={negocio} reserva={hecha} datos={datos} />

  // ── Textos ──
  const cuando = tipo === 'cancha' && fecha && hora !== null ? `${fechaLarga(fecha)} · ${hhmm(hora)} a ${hhmm(hora + deLaCancha.duracionMin * seguidas)}`
    : tipo === 'bloque' && fecha && bloque ? `${fechaLarga(fecha)} · ${bloque.nombre}, ${hhmm(bloque.inicio)} a ${hhmm(bloque.fin)}`
      : mensual && precioMes ? `Desde el ${fechaLarga(precioMes.entrada).toLowerCase()} · ${mesesTxt(precioMes.meses)}`
        : tipo === 'estadia' && rangoCompleto ? `${rangoTxt(rango.entrada!, rango.salida!)} · ${nochesTxt(nochesEntre(rango.entrada!, rango.salida!))}` : null
  const que = unidad?.nombre ?? propiedad?.nombre ?? salon?.nombre ?? null
  const un = palabras.genero === 'm' ? 'un' : 'una'
  const falta: Record<PasoId, string> = {
    unidad: `Elegí ${un} ${palabras.unidad} para seguir`,
    cuando: mensual ? 'Elegí desde cuándo y cuántos meses' : tipo === 'estadia' ? 'Elegí entrada y salida para seguir' : tipo === 'bloque' ? 'Elegí fecha y bloque para seguir' : 'Elegí día y horario para seguir',
    paquete: 'Elegí un paquete y cuántos invitados vienen', extras: '', datos: '', pago: '',
  }
  const textoBoton = actual === 'pago' ? `Pagar ${pesos(sena)}` : ultimo ? (mensual ? 'Confirmar alquiler' : real && confirmaElNegocio ? 'Pedir la reserva' : 'Confirmar reserva') : pasos[paso + 1] === 'pago' ? 'Ir a pagar la seña' : 'Continuar'
  // Más allá de la anticipación máxima del negocio no se puede reservar (sitio real).
  const fuera = (f: ISO) => f < HOY || (ultimoDia !== null && f > ultimoDia)

  return (
    // En la barra del pie: lo que falta mientras no se pueda seguir (en el salón el nombre ya venía elegido y tapaba el aviso), y si no, el resumen.
    <Sitio negocio={negocio} pagina="reserva" cta={{ texto: textoBoton, sub: (!listo[actual] && falta[actual]) || [que, cuando].filter(Boolean).join(' · ') || undefined, onClick: siguiente, deshabilitado: !listo[actual] || enviando }}>
      <style>{CSS_RESERVA}</style>
      <div className="als-cont alr">
        <ol className="alr-pasos" aria-label="Pasos de la reserva">
          {pasos.map((p, i) => <li key={p} aria-current={i === paso ? 'step' : undefined} data-hecho={i < paso}><button type="button" onClick={() => i < paso && ir(i)} disabled={i > paso}>{NOMBRE[p]}</button></li>)}
        </ol>
        <div className="alr-grilla">
          <div className="alr-paso">
            {paso > 0 && <button type="button" className="rv-btn rv-btn--fantasma rv-btn--sm" style={{ marginLeft: -12, marginBottom: 6 }} onClick={() => ir(paso - 1)} disabled={enviando}><ChevronLeft size={16} aria-hidden /> Volver</button>}
            {/* Lo que respondió el servidor si el pedido no entró: arriba del paso, donde se sigue. */}
            {fallo && <p className="rv-error" role="alert" style={{ margin: '0 0 14px' }}>{fallo}</p>}

            {/* Los grupos de opciones son radios de verdad (rv-card--radio del kit): una sola parada de
                Tab, las flechas mueven y eligen, Espacio elige. Cada radio se nombra con el título de su
                opción y se describe con lo demás; lo que no se puede elegir va disabled. Con botones
                role=radio cada opción era una parada y las flechas no hacían nada. */}
            {actual === 'unidad' && tipo === 'cancha' && (
              <Bloque refTitulo={titulo} titulo={`¿Qué ${palabras.unidad} querés?`} sub="Cada una tiene su precio por hora. Después elegís el día y el horario.">
                <div className="alr-opciones" role="radiogroup" aria-label={capital(palabras.unidades)}>
                  {negocio.unidades.map(u => {
                    const sel = unidadId === u.id
                    const op = `${prefijo}-cancha-${u.id}`
                    return (
                      <div key={u.id} className="alr-op rv-card--radio" data-elegido={sel}>
                        <input type="radio" name={`${prefijo}-cancha`} value={u.id} checked={sel} onChange={() => { setUnidadId(u.id); setHora(null) }} aria-labelledby={op} aria-describedby={`${op}-d ${op}-p`} />
                        {u.foto && <img src={u.foto} alt="" loading="lazy" />}
                        <span><b id={op}>{u.nombre}</b><small id={`${op}-d`}>{u.detalle}</small><span id={`${op}-p`} className="als-precio">{pesos(u.tarifaHora)} <small>la hora</small></span></span>
                        {sel && <Check size={18} aria-hidden className="alr-tilde" />}
                      </div>
                    )
                  })}
                </div>
              </Bloque>
            )}
            {actual === 'unidad' && tipo === 'bloque' && (
              <Bloque refTitulo={titulo} titulo={`¿En qué ${palabras.unidad}?`} sub="Cada uno tiene su capacidad y sus paquetes. Después elegís la fecha y el bloque.">
                <div className="alr-opciones" role="radiogroup" aria-label={capital(palabras.unidades)}>
                  {negocio.salones.map(s => {
                    const sel = unidadId === s.id
                    const op = `${prefijo}-salon-${s.id}`
                    return (
                      <div key={s.id} className="alr-op rv-card--radio" data-elegido={sel}>
                        <input type="radio" name={`${prefijo}-salon`} value={s.id} checked={sel} onChange={() => { setUnidadId(s.id); setBloqueId(null); setPaqueteId(null) }} aria-labelledby={op} aria-describedby={`${op}-d ${op}-p`} />
                        <img src={s.fotos[0] ?? negocio.fotoPortada} alt="" loading="lazy" />
                        <span><b id={op}>{s.nombre}</b><small id={`${op}-d`}>{s.detalle || `Hasta ${s.capacidad} personas`}</small><span id={`${op}-p`} className="als-precio">{pesos(Math.min(...s.paquetes.map(p => p.precio)))} <small>el paquete, desde</small></span></span>
                        {sel && <Check size={18} aria-hidden className="alr-tilde" />}
                      </div>
                    )
                  })}
                </div>
              </Bloque>
            )}
            {actual === 'unidad' && tipo === 'estadia' && (
              <Bloque refTitulo={titulo} titulo="¿Dónde te querés quedar?" sub={`Elegí ${palabras.genero === 'm' ? 'el' : 'la'} ${palabras.unidad}. Después las fechas y cuántos vienen.`}>
                <div className="alr-opciones" role="radiogroup" aria-label={capital(palabras.unidades)}>
                  {negocio.propiedades.map(p => {
                    const sel = unidadId === p.id
                    const op = `${prefijo}-propiedad-${p.id}`
                    const porMes = esMensual(p) && p.mensual
                    return (
                      <div key={p.id} className="alr-op rv-card--radio" data-elegido={sel}>
                        <input type="radio" name={`${prefijo}-propiedad`} value={p.id} checked={sel} onChange={() => { setUnidadId(p.id); setRango({ entrada: null, salida: null }); setMeses(0); setEntradaMes(primeraLibre(p.id)); setDatos({ ...datos, huespedes: String(Math.min(Number(datos.huespedes) || 1, p.huespedes)) }) }} aria-labelledby={op} aria-describedby={`${op}-d ${op}-p`} />
                        {p.fotos[0] && <img src={p.fotos[0]} alt="" loading="lazy" />}
                        <span><b id={op}>{p.nombre}</b><small id={`${op}-d`}>{p.tipo} · hasta {cuenta(p.huespedes, porMes ? 'persona' : 'huésped', porMes ? 'personas' : 'huéspedes')} · mínimo {porMes ? mesesTxt(p.mensual!.minMeses) : `${p.tarifa.minNoches} ${p.tarifa.minNoches === 1 ? 'noche' : 'noches'}`}</small><span id={`${op}-p`} className="als-precio">{porMes ? <>{pesos(p.mensual!.precioMes)} <small>el mes</small></> : <>{pesos(p.tarifa.precioNoche)} <small>la noche</small></>}</span></span>
                        {sel && <Check size={18} aria-hidden className="alr-tilde" />}
                      </div>
                    )
                  })}
                </div>
              </Bloque>
            )}

            {actual === 'cuando' && tipo === 'cancha' && unidad && (
              <Bloque refTitulo={titulo} titulo="Elegí día y horario" sub={`${unidad.nombre} · turnos de ${duracionTxt(deLaCancha.duracionMin)}. ${deLaCancha.maxFranjas > 1 ? `Podés tomar hasta ${deLaCancha.maxFranjas} seguidas.` : ''}`}>
                <div className="alr-dos">
                  <CalendarioDia mes={mes} onMes={setMes} hoy={HOY} elegido={fecha} onElegir={f => { setFecha(f); setHora(null) }} minMes={HOY}
                    estadoDe={f => {
                      const cerrado = !negocio.apertura.dias.includes(diaSemana(f))
                      const bloqueado = !cerrado && !!bloqueoEn(negocio, unidad.id, f)
                      return { deshabilitado: fuera(f) || cerrado || bloqueado, ocupado: bloqueado, aria: cerrado ? 'cerrado' : bloqueado ? 'no disponible' : undefined }
                    }} />
                  <div>
                    <div className="rv-rotulo" style={{ marginBottom: 8 }}>{fecha ? fechaLarga(fecha) : 'Elegí un día'}</div>
                    {/* Sitio real: mientras el servidor contesta, o si no contestó, no se muestra ninguna grilla. */}
                    {/* Sitio real: lo que pasa con los horarios se anuncia (la zona siempre está, así el lector la sigue), y
                        "Probar de nuevo" deja el foco acá, no en un botón que desaparece. */}
                    {horarios && (
                      <div ref={zonaHorarios} tabIndex={-1} aria-live="polite" style={{ outline: 'none' }}>
                        {fecha && (!delServidor || delServidor.estado === 'cargando') && <p className="rv-ayuda" style={{ marginTop: 0 }}>Buscando horarios…</p>}
                        {fecha && delServidor?.estado === 'listo' && franjasDia.length > 0 && !franjasDia.some(f => f.libre) && <p className="rv-ayuda" style={{ marginTop: 0 }}>Ese día ya no quedan horarios libres. Probá con otro día o con {palabras.genero === 'm' ? 'otro' : 'otra'} {palabras.unidad}.</p>}
                      </div>
                    )}
                    {fecha && horarios && delServidor?.estado === 'error' && (
                      <div role="alert"><p className="rv-error" style={{ margin: '0 0 10px' }}>{delServidor.mensaje}</p><button type="button" className="rv-btn rv-btn--sm" onClick={() => { horarios.pedir(unidad.id, fecha); zonaHorarios.current?.focus() }}>Probar de nuevo</button></div>
                    )}
                    {fecha && (!horarios || delServidor?.estado === 'listo') && (
                      franjasDia.length === 0 ? <p className="rv-ayuda">{horarios ? 'Ese día no hay horarios para reservar.' : 'Ese día está cerrado.'}</p> : bloqueoEn(negocio, unidad.id, fecha) ? <p className="rv-ayuda">{unidad.nombre} no está disponible ese día. Probá con otro día o con {palabras.genero === 'm' ? 'otro' : 'otra'} {palabras.unidad}.</p> : (
                        <div className="rv-franjas" role="radiogroup" aria-label="Horarios">
                          {/* Se elige una sola hora de inicio: los turnos seguidos se eligen aparte, en "¿Cuánto tiempo?". */}
                          {franjasDia.map(f => {
                            const op = `${prefijo}-hora-${f.inicio}`
                            return (
                              // data-en-rango: con dos o tres turnos seguidos, también se marcan los que quedan adentro (no solo el de inicio).
                              <div key={f.inicio} className="rv-franja rv-card--radio" data-elegido={hora === f.inicio} data-deshabilitado={!f.libre} data-en-rango={(hora !== null && f.inicio > hora && f.inicio < hora + deLaCancha.duracionMin * seguidas) || undefined}>
                                <input type="radio" name={`${prefijo}-hora`} value={f.inicio} checked={hora === f.inicio} disabled={!f.libre} onChange={() => { setHora(f.inicio); setFranjas(1) }} aria-label={hhmm(f.inicio)} aria-describedby={deLaCancha.reglasPrecio.length ? `${op}-p` : undefined} />
                                {hhmm(f.inicio)}{deLaCancha.reglasPrecio.length ? <small id={`${op}-p`}>{(() => { const a = precioPorHora(unidad.tarifaHora, deLaCancha.duracionMin, diaSemana(fecha), f.inicio, deLaCancha.reglasPrecio); return a.ajuste ? `${a.ajuste > 0 ? '+' : ''}${a.ajuste}%` : pesos(a.final) })()}</small> : null}
                              </div>
                            )
                          })}
                        </div>
                      )
                    )}
                    {onAvisar && fecha && (!horarios || delServidor?.estado === 'listo') && !bloqueoEn(negocio, unidad.id, fecha) && <Avisame key={`${unidad.id}:${fecha}`} unidadId={unidad.id} nombre={unidad.nombre} negocio={negocio.nombre} fecha={fecha} ocupadas={franjasDia.filter(f => !f.libre && (fecha !== HOY || f.inicio > AHORA)).map(f => f.inicio)} duracion={deLaCancha.duracionMin} onAvisar={onAvisar} />}
                    {hora !== null && maxSeguidas > 1 && (
                      <div style={{ marginTop: 14 }}>
                        <div className="rv-rotulo" style={{ marginBottom: 8 }}>¿Cuánto tiempo?</div>
                        <div className="rv-seg" role="group" aria-label="Turnos seguidos">
                          {Array.from({ length: maxSeguidas }, (_, i) => i + 1).map(n => <button key={n} type="button" aria-pressed={seguidas === n} onClick={() => setFranjas(n)}>{duracionTxt(deLaCancha.duracionMin * n)}</button>)}
                        </div>
                        <p className="rv-ayuda" style={{ marginTop: 6 }}>De {hhmm(hora)} a {hhmm(hora + deLaCancha.duracionMin * seguidas)}.</p>
                      </div>
                    )}
                  </div>
                </div>
              </Bloque>
            )}
            {actual === 'cuando' && tipo === 'bloque' && salon && (
              <Bloque refTitulo={titulo} titulo="¿Qué día y qué bloque?" sub={`${unSalon ? '' : `${salon.nombre} · `}Cada bloque dura ${salon.duracionBloque / 60} horas. Entre uno y otro hay ${salon.limpieza} minutos de limpieza.`}>
                <div className="alr-dos">
                  <CalendarioDia mes={mes} onMes={setMes} hoy={HOY} elegido={fecha} onElegir={f => { setFecha(f); setBloqueId(null) }} minMes={HOY}
                    estadoDe={f => {
                      const cerrado = f <= HOY || !negocio.apertura.dias.includes(diaSemana(f))
                      const lleno = !cerrado && bloquesLibresEn(negocio, reservas, salon, f).length === 0
                      return { deshabilitado: cerrado || lleno, ocupado: lleno, aria: cerrado ? 'cerrado' : lleno ? 'completo' : undefined }
                    }} />
                  <div>
                    <div className="rv-rotulo" style={{ marginBottom: 8 }}>{fecha ? fechaLarga(fecha) : 'Elegí un día'}</div>
                    {fecha && (
                      <div className="alr-bloques" role="radiogroup" aria-label="Bloques">
                        {bloques.map(b => {
                          const libre = bloquesDelDia.includes(b.id)
                          const op = `${prefijo}-bloque-${b.id}`
                          return (
                            <div key={b.id} className="alr-bloque rv-card--radio" data-elegido={bloqueId === b.id} data-deshabilitado={!libre}>
                              <input type="radio" name={`${prefijo}-bloque`} value={b.id} checked={bloqueId === b.id} disabled={!libre} onChange={() => setBloqueId(b.id)} aria-labelledby={`${op} ${op}-h`} aria-describedby={`${op}-d`} />
                              <b id={op}>{b.nombre}</b><span id={`${op}-h`} className="rv-num">{hhmm(b.inicio)} – {hhmm(b.fin)}</span><small id={`${op}-d`}>{libre ? 'Libre' : 'Tomado'}</small>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </Bloque>
            )}
            {actual === 'cuando' && tipo === 'estadia' && propiedad && mensual && (
              <Bloque refTitulo={titulo} titulo="¿Desde cuándo y por cuánto?" sub={`${propiedad.nombre} · de ${propiedad.mensual!.minMeses} a ${propiedad.mensual!.maxMeses} meses, a ${pesos(propiedad.mensual!.precioMes)} el mes. Se entra desde las ${hhmm(propiedad.checkIn)}.`}>
                <div className="rv-pila" style={{ maxWidth: 420 }}>
                  <div className="rv-dos">
                    <Campo label="Entrada" type="date" value={entradaMes} onChange={v => { if (v) setEntradaMes(v) }} min={HOY} />
                    <Selector label="Cuántos meses" valor={mesesElegidos} onChange={setMeses} opciones={Array.from({ length: propiedad.mensual!.maxMeses - propiedad.mensual!.minMeses + 1 }, (_, i) => propiedad.mensual!.minMeses + i).map(n => ({ id: n, label: mesesTxt(n) }))} />
                  </div>
                  {motivoMes && <p className="rv-error" role="alert" style={{ margin: 0 }}>{motivoMes}</p>}
                  {precioMes && <p style={{ margin: 0, fontSize: 14 }}><b>{mesesTxt(precioMes.meses)}</b> · del {rangoTxt(precioMes.entrada, precioMes.salida)}{propiedad.mensual!.deposito ? ` · depósito de ${pesos(propiedad.mensual!.deposito)} aparte, que se devuelve al salir` : ''}.</p>}
                  <Selector label="¿Cuántos van a vivir?" valor={datos.huespedes} onChange={v => setDatos({ ...datos, huespedes: v })} opciones={Array.from({ length: propiedad.huespedes }, (_, i) => ({ id: String(i + 1), label: `${i + 1} ${i === 0 ? 'persona' : 'personas'}` }))} />
                </div>
              </Bloque>
            )}
            {actual === 'cuando' && tipo === 'estadia' && propiedad && !mensual && (
              <Bloque refTitulo={titulo} titulo="¿Cuándo?" sub={`${propiedad.nombre} · entrada desde las ${hhmm(propiedad.checkIn)}, salida hasta las ${hhmm(propiedad.checkOut)}. Tocá el día de entrada y después el de salida.`}>
                <div className="alr-dos">
                  <CalendarioRango mes={mes} onMes={setMes} hoy={HOY} rango={rango} onRango={setRango} minMes={HOY}
                    estadoDe={f => ({ deshabilitado: fuera(f), ocupado: tomadas.has(f), aria: tomadas.has(f) ? 'ocupado' : undefined })}
                    salidaMaxima={e => salidaMaxima(e, ocupadasProp, nochesMaximasDe(propiedad.tarifa))} />
                  <div>
                    {motivoRango && <p className="rv-error" role="alert" style={{ marginBottom: 12 }}>{motivoRango}</p>}
                    {rangoCompleto && !motivoRango && (
                      <p style={{ margin: '0 0 12px', fontSize: 14 }}><b>{nochesTxt(nochesEntre(rango.entrada!, rango.salida!))}</b> · {rangoTxt(rango.entrada!, rango.salida!)}</p>
                    )}
                    <Selector label="¿Cuántos vienen?" valor={datos.huespedes} onChange={v => setDatos({ ...datos, huespedes: v })} opciones={Array.from({ length: propiedad.huespedes }, (_, i) => ({ id: String(i + 1), label: `${i + 1} ${i === 0 ? 'huésped' : 'huéspedes'}` }))} />
                    {onAvisar && tomadas.size > 0 && !(rangoCompleto && !motivoRango) && <Avisame key={propiedad.id} unidadId={propiedad.id} nombre={propiedad.nombre} negocio={negocio.nombre} onAvisar={onAvisar} />}
                  </div>
                </div>
              </Bloque>
            )}

            {actual === 'paquete' && salon && (
              <Bloque refTitulo={titulo} titulo="¿Cuántos vienen?" sub="El paquete incluye mesas, sillas y vajilla para esa cantidad. Si son más, elegí el siguiente.">
                {/* Pasarse del paquete elegido también se dice acá: antes solo se apagaba la tarjeta y el botón, sin explicar por qué. */}
                <Campo label="Invitados" value={datos.invitados} onChange={v => setDatos({ ...datos, invitados: v.replace(/\D/g, '') })} inputMode="numeric" maxLength={3} placeholder="Ej.: 25"
                  error={pasaCapacidad ? `${salon.nombre} tiene lugar para ${salon.capacidad} personas como máximo.` : paquete && invitados > paquete.hastaInvitados ? `El paquete que elegiste es hasta ${paquete.hastaInvitados} invitados: elegí uno más grande.` : intento && errores.invitados ? errores.invitados : undefined} ayuda={`Hasta ${salon.capacidad} en total.`} />
                <div className="alr-bloques alr-bloques--lista" role="radiogroup" aria-label="Paquetes" style={{ marginTop: 14 }}>
                  {salon.paquetes.map(p => {
                    const chico = invitados > p.hastaInvitados
                    const op = `${prefijo}-paquete-${p.id}`
                    return (
                      <div key={p.id} className="alr-bloque rv-card--radio" data-elegido={paqueteId === p.id} data-deshabilitado={chico} style={{ textAlign: 'left', alignItems: 'flex-start' }}>
                        <input type="radio" name={`${prefijo}-paquete`} value={p.id} checked={paqueteId === p.id} disabled={chico} onChange={() => setPaqueteId(p.id)} aria-labelledby={op} aria-describedby={`${op}-p ${op}-d`} />
                        <b id={op}>{p.nombre}</b><span id={`${op}-p`} className="rv-num">{pesos(p.precio)}</span><small id={`${op}-d`}>{chico ? 'No alcanza para tus invitados' : p.incluye.join(' · ')}</small>
                      </div>
                    )
                  })}
                </div>
              </Bloque>
            )}

            {actual === 'extras' && (
              <Bloque refTitulo={titulo} titulo="¿Sumás algo?" sub="Opcional: se agrega al total. Podés seguir sin elegir nada.">
                <div className="alr-bloques">
                  {listaExtras.map(e => {
                    const on = extras.includes(e.id)
                    return (
                      <button key={e.id} type="button" aria-pressed={on} className="alr-bloque" onClick={() => setExtras(on ? extras.filter(x => x !== e.id) : [...extras, e.id])}>
                        <b>{e.nombre}</b><span className="rv-num">+ {pesos(e.precio)}</span><small>{on ? 'Agregado' : 'Tocá para agregar'}</small>
                      </button>
                    )
                  })}
                </div>
              </Bloque>
            )}

            {actual === 'datos' && (
              <Bloque refTitulo={titulo} titulo={tipo === 'bloque' ? 'El evento y tus datos' : 'Tus datos'} sub="Sin registrarte: con tu nombre y tu celular alcanza para confirmarte.">
                <form className="rv-pila" onSubmit={e => { e.preventDefault(); siguiente() }} noValidate>
                  {tipo === 'bloque' && (
                    <div className="rv-dos">
                      <CampoR id="agasajado" label={preguntaDelEvento(negocio).label} value={datos.agasajado} onChange={v => setDatos({ ...datos, agasajado: v })} error={intento ? errores.agasajado : undefined} placeholder={preguntaDelEvento(negocio).ejemplo} />
                      {festejaCumples(negocio) && <CampoR id="edad" label="Edad (opcional)" value={datos.edad} onChange={v => setDatos({ ...datos, edad: v.replace(/\D/g, '') })} inputMode="numeric" maxLength={3} />}
                    </div>
                  )}
                  <div className="rv-dos">
                    <CampoR id="nombre" label="Nombre y apellido" value={datos.nombre} onChange={v => setDatos({ ...datos, nombre: v })} error={intento ? errores.nombre : undefined} autoComplete="name" />
                    <CampoR id="telefono" label="Celular" value={datos.telefono} onChange={v => setDatos({ ...datos, telefono: v })} error={intento ? errores.telefono : undefined} inputMode="tel" autoComplete="tel" placeholder="Con código de área" />
                  </div>
                  <CampoR id="email" label="Email (opcional)" value={datos.email} onChange={v => setDatos({ ...datos, email: v })} error={intento ? errores.email : undefined} inputMode="email" autoComplete="email" ayuda={real ? 'Te mandamos ahí el enlace para ver o cancelar tu reserva.' : 'Para mandarte la confirmación.'} />
                  <Area label={tipo === 'bloque' ? 'Algo que tengamos que saber' : 'Notas (opcional)'} value={datos.notas} onChange={v => setDatos({ ...datos, notas: v })} placeholder={tipo === 'bloque' ? 'Temática, alergias, horario de la torta…' : ''} maxLength={300} />
                  <button type="submit" className="rv-sr">Continuar</button>
                </form>
              </Bloque>
            )}

            {actual === 'pago' && (
              <Bloque refTitulo={titulo} titulo="Confirmá con la seña" sub={`Pagás ${pesos(sena)} ahora y ${pesos(total - sena)} ${mensual ? 'mes a mes' : 'en el lugar'}.${depositoSalon ? ` Además, el día del evento se entrega un depósito de garantía de ${pesos(depositoSalon)}, que se devuelve al terminar.` : ''} ${politicaCancelacion(negocio)}`}>
                <div className="rv-card rv-card--pad" style={{ background: 'var(--color-surface)' }}>
                  <div className="rv-rotulo">Vista previa: no se cobra nada</div>
                  <p style={{ margin: '8px 0 14px', fontSize: 14 }}>En el producto real, acá se abre Mercado Pago con el monto de la seña.</p>
                  <button type="button" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho" onClick={siguiente} disabled={enviando} aria-busy={enviando}><Lock size={16} aria-hidden /> {enviando ? 'Procesando…' : `Pagar ${pesos(sena)} con Mercado Pago`}</button>
                </div>
              </Bloque>
            )}
          </div>

          <aside className="alr-lateral">
            <div className="rv-card rv-card--pad">
              <div className="rv-rotulo" style={{ marginBottom: 10 }}>{mensual ? 'Tu alquiler' : 'Tu reserva'}</div>
              <dl className="alr-ticket">
                <div><dt>{capital(palabras.unidad)}</dt><dd>{que ?? <i>Falta elegir</i>}</dd></div>
                <div><dt>Cuándo</dt><dd>{cuando ?? <i>Falta elegir</i>}</dd></div>
                {tipo === 'bloque' && <div><dt>Paquete</dt><dd>{paquete ? `${paquete.nombre}${datos.invitados ? ` · ${datos.invitados} invitados` : ''}` : <i>Falta elegir</i>}</dd></div>}
                {tipo === 'estadia' && (rangoCompleto || precioMes) && <div><dt>{mensual ? 'Personas' : 'Huéspedes'}</dt><dd>{datos.huespedes}</dd></div>}
                {precio?.detalle.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="rv-num">{pesos(v)}</dd></div>)}
                {mensual && precioMes && propiedad.mensual!.deposito > 0 && <div><dt>Depósito, aparte</dt><dd className="rv-num">{pesos(propiedad.mensual!.deposito)}</dd></div>}
                {/* El depósito del salón se dice antes de pagar la seña: antes aparecía recién en la confirmación. */}
                {depositoSalon > 0 && <div><dt>Depósito, aparte (se devuelve)</dt><dd className="rv-num">{pesos(depositoSalon)}</dd></div>}
              </dl>
              <div className="alr-total"><span>Total</span><b className="rv-num">{precio ? pesos(total) : '—'}</b></div>
              {sena > 0 && <div className="alr-total" style={{ fontWeight: 500, color: 'var(--color-muted)' }}><span>{real ? (confirmaElNegocio || tipo === 'estadia' ? 'Seña para confirmar' : 'Seña') : 'Seña ahora'}</span><span className="rv-num">{pesos(sena)}</span></div>}
              {actual !== 'pago' && (
                <button type="button" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho" style={{ marginTop: 14 }} onClick={siguiente} disabled={!listo[actual] || enviando} aria-busy={enviando}>
                  {enviando ? 'Reservando…' : textoBoton} {!enviando && <ArrowRight size={16} aria-hidden />}
                </button>
              )}
              <p className="rv-ayuda alr-falta" style={{ minHeight: 20, margin: '8px 0 0', textAlign: 'center' }}>{listo[actual] ? '' : falta[actual]}</p>
              {real && <p className="rv-ayuda" style={{ margin: '4px 0 0', textAlign: 'center' }}>No se cobra nada ahora.{sena > 0 ? (negocio.pagos.mpConectado ? ' En el paso que sigue pagás la seña con Mercado Pago.' : ` La seña se coordina con ${negocio.nombre}.`) : ''}</p>}
            </div>
          </aside>
        </div>
      </div>
    </Sitio>
  )
}

function Bloque({ refTitulo, titulo, sub, children }: { refTitulo: React.RefObject<HTMLHeadingElement | null>; titulo: string; sub?: string; children: ReactNode }) {
  return (
    <section className="rv-entra">
      <h1 ref={refTitulo} className="rv-h1" tabIndex={-1} style={{ fontSize: 24 }}>{titulo}</h1>
      {sub && <p className="rv-bajada" style={{ marginBottom: 18 }}>{sub}</p>}
      {children}
    </section>
  )
}

// Como Campo del kit, pero con un id fijo: siguiente() lleva el foco al primer campo
// con error. El label tiene solo el rótulo; el error y la ayuda van fuera y el input
// los enlaza (adentro del label, el lector de pantalla los leía dos veces: en el
// nombre y en la descripción). Las keys hacen del error un elemento nuevo, así su
// anuncio sale siempre.
function CampoR(p: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; ayuda?: string; placeholder?: string; inputMode?: 'text' | 'numeric' | 'tel' | 'email'; autoComplete?: string; maxLength?: number }) {
  const id = `alr-${p.id}`
  return (
    <div className="rv-campo">
      <label htmlFor={id}>{p.label}</label>
      <input id={id} className="rv-input" value={p.value} onChange={e => p.onChange(e.target.value)} placeholder={p.placeholder} inputMode={p.inputMode} autoComplete={p.autoComplete} maxLength={p.maxLength} aria-invalid={p.error ? true : undefined} aria-describedby={p.error ? `${id}-e` : p.ayuda ? `${id}-a` : undefined} />
      {p.error ? <span key="e" id={`${id}-e`} className="rv-error" role="alert">{p.error}</span> : p.ayuda ? <span key="a" id={`${id}-a`} className="rv-ayuda">{p.ayuda}</span> : null}
    </div>
  )
}

function validar(d: Datos, tipo: NegocioAlquiler['tipo'], hasta: number, maxHuespedes: number): Partial<Record<keyof Datos, string>> {
  const e: Partial<Record<keyof Datos, string>> = {}
  if (d.nombre.trim().length < 3) e.nombre = 'Escribí tu nombre y apellido.'
  if (d.telefono.replace(/\D/g, '').length < 8) e.telefono = 'Escribí un celular con código de área.'
  if (d.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) e.email = 'Revisá el email: le falta algo.'
  if (tipo === 'bloque') {
    if (d.agasajado.trim().length < 2) e.agasajado = 'Falta completar esto.'
    const n = Number(d.invitados || 0)
    if (n < 1) e.invitados = 'Decinos cuántos invitados vienen.'
    else if (hasta && n > hasta) e.invitados = `Ese paquete es hasta ${hasta} invitados.`
  }
  if (tipo === 'estadia' && maxHuespedes && Number(d.huespedes) > maxHuespedes) e.huespedes = `Entran hasta ${maxHuespedes}.`
  return e
}

// ─── Confirmación ────────────────────────────────────────────────────────────

function Confirmacion({ negocio, reserva: r, datos }: { negocio: NegocioAlquiler; reserva: ReservaT; datos: Datos }) {
  const { ruta } = useSitio()
  const tipo = negocio.tipo
  const palabras = palabrasDe(negocio)
  const codigo = codigoDe(r)
  const unidad = tipo === 'cancha' ? negocio.unidades.find(u => u.id === r.unidadId) : tipo === 'estadia' ? negocio.propiedades.find(p => p.id === r.unidadId) : salonDe(negocio, r.unidadId)
  const cuando = r.entrada && r.salida ? `${rangoTxt(r.entrada, r.salida)} · ${duracionEstadiaTxt(r)}` : r.fecha && r.inicio !== undefined && r.fin !== undefined ? `${fechaLarga(r.fecha)} · ${hhmm(r.inicio)} a ${hhmm(r.fin)}` : ''
  const calendario = () => {
    const titulo = `${unidad?.nombre ?? negocio.nombre} · ${negocio.nombre}`
    const ev = r.entrada && r.salida ? { uid: `${r.id}@orbita`, titulo, fecha: r.entrada, hasta: r.salida, lugar: `${negocio.direccion}, ${negocio.ciudad}` }
      : { uid: `${r.id}@orbita`, titulo, inicio: { fecha: r.fecha ?? HOY, minuto: r.inicio ?? 0 }, fin: { fecha: r.fecha ?? HOY, minuto: r.fin ?? 0 }, lugar: `${negocio.direccion}, ${negocio.ciudad}` }
    descargarICS(generarICS([ev], { nombre: negocio.nombre }), `reserva-${codigo}`)
  }
  const wa = `https://wa.me/?text=${encodeURIComponent(`Reservé en ${negocio.nombre}: ${unidad?.nombre ?? ''} ${cuando}. Código ${codigo}.`)}`
  return (
    <Sitio negocio={negocio} pagina="reserva">
      <style>{CSS_RESERVA}</style>
      <div className="als-cont" style={{ maxWidth: 640, paddingTop: 32 }}>
        <div className="rv-card rv-card--pad rv-entra" style={{ textAlign: 'center', padding: 28 }}>
          <span className="alr-ok" aria-hidden><Check size={26} strokeWidth={3} /></span>
          <h1 className="rv-h1" style={{ marginTop: 14 }}>{r.sena ? `Seña recibida: tu ${r.meses ? 'alquiler está confirmado' : 'reserva está confirmada'}` : `Tu ${r.meses ? 'alquiler está confirmado' : 'reserva está confirmada'}`}</h1>
          <p className="rv-bajada" style={{ margin: '10px auto 0' }}>Te mandamos la confirmación por WhatsApp{datos.email ? ' y por email' : ''}. Guardá el código por si tenés que cambiar algo.</p>
          <div className="alr-codigo"><span className="rv-rotulo">Código</span><b className="rv-num">{codigo}</b></div>
          <dl className="alr-ticket" style={{ textAlign: 'left', marginTop: 20 }}>
            <div><dt>{capital(palabras.unidad)}</dt><dd>{unidad?.nombre ?? negocio.nombre}</dd></div>
            <div><dt>Cuándo</dt><dd>{cuando}</dd></div>
            {r.evento && <div><dt>Evento</dt><dd>{r.evento.agasajado}{r.evento.edad ? ` · ${r.evento.edad} años` : ''} · {cuenta(r.evento.invitados, 'invitado', 'invitados')}</dd></div>}
            {r.huespedes && <div><dt>{r.meses ? 'Personas' : 'Huéspedes'}</dt><dd>{r.huespedes}</dd></div>}
            <div><dt>Total</dt><dd className="rv-num">{pesos(r.total)}</dd></div>
            {r.sena > 0 && <div><dt>Pagado ahora</dt><dd className="rv-num">{pesos(r.sena)} · queda {pesos(r.total - r.sena)} {r.meses ? 'mes a mes' : 'en el lugar'}</dd></div>}
            {r.deposito ? <div><dt>Depósito</dt><dd>{pesos(r.deposito)} de garantía, {r.meses ? 'se entrega al entrar y se devuelve al salir' : 'se entrega el día del evento y se devuelve al terminar'}.</dd></div> : null}
            <div><dt>Dónde</dt><dd>{negocio.direccion}, {negocio.ciudad}</dd></div>
          </dl>
          <div className="rv-fila" style={{ justifyContent: 'center', marginTop: 20 }}>
            <button type="button" className="rv-btn" onClick={calendario}><CalendarPlus size={16} aria-hidden /> Agregar al calendario</button>
            <a className="rv-btn" href={wa} target="_blank" rel="noreferrer"><MessageCircle size={16} aria-hidden /> Compartir</a>
            <Link href={ruta('mis-reservas', tipo)} className="rv-btn rv-btn--primario"><Users size={16} aria-hidden /> Ver mis reservas</Link>
          </div>
        </div>
        <p className="rv-ayuda" style={{ textAlign: 'center', marginTop: 14 }}>Es una demo: no se cobró nada ni se mandó ningún mensaje. {fechaCorta(HOY)}.</p>
      </div>
    </Sitio>
  )
}

/**
 * La confirmación en el sitio de un negocio real. Lo primero que se lee es en
 * qué quedó (pendiente de la seña o confirmada) y qué falta hacer; después el
 * código y el detalle. El enlace personal es la única llave de la reserva.
 */
function ConfirmacionReal({ negocio, hecha, datos }: { negocio: NegocioAlquiler; hecha: ReservaHecha; datos: Datos }) {
  const r = hecha.reserva
  const propiedad = negocio.propiedades.find(p => p.id === r.unidadId)
  // Un turno de cancha (día y horario) o una estadía (entrada y salida).
  const turno = !r.entrada && r.fecha !== undefined && r.inicio !== undefined && r.fin !== undefined ? { fecha: r.fecha, inicio: r.inicio, fin: r.fin } : null
  const unidad = turno ? negocio.unidades.find(u => u.id === r.unidadId) : undefined
  const que = propiedad?.nombre ?? unidad?.nombre
  const extrasElegidos = turno ? negocio.extras.filter(e => r.extras.includes(e.id)).map(e => e.nombre) : []
  const cuando = turno ? `${fechaLarga(turno.fecha)} · ${hhmm(turno.inicio)} a ${hhmm(turno.fin)}` : r.entrada && r.salida ? `${rangoTxt(r.entrada, r.salida)} · ${nochesTxt(nochesEntre(r.entrada, r.salida))}` : ''
  const tomado = turno ? 'El horario queda tomado' : 'Las fechas quedan tomadas'
  const donde = [propiedad?.direccion || negocio.direccion, propiedad?.ciudad || negocio.ciudad].filter(Boolean).join(', ')
  const conSena = hecha.pendiente && r.sena > 0
  // Con Mercado Pago la seña se ofrece también si la reserva ya quedó confirmada.
  const online = negocio.pagos.mpConectado && r.sena > 0
  const alias = negocio.pagos.alias
  const wa = linkWhatsApp(negocio.telefono, `Hola, hice la reserva ${hecha.codigo} en ${negocio.nombre}: ${que ?? ''}, ${cuando}.${conSena ? ` Quiero pagar la seña de ${pesos(r.sena)}.` : ''}`)
  const calendario = () => {
    const comun = { uid: `${r.id}@orbita`, titulo: `${que ?? negocio.nombre} · ${negocio.nombre}`, lugar: donde }
    if (turno) descargarICS(generarICS([{ ...comun, inicio: { fecha: turno.fecha, minuto: turno.inicio }, fin: { fecha: turno.fecha, minuto: turno.fin } }], { nombre: negocio.nombre }), `reserva-${hecha.codigo}`)
    else if (r.entrada && r.salida) descargarICS(generarICS([{ ...comun, fecha: r.entrada, hasta: r.salida }], { nombre: negocio.nombre }), `reserva-${hecha.codigo}`)
  }
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => { titulo.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }) }, [])
  return (
    <Sitio negocio={negocio} pagina="reserva">
      <style>{CSS_RESERVA}</style>
      <div className="als-cont" style={{ maxWidth: 640, paddingTop: 32 }}>
        <div className="rv-card rv-card--pad rv-entra" style={{ textAlign: 'center', padding: 28 }}>
          <span className="alr-ok" data-pendiente={hecha.pendiente || undefined} aria-hidden>{hecha.pendiente ? <Clock size={26} strokeWidth={2.5} /> : <Check size={26} strokeWidth={3} />}</span>
          <h1 ref={titulo} tabIndex={-1} className="rv-h1" style={{ marginTop: 14, outline: 'none' }}>{hecha.pendiente ? 'Recibimos tu pedido de reserva' : 'Tu reserva está confirmada'}</h1>
          <p className="rv-bajada" style={{ margin: '10px auto 0' }}>
            {hecha.pendiente
              ? (conSena ? `${tomado} a tu nombre. ${online ? `Pagá la seña de ${pesos(r.sena)} y queda confirmada.` : `${negocio.nombre} la confirma cuando reciba la seña de ${pesos(r.sena)}.`}` : `${tomado} a tu nombre. ${negocio.nombre} te la confirma a la brevedad.`)
              : `Te esperamos en ${negocio.nombre}.`}
            {' '}{datos.email.trim() ? 'Te mandamos un email con el enlace para verla o cancelarla.' : 'Guardá el enlace de abajo: es la forma de verla o cancelarla.'}
          </p>
          <div className="alr-codigo"><span className="rv-rotulo">Código</span><b className="rv-num">{hecha.codigo}</b></div>
          {online && <PagarSena slug={negocio.slug} token={hecha.token} monto={r.sena} className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho" />}
          {conSena && (
            <div className="alr-sena">
              <b>{online ? 'Si preferís transferir' : 'Cómo pagar la seña'}</b>
              {alias
                ? <p>Transferí <span className="rv-num">{pesos(r.sena)}</span> al alias <span className="rv-num">{alias}</span>{negocio.pagos.titular ? ` (${negocio.pagos.titular})` : ''}{wa ? ' y mandá el comprobante por WhatsApp.' : '.'}</p>
                : <p>{wa ? `Escribile a ${negocio.nombre} por WhatsApp y te pasa los datos para transferir.` : `${negocio.nombre} se va a comunicar con vos para coordinarla.`}</p>}
              {r.seLibera && <p>Te guardamos el lugar hasta el <b>{momentoTxt(r.seLibera)}</b>. Si no llega la seña, se libera.</p>}
              {wa && <a className={`rv-btn rv-btn--ancho${online ? '' : ' rv-btn--primario'}`} href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} aria-hidden /> Escribir por WhatsApp</a>}
            </div>
          )}
          <dl className="alr-ticket" style={{ textAlign: 'left', marginTop: 20 }}>
            <div><dt>{capital(palabrasDe(negocio).unidad)}</dt><dd>{que ?? negocio.nombre}</dd></div>
            <div><dt>Cuándo</dt><dd>{cuando}</dd></div>
            {!turno && <div><dt>Huéspedes</dt><dd>{datos.huespedes}</dd></div>}
            {extrasElegidos.length > 0 && <div><dt>Extras</dt><dd>{extrasElegidos.join(', ')}</dd></div>}
            <div><dt>Total</dt><dd className="rv-num">{pesos(r.total)}</dd></div>
            {r.sena > 0 && <div><dt>Seña</dt><dd className="rv-num">{pesos(r.sena)}</dd></div>}
            {r.sena > 0 && <div><dt>El resto, en el lugar</dt><dd className="rv-num">{pesos(r.total - r.sena)}</dd></div>}
            {donde && <div><dt>Dónde</dt><dd>{donde}</dd></div>}
          </dl>
          <div className="rv-fila" style={{ justifyContent: 'center', marginTop: 20 }}>
            <Link href={rutaMiReserva(negocio.slug, hecha.token)} className={`rv-btn${online || (conSena && wa) ? '' : ' rv-btn--primario'}`}><Users size={16} aria-hidden /> Ver mi reserva</Link>
            <button type="button" className="rv-btn" onClick={calendario}><CalendarPlus size={16} aria-hidden /> Agregar al calendario</button>
          </div>
        </div>
      </div>
    </Sitio>
  )
}

export const CSS_RESERVA = `
  .alr { padding-top: 20px; }
  .alr-pasos { display: flex; gap: 4px; margin: 0 0 20px; padding: 0; list-style: none; overflow-x: auto; scrollbar-width: none; }
  .alr-pasos::-webkit-scrollbar { display: none; }
  .alr-pasos li { flex-shrink: 0; }
  .alr-pasos button { min-height: 36px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--color-border); background: transparent; color: var(--color-muted); font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
  .alr-pasos li[data-hecho='true'] button { color: var(--color-text); border-color: var(--color-primary); }
  .alr-pasos li[aria-current='step'] button { background: var(--color-primary); color: var(--color-on-primary); border-color: transparent; font-weight: 600; }
  .alr-pasos button:disabled { cursor: default; opacity: 0.6; }
  .alr-pasos button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .alr-grilla { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 32px; align-items: start; }
  .alr-lateral { position: sticky; top: calc(var(--rv-tope, 0px) + 80px); }
  .alr-dos { display: grid; grid-template-columns: minmax(0, 420px) minmax(0, 1fr); gap: 24px; align-items: start; }
  .alr-opciones { display: flex; flex-direction: column; gap: 10px; }
  /* Las canchas, los salones, las propiedades, los bloques, los paquetes y las franjas son radios nativos (rv-card--radio):
     el estado va en data-elegido y data-deshabilitado, y el anillo de foco lo pone el kit. Los extras siguen
     siendo botones (aria-pressed): se eligen de a varios. */
  .alr-op { position: relative; display: flex; align-items: center; gap: 14px; padding: 10px; border-radius: 14px; border: 1px solid var(--color-border); background: var(--color-bg); text-align: left; font: inherit; color: inherit; cursor: pointer; width: 100%; }
  .alr-op img { width: 96px; height: 72px; border-radius: 10px; object-fit: cover; flex-shrink: 0; }
  .alr-op > span { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .alr-op b { font-size: 16px; color: var(--color-text); }
  .alr-op small { font-size: 13px; color: var(--color-muted); }
  .alr-op[data-elegido='true'] { border-color: var(--color-primary); box-shadow: 0 0 0 1px var(--color-primary); }
  .alr-tilde { color: var(--color-primary); flex-shrink: 0; margin-right: 6px; }
  .alr-bloques { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
  .alr-bloque { display: flex; flex-direction: column; align-items: center; gap: 4px; min-height: 76px; padding: 12px; border-radius: 12px; border: 1px solid var(--color-border); background: var(--color-bg); font: inherit; color: inherit; cursor: pointer; text-align: center; }
  .alr-bloque b { font-size: 14px; color: var(--color-text); }
  .alr-bloque small { font-size: 12px; color: var(--color-muted); line-height: 1.4; }
  .alr-bloque[data-deshabilitado='true'] { opacity: 0.5; cursor: not-allowed; }
  .alr-bloque[data-elegido='true'], .alr-bloque[aria-pressed='true'] { border-color: var(--color-primary); box-shadow: 0 0 0 1px var(--color-primary); background: var(--color-primary-bg); }
  .alr-bloque:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .alr-ticket { margin: 0; display: flex; flex-direction: column; gap: 8px; }
  .alr-ticket > div { display: flex; justify-content: space-between; gap: 12px; font-size: 13.5px; }
  /* El rótulo se puede partir ("1 noche (temporada alta, fin de semana) × $112.700"); el monto, nunca. */
  .alr-ticket dt { color: var(--color-muted); flex: 0 1 auto; }
  .alr-ticket dd { margin: 0; text-align: right; color: var(--color-text); font-weight: 500; min-width: 0; }
  .alr-lateral .alr-ticket dd.rv-num { flex-shrink: 0; white-space: nowrap; }
  .alr-ticket i { font-style: normal; color: var(--color-muted); font-weight: 400; }
  /* La hora elegida (data-elegido: la franja es un radio nativo) y, con dos o tres turnos seguidos, las que quedan adentro. */
  .alr .rv-franja[data-elegido='true'] { background: var(--color-primary); color: var(--color-on-primary); border-color: transparent; }
  .alr .rv-franja[data-elegido='true'] small { color: inherit; opacity: 0.85; }
  /* Una hora tomada: sin fondo y con borde punteado. Con el fondo del tema (verde claro en canchas) parecía libre. */
  .alr .rv-franja[data-deshabilitado='true'] { background: transparent; border-style: dashed; color: var(--color-subtle); }
  .alr .rv-franja[data-en-rango='true'] { background: var(--color-primary-bg); border-color: var(--color-primary); color: var(--chip-primary-fg); }
  .alr .rv-franja[data-en-rango='true'] small { color: inherit; }
  .alr-total { display: flex; justify-content: space-between; gap: 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--color-border); font-size: 15px; font-weight: 700; color: var(--color-text); }
  .alr-ok { width: 56px; height: 56px; border-radius: 50%; display: inline-grid; place-items: center; background: var(--color-primary); color: var(--color-on-primary); }
  .alr-codigo { display: inline-flex; flex-direction: column; gap: 2px; margin-top: 18px; padding: 10px 18px; border-radius: 12px; background: var(--color-surface); }
  .alr-codigo b { font-size: 22px; letter-spacing: 0.12em; color: var(--color-text); }
  /* Pendiente de la seña: el reloj, en el tono de aviso (no es un error ni está listo). */
  .alr-ok[data-pendiente='true'] { background: var(--color-warning-bg); color: var(--chip-warning-fg); }
  .alr-sena { margin-top: 18px; padding: 16px; border-radius: 12px; border: 1px solid var(--color-border); background: var(--color-surface); text-align: left; display: flex; flex-direction: column; gap: 10px; }
  .alr-sena b { font-size: 15px; color: var(--color-text); }
  .alr-sena p { margin: 0; font-size: 14px; line-height: 1.55; color: var(--color-body); }
  @media (max-width: 960px) { .alr-dos { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 860px) {
    .alr-grilla { grid-template-columns: minmax(0, 1fr); gap: 20px; }
    .alr-lateral { position: static; }
  }
  /* El botón del resumen se va recién cuando aparece la barra fija del pie (768): entre 769 y 860 no había ninguno.
     Con él se va el "Elegí … para seguir" de abajo, que la barra ya dice. */
  @media (max-width: 768px) { .alr-lateral .rv-btn, .alr-falta { display: none; } .alr-pasos button { min-height: 44px; } }
  @media (max-width: 480px) {
    .alr-op img { width: 76px; height: 60px; }
    .alr-bloques { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    /* Los paquetes traen lo que incluyen: en dos columnas de 170 px no se leían. */
    .alr-bloques--lista { grid-template-columns: minmax(0, 1fr); }
  }
`
