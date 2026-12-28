// Recordatorios y mensajes automáticos. Es lo que más valor le da a un
// negocio de turnos (baja las ausencias), así que arriba se ve cómo vino la
// confirmación de hoy (sale de la agenda), y después cada mensaje se puede
// prender, elegir por dónde sale y editar, con una vista previa del chat que
// reemplaza las variables por datos de ejemplo del rubro.
//
// En un negocio real la pantalla muestra lo que pasa de verdad: cómo vino la
// confirmación de hoy, qué les llega solo (los emails y el recordatorio) y
// los mensajes de WhatsApp que el dueño manda desde cada turno
// (datos/mensajes.ts). Con WhatsApp Business conectado, los de después del
// turno también pueden salir solos, con el texto revisado por Meta (SaleSolo).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { MessageCircle, Mail, ChevronDown, RotateCcw } from 'lucide-react'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { recursosDe, CLIENTES, horaTxt, type Turno } from '@/modules/turnos/datos'
import { Encabezado, SecCard, Switch, Selector, Chip, Desplegable, FilaSwitch, Campo, BotonBorde, Boton, type PropsTab } from './ui'
import { BarraGuardar, useBorrador } from '@/design-system/reservas/piezas'
import { vozDe, subdominioDe, type Voz } from './datos'
import { PLANTILLAS, VARIABLES as VARIABLES_WA, plantillasDeFabrica, textosAlAbrir, type Plantilla, type Plantillas } from '@/modules/turnos/datos/mensajes'
import type { Recordatorio } from '@/modules/turnos/datos/origen'
import WhatsappTurnos from './WhatsappTurnos'
import type { AvisosGuardados } from '@/modules/turnos/datos/avisos'
import QueAvisa from './QueAvisa'
import { ManejaPorWhatsapp } from '@/modules/ventas/panel/reportes/components/ManejaPorWhatsapp'
import { activarMensajeAuto, getMensajesAuto, revisionMensajeAuto, type EstadoMensajeAuto, type MensajeTurnoAuto } from '@/lib/api'
import OrbiTurnos from './OrbiTurnos'

type Canal = 'wa' | 'email'
interface Mensaje { id: string; on: boolean; canales: Canal[]; cuando: string; texto: string }
interface Meta { id: string; titulo: string; ayuda: string; cuando?: { id: string; label: string }[] }

const VARIABLES = ['nombre', 'servicio', 'fecha', 'hora', 'profesional', 'negocio', 'link'] as const

function metas(voz: Voz): Meta[] {
  return [
    { id: 'confirmacion', titulo: 'Confirmación de reserva', ayuda: `Apenas reservan. Con el link para cancelar o cambiar el ${voz.turno}.` },
    { id: 'recordatorio', titulo: 'Recordatorio', ayuda: 'El que más ausencias evita. Con botón para confirmar asistencia.', cuando: [{ id: '24', label: '24 h antes' }, { id: '48', label: '48 h antes' }, { id: '12', label: '12 h antes' }] },
    { id: 'recordatorio2', titulo: 'Último aviso', ayuda: 'Un recordatorio corto el mismo día.', cuando: [{ id: '2', label: '2 h antes' }, { id: '1', label: '1 h antes' }, { id: '3', label: '3 h antes' }] },
    { id: 'cancelacion', titulo: 'Aviso de cancelación', ayuda: `Cuando se cancela un ${voz.turno}, de cualquiera de los dos lados.` },
    { id: 'espera', titulo: 'Se liberó un lugar', ayuda: 'Para el primero de la lista de espera.' },
    { id: 'extranamos', titulo: 'Te extrañamos', ayuda: `Para ${voz.clientes} que hace mucho no vuelven.`, cuando: [{ id: '30', label: 'A los 30 días' }, { id: '45', label: 'A los 45 días' }, { id: '60', label: 'A los 60 días' }, { id: '90', label: 'A los 90 días' }] },
  ]
}

function textos(voz: Voz): Record<string, string> {
  return {
    confirmacion: `¡Hola {nombre}! Tu ${voz.turno} de {servicio} quedó confirmado para el {fecha} a las {hora} con {profesional}. Si necesitás cambiarlo: {link}`,
    recordatorio: `Hola {nombre}, te recordamos tu ${voz.turno} de mañana {fecha} a las {hora} en {negocio}. ¿Venís? Respondé SÍ para confirmar o cambialo acá: {link}`,
    recordatorio2: `{nombre}, te esperamos hoy a las {hora} para {servicio}. ¡Nos vemos!`,
    cancelacion: `Hola {nombre}, tu ${voz.turno} del {fecha} a las {hora} quedó cancelado. Cuando quieras, reservá de nuevo: {link}`,
    espera: `¡{nombre}, se liberó un lugar! {servicio}, {fecha} a las {hora}. Tenés 30 min para tomarlo: {link}`,
    extranamos: `¡Hola {nombre}! Hace rato que no te vemos por {negocio}. Tenemos horarios libres esta semana: {link}`,
  }
}

