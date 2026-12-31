// WhatsApp Business en un negocio de Turnos (Recordatorios y mensajes): conectar
// el número con el botón de Meta, ver cuál está conectado y desconectarlo. Usa
// la misma conexión que la bandeja de Tienda (Embedded Signup: Órbita es
// proveedor de tecnología de Meta) y las mismas rutas de la API
// (/whatsapp/connection y /whatsapp/embedded-signup, solo dueño o admin).
//
// Turnos todavía no tiene bandeja de chats: por eso se pide el número de la
// app WhatsApp Business (coexistencia), así los mensajes le siguen llegando al
// celular. Si conecta un número que no está en la app, se le avisa al
// terminar: lo que le escriban no lo vería en ningún lado.
//
// Por ese número salen, si están prendidos: el recordatorio (Recordatorio
// automático → Por WhatsApp), los mensajes de después del turno, "Te toca
// volver" y las respuestas de Orbi (Avanzado). Conectarlo solo no manda nada.
// Lo que cobra Meta por cada uno se ve acá abajo (CostoWhatsapp.tsx).
import { useCallback, useEffect, useState } from 'react'
import { MessageCircle, Unplug } from 'lucide-react'
import { ApiError, disconnectWhatsapp, getWhatsappConnection } from '@/lib/api'
import { VideoDeFuncion } from '@/modules/demo/SoloConTienda'
import { useConexionIntegrada, type EstadoDeConexion } from '@/modules/ventas/panel/mensajes/whatsapp/useConexionIntegrada'
import { SecCard, Chip, Boton, BotonBorde, type PropsTab } from './ui'
import CostoWhatsapp from './CostoWhatsapp'

export type EstadoWhatsapp =
  | { caso: 'cargando' }
  | { caso: 'no-disponible' }
  | { caso: 'error'; mensaje: string }
  | { caso: 'sin-conectar' }
  | { caso: 'conectado'; telefono: string | null }

interface PropsTarjeta {
  estado: EstadoWhatsapp
  conexion: EstadoDeConexion
  error?: string | null
  aviso?: string | null
  /** Recién conectado un número que no está en la app WhatsApp Business. */
  sinApp?: boolean
  /** Ya tocó "Desconectar" una vez: el segundo toque lo confirma. */
  confirmando?: boolean
  desconectando?: boolean
  onConectar: () => void
  onCancelar: () => void
  onDesconectar: () => void
  onReintentar: () => void
}

const CSS = `
  /* Sin conectar: el video de lo que se puede hacer y, al lado, cómo conectarlo. Ocupa todo el ancho de la fila. */
  .tuc-numeros > :has(.tuc-wab-dos) { grid-column: 1 / -1; }
  .tuc-wab-dos { display: flex; flex-wrap: wrap; align-items: center; gap: 20px 28px; margin-bottom: 20px; }
  .tuc-wab-dos > * { flex: 1 1 300px; min-width: 0; }
  .tuc-wab-dos > .tuc-wab-video { flex: 1.5 1 380px; max-width: 640px; }
  .tuc-wab-video .sct-video { margin-top: 0; }
  /* Si el video no carga, no queda el hueco. */
  .tuc-wab-video:not(:has(.sct-video)) { display: none; }
  .tuc-wab-lista { margin: 0 0 14px; padding-left: 18px; list-style: disc; display: grid; gap: 6px; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  .tuc-wab-lista > li::marker { color: var(--color-muted); }
  .tuc-wab-txt { margin: 0 0 12px; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  .tuc-wab-fila { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .tuc-wab-fila > span { flex: 1 1 200px; min-width: 0; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  .tuc-wab-num { font-weight: 600; color: var(--color-text); overflow-wrap: anywhere; }
  .tuc-wab-link { background: none; border: none; padding: 0; margin-top: 10px; font: inherit; font-size: 13px; color: var(--chip-primary-fg); text-decoration: underline; cursor: pointer; }
`

