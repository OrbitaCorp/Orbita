import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { ChevronRight, MessageSquareText } from 'lucide-react'
import { useEsTraslados } from '@/modules/turismo/useEsTraslados'
import type { VistaMensaje } from './components/MsgTabs'
import { BandejaLista } from './components/BandejaLista'
import { ChatPanel } from './components/ChatPanel'
import { SelectorDeCanal, type EstadoDeWhatsapp } from './components/SelectorDeCanal'
import { WhatsappModal } from './components/WhatsappConexion'
import { ConectarWhatsapp } from './whatsapp/ConectarWhatsapp'
import { WhatsAppWeb } from './whatsapp/WhatsAppWeb'
import { useConexionIntegrada } from './whatsapp/useConexionIntegrada'
import { canalVisible, repartirCharlas, type CanalDeMensajes } from './whatsapp/utilidades'
import type { Conversacion, Plantilla, CategoriaPlantilla } from './mock/mensajes.mock'
import {
  ApiError, getWhatsappConnection, listConversations, updateConversation, listMessageTemplates,
  type ConversationRow, type MessageTemplateRow,
} from '@/lib/api'
import { adminPath, currentSlug } from '@/lib/tenant'
import { esVisitanteDemo } from '@/lib/demo/modo'
import { SoloConTienda } from '@/modules/demo/SoloConTienda'

// El backend usa el enum en mayúsculas; el resto de esta pantalla trabaja en
// minúsculas — mismo criterio que Plantillas.tsx.
function aPlantilla(t: MessageTemplateRow): Plantilla {
  return { id: t.id, nombre: t.name, texto: t.text, categoria: t.category.toLowerCase() as CategoriaPlantilla }
}

const SK: React.CSSProperties = { background: 'var(--color-surface-alt)', borderRadius: 8 }

// Cada ~2.5s mientras la bandeja está montada (el dueño/staff tiene la
// pantalla de Mensajes abierta) — se corta al salir, nunca sigue sondeando
// en segundo plano.
const POLL_MS = 2500

function tiempoCorto(iso: string): string {
  const d = new Date(iso)
  const hoy = new Date()
  const mismoDia = d.toDateString() === hoy.toDateString()
  if (mismoDia) return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1)
  if (d.toDateString() === ayer.toDateString()) return 'Ayer'
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })
}

function aConversacion(c: ConversationRow): Conversacion {
  return {
    id: c.id,
    customerId: c.customerId,
    cliente: c.customerName,
    email: c.customerEmail ?? '',
    preview: c.lastMessage?.text ?? '',
    tiempo: tiempoCorto(c.lastMessage?.createdAt ?? c.updatedAt),
    unread: c.isUnread,
    archivado: c.isArchived,
    canal: c.lastChannel,
    // La lista no resuelve "de qué pedido se está hablando" — hace falta leer
    // los mensajes para eso, y no vale la pena traerlos todos solo para el
    // preview. El chip de pedido SÍ es real dentro del chat (ChatHeader).
    pedido: null,
  }
}

function BandejaSkeleton() {
  const panelH = 'calc(100dvh - 138px)'
  return (
    <div className="msg-sk" style={{ display: 'flex', height: panelH, minHeight: 480, border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden', background: 'var(--color-bg)' }}>
      <style>{`@media (max-width: 768px) { .msg-sk { height: auto !important; min-height: 0 !important; } .msg-sk-lista { width: 100% !important; border-right: 0 !important; } .msg-sk-chat { display: none !important; } }`}</style>
      {/* Lista skeleton */}
      <div className="msg-sk-lista" style={{ width: 296, flexShrink: 0, borderRight: '1px solid var(--color-border)', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Título */}
        <div style={{ ...SK, height: 14, width: 90 }} />
        {/* Buscador */}
        <div style={{ ...SK, height: 34, borderRadius: 8 }} />
        {/* Pills */}
        <div style={{ display: 'flex', gap: 6 }}>
          {[56, 70, 84].map((w, i) => <div key={i} style={{ ...SK, height: 26, width: w, borderRadius: 9999 }} />)}
        </div>
        {/* Conversaciones */}
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', paddingTop: 6 }}>
            <div style={{ ...SK, width: 36, height: 36, borderRadius: '50%', flexShrink: 0 }} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ ...SK, height: 11, width: '65%' }} />
              <div style={{ ...SK, height: 10, width: '90%' }} />
            </div>
          </div>
        ))}
      </div>
      {/* Chat panel skeleton */}
      <div className="msg-sk-chat" style={{ flex: 1, background: 'var(--color-surface)', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ height: 57, borderBottom: '1px solid var(--color-border)', padding: '0 20px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ ...SK, width: 36, height: 36, borderRadius: '50%' }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ ...SK, height: 12, width: 120 }} />
            <div style={{ ...SK, height: 10, width: 80 }} />
          </div>
        </div>
        {/* Mensajes */}
        <div style={{ flex: 1, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[180, 220, 140, 200, 160].map((w, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: i % 2 === 0 ? 'flex-start' : 'flex-end' }}>
              <div style={{ ...SK, height: 40, width: w, borderRadius: 12 }} />
            </div>
          ))}
        </div>
        {/* Composer */}
        <div style={{ height: 60, borderTop: '1px solid var(--color-border)', margin: '0 16px 12px', borderRadius: 10, ...SK }} />
      </div>
    </div>
  )
}

