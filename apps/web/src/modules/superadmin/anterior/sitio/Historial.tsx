// El historial del sitio: cada publicación queda guardada entera, con quién la
// hizo y cuándo. "Restaurar" carga esa versión en el editor (no la publica): se
// revisa en la vista previa y, si es la que se quiere, se toca Publicar. Así
// volver atrás nunca es un clic a ciegas.

import { History, RotateCcw } from 'lucide-react'
import type { SitioVersionResumen } from '@/lib/platform/api'
import { Card, Empty, ErrorBox, Loader, Pill, btnGhostSm, dateTime } from '../ui'

export function VistaHistorial({
    versiones, cargando, error, puedeEditar, restaurando, onRestaurar,
}: {
    versiones: SitioVersionResumen[] | null
    cargando: boolean
    error: boolean
    puedeEditar: boolean
    /** El id de la versión que se está trayendo, para mostrarlo en su botón. */
    restaurando: string | null
    onRestaurar: (v: SitioVersionResumen) => void
}) {
    return (
        <Card title="Publicaciones" subtitle="Se guardan las últimas 50. Los borradores no figuran: solo lo que llegó a publicarse." noPad>
            {error && <div style={{ padding: 16 }}><ErrorBox msg="No se pudo cargar el historial." /></div>}
            {!error && cargando && !versiones && <Loader />}
            {!error && versiones && versiones.length === 0 && (
                <div style={{ padding: '30px 16px', display: 'grid', placeItems: 'center', gap: 10 }}>
                    <History size={26} strokeWidth={1.5} aria-hidden="true" style={{ color: 'var(--color-subtle)' }} />
                    <Empty text="Todavía no se publicó nada desde acá: el sitio se ve como viene de fábrica." />
                </div>
            )}
            {versiones && versiones.length > 0 && (
                <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    {versiones.map((v, i) => (
                        <li key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', flexWrap: 'wrap', borderBottom: i === versiones.length - 1 ? 'none' : '1px solid var(--color-border)' }}>
                            <span style={{ minWidth: 44, fontSize: 13, fontWeight: 700, fontFamily: '"Geist Mono", monospace', color: i === 0 ? 'var(--color-primary)' : 'var(--color-muted)' }}>#{v.numero}</span>
                            <div style={{ flex: 1, minWidth: 200 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>{v.nota || 'Sin nota'}</span>
                                    {i === 0 && <Pill text="La publicada" tone="green" />}
                                </div>
                                <div style={{ marginTop: 2, fontSize: 12, color: 'var(--color-muted)' }}>{v.autor} · {dateTime(v.createdAt)}</div>
                            </div>
                            {puedeEditar && i > 0 && (
                                <button type="button" onClick={() => onRestaurar(v)} disabled={restaurando !== null} className="ds-hover" style={{ ...btnGhostSm, height: 34, opacity: restaurando !== null && restaurando !== v.id ? 0.5 : 1 }} title="La carga en el editor para revisarla. No se publica sola.">
                                    <RotateCcw size={13} aria-hidden="true" /> {restaurando === v.id ? 'Trayendo…' : 'Restaurar'}
                                </button>
                            )}
                        </li>
                    ))}
                </ol>
            )}
        </Card>
    )
}
