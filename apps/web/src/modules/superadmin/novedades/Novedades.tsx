import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { datosDeApp } from '@/lib/app/enApp'
import { Horizonte } from '../Horizonte'
import { ModalShell, btnPrimary } from '../ui'
import { anotarVistas, leerVistas, loNuevo, type LoNuevo } from './cuales'

// El cartel con lo que cambió, al abrir la app después de una actualización.
// Qué dice y cómo se le suma algo: lista.ts. Fuera de la app no sale nunca.

// Primero se ve la pantalla. Es menos que lo que espera la invitación a las
// notificaciones (avisos/Invitacion.tsx): si salen las dos, esta va primero y la
// otra aguarda a que se cierre.
const DEMORA_MS = 600

export function Novedades() {
  const [nuevo, setNuevo] = useState<LoNuevo | null>(null)

  useEffect(() => {
    const app = datosDeApp()
    const hay = app && loNuevo(app, leerVistas())
    if (!hay) return
    const espera = setInterval(() => {
      if (document.querySelector('[role="dialog"]')) return
      clearInterval(espera)
      setNuevo(hay)
    }, DEMORA_MS)
    return () => clearInterval(espera)
  }, [])

  if (!nuevo) return null
  const cerrar = () => { anotarVistas(nuevo.ids); setNuevo(null) }
  return createPortal(<CuadroDeNovedades nuevo={nuevo} onCerrar={cerrar} />, document.body)
}

export function CuadroDeNovedades({ nuevo, onCerrar }: { nuevo: LoNuevo; onCerrar: () => void }) {
  const titulo = 'La app se actualizó'
  return (
    // Sale solo: un toque que iba a la pantalla no lo cierra.
    <ModalShell title={titulo} onClose={onCerrar} cerrarAlClickAfuera={false} portada={<Portada />}>
      <div className="sa-invitacion">
        <h3>{titulo}</h3>
        <p>{nuevo.version ? `Ya tenés la versión ${nuevo.version}. Esto es lo nuevo:` : 'Esto es lo nuevo:'}</p>
      </div>
      <ul className="sa-novedades">
        {nuevo.cambios.map((c) => (
          <li key={c.titulo}>
            <c.icono size={26} strokeWidth={1.6} />
            <b>{c.titulo}</b>
            <span>{c.texto}</span>
          </li>
        ))}
      </ul>
      <div className="sa-acciones">
        <button type="button" className="ds-hover" style={btnPrimary} onClick={onCerrar}>Entendido</button>
      </div>
    </ModalShell>
  )
}

function Portada() {
  return (
    <div className="sa-invitacion-cielo sa-novedades-cielo" aria-hidden="true">
      <Horizonte />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/apple-touch-icon.png" alt="" width={68} height={68} />
    </div>
  )
}