// ─── Vista Bandeja (split panel) ─────────────────────────────────────────────

interface BandejaProps {
  /** El que pidió la dirección (?canal=); null = el de entrada (ver canalVisible). */
  canalPedido: CanalDeMensajes | null
  /** Hay un chat abierto en la dirección (?conv=). */
  conConversacion: boolean
  onCanal:  (c: CanalDeMensajes) => void
  convId:   string | null
  onAbrir:  (id: string) => void
  onCerrar: () => void
  ir:       (v: VistaMensaje) => void
  onToast:  (m: string) => void
  onPerfil: ((customerId: string) => void) | undefined
  onPedido: (orderId: string) => void
  /** Traslados: la página no tiene chat propio, así que hay una sola bandeja. */
  soloWhatsapp: boolean
}

function BandejaMensajes({ canalPedido, conConversacion, onCanal, convId, onAbrir, onCerrar, ir, onToast, onPerfil, onPedido, soloWhatsapp }: BandejaProps) {
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<ConversationRow[]>([])
  const [plantillas, setPlantillas] = useState<Plantilla[]>([])
  const [whatsapp, setWhatsapp] = useState<EstadoDeWhatsapp>('cargando')
  const [modalWhatsapp, setModalWhatsapp] = useState(false)
  const canal = soloWhatsapp ? 'whatsapp' : canalVisible(canalPedido, conConversacion, whatsapp === 'no-disponible')

  // Si hay una cuenta conectada, y si WhatsApp está habilitado para este negocio. 403/404: no está disponible
  // (negocio no habilitado, o la API todavía no tiene el endpoint).
  const cargarWhatsapp = () => getWhatsappConnection().then(setWhatsapp).catch((e) => {
    setWhatsapp(e instanceof ApiError && (e.status === 403 || e.status === 404) ? 'no-disponible' : { connected: false })
  })
  useEffect(() => { void cargarWhatsapp() }, [])

  // Conectar con el botón de Meta (Embedded Signup). El SDK se carga de antes, mientras se ve la pantalla de conectar.
  const sinCuenta = canal === 'whatsapp' && typeof whatsapp === 'object' && !whatsapp.connected
  const conexion = useConexionIntegrada({
    activo: sinCuenta,
    onConectado: ({ coexistencia }) => {
      void cargarWhatsapp()
      onToast(coexistencia
        ? 'WhatsApp conectado. Dejá abierta la app WhatsApp Business en tu celular unos minutos mientras traemos tus chats.'
        : 'WhatsApp conectado.')
    },
  })

  useEffect(() => {
    let cancelado = false
    const cargar = () => listConversations().then(r => { if (!cancelado) setRows(r) }).catch(() => {}).finally(() => { if (!cancelado) setLoading(false) })
    cargar()
    const interval = setInterval(cargar, POLL_MS)
    // Mismo motivo que ChatPanel.tsx: el navegador throttlea los timers de
    // una pestaña sin foco — sin esto, la lista de conversaciones quedaba
    // vieja hasta el próximo tick real al volver a esta pestaña.
    const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    // Las plantillas no necesitan el mismo sondeo agresivo que las
    // conversaciones — se traen una vez al entrar a la bandeja.
    listMessageTemplates().then(r => { if (!cancelado) setPlantillas(r.map(aPlantilla)) }).catch(() => {})
    return () => {
      cancelado = true
      clearInterval(interval)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [])

  if (loading) return <BandejaSkeleton />

  // Cada charla va a la bandeja del canal por el que terminó: del sistema (chat de la tienda) o de WhatsApp.
  const { sistema, whatsapp: deWhatsapp } = repartirCharlas(rows)
  const conversaciones = sistema.map(aConversacion)
  const activaCV = conversaciones.find((cv) => cv.id === convId) ?? null
  const sinLeer = {
    sistema: sistema.filter((r) => r.isUnread && !r.isArchived).length,
    whatsapp: deWhatsapp.filter((r) => r.isUnread && !r.isArchived).length,
  }

  // Abrir una conversación = navegación real (cambia la URL vía ?conv=<id>).
  // Marcarla leída de verdad lo hace el backend cuando ChatPanel pide los
  // mensajes — acá solo se limpia el punto azul al toque, para que no quede
  // colgado hasta el próximo sondeo.
  const handleSelect = (id: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, isUnread: false } : r)))
    onAbrir(id)
  }

  const handleArchivar = async (id: string) => {
    const cv = rows.find((r) => r.id === id)
    if (!cv) return
    const nuevoArchivado = !cv.isArchived
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, isArchived: nuevoArchivado } : r)))
    if (convId === id) onCerrar()
    onToast(nuevoArchivado ? 'Conversación archivada' : 'Conversación desarchivada')
    try {
      await updateConversation(id, { isArchived: nuevoArchivado })
    } catch {
      // Revertir si el backend lo rechazó -- no queda un estado optimista mintiendo.
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, isArchived: !nuevoArchivado } : r)))
    }
  }

  // En el celular, con un chat abierto, el selector no se ve (el chat ocupa toda la pantalla).
  const selector = !soloWhatsapp && <div className="msg-sel-caja"><SelectorDeCanal canal={canal} onCanal={onCanal} sinLeer={sinLeer} whatsapp={whatsapp} /></div>

  // ── WhatsApp: el chat con el aspecto de WhatsApp Web, o cómo conectar la cuenta ──
  if (canal === 'whatsapp') {
    // Demo pública: conectar WhatsApp Business pide el número y la cuenta del negocio; se explica en vez de conectar.
    if (esVisitanteDemo()) return <>{selector}<SoloConTienda funcion="whatsapp" /></>
    const conectado = typeof whatsapp === 'object' && whatsapp.connected ? whatsapp : null
    return (
      <>
        {selector}
        {whatsapp === 'cargando' && <BandejaSkeleton />}
        {whatsapp === 'no-disponible' && <ConectarWhatsapp caso="no-disponible" onConectar={() => undefined} />}
        {typeof whatsapp === 'object' && !whatsapp.connected && (
          <ConectarWhatsapp
            caso="sin-conectar"
            estado={conexion.estado}
            error={conexion.error}
            aviso={conexion.aviso}
            onConectar={conexion.conectar}
            onManual={() => setModalWhatsapp(true)}
            onCancelar={conexion.cancelar}
          />
        )}
        {conectado && (
          <WhatsAppWeb
            charlas={deWhatsapp}
            estado={conectado}
            convId={convId}
            plantillas={plantillas}
            onAbrir={handleSelect}
            onCerrar={onCerrar}
            onArchivar={handleArchivar}
            onPerfil={onPerfil}
            onToast={onToast}
            onAdministrar={() => setModalWhatsapp(true)}
            onEnviado={() => { void listConversations().then(setRows).catch(() => undefined) }}
          />
        )}
        {modalWhatsapp && (
          <WhatsappModal
            estado={typeof whatsapp === 'object' ? whatsapp : null}
            onCerrar={() => setModalWhatsapp(false)}
            onCambio={() => { void cargarWhatsapp() }}
          />
        )}
      </>
    )
  }

  return (
    <>
      {selector}
      {/* Mobile: Estado 1 (lista) y Estado 2 (chat) son excluyentes; ambos quedan montados
          para conservar filtro y scroll de la lista al volver. Desktop: split sin cambios. */}
      <style>{`
        .msg-list { width: 296px; flex-shrink: 0; }
        .msg-chat { display: flex; flex: 1; min-width: 0; }
        @media (max-width: 768px) {
          .msg-list { width: 100% !important; }
          .msg-split.has-conv .msg-list { display: none !important; }
          .msg-split:not(.has-conv) .msg-chat { display: none !important; }
          /* Lista: sin caja ni alto fijo, la página entera scrollea. */
          .msg-split { height: auto !important; min-height: 0 !important; border: 0 !important; border-radius: 0 !important; background: transparent !important; overflow: visible !important; }
          /* Chat abierto: ocupa toda la pantalla debajo del encabezado, como en
             WhatsApp, con el cuadro de texto pegado abajo. */
          .msg-split.has-conv {
            position: fixed; z-index: 30; left: 0; right: 0; bottom: 0;
            top: calc(56px + env(safe-area-inset-top, 0px));
            height: auto !important; overflow: hidden !important; background: var(--color-bg) !important;
          }
          .msg-split.has-conv .msg-chat { height: 100%; }
        }
      `}</style>
      <div className={`msg-split ${activaCV ? 'has-conv' : ''}`} style={{ display: 'flex', height: 'calc(100dvh - 270px)', minHeight: 480, border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden', background: 'var(--color-bg)' }}>
        <div className="msg-list">
          <BandejaLista conversaciones={conversaciones} activaId={convId} onSelect={handleSelect} onArchivar={handleArchivar} />
        </div>
        <div className="msg-chat">
          <ChatPanel cv={activaCV} onToast={onToast} onPerfil={onPerfil ?? (() => undefined)} onPedido={onPedido} onArchivar={handleArchivar} plantillas={plantillas} onIrAPlantillas={() => ir('plantillas')} />
        </div>
      </div>
    </>
  )
}

// ─── Hub ─────────────────────────────────────────────────────────────────────

export function MensajesHub() {
  const router  = useRouter()
  const { vista } = router.query
  const convId = (router.query.conv as string) ?? null
  const canalPedido: CanalDeMensajes | null =
    router.query.canal === 'whatsapp' ? 'whatsapp' : router.query.canal === 'sistema' ? 'sistema' : null
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(t)
  }, [toast])

  const ir = (v: VistaMensaje) => {
    const { vista: _v, conv: _c, ...rest } = router.query
    const q: Record<string, string | string[] | undefined> = { ...rest }
    if (v !== 'bandeja') q.vista = v
    router.push({ query: q })
  }

  // Cambiar de bandeja cierra el chat abierto (era de la otra). La elegida queda en la dirección.
  const cambiarCanal = (c: CanalDeMensajes) => {
    const { conv: _c, canal: _k, ...rest } = router.query
    void router.push({ query: { ...rest, canal: c } })
  }
  const abrirConv = (id: string) => router.push({ query: { ...router.query, conv: id } })
  const cerrarConv = () => {
    const { conv: _c, ...rest } = router.query
    router.push({ query: rest })
  }

  // Dos bugs juntos acá. El primero, el que tiraba el error en consola: sin
  // `pathname`, Next reusa el de esta página (`/admin/[...slug]`) e intenta
  // interpolar `slug` desde `query` — que nunca lo tenía, así que fallaba
  // siempre que se abría el perfil desde un mensaje. `adminPath()` arma un
  // pathname ya resuelto (mismo patrón que `irSeccion` en ClienteLista.tsx),
  // sin placeholders que interpolar.
  //
  // El segundo no tiraba error pero llevaba al cliente equivocado: el id
  // estaba clavado en 'c1' (un resabio de mensajes.mock.ts, de antes de que
  // esta pantalla se conectara a la API real) en vez del cliente de la
  // conversación abierta.
  const negocioId = currentSlug() ?? (router.query.negocioId as string) ?? 'rama-tienda'
  const moduloPadre = (router.query.moduloPadre as string) ?? 'ventas'
  const irPerfil = (customerId: string) => {
    router.push({
      pathname: adminPath(negocioId, moduloPadre, 'clientes'),
      query: { vista: 'detalle', id: customerId },
    })
  }

  // Los chips "#43" del header y las menciones dentro de los mensajes eran
  // puro adorno: `cursor: pointer` prometiendo un click que no hacía nada.
  const irPedido = (orderId: string) => {
    router.push({
      pathname: adminPath(negocioId, moduloPadre, 'pedidos'),
      query: { vista: 'detalle', id: orderId },
    })
  }

  const traslados = useEsTraslados()
  const esPlantillas = !traslados && vista === 'plantillas'
  const irInstagram = () => {
    router.push({
      pathname: adminPath(negocioId, moduloPadre, 'difusion'),
      query: { vista: 'mensajes' },
    })
  }

  return (
    <div className={`msg-hub${convId && !esPlantillas ? ' msg-hub-conv' : ''}`} style={{ padding: '24px 32px', maxWidth: 1280, width: '100%', margin: '0 auto', boxSizing: 'border-box' }}>
      <style>{CSS_HUB}</style>
      {esPlantillas
        ? <PlantillasInline onToast={setToast} />
        : <BandejaMensajes canalPedido={canalPedido} conConversacion={!!convId} onCanal={cambiarCanal} convId={convId} onAbrir={abrirConv} onCerrar={cerrarConv} ir={ir} onToast={setToast} onPerfil={traslados ? undefined : irPerfil} onPedido={irPedido} soloWhatsapp={traslados} />
      }
      {/* Celular: lo que en la compu está en el menú lateral, al pie de la bandeja. */}
      {!traslados && !esPlantillas && !convId && (
        <nav className="msg-extra" aria-label="Más de Mensajes">
          <div className="msg-extra-lista">
            <button type="button" className="msg-extra-fila" onClick={() => ir('plantillas')}>
              <MessageSquareText size={20} strokeWidth={1.8} aria-hidden="true" />
              <span className="msg-extra-txt">Plantillas<span>Respuestas listas para el chat</span></span>
              <ChevronRight size={18} strokeWidth={1.8} className="msg-extra-chev" aria-hidden="true" />
            </button>
          </div>
          <button type="button" className="msg-extra-ig" onClick={irInstagram}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect width="20" height="20" x="2" y="2" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></svg>
            <span>Los de Instagram se atienden en <strong>Difusión</strong></span>
          </button>
        </nav>
      )}
      {toast && (
        <div className="msg-toast" style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 9000, background: 'var(--color-text)', color: 'var(--color-bg)', padding: '10px 18px', borderRadius: 8, fontSize: 13, fontWeight: 500, boxShadow: '0 4px 16px rgba(0,0,0,.2)', whiteSpace: 'nowrap' }}>
          {toast}
        </div>
      )}
    </div>
  )
}

