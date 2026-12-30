// Loader de marca chico y reutilizable — pensado para cualquier estado de
// carga puntual DENTRO de una pantalla (mandar un email, guardar algo,
// traer una lista) sin tapar todo como `components/PageLoader` (ese es
// solo para transiciones de página completa, a nivel app).
//
// (Fase 3 — Ale, 31/07) Nace puntualmente para el envío de "Email masivo",
// pero la idea es que sea EL loader chico estándar del panel: el logo
// del home (OrbitaLogo) en distintos tamaños, con un
// mensaje al lado que cada pantalla adapta a lo que está haciendo
// ("Enviando mails…", "Cargando pedidos…", "Guardando…", etc.) en vez de
// que cada módulo arme su propio spinner suelto.
//
// Uso típico: reemplazar el contenido de una sección/tarjeta/modal por
// <Loader message="Cargando pedidos…" /> mientras se resuelve una carga,
// y volver a mostrar el contenido real cuando termina.

import type { CSSProperties } from 'react'
import { OrbitaLogo } from './OrbitaLogo'

export type LoaderSize = 'sm' | 'md' | 'lg'

interface LoaderProps {
    message?: string
    size?:    LoaderSize
    style?:   CSSProperties
}

const DIM: Record<LoaderSize, number> = { sm: 32, md: 48, lg: 64 }

export function Loader({ message, size = 'md', style }: LoaderProps) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, ...style }}>
            <OrbitaLogo size={DIM[size]} cargando />

            {message && (
                <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-muted)', textAlign: 'center' }}>
                    {message}
                </span>
            )}
        </div>
    )
}
