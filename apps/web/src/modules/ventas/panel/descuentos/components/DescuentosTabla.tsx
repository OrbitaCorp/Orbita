import { useState } from 'react'
import { ChevronUp, ChevronDown, ChevronsUpDown, Pencil, Copy, BarChart2, Trash2, Tag, Power, PowerOff, Link2 } from 'lucide-react'
import { MenuContextual } from '../../../_shared/components'
import type { ItemMenuContextual } from '../../../_shared/components'
import { BadgeEstado } from './BadgeEstado'
import { BadgeTipo } from './BadgeTipo'
import { LinkDescuentoModal } from './LinkDescuentoModal'
import { TerminaEn } from './TerminaEn'
import { SkeletonTablaDescuentos } from './DescuentosSkeleton'
import { useToggleDescuento } from '../hooks/useToggleDescuento'
import { useEliminarDescuento } from '../hooks/useEliminarDescuento'
import { useDuplicarDescuento } from '../hooks/useDuplicarDescuento'
import type { Descuento, OrdenDireccion } from '../types'
import { ESTADO_DESCUENTO_LABELS, TIPO_DESCUENTO_LABELS } from '../types'
import { COLOR_ESTADO } from '../movil'
import { fmtFechaHora, fmtRangoVigencia, isoADisplay } from '../utils'
import { OrbiPetVacio } from '@/components/orbi/pet/OrbiPetVacio'

// Columna "Vigencia": para la oferta relámpago el fin es un instante exacto,
// así que se muestra con la hora ("04/09 – 12/09/2026 23:59"); el resto,
// solo fechas.
function vigenciaDe(d: Descuento): string {
  if (d.tipo === 'oferta_relampago' && d.fechaFin) {
    const [y, m, dd] = d.fechaInicio.split('T')[0].split('-')
    const fin = fmtFechaHora(d.fechaFin)
    const finAnio = fin.slice(6, 10)
    return y === finAnio ? `${dd}/${m} – ${fin}` : `${isoADisplay(d.fechaInicio)} – ${fin}`
  }
  return fmtRangoVigencia(d.fechaInicio, d.fechaFin)
}

const MONO: React.CSSProperties = { fontFamily: '"Geist Mono", "Fira Code", monospace' }
const COLS = '2fr 1.1fr 1.3fr 1.3fr 0.9fr 0.75fr 1.1fr'
const HEADS = ['Nombre', 'Tipo', 'Alcance', 'Vigencia', 'Estado', 'Usos', 'Acciones']
const HEADS_ORD: Record<string, string> = { Nombre: 'nombre', Vigencia: 'vigencia', Estado: 'estado', Usos: 'usos' }

interface Props {
  datos: Descuento[]
  isLoading: boolean
  ordenColumna: string
  ordenDireccion: OrdenDireccion
  onOrdenar: (col: string) => void
  onVerDetalle: (id: string) => void
  onEditar: (id: string) => void
  onVerMetricas: () => void
  /** Sin estado, tipo ni búsqueda: el vacío es que todavía no hay ninguno. */
  sinFiltros?: boolean
}

function Th({ label, ordenColumna, ordenDireccion, onOrdenar }: {
  label: string; ordenColumna: string; ordenDireccion: OrdenDireccion; onOrdenar: (c: string) => void
}) {
  const colKey = HEADS_ORD[label]
  const activo = colKey && ordenColumna === colKey
  // Estas columnas tienen los datos alineados a la derecha en la fila, así que
  // el header tiene que acompañar (antes quedaba a la izquierda, desalineado).
  const alinearDer = ['Usos', 'Acciones'].includes(label)
  return (
    <div
      className={colKey ? 'ds-hover' : undefined}
      onClick={() => colKey && onOrdenar(colKey)}
      style={{
        display: 'flex', alignItems: 'center', gap: 4,
        justifyContent: alinearDer ? 'flex-end' : 'flex-start',
        fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
        color: activo ? 'var(--color-text)' : 'var(--color-muted)',
        cursor: colKey ? 'pointer' : 'default', userSelect: 'none',
      }}
    >
      {label}
      {colKey && (
        activo
          ? ordenDireccion === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />
          : <ChevronsUpDown size={12} style={{ opacity: 0.3 }} />
      )}
    </div>
  )
}

