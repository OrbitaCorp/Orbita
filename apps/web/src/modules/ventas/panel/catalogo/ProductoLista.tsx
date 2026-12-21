// src/modules/ventas/panel/catalogo/ProductoLista.tsx — Vista P1 + hub del módulo
// RBT-304: listado con búsqueda, filtros y métricas, contra la API real.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/router'
import { Plus, Search, Edit2, MoreVertical, Copy, Trash2, Package, Globe, AlertCircle, Wallet, TrendingUp, Download, Upload, LayoutGrid, List, ChevronLeft, ChevronRight, Star, Clock, Loader2, MessageSquare, Clapperboard, UploadCloud, RefreshCw, ArrowUpDown, Folder } from 'lucide-react'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Modal } from '@/design-system/components/Modal'
import { Toast } from '@/design-system/components/Toast'
import { Skeleton } from '@/design-system/components/Skeleton'
import { fmtMoney, toastEsError } from '@/lib/utils'
import {
    panelListProducts, panelGetProductStats, panelGetCategoriesFlat, panelGetFilasPrecios,
    panelDeleteProduct, panelDuplicateProduct, panelToggleProductFeatured,
    panelUpdateProductStatus,
    ApiError,
    type ApiProductRow, type ApiProductStats, type ApiCategory,
    type ProductStatusFilter,
} from '@/lib/api'
import {
    useProductUploads, clearProductUpload, type ProductUploadState,
    useProductEdits, clearProductEdit, type ProductEditState,
} from '@/lib/productUploadTracker'

import { useOrbiStore } from '@/components/orbi/useOrbiStore'
import { EVENTO_ACCION_EJECUTADA, recargaProductos } from '@/components/orbi/confirmarAccion'
import { StatCard } from '../_shared/StatCard'
import { ProductoEstadoBadge } from './components/CatalogoTabs'
import { ProductoThumb } from '../pedidos/components/ProductoThumb'
import ProductoNuevo from './ProductoNuevo'
import type { EstadoProducto } from './types/catalogo.types'
import { ResenasProducto } from './components/ResenasProducto'
import { ContenidoFichaModal } from './components/ContenidoFichaModal'
import { StockRapidoModal } from './components/StockRapido'
import { OrdenarCategoriaModal } from './components/OrdenarCategoriaModal'
import { ImportarProductos } from './importar/ImportarProductos'
import { ActualizarPreciosModal } from './precios/ActualizarPrecios'
import { armarExcelPrecios } from './precios/excelPrecios'
import { OrbiPetVacio } from '@/components/orbi/pet/OrbiPetVacio'
import { useMediaQuery } from '@/components/orbi/useMediaQuery'
import { MEDIA_APP } from '@/layouts/components/appMovil'
import { useAuth } from '@/hooks/useAuth'
import { adminPath, currentSlug } from '@/lib/tenant'

const COLS = '56px 1.5fr 110px 110px 80px 90px 110px 90px'
const POR_PAGINA = 10

// ─── Productos "en vuelo" (creando el registro o subiendo sus fotos) ───────
// Se dibujan como cards sueltas, sin ninguna relación con `filas` (el
// producto puede ni existir todavía en la base) — desaparecen solas cuando
// termina lib/productUploadTracker.ts, momento en el que se vuelve a pedir
// la lista para traer el producto real (con su foto de verdad, no este
// placeholder). Ver useProductUploads() en ListaView.
// Porcentaje continuo del 1 al 100 que cubre las TRES fases (antes solo
// había barra durante 'uploading' — entre que terminaba de crear el
// producto y arrancaba a subir fotos, o cuando no había fotos, no se veía
// ningún progreso, solo texto). 'creating' arranca con algo de avance ya
// cargado (no en 0 seco, se siente muerto); 'uploading' reparte el resto
// según cuántas fotos ya se intentaron; 'done' cierra en 100.
function pctDeSubida(u: ProductUploadState): number {
    if (u.phase === 'error') return 0
    if (u.phase === 'done') return 100
    if (u.phase === 'creating') return 15
    if (u.totalImages === 0) return 90
    return Math.min(25 + Math.round(((u.completed + u.failed) / u.totalImages) * 70), 95)
}
function tituloDeSubida(u: ProductUploadState): string {
    if (u.phase === 'error') return u.errorMessage ?? 'No se pudo crear el producto'
    if (u.phase === 'creating') return 'Creando producto…'
    if (u.phase === 'done') return u.failed > 0 ? 'Alguna foto no se subió' : 'Publicando…'
    return 'Subiendo fotos…'
}
// Fila mínima "de mentira" para poder reusar exactamente las mismas cards
// que ya dibujan un ApiProductRow real — nada de esto se lee mientras
// `upload` está presente (las cards lo chequean primero), son solo para que
// el tipo cierre.
function filaPendiente(u: ProductUploadState): ApiProductRow {
    return {
        id: u.tempId, name: u.name, description: null, categoryId: null,
        categoryName: u.categoryName, basePrice: u.basePrice, comparePrice: null, cost: null,
        status: u.status, isFeatured: false, totalStock: u.totalStock, variantCount: 0,
        primaryImageUrl: null, images: [], createdAt: new Date().toISOString(),
    }
}

// ─── Productos EXISTENTES cuyos cambios se están guardando en segundo plano ──
// A diferencia de `upload` (que reemplaza la card entera porque el producto
// puede ni existir todavía), acá la fila real ya está — este es solo un
// chip liviano que se superpone, sin tapar la foto ni los datos que ya se
// conocen. `spin` ya está definida en globals.css, no hace falta declararla
// de nuevo acá.
function EditandoTag({ e }: { e: ProductEditState }) {
    const esError = e.phase === 'error'
    return (
        <span
            title={esError ? e.errorMessage : undefined}
            style={{
                display: 'inline-flex', alignItems: 'center', gap: 5, height: 22, padding: '0 8px', borderRadius: 9999,
                background: esError ? 'var(--color-error-bg)' : 'var(--color-primary-bg)',
                color: esError ? 'var(--color-error)' : 'var(--color-primary)',
                fontSize: 10.5, fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0,
            }}
        >
            {esError
                ? <AlertCircle size={11} />
                : <Loader2 size={11} style={{ animation: 'spin 800ms linear infinite' }} />}
            {esError ? 'No se pudo guardar' : 'Guardando…'}
        </span>
    )
}

// ─── Skeletons — misma forma exacta del contenido real, armados con las piezas
// del componente compartido design-system/Skeleton.tsx (clase `.skel` de
// globals.css: mismo barrido de luz y corte por prefers-reduced-motion que el
// resto del panel). ─────────────────────────────────────────────────────────

function StatCardSkeleton() {
    return (
        <Card padding="sm">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Skeleton width={60} height={10} radius={8} />
                <Skeleton width={30} height={30} radius={8} />
            </div>
            <Skeleton width="55%" height={24} radius={8} style={{ marginTop: 10 }} />
        </Card>
    )
}

