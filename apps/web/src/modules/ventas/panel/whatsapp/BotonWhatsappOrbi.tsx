// Barra superior del panel: un botón que abre el chat con Orbi en el WhatsApp de Órbita, para manejar la tienda desde
// el celular (pedido del usuario, 14/12/2026: antes solo estaba la tarjeta del Inicio, abajo de todo). Mismo tamaño que
// los demás botones de ícono. Solo para propietario o administrador, fuera de la demo y con la función prendida. Con el plan
// Base, en vez de abrir el chat pregunta «¿Sabías que…?» (SabiasQueAvanzado.tsx).

import { useState, type CSSProperties } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { esVisitanteDemo } from '@/lib/demo/modo'
import { IconoWhatsapp, VERDE } from '@/modules/landing/components/v2/whatsappOrbita'
import { enlaceDeOrbi, useOrbiEnWhatsapp } from './orbiPorWhatsapp'
import SabiasQueAvanzado from './SabiasQueAvanzado'

export const TITULO_BOTON_WHATSAPP_ORBI = 'Manejá tu tienda por WhatsApp'

const CLASE = 'admin-whatsapp-orbi ds-hover grid place-items-center rounded-lg'
const ESTILO: CSSProperties = { width: 36, height: 36, background: 'transparent', border: '1px solid var(--color-border)', flexShrink: 0 }

export default function BotonWhatsappOrbi() {
  const [sabias, setSabias] = useState(false)
  const { user } = useAuth()
  const puede = user?.type === 'member' && (user.role === 'owner' || user.role === 'admin') && !esVisitanteDemo()
  const orbi = useOrbiEnWhatsapp(puede)
  if (!puede || !orbi) return null
  if (orbi.sinPlan) {
    return (
      <>
        <button
          type="button"
          onClick={() => setSabias(true)}
          aria-label={`${TITULO_BOTON_WHATSAPP_ORBI} con el plan Avanzado`}
          title={`${TITULO_BOTON_WHATSAPP_ORBI} con el plan Avanzado`}
          data-ayuda="whatsapp-orbi"
          className={CLASE}
          style={{ ...ESTILO, cursor: 'pointer' }}
        >
          <IconoWhatsapp size={18} color={VERDE} />
        </button>
        <SabiasQueAvanzado abierto={sabias} onCerrar={() => setSabias(false)} />
      </>
    )
  }
  return (
    <a
      href={enlaceDeOrbi(orbi.numero)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${TITULO_BOTON_WHATSAPP_ORBI} con Orbi (abre WhatsApp)`}
      title={`${TITULO_BOTON_WHATSAPP_ORBI} con Orbi`}
      data-ayuda="whatsapp-orbi"
      className={CLASE}
      style={ESTILO}
    >
      <IconoWhatsapp size={18} color={VERDE} />
    </a>
  )
}
