// Recordatorios y mensajes automáticos. Es lo que más valor le da a un
// negocio de turnos (baja las ausencias). La pantalla es un chat
// (ChatMensajes.tsx): cada globo es un mensaje, con los datos de ejemplo del
// rubro puestos, y al tocarlo se cambia qué dice, cuándo y por dónde sale.
//
// En un negocio real se ve lo que pasa de verdad: el recordatorio automático,
// con el texto fijo que manda la API, y los mensajes de WhatsApp que el dueño
// manda desde cada turno (datos/mensajes.ts). Con WhatsApp Business conectado,
// los de después del turno también pueden salir solos, con el texto revisado
// por Meta (SaleSolo). Al costado, los correos que manda Órbita (QueAvisa).
import { useEffect, useState } from 'react'
import { temaDe } from '@/modules/turnos/storefront/tema'
import { recursosDe, CLIENTES, horaTxt, type Turno } from '@/modules/turnos/datos'
import { Encabezado, SecCard, Chip, FilaSwitch, Campo, BotonBorde, Boton, type PropsTab } from './ui'
import { BarraGuardar, useBorrador } from '@/design-system/reservas/piezas'
import { vozDe, subdominioDe, type Voz } from './datos'
import { PLANTILLAS, VARIABLES as VARIABLES_WA, plantillasDeFabrica, textosAlAbrir, type Plantilla, type Plantillas } from '@/modules/turnos/datos/mensajes'
import type { Recordatorio } from '@/modules/turnos/datos/origen'
import WhatsappTurnos from './WhatsappTurnos'
import type { AvisosGuardados } from '@/modules/turnos/datos/avisos'
import QueAvisa from './QueAvisa'
import { ChatMensajes, TextoDelMensaje, type MensajeDelChat } from './ChatMensajes'
import { Ajuste, CSS_OPCIONES, Elegir, SiNo, Valor, con } from './opciones'
import { ManejaPorWhatsapp } from '@/modules/ventas/panel/reportes/components/ManejaPorWhatsapp'
import { activarMensajeAuto, getMensajesAuto, revisionMensajeAuto, type EstadoMensajeAuto, type MensajeTurnoAuto } from '@/lib/api'
import OrbiTurnos from './OrbiTurnos'

type Canal = 'wa' | 'email'
interface Mensaje { id: string; on: boolean; canales: Canal[]; cuando: string; texto: string }
interface Meta { id: string; titulo: string; /** El momento, si no se elige. */ momento: string; cuando?: { id: string; label: string }[] }

const DE_ENTRADA: Record<string, string> = { recordatorio: '24', recordatorio2: '2', extranamos: '30' }
const VARIABLES = ['nombre', 'servicio', 'fecha', 'hora', 'profesional', 'negocio', 'link'] as const

