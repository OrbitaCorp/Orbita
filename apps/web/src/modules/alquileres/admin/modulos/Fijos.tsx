// Turnos fijos: el mismo día y hora todas las semanas (la banda fija, el
// horario fijo). Cada uno con sus ocho semanas como hojas de almanaque: cuáles
// van, cuáles pagó, cuál no viene y cuál no se pudo. Cada fecha es una reserva normal: se cobra y se
// cancela en su ficha; acá solo se saltea, se agrega o se termina la serie.
import { useContext, useState } from 'react'
import { CalendarCheck, CalendarX, Check, Megaphone, MessageCircle, Plus, TriangleAlert } from 'lucide-react'
import { DIAS_SEMANA, diaSemana, duracionTxt, esISO, fechaCorta, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos, precioTurnosSeguidos } from '@/lib/reservas/precio'
import { Campo, Modal, Nota, Selector, Vacio } from '@/design-system/reservas/piezas'
import { AHORA, HOY, bloquesDe, capital, cuenta, laUnidad, pagadoDe, palabrasDe, unidadPorId, unidadesDe, type Cliente, type NegocioAlquiler, type Reserva } from '../../datos'
import { SEMANAS_DE_SERIE, deTipo, type DatosDe, type NuevaSerie, type Registro } from '../../datos/registros'
import { armarSerie } from '../../datos/series'
import { linkWhatsApp } from '../../datos/textos'
import { CampoNumero } from '../configuracion/comun'
import { Pregunta } from '../facil'
import { NuevaCancha } from '../NuevaCancha'
import { CSS_RESUMEN, Titular } from '../resumen'
import { AccesosDeReserva } from './accesos'
import type { PropsModulo } from './comunes'

export interface TurnoDeSerie {
  fecha: ISO
  /** agendado: se puede saltear · pagado: tiene algún pago, se ve en su ficha · salteado: su reserva está cancelada · nose: no se pudo crear · sinreserva: no está en la agenda. */
  estado: 'agendado' | 'pagado' | 'salteado' | 'nose' | 'sinreserva'
  reserva?: Reserva
  motivo?: string
}

/** Las fechas que le quedan a una serie, con lo que pasó con la reserva de cada una. La de hoy ya empezada no se muestra. */
export function proximosDe(s: Pick<DatosDe['serie'], 'inicio' | 'turnos'>, reservas: Reserva[], hoy: ISO, ahora: number): TurnoDeSerie[] {
  return s.turnos.filter(t => t.fecha > hoy || (t.fecha === hoy && s.inicio > ahora)).sort((a, b) => a.fecha.localeCompare(b.fecha)).map(t => {
    const reserva = t.reservaId ? reservas.find(r => r.id === t.reservaId) : undefined
    if (t.motivo) return { fecha: t.fecha, estado: 'nose', motivo: t.motivo }
    if (!reserva) return { fecha: t.fecha, estado: 'sinreserva' }
    return { fecha: t.fecha, reserva, estado: reserva.estado === 'cancelada' ? 'salteado' : pagadoDe(reserva) > 0 || reserva.estado === 'completada' ? 'pagado' : 'agendado' }
  })
}

/** Qué pasa al terminar: las de mañana en adelante sin pagar se cancelan; la de hoy y las que tienen un pago quedan. */
export function alTerminar(turnos: TurnoDeSerie[], hoy: ISO) {
  const vivos = turnos.filter(t => t.estado === 'agendado' || t.estado === 'pagado')
  const cancela = vivos.filter(t => t.estado === 'agendado' && t.fecha > hoy).length
  return { cancela, quedan: vivos.length - cancela }
}

