// El historial del sitio: cada publicación queda guardada entera, con quién la
// hizo y cuándo. "Restaurar" carga esa versión en el editor (no la publica): se
// revisa en la vista previa y, si es la que se quiere, se toca Publicar. Así
// volver atrás nunca es un clic a ciegas.

import type { SitioVersionResumen } from '@/lib/platform/api'
import { Card, Chip, Empty, ErrorBox, Loader, dateTime } from '../ui'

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
            {error && <div className="st-aire"><ErrorBox msg="No se pudo cargar el historial." /></div>}
            {!error && cargando && !versiones && <Loader />}
            {!error && versiones && versiones.length === 0 && <Empty text="Todavía no se publicó nada desde acá: el sitio se ve como viene de fábrica." />}
            {versiones && versiones.length > 0 && (
                <ol className="st-lista st-versiones">
                    {versiones.map((v, i) => (
                        <li key={v.id}>
                            <span>#{v.numero}</span>
                            <div>
                                <b>{v.nota || 'Sin nota'}{i === 0 && <Chip dot text="La publicada" tone="green" />}</b>
                                <small>{v.autor} · {dateTime(v.createdAt)}</small>
                            </div>
                            {puedeEditar && i > 0 && (
                                <button type="button" onClick={() => onRestaurar(v)} disabled={restaurando !== null} className="pr-accion" title="La carga en el editor para revisarla. No se publica sola.">
                                    {restaurando === v.id ? 'Trayendo…' : 'Restaurar'}
                                </button>
                            )}
                        </li>
                    ))}
                </ol>
            )}
        </Card>
    )
}
