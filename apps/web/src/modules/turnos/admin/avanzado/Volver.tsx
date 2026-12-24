// Te toca volver: cada servicio con "volver cada N días" (pestañas, uñas, un
// corte). Pasado ese tiempo desde la última visita, si no volvió ni tiene otro
// turno, le llega un WhatsApp con el link para reservar (de 10 a 20 h, una vez
// por visita). Hace falta la plantilla aprobada por Meta en el WhatsApp del
// negocio; sin ella, la lista igual se ve acá y se le escribe a mano.
import { Cargando } from '@/design-system/reservas/Cargando'
import { useEffect, useState } from 'react'
import { CalendarClock, MessageCircle, Users, Wand2 } from 'lucide-react'
import { Boton, ShellFuncion, SecCard, VistaCliente } from './ui'
import { servicioBase } from './datosAvanzado'
import { useAvanzadoReal } from './avanzadoReal'
import { AVANZADO_DE_FABRICA, diasSugeridos, type Mantenimiento } from '@/modules/turnos/datos/avanzado'
import { enlaceWhatsApp } from '@/modules/turnos/datos/mensajes'
import { useOrigenTurnos } from '@/modules/turnos/datos/origen'
import { useNegocioDemo } from '@/modules/turnos/datos/negocio'
import type { ParaVolver } from '@/lib/reservasApi/tipos'
import type { PropsFuncion } from './tipos'
import { pluralCliente } from '../Clientes'

const OPCIONES = [7, 14, 21, 28, 30, 45, 60, 90, 120, 180, 365]
const tiempo = (d: number) => (d >= 60 && d % 30 === 0 ? `${d / 30} meses` : d % 7 === 0 ? (d === 7 ? '1 semana' : `${d / 7} semanas`) : `${d} días`)
const cada = (d: number) => (d === 7 ? 'Cada semana' : d === 30 ? 'Cada mes' : d === 365 ? 'Cada año' : `Cada ${tiempo(d)}`)
const fechaCorta = (iso: string) => { const [, m, d] = iso.split('-'); return `${Number(d)}/${Number(m)}` }

type Plantilla = { estado: string; motivo: string | null } | null

