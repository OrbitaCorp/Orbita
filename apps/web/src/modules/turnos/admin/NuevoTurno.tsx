// "Nuevo turno": para quién, qué, con quién y cuándo, en un modal.
//
// El cliente se busca escribiendo: el nombre (sin que importen los acentos) o un
// pedazo del teléfono. Si no está, la misma lista ofrece agregarlo y el alta se
// hace ahí mismo, sin salir del turno: queda en la lista de clientes al agendar.
//
// A la vista va solo lo que hace falta para agendar: la nota se abre si la piden
// y, sin un día elegido, arranca en el primero que tiene lugar.
//
// El día se elige en una tira (los días que esa agenda no atiende van apagados)
// y los horarios que se ofrecen son los que de verdad están libres para esa
// persona o espacio, donde entra la duración del servicio, separados por la
// mañana y la tarde. Solo se ofrecen los servicios activos: uno pausado no se
// da ni desde acá. En la demo el turno queda en memoria.
//
// Quien vino sin turno se anota a la hora que fue: "Ya vino" pasa la tira a los
// últimos días y ofrece lo que quedó libre hasta ahora.
import { useRef, useState, type KeyboardEvent } from 'react'
import { CalendarPlus, CalendarX, Plus, Search, UserPlus, X } from 'lucide-react'
import { Avatar } from '@/design-system/components/Avatar'
import { duracionTxt, horaTxt, pesos, senaDe, senaRotulo, type Cliente, type Recurso, type RubroTurnos } from '@/modules/turnos/datos'
import type { Tramo } from '@/modules/turnos/horario'
import { Campo, Dos, Selector } from './configuracion/ui'
import { ErrorCampo, TiraDias, HorasLibres } from './piezasPanel'
import { Modal } from '@/design-system/reservas/piezas'
import { VerTutorial } from './TutorialTurnos'
import { fechaLarga, horariosLibres, libresPorTramo, loHace, sinAcentos, tieneTelefono, type NuevoTurnoPre, type ServicioPanel, type TurnoAgenda } from '../datos/agenda'
import { clientesTxt, taparTelefono } from '../datos/equipo'

const DIAS_A_LA_VISTA = 14
const MAX_RESULTADOS = 6
/** Hasta cuántos días para adelante se puede dar (la agenda trae dos meses) y cuántos para atrás anotar (los que deja la API). */
const DIAS_ADELANTE = 62
const DIAS_ATRAS = 6
/** Alguien que viene por primera vez. */
export interface ClienteNuevo { nombre: string; telefono: string; email?: string }
/** Al abrir la nota, el cursor ya está ahí. Fuera del componente: así corre una sola vez, al aparecer. */
const enfocarNota = (el: HTMLDivElement | null) => { el?.querySelector('textarea')?.focus() }

interface Props {
  rubro: RubroTurnos
  pre: NuevoTurnoPre
  clientes: Cliente[]
  /** Las agendas en las que quien mira puede dar turnos. */
  recursos: Recurso[]
  /** Los servicios activos (sin los pausados). */
  servicios: ServicioPanel[]
  turnosDelDia: (dia: number) => TurnoAgenda[]
  /** En qué tramos atiende una agenda un día (contado desde hoy). [] = ese día no atiende. */
  jornada: (recursoId: string, dia: number) => Tramo[]
  /** Quien mira puede ver los teléfonos. */
  verContacto: boolean
  onCerrar: () => void
  onCrear: (turno: Omit<TurnoAgenda, 'id'>, clienteNuevo?: ClienteNuevo) => void
}

