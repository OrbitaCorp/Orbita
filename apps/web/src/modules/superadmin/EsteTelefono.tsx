import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell } from 'lucide-react'
import { pedirALaApp, probarTelefono, registrarTelefono, useTelefono } from '@/lib/app/telefono'
import { ModalShell, btnGhost, btnPrimary } from './ui'

// ─── Las notificaciones de este teléfono (solo dentro de la app) ────────────
//
// La app de celular es del equipo de Órbita y su teléfono recibe los avisos de
// la plataforma: una consulta de soporte, un negocio nuevo, un cobro para
// revisar (apps/api/src/notificaciones-app/avisos-del-equipo.ts). Qué avisos le
// tocan a cada uno lo decide su rol; esto dice si ESTE teléfono los puede
// recibir: el permiso del sistema es de cada teléfono, y sin él no llega nada.
//
// Vive al pie del menú del superadmin (Shell.tsx). Fuera de la app no dibuja
// nada: `useTelefono()` da null.

type Tono = 'ok' | 'pendiente' | 'apagado'

export function BotonDeNotificaciones() {
  const telefono = useTelefono()
  const [abierto, setAbierto] = useState(false)
  const [probando, setProbando] = useState(false)
  const [resultado, setResultado] = useState<{ bien: boolean; texto: string } | null>(null)
  if (!telefono) return null

  const probar = async () => {
    if (!telefono.token || probando) return
    setProbando(true)
    setResultado(null)
    try {
      let r = await probarTelefono(telefono.token)
      // La API no tenía este teléfono (se dio de baja en otro lado): se registra de nuevo y se prueba otra vez.
      if (!r.enviado && r.motivo === 'sin-registrar' && (await registrarTelefono(telefono, { forzar: true })) === 'ok') {
        r = await probarTelefono(telefono.token)
      }
      setResultado(r.enviado
        ? { bien: true, texto: 'Listo: te mandamos una notificación de prueba.' }
        : { bien: false, texto: 'No se pudo mandar la prueba. Revisá la conexión y probá de nuevo.' })
    } finally {
      setProbando(false)
    }
  }

  let tono: Tono
  let titulo: string
  let texto: string
  let accion: React.ReactNode = null
  if (!telefono.disponible) {
    tono = 'apagado'
    titulo = 'Sin notificaciones en esta versión'
    texto = 'Esta versión de la app todavía no recibe notificaciones.'
  } else if (telefono.permiso === 'concedido' && !telefono.token) {
    // Hay permiso, pero el teléfono todavía no consiguió su dirección de notificaciones (sin internet, por ejemplo).
    tono = 'pendiente'
    titulo = 'Conectando este teléfono…'
    texto = 'Las notificaciones están permitidas, pero el teléfono todavía no se pudo conectar. Revisá que tenga internet.'
    accion = <button type="button" className="ds-hover" style={btnGhost} onClick={() => pedirALaApp('estado')}>Reintentar</button>
  } else if (telefono.permiso === 'concedido') {
    tono = 'ok'
    titulo = 'Las notificaciones llegan a este teléfono'
    texto = 'Te avisamos cuando hay algo para mirar: una consulta de soporte, un negocio nuevo o un cobro para revisar, según lo que ves en tu menú.'
    accion = (
      <button type="button" className="ds-hover" style={{ ...btnGhost, opacity: probando ? 0.6 : 1 }} disabled={probando || !telefono.token} onClick={() => void probar()}>
        {probando ? 'Mandando…' : 'Probar en este teléfono'}
      </button>
    )
  } else if (telefono.permiso === 'denegado' && !telefono.puedePreguntar) {
    // Se apagaron en los ajustes, o se dijo que no dos veces al pedido: el teléfono ya no vuelve a preguntar.
    tono = 'pendiente'
    titulo = 'Las notificaciones están apagadas'
    texto = 'Este teléfono no deja que Órbita te avise. Prendelas en sus ajustes para enterarte al instante de cada consulta.'
    accion = <button type="button" className="ds-hover" style={btnPrimary} onClick={() => pedirALaApp('ajustes')}>Abrir los ajustes</button>
  } else {
    tono = 'pendiente'
    titulo = 'Activá las notificaciones'
    texto = 'Enterate al instante de cada consulta de soporte y de cada negocio nuevo, aunque no tengas la app abierta.'
    accion = <button type="button" className="ds-hover" style={btnPrimary} onClick={() => pedirALaApp('pedir')}>Activar notificaciones</button>
  }

  const color = tono === 'ok' ? 'var(--color-success)' : tono === 'pendiente' ? 'var(--color-warning)' : 'var(--color-muted)'
  const fondo = tono === 'ok' ? 'var(--color-success-bg)' : tono === 'pendiente' ? 'var(--color-warning-bg)' : 'var(--color-surface-alt)'
  const estadoCorto = tono === 'ok' ? 'Activadas' : tono === 'pendiente' ? 'Sin activar' : 'No disponibles'

  return (
    <>
      <button
        type="button"
        onClick={() => { setResultado(null); setAbierto(true) }}
        aria-haspopup="dialog"
        className="ds-hover flex items-center h-9 rounded-md gap-2.5 w-full px-2.5"
        style={{ border: 'none', fontFamily: 'inherit', fontSize: 12, fontWeight: 500, background: 'transparent', color: 'var(--color-muted)' }}
      >
        <Bell size={16} strokeWidth={1.6} aria-hidden="true" />
        <span className="flex-1 text-left">Notificaciones</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: tono === 'ok' ? 'var(--color-muted)' : color }}>
          <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: '50%', background: color }} />
          {estadoCorto}
        </span>
      </button>

      {/* En el celular el menú es un cajón que se corre con `transform`: un cuadro fijo dibujado
          adentro quedaría encerrado en el cajón. Por eso va colgado del <body>. */}
      {abierto && createPortal(
        <ModalShell title="Notificaciones en este teléfono" onClose={() => setAbierto(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ width: 36, height: 36, borderRadius: 9, flexShrink: 0, display: 'grid', placeItems: 'center', background: fondo }}>
                <Bell size={17} strokeWidth={1.8} color={color} aria-hidden="true" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div role="status" style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>{titulo}</div>
                <div style={{ fontSize: 13, color: 'var(--color-muted)', marginTop: 4, lineHeight: 1.5 }}>{texto}</div>
              </div>
            </div>
            {resultado && (
              <div role="status" style={{ fontSize: 13, lineHeight: 1.45, color: resultado.bien ? 'var(--color-success)' : 'var(--color-error)' }}>{resultado.texto}</div>
            )}
            {accion && <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{accion}</div>}
          </div>
        </ModalShell>,
        document.body,
      )}
    </>
  )
}