function ProductoGridCardSkeleton() {
    return (
        <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden' }}>
            <Skeleton width="100%" height={0} radius={0} style={{ paddingTop: '100%' }} />
            <div style={{ padding: '12px 14px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Skeleton width="75%" height={13} radius={8} />
                <Skeleton width="45%" height={11} radius={8} />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                    <Skeleton width={56} height={15} radius={8} />
                    <Skeleton width={30} height={12} radius={8} />
                </div>
            </div>
            <div style={{ height: 37, borderTop: '1px solid var(--color-border)' }} />
        </div>
    )
}

function ProductoFilaSkeleton({ ultima }: { ultima: boolean }) {
    return (
        <div style={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', gap: 10, padding: '0 16px', height: 60, borderBottom: ultima ? 'none' : '1px solid var(--color-border)' }}>
            <Skeleton width={40} height={40} radius={8} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Skeleton width="70%" height={12} radius={8} />
                <Skeleton width="45%" height={10} radius={8} />
            </div>
            <Skeleton width={80} height={20} radius={9999} />
            <Skeleton width={55} height={13} radius={8} style={{ marginLeft: 'auto' }} />
            <Skeleton width={30} height={13} radius={8} style={{ marginLeft: 'auto' }} />
            <Skeleton width={50} height={20} radius={9999} />
            <Skeleton width={64} height={20} radius={9999} />
            <Skeleton width={20} height={20} radius={6} style={{ marginLeft: 'auto' }} />
        </div>
    )
}

function ProductoMobileCardSkeleton() {
    return (
        <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Skeleton width={44} height={44} radius={8} />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <Skeleton width="65%" height={13} radius={6} />
                    <Skeleton width="40%" height={10} radius={6} />
                </div>
                <Skeleton width={64} height={20} radius={9999} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <div style={{ background: 'var(--color-surface)', borderRadius: 8, padding: '6px 8px' }}>
                    <Skeleton width="50%" height={9} radius={4} style={{ marginBottom: 4 }} />
                    <Skeleton width="70%" height={12} radius={4} />
                </div>
                <div style={{ background: 'var(--color-surface)', borderRadius: 8, padding: '6px 8px' }}>
                    <Skeleton width="50%" height={9} radius={4} style={{ marginBottom: 4 }} />
                    <Skeleton width="60%" height={12} radius={4} />
                </div>
                <div style={{ background: 'var(--color-surface)', borderRadius: 8, padding: '6px 8px' }}>
                    <Skeleton width="50%" height={9} radius={4} style={{ marginBottom: 4 }} />
                    <Skeleton width="50%" height={12} radius={4} />
                </div>
            </div>
        </div>
    )
}

// El estado que ve el dueño mezcla dos cosas del backend: el status del
// producto y si le queda stock. Sin stock manda sobre "publicado" porque es lo
// que necesita accionar.
function estadoVisual(p: ApiProductRow): EstadoProducto {
    if (p.status === 'DRAFT') return 'borrador'
    return sinStock(p) ? 'sin_stock' : 'publicado'
}

// Vidriera: un producto con el stock en blanco (showStock false) no está "sin stock", simplemente no lo cargó.
function sinStock(p: ApiProductRow): boolean {
    return p.showStock !== false && p.totalStock === 0
}
const textoStock = (p: ApiProductRow): string => (p.showStock === false ? '—' : String(p.totalStock))

// Miniatura: usa la imagen real si el producto tiene una; si no, el placeholder
// de color que ya usaba el panel (derivado del id para que sea estable). Si
// sus fotos siguen subiendo en segundo plano (ver productUploadTracker.ts),
// un ícono de reloj en vez de la imagen — a este tamaño no entra un
// porcentaje legible, el detalle completo queda en el título.
function Miniatura({ p, size = 40, radius = 8, upload }: { p: ApiProductRow; size?: number; radius?: number; upload?: ProductUploadState }) {
    if (upload) {
        const titulo = upload.phase === 'error' ? tituloDeSubida(upload) : `${tituloDeSubida(upload)} ${pctDeSubida(upload)}%`
        return (
            <div
                title={titulo}
                style={{ width: size, height: size, borderRadius: radius, background: upload.phase === 'error' ? 'var(--color-error-bg)' : 'var(--color-surface-alt)', display: 'grid', placeItems: 'center', flexShrink: 0 }}
            >
                <Clock size={size * 0.45} strokeWidth={1.5} color={upload.phase === 'error' ? 'var(--color-error)' : 'var(--color-muted)'} />
            </div>
        )
    }
    if (p.primaryImageUrl) {
        return (
            <img
                src={p.primaryImageUrl}
                alt={p.name}
                style={{ width: size, height: size, borderRadius: radius, objectFit: 'cover', flexShrink: 0, display: 'block' }}
            />
        )
    }
    const hue = [...p.id].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 360
    return <ProductoThumb hue={hue} size={size} radius={radius} />
}

// ─── Card de grilla (con carrusel de imágenes) ─────────────────────────────────
// Lo que la vista en tabla no puede dar: navegar entre las fotos de un
// producto sin abrir el detalle. `p.images` ya viene en orden de preferencia
// (la principal primero, si no hay ninguna marcada cae a la primera de
// variante) — acá solo se pagina sobre ese array.
function ProductoGridCard({ p, upload, editando, creadoPorOrbi, onEditar, onDuplicar, onBorrar, onToggleFeatured, onResenas, onEditarStock, onContenido, onPublicar, publicando }: {
    p: ApiProductRow
    upload?: ProductUploadState
    // Producto EXISTENTE guardando cambios en segundo plano (ver
    // lib/productUploadTracker.ts) — a diferencia de `upload`, la foto y los
    // datos de acá son reales, solo se deshabilitan las acciones mientras
    // tanto (ver EditandoTag).
    editando?: ProductEditState
    // Creado por Orbi en esta sesión de pestaña (ver useOrbiStore.markProductCreated) —
    // solo un aviso visual pasajero, se pierde solo al recargar la página.
    creadoPorOrbi?: boolean
    onEditar: () => void
    onDuplicar: () => void
    onBorrar: () => void
    onToggleFeatured: () => void
    onResenas: () => void
    onEditarStock: () => void
    onContenido?: () => void
    onPublicar?: () => void
    publicando?: boolean
}) {
    const [indice, setIndice] = useState(0)
    const [cargandoImg, setCargandoImg] = useState(false)
    const [menuAbierto, setMenuAbierto] = useState(false)
    const cerradoRecienteRef = useRef(0)
    const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null)
    const menuBtnRef = useRef<HTMLButtonElement>(null)
    const menuRef = useRef<HTMLDivElement>(null)
    const hayFotos = p.images.length > 0
    const hayVarias = p.images.length > 1
    const stockCol = sinStock(p) ? 'var(--color-error)' : 'var(--color-muted)'
    const bloqueada = !!upload || !!editando

    function anterior(e: React.MouseEvent) {
        e.stopPropagation()
        setCargandoImg(true)
        setIndice(i => (i - 1 + p.images.length) % p.images.length)
    }
    function siguiente(e: React.MouseEvent) {
        e.stopPropagation()
        setCargandoImg(true)
        setIndice(i => (i + 1) % p.images.length)
    }

    function calcularPos(el: HTMLElement) {
        const r = el.getBoundingClientRect()
        const anchoMenu = 180
        const altoEstimado = 160
        const viewportW = window.innerWidth
        const viewportH = window.innerHeight
        const right = Math.max(12, Math.min(viewportW - r.right, viewportW - anchoMenu - 12))
        const haciaArriba = (viewportH - r.bottom < altoEstimado) && (r.top > altoEstimado)
        const top = haciaArriba ? Math.max(12, r.top - altoEstimado) : Math.min(r.bottom + 4, viewportH - altoEstimado)
        return { top, right }
    }

    function abrirMenu() {
        if (menuBtnRef.current) setMenuPos(calcularPos(menuBtnRef.current))
        setMenuAbierto(true)
    }

    function cerrarMenu() {
        cerradoRecienteRef.current = Date.now()
        setMenuAbierto(false)
    }

    // El botón "···" vive dentro de una card con className="ds-hover", que
    // trae isolation:isolate (ver globals.css) para su velo de hover — eso
    // crea un contexto de apilamiento propio por card, así que un menú
    // position:absolute (o incluso fixed, sin portal) queda atrapado dentro
    // de SU card y aparece detrás de la card siguiente, que se pinta después
    // en el DOM. Portal a document.body (mismo patrón que MenuContextual.tsx
    // y el menú "···" de la vista en tabla) para escapar de ese contexto.
    useEffect(() => {
        if (!menuAbierto) return
        function handleClick(e: MouseEvent | TouchEvent) {
            const t = e.target as Node
            if (menuBtnRef.current?.contains(t) || menuRef.current?.contains(t)) return
            cerrarMenu()
        }
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') cerrarMenu()
        }
        function actualizarPos() {
            if (menuBtnRef.current) setMenuPos(calcularPos(menuBtnRef.current))
        }
        document.addEventListener('mousedown', handleClick)
        document.addEventListener('touchstart', handleClick)
        window.addEventListener('keydown', handleKeyDown)
        window.addEventListener('scroll', actualizarPos, true)
        window.addEventListener('resize', actualizarPos)
        return () => {
            document.removeEventListener('mousedown', handleClick)
            document.removeEventListener('touchstart', handleClick)
            window.removeEventListener('keydown', handleKeyDown)
            window.removeEventListener('scroll', actualizarPos, true)
            window.removeEventListener('resize', actualizarPos)
        }
    }, [menuAbierto])

    return (
        <div
            className="prod-grid-card"
            data-disabled={bloqueada || undefined}
            onClick={bloqueada ? undefined : onEditar}
            style={{
                background: 'var(--color-bg)',
                border: creadoPorOrbi ? '1.5px solid #8B5CF6' : '1px solid var(--color-border)',
                borderRadius: 12,
                display: 'flex', flexDirection: 'column', opacity: upload ? 0.85 : 1,
                position: 'relative',
            }}
        >
            {creadoPorOrbi && (
                <span style={{
                    position: 'absolute', top: 8, left: 8, zIndex: 1,
                    display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 8px',
                    borderRadius: 9999, background: '#8B5CF6', color: 'white',
                    fontSize: 10, fontWeight: 700,
                }}>Nuevo ✦</span>
            )}
            {/* Cuadrado forzado con la técnica padding-top:100% (el % de un
                padding vertical siempre se calcula sobre el ANCHO del
                contenedor, en cualquier navegador) en vez de la propiedad
                aspect-ratio — que dejaba el tamaño de la card variar según la
                foto del carrusel en la que estuvieras parado, cuando fotos
                con relación de aspecto distinta (una vertical, otra
                horizontal) se turnaban en el mismo espacio. El overflow:hidden
                vive acá (no en la card entera) para que el menú "···" del pie
                pueda desplegarse sin que la imagen lo recorte. */}
            <div style={{ position: 'relative', width: '100%', paddingTop: '100%', background: 'var(--color-surface)', overflow: 'hidden', borderRadius: '12px 12px 0 0' }}>
                <div style={{ position: 'absolute', inset: 0 }}>
                    {/* object-fit: contain (no cover) + un margen chico —
                        cada producto trae su foto con SU propia proporción y
                        SU propio recorte (según cómo la haya subido cada
                        negocio, o si le quitó el fondo o no), sin ningún
                        estándar entre sí. Con `cover` esa diferencia se
                        notaba mucho: una foto llenaba el cuadro entero y otra
                        quedaba chica y perdida en el medio, aunque el
                        CUADRO (el div de acá arriba, siempre 1:1) mida
                        exactamente lo mismo en las dos cards. `contain` nunca
                        recorta el producto — mismo criterio que ya se aplicó
                        en el storefront (Thumb.tsx → ProdImage) para este
                        mismo problema. */}
                    {upload ? (
                        // Producto en vuelo — todavía puede ni existir en el
                        // backend (fase 'creating', ver ProductoNuevo.tsx
                        // guardar() + lib/productUploadTracker.ts). Ocupa el
                        // mismo lugar que iría la foto — no tiene sentido
                        // mostrar carrusel/destacado todavía si no hay fotos.
                        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '0 16px' }}>
                            <Clock size={22} strokeWidth={1.5} color={upload.phase === 'error' ? 'var(--color-error)' : 'var(--color-muted)'} />
                            <div style={{ fontSize: 11.5, fontWeight: 600, color: upload.phase === 'error' ? 'var(--color-error)' : 'var(--color-muted)', textAlign: 'center' }}>
                                {tituloDeSubida(upload)}{upload.phase !== 'error' ? ` · ${pctDeSubida(upload)}%` : ''}
                            </div>
                            {upload.phase !== 'error' && (
                                <div style={{ width: '70%', height: 4, borderRadius: 999, background: 'var(--color-border)', overflow: 'hidden' }}>
                                    <div style={{ width: `${pctDeSubida(upload)}%`, height: '100%', background: upload.failed > 0 ? 'var(--color-warning)' : 'var(--color-primary)', transition: 'width 400ms ease' }} />
                                </div>
                            )}
                        </div>
                    ) : hayFotos ? (
                        <>
                            <img
                                key={`${p.id}-${indice}-${p.images[indice]}`}
                                src={p.images[indice]}
                                alt={p.name}
                                onLoad={() => setCargandoImg(false)}
                                onError={() => setCargandoImg(false)}
                                style={{
                                    position: 'absolute',
                                    inset: '6%',
                                    width: '88%',
                                    height: '88%',
                                    objectFit: 'contain',
                                    display: 'block',
                                    opacity: cargandoImg ? 0.35 : 1,
                                    transition: 'opacity 150ms ease',
                                }}
                            />
                            {cargandoImg && (
                                <div
                                    aria-hidden="true"
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        display: 'grid',
                                        placeItems: 'center',
                                        zIndex: 2,
                                        pointerEvents: 'none',
                                    }}
                                >
                                    <div
                                        style={{
                                            width: 34,
                                            height: 34,
                                            borderRadius: '50%',
                                            background: 'rgba(15, 23, 42, 0.65)',
                                            backdropFilter: 'blur(4px)',
                                            display: 'grid',
                                            placeItems: 'center',
                                            color: '#fff',
                                            boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
                                        }}
                                    >
                                        <Loader2 size={18} style={{ animation: 'spin 0.8s linear infinite' }} />
                                    </div>
                                </div>
                            )}
                        </>
                    ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <ProductoThumb hue={[...p.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 360} size={72} radius={12} />
                        </div>
                    )}

                    {!upload && (
                        <span style={{ position: 'absolute', top: 8, left: 8, display: 'flex', gap: 4 }}>
                            {editando ? (
                                <EditandoTag e={editando} />
                            ) : (
                                <ProductoEstadoBadge
                                    estado={estadoVisual(p)}
                                    sobreImagen
                                    onClick={p.status === 'DRAFT' && onPublicar ? onPublicar : undefined}
                                    title={p.status === 'DRAFT' ? 'Hacé clic para publicar este producto' : undefined}
                                    cargando={publicando}
                                />
                            )}
                        </span>
                    )}

                    {/* Indicador de destacado — antes era un borde dorado
                        grueso (2.5px) alrededor de la miniatura entera, muy
                        cargado. Ahora es un badge chico en la esquina, mismo
                        lenguaje visual que el chip de estado (círculo oscuro
                        + ícono) — se nota sin gritar. La estrella "de verdad"
                        (para marcar/desmarcar) sigue en la fila de acciones
                        del pie. */}
                    {p.isFeatured && !upload && (
                        <span
                            title="Destacado"
                            style={{
                                position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: '50%',
                                background: 'rgba(15,23,42,0.65)', display: 'grid', placeItems: 'center', pointerEvents: 'none',
                            }}
                        >
                            <Star size={11} fill="#FBBF24" color="#FBBF24" />
                        </span>
                    )}

                    {/* Carrusel: solo si hay más de una foto — es la razón de ser de la grilla */}
                    {!upload && hayVarias && (
                        <>
                            <button className="ds-hover" onClick={anterior} title="Foto anterior" style={{ ...navBtnImg, left: 6 }}><ChevronLeft size={15} /></button>
                            <button className="ds-hover" onClick={siguiente} title="Foto siguiente" style={{ ...navBtnImg, right: 6 }}><ChevronRight size={15} /></button>
                            <span style={{ position: 'absolute', bottom: 8, right: 8, background: 'rgba(15,23,42,0.65)', color: '#fff', fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 9999, fontFamily: '"Geist Mono", monospace' }}>
                                {indice + 1}/{p.images.length}
                            </span>
                        </>
                    )}
                </div>
            </div>

            <div style={{ padding: '12px 14px 8px', display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                    {p.isFeatured && <Star size={12} fill="#FBBF24" color="#FBBF24" style={{ flexShrink: 0 }} />}
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--color-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.categoryName ?? 'Sin categoría'}</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                    <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{fmtMoney(p.basePrice)}</div>
                        {/* Costo cargado en el producto (solo lo ve el vendedor). Sin costo no se muestra nada. */}
                        {p.cost != null && (
                            <div title="Costo del producto (solo lo ves vos)" style={{ fontSize: 10.5, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace', marginTop: 1 }}>Costo {fmtMoney(p.cost)}</div>
                        )}
                    </div>
                    <button
                        onClick={e => { e.stopPropagation(); onEditarStock() }}
                        title="Editar stock"
                        className="prod-stock-btn"
                        style={{ background: 'none', border: 'none', borderBottom: '1.5px dashed currentColor', padding: '0 0 1px', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: stockCol, fontFamily: '"Geist Mono", monospace' }}
                    >
                        {p.showStock === false ? '—' : `${p.totalStock} u.`}
                    </button>
                </div>
                {p.variantCount > 1 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 8px', borderRadius: 9999, background: 'var(--color-primary-bg)', color: 'var(--color-primary)', fontSize: 10.5, fontWeight: 600, width: 'fit-content', marginTop: 2 }}>
                        {p.variantCount} variantes
                    </span>
                )}
            </div>

            {/* Acciones — fila fija al pie de la card, siempre visibles (nada
                escondido detrás de un hover, mismo criterio que la fila de
                íconos de la vista en tabla). "Duplicar"/"Eliminar" quedan en
                el menú "···" para no saturar la fila con 4 íconos. Ninguna
                tiene sentido mientras el producto sigue en vuelo — capaz ni
                exista todavía del otro lado. */}
            {!upload && (
                <div
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2, padding: '4px 8px', borderTop: '1px solid var(--color-border)', position: 'relative', opacity: editando ? 0.4 : 1, pointerEvents: editando ? 'none' : 'auto' }}
                    onClick={e => e.stopPropagation()}
                >
                    {p.status === 'DRAFT' && onPublicar && (
                        <button
                            type="button"
                            onClick={onPublicar}
                            disabled={publicando}
                            title="Publicar producto en la tienda"
                            className="ds-hover"
                            style={{
                                marginRight: 'auto',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                height: 26,
                                padding: '0 8px',
                                borderRadius: 6,
                                background: 'var(--color-primary-bg)',
                                color: 'var(--color-primary)',
                                border: '1px solid rgba(59, 130, 246, 0.3)',
                                fontSize: 11.5,
                                fontWeight: 600,
                                cursor: 'pointer',
                                opacity: publicando ? 0.6 : 1,
                            }}
                        >
                            {publicando ? <Loader2 size={12} className="animate-spin" /> : <UploadCloud size={12} />}
                            {publicando ? 'Publicando…' : 'Publicar'}
                        </button>
                    )}
                    <button onClick={onToggleFeatured} title={p.isFeatured ? 'Quitar de destacados' : 'Marcar como destacado'} className="prod-card-actbtn" style={cardActBtn}>
                        <Star size={14} fill={p.isFeatured ? '#FBBF24' : 'none'} color={p.isFeatured ? '#FBBF24' : 'var(--color-muted)'} />
                    </button>
                    <button onClick={onResenas} title="Reseñas" aria-label={`Reseñas de ${p.name}`} className="prod-card-actbtn" style={cardActBtn}><MessageSquare size={14} /></button>
                    <button onClick={onEditar} title="Editar" className="prod-card-actbtn" style={cardActBtn}><Edit2 size={14} /></button>
                    <button
                        ref={menuBtnRef}
                        onClick={(e) => {
                            e.stopPropagation()
                            if (menuAbierto) {
                                cerrarMenu()
                                return
                            }
                            if (Date.now() - cerradoRecienteRef.current < 450) return
                            abrirMenu()
                        }}
                        title="Más acciones"
                        className="prod-card-actbtn"
                        style={cardActBtn}
                    >
                        <MoreVertical size={14} />
                    </button>

                    {menuAbierto && menuPos && createPortal(
                        <>
                            <div
                                onPointerDown={(e) => {
                                    e.preventDefault()
                                    cerrarMenu()
                                }}
                                onClick={(e) => {
                                    e.preventDefault()
                                    cerrarMenu()
                                }}
                                style={{ position: 'fixed', inset: 0, zIndex: 9998 }}
                                aria-hidden="true"
                            />
                            <div ref={menuRef} style={{ position: 'fixed', top: menuPos.top, right: menuPos.right, zIndex: 9999, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, boxShadow: '0 8px 24px rgba(15,23,42,0.12)', padding: 4, minWidth: 170, maxWidth: 'calc(100vw - 24px)' }}>
                                {p.status === 'DRAFT' && onPublicar && (
                                    <>
                                        <button className="ds-hover" onClick={() => { setMenuAbierto(false); onPublicar() }} style={{ ...menuItem, color: 'var(--color-primary)' }}>
                                            <UploadCloud size={14} /> Publicar producto
                                        </button>
                                        <div style={{ height: 1, background: 'var(--color-border)', margin: '4px 0' }} />
                                    </>
                                )}
                                <button className="ds-hover" onClick={() => { setMenuAbierto(false); onDuplicar() }} style={menuItem}><Copy size={14} style={{ color: 'var(--color-muted)' }} /> Duplicar</button>
                                {onContenido && <button className="ds-hover" onClick={() => { setMenuAbierto(false); onContenido() }} style={menuItem}><Clapperboard size={14} style={{ color: 'var(--color-muted)' }} /> Contenido de la ficha</button>}
                                <div style={{ height: 1, background: 'var(--color-border)', margin: '4px 0' }} />
                                <button className="ds-hover" onClick={() => { setMenuAbierto(false); onBorrar() }} style={{ ...menuItem, color: 'var(--color-error)' }}><Trash2 size={14} /> Eliminar</button>
                            </div>
                        </>,
                        document.body
                    )}
                </div>
            )}
        </div>
    )
}