/** Lo que se ve, según cómo está la conexión. Sin efectos: se prueba dibujándola. */
export function TarjetaWhatsapp({ estado, conexion, error, aviso, sinApp, confirmando, desconectando, onConectar, onCancelar, onDesconectar, onReintentar }: PropsTarjeta) {
  const badge = estado.caso === 'conectado' ? <Chip tono="ok">Conectado</Chip> : estado.caso === 'sin-conectar' ? <Chip>Sin conectar</Chip> : undefined
  return (
    <SecCard titulo="WhatsApp Business" badge={badge}
      bajada="Conectarlo no cuesta nada.">
      <style>{CSS}</style>
      {estado.caso === 'cargando' && <p className="rv-ayuda" style={{ margin: 0 }} aria-busy="true">Mirando si ya está conectado…</p>}

      {estado.caso === 'no-disponible' && <p className="rv-ayuda" style={{ margin: 0 }}>WhatsApp todavía no está disponible para tu negocio. Lo estamos habilitando de a poco.</p>}

      {estado.caso === 'error' && (
        <div className="tuc-wab-fila">
          <span>No pudimos ver si está conectado. {estado.mensaje}</span>
          <BotonBorde onClick={onReintentar}>Reintentar</BotonBorde>
        </div>
      )}

      {estado.caso === 'sin-conectar' && (
        <div className="tuc-wab-dos">
          <div className="tuc-wab-video"><VideoDeFuncion funcion="turnos-whatsapp" /></div>
          <div>
            <p className="tuc-wab-txt">Conectá el número de tu <b>app WhatsApp Business</b>: la seguís usando igual. Si el número no está en la app, lo que te escriban no lo vas a ver: Turnos todavía no tiene bandeja de chats.</p>
            <p className="tuc-wab-txt">Para mandar recordatorios, Meta te pide cargar una tarjeta en tu cuenta de Meta.</p>
            <Boton variant="primary" icon={<MessageCircle size={15} aria-hidden />} onClick={onConectar} disabled={conexion !== 'libre'}>
              {conexion === 'meta' ? 'Completá el proceso en la ventana de Meta…' : conexion === 'guardando' ? 'Conectando…' : 'Conectar con Meta'}
            </Boton>
            {conexion === 'meta' && <div><button type="button" className="tuc-wab-link" onClick={onCancelar}>¿Cerraste la ventana de Meta? Cancelar y volver a intentar</button></div>}
          </div>
        </div>
      )}

      {estado.caso === 'conectado' && (
        <>
          <div className="tuc-wab-fila">
            <span>Conectado con <span className="tuc-wab-num rv-num">{estado.telefono ?? 'tu número'}</span>. Desde acá sale solo lo que tengas prendido.</span>
            <BotonBorde Icon={Unplug} onClick={onDesconectar}>{desconectando ? 'Desconectando…' : confirmando ? 'Sí, desconectar' : 'Desconectar'}</BotonBorde>
          </div>
          {confirmando && !desconectando && <p className="rv-ayuda" style={{ margin: '8px 0 0' }}>Tocá de nuevo para confirmar. Tu app del celular sigue funcionando igual.</p>}
          {sinApp && (
            <div role="status" className="rv-nota rv-nota--aviso" style={{ marginTop: 12 }}>
              <span>Este número no está en la app WhatsApp Business: lo que te escriban no lo vas a ver, porque Turnos todavía no tiene bandeja de chats. Si no es lo que querías, desconectalo y conectá el de tu app.</span>
            </div>
          )}
        </>
      )}

      {(estado.caso === 'sin-conectar' || estado.caso === 'conectado') && <CostoWhatsapp />}

      {error && <p role="alert" className="rv-ayuda" style={{ margin: '10px 0 0', color: 'var(--color-error)' }}>{error}</p>}
      {aviso && <p role="status" className="rv-ayuda" style={{ margin: '10px 0 0' }}>{aviso}</p>}
    </SecCard>
  )
}

/** La tarjeta con la conexión real: la trae de la API, conecta con Meta y desconecta. */
export default function WhatsappTurnos({ avisar, onConectado }: Pick<PropsTab, 'avisar'> & {
  /** Avisa si hay un número conectado (para dejar elegir el recordatorio por WhatsApp). */
  onConectado?: (conectado: boolean) => void
}) {
  const [estado, setEstado] = useState<EstadoWhatsapp>({ caso: 'cargando' })
  const [vuelta, setVuelta] = useState(0)
  const [sinApp, setSinApp] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [desconectando, setDesconectando] = useState(false)
  const recargar = useCallback(() => { setEstado({ caso: 'cargando' }); setVuelta(n => n + 1) }, [])

  useEffect(() => {
    let vivo = true
    getWhatsappConnection().then(
      e => { if (vivo) setEstado(e.connected ? { caso: 'conectado', telefono: e.displayPhone } : { caso: 'sin-conectar' }) },
      (e: unknown) => {
        if (!vivo) return
        // 403: WhatsApp no está habilitado para el negocio (o quien mira no es dueño ni admin).
        if (e instanceof ApiError && e.status === 403) setEstado({ caso: 'no-disponible' })
        else setEstado({ caso: 'error', mensaje: e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.' })
      },
    )
    return () => { vivo = false }
  }, [vuelta])

  // Quien muestra el recordatorio necesita saber si hay número conectado.
  useEffect(() => {
    if (estado.caso === 'conectado' || estado.caso === 'sin-conectar' || estado.caso === 'no-disponible') onConectado?.(estado.caso === 'conectado')
  }, [estado, onConectado])

  const meta = useConexionIntegrada({
    activo: estado.caso === 'sin-conectar',
    onConectado: ({ coexistencia }) => {
      setSinApp(!coexistencia)
      avisar('WhatsApp conectado', coexistencia ? 'Seguís usando tu app como siempre.' : 'Ojo: ese número no está en la app WhatsApp Business.')
      recargar()
    },
  })

  const desconectar = async () => {
    if (!confirmando) { setConfirmando(true); return }
    setDesconectando(true)
    try { await disconnectWhatsapp() } catch (e) {
      setDesconectando(false)
      avisar('No se desconectó', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
      return
    }
    setDesconectando(false); setConfirmando(false); setSinApp(false)
    avisar('WhatsApp desconectado', 'Tu app del celular sigue funcionando igual.')
    recargar()
  }

  return (
    <TarjetaWhatsapp estado={estado} conexion={meta.estado} error={meta.error} aviso={meta.aviso} sinApp={sinApp} confirmando={confirmando} desconectando={desconectando}
      onConectar={meta.conectar} onCancelar={meta.cancelar} onDesconectar={() => { void desconectar() }} onReintentar={recargar} />
  )
}
