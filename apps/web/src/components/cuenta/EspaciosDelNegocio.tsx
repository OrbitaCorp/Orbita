// El menú de la tarjeta del negocio, arriba de la barra lateral (LayoutPanel,
// `menuNegocio`): en qué espacio se está, los otros de la cuenta y crear uno
// nuevo (otro rubro de Turnos, una tienda…). Lo usa Turnos; Alquileres lo tiene
// en el menú del avatar (EspaciosEnReservas). Se monta al abrirlo: recién ahí
// se pide la lista.
import { Check, Plus } from 'lucide-react'
import { detalleDe, type Espacio } from '@/lib/auth/espacios'
import { ROOT_DOMAIN } from '@/lib/tenant'
import { siglas } from '@/design-system/reservas/siglas'
import { useEspacios } from './useEspacios'

interface Props {
  negocio: string
  rubro: string
  /** El rubro fino de otro espacio ("Barbería"), si el módulo lo conoce; si no, se ve el módulo. */
  rubroDe?: (e: Espacio) => string | undefined
}

export function EspaciosDelNegocio({ negocio, rubro, rubroDe }: Props) {
  const { otros, abriendo, error, abrir, crear } = useEspacios(true)
  return (
    <>
      <div className="rvp-flota-grupo">Cambiar de espacio</div>
      <div className="rvp-flota-item" aria-current="true" style={{ cursor: 'default' }}>
        <span aria-hidden className="rvp-sigla">{siglas(negocio)}</span>
        <span><span className="rvp-flota-t">{negocio}</span><span className="rvp-flota-d">{rubro}</span></span>
        <Check size={16} strokeWidth={2} aria-label="Estás en este espacio" style={{ color: 'var(--color-primary)', flexShrink: 0 }} />
      </div>
      {otros.map(e => {
        const fino = rubroDe?.(e)
        return (
          <button key={e.id} type="button" className="ds-hover rvp-flota-item" disabled={abriendo !== null} aria-busy={abriendo === e.id} onClick={() => abrir(e.id)}>
            <span aria-hidden className="rvp-sigla">{siglas(e.nombre)}</span>
            <span>
              <span className="rvp-flota-t">{e.nombre}</span>
              <span className="rvp-flota-d">{abriendo === e.id ? 'Abriendo…' : fino ? `${fino} · ${e.subdominio}.${ROOT_DOMAIN}` : detalleDe(e)}</span>
            </span>
          </button>
        )
      })}
      {error && <p role="alert" style={{ margin: 0, padding: '4px 10px', fontSize: 12, color: 'var(--color-error)' }}>{error}</p>}
      {crear && (
        <div role="presentation" className="rvp-flota-salir">
          <a href={crear} className="ds-hover rvp-flota-item" style={{ textDecoration: 'none' }}>
            <span aria-hidden className="rvp-flota-ico" style={{ color: 'var(--color-muted)', background: 'var(--color-surface-alt)', width: 34, height: 34 }}><Plus size={16} strokeWidth={1.7} /></span>
            <span><span className="rvp-flota-t">Crear otro espacio</span><span className="rvp-flota-d">Otro rubro, con su agenda y su plan</span></span>
          </a>
        </div>
      )}
    </>
  )
}
