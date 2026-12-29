// Detalle de un turno, en un modal. Acciones: confirmar, marcar atendido o
// ausente, mover (a otro horario o a otro día), cambiar el servicio y cancelar. En la demo solo
// cambian el estado en memoria. Escribirle por WhatsApp y agendar otro turno
// abren sus propios modales (los maneja PanelTurnos).
// Un turno que todavía no empezó no se puede marcar atendido ni ausente: en su
// lugar se le manda un recordatorio.
//
// La hora es el título: es lo primero que se busca al abrir un turno, antes
// que el nombre del servicio, que va en la bajada con el estado.
//
// Lo que se puede hacer depende del rol de quien mira: sin permiso para cambiar
// turnos el detalle es de solo lectura, y sin permiso para ver contactos el
// teléfono va tapado y no hay WhatsApp.
import { Cargando } from '@/design-system/reservas/Cargando'
import { useEffect, useState } from 'react'
import { ChevronDown, MessageCircle } from 'lucide-react'
import { DIAS, horaTxt, duracionTxt, pesos, esSalud, pideSena, senaDe, senaRotulo, type Cliente, type Recurso, type RubroTurnos, type EstadoTurno } from '@/modules/turnos/datos'
import type { PasoTurno } from '../datos/origen/mapear'
import { ChipEstado } from '@/modules/turnos/_shared/components/ChipEstado'
import { AHORA } from '@/modules/turnos/horario'
import { TiraDias, HorasLibres } from './piezasPanel'
import FacturaTurno from './FacturaTurno'
import { Modal } from '@/design-system/reservas/piezas'
import { VerTutorial } from './TutorialTurnos'
import { fechaDe, fechaLarga, indiceDia, type GrupoLibres, type ServicioPanel, type TurnoAgenda } from '../datos/agenda'
import { taparTelefono } from '../datos/equipo'

const CSS = `
  .tu-det { display: flex; flex-direction: column; gap: 16px; }
  .tu-det-sec { padding-top: 16px; border-top: 1px solid var(--color-border); }
  .tu-det-linea { margin: 0; font-size: 13px; line-height: 1.5; color: var(--color-muted); }
  .tu-det-fila { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-top: 1px solid var(--color-border); font-size: 13px; }
  .tu-det-fila:first-of-type { border-top: none; }
  .tu-det-nota { margin: 0; padding-left: 12px; border-left: 2px solid var(--color-border-strong); font-size: 13px; line-height: 1.5; color: var(--color-body); }
  .tu-det-abre { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 32px; padding: 0; border: none; background: none; font: inherit; font-size: 13px; font-weight: 600; color: var(--color-body); cursor: pointer; }
  .tu-det-abre > svg { color: var(--color-muted); transition: transform 160ms ease; }
  .tu-det-abre[aria-expanded='true'] > svg { transform: rotate(180deg); }
  .tu-det-abre:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 4px; }
  @media (max-width: 768px) { .tu-det-abre { min-height: 44px; } }
  .tu-det-cambiar { align-self: flex-start; min-height: 44px; margin: -10px 0; padding: 0; border: none; background: none; font: inherit; font-size: 13.5px; font-weight: 600; color: var(--color-primary); cursor: pointer; }
  .tu-det-cambiar:hover { text-decoration: underline; }
  .tu-det-cambiar:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 4px; }
  .tu-det-servs { margin: 8px 0 0; max-height: 320px; overflow-y: auto; }
  .tu-det-serv { display: grid; grid-template-columns: 18px 1fr auto; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 8px 4px; border: none; border-top: 1px solid var(--color-border); background: none; font: inherit; font-size: 14px; color: var(--color-text); text-align: left; cursor: pointer; transition: background 160ms ease; }
  .tu-det-serv:first-child { border-top: none; }
  .tu-det-serv > i { width: 18px; height: 18px; border: 2px solid var(--color-border-strong); border-radius: 50%; transition: border-width 160ms ease, border-color 160ms ease; }
  .tu-det-serv[aria-checked='true'] > i { border: 6px solid var(--color-primary); }
  .tu-det-serv small { display: block; font-size: 12.5px; color: var(--color-muted); }
  .tu-det-serv:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 6px; }
  .tu-det-serv:disabled { cursor: default; color: var(--color-muted); }
  @media (hover: hover) { .tu-det-serv:not(:disabled):hover { background: var(--color-primary-bg); } }
  @media (prefers-reduced-motion: reduce) { .tu-det-serv, .tu-det-serv > i { transition: none; } }
  .tu-det-cancelar { font-size: 13.5px; color: var(--color-text); font-weight: 500; }
`