// ─── Card mobile ─────────────────────────────────────────────────────────────

function ProductoCard({ p, upload, editando, onEditar, onEditarStock, onPublicar, publicando }: { p: ApiProductRow; upload?: ProductUploadState; editando?: ProductEditState; onEditar: () => void; onEditarStock: () => void; onPublicar?: () => void; publicando?: boolean }) {
    const stockCol = sinStock(p) ? 'var(--color-error)' : 'var(--color-success)'
    const bloqueada = !!upload || !!editando
    return (
        <div className="prod-mobile-card" data-disabled={bloqueada || undefined} onClick={bloqueada ? undefined : onEditar} style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, opacity: upload ? 0.85 : 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Miniatura p={p} size={44} upload={upload} />
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: upload?.phase === 'error' ? 'var(--color-error)' : 'var(--color-muted)' }}>
                        {upload ? `${tituloDeSubida(upload)}${upload.phase !== 'error' ? ` · ${pctDeSubida(upload)}%` : ''}` : (p.categoryName ?? 'Sin categoría')}
                    </div>
                    {upload && upload.phase !== 'error' && (
                        <div style={{ width: '100%', height: 3, borderRadius: 999, background: 'var(--color-border)', overflow: 'hidden', marginTop: 4 }}>
                            <div style={{ width: `${pctDeSubida(upload)}%`, height: '100%', background: upload.failed > 0 ? 'var(--color-warning)' : 'var(--color-primary)', transition: 'width 400ms ease' }} />
                        </div>
                    )}
                </div>
                {!upload && (
                    editando ? (
                        <EditandoTag e={editando} />
                    ) : (
                        <ProductoEstadoBadge
                            estado={estadoVisual(p)}
                            onClick={p.status === 'DRAFT' && onPublicar ? onPublicar : undefined}
                            title={p.status === 'DRAFT' ? 'Hacé clic para publicar este producto' : undefined}
                            cargando={publicando}
                        />
                    )
                )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <div style={{ background: 'var(--color-surface)', borderRadius: 8, padding: '6px 8px' }}>
                    <div style={{ fontSize: 10, color: 'var(--color-muted)', marginBottom: 2 }}>Precio</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{fmtMoney(p.basePrice)}</div>
                    {p.cost != null && (
                        <div style={{ fontSize: 9.5, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace', marginTop: 1 }}>Costo {fmtMoney(p.cost)}</div>
                    )}
                </div>
                <button
                    onClick={e => { e.stopPropagation(); onEditarStock() }}
                    title="Editar stock"
                    style={{ background: 'var(--color-surface)', border: 'none', borderRadius: 8, padding: '6px 8px', cursor: 'pointer', textAlign: 'left' }}
                >
                    <div style={{ fontSize: 10, color: 'var(--color-muted)', marginBottom: 2 }}>Stock</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: stockCol, fontFamily: '"Geist Mono", monospace', borderBottom: '1.5px dashed currentColor', width: 'fit-content', paddingBottom: 1 }}>{textoStock(p)}</div>
                </button>
                <div style={{ background: 'var(--color-surface)', borderRadius: 8, padding: '6px 8px' }}>
                    <div style={{ fontSize: 10, color: 'var(--color-muted)', marginBottom: 2 }}>Variantes</div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{p.variantCount}</div>
                </div>
            </div>
            {!upload && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end', opacity: editando ? 0.4 : 1, pointerEvents: editando ? 'none' : 'auto' }} onClick={e => e.stopPropagation()}>
                    {p.status === 'DRAFT' && onPublicar && (
                        <button
                            type="button"
                            onClick={onPublicar}
                            disabled={publicando}
                            title="Publicar producto"
                            className="ds-hover"
                            style={{
                                marginRight: 'auto',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                height: 28,
                                padding: '0 10px',
                                borderRadius: 6,
                                background: 'var(--color-primary-bg)',
                                color: 'var(--color-primary)',
                                border: '1px solid rgba(59, 130, 246, 0.3)',
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: 'pointer',
                                opacity: publicando ? 0.6 : 1,
                            }}
                        >
                            {publicando ? <Loader2 size={12} className="animate-spin" /> : <UploadCloud size={12} />}
                            {publicando ? 'Publicando…' : 'Publicar'}
                        </button>
                    )}
                    <button onClick={onEditar} className="prod-list-actbtn" style={iconBtn}><Edit2 size={14} /></button>
                </div>
            )}
        </div>
    )
}

// ─── Celular (≤768 px): filas como en una app ────────────────────────────────
// Una fila por producto: miniatura, nombre, precio y stock. Tocarla abre la
// edición; el botón "···" abre una hoja con el resto de las acciones que en la
// compu están a la vista (stock rápido, publicar, destacar, reseñas, duplicar,
// eliminar). Solo se dibuja en el celular: en la compu siguen grilla y tabla.

function ProductoFilaMovil({ p, upload, editando, onEditar, onAcciones }: {
    p: ApiProductRow
    upload?: ProductUploadState
    editando?: ProductEditState
    onEditar: () => void
    onAcciones: () => void
}) {
    const bloqueada = !!upload || !!editando
    const borrador = p.status === 'DRAFT'
    return (
        <div className="prod-fila" style={{ opacity: upload ? 0.85 : 1 }}>
            <button type="button" className="prod-fila-abrir" onClick={onEditar} disabled={bloqueada}>
                <Miniatura p={p} size={52} radius={10} upload={upload} />
                <span className="prod-fila-txt">
                    <span className="prod-fila-nombre" style={{ color: borrador ? 'var(--color-muted)' : 'var(--color-text)' }}>
                        {p.isFeatured && !upload && <Star size={13} fill="#FBBF24" color="#FBBF24" aria-label="Destacado" style={{ flexShrink: 0 }} />}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                    </span>
                    {upload ? (
                        <>
                            <span className="prod-fila-sub" style={{ color: upload.phase === 'error' ? 'var(--color-error)' : undefined }}>
                                {tituloDeSubida(upload)}{upload.phase !== 'error' ? ` · ${pctDeSubida(upload)}%` : ''}
                            </span>
                            {upload.phase !== 'error' && (
                                <span style={{ display: 'block', width: '100%', height: 3, borderRadius: 999, background: 'var(--color-border)', overflow: 'hidden' }}>
                                    <span style={{ display: 'block', width: `${pctDeSubida(upload)}%`, height: '100%', background: upload.failed > 0 ? 'var(--color-warning)' : 'var(--color-primary)', transition: 'width 400ms ease' }} />
                                </span>
                            )}
                        </>
                    ) : (
                        <span className="prod-fila-sub">
                            <span style={{ color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace', fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(p.basePrice)}</span>
                            {p.showStock !== false && (sinStock(p)
                                ? <> · <span style={{ color: 'var(--color-error)', fontWeight: 500 }}>Sin stock</span></>
                                : <> · {p.totalStock} en stock</>)}
                            {p.variantCount > 1 && <> · {p.variantCount} variantes</>}
                            {borrador && <> · Borrador</>}
                        </span>
                    )}
                    {editando && <EditandoTag e={editando} />}
                </span>
            </button>
            {!upload && (
                <button type="button" className="prod-fila-mas" onClick={onAcciones} disabled={!!editando} aria-label={`Acciones de ${p.name}`}>
                    <MoreVertical size={20} />
                </button>
            )}
        </div>
    )
}

function ProductoFilaMovilSkeleton() {
    return (
        <div className="prod-fila" style={{ padding: '10px 12px', gap: 12 }}>
            <Skeleton width={52} height={52} radius={10} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 7 }}>
                <Skeleton width="65%" height={14} radius={6} />
                <Skeleton width="40%" height={12} radius={6} />
            </div>
        </div>
    )
}