import { PlantillasMensajes as PlantillasInline } from './Plantillas'

const CSS_HUB = `
.msg-extra { display: none; }
@media (max-width: 768px) {
  .msg-hub { padding: 12px 16px 24px !important; }
  .msg-hub-conv .msg-sel-caja { display: none; }
  .msg-extra { display: flex; flex-direction: column; gap: 4px; margin-top: 16px; }
  .msg-toast { bottom: calc(88px + env(safe-area-inset-bottom, 0px)) !important; max-width: calc(100% - 32px); white-space: normal !important; text-align: center; }
  .msg-hub-conv .msg-toast { bottom: calc(84px + env(safe-area-inset-bottom, 0px)) !important; }
}
.msg-extra-lista { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; }
.msg-extra-fila { width: 100%; min-height: 64px; padding: 10px 12px 10px 14px; display: flex; align-items: center; gap: 14px; border: 0; background: transparent; color: var(--color-body); font-family: inherit; text-align: left; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.msg-extra-fila:active { background: var(--color-surface-alt); }
.msg-extra-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; font-size: 15px; font-weight: 500; color: var(--color-text); }
.msg-extra-txt span { font-size: 13px; font-weight: 400; color: var(--color-muted); }
.msg-extra-chev { flex: none; color: var(--color-muted); }
.msg-extra-ig { min-height: 44px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 0; background: transparent; color: var(--color-body); font-family: inherit; font-size: 14px; cursor: pointer; }
.msg-extra-ig strong { color: var(--color-primary); font-weight: 600; }
.msg-extra-fila:focus-visible, .msg-extra-ig:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
`

export default MensajesHub