interface Props {
  turno: TurnoAgenda
  rubro: RubroTurnos
  cliente?: Cliente
  recurso?: Recurso
  /** Los días a los que se puede mover el turno: de hoy en adelante, con los que esa agenda no atiende apagados. */
  diasMover: { dia: number; cerrado?: boolean }[]
  /** Los horarios libres de un día para este turno, por la mañana y por la tarde. */
  libresMover: (dia: number) => GrupoLibres[]
  /** Quien mira puede confirmar, mover y cancelar este turno. */
  puedeEditar: boolean
  /** Puede registrar la seña como cobrada. */
  puedeCobrar: boolean
  /** Un negocio real y quien mira cobra: la factura con ARCA, si el negocio la activó. */
  conFactura?: boolean
  /** Puede ver el teléfono y escribirle. */
  verContacto: boolean
  onCerrar: () => void
  onEstado: (id: string, estado: EstadoTurno) => void
  onMover: (dia: number, inicio: number) => void
  /** Los otros servicios activos, y si cada uno entra a esa hora sin mover el turno. */
  servicios: (ServicioPanel & { entra: 'si' | 'ocupado' | 'cierra' })[]
  /** Cambia el servicio; dice si se pudo. */
  onServicio: (s: ServicioPanel) => Promise<boolean>
  onSena: () => void
  onAgendarOtro: () => void
  onWhatsApp: () => void
  /** Con la API: trae cada cambio del turno. Sin él (la demo) no hay historial, y se ve la ficha de ejemplo. */
  historial?: (id: string) => Promise<PasoTurno[]>
}

