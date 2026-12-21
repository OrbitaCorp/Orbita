import { useEffect, useRef, useState } from 'react'
import { MessageSquare, Package } from 'lucide-react'
import type { Conversacion, Plantilla, PedidoResumen } from '../mock/mensajes.mock'
import { ChatHeader } from './ChatHeader'
import { Composer } from './Composer'
import { getConversationMessages, sendConversationMessage, getCustomer, ApiError, type ChatMessage } from '@/lib/api'

interface Props {
  cv:              Conversacion | null
  onToast:         (m: string) => void
  onPerfil:        (customerId: string) => void
  onPedido:        (orderId: string) => void
  onArchivar:      (id: string) => void
  plantillas:      Plantilla[]
  onIrAPlantillas: () => void
}

const MONO = '"Geist Mono", "Fira Code", monospace'

// Estado de entrega de un mensaje saliente por WhatsApp.
const ENTREGA: Record<string, string> = { sent: 'Enviado', delivered: 'Entregado', read: 'Leído', failed: 'No entregado' }

// Mismo mapeo de estado→etiqueta que el resto del panel (Seguimiento del
// storefront, Perfil del cliente) — acá solo hace falta la etiqueta, el
// color lo resuelve ESTADO_PEDIDO por nombre.
const ESTADO_LABEL: Record<string, string> = {
  PENDING: 'Pendiente', CONFIRMED: 'Confirmado', PREPARING: 'En preparación',
  SHIPPED: 'Enviado', DELIVERED: 'Entregado', COMPLETED: 'Completado', CANCELLED: 'Cancelado',
}

// Cada ~2.5s mientras hay una conversación abierta — se corta al cerrarla o
// cambiar a otra.
const POLL_MS = 2500

/**
 * Renderiza texto con chips inline para patrones #XXXX. Antes el chip era
 * puro adorno — `cursor: pointer` y `title="Ver pedido"` prometiendo un click
 * que no hacía nada. `#XXXX` es el NÚMERO del pedido, no su id real (`GET
 * /orders/:id` busca por id) — hace falta resolverlo contra `pedidos`, que es
 * lo único que trae los dos juntos. Si el número mencionado no es de un
 * pedido de este cliente (mensaje viejo, typeo), no pasa nada al click en vez
 * de mandar a un id que no existe.
 */
