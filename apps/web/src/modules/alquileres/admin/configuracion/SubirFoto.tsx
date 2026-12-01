// El botón que sube una foto de una cancha o de una propiedad desde el panel
// real. Abre el selector de archivos, revisa que sea una imagen de hasta
// 10 MB (fotos.ts) y la sube; cuando llega la dirección, la pasa a la pantalla,
// que la guarda con "Guardar cambios" como cualquier otro dato.
import { useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { panelUploadStorefrontImage } from '@/lib/api'
import { motivoFotoInvalida } from './fotos'

export default function SubirFoto({ texto, onSubida, deshabilitado = false }: { texto: string; onSubida: (url: string) => void; deshabilitado?: boolean }) {
  const archivo = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const elegir = async (f: File | undefined) => {
    if (archivo.current) archivo.current.value = '' // para poder volver a elegir el mismo archivo
    if (!f || subiendo) return
    const motivo = motivoFotoInvalida(f)
    if (motivo) { setError(motivo); return }
    setError(null)
    setSubiendo(true)
    try {
      const { url } = await panelUploadStorefrontImage(f, f.name)
      onSubida(url)
    } catch (e) {
      setError(e instanceof Error && e.message && !(e instanceof TypeError) ? e.message : 'No pudimos subir la foto. Revisá tu conexión y probá de nuevo.')
    } finally {
      setSubiendo(false)
    }
  }

  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 6 }}>
      <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => void elegir(e.target.files?.[0])} aria-label={texto} />
      <button type="button" className="rv-btn rv-btn--sm" disabled={deshabilitado || subiendo} aria-busy={subiendo} onClick={() => archivo.current?.click()}>
        <ImagePlus size={15} aria-hidden /> {subiendo ? 'Subiendo…' : texto}
      </button>
      {error && <span className="rv-error" role="alert">{error}</span>}
    </span>
  )
}