export default function Volver(p: PropsFuncion) {
  const real = useAvanzadoReal()
  const origen = useOrigenTurnos()
  const escritura = origen.tipo === 'api' ? origen.avanzado : undefined
  const [m, setM] = useState<Mantenimiento>(() => real.config?.mantenimiento ?? AVANZADO_DE_FABRICA.mantenimiento)
  const [plantilla, setPlantilla] = useState<Plantilla | 'sin-whatsapp' | undefined>(undefined)
  const [lista, setLista] = useState<ParaVolver[] | null>(null)
  const servicios = real.servicios.filter(s => !s.pausado)

  useEffect(() => {
    if (!escritura) return
    escritura.plantillaVolver().then(setPlantilla, () => setPlantilla('sin-whatsapp'))
    escritura.paraVolver().then(setLista, () => setLista([]))
  }, [escritura])

  const ponerDias = (id: string, dias: number) => setM(x => {
    const nuevos = { ...x.dias }
    if (dias) nuevos[id] = dias; else delete nuevos[id]
    return { ...x, dias: nuevos }
  })
  const sugerir = () => setM(x => {
    const dias = { ...x.dias }
    for (const s of servicios) { const n = diasSugeridos(s.nombre); if (n && !dias[s.id]) dias[s.id] = n }
    return { ...x, dias }
  })

  const crearPlantilla = async () => {
    if (!escritura) return
    try { setPlantilla(await escritura.crearPlantillaVolver()) } catch { setPlantilla('sin-whatsapp') }
  }

  const guardar = async () => {
    try {
      await real.guardar({ mantenimiento: { ...m, activa: real.config?.mantenimiento.activa ?? false } })
      p.avisar?.('Cambios guardados', real.deVerdad ? 'Los avisos van a salir con estos tiempos.' : 'Es una demo: quedan solo en esta pantalla.')
    } catch (e) {
      p.avisar?.('No se pudo guardar', e instanceof Error ? e.message : 'Probá de nuevo en un rato.')
    }
  }

  // Al prenderlo con la API, se pide a Meta la plantilla del mensaje (si ya está, no pasa nada).
  const onActivo = (v: boolean) => {
    p.onActivo(v)
    if (v && escritura && (plantilla === null || plantilla === undefined)) void crearPlantilla()
  }

  const conTiempo = servicios.filter(s => m.dias[s.id])
  const clientes = pluralCliente(p.rubro).toLowerCase()
  return (
    <ShellFuncion
      {...p}
      onActivo={onActivo}
      bajada={`Decile a cada servicio cada cuánto conviene volver. Cuando se cumple el tiempo y no reservó, le llega un WhatsApp con el link para elegir día. Lo que no vuelve solo, vuelve con un aviso.`}
      textoOn={`Los avisos salen solos por tu WhatsApp, de 10 a 20 h, una vez por visita. A tus ${clientes} con turno ya dado no les llega nada.`}
      onGuardar={guardar}
      guardando={real.guardando}
      preview={<Preview {...p} m={m} />}
    >
      <SecCard titulo="Cada cuánto vuelve" Icon={CalendarClock} badge={
        <Boton variant="outline" size="sm" icon={<Wand2 size={14} aria-hidden />} onClick={sugerir} disabled={servicios.length === 0}>Usar sugeridos</Boton>
      } bajada="Solo los servicios con un tiempo elegido mandan aviso.">
        <div style={{ display: 'grid', gap: 8 }}>
          {servicios.map(s => (
            <div key={s.id} style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <label htmlFor={`vv-${s.id}`} style={{ fontSize: 14, color: 'var(--color-text)', flex: '1 1 160px' }}>{s.nombre}</label>
              <select id={`vv-${s.id}`} className="rv-select" style={{ width: 'auto', minWidth: 160 }} value={m.dias[s.id] ?? 0} onChange={e => ponerDias(s.id, Number(e.target.value))}>
                <option value={0}>No avisar</option>
                {OPCIONES.map(d => <option key={d} value={d}>{cada(d)}</option>)}
                {m.dias[s.id] && !OPCIONES.includes(m.dias[s.id]) && <option value={m.dias[s.id]}>{cada(m.dias[s.id])}</option>}
              </select>
            </div>
          ))}
          {servicios.length === 0 && <p className="rv-ayuda" style={{ margin: 0 }}>Todavía no cargaste servicios.</p>}
        </div>
      </SecCard>

      <SecCard titulo="El mensaje de WhatsApp" Icon={MessageCircle} bajada="Meta revisa el mensaje una sola vez antes de dejarlo salir. Suele tardar minutos, a veces un día.">
        <EstadoPlantilla plantilla={escritura ? plantilla : 'demo'} onCrear={crearPlantilla} />
      </SecCard>

      <SecCard titulo={`A quiénes les toca volver`} Icon={Users} bajada="Los que ya pasaron su tiempo y no tienen otro turno. Podés escribirles vos también.">
        <ListaVolver lista={escritura ? lista : ejemplo(conTiempo.map(s => ({ id: s.id, nombre: s.nombre, dias: m.dias[s.id] })))} rubro={p.rubro} />
      </SecCard>
    </ShellFuncion>
  )
}

function EstadoPlantilla({ plantilla, onCrear }: { plantilla: Plantilla | 'sin-whatsapp' | 'demo' | undefined; onCrear: () => void }) {
  if (plantilla === undefined) return <p className="rv-ayuda" style={{ margin: 0 }}>Revisando…</p>
  if (plantilla === 'demo') return <p className="rv-ayuda" style={{ margin: 0 }}>En tu panel real se pide a Meta al prender la función.</p>
  if (plantilla === 'sin-whatsapp') return <p className="rv-ayuda" style={{ margin: 0 }}>Conectá tu WhatsApp en <b>Mensajes</b> para que los avisos salgan solos. Mientras tanto, la lista de abajo te muestra a quién escribirle.</p>
  if (plantilla === null) return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <p className="rv-ayuda" style={{ margin: 0, flex: '1 1 200px' }}>Todavía no está creado en tu WhatsApp.</p>
      <Boton variant="outline" size="sm" onClick={onCrear}>Crear el mensaje</Boton>
    </div>
  )
  const txt: Record<string, string> = {
    APPROVED: 'Aprobado: los avisos salen solos.',
    PENDING: 'Meta lo está revisando. Apenas lo apruebe, los avisos empiezan a salir.',
    IN_APPEAL: 'Meta lo está revisando de nuevo.',
    REJECTED: `Meta no lo aprobó${plantilla.motivo ? ` (${plantilla.motivo})` : ''}. Escribinos y lo revisamos.`,
    PAUSED: 'Meta lo pausó por un tiempo: puede ser que muchos lo marquen como no deseado.',
    DISABLED: 'Meta lo deshabilitó. Escribinos y lo revisamos.',
  }
  return <p className="rv-ayuda" style={{ margin: 0 }} role="status">{txt[plantilla.estado] ?? `Estado en Meta: ${plantilla.estado}.`}</p>
}

