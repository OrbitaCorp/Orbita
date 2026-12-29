import { useImperativeHandle, useRef, useState, type Ref } from 'react'
import { htmlDelPapel, type DatosDelPapel } from '../datos/papel'
import type { ConfigPos } from '../datos/tipos'
import { usePos } from './usePos'

export interface PapelRef { imprimir: () => void }

/** El ticket en pantalla. `imprimir` manda este mismo papel a la impresora. */
export function Papel({ datos, ref, config }: { datos: DatosDelPapel; ref?: Ref<PapelRef>; config?: ConfigPos }) {
  const { base } = usePos()
  const marco = useRef<HTMLIFrameElement>(null)
  const [alto, setAlto] = useState(320)
  useImperativeHandle(ref, () => ({ imprimir: () => { const w = marco.current?.contentWindow; w?.focus(); w?.print() } }), [])
  return (
    <iframe ref={marco} title="Ticket" className="pos-papel" style={{ height: alto }} srcDoc={htmlDelPapel(datos, base.negocio, config ?? base.config)}
      onLoad={() => { const h = marco.current?.contentDocument?.body.scrollHeight; if (h) setAlto(h + 2) }} />
  )
}