// Hoja que sube desde abajo con las acciones de un producto.
function AccionesProductoMovil({ p, publicando, onCerrar, onEditar, onStock, onPublicar, onDestacar, onResenas, onContenido, onDuplicar, onBorrar }: {
    p: ApiProductRow
    publicando: boolean
    onCerrar: () => void
    onEditar: () => void
    onStock: () => void
    onPublicar: () => void
    onDestacar: () => void
    onResenas: () => void
    onContenido: () => void
    onDuplicar: () => void
    onBorrar: () => void
}) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [onCerrar])
    const hacer = (fn: () => void) => () => { onCerrar(); fn() }
    return createPortal(
        <>
            <div className="prod-hoja-fondo" onClick={onCerrar} aria-hidden="true" />
            <div className="prod-hoja" role="dialog" aria-modal="true" aria-label={`Acciones de ${p.name}`}>
                <div className="prod-hoja-titulo">{p.name}</div>
                <button type="button" className="prod-hoja-item" onClick={hacer(onEditar)}><Edit2 size={18} /> Editar</button>
                <button type="button" className="prod-hoja-item" onClick={hacer(onStock)}><Package size={18} /> Editar stock</button>
                {p.status === 'DRAFT' && (
                    <button type="button" className="prod-hoja-item" onClick={hacer(onPublicar)} disabled={publicando} style={{ color: 'var(--color-primary)' }}>
                        <UploadCloud size={18} /> Publicar producto
                    </button>
                )}
                <button type="button" className="prod-hoja-item" onClick={hacer(onDestacar)}>
                    <Star size={18} fill={p.isFeatured ? '#FBBF24' : 'none'} color={p.isFeatured ? '#FBBF24' : 'currentColor'} />
                    {p.isFeatured ? 'Quitar de destacados' : 'Marcar como destacado'}
                </button>
                <button type="button" className="prod-hoja-item" onClick={hacer(onResenas)}><MessageSquare size={18} /> Reseñas</button>
                <button type="button" className="prod-hoja-item" onClick={hacer(onContenido)}><Clapperboard size={18} /> Contenido de la ficha</button>
                <button type="button" className="prod-hoja-item" onClick={hacer(onDuplicar)}><Copy size={18} /> Duplicar</button>
                <button type="button" className="prod-hoja-item prod-hoja-peligro" onClick={hacer(onBorrar)}><Trash2 size={18} /> Eliminar</button>
                <button type="button" className="prod-hoja-item prod-hoja-cancelar" onClick={onCerrar}>Cancelar</button>
            </div>
        </>,
        document.body,
    )
}

// ─── Lista (P1) ───────────────────────────────────────────────────────────────