/** Los horarios en que puede empezar y cuánto dura un turno: los del negocio o, en un salón, sus bloques. */
export function horariosPara(n: NegocioAlquiler, unidadId: string): { inicio: number; fin: number }[] {
  if (n.tipo === 'bloque') return bloquesDe(n, n.salones.find(s => s.id === unidadId)).map(b => ({ inicio: b.inicio, fin: b.fin }))
  const out: { inicio: number; fin: number }[] = []
  for (let m = n.apertura.desde; m + n.duracionMin <= n.apertura.hasta; m += Math.max(5, n.pasoMin)) out.push({ inicio: m, fin: m + n.duracionMin })
  return out
}

/** Lo que saldría cada turno con los precios del negocio. En un salón no hay precio por hora: 0. */
export function precioDeLista(n: NegocioAlquiler, s: Pick<NuevaSerie, 'recursoId' | 'dia' | 'inicio' | 'fin'>): number {
  const u = n.unidades.find(x => x.id === s.recursoId)
  return u ? precioTurnosSeguidos(u.tarifaHora, n.duracionMin, (s.fin - s.inicio) / n.duracionMin, s.dia, s.inicio, n.reglasPrecio).final : 0
}

/** Por qué todavía no se puede crear, o null. Lo mismo que se ve en la vista previa: horario de apertura y fechas. */
export function motivoDeSerie(n: NegocioAlquiler, reservas: Reserva[], s: NuevaSerie, hoy: ISO): string | null {
  const p = palabrasDe(n)
  if (!s.clienteNombre.trim()) return 'Elegí quién es o escribí su nombre.'
  if (!unidadPorId(n, s.recursoId)) return `Elegí ${laUnidad(p)}.`
  if (!n.apertura.dias.includes(s.dia)) return `Los ${DIAS_SEMANA[s.dia].toLowerCase()} no abrís.`
  if (s.fin <= s.inicio) return 'Elegí a qué hora empieza.'
  if (s.inicio < n.apertura.desde || s.fin > n.apertura.hasta) return `Termina a las ${hhmm(s.fin)} y ese día abrís de ${hhmm(n.apertura.desde)} a ${hhmm(n.apertura.hasta)}.`
  if (!esISO(s.desde)) return 'Elegí desde qué día.'
  if (s.desde < hoy) return 'No puede empezar un día que ya pasó.'
  if (s.hasta && s.hasta < s.desde) return 'La última fecha es anterior a la primera.'
  if (n.tipo === 'bloque' && !s.precio) return 'Escribí cuánto sale cada vez.'
  const { turnos } = armarSerie(n, reservas, s, '', hoy, 'previa')
  if (!turnos.length) return `Entre esas fechas no cae ningún ${DIAS_SEMANA[s.dia].toLowerCase()}.`
  if (turnos.every(t => t.motivo)) return 'Ese horario no está libre en ninguna de las próximas semanas.'
  return null
}

/** Si hoy es ese día pero la hora ya pasó, la primera es la semana que viene. */
export const desdeQueSirve = (desde: ISO, dia: number, inicio: number, hoy: ISO, ahora: number): ISO =>
  desde === hoy && diaSemana(hoy) === dia && inicio <= ahora ? sumarDias(hoy, 1) : desde