const CSS = `
  .tu-nt-combo { position: relative; margin-bottom: 16px; }
  .tu-nt-lista { position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 5; max-height: 300px; overflow-y: auto; overscroll-behavior: contain; padding: 6px; border-radius: var(--rv-r); border: 1px solid var(--color-border-strong); background: var(--color-bg); box-shadow: 0 12px 36px rgba(0,0,0,0.18); }
  .tu-nt-op { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 50px; padding: 6px 10px; border: none; border-radius: var(--rv-r-sm); background: transparent; text-align: left; font: inherit; color: inherit; cursor: pointer; }
  .tu-nt-op[aria-selected='true'] { background: var(--color-primary-bg); }
  .tu-nt-op-visitas { flex: none; font-size: 12px; color: var(--color-muted); }
  /* Sobre primary-bg (la opción marcada) el gris no llega a AA. */
  .tu-nt-op[aria-selected='true'] small, .tu-nt-op[aria-selected='true'] .tu-nt-op-visitas { color: var(--color-body); }
  .tu-nt-op > span { flex: 1; min-width: 0; }
  .tu-nt-op b { display: block; font-size: 13.5px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-nt-op small { display: block; font-size: 12px; color: var(--color-muted); }
  .tu-nt-op-ico { width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center; color: var(--color-primary); background: var(--color-primary-bg); border: 1px dashed var(--color-primary); }
  .tu-nt-vacio { padding: 14px 10px 10px; font-size: 13px; color: var(--color-muted); }
  .tu-nt-elegido { display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 12px; margin-bottom: 16px; border-radius: var(--rv-r-sm); border: 1px solid var(--color-border); background: var(--color-surface); }
  .tu-nt-elegido > div { flex: 1; min-width: 0; }
  .tu-nt-nuevo-cab { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
  .tu-nt-resumen { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  .tu-nt-quien { display: flex; flex-wrap: wrap; gap: 6px; }
  .tu-nt-quien > button > i { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  @media (max-width: 768px) { .tu-nt-op { min-height: 56px; } }
`

