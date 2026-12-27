// Turnos fijos: el mismo día y hora todas las semanas (la banda fija, el
// horario fijo). Por día de la semana: quién, dónde, cuánto, qué fechas vienen
// y cuáles no se pudieron. Cada fecha es una reserva normal: se cobra y se
// cancela en su ficha; acá solo se saltea, se agrega o se termina la serie.
import { useState } from 'react'
import { CalendarCheck, CalendarX, Check, MessageCircle, Plus, Repeat, X } from 'lucide-react'
import { DIAS_SEMANA, diaSemana, duracionTxt, esISO, fechaCorta, hhmm, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos, precioTurnosSeguidos } from '@/lib/reservas/precio'
import { Campo, Chip, Encabezado, Modal, Nota, Seccion, Selector, Vacio } from '@/design-system/reservas/piezas'
import { AHORA, HOY, bloquesDe, capital, cuenta, laUnidad, pagadoDe, palabrasDe, unidadPorId, unidadesDe, type Cliente, type NegocioAlquiler, type Reserva } from '../../datos'
import { SEMANAS_DE_SERIE, deTipo, type DatosDe, type NuevaSerie, type Registro } from '../../datos/registros'
import { armarSerie } from '../../datos/series'
import { linkWhatsApp } from '../../datos/textos'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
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

const CHIP: Record<TurnoDeSerie['estado'], { tono: 'ok' | 'aviso' | 'gris' | 'primario'; label: string }> = {
  agendado: { tono: 'ok', label: 'Agendado' }, pagado: { tono: 'primario', label: 'Con pago' }, salteado: { tono: 'gris', label: 'Salteado' }, nose: { tono: 'aviso', label: 'No se pudo' }, sinreserva: { tono: 'gris', label: 'Sin reserva' },
}

