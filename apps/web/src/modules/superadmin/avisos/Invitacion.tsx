import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { EVENTO_DEL_TELEFONO, estadoDelTelefono, pedirALaApp, probarEsteTelefono, useTelefono } from '@/lib/app/telefono'
import type { EstadoDelTelefono } from '@/lib/app/puente'
import { Horizonte } from '../Horizonte'
import { IconoNotificaciones } from '../iconos'
import { ModalShell, btnGhost, btnPrimary } from '../ui'
import { anotarAhoraNo, dijoAhoraNoHoy, loQueFalta } from './cuandoInvitar'

// La invitación a activar las notificaciones, al abrir la app (cuándo sale:
// cuandoInvitar.ts). Es un cuadro que sube con el horizonte de Órbita y dos
// notificaciones de ejemplo. Al aceptar, el teléfono muestra su pedido de
// permiso y enseguida llega una de prueba: así se ve que andan.

// Primero se ve la pantalla. Si hay otro cuadro abierto, se vuelve a mirar cada tanto hasta que se cierre.
const DEMORA_MS = 900

export function InvitacionANotificaciones() {
  const telefono = useTelefono()
  const falta = loQueFalta(telefono)
  const [vista, setVista] = useState<'cuadro' | 'franja' | null>(null)

  // `telefono` es otro objeto cada vez que la app cuenta cómo está, también al volver a ella: ahí se mira si ya es otro día.
  useEffect(() => {
    if (!falta || vista === 'cuadro') return
    const abrir = () => { if (!document.querySelector('[role="dialog"]')) setVista('cuadro') }
    const espera = dijoAhoraNoHoy() ? setTimeout(() => setVista('franja')) : setInterval(abrir, DEMORA_MS)
    return () => clearInterval(espera)
  }, [telefono, falta, vista])

  const cerrar = () => { anotarAhoraNo(); setVista('franja') }

  return (
    <>
      {/* La app no pone su invitación encima de un cuadro de la página. Esta marca, que no se ve ni se lee, le dice
          siempre que hay uno: si no, a los 6 segundos de un «Ahora no» salía la suya. */}
      {falta && <span className="sa-invita-la-web" aria-modal="true" />}
      {falta && vista === 'franja' && (
        <button type="button" className="sa-franja" onClick={() => setVista('cuadro')} aria-haspopup="dialog">
          <IconoNotificaciones size={18} strokeWidth={1.9} aria-hidden="true" />
          <span>Este teléfono no recibe notificaciones</span>
          <b>Activar</b>
        </button>
      )}
      {telefono && vista === 'cuadro' && createPortal(<CuadroDeInvitacion telefono={telefono} onCerrar={cerrar} />, document.body)}
    </>
  )
}

type Paso = 'activar' | 'ajustes' | 'activando' | 'lista' | 'fallo'

const INVITA = {
  titulo: 'Activá las notificaciones',
  texto: 'Te avisamos al instante cuando alguien espera una respuesta, se crea un negocio o hay algo para resolver, aunque la app esté cerrada.',
}
const TEXTOS: Record<Paso, { titulo: string; texto: string }> = {
  activar: INVITA,
  activando: INVITA,
  ajustes: { titulo: 'Las notificaciones están apagadas', texto: 'Para recibirlas, abrí los ajustes del teléfono, tocá «Notificaciones» y permitilas.' },
  lista: { titulo: 'Notificaciones activadas', texto: 'Enviamos una de prueba a este teléfono. Para elegir cuáles recibir, entrá a «Más» y tocá «Notificaciones».' },
  fallo: { titulo: 'La notificación de prueba no salió', texto: 'Las notificaciones ya están permitidas. Revisá la conexión a internet y volvé a intentar.' },
}

