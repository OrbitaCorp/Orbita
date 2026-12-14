// Barra superior del panel: un botón que abre el chat con Orbi en el WhatsApp de Órbita, para manejar la tienda desde
// el celular (pedido del usuario, 14/12/2026: antes solo estaba la tarjeta del Inicio, abajo de todo). Mismo tamaño que
// los demás botones de ícono. Solo para propietario o administrador, fuera de la demo y con la función prendida.

import { useAuth } from '@/hooks/useAuth'
import { esVisitanteDemo } from '@/lib/demo/modo'
import { IconoWhatsapp, VERDE } from '@/modules/landing/components/v2/whatsappOrbita'
import { enlaceDeOrbi, useNumeroDeOrbi } from './orbiPorWhatsapp'

export const TITULO_BOTON_WHATSAPP_ORBI = 'Manejá tu tienda por WhatsApp'

export default function BotonWhatsappOrbi() {
  const { user } = useAuth()
  const puede = user?.type === 'member' && (user.role === 'owner' || user.role === 'admin') && !esVisitanteDemo()
  const numero = useNumeroDeOrbi(puede)
  if (!puede || !numero) return null
  return (
    <a
      href={enlaceDeOrbi(numero)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${TITULO_BOTON_WHATSAPP_ORBI} con Orbi (abre WhatsApp)`}
      title={`${TITULO_BOTON_WHATSAPP_ORBI} con Orbi`}
      data-ayuda="whatsapp-orbi"
      className="admin-whatsapp-orbi ds-hover grid place-items-center rounded-lg"
      style={{ width: 36, height: 36, background: 'transparent', border: '1px solid var(--color-border)', flexShrink: 0 }}
    >
      <IconoWhatsapp size={18} color={VERDE} />
    </a>
  )
}
