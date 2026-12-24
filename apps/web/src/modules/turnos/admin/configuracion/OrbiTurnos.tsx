// Orbi atendiendo los WhatsApp de un negocio de Turnos (Recordatorios y mensajes). Es el mismo Orbi de la bandeja de
// Tienda, con otras herramientas (orbi/atencion/turnos.ts en la API): cuenta los servicios, sus precios y los horarios
// libres, y saca el turno él mismo (siempre con un "sí" de la persona antes). Cambia y cancela solo los turnos que se
// sacaron por WhatsApp desde ese mismo número, dentro de los plazos del negocio. Entiende notas de voz. Ante la duda (o
// fuera de plazo) deriva: deja de contestar en ese chat y le avisa al dueño por email.
//
// Sin bandeja de chats en Turnos, contesta en todos los chats (modo TODOS) y solo conversando (sin el menú de la
// tienda): lo que escribe se ve en la app WhatsApp Business del dueño. Es del Avanzado de Turnos,
// que se suma a cualquier plan (Centro y la prueba gratis ya lo traen): `disponible` lo dice la API (tienePack).
import { Cargando } from '@/design-system/reservas/Cargando'
import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { ApiError, getWhatsappBot, updateWhatsappBot, type WhatsappBotEstado } from '@/lib/api'
import { MAX_INSTRUCCIONES, textoDelCupo } from '@/modules/ventas/panel/_shared/orbiAtencion'
import { SecCard, Chip, Switch, Boton, BotonBorde, type PropsTab } from './ui'

export type EstadoOrbi =
  | { caso: 'cargando' }
  | { caso: 'error'; mensaje: string }
  | { caso: 'listo'; bot: WhatsappBotEstado }

interface PropsTarjeta {
  estado: EstadoOrbi
  instrucciones: string
  guardando: boolean
  onPrender: (on: boolean) => void
  onInstrucciones: (texto: string) => void
  onGuardarInstrucciones: () => void
  onReintentar: () => void
}

/** Lo que se ve. Sin efectos: se prueba dibujándola. */
export function TarjetaOrbi({ estado, instrucciones, guardando, onPrender, onInstrucciones, onGuardarInstrucciones, onReintentar }: PropsTarjeta) {
  const bot = estado.caso === 'listo' ? estado.bot : null
  const prendido = !!bot?.enabled
  return (
    <SecCard titulo="Orbi en WhatsApp" Icon={Sparkles} badge={bot ? (prendido ? <Chip tono="ok">Contestando</Chip> : <Chip>Apagado</Chip>) : undefined}
      bajada="Contesta los WhatsApp de tu número: servicios, precios y horarios libres, y saca los turnos por vos.">
      {estado.caso === 'cargando' && <Cargando texto="Viendo cómo está Orbi…" />}
      {estado.caso === 'error' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span className="rv-ayuda" style={{ flex: '1 1 200px' }}>No pudimos ver cómo está Orbi. {estado.mensaje}</span>
          <BotonBorde onClick={onReintentar}>Reintentar</BotonBorde>
        </div>
      )}
      {bot && !bot.disponible && <p className="rv-ayuda" style={{ margin: 0 }}>Orbi contestando tu WhatsApp es del Avanzado, que se suma a cualquier plan. Lo sumás desde Configuración → Suscripción.</p>}
      {bot && bot.disponible && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: 'var(--color-text)', fontWeight: 600 }}>Que Orbi conteste los mensajes</span>
            <Switch on={prendido} onChange={onPrender} label="Que Orbi conteste los mensajes de WhatsApp" />
          </div>
          <ul style={{ margin: '12px 0 0', paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13.5, lineHeight: 1.5, color: 'var(--color-body)' }}>
            <li>Saca el turno él mismo: ofrece horarios, confirma los datos con la persona y lo reserva con las reglas de tu agenda (seña, confirmación, anticipación).</li>
            <li>Cambia o cancela solo los turnos que esa persona sacó por WhatsApp, dentro de tus plazos. Entiende notas de voz.</li>
            <li>Si hace falta una persona (un reclamo, algo fuera de tus plazos, algo de salud), deja de contestar en ese chat y te avisa por email.</li>
            <li>Todo lo que escribe lo ves en tu app WhatsApp Business.</li>
          </ul>
          <div className="rv-campo" style={{ marginTop: 14 }}>
            <label htmlFor="tuc-orbi-instr">Indicaciones para Orbi (opcional)</label>
            <textarea id="tuc-orbi-instr" className="rv-textarea" rows={3} maxLength={MAX_INSTRUCCIONES} value={instrucciones} onChange={e => onInstrucciones(e.target.value)}
              placeholder="Ej.: los sábados atendemos solo con turno. Si preguntan por estacionamiento, hay uno en la esquina." />
            <span className="rv-ayuda">{instrucciones.length}/{MAX_INSTRUCCIONES}</span>
          </div>
          {(instrucciones.trim() || null) !== (bot.instrucciones ?? null) && (
            <Boton variant="primary" size="sm" onClick={onGuardarInstrucciones} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar indicaciones'}</Boton>
          )}
          <p className="rv-ayuda" style={{ margin: '12px 0 0' }}>{textoDelCupo(bot.cupo, 'Instagram')}</p>
        </>
      )}
    </SecCard>
  )
}

/** La tarjeta con Orbi de verdad. Solo con un WhatsApp conectado. */
export default function OrbiTurnos({ avisar }: Pick<PropsTab, 'avisar'>) {
  const [estado, setEstado] = useState<EstadoOrbi>({ caso: 'cargando' })
  const [instrucciones, setInstrucciones] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [vuelta, setVuelta] = useState(0)

  useEffect(() => {
    let vivo = true
    getWhatsappBot().then(
      bot => { if (vivo) { setEstado({ caso: 'listo', bot }); setInstrucciones(bot.instrucciones ?? '') } },
      (e: unknown) => { if (vivo) setEstado({ caso: 'error', mensaje: e instanceof ApiError || e instanceof Error ? e.message : 'Probá de nuevo en un rato.' }) },
    )
    return () => { vivo = false }
  }, [vuelta])

  const guardar = async (cambios: Parameters<typeof updateWhatsappBot>[0], aviso: [string, string?]) => {
    setGuardando(true)
    try {
      const bot = await updateWhatsappBot(cambios)
      setEstado({ caso: 'listo', bot })
      setInstrucciones(bot.instrucciones ?? '')
      avisar(...aviso)
    } catch (e) {
      avisar('No se guardó', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    }
    setGuardando(false)
  }

  return (
    <TarjetaOrbi estado={estado} instrucciones={instrucciones} guardando={guardando} onInstrucciones={setInstrucciones}
      // Sin bandeja de chats, contesta en todos y solo conversando: el menú de opciones es de la tienda.
      onPrender={on => { void guardar({ enabled: on, modo: 'TODOS', modalidad: 'CONVERSACIONAL' }, on ? ['Orbi contesta tus WhatsApp', 'Lo ves todo en tu app WhatsApp Business.'] : ['Orbi dejó de contestar']) }}
      onGuardarInstrucciones={() => { void guardar({ instrucciones: instrucciones.trim() || null }, ['Indicaciones guardadas']) }}
      onReintentar={() => { setEstado({ caso: 'cargando' }); setVuelta(n => n + 1) }} />
  )
}