function ListaView({ irNuevo, irEditar, onToast }: {
    irNuevo: () => void
    irEditar: (id: string) => void
    onToast: (m: string) => void
}) {
    // Página, búsqueda y filtros viven también en la URL (querystring propio
    // de esta vista: pagina/busq/cat/estado/vw, sin chocar con vista/editar
    // que usa el hub de arriba) — no solo en estado local. Antes editar un
    // producto en la página 7 con un filtro puesto y volver atrás (con el
    // botón del panel o el del navegador) hacía que ListaView se desmontara
    // y volviera a montar de cero: todo el estado local se perdía y quedaba
    // en página 1, sin filtros (bug real, reportado — "el usuario debe poner
    // de nuevo todo", fricción real editando muchos productos seguidos).
    //
    // irEditar()/volver() en el hub ya preservan el resto del querystring al
    // navegar (`...rest`) — con esto ACÁ ABAJO adentro también, ese mismo
    // mecanismo alcanza para que la vuelta restaure exactamente cómo se
    // había dejado la lista, sin tocar nada del hub.
    const router = useRouter()
    // Grilla por default: deja ver las fotos reales y navegar entre ellas
    // (carrusel) cuando un producto tiene más de una — algo que la tabla no
    // puede ofrecer. La tabla queda disponible como alternativa más densa.
    const [vista, setVista] = useState<'grilla' | 'tabla'>(() => (router.query.vw === 'tabla' ? 'tabla' : 'grilla'))
    const [busq, setBusq] = useState(() => (typeof router.query.busq === 'string' ? router.query.busq : ''))
    const [fcat, setFcat] = useState(() => (typeof router.query.cat === 'string' ? router.query.cat : 'todos'))
    const [fest, setFest] = useState(() => (typeof router.query.estado === 'string' ? router.query.estado : 'todos'))
    const [menu, setMenu] = useState<string | null>(null)
    const cerradoRecienteTablaRef = useRef(0)
    // Posición calculada del botón "···" que abrió el menú (coordenadas de
    // viewport). El menú se renderiza con position:fixed usando estas
    // coordenadas — antes usaba position:absolute anclado a la fila, y como
    // la tabla tiene overflow:hidden (para las esquinas redondeadas), el
    // menú quedaba recortado y "Eliminar" (el último ítem) no se veía.
    const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null)

    useEffect(() => {
        if (!menu) return
        const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null) }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [menu])
    const [pagina, setPagina] = useState(() => {
        const n = Number(router.query.pagina)
        return Number.isInteger(n) && n > 0 ? n : 1
    })

    const [filas, setFilas] = useState<ApiProductRow[]>([])
    const [total, setTotal] = useState(0)
    const [stats, setStats] = useState<ApiProductStats | null>(null)
    const [categorias, setCategorias] = useState<ApiCategory[]>([])
    const [cargando, setCargando] = useState(true)
    const [exportando, setExportando] = useState(false)
    const [importando, setImportando] = useState(false)
    // "Importar Excel" desde la hoja de Crear del celular (BarraInferior.tsx):
    // llega con ?importar=1, abre el importador y saca el parámetro de la URL.
    useEffect(() => {
        if (router.query.importar !== '1') return
        setImportando(true)
        const { importar: _i, ...rest } = router.query
        void router.replace({ query: rest }, undefined, { shallow: true })
    }, [router.query.importar]) // eslint-disable-line react-hooks/exhaustive-deps
    const [actualizandoPrecios, setActualizandoPrecios] = useState(false)
    const [ordenando, setOrdenando] = useState(false)
    // Celular (≤768 px): filas en vez de grilla/tabla, filtros como chips y las
    // acciones de cada producto en una hoja (ver ProductoFilaMovil).
    const esMovil = useMediaQuery(MEDIA_APP)
    const [accionesDe, setAccionesDe] = useState<ApiProductRow | null>(null)
    const cerrarAcciones = useCallback(() => setAccionesDe(null), [])
    const { user } = useAuth()
    const irCategorias = () => {
        const negocioId = currentSlug() ?? (user?.type === 'member' ? user.business.subdomain : '')
        void router.push(adminPath(negocioId, 'ventas', 'categorias'))
    }
    const [error, setError] = useState('')

    const createdProductIds = useOrbiStore(s => s.createdProductIds)

    const [aBorrar, setABorrar] = useState<ApiProductRow | null>(null)
    // Producto cuyas reseñas se están moderando (hallazgo
    // `resenas-sin-moderacion-panel`). Se entra por el ícono de la fila.
    const [resenasDe, setResenasDe] = useState<string | null>(null)
    // Contenido de la ficha (videos alternados con texto) — su propio editor,
    // fuera del wizard de alta. Ver ContenidoFichaModal.tsx.
    const [contenidoDe, setContenidoDe] = useState<string | null>(null)
    const [borrando, setBorrando] = useState(false)

    // Producto cuyo stock se está editando rápido, sin entrar al editor
    // completo (ver components/StockRapido.tsx) — se entra clickeando el
    // número de stock de la fila/card.
    const [stockDe, setStockDe] = useState<ApiProductRow | null>(null)

    // Productos recién creados cuyas fotos siguen subiendo en segundo plano
    // (ver ProductoNuevo.tsx guardar() + lib/productUploadTracker.ts) — un
    // Map por id para que las cards lo busquen O(1).
    const uploads = useProductUploads()
    // Productos EXISTENTES cuyos cambios se están guardando en segundo plano
    // (misma idea, pero para editar en vez de crear — ver
    // lib/productUploadTracker.ts → beginProductEdit()). A diferencia de
    // `uploads`, acá la fila real ya existe con sus datos viejos, así que se
    // busca por id para superponerle una marca liviana, no para reemplazarla
    // por una card de mentira.
    const edits = useProductEdits()
    const editsPorId = useMemo(() => new Map(edits.map(e => [e.productId, e])), [edits])

    // Debounce de la búsqueda: no dispara una request por tecla.
    const [busqDebounced, setBusqDebounced] = useState(() => (typeof router.query.busq === 'string' ? router.query.busq : ''))
    // Sin este guard, el efecto de abajo corre también en el PRIMER render
    // (con `busq` recién inicializado desde la URL) y su `setPagina(1)`
    // pisaba la página que se acababa de restaurar — quedaba en 1 igual,
    // como si el fix de arriba nunca hubiera pasado.
    const busqRecienMontado = useRef(true)
    useEffect(() => {
        if (busqRecienMontado.current) { busqRecienMontado.current = false; return }
        const t = setTimeout(() => { setBusqDebounced(busq); setPagina(1) }, 400)
        return () => clearTimeout(t)
    }, [busq])

    // Refleja página/búsqueda/filtros/vista en la URL — con REPLACE (no
    // push) y shallow: no arma una entrada de historial por cada tecleo o
    // click de paginado (el "atrás" del navegador tiene que volver a la
    // pantalla de antes, no ir desandando filtro por filtro), y shallow
    // evita cualquier ida y vuelta de Next por el cambio de ruta — el propio
    // cargar() más abajo ya reacciona solo a estos mismos cambios de estado.
    //
    // BUG real (reportado con capturas de la barra de direcciones — nunca
    // aparecía ni pagina= ni nada): esta ruta es el catch-all
    // pages/admin/[...slug].tsx, así que router.query.slug es un ARRAY
    // (['ventas','catalogo']), no un string. La versión anterior armaba `q`
    // copiando SOLO las claves de tipo string ("if (typeof v === 'string')"),
    // así que `slug` quedaba afuera sin querer. router.pathname acá es el
    // patrón de ruta ("/admin/[...slug]"), y sin `slug` en el query, Next no
    // tiene con qué completar el [...slug] del path — el replace fallaba
    // silenciosamente (iba con `void`, sin .catch) y la URL nunca cambiaba.
    // Arrancar copiando el router.query COMPLETO (spread, no un loop que
    // filtra por tipo) preserva slug y cualquier otra clave tal cual venga.
    useEffect(() => {
        const q: Record<string, string | string[] | undefined> = { ...router.query }
        if (busqDebounced) q.busq = busqDebounced; else delete q.busq
        if (fcat !== 'todos') q.cat = fcat; else delete q.cat
        if (fest !== 'todos') q.estado = fest; else delete q.estado
        if (pagina > 1) q.pagina = String(pagina); else delete q.pagina
        if (vista !== 'grilla') q.vw = vista; else delete q.vw
        void router.replace({ query: q }, undefined, { shallow: true })
        // eslint-disable-next-line react-hooks/exhaustive-deps -- a propósito solo estos 5: sumar router/router.query dispara este mismo replace en loop.
    }, [busqDebounced, fcat, fest, pagina, vista])

    // Evita que una respuesta lenta pise a una más nueva (race de filtros).
    const pedidoRef = useRef(0)

    const cargar = useCallback(async () => {
        const miPedido = ++pedidoRef.current
        setCargando(true)
        setError('')
        try {
            const [lista, metricas] = await Promise.all([
                panelListProducts({
                    search: busqDebounced || undefined,
                    categoryId: fcat !== 'todos' ? fcat : undefined,
                    status: fest !== 'todos' ? (fest as ProductStatusFilter) : undefined,
                    page: pagina,
                    limit: POR_PAGINA,
                }),
                panelGetProductStats(),
            ])
            if (miPedido !== pedidoRef.current) return
            setFilas(lista.data)
            setTotal(lista.total)
            setStats(metricas)
        } catch (err) {
            if (miPedido !== pedidoRef.current) return
            // Antes se dejaba `filas` (y `total`) con lo último que había
            // cargado bien, mostrando solo un error chico arriba — si el
            // request de un filtro nuevo fallaba (ej. un 401 transitorio),
            // la tabla seguía mostrando los resultados VIEJOS/sin filtrar,
            // dando la impresión de que el filtro "no funciona".
            setFilas([])
            setTotal(0)
            setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los productos')
        } finally {
            if (miPedido === pedidoRef.current) setCargando(false)
        }
    }, [busqDebounced, fcat, fest, pagina])

    useEffect(() => { void cargar() }, [cargar])

    // Pide la lista otra vez SIN pasar por `cargando` (a diferencia de
    // cargar() de arriba) — para reemplazar una card "en vuelo" por la fila
    // real sin tapar toda la grilla con el skeleton de carga inicial en el
    // medio. Antes se usaba el mismo cargar() de siempre acá, y si en ese
    // momento `filas` todavía estaba vacío (ej. el primer producto del
    // negocio) el skeleton de 8 cards se metía adelante de todo un
    // instante: la card se veía "desaparecer" y recién unos segundos
    // después volvía a aparecer ya como producto real — confuso, no debería
    // notarse ningún hueco en el medio.
    const cargarSilencioso = useCallback(async () => {
        try {
            const [lista, metricas] = await Promise.all([
                panelListProducts({
                    search: busqDebounced || undefined,
                    categoryId: fcat !== 'todos' ? fcat : undefined,
                    status: fest !== 'todos' ? (fest as ProductStatusFilter) : undefined,
                    page: pagina,
                    limit: POR_PAGINA,
                }),
                panelGetProductStats(),
            ])
            setFilas(lista.data)
            setTotal(lista.total)
            setStats(metricas)
        } catch {
            // Sin feedback especial acá — si esto falla, el próximo cargar()
            // "de verdad" (cambiar de filtro, paginar, etc.) reintenta solo.
        }
    }, [busqDebounced, fcat, fest, pagina])

    // Cuando una card "en vuelo" llega a fase 'done' (ver
    // lib/productUploadTracker.ts), ya terminó de crearse y de subir sus
    // fotos — recién ACÁ se pide la lista real y, una vez que ya está en
    // `filas`, se saca la entrada del tracker. El orden importa: primero
    // los datos reales, después se borra la de mentira — así el swap es
    // invisible en vez de dejar un hueco vacío entre las dos.
    const idsEnLimpiezaRef = useRef<Set<string>>(new Set())
    useEffect(() => {
        const listos = uploads.filter(u => u.phase === 'done' && !idsEnLimpiezaRef.current.has(u.tempId))
        if (listos.length === 0) return
        for (const u of listos) idsEnLimpiezaRef.current.add(u.tempId)
        void (async () => {
            await cargarSilencioso()
            for (const u of listos) {
                clearProductUpload(u.tempId)
                idsEnLimpiezaRef.current.delete(u.tempId)
            }
        })()
    }, [uploads, cargarSilencioso])

    // Mismo patrón que arriba, para ediciones en vez de altas: cuando una
    // edición en segundo plano llega a fase 'done' (ver
    // lib/productUploadTracker.ts → finishProductEdit()), se refetchea para
    // traer los datos ya actualizados y recién ahí se saca del tracker — así
    // la fila nunca muestra ni los datos viejos "de más" ni un hueco vacío.
    // Si alguna foto nueva no se pudo subir, se avisa acá con un toast (el
    // producto en sí se guardó bien, no es un error bloqueante).
    const idsEdicionEnLimpiezaRef = useRef<Set<string>>(new Set())
    useEffect(() => {
        const listas = edits.filter(e => e.phase === 'done' && !idsEdicionEnLimpiezaRef.current.has(e.productId))
        if (listas.length === 0) return
        for (const e of listas) idsEdicionEnLimpiezaRef.current.add(e.productId)
        void (async () => {
            await cargarSilencioso()
            for (const e of listas) {
                if (e.failedPhotos > 0) {
                    onToast(`Producto actualizado, pero ${e.failedPhotos} foto${e.failedPhotos === 1 ? '' : 's'} no se pudo subir. Editá el producto para reintentar.`)
                }
                clearProductEdit(e.productId)
                idsEdicionEnLimpiezaRef.current.delete(e.productId)
            }
        })()
    }, [edits, cargarSilencioso, onToast])

    // Orbi creó un producto desde el chat (tarjeta de acción confirmada): se
    // trae la lista de nuevo para que aparezca. createdProductIds solo marca
    // filas que ya están cargadas; sin esto el producto nuevo no se veía
    // hasta cambiar de filtro o recargar.
    useEffect(() => {
        const alEjecutar = (e: Event) => {
            if (recargaProductos((e as CustomEvent).detail)) void cargarSilencioso()
        }
        window.addEventListener(EVENTO_ACCION_EJECUTADA, alEjecutar)
        return () => window.removeEventListener(EVENTO_ACCION_EJECUTADA, alEjecutar)
    }, [cargarSilencioso])

    useEffect(() => {
        panelGetCategoriesFlat().then(setCategorias).catch(() => setCategorias([]))
    }, [])


    // Exporta TODO lo que matchea los filtros actuales (no solo la página
    // visible): una fila por variante, con su código en la primera columna.
    // Es el mismo archivo que "Actualizar precios" lee de vuelta (ver
    // precios/excelPrecios.ts): se cambia la columna Precio y se sube.
    async function exportarExcel() {
        setExportando(true)
        try {
            const filas = await panelGetFilasPrecios({
                search: busqDebounced || undefined,
                categoryId: fcat !== 'todos' ? fcat : undefined,
                status: fest !== 'todos' ? (fest as ProductStatusFilter) : undefined,
            })
            const todas = new Set(filas.map(f => f.nombre + '|' + (f.categoria ?? '')))
            const buffer = await armarExcelPrecios(filas)
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `productos-${new Date().toISOString().slice(0, 10)}.xlsx`
            a.click()
            URL.revokeObjectURL(url)
            onToast(`${todas.size} producto${todas.size === 1 ? '' : 's'} exportado${todas.size === 1 ? '' : 's'}`)
        } catch {
            onToast('No se pudo generar el Excel')
        } finally {
            setExportando(false)
        }
    }

    async function duplicar(p: ApiProductRow) {
        setMenu(null)
        try {
            const copia = await panelDuplicateProduct(p.id)
            onToast(`Se duplicó como "${copia.name}"`)
            await cargar()
        } catch (err) {
            onToast(err instanceof ApiError ? err.message : 'No se pudo duplicar')
        }
    }

    const [publicandoId, setPublicandoId] = useState<string | null>(null)

    async function publicarRapido(p: ApiProductRow) {
        if (publicandoId) return
        // El backend es quien valida: en una vidriera publicar no exige stock, en una tienda completa sí.
        setPublicandoId(p.id)
        try {
            await panelUpdateProductStatus(p.id, 'PUBLISHED')
            onToast(`"${p.name}" publicado con éxito`)
            await cargar()
        } catch (err) {
            onToast(err instanceof ApiError ? err.message : 'No se pudo publicar el producto')
        } finally {
            setPublicandoId(null)
        }
    }

    // Mismo patrón que duplicar()/confirmarBorrado(): sin actualización
    // optimista, se refresca la lista entera desde el backend.
    async function toggleFeatured(p: ApiProductRow) {
        try {
            await panelToggleProductFeatured(p.id, !p.isFeatured)
            onToast(p.isFeatured ? `"${p.name}" ya no es destacado` : `"${p.name}" marcado como destacado`)
            await cargar()
        } catch (err) {
            onToast(err instanceof ApiError ? err.message : 'No se pudo actualizar')
        }
    }

    async function confirmarBorrado() {
        if (!aBorrar) return
        setBorrando(true)
        try {
            await panelDeleteProduct(aBorrar.id)
            onToast(`"${aBorrar.name}" eliminado`)
            setABorrar(null)
            await cargar()
        } catch (err) {
            onToast(err instanceof ApiError ? err.message : 'No se pudo eliminar')
        } finally {
            setBorrando(false)
        }
    }

    const limpiar = () => { setBusq(''); setFcat('todos'); setFest('todos'); setPagina(1) }
    const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA))

    // Ordena las categorías para que las subcategorías aparezcan indentadas
    // debajo de su madre en el select.
    const catsOrdenadas = useMemo(() => {
        const raiz = categorias.filter(c => !c.parentId)
        return raiz.flatMap(c => [
            { ...c, nivel: 0 },
            ...categorias.filter(h => h.parentId === c.id).map(h => ({ ...h, nivel: 1 })),
        ])
    }, [categorias])

    // Sin búsqueda ni filtros y sin filas: el negocio todavía no cargó productos.
    // Ahí va el pet del módulo; con filtros queda el "sin productos para estos filtros".
    const sinFiltros = !busqDebounced && fcat === 'todos' && fest === 'todos'
    const vacioInicial = (
        <OrbiPetVacio modulo="productos" titulo="Todavía no tenés productos" descripcion="Cargá el primero y lo vas a ver acá.">
            <Button variant="primary" icon={<Plus size={16} />} onClick={irNuevo} data-ayuda="crear-producto">Crear producto</Button>
        </OrbiPetVacio>
    )

    return (
        <div className="prod-page" style={pageWrap}>
            <style>{`
                .prod-page       { padding: 24px 32px 64px; }
                /* Seis métricas: 3 por fila (2 filas parejas) y las seis juntas solo en
                   pantallas anchas — a ~180px por tarjeta las etiquetas se partían. */
                .prod-kpis       { display: grid; grid-template-columns: repeat(3,1fr); gap: 12px; margin-bottom: 16px; }
                @media (min-width: 1600px) { .prod-kpis { grid-template-columns: repeat(6,1fr); } }
                .prod-filter-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
                .prod-table-wrap { display: block; }
                .prod-cards-wrap { display: none; }
                .prod-grid-wrap  { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
                .prod-card-actbtn { transition: background 120ms, color 120ms; }
                .prod-card-actbtn:hover { background: var(--color-surface-alt) !important; color: var(--color-text) !important; }
                .prod-list-actbtn { transition: background 120ms, color 120ms; }
                .prod-list-actbtn:hover { background: var(--color-surface-alt) !important; color: var(--color-text) !important; }
                /* Números de stock clickeables (tabla, grilla y card mobile,
                   ver StockRapido.tsx) — el guión bajo punteado permanente
                   (aplicado inline en cada uno) es lo que avisa "esto se
                   puede tocar" sin agregar ningún ícono ni cambiar el color
                   semántico del stock (rojo sin stock / verde con stock).
                   Al pasar el mouse se vuelve línea sólida, mismo lenguaje
                   que un link. */
                .prod-stock-btn, .prod-mobile-card button[title="Editar stock"] { transition: border-color 120ms; }
                @media (hover: hover) {
                    .prod-stock-btn:hover, .prod-mobile-card button[title="Editar stock"]:hover > div:last-child { border-bottom-style: solid !important; }
                }
                /* Hover del módulo — antes las cards/filas de producto no
                   daban ningún feedback al pasar el mouse, solo los botones
                   de acción sueltos (de arriba); después, el único cambio
                   era un borde apenas más oscuro, difícil de notar contra el
                   fondo del panel. Se suma la misma sombra que ya usa Card.tsx
                   al hover (--shadow-card-hover, un token del tema, no un
                   valor inventado acá) — da la sensación de "esto se puede
                   levantar/clickear" sin necesitar transform ni escala
                   (sigue siendo panel, no storefront: nada de lift real ni
                   sombra grande). La fila de tabla no levanta (es una fila
                   plana, no una card), solo cambia de fondo como antes.
                   Todo detrás de (hover: hover): sin esto, tocar una card en
                   celular la dejaba con el hover "pegado" hasta tocar otro
                   lado — mismo criterio que .ds-hover en globals.css. */
                .prod-grid-card, .prod-table-row { transition: border-color 160ms ease, background 160ms ease; }
                /* La card entera abre el producto: el cursor lo dice (menos las que están subiendo o guardándose). */
                .prod-grid-card:not([data-disabled]), .prod-mobile-card:not([data-disabled]) { cursor: pointer; }
                @media (hover: hover) and (min-width: 769px) {
                    .prod-grid-card:hover { border-color: var(--color-border-strong) !important; }
                    .prod-table-row:hover { background: var(--color-surface) !important; }
                }
                /* En celulares y mobile: sin hover en cards */
                .prod-mobile-card { transition: none !important; }
                .prod-mobile-card:hover { border-color: var(--color-border) !important; box-shadow: none !important; background: var(--color-bg) !important; }
                @media (max-width: 1100px) {
                    .prod-kpis   { grid-template-columns: repeat(3,1fr) !important; }
                }
                @media (max-width: 768px) {
                    .prod-page       { padding: 16px 14px 48px !important; }
                    .prod-kpis       { grid-template-columns: repeat(2,1fr) !important; }
                    .prod-filter-row { flex-direction: column !important; align-items: stretch !important; }
                    .prod-filter-row select, .prod-filter-row input { width: 100%; }
                    .prod-table-wrap { display: none !important; }
                    .prod-cards-wrap { display: flex !important; flex-direction: column; gap: 10px; }
                    .prod-grid-wrap  { grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)) !important; gap: 10px !important; }
                    .prod-grid-card:hover { border-color: var(--color-border) !important; box-shadow: none !important; }
                }
                @media (max-width: 460px) {
                    .prod-kpis { grid-template-columns: minmax(0,1fr) !important; }
                }

                /* ── Celular como app (≤768 px). La compu no usa nada de esto. ── */
                .prod-solo-movil { display: none !important; }
                @media (max-width: 768px) {
                    .prod-page { padding: 12px 16px 24px !important; }
                    .prod-solo-movil { display: inline-flex !important; }
                    .prod-kpis { display: none !important; }
                    .prod-head { flex-direction: column; align-items: stretch !important; gap: 12px !important; margin-bottom: 12px !important; }
                    .prod-head-titulo { width: 100%; align-items: baseline !important; gap: 8px !important; }
                    .prod-total { background: transparent !important; padding: 0 !important; height: auto !important; font-size: 15px !important; font-weight: 500 !important; }
                    .prod-cat-link { margin-left: auto; align-self: center; height: 44px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--color-border-strong, var(--color-border)); background: var(--color-surface); color: var(--color-text); font: inherit; font-size: 14px; font-weight: 600; align-items: center; gap: 6px; cursor: pointer; }
                    /* Acciones de la lista en una tira que se desliza, "Crear producto" primero. */
                    .prod-head-acciones { flex-wrap: nowrap !important; overflow-x: auto; margin: 0 -16px; padding: 0 16px 2px; scrollbar-width: none; }
                    .prod-head-acciones::-webkit-scrollbar { display: none; }
                    .prod-head-acciones > button { flex-shrink: 0; height: 44px !important; border-radius: 999px !important; }
                    .prod-btn-crear { order: -1; }
                    .prod-movil-filtros { display: flex; flex-direction: column; gap: 12px; margin-bottom: 12px; }
                    .prod-buscar { position: relative; }
                    .prod-buscar input { width: 100%; height: 48px; box-sizing: border-box; padding: 0 14px 0 44px; border-radius: 12px; background: var(--color-surface); border: 1px solid var(--color-border-strong, var(--color-border)); color: var(--color-text); font: inherit; font-size: 16px; outline: none; }
                    .prod-buscar input:focus { border-color: var(--color-primary); }
                    .prod-chips { display: flex; gap: 8px; overflow-x: auto; margin: 0 -16px; padding: 0 16px 2px; scrollbar-width: none; }
                    .prod-chips::-webkit-scrollbar { display: none; }
                    .prod-chip { height: 40px; flex: none; padding: 0 14px; border-radius: 999px; border: 1px solid var(--color-border-strong, var(--color-border)); background: transparent; color: var(--color-body); font: inherit; font-size: 14px; font-weight: 500; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; white-space: nowrap; }
                    .prod-chip[aria-pressed='true'] { background: var(--color-text); border-color: var(--color-text); color: var(--color-bg); font-weight: 600; }
                    .prod-chip-num { font-family: "Geist Mono", monospace; font-variant-numeric: tabular-nums; color: var(--color-muted); }
                    .prod-chip[aria-pressed='true'] .prod-chip-num { color: inherit; opacity: .7; }
                    select.prod-chip { appearance: none; -webkit-appearance: none; padding-right: 14px; max-width: 220px; text-overflow: ellipsis; }
                    select.prod-chip[data-activo='true'] { border-color: var(--color-text); color: var(--color-text); font-weight: 600; }
                    .prod-filas { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }
                    .prod-fila { display: flex; align-items: center; border-top: 1px solid var(--color-border); min-height: 72px; }
                    .prod-fila:first-child { border-top: 0; }
                    .prod-fila-abrir { flex: 1; min-width: 0; min-height: 72px; display: flex; align-items: center; gap: 12px; padding: 10px 4px 10px 12px; border: 0; background: transparent; text-align: left; font: inherit; color: inherit; cursor: pointer; }
                    .prod-fila-abrir:disabled { cursor: default; }
                    .prod-fila-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
                    .prod-fila-nombre { display: flex; align-items: center; gap: 5px; max-width: 100%; font-size: 15px; font-weight: 500; }
                    .prod-fila-sub { font-size: 13px; color: var(--color-muted); }
                    .prod-fila-mas { width: 44px; height: 44px; margin-right: 4px; flex: none; border: 0; border-radius: 12px; background: transparent; color: var(--color-muted); display: grid; place-items: center; cursor: pointer; }
                    .prod-fila-mas:disabled { opacity: .4; cursor: default; }
                    .prod-paginado button { height: 44px !important; }
                }
                .prod-hoja-fondo { position: fixed; inset: 0; z-index: 290; background: rgba(2,4,10,.55); }
                .prod-hoja { position: fixed; left: 0; right: 0; bottom: 0; z-index: 291; max-width: 560px; margin: 0 auto; max-height: 85vh; overflow-y: auto; background: var(--color-surface); border-top: 1px solid var(--color-border); border-radius: 16px 16px 0 0; padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px)); display: flex; flex-direction: column; }
                .prod-hoja-titulo { padding: 10px 12px 8px; font-size: 13px; font-weight: 600; color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .prod-hoja-item { min-height: 52px; display: flex; align-items: center; gap: 14px; padding: 0 12px; border: 0; border-radius: 12px; background: transparent; color: var(--color-text); font: inherit; font-size: 15px; text-align: left; cursor: pointer; }
                .prod-hoja-item svg { color: var(--color-body); flex-shrink: 0; }
                .prod-hoja-item:disabled { opacity: .5; }
                .prod-hoja-peligro, .prod-hoja-peligro svg { color: var(--color-error); }
                .prod-hoja-cancelar { justify-content: center; margin-top: 6px; border-top: 1px solid var(--color-border); border-radius: 0; font-weight: 600; }
            `}</style>


            {/* Header */}
            <div className="prod-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                <div className="prod-head-titulo" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-text)', margin: 0 }}>Productos</h1>
                    <span className="prod-total" style={{ display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 10px', borderRadius: 9999, background: 'var(--color-surface-alt)', color: 'var(--color-muted)', fontSize: 12, fontWeight: 600, fontFamily: '"Geist Mono", monospace' }}>
                        {total} producto{total === 1 ? '' : 's'}
                    </span>
                    {/* Celular: Categorías a un toque, como en la app (en la compu está en el menú). */}
                    <button type="button" className="prod-solo-movil prod-cat-link" onClick={irCategorias}>
                        <Folder size={17} aria-hidden /> Categorías
                    </button>
                </div>
                <div className="prod-head-acciones" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Button variant="outline" icon={<ArrowUpDown size={15} />} onClick={() => setOrdenando(true)} disabled={categorias.length === 0}>
                        Ordenar catálogo
                    </Button>
                    <Button variant="outline" icon={<Upload size={15} />} onClick={() => setImportando(true)}>Importar Excel</Button>
                    <Button variant="outline" icon={<Download size={15} />} onClick={() => void exportarExcel()} disabled={exportando || total === 0}>
                        {exportando ? 'Exportando…' : 'Exportar Excel'}
                    </Button>
                    <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => setActualizandoPrecios(true)} disabled={total === 0} data-ayuda="actualizar-precios">Actualizar precios</Button>
                    <Button variant="primary" className="prod-btn-crear" icon={<Plus size={16} />} onClick={irNuevo} data-ayuda="crear-producto">Crear producto</Button>
                </div>
            </div>

            {/* KPIs */}
            <div className="prod-kpis">
                {cargando && !stats ? (
                    Array.from({ length: 6 }).map((_, i) => <StatCardSkeleton key={i} />)
                ) : (
                    <>
                        <StatCard label="Total"       value={stats?.total ?? 0}       icon={Package}     accent="#3B82F6" />
                        <StatCard label="Publicados"  value={stats?.publicados ?? 0}  icon={Globe}       accent="#10B981" />
                        <StatCard label="Sin stock"   value={stats?.sinStock ?? 0}    icon={AlertCircle} accent="#F59E0B" />
                        {/* El campo sigue llamándose `borradores` en la API (ver
                            products.service.ts#getStats) pero cuenta status !==
                            PUBLISHED — borrador de verdad + sin stock juntos, no
                            solo DRAFT. La tarjeta decía "Borradores" y confundía
                            (un dueño veía 111 acá con solo 39 productos en
                            borrador de verdad, los otros 72 ya tenían status
                            OUT_OF_STOCK). Nombre corregido para reflejar lo que
                            realmente suma. */}
                        <StatCard label="No publicados" value={stats?.borradores ?? 0}  icon={Edit2}       accent="#64748B" />
                        <StatCard
                            label="Valor de inventario"
                            value={stats ? fmtMoney(stats.valorInventario) : '-'}
                            icon={Wallet}
                            accent="#8B5CF6"
                            info={
                                <>
                                    <p style={{ margin: 0 }}>
                                        Es la plata que tenés invertida en la mercadería que hay en stock: el <strong>costo</strong> de cada producto por las unidades que te quedan, todo sumado.
                                    </p>
                                    <p style={{ margin: '8px 0 0' }}>
                                        Solo cuentan los productos que tienen cargado el campo <strong>Costo</strong> (al crear o editar el producto) y que tienen stock. Los que no tienen costo no se suman, así que el número puede quedar por debajo de lo que realmente tenés.
                                    </p>
                                    <p style={{ margin: '8px 0 0' }}>
                                        No usa el precio de venta: no es lo que vas a cobrar, sino lo que te costó.
                                    </p>
                                    {!!stats?.sinCostoCargado && (
                                        <p style={{ margin: '10px 0 0', padding: '8px 10px', borderRadius: 8, background: 'var(--color-warning-bg)', color: 'var(--color-text)' }}>
                                            Ahora hay <strong>{stats.sinCostoCargado} {stats.sinCostoCargado === 1 ? 'producto con stock sin costo cargado' : 'productos con stock sin costo cargado'}</strong> que no se {stats.sinCostoCargado === 1 ? 'está sumando' : 'están sumando'}.
                                        </p>
                                    )}
                                </>
                            }
                        />
                        {/* Ganancia estimada del stock: (precio − costo) × unidades. Sale del
                            mismo cálculo que el valor de inventario (ver valorizarInventario()
                            en la API), así que los dos números son coherentes. Con un backend
                            sin desplegar todavía no llega y queda en "-". */}
                        <StatCard
                            label="Ganancia estimada"
                            value={stats?.gananciaEstimada !== undefined && stats.margenEstimadoPct !== null ? fmtMoney(stats.gananciaEstimada) : '-'}
                            icon={TrendingUp}
                            accent="#10B981"
                            sub={stats?.margenEstimadoPct != null ? `margen ${stats.margenEstimadoPct.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%` : undefined}
                            info={
                                <>
                                    <p style={{ margin: 0 }}>
                                        Lo que ganarías si vendieras <strong>todo el stock que tenés hoy</strong> a los precios actuales: el <strong>precio de venta menos el costo</strong> de cada producto, por las unidades que te quedan.
                                    </p>
                                    <p style={{ margin: '8px 0 0' }}>
                                        Es una estimación, no plata que ya cobraste: no descuenta envíos, comisiones de cobro ni descuentos que des al vender.
                                    </p>
                                    <p style={{ margin: '8px 0 0' }}>
                                        Solo cuentan los productos con stock que tienen cargado el campo <strong>Costo</strong>. El margen es la ganancia dividida por lo que cobrarías.
                                    </p>
                                    {!!stats?.sinCostoCargado && (
                                        <p style={{ margin: '10px 0 0', padding: '8px 10px', borderRadius: 8, background: 'var(--color-warning-bg)', color: 'var(--color-text)' }}>
                                            Hay <strong>{stats.sinCostoCargado} {stats.sinCostoCargado === 1 ? 'producto con stock sin costo cargado' : 'productos con stock sin costo cargado'}</strong> que no se {stats.sinCostoCargado === 1 ? 'está sumando' : 'están sumando'}: cargales el costo para que la ganancia sea más real.
                                        </p>
                                    )}
                                </>
                            }
                        />
                    </>
                )}
            </div>

            {/* Filtros del celular: buscador grande y chips que se deslizan. Mismos
                estados (busq/fest/fcat) que los filtros de la compu. */}
            {esMovil && (
                <div className="prod-movil-filtros">
                    <div className="prod-buscar">
                        <Search size={19} aria-hidden style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted)', pointerEvents: 'none' }} />
                        <input type="search" value={busq} onChange={e => setBusq(e.target.value)} placeholder="Buscar por nombre o SKU…" aria-label="Buscar productos" enterKeyHint="search" />
                    </div>
                    <div className="prod-chips" role="group" aria-label="Filtrar productos">
                        {([
                            { id: 'todos', label: 'Todos', n: stats?.total },
                            { id: 'PUBLISHED', label: 'Publicados', n: stats?.publicados },
                            { id: 'DRAFT', label: 'Borradores', n: undefined },
                            { id: 'OUT_OF_STOCK', label: 'Sin stock', n: stats?.sinStock },
                        ] as const).map(c => (
                            <button key={c.id} type="button" className="prod-chip" aria-pressed={fest === c.id} onClick={() => { setFest(c.id); setPagina(1) }}>
                                {c.label}
                                {c.n !== undefined && (
                                    <span className="prod-chip-num" style={c.id === 'OUT_OF_STOCK' && c.n > 0 && fest !== c.id ? { color: 'var(--color-error)' } : undefined}>{c.n}</span>
                                )}
                            </button>
                        ))}
                        {catsOrdenadas.length > 0 && (
                            <select className="prod-chip" value={fcat} data-activo={fcat !== 'todos'} onChange={e => { setFcat(e.target.value); setPagina(1) }} aria-label="Filtrar por categoría">
                                <option value="todos">Todas las categorías</option>
                                {catsOrdenadas.map(c => (
                                    <option key={c.id} value={c.id}>{c.nivel === 1 ? `· ${c.name}` : c.name}</option>
                                ))}
                            </select>
                        )}
                    </div>
                </div>
            )}

            {/* Filtros */}
            {!esMovil && <Card padding="sm" style={{ padding: 10, marginBottom: 16 }}>
                <div className="prod-filter-row">
                    <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
                        <Search size={15} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted)' }} />
                        <input className="ds-field" value={busq} onChange={e => setBusq(e.target.value)} placeholder="Buscar por nombre o SKU…" style={{ ...inputBase, width: '100%', height: 36, paddingLeft: 34, paddingRight: 12, fontSize: 13 }} />
                    </div>
                    <select className="ds-field" value={fcat} onChange={e => { setFcat(e.target.value); setPagina(1) }} style={selSt}>
                        <option value="todos">Todas las categorías</option>
                        {catsOrdenadas.map(c => (
                            <option key={c.id} value={c.id}>{c.nivel === 1 ? `· ${c.name}` : c.name}</option>
                        ))}
                    </select>
                    <select className="ds-field" value={fest} onChange={e => { setFest(e.target.value); setPagina(1) }} style={selSt}>
                        <option value="todos">Todos los estados</option>
                        <option value="PUBLISHED">Publicado</option>
                        <option value="DRAFT">Borrador</option>
                        <option value="OUT_OF_STOCK">Sin stock</option>
                    </select>
                    <Button variant="outline" size="sm" onClick={limpiar}>Limpiar</Button>
                    <div style={{ display: 'flex', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}>
                        <button className="ds-hover" onClick={() => setVista('grilla')} title="Vista en grilla" style={{ ...vistaBtn, background: vista === 'grilla' ? 'var(--color-primary-bg)' : 'transparent', color: vista === 'grilla' ? 'var(--color-primary)' : 'var(--color-muted)' }}>
                            <LayoutGrid size={15} />
                        </button>
                        <button className="ds-hover" onClick={() => setVista('tabla')} title="Vista en tabla" style={{ ...vistaBtn, background: vista === 'tabla' ? 'var(--color-primary-bg)' : 'transparent', color: vista === 'tabla' ? 'var(--color-primary)' : 'var(--color-muted)', borderLeft: '1px solid var(--color-border)' }}>
                            <List size={15} />
                        </button>
                    </div>
                </div>
            </Card>}

            {error && (
                <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--color-error-bg)', border: '1px solid var(--color-error)', color: 'var(--color-error)', fontSize: 13, marginBottom: 16 }}>
                    {error}
                </div>
            )}

            {/* ── Celular: filas ── */}
            {esMovil && (
                cargando && filas.length === 0 ? (
                    <div className="prod-filas">
                        {Array.from({ length: 6 }).map((_, i) => <ProductoFilaMovilSkeleton key={i} />)}
                    </div>
                ) : filas.length === 0 && uploads.length === 0 ? (
                    sinFiltros
                        ? <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 16 }}>{vacioInicial}</div>
                        : <div style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted)', fontSize: 14, background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 16 }}>Sin productos para estos filtros</div>
                ) : (
                    <div className="prod-filas">
                        {uploads.map(u => (
                            <ProductoFilaMovil key={u.tempId} p={filaPendiente(u)} upload={u} onEditar={() => {}} onAcciones={() => {}} />
                        ))}
                        {filas.map(p => (
                            <ProductoFilaMovil
                                key={p.id}
                                p={p}
                                editando={editsPorId.get(p.id)}
                                onEditar={() => irEditar(p.id)}
                                onAcciones={() => setAccionesDe(p)}
                            />
                        ))}
                    </div>
                )
            )}
            {esMovil && accionesDe && (
                <AccionesProductoMovil
                    p={accionesDe}
                    publicando={publicandoId === accionesDe.id}
                    onCerrar={cerrarAcciones}
                    onEditar={() => irEditar(accionesDe.id)}
                    onStock={() => setStockDe(accionesDe)}
                    onPublicar={() => void publicarRapido(accionesDe)}
                    onDestacar={() => void toggleFeatured(accionesDe)}
                    onResenas={() => setResenasDe(accionesDe.id)}
                    onContenido={() => setContenidoDe(accionesDe.id)}
                    onDuplicar={() => void duplicar(accionesDe)}
                    onBorrar={() => setABorrar(accionesDe)}
                />
            )}

            {/* ── Vista en grilla (default) ── */}
            {!esMovil && vista === 'grilla' && (
                cargando && filas.length === 0 ? (
                    <div className="prod-grid-wrap">
                        {Array.from({ length: 8 }).map((_, i) => <ProductoGridCardSkeleton key={i} />)}
                    </div>
                ) : filas.length === 0 && uploads.length === 0 ? (
                    sinFiltros
                        ? <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12 }}>{vacioInicial}</div>
                        : <div style={{ padding: 48, textAlign: 'center', color: 'var(--color-muted)', fontSize: 13, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12 }}>Sin productos para estos filtros</div>
                ) : (
                    <div className="prod-grid-wrap">
                        {/* Productos en vuelo primero (recién creados, ver
                            useProductUploads()) — ni existen todavía en
                            `filas`, son cards sueltas armadas con sus propios
                            datos (filaPendiente()). */}
                        {uploads.map(u => (
                            <ProductoGridCard
                                key={u.tempId}
                                p={filaPendiente(u)}
                                upload={u}
                                onEditar={() => {}}
                                onDuplicar={() => {}}
                                onBorrar={() => {}}
                                onToggleFeatured={() => {}}
                                onResenas={() => {}}
                                onEditarStock={() => {}}
                            />
                        ))}
                        {filas.map(p => (
                            <ProductoGridCard
                                key={p.id}
                                p={p}
                                editando={editsPorId.get(p.id)}
                                creadoPorOrbi={createdProductIds.has(p.id)}
                                onEditar={() => irEditar(p.id)}
                                onDuplicar={() => void duplicar(p)}
                                onBorrar={() => setABorrar(p)}
                                onToggleFeatured={() => void toggleFeatured(p)}
                                onResenas={() => setResenasDe(p.id)}
                                onEditarStock={() => setStockDe(p)}
                                onContenido={() => setContenidoDe(p.id)}
                                onPublicar={() => void publicarRapido(p)}
                                publicando={publicandoId === p.id}
                            />
                        ))}
                    </div>
                )
            )}

            {/* ── DESKTOP: tabla ── */}
            {!esMovil && vista === 'tabla' && <>
            <div className="prod-table-wrap" style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden' }}>
                <div style={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', gap: 10, padding: '0 16px', height: 44, background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)', fontSize: 11, fontWeight: 600, color: 'var(--color-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <span /><span>Producto</span><span>Categoría</span><span style={{ textAlign: 'right' }}>Precio</span><span style={{ textAlign: 'right' }}>Stock</span><span>Variantes</span><span>Estado</span><span style={{ textAlign: 'right' }}>Acc.</span>
                </div>

                {cargando && filas.length === 0 && (
                    Array.from({ length: 8 }).map((_, i) => <ProductoFilaSkeleton key={i} ultima={i === 7} />)
                )}

                {/* Productos en vuelo primero — mismas columnas que una fila
                    real, sin acciones (todavía puede ni existir del otro
                    lado). Ver useProductUploads(). */}
                {uploads.map(u => (
                    <div key={u.tempId} style={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', gap: 10, padding: '0 16px', height: 60, borderBottom: '1px solid var(--color-border)', opacity: 0.85 }}>
                        <Miniatura p={filaPendiente(u)} upload={u} />
                        <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.name}</div>
                            <div style={{ fontSize: 11, color: u.phase === 'error' ? 'var(--color-error)' : 'var(--color-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {tituloDeSubida(u)}{u.phase !== 'error' ? ` · ${pctDeSubida(u)}%` : ''}
                            </div>
                            {u.phase !== 'error' && (
                                <div style={{ width: '100%', maxWidth: 140, height: 3, borderRadius: 999, background: 'var(--color-border)', overflow: 'hidden', marginTop: 4 }}>
                                    <div style={{ width: `${pctDeSubida(u)}%`, height: '100%', background: u.failed > 0 ? 'var(--color-warning)' : 'var(--color-primary)', transition: 'width 400ms ease' }} />
                                </div>
                            )}
                        </div>
                        <span />
                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace', textAlign: 'right' }}>{fmtMoney(u.basePrice)}</span>
                        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace', textAlign: 'right' }}>{u.totalStock}</span>
                        <span /><span /><span />
                    </div>
                ))}

                {filas.map((p, i) => {
                    const stockCol = sinStock(p) ? 'var(--color-error)' : 'var(--color-success)'
                    const editandoFila = editsPorId.get(p.id)
                    const creadoPorOrbi = createdProductIds.has(p.id)
                    return (
                        <div key={p.id} className="prod-table-row" style={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', gap: 10, padding: '0 16px', height: 60, borderBottom: i < filas.length - 1 ? '1px solid var(--color-border)' : 'none', background: creadoPorOrbi ? 'rgba(139,92,246,0.06)' : 'transparent' }}>
                            <Miniatura p={p} />
                            <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
                                    {creadoPorOrbi && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', height: 18, padding: '0 6px', borderRadius: 9999, background: '#8B5CF6', color: 'white', fontSize: 9, fontWeight: 700, flexShrink: 0 }}>Nuevo ✦</span>
                                    )}
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--color-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.description ?? ''}</div>
                            </div>
                            <span style={{ display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 10px', borderRadius: 9999, background: 'var(--color-surface-alt)', color: 'var(--color-muted)', fontSize: 11, fontWeight: 600, width: 'fit-content' }}>{p.categoryName ?? 'Sin categoría'}</span>
                            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace', textAlign: 'right' }}>{fmtMoney(p.basePrice)}</span>
                            <button
                                onClick={() => setStockDe(p)}
                                title="Editar stock"
                                className="prod-stock-btn"
                                style={{ background: 'none', border: 'none', borderBottom: '1.5px dashed currentColor', padding: '0 0 1px', justifySelf: 'end', cursor: 'pointer', fontSize: 14, fontWeight: 700, color: stockCol, fontFamily: '"Geist Mono", monospace' }}
                            >
                                {textoStock(p)}
                            </button>
                            <span style={{ display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 10px', borderRadius: 9999, background: 'var(--color-primary-bg)', color: 'var(--color-primary)', fontSize: 11, fontWeight: 600, width: 'fit-content' }}>{p.variantCount} var.</span>
                            {editandoFila ? (
                                <EditandoTag e={editandoFila} />
                            ) : (
                                <ProductoEstadoBadge
                                    estado={estadoVisual(p)}
                                    onClick={p.status === 'DRAFT' ? () => void publicarRapido(p) : undefined}
                                    title={p.status === 'DRAFT' ? 'Hacé clic para publicar este producto' : undefined}
                                    cargando={publicandoId === p.id}
                                />
                            )}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 2, position: 'relative', opacity: editandoFila ? 0.4 : 1, pointerEvents: editandoFila ? 'none' : 'auto' }}>
                                {p.status === 'DRAFT' && (
                                    <button
                                        onClick={() => void publicarRapido(p)}
                                        disabled={publicandoId === p.id}
                                        className="prod-list-actbtn"
                                        style={{ ...iconBtn, color: 'var(--color-primary)' }}
                                        title="Publicar producto"
                                    >
                                        {publicandoId === p.id ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}
                                    </button>
                                )}
                                <button onClick={() => void toggleFeatured(p)} className="prod-list-actbtn" style={iconBtn} title={p.isFeatured ? 'Quitar de destacados' : 'Marcar como destacado'}>
                                    <Star size={15} fill={p.isFeatured ? '#FBBF24' : 'none'} color={p.isFeatured ? '#FBBF24' : 'var(--color-muted)'} />
                                </button>
                                <button onClick={() => setResenasDe(p.id)} className="prod-list-actbtn" style={iconBtn} title="Reseñas" aria-label={`Reseñas de ${p.name}`}><MessageSquare size={15} /></button>
                                <button onClick={() => irEditar(p.id)} className="prod-list-actbtn" style={iconBtn} title="Editar"><Edit2 size={15} /></button>
                                <button
                                    onClick={e => {
                                        e.stopPropagation()
                                        if (menu === p.id) {
                                            cerradoRecienteTablaRef.current = Date.now()
                                            setMenu(null)
                                            return
                                        }
                                        if (Date.now() - cerradoRecienteTablaRef.current < 450) return
                                        const r = e.currentTarget.getBoundingClientRect()
                                        const anchoMenu = 180
                                        const altoEstimado = 180
                                        const viewportW = window.innerWidth
                                        const viewportH = window.innerHeight
                                        const right = Math.max(12, Math.min(viewportW - r.right, viewportW - anchoMenu - 12))
                                        const haciaArriba = (viewportH - r.bottom < altoEstimado) && (r.top > altoEstimado)
                                        const top = haciaArriba ? Math.max(12, r.top - altoEstimado) : Math.min(r.bottom + 4, viewportH - altoEstimado)
                                        setMenuPos({ top, right })
                                        setMenu(p.id)
                                    }}
                                    className="prod-list-actbtn"
                                    style={iconBtn}
                                >
                                    <MoreVertical size={15} />
                                </button>
                                {menu === p.id && menuPos && (
                                    <>
                                        <div
                                            onPointerDown={e => {
                                                e.preventDefault()
                                                cerradoRecienteTablaRef.current = Date.now()
                                                setMenu(null)
                                            }}
                                            onClick={e => {
                                                e.preventDefault()
                                                cerradoRecienteTablaRef.current = Date.now()
                                                setMenu(null)
                                            }}
                                            style={{ position: 'fixed', inset: 0, zIndex: 19 }}
                                        />
                                        <div style={{ position: 'fixed', top: menuPos.top, right: menuPos.right, zIndex: 20, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, boxShadow: '0 8px 24px rgba(15,23,42,0.12)', padding: 4, minWidth: 180, maxWidth: 'calc(100vw - 24px)' }}>
                                            {p.status === 'DRAFT' && (
                                                <>
                                                    <button className="ds-hover" onClick={() => { setMenu(null); void publicarRapido(p) }} style={{ ...menuItem, color: 'var(--color-primary)' }}>
                                                        <UploadCloud size={14} /> Publicar producto
                                                    </button>
                                                    <div style={{ height: 1, background: 'var(--color-border)', margin: '4px 0' }} />
                                                </>
                                            )}
                                            <button className="ds-hover" onClick={() => void duplicar(p)} style={menuItem}><Copy size={14} style={{ color: 'var(--color-muted)' }} /> Duplicar</button>
                                            <button className="ds-hover" onClick={() => { setMenu(null); irEditar(p.id) }} style={menuItem}><Edit2 size={14} style={{ color: 'var(--color-muted)' }} /> Editar</button>
                                            <button className="ds-hover" onClick={() => { setMenu(null); setContenidoDe(p.id) }} style={menuItem}><Clapperboard size={14} style={{ color: 'var(--color-muted)' }} /> Contenido de la ficha</button>
                                            <div style={{ height: 1, background: 'var(--color-border)', margin: '4px 0' }} />
                                            <button className="ds-hover" onClick={() => { setMenu(null); setABorrar(p) }} style={{ ...menuItem, color: 'var(--color-error)' }}><Trash2 size={14} /> Eliminar</button>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    )
                })}
                {!cargando && filas.length === 0 && uploads.length === 0 && (sinFiltros ? vacioInicial : <div style={{ padding: 48, textAlign: 'center', color: 'var(--color-muted)', fontSize: 13 }}>Sin productos para estos filtros</div>)}
            </div>

            {/* ── MOBILE: cards ── */}
            <div className="prod-cards-wrap">
                {cargando && filas.length === 0 ? (
                    Array.from({ length: 5 }).map((_, i) => <ProductoMobileCardSkeleton key={i} />)
                ) : filas.length === 0 && uploads.length === 0 ? (
                    sinFiltros ? vacioInicial : <div style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted)', fontSize: 13 }}>Sin productos para estos filtros</div>
                ) : (
                    <>
                        {uploads.map(u => (
                            <ProductoCard key={u.tempId} p={filaPendiente(u)} upload={u} onEditar={() => {}} onEditarStock={() => {}} />
                        ))}
                        {filas.map(p => (
                            <ProductoCard
                                key={p.id}
                                p={p}
                                editando={editsPorId.get(p.id)}
                                onEditar={() => irEditar(p.id)}
                                onEditarStock={() => setStockDe(p)}
                                onPublicar={() => void publicarRapido(p)}
                                publicando={publicandoId === p.id}
                            />
                        ))}
                    </>
                )}
            </div>
            </>}

            {/* Paginado */}
            {totalPaginas > 1 && (
                <div className="prod-paginado" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 20 }}>
                    <Button variant="outline" size="sm" onClick={() => setPagina(p => Math.max(1, p - 1))} disabled={pagina === 1}>Anterior</Button>
                    <span style={{ fontSize: 12, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace' }}>Página {pagina} de {totalPaginas}</span>
                    <Button variant="outline" size="sm" onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))} disabled={pagina === totalPaginas}>Siguiente</Button>
                </div>
            )}

            {/* Moderación de reseñas del producto. Se monta solo cuando hace
                falta: pide la lista al abrirse, no en cada render de la tabla. */}
            {resenasDe && <ResenasProducto productId={resenasDe} onClose={() => setResenasDe(null)} />}
            {contenidoDe && <ContenidoFichaModal productId={contenidoDe} onClose={() => setContenidoDe(null)} onGuardado={() => onToast('Contenido de la ficha guardado')} />}

            {/* Edición rápida de stock — ver components/StockRapido.tsx. Al
                guardar se refresca la lista (cambia totalStock, y puede
                cambiar el estado visual si pasó a/de "sin stock"). */}
            {/* Carga masiva desde Excel: plantilla, revisión, importación y fotos. */}
            <ImportarProductos abierto={importando} onCerrar={() => setImportando(false)} onImportado={() => void cargarSilencioso()} />

            <OrdenarCategoriaModal
                isOpen={ordenando}
                categorias={catsOrdenadas}
                categoriaInicialId={fcat !== 'todos' ? fcat : undefined}
                onClose={() => setOrdenando(false)}
                onGuardado={(nombre) => {
                    setOrdenando(false)
                    onToast(`Orden de "${nombre}" guardado`)
                    void cargar()
                }}
            />

            {/* Actualizar precios con Excel: se baja el Excel, se cambian los precios y se sube (ver precios/). */}
            {actualizandoPrecios && (
                <ActualizarPreciosModal
                    onClose={() => setActualizandoPrecios(false)}
                    onExportar={() => void exportarExcel()}
                    exportando={exportando}
                    onGuardado={(m, ok) => { onToast(m); if (ok) void cargar() }}
                />
            )}

            {stockDe && (
                <StockRapidoModal
                    productoId={stockDe.id}
                    productoNombre={stockDe.name}
                    onClose={() => setStockDe(null)}
                    onGuardado={m => { onToast(m); if (!toastEsError(m)) void cargar() }}
                />
            )}

            {/* Confirmación de borrado */}
            <Modal isOpen={aBorrar !== null} onClose={() => setABorrar(null)} title="Eliminar producto" maxWidth={420}>
                <div style={{ fontSize: 14, color: 'var(--color-body)', lineHeight: 1.6 }}>
                    ¿Seguro que querés eliminar <strong>{aBorrar?.name}</strong>?
                    <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 8 }}>
                        Deja de aparecer en el panel y en tu tienda. Los pedidos que ya lo incluyen no se tocan.
                    </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
                    <Button variant="outline" onClick={() => setABorrar(null)}>Cancelar</Button>
                    <Button variant="primary" onClick={() => void confirmarBorrado()} disabled={borrando} style={{ background: 'var(--color-error)' }}>
                        {borrando ? 'Eliminando…' : 'Eliminar'}
                    </Button>
                </div>
            </Modal>
        </div>
    )
}

