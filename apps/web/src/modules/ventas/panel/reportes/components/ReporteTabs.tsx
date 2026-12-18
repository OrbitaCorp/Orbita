// Barra de tabs del módulo de reportes.
// En el celular (≤768 px) las pestañas son chips que se deslizan de costado.

export type VistaReporte = 'ventas' | 'productos' | 'clientes' | 'inventario' | 'pagos'

const TABS: { id: VistaReporte; label: string }[] = [
    { id: 'ventas',     label: 'Ventas'     },
    { id: 'productos',  label: 'Productos'  },
    { id: 'clientes',   label: 'Clientes'   },
    { id: 'inventario', label: 'Inventario' },
    { id: 'pagos',      label: 'Pagos'      },
]

interface ReporteTabsProps {
    activo: VistaReporte
    ir:     (vista: VistaReporte) => void
    /** Solo en el celular: para las pantallas que en la compu no muestran esta barra. */
    soloCelular?: boolean
}

const CSS = `
.rep-tabs{-ms-overflow-style:none;scrollbar-width:none}
.rep-tabs::-webkit-scrollbar{display:none}
.rep-tabs-solo-celular{display:none !important}
@media (max-width: 768px) {
    .rep-tabs, .rep-tabs-solo-celular { display: flex !important; gap: 8px !important; border-bottom: 0 !important; margin: 0 -16px 16px !important; padding: 0 16px 4px; }
    .rep-tabs button {
        flex: none; height: 36px !important; min-height: 36px; padding: 0 14px !important; margin: 0 !important;
        border: 1px solid var(--color-border-strong) !important; border-radius: 999px !important;
        background: transparent !important; color: var(--color-body) !important;
        font-size: 14px !important; font-weight: 500 !important;
    }
    .rep-tabs button[aria-current="page"] { background: var(--color-text) !important; border-color: var(--color-text) !important; color: var(--color-bg) !important; font-weight: 600 !important; }
}
`

export function ReporteTabs({ activo, ir, soloCelular = false }: ReporteTabsProps) {
    return (
        <>
        <style>{CSS}</style>
        <div className={`rep-tabs${soloCelular ? ' rep-tabs-solo-celular' : ''}`} role="navigation" aria-label="Reportes" style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--color-border)', marginBottom: 20, overflowX: 'auto' }}>
            {TABS.map(tb => {
                const a = activo === tb.id
                return (
                    <button
                        key={tb.id}
                        type="button"
                        className="ds-hover"
                        aria-current={a ? 'page' : undefined}
                        onClick={() => ir(tb.id)}
                        style={{
                            padding: '10px 14px', border: 'none', background: 'transparent',
                            color: a ? 'var(--color-text)' : 'var(--color-muted)',
                            fontSize: 13.5, fontWeight: a ? 600 : 500,
                            fontFamily: 'inherit', borderBottom: `2px solid ${a ? 'var(--color-primary)' : 'transparent'}`,
                            marginBottom: -1, whiteSpace: 'nowrap',
                            // redondeo solo arriba: el velo del hover no pisa el subrayado del tab activo
                            borderRadius: '6px 6px 0 0',
                        }}
                    >
                        {tb.label}
                    </button>
                )
            })}
        </div>
        </>
    )
}