const CSS = `
  /* Tres partes: qué sale solo, qué mandás vos y tu número. El título de cada una a la izquierda y sus
     bloques, separados, a la derecha. */
  .tuc-partes { display: flex; flex-direction: column; gap: 40px; }
  .tuc-parte { display: grid; gap: 14px; }
  .tuc-parte > * { min-width: 0; }
  .tuc-parte-cab > h2 { margin: 0; font-size: 18px; font-weight: 600; color: var(--rv-tinta-fondo, var(--color-text)); }
  .tuc-parte-cab > p { margin: 6px 0 0; font-size: 13.5px; line-height: 1.5; color: var(--rv-tinta-fondo, var(--color-body)); }
  .tuc-parte-bloques { display: flex; flex-direction: column; gap: 14px; }
  @media (min-width: 1100px) {
    .tuc-parte { grid-template-columns: 220px minmax(0, 1fr); gap: 32px; }
    .tuc-parte-cab { padding-top: 18px; }
  }
  .tuc-partes .rv-card--pad { padding: 20px 24px; }
  /* Cada mensaje es su propio bloque; el que se abre muestra el texto y cómo llega. */
  .tuc-msjs { display: flex; flex-direction: column; gap: 8px; }
  .tuc-msjs + .tuc-msjs { margin-top: 10px; }
  .tuc-msjs > h3 { margin: 0 0 2px; font-size: 14px; font-weight: 600; color: var(--rv-tinta-fondo, var(--color-text)); }
  .tuc-msj { transition: box-shadow 200ms ease; }
  .tuc-msj[data-abierto='true'] { box-shadow: inset 0 0 0 1px var(--color-border-strong); }
  .tuc-msj-fila { display: flex; align-items: center; gap: 14px; padding: 12px 24px; }
  .tuc-msj-cab { flex: 1; min-width: 0; min-height: 44px; text-align: left; background: none; border: none; padding: 0; cursor: pointer; font: inherit; display: flex; align-items: center; gap: 12px; }
  .tuc-msj-cab > span { flex: 1; min-width: 0; }
  .tuc-msj-cab b { display: block; font-size: 14.5px; font-weight: 600; color: var(--color-text); }
  .tuc-msj-cab small { display: block; margin-top: 2px; font-size: 13px; color: var(--color-muted); }
  .tuc-msj[data-on='false'] .tuc-msj-cab b { color: var(--color-muted); }
  .tuc-msj-cab:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 4px; border-radius: 6px; }
  .tuc-msj-flecha { color: var(--color-muted); flex-shrink: 0; transition: transform 240ms cubic-bezier(0.4, 0, 0.2, 1); }
  .tuc-msj[data-abierto='true'] .tuc-msj-flecha { transform: rotate(180deg); }
  .tuc-msj-cuerpo { padding: 6px 24px 22px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; }
  /* Cómo lo va a leer: el texto con los datos puestos. */
  .tuc-asi { min-width: 0; align-self: start; }
  .tuc-asi > p { margin: 8px 0 0; padding: 14px 16px; border-radius: 4px 14px 14px 14px; background: var(--tuf-dentro); color: var(--color-text); font-size: 13.5px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
  .tuc-solo { margin-top: 16px; padding: 14px 16px; border-radius: 12px; background: var(--tuf-dentro); }
  .tuc-hoy { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  @media (max-width: 860px) { .tuc-msj-cuerpo { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 768px) { .tuc-msj-fila { padding: 10px 16px; } .tuc-msj-cuerpo { padding: 4px 16px 18px; } .tuc-partes .rv-card--pad { padding: 18px 16px; } }
  @media (prefers-reduced-motion: reduce) { .tuc-msj, .tuc-msj-flecha, .tuc-canal-op { transition: none; } }
  /* Los canales van a la par del selector de "Cuándo": 42 px como el campo, 46 en celular (también el campo crece). */
  .rv-chip.tuc-canal { min-height: 42px; }
  /* Por dónde sale el recordatorio (negocio real): las opciones una al lado de la otra, la elegida con borde y fondo del acento. */
  .tuc-canales { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 10px; }
  .tuc-canal-op { display: flex; flex-direction: column; gap: 2px; width: 100%; min-height: 44px; padding: 11px 14px; text-align: left; font: inherit; border-radius: var(--rv-r-sm); border: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-body); cursor: pointer; transition: background 160ms ease, border-color 160ms ease; }
  .tuc-canal-op b { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: var(--color-text); }
  .tuc-canal-op span { font-size: 12.5px; color: var(--color-muted); line-height: 1.45; }
  .tuc-canal-op[aria-checked='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .tuc-canal-op:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .tuc-canal-op[aria-disabled='true'] { cursor: default; background: var(--color-surface); }
  @media (max-width: 768px) { .rv-chip.tuc-canal { min-height: 46px; } }
`