// Con los textos de las de verdad (apps/api: aviso-al-telefono.ts y avisos-al-telefono.ts). Las dos le llegan a todo el equipo.
const EJEMPLOS = [
  { titulo: 'Ana pide hablar con una persona', cuerpo: 'Por WhatsApp: «¿Me ayudan?»', hora: 'ahora' },
  { titulo: 'Negocio nuevo: Lapacho Deco', cuerpo: 'Tienda, prueba gratis de 25 días. Llegó por Instagram.', hora: '5 min' },
]
/** La que manda «probar» (notificaciones-equipo.service.ts). */
const LA_DE_PRUEBA = [{ titulo: 'Notificaciones activadas', cuerpo: 'Este teléfono ya recibe los avisos de Órbita.', hora: 'ahora' }]

export function CuadroDeInvitacion({ telefono, onCerrar }: { telefono: EstadoDelTelefono; onCerrar: () => void }) {
  const [pidiendo, setPidiendo] = useState(false)
  // Si salió la de prueba. null: todavía no se sabe.
  const [salio, setSalio] = useState<boolean | null>(null)
  const [intento, setIntento] = useState(0)
  const { token } = telefono

  useEffect(() => {
    const estado = estadoDelTelefono()
    if (!token || !estado) return
    let sigue = true
    void probarEsteTelefono(estado).then((bien) => { if (sigue) setSalio(bien) })
    return () => { sigue = false }
  }, [token, intento])

  const activar = () => {
    setPidiendo(true)
    window.addEventListener(EVENTO_DEL_TELEFONO, () => {
      setPidiendo(false)
      // Dijo que no en el pedido del teléfono: es un «Ahora no».
      if (estadoDelTelefono()?.permiso === 'denegado') onCerrar()
    }, { once: true })
    pedirALaApp('pedir')
  }
  const reintentar = () => { setSalio(null); setIntento((n) => n + 1); pedirALaApp('estado') }

  // Con permiso y sin token, el teléfono no se pudo conectar.
  const falta = pidiendo ? 'activando' : loQueFalta(telefono)
  const paso: Paso = falta ?? (salio ? 'lista' : salio === false || !token ? 'fallo' : 'activando')
  const { titulo, texto } = TEXTOS[paso]

  return (
    // Sale sola: un toque que iba a la pantalla no la cierra.
    <ModalShell title={titulo} onClose={onCerrar} cerrarAlClickAfuera={false} portada={<Portada avisos={paso === 'lista' ? LA_DE_PRUEBA : EJEMPLOS} />}>
      <div className="sa-invitacion" aria-live="polite">
        <h3>{titulo}</h3>
        <p>{texto}</p>
      </div>
      <div className="sa-acciones">
        {paso !== 'lista' && <button type="button" className="ds-hover" style={btnGhost} onClick={onCerrar}>{paso === 'fallo' ? 'Cerrar' : 'Ahora no'}</button>}
        {paso === 'activar' && <button type="button" className="ds-hover" style={btnPrimary} onClick={activar}>Activar notificaciones</button>}
        {paso === 'activando' && <button type="button" style={{ ...btnPrimary, opacity: 0.6 }} disabled>Activando…</button>}
        {paso === 'ajustes' && <button type="button" className="ds-hover" style={btnPrimary} onClick={() => pedirALaApp('ajustes')}>Abrir los ajustes</button>}
        {paso === 'fallo' && <button type="button" className="ds-hover" style={btnPrimary} onClick={reintentar}>Reintentar</button>}
        {paso === 'lista' && <button type="button" className="ds-hover" style={btnPrimary} onClick={onCerrar}>Listo</button>}
      </div>
    </ModalShell>
  )
}

/** El cielo de Órbita con las notificaciones como se ven en el teléfono. Es un dibujo: el texto de abajo dice lo mismo. */
function Portada({ avisos }: { avisos: typeof EJEMPLOS }) {
  return (
    <div className="sa-invitacion-cielo" aria-hidden="true">
      <Horizonte />
      {avisos.map((a) => (
        <div key={a.titulo} className="sa-ejemplo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/apple-touch-icon.png" alt="" width={36} height={36} />
          <b>{a.titulo}</b>
          <time>{a.hora}</time>
          <span>{a.cuerpo}</span>
        </div>
      ))}
    </div>
  )
}