function Serie({ serie, negocio: n, reservas, clientes, onCambiarReserva, onVerReserva, onTerminar }: Pick<PropsModulo, 'negocio' | 'reservas' | 'onCambiarReserva' | 'onVerReserva'> & { serie: Registro<'serie'>; clientes: Cliente[]; onTerminar: () => void }) {
  const s = serie.datos
  const [abierta, setAbierta] = useState(false)
  const [error, setError] = useState('')
  const [salteando, setSalteando] = useState('')
  const turnos = proximosDe(s, reservas, HOY, AHORA)
  const van = turnos.filter(t => t.estado === 'agendado' || t.estado === 'pagado')
  const fallan = turnos.filter(t => t.estado === 'nose')
  const precio = s.precio ?? van[0]?.reserva?.total ?? precioDeLista(n, { ...s, recursoId: serie.recursoId ?? '' })
  const telefono = s.telefono || clientes.find(c => c.nombre === s.clienteNombre)?.telefono || ''
  const wa = linkWhatsApp(telefono, `Hola ${s.clienteNombre}, te escribimos de ${n.nombre} por tu horario de los ${DIAS_SEMANA[s.dia].toLowerCase()} a las ${hhmm(s.inicio)}.`)
  const saltear = async (t: TurnoDeSerie) => {
    if (!t.reserva || salteando) return
    setError(''); setSalteando(t.fecha)
    const motivo = await onCambiarReserva(t.reserva.id, { estado: 'cancelada' }, `${capital(fechaCorta(t.fecha))} salteado. El lugar quedó libre.`)
    setSalteando('')
    if (motivo !== null) setError(motivo)
  }
  return (
    <div style={{ padding: '14px 0' }}>
      <div className="rv-entre" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <h3 className="rv-h3" style={{ overflowWrap: 'anywhere' }}>{s.clienteNombre}</h3>
          <span className="rv-item-sub">{hhmm(s.inicio)} a {hhmm(s.fin)} · {unidadPorId(n, serie.recursoId ?? '')?.nombre ?? 'Ya no está cargada'} · <span className="rv-num">{pesos(precio)}</span> {s.precio ? '(acordado)' : ''}{s.hasta ? ` · hasta el ${fechaCorta(s.hasta)}` : ''}</span>
          <span className="rv-item-sub">{van.length ? `Próximas: ${van.slice(0, 3).map(t => fechaCorta(t.fecha)).join(', ')}` : 'Sin fechas agendadas por delante.'}</span>
          {fallan.map(t => <span key={t.fecha} className="rv-item-sub" style={{ color: 'var(--chip-warning-fg)' }}>{capital(fechaCorta(t.fecha))}: no se pudo. {t.motivo}</span>)}
        </div>
        <div className="rv-fila" style={{ gap: 8 }}>
          {wa && <a className="rv-btn rv-btn--sm" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${s.clienteNombre} por WhatsApp`}><MessageCircle size={15} aria-hidden /> WhatsApp</a>}
          {turnos.length > 0 && <button type="button" className="rv-btn rv-btn--sm" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}><CalendarCheck size={15} aria-hidden /> {abierta ? 'Cerrar fechas' : 'Ver fechas'}</button>}
          <button type="button" className="rv-btn rv-btn--sm rv-btn--peligro" onClick={onTerminar} aria-label={`Terminar el horario de ${s.clienteNombre}`}><X size={15} aria-hidden /> Terminar</button>
        </div>
      </div>
      {error && <p className="rv-error" role="alert" style={{ margin: '8px 0 0' }}>{error}</p>}
      {abierta && (
        <ul className="rv-lista" style={{ listStyle: 'none', margin: '10px 0 0', padding: 0 }} aria-label={`Fechas de ${s.clienteNombre}`}>
          {turnos.map(t => (
            <li key={t.fecha} className="rv-item" style={{ flexWrap: 'wrap', padding: '8px 0' }}>
              <span style={{ flex: '1 1 150px', minWidth: 0 }} className="rv-fila"><b>{capital(fechaCorta(t.fecha))}</b> <Chip tono={CHIP[t.estado].tono}>{CHIP[t.estado].label}</Chip></span>
              {t.motivo && <span className="rv-ayuda">{t.motivo}</span>}
              {t.estado === 'sinreserva' && <span className="rv-ayuda">No está en la agenda.</span>}
              {t.estado === 'pagado' && <span className="rv-ayuda">Para saltearla, cancelala desde su reserva.</span>}
              {t.reserva && t.estado !== 'salteado' && <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerReserva(t.reserva!.id)} aria-label={`Ver la reserva del ${fechaCorta(t.fecha)}`}>Ver reserva</button>}
              {t.estado === 'agendado' && (salteando === t.fecha
                ? <span className="rv-ayuda" role="status">Guardando…</span>
                : <BotonConfirmar pregunta="¿Esta fecha no va?" si="Sí, saltear" onConfirmar={() => void saltear(t)}><CalendarX size={15} aria-hidden /> Saltear<span className="rv-sr"> el {fechaCorta(t.fecha)}</span></BotonConfirmar>)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Fijos({ negocio, reservas, clientes, real, modulo, registros, crearSerie, terminarSerie, onCambiarReserva, onVerReserva }: PropsModulo) {
  const [agregando, setAgregando] = useState(false)
  const [terminando, setTerminando] = useState<string | null>(null)
  const palabras = palabrasDe(negocio)
  const series = deTipo(registros, 'serie').filter(s => s.estado === 'activa')
  const aTerminar = series.find(s => s.id === terminando)
  const hayUnidades = unidadesDe(negocio).length > 0
  const agregar = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setAgregando(true)}><Plus size={16} aria-hidden /> Agregar</button>
  return (
    <div className="rv-pagina">
      <Encabezado titulo={modulo.label} bajada={modulo.para} acciones={hayUnidades && series.length > 0 ? agregar : undefined} />
      {!hayUnidades ? <Vacio titulo={`Primero cargá ${palabras.genero === 'm' ? 'un' : 'una'} ${palabras.unidad}`} texto="Después vas a poder agendar horarios que se repiten." />
        : series.length === 0 ? <Vacio titulo="Todavía no hay nadie con horario fijo" texto={`Elegí quién, ${laUnidad(palabras)}, el día y la hora. Se agendan las próximas ${SEMANAS_DE_SERIE} semanas.`} accion={agregar} />
          : (
            <div className="rv-pila">
              {DIAS_SEMANA.map((d, i) => {
                const suyas = series.filter(s => s.datos.dia === i).sort((a, b) => a.datos.inicio - b.datos.inicio)
                return suyas.length > 0 && (
                  <Seccion key={d} titulo={d} acciones={<Chip tono="gris"><Repeat size={12} aria-hidden /> {suyas.length}<span className="rv-sr"> con horario fijo</span></Chip>}>
                    <div className="rv-lista">
                      {suyas.map(s => <Serie key={s.id} serie={s} negocio={negocio} reservas={reservas} clientes={clientes} onCambiarReserva={onCambiarReserva} onVerReserva={onVerReserva} onTerminar={() => setTerminando(s.id)} />)}
                    </div>
                  </Seccion>
                )
              })}
            </div>
          )}
      {agregando && <Alta negocio={negocio} reservas={reservas} clientes={clientes} modulo={modulo} real={real} crearSerie={crearSerie} onCerrar={() => setAgregando(false)} />}
      {aTerminar && <Terminar serie={aTerminar} turnos={proximosDe(aTerminar.datos, reservas, HOY, AHORA)} onTerminar={() => terminarSerie(aTerminar)} onCerrar={() => setTerminando(null)} />}
    </div>
  )
}