function metas(voz: Voz): Meta[] {
  return [
    { id: 'confirmacion', titulo: 'Confirmación de reserva', momento: 'Cuando reserva' },
    { id: 'recordatorio', titulo: 'Recordatorio', momento: '', cuando: [{ id: '48', label: '2 días antes' }, { id: '24', label: '24 horas antes' }, { id: '12', label: '12 horas antes' }] },
    { id: 'recordatorio2', titulo: 'Último aviso', momento: '', cuando: [{ id: '3', label: '3 horas antes' }, { id: '2', label: '2 horas antes' }, { id: '1', label: '1 hora antes' }] },
    { id: 'cancelacion', titulo: 'Aviso de cancelación', momento: 'Si se cancela' },
    { id: 'espera', titulo: 'Se liberó un lugar', momento: 'Si se libera un lugar' },
    { id: 'extranamos', titulo: `Te extrañamos, para ${voz.clientes} que no vuelven`, momento: '', cuando: [{ id: '30', label: 'A los 30 días' }, { id: '45', label: 'A los 45 días' }, { id: '60', label: 'A los 60 días' }, { id: '90', label: 'A los 90 días' }] },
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

const CSS = CSS_OPCIONES + `
  .tuc-hoy { display: flex; align-items: center; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; margin-bottom: 16px; font-size: 14px; line-height: 1.5; }
  .tuc-hoy b { font-weight: 600; color: var(--color-text); }
  /* Tu número y Orbi: una tarjeta al lado de la otra, abajo del chat. */
  .tuc-numeros { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); align-items: start; gap: 16px 20px; margin-top: 24px; }
  .tuc-numeros > * { min-width: 0; margin: 0; }
`

/** Qué sale primero al abrir: lo que más ausencias evita. */
const PRIMERO = { demo: 'recordatorio', real: 'automatico' }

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
        cuando: DE_ENTRADA[m.id] ?? '', texto: tx[m.id],
      })),
    }
  })
  const v = b.v
  const setMsj = (id: string, m: Partial<Mensaje>) => b.set('mensajes', v.mensajes.map(x => x.id === id ? { ...x, ...m } : x))

  const quien = recursosDe(rubro)[0].nombre
  const ejemplo: Record<string, string> = {
    nombre: CLIENTES[0].nombre.split(' ')[0], servicio: rubro.servicios[0].nombre.toLowerCase(), fecha: 'sábado 27/09', hora: '15:30',
    profesional: quien, negocio: t.nombre, link: `${subdominioDe(t.nombre)}.orbita.site/t/8KQ2`,
  }

  const sinConfirmar = faltanConfirmar(turnosHoy)

  const originales = textos(voz)
  const chat = lista.flatMap((m): MensajeDelChat[] => {
    const msj = v.mensajes.find(x => x.id === m.id)
    if (!msj) return []
    const canales = msj.canales.filter(c => v[c])
    const sale = msj.on && canales.length > 0
    return [{
      id: m.id, titulo: m.titulo, cuando: m.cuando?.find(c => c.id === msj.cuando)?.label ?? m.momento, sale,
      texto: v.firma ? `${msj.texto}\n— ${t.nombre}` : msj.texto,
      pie: sale ? `Sale solo por ${canales.map(c => (c === 'wa' ? 'WhatsApp' : 'email')).join(' y ')}` : 'No sale',
      editor: <>
        <SiNo nombre="¿Sale solo?" on={msj.on} onChange={x => setMsj(m.id, { on: x })} />
        {msj.on && <>
          <Ajuste nombre="Por dónde">
            <div className="tur-ops">
              {([['wa', 'WhatsApp'], ['email', 'Email']] as [Canal, string][]).map(([c, l]) => (
                <button key={c} type="button" className="tur-op" aria-pressed={msj.canales.includes(c)}
                  onClick={() => setMsj(m.id, { canales: msj.canales.includes(c) ? msj.canales.filter(x => x !== c) : [...msj.canales, c] })}>{l}</button>
              ))}
            </div>
          </Ajuste>
          {m.cuando && <Elegir nombre="Cuándo" valor={msj.cuando} opciones={m.cuando} onChange={x => setMsj(m.id, { cuando: x })} />}
        </>}
        <TextoDelMensaje texto={msj.texto} original={originales[m.id]} datos={VARIABLES} onCambio={x => setMsj(m.id, { texto: x })} />
      </>,
    }]
  })

  return (
    <div className="rv-pagina rv-pagina--form">
      <style>{CSS}</style>
      <Encabezado titulo="Recordatorios y mensajes" />

      <div className="tuf-tablero">
        <Hoy voz={voz} sinConfirmar={sinConfirmar} nombreDe={nombreDe} onAbrir={onAbrir} />
        <ChatMensajes mensajes={chat} ejemplo={ejemplo} inicial={PRIMERO.demo}>
          <SecCard titulo="Por dónde salen">
            <FilaSwitch titulo="WhatsApp" on={v.wa} onChange={x => b.set('wa', x)}>
              <Campo label="Número que envía" value={v.numero} onChange={x => b.set('numero', x)} prefijo="+54" mono sufijo={<Chip tono="ok">Verificado</Chip>} style={{ marginBottom: 0, maxWidth: 380 }} />
            </FilaSwitch>
            <FilaSwitch titulo="Email" on={v.email} onChange={x => b.set('email', x)} />
            <FilaSwitch titulo={`Firmar con el nombre de ${t.nombre}`} on={v.firma} onChange={x => b.set('firma', x)} />
          </SecCard>
        </ChatMensajes>
      </div>

      <BarraGuardar cambiado={b.cambiado} onDescartar={b.descartar} onGuardar={() => { b.guardar(); avisar('Mensajes guardados', 'Es una demo: no se envía nada.') }} />
    </div>
  )
}