// ─── Hub ──────────────────────────────────────────────────────────────────────

export default function ProductoLista() {
    const router = useRouter()
    const { vista, editar } = router.query
    const [toast, setToast] = useState<string | null>(null)

    useEffect(() => {
        if (!toast) return
        const t = setTimeout(() => setToast(null), 3000)
        return () => clearTimeout(t)
    }, [toast])

    const irNuevo = () => {
        const { vista: _v, editar: _e, ...rest } = router.query
        router.push({ query: { ...rest, vista: 'nuevo' } })
    }
    const irEditar = (id: string) => {
        const { vista: _v, editar: _e, ...rest } = router.query
        router.push({ query: { ...rest, vista: 'nuevo', editar: id } })
    }
    const volver = () => {
        const { vista: _v, editar: _e, ...rest } = router.query
        router.push({ query: rest })
    }

    const content = vista === 'nuevo'
        ? <ProductoNuevo onVolver={volver} onToast={setToast} editarId={typeof editar === 'string' ? editar : undefined} />
        : <ListaView irNuevo={irNuevo} irEditar={irEditar} onToast={setToast} />

    return (
        <>
            {content}
            {toast && (
                <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 9000 }}>
                    <Toast variant={toastEsError(toast) ? 'error' : 'success'} title={toast} onClose={() => setToast(null)} />
                </div>
            )}
        </>
    )
}

