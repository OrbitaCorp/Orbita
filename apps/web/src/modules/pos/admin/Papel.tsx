import { useImperativeHandle, useRef, useState, type Ref } from 'react'
import { htmlDelPapel, type DatosDelPapel } from '../datos/papel'
import type { ConfigPos } from '../datos/tipos'
import { usePos } from './usePos'

export interface PapelRef { imprimir: () => void }

/** El ticket en pantalla. `imprimir` manda este mismo papel a la impresora. */
/** Una hoja lista para imprimir, a la vista. Lo que se ve es lo que sale. */
export function Hoja({ html, titulo, ref, ancho, minimo = 320 }: { html: string; titulo: string; ref?: Ref<PapelRef>; ancho?: number | string; minimo?: number }) {
  const marco = useRef<HTMLIFrameElement>(null)
  const [alto, setAlto] = useState(minimo)
  useImperativeHandle(ref, () => ({ imprimir: () => { const w = marco.current?.contentWindow; w?.focus(); w?.print() } }), [])
  return (
    <iframe ref={marco} title={titulo} className="pos-papel" style={{ height: alto, maxWidth: ancho }} srcDoc={html}
      onLoad={() => { const h = marco.current?.contentDocument?.body.scrollHeight; if (h) setAlto(h + 2) }} />
  )
}

export function Papel({ datos, ref, config }: { datos: DatosDelPapel; ref?: Ref<PapelRef>; config?: ConfigPos }) {
  const { base, sucursal } = usePos()
  // En otro local, el ticket lleva su dirección.
  const negocio = sucursal?.direccion ? { ...base.negocio, direccion: sucursal.direccion } : base.negocio
  return <Hoja ref={ref} titulo="Ticket" html={htmlDelPapel(datos, negocio, config ?? base.config)} />
}
