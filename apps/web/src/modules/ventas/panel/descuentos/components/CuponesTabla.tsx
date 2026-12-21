import { useState } from 'react'
import { ChevronUp, ChevronDown, ChevronsUpDown, Pencil, Copy, BarChart2, Trash2, Clipboard, Ticket, Link2, Power, PowerOff } from 'lucide-react'
import { MenuContextual } from '../../../_shared/components'
import type { ItemMenuContextual } from '../../../_shared/components'
import { BadgeEstado } from './BadgeEstado'
import { BadgeTipo } from './BadgeTipo'
import { LinkCompartibleModal } from './LinkCompartibleModal'
import { CuponCardMobile } from './CuponCardMobile'
import { SkeletonTablaCupones } from './DescuentosSkeleton'
import { useToggleCupon } from '../hooks/useToggleCupon'
import { useEliminarCupon } from '../hooks/useEliminarCupon'
import { useDuplicarCupon } from '../hooks/useDuplicarCupon'
import { tipoCuponLabelKey, TIPO_CUPON_LABELS } from '../types'
import type { Cupon, OrdenDireccion } from '../types'
import { fmtRangoVigencia } from '../utils'
import { OrbiPetVacio } from '@/components/orbi/pet/OrbiPetVacio'

const MONO: React.CSSProperties = { fontFamily: '"Geist Mono", "Fira Code", monospace' }
const COLS = '1fr 1.4fr 0.9fr 0.65fr 1.1fr 0.75fr 0.65fr 1.1fr'
const HEADS = ['Código', 'Nombre', 'Tipo', 'Valor', 'Vigencia', 'Estado', 'Usos', 'Acciones']
const HEADS_ORD: Record<string, string> = { Código: 'codigo', Nombre: 'nombre', Valor: 'valor', Vigencia: 'vigencia', Estado: 'estado', Usos: 'usos' }

const fmtValor = (c: Cupon) =>
  c.tipoDescuento === 'porcentaje'
    ? `${c.valor}%`
    : `$ ${c.valor.toLocaleString('es-AR')}`

interface Props {
  datos: Cupon[]
  isLoading: boolean
  ordenColumna: string
  ordenDireccion: OrdenDireccion
  onOrdenar: (col: string) => void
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
  const alinearDer = ['Valor', 'Estado', 'Usos', 'Acciones'].includes(label)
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

function FilaCupon({ cupon, onEditar, onVerMetricas }: {
  cupon: Cupon; onEditar: (id: string) => void; onVerMetricas: () => void
}) {
  const [copiado, setCopiado] = useState(false)
  const [showLinkModal, setShowLinkModal] = useState(false)
  const toggle = useToggleCupon()
  const eliminar = useEliminarCupon()
  const duplicar = useDuplicarCupon()

  function copiarCodigo() {
    navigator.clipboard.writeText(cupon.codigo).catch(() => {})
    setCopiado(true)
    setTimeout(() => setCopiado(false), 1500)
  }

  const tipoLabel = TIPO_CUPON_LABELS[tipoCuponLabelKey(cupon.tipoDescuento, cupon.alcance)]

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

  return (
    <>
    {showLinkModal && <LinkCompartibleModal cupon={cupon} onClose={() => setShowLinkModal(false)} />}
    <div
      className="ds-hover"
      onClick={() => onEditar(cupon.id)}
      style={{
        display: 'grid', gridTemplateColumns: COLS, gap: 8, padding: '10px 16px',
        alignItems: 'center',
        borderBottom: '1px solid var(--color-border)',
        background: 'transparent',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 600, color: 'var(--color-text)', letterSpacing: '0.01em', ...MONO }}>
        {cupon.codigo}
        {cupon.link_activo && <Link2 size={11} color="var(--color-primary)" style={{ flexShrink: 0 }} />}
      </span>
      <span style={{ fontSize: 13, color: 'var(--color-body)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {cupon.nombre}
      </span>
      <span><BadgeTipo label={tipoLabel} /></span>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', textAlign: 'right', ...MONO }}>
        {fmtValor(cupon)}
      </span>
      <span style={{ fontSize: 12, color: 'var(--color-muted)', ...MONO }}>
        {fmtRangoVigencia(cupon.fechaInicio, cupon.fechaExpiracion)}
      </span>
      <span style={{ textAlign: 'right' }}><BadgeEstado estado={cupon.estado} /></span>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: 13, color: 'var(--color-body)', ...MONO }}>
          {cupon.usosConsumidos} / {cupon.usosMaxTotal ?? '∞'}
        </div>
        {cupon.usosMaxPorCliente && (
          <div style={{ fontSize: 11, color: 'var(--color-muted)', marginTop: 2 }}>
            {cupon.usosMaxPorCliente === 1 ? '1 por cliente' : `${cupon.usosMaxPorCliente} por cliente`}
          </div>
        )}
      </div>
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

export function CuponesTabla({ datos, isLoading, ordenColumna, ordenDireccion, onOrdenar, onEditar, onVerMetricas, sinFiltros = false }: Props) {
  if (isLoading) {
    return <SkeletonTablaCupones />
  }

  // Sin filtros puestos, la tabla vacía es que todavía no hay ninguno: va el
  // pet del módulo. Con filtros, el mensaje de siempre.
  const emptyState = sinFiltros ? (
    <OrbiPetVacio modulo="descuentos" titulo="Todavía no tenés cupones" descripcion="Creá el primero con «Crear cupón»." />
  ) : (
    <div style={{ padding: '56px 16px', textAlign: 'center' }}>
      <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--color-surface-alt)', color: 'var(--color-muted)', display: 'grid', placeItems: 'center', margin: '0 auto 14px' }}>
        <Ticket size={26} />
      </div>
      <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', marginBottom: 6 }}>No hay cupones</div>
      <div style={{ fontSize: 14, color: 'var(--color-muted)' }}>Intentá cambiar los filtros o creá tu primer cupón.</div>
    </div>
  )

  return (
    <>
      <style>{`
        .cup-table-wrap { display: block; }
        .cup-cards-wrap { display: none; }
        @media (max-width: 768px) {
          .cup-table-wrap { display: none !important; }
          .cup-cards-wrap { display: block !important; }
        }
      `}</style>

      <div className="cup-table-wrap">
        <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 10, overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: COLS, gap: 8, padding: '0 16px', height: 42, alignItems: 'center', background: 'var(--color-surface-alt)', borderBottom: '1px solid var(--color-border)' }}>
            {HEADS.map((h) => <Th key={h} label={h} ordenColumna={ordenColumna} ordenDireccion={ordenDireccion} onOrdenar={onOrdenar} />)}
          </div>
          {datos.length === 0 ? emptyState : datos.map((c) => (
            <FilaCupon key={c.id} cupon={c} onEditar={onEditar} onVerMetricas={onVerMetricas} />
          ))}
        </div>
      </div>

      <div className="cup-cards-wrap">
        {datos.length === 0 ? emptyState : (
          <div className="dsc-lista">
            {datos.map((c) => (
              <CuponCardMobile key={c.id} cupon={c} onEditar={onEditar} onVerMetricas={onVerMetricas} />
            ))}
          </div>
        )}
      </div>
    </>
  )
}