export default function NuevoTurno({ rubro, pre, clientes, recursos: agendas, servicios: todos, turnosDelDia, jornada, verContacto, onCerrar, onCrear }: Props) {
  // Un servicio que no hace ninguna de las agendas en las que se puede dar turnos no se ofrece.
  const servicios = todos.filter(s => agendas.some(r => loHace(s, r.id)))
  const [clienteId, setClienteId] = useState<string | null>(pre.clienteId ?? null)
  const [q, setQ] = useState('')
  const [lista, setLista] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [nuevo, setNuevo] = useState<ClienteNuevo | null>(pre.clienteId ? null : pre.nuevo ?? null)
  // Si se llega con la hora ya elegida (un hueco del Resumen, un toque en la agenda), arranca con
  // el primer servicio que entra ahí: con el primero de la lista a secas, en un hueco de media
  // hora uno de una hora no entraba y el modal decía "no quedan horarios" al lado del hueco libre.
  const [servicioId, setServicioId] = useState(() => {
    const h = pre.inicio
    if (servicios.some(s => s.id === pre.servicioId)) return pre.servicioId ?? ''
    const suyos = agendas.some(r => r.id === pre.recursoId) ? servicios.filter(s => loHace(s, pre.recursoId ?? '')) : servicios
    if (h === undefined) return (suyos[0] ?? servicios[0])?.id ?? ''
    const d = Math.max(0, pre.dia ?? 0)
    const rid = agendas.some(r => r.id === pre.recursoId) ? pre.recursoId ?? '' : agendas[0]?.id ?? ''
    const entra = suyos.find(s => horariosLibres(turnosDelDia(d), jornada(rid, d), rid, s.duracion, d).includes(h))
    return (entra ?? suyos[0] ?? servicios[0])?.id ?? ''
  })
  const [recursoElegido, setRecursoElegido] = useState(pre.recursoId ?? agendas[0]?.id ?? '')
  // null: nadie eligió el día todavía. Abrir desde "hoy" sin una hora no cuenta como elegirlo.
  const [diaElegido, setDiaElegido] = useState<number | null>(pre.inicio !== undefined || (pre.dia ?? 0) > 0 ? Math.max(0, pre.dia ?? 0) : null)
  const [hora, setHora] = useState<number | null>(pre.inicio ?? null)
  const [nota, setNota] = useState('')
  const [conNota, setConNota] = useState(false)
  // "Ya vino": se anota un turno que ya pasó.
  const [antes, setAntes] = useState(false)
  const [masDias, setMasDias] = useState(false)
  // Los errores del cliente van debajo de sus campos; el del horario, al final.
  const [error, setError] = useState<{ en: 'cliente' | 'turno'; texto: string } | null>(null)
  const buscador = useRef<HTMLInputElement>(null)
  const limpiar = () => setError(null)

  const plural = clientesTxt(rubro)
  const etiquetaRecurso = rubro.modo === 'profesional' ? `Con qué ${rubro.profesional.toLowerCase()}` : 'Dónde'
  const servicio = servicios.find(s => s.id === servicioId)
  const recursos = servicio ? agendas.filter(r => loHace(servicio, r.id)) : agendas
  // Si la agenda elegida ya no está entre las que se pueden usar (o no hace ese servicio), la primera.
  const recursoId = recursos.some(r => r.id === recursoElegido) ? recursoElegido : recursos[0]?.id ?? ''
  const recurso = recursos.find(r => r.id === recursoId)
  const cliente = clienteId ? clientes.find(c => c.id === clienteId) ?? null : null

  // El día: el elegido si esa agenda atiende; si no, el primero que sí (mira tres semanas).
  // Sin elegir, el primero con lugar: así no abre en un día completo o que ya terminó.
  const atiende = (d: number) => jornada(recursoId, d).length > 0
  const conLugar = (d: number) => !!servicio && horariosLibres(turnosDelDia(d), jornada(recursoId, d), recursoId, servicio.duracion, d, undefined, antes).length > 0
  const desde = (d: number, sirve: (d: number) => boolean) => Array.from({ length: 21 }, (_, i) => d + i).find(sirve)
  const dia = antes
    ? diaElegido ?? Array.from({ length: DIAS_ATRAS + 1 }, (_, i) => -i).find(conLugar) ?? 0
    : diaElegido === null ? desde(0, conLugar) ?? desde(0, atiende) ?? 0 : desde(diaElegido, atiende) ?? diaElegido
  const dias = antes
    ? Array.from({ length: DIAS_ATRAS + 1 }, (_, i) => ({ dia: i - DIAS_ATRAS, cerrado: !atiende(i - DIAS_ATRAS) }))
    : Array.from({ length: masDias ? DIAS_ADELANTE : Math.max(DIAS_A_LA_VISTA, dia + 1) }, (_, d) => ({ dia: d, cerrado: !atiende(d) }))
  const grupos = servicio ? libresPorTramo(turnosDelDia(dia), jornada(recursoId, dia), recursoId, servicio.duracion, dia, undefined, antes) : []
  const sinLugar = !grupos.some(g => g.libres.length > 0)
  const proximo = sinLugar && !antes ? desde(dia + 1, conLugar) : undefined
  // Si el horario elegido dejó de estar libre (cambió el día, el servicio o la agenda), hay que elegir de nuevo.
  const inicio = hora !== null && grupos.some(g => g.libres.includes(hora)) ? hora : null
  const sena = servicio ? senaDe(servicio.precio, rubro) : 0

  // ── Buscador de clientes ──
  const texto = sinAcentos(q.trim())
  const digitos = q.replace(/\D/g, '')
  const soloNumeros = digitos.length > 0 && q.replace(/[\d\s()+-]/g, '') === ''
  const coinciden = clientes
    .filter(c => !texto || sinAcentos(c.nombre).includes(texto) || (digitos.length >= 3 && c.telefono.replace(/\D/g, '').includes(digitos)))
    .slice(0, MAX_RESULTADOS)
  const yaEsta = clientes.some(c => sinAcentos(c.nombre) === texto)
  const ofreceNuevo = q.trim().length >= 2
  const opciones = coinciden.length + (ofreceNuevo ? 1 : 0)
  const marcado = Math.min(cursor, Math.max(0, opciones - 1))

  const elegir = (c: Cliente) => { setClienteId(c.id); setNuevo(null); setQ(''); setLista(false); setCursor(0); limpiar() }
  const agregar = () => {
    setNuevo(soloNumeros ? { nombre: '', telefono: q.trim() } : { nombre: q.trim().replace(/\s+/g, ' '), telefono: '' })
    setClienteId(null); setQ(''); setLista(false); setCursor(0); limpiar()
  }
  const tecla = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!lista) setLista(true); else setCursor(Math.min(marcado + 1, Math.max(0, opciones - 1))) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(Math.max(marcado - 1, 0)) }
    else if (e.key === 'Enter') {
      // Enter en el buscador elige de la lista: no agenda el turno.
      e.preventDefault()
      if (!lista) { setLista(true); return }
      if (marcado < coinciden.length) elegir(coinciden[marcado])
      else if (ofreceNuevo) agregar()
    }
    else if (e.key === 'Escape' && lista) { e.preventDefault(); setLista(false) }
  }

  const crear = () => {
    if (!servicio) return
    let clienteNuevo: ClienteNuevo | undefined
    if (nuevo) {
      const nombre = nuevo.nombre.trim().replace(/\s+/g, ' ')
      if (!nombre) { setError({ en: 'cliente', texto: 'Escribí el nombre para agendarlo.' }); return }
      const email = nuevo.email?.trim().toLowerCase() ?? ''
      // Dos personas con el mismo nombre se distinguen por su teléfono o su email.
      const repetido = clientes.find(c => sinAcentos(c.nombre) === sinAcentos(nombre))
      if (repetido && !nuevo.telefono.trim() && !email) { setError({ en: 'cliente', texto: `Ya tenés a ${repetido.nombre} en tu lista. Si es otra persona, ponele su teléfono.` }); return }
      if (nuevo.telefono.trim() && !tieneTelefono(nuevo.telefono)) { setError({ en: 'cliente', texto: 'Revisá el teléfono: tiene que tener al menos 8 números.' }); return }
      if (email && !/^\S+@\S+\.\S+$/.test(email)) { setError({ en: 'cliente', texto: 'Revisá el email: le falta algo.' }); return }
      clienteNuevo = { nombre, telefono: nuevo.telefono.trim(), ...(email ? { email } : {}) }
    } else if (!cliente) {
      setError({ en: 'cliente', texto: `Elegí para quién es el turno: escribí su nombre para buscarlo.` })
      buscador.current?.focus()
      return
    }
    if (inicio === null) { setError({ en: 'turno', texto: 'Elegí un horario.' }); return }
    onCrear(
      { recursoId, clienteId: cliente?.id ?? '', servicio: servicio.nombre, servicioId: servicio.id, inicio, duracion: servicio.duracion, precio: servicio.precio, estado: 'confirmado', senaPagada: false, nota: nota.trim() || undefined, dia },
      clienteNuevo,
    )
  }

  if (servicios.length === 0 || agendas.length === 0) {
    return (
      <Modal titulo="Nuevo turno" onCerrar={onCerrar} pie={<button type="button" onClick={onCerrar} className="rv-btn rv-btn--primario">Entendido</button>}>
        <div style={{ textAlign: 'center', padding: '28px 8px' }}>
          <CalendarX size={24} color="var(--color-subtle)" />
          <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--color-text)', marginTop: 10 }}>Todavía no se puede agendar</div>
          <div className="rv-ayuda" style={{ marginTop: 4, fontSize: 13 }}>{servicios.length === 0 ? 'Para dar un turno hace falta al menos un servicio activo. Sumalo o reanudalo desde Servicios.' : 'No hay ninguna agenda en la que puedas dar turnos.'}</div>
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      ancho={560}
      titulo="Nuevo turno"
      foco={buscador}
      accion={<VerTutorial clave="agenda/nuevo" />}
      onCerrar={onCerrar}
      onEnviar={crear}
      pie={<>
        <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" className="rv-btn rv-btn--primario"><CalendarPlus size={16} /> {antes ? 'Anotar que vino' : 'Agendar turno'}</button>
      </>}
    >
      <style>{CSS}</style>

      {/* ── Para quién ── */}
      {cliente ? (
        <>
          <div className="tuc-rotulo" style={{ marginBottom: 8 }}>{rubro.cliente}</div>
          <div className="tu-nt-elegido" data-ayuda="turnos-nt-cliente">
            <Avatar name={cliente.nombre} size={40} />
            <div>
              <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cliente.nombre}</div>
              <div className="rv-num" style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>{verContacto ? cliente.telefono : taparTelefono(cliente.telefono)} · {cliente.visitas} visita{cliente.visitas === 1 ? '' : 's'}</div>
            </div>
            <button type="button" className="rv-btn rv-btn--sm" onClick={() => { setClienteId(null); setLista(true) }}><X size={14} /> Cambiar</button>
          </div>
        </>
      ) : nuevo ? (
        <div data-ayuda="turnos-nt-cliente">
          <div className="tu-nt-nuevo-cab">
            <span className="tuc-rotulo">Primera vez</span>
            <button type="button" className="tuc-link" onClick={() => { setNuevo(null); setLista(true); limpiar() }}><Search size={13} aria-hidden /> Buscar en mi lista</button>
          </div>
          <Dos>
            <Campo label="Nombre y apellido" value={nuevo.nombre} onChange={v => { setNuevo({ ...nuevo, nombre: v.slice(0, 60) }); limpiar() }} placeholder="Ej.: Paula Herrera" />
            <Campo label="Teléfono" value={nuevo.telefono} onChange={v => { setNuevo({ ...nuevo, telefono: v }); limpiar() }} placeholder="Opcional" type="tel" />
          </Dos>
          <Campo label="Email" value={nuevo.email ?? ''} onChange={v => { setNuevo({ ...nuevo, email: v }); limpiar() }} placeholder="Opcional, para que le lleguen los avisos" type="email" maxLength={120} />
          {error?.en === 'cliente' && <ErrorCampo>{error.texto}</ErrorCampo>}
        </div>
      ) : (
        <>
          <label htmlFor="tu-nt-cliente" className="tuc-rotulo" style={{ marginBottom: 8 }}>{rubro.cliente}</label>
          <div className="tu-nt-combo" data-ayuda="turnos-nt-cliente" data-esc={lista ? 'propio' : undefined} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setLista(false) }}>
            <div className="tuc-field--fila">
              <span className="tuc-field-adorno"><Search size={15} aria-hidden /></span>
              <input
                id="tu-nt-cliente" ref={buscador} autoFocus value={q} autoComplete="off" placeholder="Escribí el nombre o el teléfono"
                role="combobox" aria-expanded={lista} aria-controls="tu-nt-lista" aria-autocomplete="list" aria-activedescendant={lista && opciones > 0 ? `tu-nt-op-${marcado}` : undefined}
                onChange={e => { setQ(e.target.value); setCursor(0); setLista(true); limpiar() }} onFocus={() => setLista(true)} onClick={() => setLista(true)} onKeyDown={tecla}
              />
            </div>
            {lista && (
              <div id="tu-nt-lista" role="listbox" aria-label={`Tus ${plural}`} className="tu-nt-lista">
                {!texto && coinciden.length > 0 && <div className="rv-rotulo" style={{ padding: '6px 10px 4px' }}>Tus {plural}</div>}
                {coinciden.map((c, i) => (
                  // tabIndex -1 y mousedown sin foco: el foco se queda en el campo y las flechas mueven la selección.
                  <button key={c.id} type="button" id={`tu-nt-op-${i}`} role="option" aria-selected={i === marcado} tabIndex={-1} className="tu-nt-op"
                    onMouseDown={e => e.preventDefault()} onMouseEnter={() => setCursor(i)} onClick={() => elegir(c)}>
                    <Avatar name={c.nombre} size={34} />
                    <span><b>{c.nombre}</b><small className="rv-num">{verContacto ? c.telefono : taparTelefono(c.telefono)}</small></span>
                    <span className="tu-nt-op-visitas">{c.visitas} visita{c.visitas === 1 ? '' : 's'}</span>
                  </button>
                ))}
                {coinciden.length === 0 && <div className="tu-nt-vacio">{ofreceNuevo ? `Nadie coincide con “${q.trim()}”.` : `Escribí al menos dos letras para buscar o agregar.`}</div>}
                {ofreceNuevo && (
                  <button type="button" id={`tu-nt-op-${coinciden.length}`} role="option" aria-selected={marcado === coinciden.length} tabIndex={-1} className="tu-nt-op"
                    onMouseDown={e => e.preventDefault()} onMouseEnter={() => setCursor(coinciden.length)} onClick={agregar}>
                    <span className="tu-nt-op-ico" aria-hidden style={{ flex: 'none' }}><UserPlus size={15} /></span>
                    <span><b style={{ color: 'var(--color-primary)' }}>Agregar a “{q.trim()}”</b><small>{yaEsta ? 'Es otra persona con el mismo nombre' : `Viene por primera vez: se suma a tus ${plural} sin salir de acá`}</small></span>
                  </button>
                )}
              </div>
            )}
          </div>
          {error?.en === 'cliente' && <ErrorCampo>{error.texto}</ErrorCampo>}
        </>
      )}

      {/* ── Qué y con quién ── */}
      <Selector
        label="Servicio"
        valor={servicioId}
        onChange={v => { setServicioId(v); limpiar() }}
        opciones={servicios.map(s => ({ id: s.id, label: `${s.nombre} · ${duracionTxt(s.duracion)}${s.precio ? ` · ${pesos(s.precio)}` : ''}` }))}
      />
      {recursos.length > 1 && (
        <div style={{ marginBottom: 16 }}>
          <div className="tuc-rotulo" style={{ marginBottom: 8 }}>{etiquetaRecurso}</div>
          <div className="tu-nt-quien" data-ayuda="turnos-nt-quien" role="group" aria-label={etiquetaRecurso}>
            {recursos.map(r => (
              <button key={r.id} type="button" className="rv-chip rv-chip--borde" aria-pressed={r.id === recursoId} onClick={() => { setRecursoElegido(r.id); limpiar() }}>
                <i aria-hidden style={{ background: r.color }} />{r.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Cuándo ── */}
      <div data-ayuda="turnos-nt-cuando" style={{ marginBottom: 16 }}>
        <TiraDias dias={dias} valor={dia} onElegir={d => { setDiaElegido(d); limpiar() }} titulo={<span className="tuc-rotulo">{fechaLarga(dia)}</span>} onMas={!antes && !masDias && dias.length < DIAS_ADELANTE ? () => setMasDias(true) : undefined} />
        <div style={{ height: 14 }} />
        <HorasLibres grupos={grupos} valor={inicio} onElegir={m => { setHora(m); setDiaElegido(dia); limpiar() }}
          vacio={<>
            {recurso ? `${recurso.nombre} no tiene lugar` : 'No hay lugar'} ese día.{' '}
            {proximo !== undefined && <button type="button" className="tuc-link" onClick={() => { setDiaElegido(proximo); limpiar() }}>Ir al {fechaLarga(proximo).toLowerCase()}</button>}
          </>} />
        <button type="button" className="tuc-link" style={{ marginTop: 10 }} onClick={() => { setAntes(!antes); setDiaElegido(null); setHora(null); limpiar() }}>{antes ? 'Volver a los próximos días' : 'Ya vino, sin turno'}</button>
      </div>
      {error?.en === 'turno' && <div style={{ marginTop: 16 }}><ErrorCampo>{error.texto}</ErrorCampo></div>}

      {conNota
        ? <div ref={enfocarNota}><Campo label="Nota para tu equipo" value={nota} onChange={setNota} area maxLength={140} placeholder="Ej.: viene con su hijo" /></div>
        : <button type="button" className="tuc-link" style={{ marginBottom: 16 }} onClick={() => setConNota(true)}><Plus size={14} aria-hidden /> Agregar una nota</button>}

      {servicio && inicio !== null && (
        <p className="tu-nt-resumen" role="status">
          {fechaLarga(dia)}, de <span className="rv-num">{horaTxt(inicio)}</span> a <span className="rv-num">{horaTxt(inicio + servicio.duracion)}</span>.
          {sena > 0 && !antes && <> {senaRotulo(rubro)} de <span className="rv-num">{pesos(sena)}</span>, pendiente.</>}
        </p>
      )}
    </Modal>
  )
}