const faltanConfirmar = (hoy: Turno[]) => hoy.filter(t => t.estado === 'pendiente').sort((a, b) => a.inicio - b.inicio)

/** A quién le falta confirmar su turno de hoy. Si confirmaron todos, no se muestra. */
function Hoy({ voz, sinConfirmar, nombreDe, onAbrir }: { voz: Voz; sinConfirmar: Turno[]; nombreDe: (clienteId: string) => string; onAbrir: (t: Turno) => void }) {
  const primero = sinConfirmar[0]
  if (!primero) return null
  return (
    <div className="tuf-pieza tuc-hoy" data-ayuda="mensajes-hoy">
      <span><b>{sinConfirmar.length === 1 ? 'Hoy falta confirmar uno.' : `Hoy faltan confirmar ${sinConfirmar.length}.`}</b> {nombreDe(primero.clienteId)}, <span className="rv-num">{horaTxt(primero.inicio)}</span>.</span>
      <BotonBorde onClick={() => onAbrir(primero)}>Ver el {voz.turno}</BotonBorde>
    </div>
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

/** "24 horas" o "2 días". */
const horasTxt = (h: number) => (h >= 48 && h % 24 === 0 ? `${h / 24} días` : h === 1 ? '1 hora' : `${h} horas`)

/** Lo que dice el recordatorio que sale solo: lo escribe la API (whatsapp/plantillas.ts y reservas-avisos.service.ts), acá solo se muestra. */
const textoAutomatico = (turno: string) =>
  `Hola {nombre}, te recordamos tu ${turno} en {negocio}: {servicio}, {cuando}. Si no podés ir, cancelalo o cambialo desde el botón, así el lugar le queda a otra persona.`

const MOMENTO: Record<Plantilla, (turno: string) => string> = {
  pendiente: () => 'Cuando reserva', confirmado: t => `Antes del ${t}`, completado: t => `Después del ${t}`, ausente: () => 'Si no vino', cancelado: () => 'Si se cancela',
}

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

  const sinConfirmar = faltanConfirmar(turnosHoy)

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

  const { canal, horas } = r.v
  const recordatorio: MensajeDelChat = {
    id: 'automatico', titulo: 'Recordatorio automático', cuando: canal === 'NINGUNO' ? `Antes del ${voz.turno}, solo` : `${horasTxt(horas)} antes`,
    texto: textoAutomatico(voz.turno), sale: canal !== 'NINGUNO', pie: canal === 'NINGUNO' ? 'No sale' : `Sale solo por ${canal === 'EMAIL' ? 'email' : 'WhatsApp'}`,
    editor: <>
      <Elegir nombre="Cómo sale" valor={canal} onChange={x => r.set('canal', x)}
        opciones={[{ id: 'NINGUNO', label: 'No sale' }, { id: 'EMAIL', label: 'Por email' }, { id: 'WHATSAPP', label: 'Por WhatsApp', apagada: !waConectado && canal !== 'WHATSAPP' }]}
        ayuda={canal === 'WHATSAPP' ? 'Meta cobra cada mensaje a tu cuenta. A quien no tenga un celular válido, le llega por email.'
          : waConectado === null ? 'Mirando si tenés WhatsApp conectado…'
            : waConectado ? 'Por email es gratis, a quien dejó el suyo.' : 'Por email es gratis. Por WhatsApp, primero conectá tu número, más abajo.'} />
      {canal === 'WHATSAPP' && !r.cambiado && <p role="status">{estadoPlantillaTxt(plantilla)}</p>}
      {canal !== 'NINGUNO' && <Valor nombre="Cuánto antes" valor={horas} opciones={con([48, 24, 12, 3, 2], horasTxt)} unidades={[{ id: 1, label: 'horas' }]} min={1} max={72} onChange={x => r.set('horas', x)} />}
      <p>El texto de este es fijo. Les llega a los {voz.turnos} confirmados, con el botón para cancelar o cambiar.</p>
    </>,
  }
  const mios = PLANTILLAS.map((p): MensajeDelChat => {
    const solo = esAuto(p.id) && !!auto?.[p.id].activo
    return {
      id: p.id, titulo: p.titulo, cuando: MOMENTO[p.id](voz.turno), texto: b.v[p.id], pie: solo ? 'Sale solo por WhatsApp' : 'Lo mandás vos',
      editor: <>
        <TextoDelMensaje texto={b.v[p.id]} original={fabrica[p.id]} datos={VARIABLES_WA} onCambio={x => b.set(p.id, x)} />
        {waConectado && esAuto(p.id)
          ? <SaleSolo id={p.id} texto={b.v[p.id]} auto={auto} ocupado={autoOcupado === p.id} turno={voz.turno}
              onRevision={() => void mandarARevision(p.id as MensajeTurnoAuto)} onActivo={x => void activarAuto(p.id as MensajeTurnoAuto, x)} />
          : <p>Lo mandás con el botón WhatsApp de cada {voz.turno}.{esAuto(p.id) ? ' Si conectás tu número, más abajo, también puede salir solo.' : ''}</p>}
      </>,
    }
  })
  const chat = [...mios.slice(0, 2), recordatorio, ...mios.slice(2)]

  return (
    <div className="rv-pagina rv-pagina--form">
      <style>{CSS}</style>
      <Encabezado titulo="Recordatorios y mensajes" />

      <div className="tuf-tablero">
        <Hoy voz={voz} sinConfirmar={sinConfirmar} nombreDe={nombreDe} onAbrir={onAbrir} />
        <ChatMensajes mensajes={chat} ejemplo={ejemplo} inicial={PRIMERO.real}>
          <QueAvisa voz={voz} conEquipo={real.conEquipo} avisos={real.avisos} onGuardar={real.onAvisos} avisar={avisar} />
        </ChatMensajes>
        <div className="tuc-numeros">
          <WhatsappTurnos avisar={avisar} onConectado={setWaConectado} />
          {waConectado && <OrbiTurnos avisar={avisar} />}
          {/* Orbi para el dueño, por el WhatsApp de Órbita. Solo la ven el dueño y los administradores (la API les contesta a ellos). */}
          <ManejaPorWhatsapp modulo="turnos" onToast={m => avisar(m, '')} onVerPlan={real.onVerPlan} />
        </div>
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
  id: MensajeTurnoAuto; texto: string; auto: Record<MensajeTurnoAuto, EstadoMensajeAuto> | null; ocupado: boolean; turno: string
  onRevision: () => void; onActivo: (v: boolean) => void
}) {
  if (!auto) return <p>Revisando si sale solo…</p>
  const m = auto[id]
  const distinto = texto.trim() !== (m.texto ?? '').trim()
  const estado = m.plantilla?.estado
  const aprobado = estado === 'APPROVED'
  let txt: string
  if (!m.texto) txt = 'Para que salga solo, Meta tiene que revisar el texto (suele tardar unos minutos, a veces un día).'
  else if (distinto) txt = `Cambiaste el texto: Meta lo tiene que revisar. ${(aprobado || m.anterior) && estado !== 'REJECTED' ? 'Mientras tanto sale el que ya está aprobado.' : 'Hasta que lo apruebe, no sale solo.'}`
  else if (estado === 'REJECTED') txt = `Meta no lo aprobó${m.plantilla?.motivo ? ` (${m.plantilla.motivo})` : ''}. Cambiá el texto y mandalo de nuevo.`
  else if (aprobado) txt = m.activo ? `Aprobado por Meta: sale solo ${DISPARO[id](turno)}, de 9 a 21 h.` : 'Aprobado por Meta. Elegí “Sale solo” para que salga.'
  else txt = m.anterior ? 'Meta lo está revisando. Mientras tanto sale el que ya tenías aprobado.' : 'Meta lo está revisando (suele tardar unos minutos, a veces un día). Hasta que lo apruebe, no sale solo.'
  return (
    <div>
      <Elegir nombre="Cómo sale" valor={m.activo ? 'solo' : 'vos'} onChange={x => { if (!ocupado) onActivo(x === 'solo') }}
        opciones={[{ id: 'vos', label: 'Lo mandás vos' }, { id: 'solo', label: 'Sale solo', apagada: !m.activo && !m.texto }]} ayuda={<span role="status">{txt}</span>} />
      {(!m.texto || distinto || estado === 'REJECTED') && (
        <Boton variant="outline" size="sm" onClick={onRevision} disabled={ocupado || !texto.trim()} style={{ marginTop: 12 }}>{ocupado ? 'Enviando…' : 'Enviar a revisión de Meta'}</Boton>
      )}
    </div>
  )
}