interface Props extends PropsTab {
  /** Los turnos de hoy: de ahí sale cómo vino la confirmación. */
  turnosHoy: Turno[]
  nombreDe: (clienteId: string) => string
  onAbrir: (t: Turno) => void
  /** Un negocio real: las plantillas de WhatsApp guardadas y cómo guardarlas. Sin esto, la demo. */
  real?: {
    negocio: string
    plantillas: Partial<Plantillas>
    /** Un servicio del negocio, para la vista previa. */
    servicio?: string
    enlaceReserva: () => string
    onGuardar: (p: Partial<Plantillas>) => Promise<void>
    /** El recordatorio automático guardado y cómo cambiarlo. */
    recordatorio: Recordatorio
    onRecordatorio: (r: Recordatorio) => Promise<void>
    /** Los correos que salen solos y cuáles apagó el dueño. */
    avisos: AvisosGuardados
    onAvisos: (a: AvisosGuardados) => Promise<void>
    /** Si hay más de una persona en el equipo. */
    conEquipo: boolean
    /** Cómo va la plantilla del recordatorio por WhatsApp en Meta. */
    plantillaWhatsapp: () => Promise<{ estado: string; motivo: string | null } | null>
    /** Abre Suscripción. Sin esto (dentro de la app del celular) no se invita a pagar. */
    onVerPlan?: () => void
  }
}

function Parte({ titulo, bajada, children }: { titulo: string; bajada?: ReactNode; children: ReactNode }) {
  return (
    <section className="tuc-parte" aria-label={titulo}>
      <div className="tuc-parte-cab"><h2>{titulo}</h2>{bajada && <p>{bajada}</p>}</div>
      <div className="tuc-parte-bloques">{children}</div>
    </section>
  )
}

export default function Mensajes(props: Props) {
  return props.real ? <MensajesReal {...props} real={props.real} /> : <MensajesDemo {...props} />
}

function MensajesDemo({ rubro, avisar, turnosHoy, nombreDe, onAbrir }: Props) {
  const voz = vozDe(rubro)
  const lista = metas(voz).filter(m => m.id !== 'espera' || rubro.modo === 'profesional')
  const t = temaDe(rubro)
  const b = useBorrador(() => {
    const tx = textos(voz)
    return {
      wa: true, email: true, numero: t.telefono, firma: true,
      mensajes: lista.map((m): Mensaje => ({
        id: m.id, on: m.id !== 'extranamos', canales: m.id === 'extranamos' ? ['wa'] : ['wa', 'email'],
        cuando: m.cuando?.[0].id ?? '', texto: tx[m.id],
      })),
    }
  })
  const v = b.v
  const [abierto, setAbierto] = useState<string | null>(null)
  const setMsj = (id: string, m: Partial<Mensaje>) => b.set('mensajes', v.mensajes.map(x => x.id === id ? { ...x, ...m } : x))

  const quien = recursosDe(rubro)[0].nombre
  const ejemplo: Record<string, string> = {
    nombre: CLIENTES[0].nombre.split(' ')[0], servicio: rubro.servicios[0].nombre.toLowerCase(), fecha: 'sábado 27/09', hora: '15:30',
    profesional: quien, negocio: t.nombre, link: `${subdominioDe(t.nombre)}.orbita.site/t/8KQ2`,
  }

  // Cómo vino hoy: los turnos del día (sin los cancelados), y los que falta confirmar.
  const deHoy = turnosHoy.filter(t => t.estado !== 'cancelado')
  const sinConfirmar = deHoy.filter(t => t.estado === 'pendiente').sort((a, b) => a.inicio - b.inicio)

  return (
    <div className="rv-pagina rv-pagina--form">
      <style>{CSS}</style>
      <Encabezado titulo="Recordatorios y mensajes" />

      <div className="tuc-partes tuf-tablero">
        <Hoy voz={voz} turnos={deHoy.length} sinConfirmar={sinConfirmar} nombreDe={nombreDe} onAbrir={onAbrir} />

        <Parte titulo="Mensajes automáticos" bajada="Salen solos.">
          <div className="tuc-msjs">
            {lista.map(m => {
              const msj = v.mensajes.find(x => x.id === m.id)
              if (!msj) return null
              return (
                <TarjetaMensaje key={m.id} meta={m} msj={msj} abierto={abierto === m.id} onAbrir={() => setAbierto(a => a === m.id ? null : m.id)}
                  onCambio={x => setMsj(m.id, x)} ejemplo={ejemplo} negocio={t.nombre} firma={v.firma} canalesOn={{ wa: v.wa, email: v.email }}
                  original={textos(voz)[m.id]} />
              )
            })}
          </div>
        </Parte>

        <Parte titulo="Por dónde salen">
          <SecCard titulo="Canales">
            <FilaSwitch titulo="WhatsApp" on={v.wa} onChange={x => b.set('wa', x)}>
              <Campo label="Número que envía" value={v.numero} onChange={x => b.set('numero', x)} prefijo="+54" mono sufijo={<Chip tono="ok">Verificado</Chip>} style={{ marginBottom: 0, maxWidth: 380 }} />
            </FilaSwitch>
            <FilaSwitch titulo="Email" on={v.email} onChange={x => b.set('email', x)} />
            <FilaSwitch titulo={`Firmar con el nombre de ${t.nombre}`} on={v.firma} onChange={x => b.set('firma', x)} />
          </SecCard>
        </Parte>
      </div>

      <BarraGuardar cambiado={b.cambiado} onDescartar={b.descartar} onGuardar={() => { b.guardar(); avisar('Mensajes guardados', 'Es una demo: no se envía nada.') }} />
    </div>
  )
}

