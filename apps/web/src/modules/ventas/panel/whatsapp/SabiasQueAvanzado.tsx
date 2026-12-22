// «¿Sabías que…?»: lo que ve quien tiene el plan Base al tocar el WhatsApp de Orbi (la barra de arriba en la compu, Más en
// el celular). Manejar la tienda por WhatsApp es del plan Avanzado (19/12/2026): en vez de mandarlo a un chat que le va a
// decir que no, le cuenta qué podría hacer y lo lleva a Suscripción. En el Inicio lo mismo lo dice ManejaPorWhatsapp.tsx.

import { useRouter } from 'next/router'
import { useAuth } from '@/hooks/useAuth'
import { adminPath, currentSlug } from '@/lib/tenant'
import { Button } from '@/design-system/components/Button'
import { Modal } from '@/design-system/components/Modal'
import { useEnApp } from '@/lib/app/enApp'

export const SABIAS_QUE = '¿Sabías que con el plan Avanzado podés manejar tu tienda por WhatsApp?'

const QUE_HACE = [
  'Le mandás la foto de un producto y lo carga: propone el nombre y la categoría, y vos le decís el precio.',
  'Le pedís la imagen para publicar, con el fondo limpio y el precio.',
  'Cambia precios y stock, y crea descuentos y cupones.',
  'Te cuenta tus ventas y tus pedidos cuando se lo preguntás.',
]

export default function SabiasQueAvanzado({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const router = useRouter()
  const { user } = useAuth()
  // Dentro de la app de celular cuenta qué es, sin el botón que lleva a contratar (las tiendas de apps no lo permiten).
  const enLaApp = useEnApp()
  const verPlan = () => {
    onCerrar()
    const negocioId = currentSlug() ?? (user?.type === 'member' ? user.business.subdomain : '')
    void router.push({ pathname: adminPath(negocioId, 'ventas', 'configuracion'), query: { vista: 'suscripcion' } })
  }
  return (
    <Modal
      isOpen={abierto}
      onClose={onCerrar}
      title={SABIAS_QUE}
      maxWidth={460}
      footer={enLaApp ? <Button size="sm" onClick={onCerrar}>Entendido</Button> : (
        <>
          <Button size="sm" variant="outline" onClick={onCerrar}>Ahora no</Button>
          <Button size="sm" onClick={verPlan}>Ver plan Avanzado</Button>
        </>
      )}
    >
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--color-body)' }}>
        Le escribís a Orbi como a un empleado, desde tu celular:
      </p>
      <ul style={{ margin: '10px 0 0', paddingLeft: 18, display: 'grid', gap: 8, listStyle: 'disc', fontSize: 14, lineHeight: 1.5, color: 'var(--color-body)' }}>
        {QUE_HACE.map((t) => <li key={t}>{t}</li>)}
      </ul>
    </Modal>
  )
}