function Alta({ negocio: n, reservas, clientes, modulo, real, crearSerie, onCerrar }: Pick<PropsModulo, 'negocio' | 'reservas' | 'clientes' | 'modulo' | 'real' | 'crearSerie'> & { onCerrar: () => void }) {
  const palabras = palabrasDe(n)
  const unidades = unidadesDe(n)
  const dias = [...n.apertura.dias].sort((a, b) => a - b)
  const [clienteId, setClienteId] = useState('')
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [recursoId, setRecursoId] = useState(unidades[0]?.id ?? '')
  const [dia, setDia] = useState(dias.includes(diaSemana(HOY)) ? diaSemana(HOY) : dias[0] ?? 0)
  const [inicio, setInicio] = useState(-1)
  const [cuantos, setCuantos] = useState(1)
  const [desde, setDesde] = useState<ISO>(HOY)
  const [hasta, setHasta] = useState('')
  const [precio, setPrecio] = useState(0)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cliente = clientes.find(c => c.id === clienteId)
  const horarios = horariosPara(n, recursoId)
  const horario = horarios.find(h => h.inicio === inicio)
  // Un fijo puede durar más que lo que el sitio deja reservar suelto (medio día en un consultorio): hasta lo que está abierto, 12 turnos como mucho.
  const topeDeTurnos = Math.min(12, Math.max(1, Math.floor((n.apertura.hasta - n.apertura.desde) / n.duracionMin)))
  const serie: NuevaSerie = {
    recursoId, dia, clienteNombre: (cliente?.nombre ?? nombre).trim(), telefono: (cliente?.telefono ?? telefono).trim(),
    inicio, fin: horario ? horario.fin + (cuantos - 1) * n.duracionMin : inicio,
    desde: desdeQueSirve(desde, dia, inicio, HOY, AHORA), ...(hasta ? { hasta } : {}), ...(precio > 0 ? { precio } : {}),
  }
  const faltaTelefono = !cliente && !linkWhatsApp(telefono)
  // Con quien falte elegir no se tapa la vista previa de las fechas: son dos cosas distintas.
  const motivoFechas = horario ? motivoDeSerie(n, reservas, { ...serie, clienteNombre: 'x' }, HOY) : null
  const previa = horario && !motivoFechas ? armarSerie(n, reservas, serie, '', HOY, 'previa').turnos : []
  const chocan = previa.filter(t => t.motivo)
  const lista = horario ? precioDeLista(n, serie) : 0

  const guardar = async () => {
    const motivo = motivoDeSerie(n, reservas, serie, HOY) ?? (faltaTelefono ? 'Escribí su teléfono con la característica.' : null)
    if (motivo) { setError(motivo); return }
    setError(''); setGuardando(true)
    const rechazo = await crearSerie(serie)
    if (rechazo === null) { onCerrar(); return }
    setGuardando(false); setError(rechazo)
  }
  return (
    <Modal titulo={`Agregar en ${modulo.label}`} bajada={`Se agendan las próximas ${SEMANAS_DE_SERIE} semanas${real ? ' y se van sumando solas' : ''}.`} ancho={560} onCerrar={onCerrar} onEnviar={() => { if (!guardando) void guardar() }} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <button type="button" className="rv-btn" onClick={onCerrar} disabled={guardando}>Volver</button>
      <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando} aria-busy={guardando}><Check size={15} aria-hidden /> {guardando ? 'Guardando…' : 'Agendar'}</button>
    </>}>
      <div className="rv-pila">
        <Selector label={`¿Quién es? (${palabras.cliente})`} valor={clienteId} onChange={setClienteId} opciones={[{ id: '', label: 'Alguien nuevo' }, ...[...clientes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(c => ({ id: c.id, label: c.telefono ? `${c.nombre} · ${c.telefono}` : c.nombre }))]} />
        {!cliente && (
          <div className="rv-dos">
            <Campo label="Nombre" value={nombre} onChange={setNombre} maxLength={80} placeholder="La persona o el grupo" />
            <Campo label="Teléfono" type="tel" inputMode="tel" value={telefono} onChange={setTelefono} maxLength={30} placeholder="3757 55-0000" />
          </div>
        )}
        <div className="rv-dos">
          <Selector label={capital(palabras.unidad)} valor={recursoId} onChange={v => { setRecursoId(v); if (n.tipo === 'bloque') setInicio(-1) }} opciones={unidades.map(u => ({ id: u.id, label: u.nombre }))} />
          <Selector label="Día" valor={dia} onChange={setDia} opciones={dias.map(d => ({ id: d, label: DIAS_SEMANA[d] }))} />
        </div>
        <div className="rv-dos">
          <Selector label="Empieza" valor={inicio} onChange={setInicio} opciones={[{ id: -1, label: 'Elegí la hora' }, ...horarios.map(h => ({ id: h.inicio, label: n.tipo === 'bloque' ? `${hhmm(h.inicio)} a ${hhmm(h.fin)}` : hhmm(h.inicio) }))]} />
          {n.tipo !== 'bloque' && <Selector label="Cuánto dura" valor={cuantos} onChange={setCuantos} opciones={Array.from({ length: topeDeTurnos }, (_, i) => ({ id: i + 1, label: `${duracionTxt((i + 1) * n.duracionMin)}${topeDeTurnos > 1 ? ` · ${cuenta(i + 1, 'turno', 'turnos')}` : ''}` }))} />}
        </div>
        <div className="rv-dos">
          <Campo label="Desde" type="date" value={desde} min={HOY} onChange={setDesde} />
          <Campo label="Hasta (opcional)" type="date" value={hasta} min={desde || HOY} onChange={setHasta} ayuda="Vacío: hasta que lo termines." />
        </div>
        <CampoNumero label={n.tipo === 'bloque' ? 'Precio de cada vez' : 'Precio acordado (opcional)'} plata valor={precio} onValor={setPrecio}
          ayuda={n.tipo === 'bloque' ? 'Lo que arreglaste por cada fecha.' : lista > 0 ? `Por cada fecha. En 0, el de tus precios: ${pesos(lista)}.` : 'Por cada fecha. En 0, el de tus precios.'} />
        {motivoFechas && <p className="rv-error" style={{ margin: 0 }}>{motivoFechas}</p>}
        {previa.length > 0 && (
          <Nota tono={chocan.length ? 'aviso' : 'info'}>
            <b>{cuenta(previa.length - chocan.length, 'fecha', 'fechas')}, la primera el {fechaCorta(previa.find(t => !t.motivo)!.fecha)}.</b>
            {chocan.length > 0 && <> No se {chocan.length === 1 ? 'puede' : 'pueden'}: {chocan.map(t => fechaCorta(t.fecha)).join(', ')} (ya está ocupado o bloqueado). El resto se agenda igual.</>}
          </Nota>
        )}
      </div>
    </Modal>
  )
}

