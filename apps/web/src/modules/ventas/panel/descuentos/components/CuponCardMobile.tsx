import { useState } from 'react'
import { Pencil, Copy, BarChart2, Trash2, Clipboard, Link2, Power, PowerOff } from 'lucide-react'
import { MenuContextual } from '../../../_shared/components'
import type { ItemMenuContextual } from '../../../_shared/components'
import { LinkCompartibleModal } from './LinkCompartibleModal'
import { useToggleCupon } from '../hooks/useToggleCupon'
import { useEliminarCupon } from '../hooks/useEliminarCupon'
import { useDuplicarCupon } from '../hooks/useDuplicarCupon'
import { tipoCuponLabelKey, TIPO_CUPON_LABELS, ESTADO_CUPON_LABELS } from '../types'
import type { Cupon } from '../types'
import { fmtRangoVigencia } from '../utils'
import { COLOR_ESTADO } from '../movil'

const fmtValor = (c: Cupon) =>
  c.tipoDescuento === 'porcentaje'
    ? `${c.valor}%`
    : `$ ${c.valor.toLocaleString('es-AR')}`

interface Props {
  cupon: Cupon
  onEditar: (id: string) => void
  onVerMetricas: () => void
}

export function CuponCardMobile({ cupon, onEditar, onVerMetricas }: Props) {
  const [copiado, setCopiado] = useState(false)
  const [showLinkModal, setShowLinkModal] = useState(false)
  const toggle = useToggleCupon()
  const eliminar = useEliminarCupon()
  const duplicar = useDuplicarCupon()
  const tipoLabel = TIPO_CUPON_LABELS[tipoCuponLabelKey(cupon.tipoDescuento, cupon.alcance)]

  function copiarCodigo() {
    navigator.clipboard.writeText(cupon.codigo).catch(() => {})
    setCopiado(true)
    setTimeout(() => setCopiado(false), 1500)
  }

  function handleToggle() {
    if (cupon.activo && !window.confirm('¿Desactivar este cupón? Los clientes no podrán canjearlo.')) return
    toggle.mutate({ id: cupon.id, activo: !cupon.activo })
  }

  const items: ItemMenuContextual[] = [
    { label: 'Editar', Icono: Pencil, onClick: () => onEditar(cupon.id) },
    { label: cupon.activo ? 'Desactivar' : 'Activar', Icono: cupon.activo ? PowerOff : Power, destructivo: cupon.activo, onClick: handleToggle },
    { label: 'Duplicar', Icono: Copy, onClick: () => duplicar.mutate(cupon.id) },
    { label: 'Compartir', Icono: Link2, onClick: () => setShowLinkModal(true) },
    { label: 'Ver métricas', Icono: BarChart2, onClick: onVerMetricas },
    { label: copiado ? 'Copiado' : 'Copiar código', Icono: Clipboard, onClick: copiarCodigo },
    { label: 'Eliminar', Icono: Trash2, destructivo: true, separadorAntes: true, onClick: () => eliminar.mutate(cupon.id) },
  ]
  // Vencido o agotado no se prende ni se apaga desde la lista: queda el menú.
  const conInterruptor = cupon.estado !== 'expirado' && cupon.estado !== 'agotado'
  const apagado = !cupon.activo || cupon.estado === 'expirado' || cupon.estado === 'agotado'

  // Fila de la lista del celular: tocarla abre el cupón (editar), el
  // interruptor lo prende o lo pausa y el menú tiene el resto de las acciones.
  return (
    <>
      {showLinkModal && <LinkCompartibleModal cupon={cupon} onClose={() => setShowLinkModal(false)} />}
      <div
        className="dsc-fila ds-hover"
        role="button"
        tabIndex={0}
        onClick={() => onEditar(cupon.id)}
        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onEditar(cupon.id) } }}
      >
        <div className="dsc-fila-textos">
          <span className={`dsc-t1 dsc-codigo${apagado ? ' dsc-t1-apagado' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cupon.codigo}</span>
            {cupon.link_activo && <Link2 size={13} color="var(--color-primary)" style={{ flexShrink: 0 }} aria-label="Con link para compartir" />}
          </span>
          <span className="dsc-t2">{tipoLabel} · <span className="dsc-mono">{fmtValor(cupon)}</span>{cupon.nombre ? ` · ${cupon.nombre}` : ''}</span>
          <span className="dsc-t2">
            <span style={{ color: COLOR_ESTADO[cupon.estado] ?? 'var(--color-muted)', fontWeight: 500 }}>{ESTADO_CUPON_LABELS[cupon.estado]}</span>
            {' · '}<span className="dsc-mono">{fmtRangoVigencia(cupon.fechaInicio, cupon.fechaExpiracion)}</span>
            {' · '}<span className="dsc-mono">{cupon.usosConsumidos} / {cupon.usosMaxTotal ?? '∞'}</span> usos
          </span>
        </div>
        {conInterruptor && (
          <button
            type="button"
            role="switch"
            className="dsc-switch"
            aria-checked={cupon.activo}
            aria-label={`Activo: ${cupon.codigo}`}
            disabled={toggle.isPending}
            onClick={(e) => { e.stopPropagation(); handleToggle() }}
          >
            <span />
          </button>
        )}
        <div className="dsc-menu" onClick={e => e.stopPropagation()}>
          <MenuContextual items={items} />
        </div>
      </div>
    </>
  )
}