// Celular: una fila tocable (abre el detalle) con el interruptor de activo y
// el menú de siempre. El estado va como texto de color, no como pastilla.
function FilaDescuentoCard({ descuento, onVerDetalle, onEditar, onVerMetricas }: {
  descuento: Descuento; onVerDetalle: (id: string) => void
  onEditar: (id: string) => void; onVerMetricas: () => void
}) {
  const [showLinkModal, setShowLinkModal] = useState(false)
  const toggle = useToggleDescuento()
  const eliminar = useEliminarDescuento()
  const duplicar = useDuplicarDescuento()

  function handleToggle() {
    if (descuento.activo && !window.confirm('¿Desactivar este descuento? No se va a aplicar en nuevas ventas.')) return
    toggle.mutate({ id: descuento.id, activo: !descuento.activo })
  }

  const items: ItemMenuContextual[] = [
    { label: 'Editar', Icono: Pencil, onClick: () => onEditar(descuento.id) },
    { label: descuento.activo ? 'Desactivar' : 'Activar', Icono: descuento.activo ? PowerOff : Power, destructivo: descuento.activo, onClick: handleToggle },
    // Una oferta relámpago no se duplica: solo puede haber una a la vez.
    ...(descuento.tipo !== 'oferta_relampago' ? [{ label: 'Duplicar', Icono: Copy, onClick: () => duplicar.mutate(descuento.id) }] : []),
    ...(descuento.alcance !== 'ticket' ? [{ label: 'Compartir', Icono: Link2, onClick: () => setShowLinkModal(true) }] : []),
    { label: 'Ver métricas', Icono: BarChart2, onClick: onVerMetricas },
    { label: 'Eliminar', Icono: Trash2, destructivo: true, separadorAntes: true, onClick: () => eliminar.mutate(descuento.id) },
  ]
  // Vencido o agotado no se prende ni se apaga desde la lista: queda el menú.
  const conInterruptor = descuento.estado !== 'expirado' && descuento.estado !== 'agotado'
  const apagado = !descuento.activo || descuento.estado === 'expirado' || descuento.estado === 'agotado'
  return (
    <>
    {showLinkModal && <LinkDescuentoModal descuento={descuento} onClose={() => setShowLinkModal(false)} />}
    <div
      className="dsc-fila ds-hover"
      role="button"
      tabIndex={0}
      onClick={() => onVerDetalle(descuento.id)}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onVerDetalle(descuento.id) } }}
    >
      <div className="dsc-fila-textos">
        <span className={`dsc-t1${apagado ? ' dsc-t1-apagado' : ''}`}>{descuento.nombre}</span>
        <span className="dsc-t2">{TIPO_DESCUENTO_LABELS[descuento.tipo]} · {descuento.alcanceResumen}</span>
        <span className="dsc-t2">
          <span style={{ color: COLOR_ESTADO[descuento.estado] ?? 'var(--color-muted)', fontWeight: 500 }}>{ESTADO_DESCUENTO_LABELS[descuento.estado]}</span>
          {' · '}<span className="dsc-mono">{vigenciaDe(descuento)}</span>
          {' · '}<span className="dsc-mono">{descuento.usosConsumidos} / {descuento.limiteUsosTotal ?? '∞'}</span> usos
        </span>
        {descuento.tipo === 'oferta_relampago' && descuento.estado !== 'expirado' && (
          <span style={{ marginTop: 2 }}><TerminaEn fin={descuento.fechaFin} /></span>
        )}
      </div>
      {conInterruptor && (
        <button
          type="button"
          role="switch"
          className="dsc-switch"
          aria-checked={descuento.activo}
          aria-label={`Activo: ${descuento.nombre}`}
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

function FilaDescuento({ descuento, onVerDetalle, onEditar, onVerMetricas }: {
  descuento: Descuento; onVerDetalle: (id: string) => void
  onEditar: (id: string) => void; onVerMetricas: () => void
}) {
  const [showLinkModal, setShowLinkModal] = useState(false)
  const toggle = useToggleDescuento()
  const eliminar = useEliminarDescuento()
  const duplicar = useDuplicarDescuento()

  function handleToggle() {
    if (descuento.activo && !window.confirm('¿Desactivar este descuento? No se va a aplicar en nuevas ventas.')) return
    toggle.mutate({ id: descuento.id, activo: !descuento.activo })
  }

  const items: ItemMenuContextual[] = [
    { label: 'Editar', Icono: Pencil, onClick: () => onEditar(descuento.id) },
    { label: descuento.activo ? 'Desactivar' : 'Activar', Icono: descuento.activo ? PowerOff : Power, destructivo: descuento.activo, onClick: handleToggle },
    // Una oferta relámpago no se duplica: solo puede haber una a la vez.
    ...(descuento.tipo !== 'oferta_relampago' ? [{ label: 'Duplicar', Icono: Copy, onClick: () => duplicar.mutate(descuento.id) }] : []),
    ...(descuento.alcance !== 'ticket' ? [{ label: 'Compartir', Icono: Link2, onClick: () => setShowLinkModal(true) }] : []),
    { label: 'Ver métricas', Icono: BarChart2, onClick: onVerMetricas },
    { label: 'Eliminar', Icono: Trash2, destructivo: true, separadorAntes: true, onClick: () => eliminar.mutate(descuento.id) },
  ]

  return (
    <>
    {showLinkModal && <LinkDescuentoModal descuento={descuento} onClose={() => setShowLinkModal(false)} />}
    <div
      className="ds-hover"
      onClick={() => onVerDetalle(descuento.id)}
      style={{
        display: 'grid', gridTemplateColumns: COLS, gap: 8, padding: '10px 16px',
        alignItems: 'center', position: 'relative',
        borderBottom: '1px solid var(--color-border)',
        background: 'transparent',
      }}
    >
      <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {descuento.nombre}
      </span>
      <span><BadgeTipo tipo={descuento.tipo} aplicacion={descuento.aplicacion} /></span>
      <span style={{ fontSize: 13, color: 'var(--color-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={descuento.alcanceResumen}>
        {descuento.alcanceResumen}
      </span>
      <span style={{ fontSize: 12, color: 'var(--color-muted)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', ...MONO }}>
        {vigenciaDe(descuento)}
        {descuento.tipo === 'oferta_relampago' && descuento.estado !== 'expirado' && <TerminaEn fin={descuento.fechaFin} />}
        {descuento.recurrente && (
          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-primary)', fontFamily: 'inherit' }}>
            Recurrente
          </span>
        )}
      </span>
      <span><BadgeEstado estado={descuento.estado} /></span>
      <span style={{ fontSize: 13, color: 'var(--color-body)', textAlign: 'right', ...MONO }}>
        {descuento.usosConsumidos} / {descuento.limiteUsosTotal ?? '∞'}
      </span>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}
      >
        <MenuContextual items={items} />
      </div>
    </div>
    </>
  )
}

export function DescuentosTabla({ datos, isLoading, ordenColumna, ordenDireccion, onOrdenar, onVerDetalle, onEditar, onVerMetricas, sinFiltros = false }: Props) {
  if (isLoading) {
    return <SkeletonTablaDescuentos />
  }

  // Sin filtros puestos, la tabla vacía es que todavía no hay ninguno: va el
  // pet del módulo. Con filtros, el mensaje de siempre.
  const emptyState = sinFiltros ? (
    <OrbiPetVacio modulo="descuentos" titulo="Todavía no tenés descuentos" descripcion="Creá el primero con «Crear descuento»." />
  ) : (
    <div style={{ padding: '56px 16px', textAlign: 'center' }}>
      <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--color-surface-alt)', color: 'var(--color-muted)', display: 'grid', placeItems: 'center', margin: '0 auto 14px' }}>
        <Tag size={26} />
      </div>
      <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', marginBottom: 6 }}>No hay descuentos</div>
      <div style={{ fontSize: 14, color: 'var(--color-muted)' }}>Intentá cambiar los filtros o creá tu primer descuento.</div>
    </div>
  )

  return (
    <>
      <style>{`
        .desc-table-wrap { display: block; }
        .desc-cards-wrap { display: none; }
        @media (max-width: 768px) {
          .desc-table-wrap { display: none !important; }
          .desc-cards-wrap { display: block !important; }
        }
      `}</style>

      <div className="desc-table-wrap">
        <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 10, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: COLS, gap: 8, padding: '0 16px', height: 42, alignItems: 'center', background: 'var(--color-surface-alt)', borderBottom: '1px solid var(--color-border)' }}>
            {HEADS.map((h) => <Th key={h} label={h} ordenColumna={ordenColumna} ordenDireccion={ordenDireccion} onOrdenar={onOrdenar} />)}
          </div>
          {datos.length === 0 ? emptyState : datos.map((d) => (
            <FilaDescuento key={d.id} descuento={d} onVerDetalle={onVerDetalle} onEditar={onEditar} onVerMetricas={onVerMetricas} />
          ))}
        </div>
      </div>

      <div className="desc-cards-wrap">
        {datos.length === 0 ? emptyState : (
          <div className="dsc-lista">
            {datos.map((d) => (
              <FilaDescuentoCard key={d.id} descuento={d} onVerDetalle={onVerDetalle} onEditar={onEditar} onVerMetricas={onVerMetricas} />
            ))}
          </div>
        )}
      </div>
    </>
  )
}
