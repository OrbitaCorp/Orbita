// La ambientación de la fecha en el hero de las opciones: lo mismo que muestra la portada de hoy (los globos con el año, el
// saludo), para que elegir una opción no apague la temática que esté publicada (Superadmin → Sitio web).
import { useSitio } from '@/lib/sitio/SitioContext'
import { coloresDeFiesta } from '@/lib/sitio/color'
import { conDetallesDeAnioNuevo } from '@/lib/sitio/tematicas'
import { GlobosDelAnio } from '@/modules/landing/components/v2/tematica/DetallesAnioNuevo'

export function Saludo() {
    const { tematica } = useSitio()
    const { insignia } = tematica.hero
    if (!insignia) return null
    const texto = <p style={{ fontSize: 17, fontWeight: 650 }}>{insignia}</p>
    return <div className="lo-saludo">{conDetallesDeAnioNuevo(tematica) ? <GlobosDelAnio colores={coloresDeFiesta(tematica)}>{texto}</GlobosDelAnio> : texto}</div>
}