function TarjetaMensaje({ meta, msj, abierto, onAbrir, onCambio, ejemplo, negocio, firma, canalesOn, original }: {
  meta: Meta; msj: Mensaje; abierto: boolean; onAbrir: () => void; onCambio: (m: Partial<Mensaje>) => void
  ejemplo: Record<string, string>; negocio: string; firma: boolean; canalesOn: Record<Canal, boolean>; original: string
}) {
  const area = useRef<HTMLTextAreaElement>(null)
  const idPanel = `tuc-msj-${meta.id}`
  const cuandoLabel = meta.cuando?.find(c => c.id === msj.cuando)?.label

  // Inserta la variable donde está el cursor (o al final) y deja el cursor después.
  const insertar = (nombre: string) => {
    const el = area.current
    const token = `{${nombre}}`
    const ini = el?.selectionStart ?? msj.texto.length
    const fin = el?.selectionEnd ?? msj.texto.length
    onCambio({ texto: msj.texto.slice(0, ini) + token + msj.texto.slice(fin) })
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(ini + token.length, ini + token.length) })
  }
  const toggleCanal = (c: Canal) => onCambio({ canales: msj.canales.includes(c) ? msj.canales.filter(x => x !== c) : [...msj.canales, c] })

  return (
    <div role="group" aria-label={meta.titulo} className="rv-card tuc-msj" data-on={msj.on} data-abierto={abierto}>
      <div className="tuc-msj-fila">
        <button type="button" onClick={onAbrir} aria-expanded={abierto} aria-controls={idPanel} className="tuc-msj-cab">
          <span><b>{meta.titulo}</b><small>{[cuandoLabel ?? meta.ayuda, ...(msj.on && msj.canales.includes('wa') && canalesOn.wa ? ['WhatsApp'] : []), ...(msj.on && msj.canales.includes('email') && canalesOn.email ? ['Email'] : [])].join(' · ')}</small></span>
          <ChevronDown size={16} aria-hidden className="tuc-msj-flecha" />
        </button>
        <Switch on={msj.on} onChange={x => onCambio({ on: x })} label={`Enviar ${meta.titulo.toLowerCase()}`} />
      </div>

      <Desplegable id={idPanel} abierto={abierto}>
        <div className="tuc-msj-cuerpo">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 12 }}>
              {meta.cuando && (
                <Selector label="Cuándo" valor={msj.cuando} opciones={meta.cuando} onChange={x => onCambio({ cuando: x })} style={{ flex: '1 1 150px', marginBottom: 0 }} />
              )}
              <div>
                <div className="tuc-rotulo" style={{ marginBottom: 8 }}>Por dónde</div>
                <div role="group" aria-label="Canales de este mensaje" style={{ display: 'flex', gap: 6 }}>
                  {([['wa', 'WhatsApp', MessageCircle], ['email', 'Email', Mail]] as [Canal, string, LucideIcon][]).map(([c, l, I]) => {
                    const a = msj.canales.includes(c)
                    return (
                      <button key={c} type="button" aria-pressed={a} onClick={() => toggleCanal(c)} className="rv-chip rv-chip--borde tuc-canal">
                        <I size={14} aria-hidden />{l}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
            <div className="rv-campo">
              <label htmlFor={`${idPanel}-tx`}>Mensaje</label>
              <textarea id={`${idPanel}-tx`} ref={area} value={msj.texto} onChange={e => onCambio({ texto: e.target.value })} rows={5} maxLength={600} className="rv-textarea" />
            </div>
            <div className="tuc-ayuda" style={{ margin: '8px 0 6px' }}>Sumar un dato:</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {VARIABLES.map(n => (
                <button key={n} type="button" onClick={() => insertar(n)} aria-label={`Insertar ${n}`} className="rv-chip rv-chip--borde rv-num">{`{${n}}`}</button>
              ))}
            </div>
            {msj.texto !== original && (
              <button type="button" onClick={() => onCambio({ texto: original })} className="tuc-link" style={{ marginTop: 10 }}>
                <RotateCcw size={12} aria-hidden /> Volver al texto sugerido
              </button>
            )}
          </div>
          <AsiLeLlega texto={msj.texto} ejemplo={ejemplo} firma={firma ? negocio : undefined} />
        </div>
      </Desplegable>
    </div>
  )
}

/** El mensaje con los datos de ejemplo puestos. Un {dato} que no existe queda en rojo. */
function AsiLeLlega({ texto, ejemplo, firma }: { texto: string; ejemplo: Record<string, string>; firma?: string }) {
  return (
    <div className="tuc-asi">
      <div className="tuc-rotulo">Así le llega</div>
      <p>
        {texto.split(/(\{[a-z]+\})/g).map((p, i) => {
          const m = /^\{([a-z]+)\}$/.exec(p)
          return !m ? <span key={i}>{p}</span> : ejemplo[m[1]] ? <span key={i}>{ejemplo[m[1]]}</span> : <span key={i} style={{ color: 'var(--color-error)' }}>{p}</span>
        })}
        {firma && `\n— ${firma}`}
      </p>
    </div>
  )
}

/** Cómo vino la confirmación de hoy, en una línea, y el primero al que le falta. */
function Hoy({ voz, turnos, sinConfirmar, nombreDe, onAbrir }: {
  voz: Voz; turnos: number; sinConfirmar: Turno[]; nombreDe: (clienteId: string) => string; onAbrir: (t: Turno) => void
}) {
  const primero = sinConfirmar[0]
  return (
    <SecCard titulo="Hoy">
      <div className="tuc-hoy">
        <span>{primero
          ? <>{sinConfirmar.length === 1 ? 'Falta confirmar' : `Faltan confirmar ${sinConfirmar.length}. Primero,`} {nombreDe(primero.clienteId)}, <span className="rv-num">{horaTxt(primero.inicio)}</span>.</>
          : turnos ? 'Todos confirmaron.' : `Hoy no hay ${voz.turnos}.`}</span>
        {primero && <BotonBorde onClick={() => onAbrir(primero)}>Ver el {voz.turno}</BotonBorde>}
      </div>
    </SecCard>
  )
}

// ─── Negocio real ────────────────────────────────────────────────────────────

/** Qué pasa con el recordatorio por WhatsApp según cómo va la plantilla en Meta. */
export function estadoPlantillaTxt(p: { estado: string; motivo: string | null } | null): string {
  if (!p) return 'Todavía no se creó el mensaje en Meta: guardá de nuevo. Mientras tanto, sale por email.'
  if (p.estado === 'APPROVED') return 'Meta aprobó el mensaje: el recordatorio sale por WhatsApp.'
  if (p.estado === 'REJECTED') return `Meta rechazó el mensaje${p.motivo ? ` (${p.motivo})` : ''}: el recordatorio sale por email. Escribinos y lo revisamos.`
  if (p.estado === 'PAUSED' || p.estado === 'DISABLED') return 'Meta pausó el mensaje: el recordatorio sale por email mientras tanto.'
  return 'Meta está revisando el mensaje (suele tardar unos minutos). Mientras tanto, el recordatorio sale por email.'
}

/** "24 h" o "2 días". */
const horasTxt = (h: number) => (h >= 48 && h % 24 === 0 ? `${h / 24} días` : `${h} h`)

function MensajesReal({ rubro, avisar, turnosHoy, nombreDe, onAbrir, real }: Props & { real: NonNullable<Props['real']> }) {
  const voz = vozDe(rubro)
  const fabrica = plantillasDeFabrica()
  const b = useBorrador<Plantillas>(() => textosAlAbrir(real.plantillas))
  const r = useBorrador<Recordatorio>(() => real.recordatorio)
  // Si hay un WhatsApp conectado (lo dice la tarjeta de WhatsApp Business) y cómo va la plantilla del recordatorio.
  const [waConectado, setWaConectado] = useState<boolean | null>(null)
  const [plantilla, setPlantilla] = useState<{ estado: string; motivo: string | null } | null>(null)
  const [vueltaPlantilla, setVueltaPlantilla] = useState(0)
  const pedirPlantilla = real.plantillaWhatsapp
  useEffect(() => {
    if (!waConectado) return
    let vivo = true
    pedirPlantilla().then(p => { if (vivo) setPlantilla(p) }, () => { /* sin el estado, la tarjeta igual dice que puede salir por email */ })
    return () => { vivo = false }
  }, [waConectado, pedirPlantilla, vueltaPlantilla])
  const [abierto, setAbierto] = useState<Plantilla | null>(null)
  const [guardando, setGuardando] = useState(false)
  // Los de después del turno, que con WhatsApp Business pueden salir solos (Meta revisa cada texto).
  const [auto, setAuto] = useState<Record<MensajeTurnoAuto, EstadoMensajeAuto> | null>(null)
  const [autoOcupado, setAutoOcupado] = useState<MensajeTurnoAuto | null>(null)
  useEffect(() => {
    if (!waConectado) { setAuto(null); return }
    let vivo = true
    getMensajesAuto().then(r => { if (vivo) setAuto(r.mensajes) }, () => {})
    return () => { vivo = false }
  }, [waConectado])
  const actualizarAuto = (id: MensajeTurnoAuto, m: EstadoMensajeAuto) => setAuto(a => (a ? { ...a, [id]: m } : a))
  const mandarARevision = async (id: MensajeTurnoAuto) => {
    setAutoOcupado(id)
    try {
      // El mismo texto queda también para mandarlo a mano desde el turno.
      if (b.cambiado) {
        const cambiadas = Object.fromEntries(PLANTILLAS.map(p => p.id).filter(x => b.v[x].trim() && b.v[x] !== fabrica[x]).map(x => [x, b.v[x]])) as Partial<Plantillas>
        await real.onGuardar(cambiadas)
        b.guardar()
      }
      const { mensaje } = await revisionMensajeAuto(id, b.v[id])
      actualizarAuto(id, mensaje)
      avisar('Enviado a revisión de Meta', mensaje.anterior
        ? 'Suele tardar unos minutos, a veces un día. Mientras tanto sale el mensaje que ya tenías aprobado.'
        : 'Suele tardar unos minutos, a veces un día. Cuando lo apruebe, ya puede salir solo.')
    } catch (e) {
      avisar('No se pudo enviar a revisión', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    } finally { setAutoOcupado(null) }
  }
  const activarAuto = async (id: MensajeTurnoAuto, activo: boolean) => {
    setAutoOcupado(id)
    try {
      const { mensaje } = await activarMensajeAuto(id, activo)
      actualizarAuto(id, mensaje)
      avisar(activo ? 'Sale solo' : 'Ya no sale solo', activo ? 'Por tu WhatsApp Business, de 9 a 21 h, una vez por turno.' : 'Lo seguís pudiendo mandar a mano desde el turno.')
    } catch (e) {
      avisar('No se pudo cambiar', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    } finally { setAutoOcupado(null) }
  }
  const ejemplo: Record<string, string> = {
    nombre: 'Ana', servicio: (real.servicio ?? rubro.servicios[0].nombre).toLowerCase(), cuando: 'mañana a las 15:30',
    negocio: real.negocio, link: real.enlaceReserva(),
  }

  const deHoy = turnosHoy.filter(t => t.estado !== 'cancelado')
  const sinConfirmar = deHoy.filter(t => t.estado === 'pendiente').sort((a, b) => a.inicio - b.inicio)

  const guardar = async () => {
    // Solo van las que cambió el dueño: si mañana cambia un texto de fábrica, le llega a quien no tocó el suyo.
    setGuardando(true)
    if (r.cambiado) {
      try { await real.onRecordatorio(r.v) } catch (e) {
        setGuardando(false)
        avisar('No se guardó el recordatorio', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
        return
      }
      r.guardar()
      if (r.v.canal === 'WHATSAPP') setVueltaPlantilla(n => n + 1)
    }
    if (!b.cambiado) {
      setGuardando(false)
      avisar('Recordatorio guardado', r.v.canal === 'EMAIL' ? `Sale ${horasTxt(r.v.horas)} antes de cada ${voz.turno} confirmado, a quien dejó su email.`
        : r.v.canal === 'WHATSAPP' ? 'Meta revisa el mensaje (suele tardar unos minutos). Mientras tanto, sale por email.' : 'No se manda ningún recordatorio.')
      return
    }
    const cambiadas = Object.fromEntries(PLANTILLAS.map(p => p.id).filter(id => b.v[id].trim() && b.v[id] !== fabrica[id]).map(id => [id, b.v[id]])) as Partial<Plantillas>
    try { await real.onGuardar(cambiadas) } catch (e) {
      setGuardando(false)
      avisar('No se guardaron los mensajes', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
      return
    }
    setGuardando(false)
    b.guardar()
    avisar('Mensajes guardados', `Ya los usás desde cada ${voz.turno}: tocá WhatsApp en el detalle.`)
  }
  const vacio = PLANTILLAS.find(p => !b.v[p.id].trim())

  return (
    <div className="rv-pagina rv-pagina--form">
      <style>{CSS}</style>
      <Encabezado titulo="Recordatorios y mensajes" />

      <div className="tuc-partes tuf-tablero">
        <Hoy voz={voz} turnos={deHoy.length} sinConfirmar={sinConfirmar} nombreDe={nombreDe} onAbrir={onAbrir} />

        <Parte titulo="Avisos automáticos" bajada="Salen solos.">
          <SecCard titulo="Recordatorio automático" bajada={`Antes de cada ${voz.turno} confirmado, con el link para cancelar o cambiar.`}>
            <div role="radiogroup" aria-label="Por dónde sale el recordatorio" className="tuc-canales">
              {([
                ['NINGUNO', 'Sin recordatorio', ''],
                ['EMAIL', 'Por email', 'Gratis, a quien dejó su email.'],
              ] as const).map(([id, titulo, ayuda]) => (
                <button key={id} type="button" role="radio" aria-checked={r.v.canal === id} onClick={() => r.set('canal', id)} className="tuc-canal-op">
                  <b>{titulo}</b>{ayuda && <span>{ayuda}</span>}
                </button>
              ))}
              {waConectado ? (
                <button type="button" role="radio" aria-checked={r.v.canal === 'WHATSAPP'} onClick={() => r.set('canal', 'WHATSAPP')} className="tuc-canal-op">
                  <b>Por WhatsApp</b><span>Meta cobra cada mensaje a tu cuenta. A quien no tenga un celular válido, le llega por email.</span>
                </button>
              ) : (
                <div className="tuc-canal-op" aria-disabled="true">
                  <b>Por WhatsApp</b>
                  <span>{waConectado === null ? 'Mirando si tenés WhatsApp conectado…' : 'Primero conectá tu WhatsApp Business, más abajo. Meta cobra cada mensaje a tu cuenta.'}</span>
                </div>
              )}
            </div>
            {r.v.canal === 'WHATSAPP' && !r.cambiado && <p className="rv-ayuda" role="status" style={{ margin: '12px 0 0' }}>{estadoPlantillaTxt(plantilla)}</p>}
            <Desplegable abierto={r.v.canal !== 'NINGUNO'}>
              <Selector label="Cuándo sale" valor={r.v.horas} onChange={x => r.set('horas', x)} style={{ paddingTop: 16, marginBottom: 0, maxWidth: 260 }}
                opciones={[48, 24, 12, 3, 2].map(h => ({ id: h, label: `${horasTxt(h)} antes` }))} />
            </Desplegable>
          </SecCard>
          <QueAvisa voz={voz} conEquipo={real.conEquipo} avisos={real.avisos} onGuardar={real.onAvisos} avisar={avisar} />
        </Parte>

        <Parte titulo="Mensajes por WhatsApp" bajada={<>Los mandás vos, con el botón WhatsApp de cada {voz.turno}.{waConectado ? ` Los de después del ${voz.turno} también pueden salir solos.` : ''}</>}>
          {([[`Antes del ${voz.turno}`, false], [`Después del ${voz.turno}`, true]] as const).map(([titulo, despues]) => (
            <div key={titulo} className="tuc-msjs" role="group" aria-label={titulo}>
              <h3>{titulo}</h3>
              {PLANTILLAS.filter(p => esAuto(p.id) === despues).map(p => (
                <PlantillaWA key={p.id} id={p.id} titulo={p.titulo} ayuda={p.ayuda} texto={b.v[p.id]} original={fabrica[p.id]} abierto={abierto === p.id}
                  onAbrir={() => setAbierto(a => (a === p.id ? null : p.id))} onCambio={x => b.set(p.id, x)} ejemplo={ejemplo}
                  solo={waConectado ? <SaleSolo id={p.id} texto={b.v[p.id]} auto={auto} ocupado={autoOcupado === p.id} turno={voz.turno}
                    onRevision={() => void mandarARevision(p.id as MensajeTurnoAuto)} onActivo={v => void activarAuto(p.id as MensajeTurnoAuto, v)} /> : undefined} />
              ))}
            </div>
          ))}
        </Parte>

        <Parte titulo="Tu WhatsApp">
          {/* Orbi para el dueño, por el WhatsApp de Órbita. Solo la ven el dueño y los administradores (la API les contesta a ellos). */}
          <ManejaPorWhatsapp modulo="turnos" onToast={m => avisar(m, '')} onVerPlan={real.onVerPlan} />
          <WhatsappTurnos avisar={avisar} onConectado={setWaConectado} />
          {waConectado && <OrbiTurnos avisar={avisar} />}
        </Parte>
      </div>

      {/* Como Horarios: con un motivo, el botón de guardar queda apagado y se dice por qué. */}
      <BarraGuardar cambiado={b.cambiado || r.cambiado} onDescartar={() => { b.descartar(); r.descartar() }} onGuardar={() => { void guardar() }}
        motivo={guardando ? 'Guardando…' : vacio ? `“${vacio.titulo}” no puede quedar vacío.` : undefined} />
    </div>
  )
}

const DISPARO: Record<MensajeTurnoAuto, (turno: string) => string> = {
  completado: t => `cuando marcás el ${t} como atendido`,
  ausente: t => `cuando marcás que no vino a su ${t}`,
  cancelado: t => `cuando se cancela el ${t}`,
}
const esAuto = (id: Plantilla): id is MensajeTurnoAuto => id in DISPARO

/**
 * Si un mensaje de después del turno sale solo por el WhatsApp Business del negocio. Cada texto distinto lo revisa
 * Meta antes de dejarlo salir: el que se escribe acá se manda con "Enviar a revisión de Meta", y hasta que Meta lo
 * aprueba sale el anterior aprobado (o ninguno). Los de antes del turno no salen solos: para eso está el recordatorio.
 */
function SaleSolo({ id, texto, auto, ocupado, turno, onRevision, onActivo }: {
  id: Plantilla; texto: string; auto: Record<MensajeTurnoAuto, EstadoMensajeAuto> | null; ocupado: boolean; turno: string
  onRevision: () => void; onActivo: (v: boolean) => void
}) {
  if (!esAuto(id)) return null
  if (!auto) return <p className="rv-ayuda tuc-solo" style={{ marginBottom: 0 }}>Revisando si sale solo…</p>
  const m = auto[id]
  const distinto = texto.trim() !== (m.texto ?? '').trim()
  const estado = m.plantilla?.estado
  const aprobado = estado === 'APPROVED'
  let txt: string
  if (!m.texto) txt = 'Para que salga solo, Meta tiene que revisar el texto (suele tardar unos minutos, a veces un día).'
  else if (distinto) txt = `Cambiaste el texto: Meta lo tiene que revisar. ${(aprobado || m.anterior) && estado !== 'REJECTED' ? 'Mientras tanto sale el que ya está aprobado.' : 'Hasta que lo apruebe, no sale solo.'}`
  else if (estado === 'REJECTED') txt = `Meta no lo aprobó${m.plantilla?.motivo ? ` (${m.plantilla.motivo})` : ''}. Cambiá el texto y mandalo de nuevo.`
  else if (aprobado) txt = m.activo ? `Aprobado por Meta: sale solo ${DISPARO[id](turno)}, de 9 a 21 h.` : 'Aprobado por Meta. Prendé “Mandarlo solo” para que salga.'
  else txt = m.anterior ? 'Meta lo está revisando. Mientras tanto sale el que ya tenías aprobado.' : 'Meta lo está revisando (suele tardar unos minutos, a veces un día). Hasta que lo apruebe, no sale solo.'
  return (
    <div className="tuc-solo">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>Mandarlo solo</span>
        <Switch on={m.activo} disabled={ocupado || (!m.activo && !m.texto)} onChange={onActivo} label={`Mandar solo: ${m.activo ? 'prendido' : 'apagado'}`} />
      </div>
      <p className="rv-ayuda" role="status" style={{ margin: '6px 0 0' }}>{txt}</p>
      {(!m.texto || distinto || estado === 'REJECTED') && (
        <Boton variant="outline" size="sm" onClick={onRevision} disabled={ocupado || !texto.trim()} style={{ marginTop: 10 }}>{ocupado ? 'Enviando…' : 'Enviar a revisión de Meta'}</Boton>
      )}
    </div>
  )
}

function PlantillaWA({ id, titulo, ayuda, texto, original, abierto, onAbrir, onCambio, ejemplo, solo }: {
  id: Plantilla; titulo: string; ayuda: string; texto: string; original: string; abierto: boolean; onAbrir: () => void
  onCambio: (texto: string) => void; ejemplo: Record<string, string>
  /** Con WhatsApp Business: si sale solo y cómo va en Meta (SaleSolo). */
  solo?: ReactNode
}) {
  const area = useRef<HTMLTextAreaElement>(null)
  const idPanel = `tuc-wa-${id}`
  const insertar = (nombre: string) => {
    const el = area.current
    const token = `{${nombre}}`
    const ini = el?.selectionStart ?? texto.length
    const fin = el?.selectionEnd ?? texto.length
    onCambio(texto.slice(0, ini) + token + texto.slice(fin))
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(ini + token.length, ini + token.length) })
  }
  return (
    <div role="group" aria-label={titulo} className="rv-card tuc-msj" data-on="true" data-abierto={abierto}>
      <div className="tuc-msj-fila">
        <button type="button" onClick={onAbrir} aria-expanded={abierto} aria-controls={idPanel} className="tuc-msj-cab">
          <span><b>{titulo}</b><small>{ayuda}</small></span>
          <ChevronDown size={16} aria-hidden className="tuc-msj-flecha" />
        </button>
      </div>
      <Desplegable id={idPanel} abierto={abierto}>
        <div className="tuc-msj-cuerpo">
          <div style={{ minWidth: 0 }}>
            <div className="rv-campo">
              <label htmlFor={`${idPanel}-tx`}>Mensaje</label>
              <textarea id={`${idPanel}-tx`} ref={area} value={texto} onChange={e => onCambio(e.target.value)} rows={5} maxLength={600} className="rv-textarea" />
            </div>
            <div className="tuc-ayuda" style={{ margin: '8px 0 6px' }}>Sumar un dato:</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {VARIABLES_WA.map(n => (
                <button key={n} type="button" onClick={() => insertar(n)} aria-label={`Insertar ${n}`} className="rv-chip rv-chip--borde rv-num">{`{${n}}`}</button>
              ))}
            </div>
            {texto !== original && (
              <button type="button" onClick={() => onCambio(original)} className="tuc-link" style={{ marginTop: 10 }}>
                <RotateCcw size={12} aria-hidden /> Volver al texto sugerido
              </button>
            )}
            {solo}
          </div>
          <AsiLeLlega texto={texto} ejemplo={ejemplo} />
        </div>
      </Desplegable>
    </div>
  )
}
