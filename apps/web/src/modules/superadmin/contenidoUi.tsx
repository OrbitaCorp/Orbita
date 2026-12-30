import { useCallback, useEffect, useState } from 'react'
import { PlatformApiError } from '@/lib/platform/api'
import { ErrorBox, btnGhostSm } from './ui'

// Piezas compartidas por el contenido de las cuentas de la empresa en Marketing (Instagram y TikTok): publicaciones,
// comentarios y números. Son pantallas de lectura que muestran tal cual el motivo que da el servidor cuando falla
// (por ejemplo "Falta autorizar los comentarios: volvé a conectar Instagram") en vez de un "no se pudo cargar" mudo.

/** El motivo de un error de la API, o `porDefecto` si no hay uno legible. */
export function motivoDe(e: unknown, porDefecto: string): string {
  if (e instanceof PlatformApiError && e.message && !/^Platform API \d+$/.test(e.message)) return e.message
  return porDefecto
}

/** Carga con motivo del error y `recargar`. `fn` se vuelve a pedir cuando cambia `deps` o se llama a `recargar`. */
export function useCarga<T>(fn: () => Promise<T>, deps: unknown[], porDefecto = 'No se pudo cargar. Probá de nuevo.') {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [n, setN] = useState(0)

  useEffect(() => {
    let vigente = true
    setCargando(true)
    fn()
      .then((r) => { if (vigente) { setData(r); setError('') } })
      .catch((e: unknown) => { if (vigente) setError(motivoDe(e, porDefecto)) })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n])

  const recargar = useCallback(() => setN((x) => x + 1), [])
  return { data, error, cargando, recargar, setData }
}

export function ErrorConReintento({ msg, onReintentar }: { msg: string; onReintentar: () => void }) {
  return <ErrorBox msg={msg} action={<button type="button" onClick={onReintentar} className="ds-hover" style={btnGhostSm}>Reintentar</button>} />
}

/** Con qué cuenta se está trabajando: encabeza TikTok, Instagram y WhatsApp de la misma manera. */
export function Cuenta({ titulo, imagen, nombre, acciones, children }: { titulo: string; imagen?: React.ReactNode; nombre: React.ReactNode; acciones?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="mk-cuenta">
      {imagen}
      <div>
        <h2>{titulo}</h2>
        <strong>{nombre}</strong>
        {children}
      </div>
      {acciones && <div className="mk-cuenta-acciones">{acciones}</div>}
    </section>
  )
}

/** Un número con su nombre, y cuánto cambió contra el período anterior si se sabe. En cada grupo (`mk-numeros`) uno manda: el `principal`. */
export function Numero({ etiqueta, valor, de, cambio, ayuda, principal }: { etiqueta: string; valor: string; de?: number; cambio?: number | null; ayuda?: string; principal?: boolean }) {
  return (
    <div title={ayuda} className="mk-num" data-principal={principal ? '' : undefined}>
      <span>{etiqueta}</span>
      <strong>{valor}</strong>
      {de !== undefined && <small>de {de.toLocaleString('es-AR')}</small>}
      {cambio !== undefined && cambio !== null && (
        <small>
          <b className="mk-cambio" data-baja={cambio >= 0 ? undefined : ''}>{cambio >= 0 ? '+' : '−'}{Math.abs(cambio)}%</b>
          <span className={principal ? undefined : 'sa-oculto'}> vs. el período anterior</span>
        </small>
      )}
    </div>
  )
}

/** Los números de una lista de trabajo. La línea que los cierra se pinta hasta donde se llegó. */
export function Avance({ pct, children }: { pct: number; children: React.ReactNode }) {
  return (
    <div className="mk-avanza">
      <div className="mk-numeros">{children}</div>
      <div aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>
    </div>
  )
}

/** Las direcciones de TikTok e Instagram vencen: si una foto ya no carga queda el recuadro, no un ícono roto. */
export const sinFoto = (e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.visibility = 'hidden' }
/** La imagen de una publicación: vertical (4:5) o, con `alta`, como un video de TikTok (9:16). */
export function Miniatura({ url, alta, children }: { url: string | null; alta?: boolean; children?: React.ReactNode }) {
  return (
    <div className="mk-miniatura" data-alta={alta ? '' : undefined}>
      {url && <img key={url} src={url} alt="" loading="lazy" onError={sinFoto} />}
      {children}
    </div>
  )
}

/** Una fila de números chicos (me gusta, comentarios, vistas…) bajo una publicación. */
export function Cifras({ items }: { items: { etiqueta: string; valor: string }[] }) {
  return (
    <div className="mk-cifras">
      {items.map((i) => (
        <span key={i.etiqueta}><b>{i.valor}</b> {i.etiqueta}</span>
      ))}
    </div>
  )
}