const pageWrap: React.CSSProperties = { padding: '24px 32px 64px', maxWidth: 1280, width: '100%', margin: '0 auto', boxSizing: 'border-box' }
const inputBase: React.CSSProperties = { boxSizing: 'border-box', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, color: 'var(--color-text)', fontFamily: 'inherit', outline: 'none' }
const selSt: React.CSSProperties = { height: 36, padding: '0 10px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }
const iconBtn: React.CSSProperties = { width: 28, height: 28, borderRadius: 6, border: 'none', background: 'transparent', color: 'var(--color-muted)', cursor: 'pointer', display: 'grid', placeItems: 'center' }
const menuItem: React.CSSProperties = { width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', border: 'none', background: 'transparent', borderRadius: 6, cursor: 'pointer', textAlign: 'left', fontSize: 13, color: 'var(--color-text)', fontFamily: 'inherit' }
const cardActBtn: React.CSSProperties = { width: 28, height: 28, borderRadius: 6, border: 'none', background: 'transparent', color: 'var(--color-muted)', cursor: 'pointer', display: 'grid', placeItems: 'center' }
const vistaBtn: React.CSSProperties = { width: 32, height: 32, border: 'none', cursor: 'pointer', display: 'grid', placeItems: 'center' }
const navBtnImg: React.CSSProperties = { position: 'absolute', top: '50%', transform: 'translateY(-50%)', width: 26, height: 26, borderRadius: '50%', border: 'none', background: 'rgba(15,23,42,0.55)', color: '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', zIndex: 3 }
