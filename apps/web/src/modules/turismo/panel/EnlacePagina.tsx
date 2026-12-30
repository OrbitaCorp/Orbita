// Los accesos a una página publicada del sitio (un destino, una nota): verla o copiar su enlace.
import { useState } from 'react'
import { Check, Copy, ExternalLink } from 'lucide-react'
import { ROOT_DOMAIN } from '@/lib/tenant'

const estilo: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, padding: 0, border: 'none', background: 'none',
  color: 'var(--color-text)', fontFamily: 'inherit', fontSize: 14, fontWeight: 600, textDecoration: 'none', cursor: 'pointer',
}

/** `ruta` va sin barra adelante: «traslados/aeropuerto», «blog/que-llevar». */
export function EnlacePagina({ slug, ruta }: { slug: string; ruta: string }) {
  const [copiado, setCopiado] = useState(false)
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`https://${slug}.${ROOT_DOMAIN}/${ruta}`)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch { /* sin portapapeles */ }
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 18px', marginTop: 6 }}>
      <a href={`/tienda/${slug}/${ruta}`} target="_blank" rel="noopener noreferrer" style={estilo}>
        <ExternalLink size={15} aria-hidden="true" /> Ver página
      </a>
      <button type="button" onClick={copiar} style={estilo}>
        {copiado ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {copiado ? 'Copiado' : 'Copiar enlace'}
      </button>
    </div>
  )
}