function Terminar({ serie, turnos, onTerminar, onCerrar }: { serie: Registro<'serie'>; turnos: TurnoDeSerie[]; onTerminar: () => Promise<string | null>; onCerrar: () => void }) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const { cancela, quedan } = alTerminar(turnos, HOY)
  const terminar = async () => {
    setError(''); setGuardando(true)
    const motivo = await onTerminar()
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo={`¿Terminar el horario de ${serie.datos.clienteNombre}?`} ancho={460} onCerrar={onCerrar} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <button type="button" className="rv-btn" onClick={onCerrar} disabled={guardando}>No, volver</button>
      <button type="button" className="rv-btn rv-btn--peligro" onClick={() => void terminar()} disabled={guardando}>{guardando ? 'Guardando…' : 'Sí, terminar'}</button>
    </>}>
      <p style={{ margin: 0 }}>{cancela > 0 ? `Se ${cancela === 1 ? 'cancela 1 fecha' : `cancelan ${cancela} fechas`} sin pagar, desde mañana, y ese lugar queda libre.` : 'No queda ninguna fecha sin pagar para cancelar.'} No se agenda ninguna más.</p>
      {quedan > 0 && <p style={{ margin: '10px 0 0' }}>{quedan === 1 ? 'Queda 1 fecha' : `Quedan ${quedan} fechas`} en la agenda (la de hoy o las que ya tienen un pago). Si tampoco {quedan === 1 ? 'va' : 'van'}, cancelá desde su reserva.</p>}
    </Modal>
  )
}