function ListaVolver({ lista, rubro }: { lista: ParaVolver[] | null; rubro: PropsFuncion['rubro'] }) {
  if (!lista) return <Cargando texto="Buscando a quiénes les toca…" />
  if (lista.length === 0) return <p className="rv-ayuda" style={{ margin: 0 }}>Por ahora nadie. Aparecen acá cuando se cumple su tiempo.</p>
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} aria-label={`A quiénes les toca volver en ${rubro.label}`}>
      {lista.map(x => {
        const texto = `Hola ${x.clienteNombre.split(' ')[0]}, ya pasaron ${tiempo(x.dias)} desde tu último ${x.servicioNombre.toLowerCase()}. ¿Reservamos el próximo?`
        const link = x.clienteTelefono ? enlaceWhatsApp(x.clienteTelefono, texto) : null
        return (
          <li key={x.reservaId} className="tua-item" style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'space-between', padding: '10px 12px' }}>
            <span style={{ minWidth: 0 }}>
              <b style={{ display: 'block', color: 'var(--color-text)' }}>{x.clienteNombre}</b>
              <span style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>
                {x.servicioNombre} · última vez {fechaCorta(x.fecha)}{x.avisadoEn ? ' · ya avisado' : ''}
              </span>
            </span>
            {link && <a className="rv-btn rv-btn--sm" href={link} target="_blank" rel="noreferrer">Escribirle</a>}
          </li>
        )
      })}
    </ul>
  )
}

/** La lista de la demo: dos personas de ejemplo con los servicios que tienen tiempo. */
function ejemplo(servicios: { id: string; nombre: string; dias: number }[]): ParaVolver[] {
  const nombres = ['Ana Gómez', 'Lucía Pérez', 'Martín Díaz']
  return servicios.slice(0, 3).map((s, i) => ({
    reservaId: `ej-${s.id}`, clienteId: `c${i}`, clienteNombre: nombres[i], clienteTelefono: null,
    servicioId: s.id, servicioNombre: s.nombre, fecha: '2026-11-20', dias: s.dias, avisadoEn: i === 1 ? '2026-12-12' : null,
  }))
}

function Preview({ rubro, m }: PropsFuncion & { m: Mantenimiento }) {
  const { demo } = useNegocioDemo()
  const real = useAvanzadoReal()
  const conTiempo = real.servicios.find(s => m.dias[s.id])
  const servicio = conTiempo?.nombre ?? servicioBase(rubro).nombre
  const dias = conTiempo ? m.dias[conTiempo.id] : 21
  return (
    <VistaCliente rubro={rubro} titulo="Así le llega" nota="El mensaje sale por tu WhatsApp. Si contesta, el chat te llega a vos (o a Orbi, si atiende tu WhatsApp).">
      <div style={{ background: 'var(--color-bg-subtle, var(--color-primary-bg))', borderRadius: 12, padding: '10px 12px', fontSize: 13.5, color: 'var(--color-text)', lineHeight: 1.45 }}>
        Hola Ana, ya pasaron {tiempo(dias)} desde tu último {servicio.toLowerCase()} en {demo.identidad?.nombre ?? 'tu negocio'}. ¿Reservamos el próximo?
        Elegí el día desde el botón o respondé este mensaje.
      </div>
      <div style={{ textAlign: 'center', fontSize: 13.5, fontWeight: 700, color: 'var(--color-primary)', padding: '8px 0', borderTop: '1px solid var(--color-border)' }}>
        Reservar mi turno
      </div>
    </VistaCliente>
  )
}
