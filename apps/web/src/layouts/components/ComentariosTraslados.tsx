// El cuadro de comentarios de los pilotos (modules/turnos/admin/ComentariosPiloto.tsx) en el panel de Traslados. La API dice
// en qué negocios aparece; acá solo se le pregunta si el negocio es del rubro.
import { useRouter } from 'next/router'
import { useAuth } from '@/hooks/useAuth'
import { esRubroTurismo } from '@/modules/turismo/tipos'
import ComentariosPiloto from '@/modules/turnos/admin/ComentariosPiloto'
import { pantallaDeTraslados } from './pantallaDeTraslados'

export default function ComentariosTraslados() {
    const { query } = useRouter()
    const { user } = useAuth()
    if (user?.type !== 'member' || !esRubroTurismo(user.business.industry)) return null
    const partes = Array.isArray(query.slug) ? query.slug : []
    const vista = typeof query.vista === 'string' ? query.vista : ''
    return (
        <div className="com-traslados">
            {/* En el celular, por encima de la barra de abajo. */}
            <style>{`html[data-app-barra='1'] .com-traslados { --rv-pie: calc(58px + env(safe-area-inset-bottom, 0px)); }`}</style>
            <ComentariosPiloto cuentaId={user.member.id} pantalla={pantallaDeTraslados(partes[partes.length - 1] ?? 'dashboard', vista)} conEstilo />
        </div>
    )
}