const CSS = `
  /* Un turno fijo: su día y hora en grande, y las ocho semanas que vienen como hojas de almanaque. */
  .fij { max-width: 760px; display: grid; gap: 12px; }
  .fij-turno { border-radius: 20px; background: var(--color-bg); padding: 16px; }
  .fij-cab { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 2px 14px; align-items: center; }
  .fij-cab > strong { grid-row: span 2; display: grid; justify-items: center; min-width: 84px; padding: 10px 8px; border-radius: 14px; background: #12275A; color: #FFFFFF; font-size: 24px; line-height: 1; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
  .fij-cab > strong small { font-size: 14px; font-weight: 600; letter-spacing: 0; margin-bottom: 5px; color: #D5E2FB; }
  .fij-cab > h2 { margin: 0; font-size: 20px; overflow-wrap: anywhere; } .fij-cab > span { font-size: 14.5px; line-height: 1.35; color: var(--color-body); }
  .fij-hojas { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 5px; margin: 14px 0 0; padding: 0; list-style: none; }
  .fij-hojas button { appearance: none; width: 100%; min-height: 58px; padding: 4px 0; border: 2px solid transparent; border-radius: 10px; background: #D3F5E3; color: #06301F; font: inherit; font-size: 12.5px; line-height: 1.15; cursor: pointer; }
  .fij-hojas b { display: block; font-size: 18px; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; } .fij-hojas svg { display: block; margin: 2px auto 0; }
  .fij-hojas button[data-estado='pagado'] { background: #15935D; color: #FFFFFF; }
  .fij-hojas button:is([data-estado='salteado'], [data-estado='sinreserva']) { background: transparent; border: 2px dashed var(--color-border-strong); color: var(--color-muted); } .fij-hojas button[data-estado='salteado'] b { text-decoration: line-through; }
  .fij-hojas button[data-estado='nose'] { background: #FFE3B8; color: #6B3A00; }
  .fij-hojas button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .fij-pie { display: flex; gap: 8px; margin-top: 14px; } .fij-pie .rv-btn { min-height: 46px; border-radius: 12px; } .fij-pie .rv-btn:last-child { margin-left: auto; color: var(--chip-error-fg); }
  .fij-claves { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0; font-size: 14px; color: var(--color-body); } .fij-claves span { display: inline-flex; align-items: center; gap: 6px; } .fij-claves i { width: 14px; height: 14px; border-radius: 4px; }
`
const LEYENDA: Record<TurnoDeSerie['estado'], string> = { agendado: 'agendado', pagado: 'con pago', salteado: 'no viene', nose: 'no se pudo', sinreserva: 'sin reserva' }

