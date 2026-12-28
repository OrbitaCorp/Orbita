import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/router'
import { pedirALaApp, probarTelefono, registrarTelefono, useTelefono } from '@/lib/app/telefono'
import { AjustesDeAvisos, AvisosRecibidos } from './avisos/Avisos'
import { IconoNotificaciones } from './iconos'
import { Chip, ModalShell, Segmentos, btnGhost, btnPrimary } from './ui'

// ─── «Notificaciones» (solo dentro de la app) ───────────────────────────────
//
// La app de celular es del equipo de Órbita y su teléfono recibe los avisos de
// la plataforma: alguien que pide hablar con una persona, una consulta de
// soporte, un negocio nuevo, un pago (apps/api/src/notificaciones-app/avisos-del-equipo.ts).
// Acá están los que ya llegaron, cuáles quiere cada persona (entre los de su
// rol: avisos/Avisos.tsx) y si ESTE teléfono los puede recibir: el permiso del
// sistema es de cada teléfono, y sin él no llega nada.
//
// Vive al pie del menú del superadmin (Shell.tsx). Fuera de la app no dibuja
// nada: `useTelefono()` da null.

type Tono = 'ok' | 'pendiente' | 'apagado'
type Vista = 'recibidas' | 'ajustes'
const VISTAS: { id: Vista; texto: string }[] = [{ id: 'recibidas', texto: 'Recibidas' }, { id: 'ajustes', texto: 'Ajustes' }]

/** `onAbrirAviso`: se tocó una de las recibidas y se va a su pantalla (el menú del celular se cierra). */
export function BotonDeNotificaciones({ onAbrirAviso }: { onAbrirAviso?: () => void } = {}) {
  const telefono = useTelefono()
  const router = useRouter()
  const [abierto, setAbierto] = useState(false)
  const [vista, setVista] = useState<Vista>('recibidas')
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
    texto = 'Esta versión de la app todavía no las recibe. Las que te corresponden quedan igual en «Recibidas».'
  } else if (telefono.permiso === 'concedido' && !telefono.token) {
    // Hay permiso, pero el teléfono todavía no consiguió su dirección de notificaciones (sin internet, por ejemplo).
    tono = 'pendiente'
    titulo = 'Conectando este teléfono…'
    texto = 'Las notificaciones están permitidas, pero el teléfono todavía no se pudo conectar. Revisá que tenga internet.'
    accion = <button type="button" className="ds-hover" style={btnGhost} onClick={() => pedirALaApp('estado')}>Reintentar</button>
  } else if (telefono.permiso === 'concedido') {
    tono = 'ok'
    titulo = 'Las notificaciones llegan a este teléfono'
    texto = 'Abajo elegís de qué te avisamos. Vale para todos tus teléfonos.'
    accion = (
      <button type="button" className="ds-hover" style={{ ...btnGhost, opacity: probando ? 0.6 : 1 }} disabled={probando || !telefono.token} onClick={() => void probar()}>
        {probando ? 'Mandando…' : 'Probar en este teléfono'}
      </button>
    )
  } else if (telefono.permiso === 'denegado' && !telefono.puedePreguntar) {
    // Se apagaron en los ajustes, o se dijo que no dos veces al pedido: el teléfono ya no vuelve a preguntar.
    tono = 'pendiente'
    titulo = 'Las notificaciones están apagadas'
    texto = 'Este teléfono no deja que Órbita te avise. Prendelas en sus ajustes para enterarte al instante.'
    accion = <button type="button" className="ds-hover" style={btnPrimary} onClick={() => pedirALaApp('ajustes')}>Abrir los ajustes</button>
  } else {
    tono = 'pendiente'
    titulo = 'Activá las notificaciones'
    texto = 'Enterate al instante de quién escribe y de cada negocio nuevo, aunque no tengas la app abierta.'
    accion = <button type="button" className="ds-hover" style={btnPrimary} onClick={() => pedirALaApp('pedir')}>Activar notificaciones</button>
  }

  const estadoCorto = tono === 'ok' ? 'Activadas' : tono === 'pendiente' ? 'Sin activar' : 'No disponibles'

  return (
    <>
      <button
        type="button"
        // Si a este teléfono le falta algo para recibirlas, eso primero.
        onClick={() => { setResultado(null); setVista(tono === 'pendiente' ? 'ajustes' : 'recibidas'); setAbierto(true) }}
        aria-haspopup="dialog"
        className="sa-item"
      >
        <IconoNotificaciones size={18} strokeWidth={1.75} aria-hidden="true" />
        <span className="flex-1 text-left">Notificaciones</span>
        <Chip dot text={estadoCorto} tone={tono === 'ok' ? 'green' : tono === 'pendiente' ? 'amber' : 'gray'} />
      </button>

      {/* En el celular el menú es un cajón que se corre con `transform`: un cuadro fijo dibujado
          adentro quedaría encerrado en el cajón. Por eso va colgado del <body>. */}
      {abierto && createPortal(
        <ModalShell title="Notificaciones" onClose={() => setAbierto(false)}>
          {/* Con un alto mínimo, el cuadro no salta al cambiar de vista ni cuando termina de cargar. */}
          <div className="sa-notificaciones">
            <Segmentos etiqueta="Qué ver" opciones={VISTAS} valor={vista} onCambiar={setVista} />
            {vista === 'recibidas' && (
              <AvisosRecibidos onAbrir={(ir) => { setAbierto(false); onAbrirAviso?.(); void router.push(ir) }} />
            )}
            {vista === 'ajustes' && (
              <>
                <section className="sa-este-telefono">
                  <b role="status">{titulo}</b>
                  <p className="sa-parrafo">{texto}</p>
                  {resultado && (
                    <div role="status" className="sa-aviso" data-tono={resultado.bien ? 'green' : 'red'}>{resultado.texto}</div>
                  )}
                  {accion && <div className="sa-acciones">{accion}</div>}
                </section>
                <AjustesDeAvisos />
              </>
            )}
          </div>
        </ModalShell>,
        document.body,
      )}
    </>
  )
}
