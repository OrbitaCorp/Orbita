// Las fotos de una propiedad o de un salón, en mosaico, y el visor para verlas
// de a una. Sin fotos (una propiedad nueva del panel real) no se dibuja: la
// grilla vacía dejaba un hueco.
import { useCallback, useState } from 'react'
import { ArrowRight, ChevronLeft } from 'lucide-react'
import { Modal } from '@/design-system/reservas/piezas'

export function Galeria({ fotos }: { fotos: string[] }) {
  const [abierta, setAbierta] = useState<number | null>(null)
  if (!fotos.length) return null
  return (
    <>
      <div className="als-galeria" data-n={Math.min(fotos.length, 5)}>
        {fotos.slice(0, 5).map((f, i) => (
          <button key={`${i}-${f}`} type="button" onClick={() => setAbierta(i)} aria-label={`Ver foto ${i + 1} de ${fotos.length}`}>
            <img src={f} alt="" loading="lazy" />
            {i === 4 && fotos.length > 5 && <span className="als-galeria-mas">+{fotos.length - 5}</span>}
          </button>
        ))}
      </div>
      <Visor fotos={fotos} abierta={abierta} onAbierta={setAbierta} />
    </>
  )
}

/** El visor a pantalla: `abierta` es la foto que se ve, null si está cerrado. */
export function Visor({ fotos, abierta, onAbierta }: { fotos: string[]; abierta: number | null; onAbierta: (i: number | null) => void }) {
  // Estable a propósito: el modal vuelve a enfocar su caja cada vez que cambia onCerrar, y acá se pasa de foto sin cerrarlo.
  const cerrar = useCallback(() => onAbierta(null), [onAbierta])
  if (abierta === null) return null
  return (
    <Modal titulo={`Foto ${abierta + 1} de ${fotos.length}`} onCerrar={cerrar} ancho={860}
      pie={<>
        <button type="button" className="rv-btn" onClick={() => onAbierta((abierta + fotos.length - 1) % fotos.length)}><ChevronLeft size={16} aria-hidden /> Anterior</button>
        <button type="button" className="rv-btn" onClick={() => onAbierta((abierta + 1) % fotos.length)}>Siguiente <ArrowRight size={16} aria-hidden /></button>
      </>}>
      <img src={fotos[abierta]} alt="" style={{ width: '100%', borderRadius: 10, aspectRatio: '16 / 10', objectFit: 'cover' }} />
    </Modal>
  )
}