function Serie({ serie, negocio: n, reservas, clientes, onCambiarReserva, onVerReserva, onTerminar }: Pick<PropsModulo, 'negocio' | 'reservas' | 'onCambiarReserva' | 'onVerReserva'> & { serie: Registro<'serie'>; clientes: Cliente[]; onTerminar: () => void }) {
  const s = serie.datos
  const { onOfrecer } = useContext(AccesosDeReserva)
  const [elegida, setElegida] = useState<ISO | null>(null)
  const [libre, setLibre] = useState<string | null>(null)
  const [error, setError] = useState('')
  const turnos = proximosDe(s, reservas, HOY, AHORA)
  const van = turnos.filter(t => t.estado === 'agendado' || t.estado === 'pagado')
  const precio = precioDeSerie(n, serie, reservas)
  const telefono = s.telefono || clientes.find(c => c.nombre === s.clienteNombre)?.telefono || ''
  const wa = linkWhatsApp(telefono, `Hola ${s.clienteNombre}, te escribimos de ${n.nombre} por tu horario de los ${DIAS_SEMANA[s.dia].toLowerCase()} a las ${hhmm(s.inicio)}.`)
  const t = turnos.find(x => x.fecha === elegida)
  const saltear = async (x: TurnoDeSerie) => {
    setElegida(null); setError('')
    const motivo = await onCambiarReserva(x.reserva!.id, { estado: 'cancelada' }, `${capital(fechaCorta(x.fecha))}: no viene. El lugar quedó libre.`)
    if (motivo !== null) setError(motivo)
    else if (onOfrecer) setLibre(x.reserva!.id)
  }
  return (
    <article className="fij-turno">
      <div className="fij-cab"><strong><small>{DIAS_SEMANA[s.dia]}</small>{hhmm(s.inicio)}</strong><h2>{s.clienteNombre}</h2><span>{unidadPorId(n, serie.recursoId ?? '')?.nombre ?? 'Ya no está cargada'}, hasta las {hhmm(s.fin)}. {pesos(precio)}{s.precio ? ' acordado' : ''}{s.hasta ? `. Termina el ${fechaCorta(s.hasta)}` : ''}</span></div>
      {turnos.length > 0 ? <ul className="fij-hojas" aria-label={`Fechas de ${s.clienteNombre}`}>{turnos.map(x => {
        const [, dia, mes] = fechaCorta(x.fecha).split(' ')
        return <li key={x.fecha}><button type="button" data-estado={x.estado} onClick={() => setElegida(x.fecha)} aria-label={`${fechaCorta(x.fecha)}: ${LEYENDA[x.estado]}`}><b>{dia}</b>{mes}{x.estado === 'pagado' && <Check size={13} strokeWidth={3} aria-hidden />}{x.estado === 'nose' && <TriangleAlert size={13} aria-hidden />}</button></li>
      })}</ul> : <p style={{ margin: '12px 0 0', fontSize: 15 }}>Sin fechas agendadas por delante.</p>}
      {error && <p className="rv-error" role="alert" style={{ margin: '10px 0 0' }}>{error}</p>}
      <div className="fij-pie">
        {wa && <a className="rv-btn" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${s.clienteNombre} por WhatsApp`}><MessageCircle size={18} aria-hidden /> WhatsApp</a>}
        <button type="button" className="rv-btn" onClick={onTerminar} aria-label={`Terminar el horario de ${s.clienteNombre}`}>Terminar</button>
      </div>
      {t && <Pregunta titulo={capital(fechaCorta(t.fecha))} volver="Cerrar" onVolver={() => setElegida(null)}
        texto={t.estado === 'nose' ? `No se pudo agendar: ${t.motivo}` : t.estado === 'salteado' ? 'Ese día no viene. El lugar quedó libre.' : t.estado === 'sinreserva' ? 'No está en la agenda.' : `${s.clienteNombre}, ${hhmm(s.inicio)} a ${hhmm(s.fin)}.${t.estado === 'pagado' ? ' Ya tiene un pago: para sacarla, cancelala desde su reserva.' : ''}`}
        respuestas={[
          ...(t.estado === 'agendado' ? [{ label: 'Este día no viene', detalle: van.length > 1 ? 'Se cancela solo esta fecha. Las demás siguen.' : 'Se cancela esta fecha.', Icon: CalendarX, onElegir: () => void saltear(t) }] : []),
          ...(t.reserva && t.estado !== 'salteado' ? [{ label: 'Ver la reserva', detalle: 'Para cobrarla o cambiarla.', Icon: CalendarCheck, onElegir: () => onVerReserva(t.reserva!.id) }] : []),
          ...(t.estado === 'salteado' && t.reserva && onOfrecer ? [{ label: 'Ofrecer ese lugar a otros', Icon: Megaphone, onElegir: () => onOfrecer(t.reserva!.id) }] : []),
        ]} />}
      {libre && <Pregunta titulo="Quedó libre. ¿Se lo ofrecés a otros?" texto="Te armamos la lista de quiénes pueden querer ese horario, con el mensaje escrito." volver="Ahora no" onVolver={() => setLibre(null)} respuestas={[{ label: 'Sí, ver a quién', detalle: 'Con descuento, si querés.', Icon: Megaphone, onElegir: () => onOfrecer?.(libre) }]} />}
    </article>
  )
}

/** Lo que paga cada vez: lo acordado, lo que quedó en la próxima reserva o la lista de precios. */
function precioDeSerie(n: NegocioAlquiler, serie: Registro<'serie'>, reservas: Reserva[]): number {
  const s = serie.datos
  return s.precio ?? proximosDe(s, reservas, HOY, AHORA).find(t => t.reserva && t.estado !== 'salteado')?.reserva?.total ?? precioDeLista(n, { ...s, recursoId: serie.recursoId ?? '' })
}

export default function Fijos({ negocio, reservas, clientes, real, modulo, registros, crearSerie, terminarSerie, onCambiarReserva, onVerReserva, onReservar }: PropsModulo) {
  const [agregando, setAgregando] = useState(false)
  const [terminando, setTerminando] = useState<string | null>(null)
  const palabras = palabrasDe(negocio)
  const series = deTipo(registros, 'serie').filter(s => s.estado === 'activa').sort((a, b) => a.datos.dia - b.datos.dia || a.datos.inicio - b.datos.inicio)
  const aTerminar = series.find(s => s.id === terminando)
  const hayUnidades = unidadesDe(negocio).length > 0
  const porSemana = series.reduce((x, s) => x + precioDeSerie(negocio, s, reservas), 0)
  const agregar = <button type="button" className="rv-btn rv-btn--primario" style={{ minHeight: 52, fontSize: 16, borderRadius: 14 }} onClick={() => setAgregando(true)}><Plus size={18} aria-hidden /> Agregar uno</button>
  return (
    <div className="rv-pagina res"><style>{CSS_RESUMEN + CSS}</style>
      {!hayUnidades ? <><h1 className="res-titular">{modulo.label}</h1><Vacio titulo={`Primero cargá ${palabras.genero === 'm' ? 'un' : 'una'} ${palabras.unidad}`} texto="Después vas a poder agendar horarios que se repiten." /></>
        : series.length === 0 ? <><h1 className="res-titular">{modulo.label}</h1><Vacio titulo="Todavía no hay nadie con horario fijo" texto={`Elegí quién, ${laUnidad(palabras)}, el día y la hora. Se agendan las próximas ${SEMANAS_DE_SERIE} semanas.`} accion={agregar} /></>
          : <>
            <Titular bajada="Tocá una fecha si ese día no viene o para cobrarla."><span className="rv-sr">{modulo.label}: </span>{pesos(porSemana)} asegurados por semana</Titular>
            <div className="fij">
              {series.map(s => <Serie key={s.id} serie={s} negocio={negocio} reservas={reservas} clientes={clientes} onCambiarReserva={onCambiarReserva} onVerReserva={onVerReserva} onTerminar={() => setTerminando(s.id)} />)}
              <p className="fij-claves" aria-hidden><span><i style={{ background: '#D3F5E3' }} />Agendado</span><span><i style={{ background: '#15935D' }} />Pagó</span><span><i style={{ border: '2px dashed var(--color-border-strong)' }} />No viene</span><span><i style={{ background: '#FFE3B8' }} />No se pudo</span></p>
              {agregar}
            </div>
          </>}
      {/* En lo que va por hora, el mismo paso a paso que una reserva: ya viene en "todos los…". */}
      {agregando && (negocio.tipo === 'cancha' && onReservar
        ? <NuevaCancha negocio={negocio} reservas={reservas} clientes={clientes} pre={{ repite: true }} onReservar={onReservar} onCerrar={() => setAgregando(false)} />
        : <Alta negocio={negocio} reservas={reservas} clientes={clientes} modulo={modulo} real={real} crearSerie={crearSerie} onCerrar={() => setAgregando(false)} />)}
      {aTerminar && <Terminar serie={aTerminar} turnos={proximosDe(aTerminar.datos, reservas, HOY, AHORA)} onTerminar={() => terminarSerie(aTerminar)} onCerrar={() => setTerminando(null)} />}
    </div>
  )
}