export default function DetalleTurno({ turno, rubro, cliente, recurso, diasMover, libresMover, puedeEditar, puedeCobrar, conFactura = false, verContacto, onCerrar, onEstado, onMover, servicios, onServicio, onSena, onAgendarOtro, onWhatsApp, historial }: Props) {
  const dia = turno.dia ?? 0
  const [moviendo, setMoviendo] = useState(false)
  const [aDia, setADia] = useState(Math.max(0, dia))
  const [aHora, setAHora] = useState<number | null>(null)
  const [confirmarCancelar, setConfirmarCancelar] = useState(false)
  // Cambiar el servicio: la lista abierta y el elegido.
  const [cambiando, setCambiando] = useState(false)
  const [otroId, setOtroId] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const otro = servicios.find(s => s.id === otroId && s.entra === 'si')
  const cambiarServicio = async () => {
    if (!otro) return
    setGuardando(true)
    const pudo = await onServicio(otro)
    setGuardando(false)
    if (pudo) { setCambiando(false); setOtroId(null) }
  }

  const salud = esSalud(rubro)
  const cerrado = turno.estado === 'cancelado' || turno.estado === 'completado' || turno.estado === 'ausente'
  const nombrePila = cliente?.nombre.split(' ')[0]
  const porVenir = dia > 0 || (dia === 0 && turno.inicio > AHORA)
  const recordatorioAbajo = puedeEditar && !cerrado && porVenir && turno.estado !== 'pendiente'
  const senaMonto = turno.sena ?? senaDe(turno.precio, rubro)
  const grupos = moviendo ? libresMover(aDia) : []
  const elegida = aHora !== null && grupos.some(g => g.libres.includes(aHora)) ? aHora : null
  // "a las", "a mañana, a las", "al lunes 28, a las": adónde va el turno, para el botón.
  const destino = (d: number) => (d === dia ? 'a las' : d === 0 ? 'a hoy, a las' : d === 1 ? 'a mañana, a las' : `al ${DIAS[indiceDia(d)].toLowerCase()} ${fechaDe(d).getDate()}, a las`)

  const pie = confirmarCancelar ? (
    <>
      <span className="rv-modal-izq tu-det-cancelar">¿Cancelar el turno? {!cliente ? '' : turno.conEmail === false ? `${nombrePila} no dejó email: avisale vos.` : turno.conEmail ? `Le avisamos a ${nombrePila} por email.` : `Le avisamos a ${nombrePila}.`}</span>
      <button type="button" onClick={() => setConfirmarCancelar(false)} className="rv-btn">Volver</button>
      <button type="button" onClick={() => { onEstado(turno.id, 'cancelado'); setConfirmarCancelar(false) }} className="rv-btn tu-borrar-si">Sí, cancelar</button>
    </>
  ) : !puedeEditar ? (
    <button type="button" onClick={onCerrar} className="rv-btn rv-btn--primario">Listo</button>
  ) : cerrado ? (
    <button type="button" onClick={onAgendarOtro} className="rv-btn rv-btn--primario">Agendar otro turno{nombrePila ? ` para ${nombrePila}` : ''}</button>
  ) : cambiando ? (
    <>
      <button type="button" disabled={guardando} onClick={() => { setCambiando(false); setOtroId(null) }} className="rv-btn">Dejarlo como está</button>
      <button type="button" disabled={!otro || guardando} onClick={() => void cambiarServicio()} className="rv-btn rv-btn--primario">{guardando ? 'Cambiando…' : otro ? 'Cambiar servicio' : 'Elegí un servicio'}</button>
    </>
  ) : moviendo ? (
    <>
      <button type="button" onClick={() => { setMoviendo(false); setAHora(null) }} className="rv-btn">Dejarlo como está</button>
      <button type="button" disabled={elegida === null} onClick={() => { if (elegida !== null) { onMover(aDia, elegida); setMoviendo(false); setAHora(null) } }} className="rv-btn rv-btn--primario">
        {elegida === null ? 'Elegí un horario' : `Mover ${destino(aDia)} ${horaTxt(elegida)}`}
      </button>
    </>
  ) : (
    <>
      <button type="button" onClick={() => setConfirmarCancelar(true)} className="rv-btn rv-btn--fantasma rv-btn--peligro rv-modal-izq">Cancelar turno</button>
      <button type="button" onClick={() => setMoviendo(true)} className="rv-btn">Mover</button>
      {!porVenir && <button type="button" onClick={() => onEstado(turno.id, 'ausente')} className="rv-btn">Ausente</button>}
      {turno.estado === 'pendiente'
        ? <button type="button" onClick={() => onEstado(turno.id, 'confirmado')} className="rv-btn rv-btn--primario">Confirmar turno</button>
        : !porVenir
          ? <button type="button" onClick={() => onEstado(turno.id, 'completado')} className="rv-btn rv-btn--primario">Marcar atendido</button>
          : cliente && verContacto && <button type="button" onClick={onWhatsApp} className="rv-btn rv-btn--primario">Mandar recordatorio</button>}
    </>
  )

  return (
    <Modal
      ancho={560}
      rotulo={`${fechaLarga(dia)}${recurso ? ` · ${recurso.nombre}` : ''}`}
      titulo={<span className="rv-num" style={{ textDecoration: turno.estado === 'cancelado' ? 'line-through' : undefined }}>{horaTxt(turno.inicio)} – {horaTxt(turno.inicio + turno.duracion)}</span>}
      bajada={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><span>{turno.servicio} · {duracionTxt(turno.duracion)} · <span className="rv-num">{turno.membresia === 'incluido' ? 'Incluido en su membresía' : pesos(turno.precio)}</span></span><ChipEstado estado={turno.estado} size="sm" /></span>}
      accion={<VerTutorial clave="agenda/turno" />}
      onCerrar={onCerrar}
      pie={pie}
    >
      <style>{CSS}</style>
      <div className="tu-det">
        {puedeEditar && !cerrado && !moviendo && !cambiando && !confirmarCancelar && servicios.length > 0 && (
          <button type="button" className="tu-det-cambiar" onClick={() => setCambiando(true)}>Cambiar el servicio</button>
        )}
        {cambiando && (
          <section aria-label="Cambiar el servicio">
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>¿Qué se va a hacer?</div>
            <div className="tu-det-servs" role="radiogroup" aria-label="Servicio nuevo">
              {servicios.map(s => (
                <button key={s.id} type="button" role="radio" aria-checked={s.id === otro?.id} disabled={s.entra !== 'si' || guardando} className="tu-det-serv" onClick={() => setOtroId(s.id)}>
                  <i aria-hidden />
                  <span>{s.nombre}<small>{s.entra === 'ocupado' ? `${duracionTxt(s.duracion)}: se pisa con el turno que sigue` : s.entra === 'cierra' ? `${duracionTxt(s.duracion)}: termina después del cierre` : `${duracionTxt(s.duracion)}, hasta las ${horaTxt(turno.inicio + s.duracion)}`}</small></span>
                  <span className="rv-num">{s.precio > 0 ? pesos(s.precio) : ''}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        {pideSena(rubro) && (turno.senaPagada ? <p className="tu-det-linea">{senaRotulo(rubro)} pagada</p>
          : senaMonto > 0 && !cerrado && (puedeCobrar
            ? <button type="button" onClick={onSena} className="rv-btn" style={{ alignSelf: 'flex-start' }}>Registrar la seña de <span className="rv-num">{pesos(senaMonto)}</span></button>
            : <p className="tu-det-linea">{senaRotulo(rubro)} sin pagar</p>))}
        {turno.nota && <p className="tu-det-nota">{turno.nota}</p>}

        {/* Mover: el día y el horario, entre lo que esa agenda tiene libre */}
        {moviendo && (
          <section className="tu-det-sec" aria-label="Mover el turno">
            <TiraDias dias={diasMover} valor={aDia} onElegir={d => { setADia(d); setAHora(null) }} etiqueta="Día al que se mueve"
              titulo={<span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>Mover al {fechaLarga(aDia).toLowerCase()}</span>} />
            <div style={{ height: 12 }} />
            <HorasLibres grupos={grupos} valor={elegida} onElegir={setAHora}
              vacio={<>{recurso ? `${recurso.nombre} no tiene` : 'No hay'} lugar ese día para un turno de {duracionTxt(turno.duracion)}. Probá con otro día.</>} />
          </section>
        )}

        {/* Cliente / paciente */}
        {cliente && (
          <section className="tu-det-sec" aria-label={rubro.cliente}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>{cliente.nombre}</div>
                <p className="tu-det-linea" style={{ marginTop: 3 }}>
                  <span className="rv-num">{verContacto ? cliente.telefono : taparTelefono(cliente.telefono)}</span>
                  {cliente.visitas > 0 && <> · <span className="rv-num">{cliente.visitas}</span> visita{cliente.visitas === 1 ? '' : 's'}</>}
                  {salud && cliente.obraSocial ? ` · ${cliente.obraSocial}` : ''}
                </p>
              </div>
              {/* Con "Mandar recordatorio" abajo, este botón haría lo mismo. */}
              {verContacto && !recordatorioAbajo && <button type="button" onClick={onWhatsApp} aria-label={`Escribirle a ${nombrePila} por WhatsApp`} className="rv-btn rv-btn--icono"><MessageCircle size={16} /></button>}
            </div>
            {cliente.nota && <p className="tu-det-nota" style={{ marginTop: 12 }}>{cliente.nota}</p>}
          </section>
        )}

        {conFactura && <FacturaTurno id={turno.id} estado={turno.estado} />}

        {historial && <Historial id={turno.id} cargar={historial} />}

        {/* Ficha mínima (solo salud, solo en la demo): estructura, sin datos clínicos reales.
            En un negocio real no va: Turnos en salud no guarda nada clínico (decisión del 15/11). */}
        {salud && !historial && (
          <section className="tu-det-sec" aria-label="Ficha del paciente">
            <div className="rv-rotulo" style={{ marginBottom: 6 }}>Ficha del paciente</div>
            {[['Motivo de la consulta', 'Control de rutina'], ['Alergias', 'No registra'], ['Última atención', cliente?.ultima ?? '—']].map(([k, v]) => (
              <div key={k} className="tu-det-fila">
                <span style={{ color: 'var(--color-muted)' }}>{k}</span><span style={{ color: 'var(--color-text)', textAlign: 'right', fontWeight: 500 }}>{v}</span>
              </div>
            ))}
            <p className="rv-ayuda" style={{ margin: '8px 0 0' }}>Solo la ve el equipo del consultorio.</p>
          </section>
        )}

        {!puedeEditar && !cerrado && (
          <p className="rv-ayuda" style={{ margin: 0 }}>Con tu rol podés ver este turno, pero no cambiarlo.</p>
        )}
      </div>
    </Modal>
  )
}

/**
 * Cada cambio del turno, del más nuevo al más viejo: qué pasó, quién y cuándo. Va cerrado (se mira
 * de vez en cuando) y se trae al abrirlo.
 */
function Historial({ id, cargar }: { id: string; cargar: (id: string) => Promise<PasoTurno[]> }) {
  const [pasos, setPasos] = useState<PasoTurno[] | null>(null)
  const [error, setError] = useState(false)
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    if (!abierto) return
    let vivo = true
    cargar(id).then(p => { if (vivo) setPasos(p) }, () => { if (vivo) setError(true) })
    return () => { vivo = false }
  }, [abierto, id, cargar])
  return (
    <section className="tu-det-sec" aria-label="Historial del turno">
      <button type="button" className="tu-det-abre" aria-expanded={abierto} onClick={() => setAbierto(a => !a)}>Historial <ChevronDown size={16} aria-hidden /></button>
      {!abierto ? null : error ? <p className="rv-ayuda" style={{ margin: 0 }}>No pudimos traer el historial.</p>
        : !pasos ? <Cargando texto="Cargando el historial…" />
          : pasos.map((p, i) => (
            <div key={i} className="tu-det-fila">
              <span style={{ minWidth: 0 }}>
                <span style={{ color: 'var(--color-text)', fontWeight: 500 }}>{p.titulo}</span>
                <span style={{ color: 'var(--color-muted)' }}> · {p.quien}</span>
                {/* Un motivo sin espacios (un enlace) corta en vez de ensanchar el detalle en celular. */}
                {p.motivo && <span style={{ display: 'block', color: 'var(--color-muted)', fontSize: 12.5, overflowWrap: 'anywhere' }}>{p.motivo}</span>}
              </span>
              <span className="rv-num" style={{ color: 'var(--color-muted)', flexShrink: 0 }}>{p.cuando}</span>
            </div>
          ))}
    </section>
  )
}