function BurbujaTxt({ txt, me, pedidos, onPedido }: { txt: string; me: boolean; pedidos: PedidoResumen[]; onPedido: (orderId: string) => void }) {
  const partes = txt.split(/(#\d+)/g)
  return (
    <>
      {partes.map((p, i) => {
        if (!/^#\d+$/.test(p)) return <span key={i}>{p}</span>
        const pedido = pedidos.find((x) => x.id === p.slice(1))
        return (
          <span
            key={i}
            title="Ver pedido"
            onClick={pedido ? () => onPedido(pedido.orderId) : undefined}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 3,
              padding: '1px 7px', borderRadius: 9999,
              background: me ? 'rgba(255,255,255,.22)' : 'var(--color-primary-bg)',
              color: me ? '#fff' : 'var(--color-primary)',
              fontSize: 12, fontWeight: 700, fontFamily: MONO,
              cursor: pedido ? 'pointer' : 'default', verticalAlign: 'middle',
              border: me ? '1px solid rgba(255,255,255,.3)' : '1px solid var(--color-primary)',
            }}
          >
            <Package size={9} />
            {p}
          </span>
        )
      })}
    </>
  )
}

// En el celular (≤768 px) el chat ocupa toda la pantalla (Bandeja.tsx lo fija
// debajo del encabezado): cabecera compacta, burbujas más grandes y el cuadro
// de texto pegado abajo, con toques de 44 px y letra de 16 px (sin zoom en iOS).
const CSS_MOVIL = `
@media (max-width: 768px) {
  .cp-raiz { height: 100%; background: var(--color-bg); }
  .ch-raiz { align-items: center !important; gap: 10px !important; padding: 8px 8px 8px 14px !important; }
  .ch-raiz .msg-av { width: 40px !important; height: 40px !important; font-size: 15px !important; font-weight: 600 !important; background: var(--color-surface-alt) !important; color: var(--color-body) !important; border: 1px solid var(--color-border-strong); box-sizing: border-box; }
  .ch-nombre { font-size: 16px !important; }
  .ch-email { font-size: 12px !important; }
  .ch-pedidos { gap: 6px !important; }
  .ch-pedido { height: 32px !important; padding: 0 10px !important; border-radius: 8px !important; font-size: 13px !important; }
  .ch-acciones { padding-top: 0 !important; }
  .ch-perfil { height: 44px !important; padding: 0 12px !important; border-radius: 10px !important; font-size: 14px !important; }
  .cp-msgs { padding: 14px 12px !important; gap: 8px !important; }
  .cp-caja { max-width: 82% !important; }
  .cp-burbuja { font-size: 15px !important; line-height: 1.45 !important; padding: 8px 12px !important; border-radius: 16px !important; }
  .cmp-raiz { gap: 4px !important; padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px)) !important; align-items: flex-end !important; background: var(--color-bg); }
  .cmp-ic { width: 44px !important; height: 44px !important; border-radius: 12px !important; }
  .cmp-input { min-width: 0; height: 44px !important; padding: 0 14px !important; border-radius: 22px !important; font-size: 16px !important; border-color: var(--color-border-strong) !important; }
  .cmp-enviar { width: 44px !important; height: 44px !important; border-radius: 50% !important; }
  .cmp-pop { left: 8px !important; right: 8px !important; width: auto !important; max-width: none !important; }
}
`

export function ChatPanel({ cv, onToast, onPerfil, onPedido, onArchivar, plantillas, onIrAPlantillas }: Props) {
  const [msgs, setMsgs] = useState<ChatMessage[]>([])
  const [pedidos, setPedidos] = useState<PedidoResumen[]>([])
  const scrollRef = useRef<HTMLDivElement>(null)

  // Mensajes reales de la conversación abierta + sondeo mientras sigue abierta.
  useEffect(() => {
    if (!cv) { setMsgs([]); return }
    let cancelado = false
    // Mensajes locales: solo los del chat de la tienda (los de WhatsApp están en su bandeja).
    const cargar = () => getConversationMessages(cv.id, 'STOREFRONT').then(rows => { if (!cancelado) setMsgs(rows) }).catch(() => {})
    cargar()
    const interval = setInterval(cargar, POLL_MS)
    // Mismo motivo que MensajesCliente.tsx (lado storefront): el navegador
    // throttlea los timers de una pestaña sin foco, así que sin esto, volver
    // a esta pestaña después de un rato mostraba la conversación vieja hasta
    // el próximo tick real — en la práctica, como si hiciera falta recargar.
    const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      cancelado = true
      clearInterval(interval)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [cv?.id])

  // Pedidos reales del cliente (para los chips del header y el # de mención
  // del composer) — se resuelve una sola vez por conversación, no hace
  // falta sondearlo cada 2.5s como los mensajes.
  useEffect(() => {
    if (!cv) { setPedidos([]); return }
    let cancelado = false
    getCustomer(cv.customerId).then(c => {
      if (cancelado) return
      setPedidos(c.orders.map(o => ({
        id: String(o.orderNumber),
        orderId: o.id,
        fecha: new Date(o.createdAt).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
        estado: ESTADO_LABEL[o.status] ?? o.status,
        total: o.total,
        tracking: o.tracking,
      })))
    }).catch(() => setPedidos([]))
    return () => { cancelado = true }
  }, [cv?.customerId])

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [msgs])

  // Devuelve si se pudo enviar: el Composer usa eso para no borrar el borrador
  // (ni mostrar "Mensaje enviado") cuando el POST falló.
  const handleEnviar = async (txt: string): Promise<boolean> => {
    if (!cv) return false
    try {
      const nuevo = await sendConversationMessage(cv.id, { text: txt, canal: 'STOREFRONT' })
      setMsgs(prev => [...prev, nuevo])
      onToast('Mensaje enviado')
      return true
    } catch (e) {
      // Los rechazos de WhatsApp (ventana de 24 h vencida, número inválido) traen
      // el motivo en el mensaje: el dueño tiene que poder leerlo.
      onToast(e instanceof ApiError && e.status < 500 ? e.message : 'No se pudo enviar el mensaje')
      return false
    }
  }

  if (!cv) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: 'var(--color-muted)', padding: 32 }}>
        <MessageSquare size={40} strokeWidth={1.3} />
        <p style={{ margin: 0, fontSize: 14, textAlign: 'center', lineHeight: 1.5, maxWidth: 240 }}>
          Seleccioná una conversación para ver los mensajes.
        </p>
      </div>
    )
  }

  return (
    <div className="cp-raiz" style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
      <style>{CSS_MOVIL}</style>
      <ChatHeader
        cv={cv}
        pedidos={pedidos}
        onPerfil={onPerfil}
        onPedido={onPedido}
        onArchivar={() => onArchivar(cv.id)}
      />

      {/* Mensajes */}
      <div
        ref={scrollRef}
        className="cp-msgs"
        style={{
          flex: 1, overflowY: 'auto',
          padding: 18, display: 'flex',
          flexDirection: 'column', gap: 10,
          background: 'var(--color-surface)',
          minHeight: 0,
        }}
      >
        {msgs.map((m) => {
          const me = m.sender === 'STORE'
          const hora = new Date(m.createdAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
          return (
            <div key={m.id} className="cp-caja" style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '72%' }}>
              <div className="cp-burbuja" style={{
                padding: '10px 13px',
                borderRadius: 12,
                background: me ? 'var(--color-primary)' : 'var(--color-bg)',
                border: me ? 'none' : '1px solid var(--color-border)',
                color: me ? '#fff' : 'var(--color-text)',
                fontSize: 13.5, lineHeight: 1.6,
                borderBottomRightRadius: me ? 4 : 12,
                borderBottomLeftRadius: me ? 12 : 4,
              }}>
                <BurbujaTxt txt={m.text} me={me} pedidos={pedidos} onPedido={onPedido} />
              </div>
              <div style={{ fontSize: 10, color: 'var(--color-muted)', fontFamily: MONO, marginTop: 3, textAlign: me ? 'right' : 'left' }}>
                {hora}
                {m.channel === 'WHATSAPP' && ` · WhatsApp${me && m.deliveryStatus ? ` · ${ENTREGA[m.deliveryStatus] ?? m.deliveryStatus}` : ''}`}
                {m.channel === 'INSTAGRAM' && ' · Instagram'}
              </div>
            </div>
          )
        })}

        {msgs.length === 0 && (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--color-muted)', fontSize: 13 }}>
            Sé el primero en escribir un mensaje
          </div>
        )}
      </div>

      <Composer
        cv={cv}
        plantillas={plantillas}
        pedidos={pedidos}
        onSend={handleEnviar}
        onIrAPlantillas={onIrAPlantillas}
        onToast={onToast}
      />
    </div>
  )
}
