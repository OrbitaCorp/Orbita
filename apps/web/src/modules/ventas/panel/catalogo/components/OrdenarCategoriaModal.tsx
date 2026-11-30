import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpToLine, ChevronLeft, ChevronRight, GripVertical } from 'lucide-react'
import { Modal } from '@/design-system/components/Modal'
import { Button } from '@/design-system/components/Button'
import { Skeleton } from '@/design-system/components/Skeleton'
import {
    ApiError,
    panelListProducts,
    panelReorderProducts,
    type ApiCategory,
    type ApiProductRow,
} from '@/lib/api'
import { ProductoThumb } from '../../pedidos/components/ProductoThumb'

interface Props {
    isOpen: boolean
    categorias: (ApiCategory & { nivel: number })[]
    categoriaInicialId?: string
    onClose: () => void
    onGuardado: (categoriaNombre: string) => void
}

const DATA_ATTR = 'data-orden-cat-idx'

export function OrdenarCategoriaModal({
    isOpen,
    categorias,
    categoriaInicialId,
    onClose,
    onGuardado,
}: Props) {
    const [catId, setCatId] = useState('')
    const [items, setItems] = useState<ApiProductRow[]>([])
    const [ordenInicial, setOrdenInicial] = useState<string[]>([])
    const [cargando, setCargando] = useState(false)
    const [guardando, setGuardando] = useState(false)
    const [error, setError] = useState('')

    // Drag & drop escritorio (HTML5) + táctil (pulsación larga 180ms para no pisar el scroll)
    const [arrastrando, setArrastrando] = useState<number | null>(null)
    const [sobre, setSobre] = useState<number | null>(null)
    const [isTouchDragging, setIsTouchDragging] = useState(false)

    const cargaSeqRef = useRef(0)
    const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const touchOriginRef = useRef<number | null>(null)
    const touchTargetRef = useRef<number | null>(null)
    const touchPosRef = useRef<{ x: number; y: number } | null>(null)
    const activeListenersRef = useRef<{ move: (e: TouchEvent) => void; end: () => void } | null>(null)

    const limpiarTouchListeners = useCallback(() => {
        if (touchTimer.current) {
            clearTimeout(touchTimer.current)
            touchTimer.current = null
        }
        if (activeListenersRef.current) {
            window.removeEventListener('touchmove', activeListenersRef.current.move)
            window.removeEventListener('touchend', activeListenersRef.current.end)
            window.removeEventListener('touchcancel', activeListenersRef.current.end)
            activeListenersRef.current = null
        }
        touchOriginRef.current = null
        touchTargetRef.current = null
        touchPosRef.current = null
        setIsTouchDragging(false)
        setArrastrando(null)
        setSobre(null)
    }, [])

    useEffect(() => {
        if (!isOpen) {
            limpiarTouchListeners()
            return
        }
        const inicial =
            categoriaInicialId && categorias.some(c => c.id === categoriaInicialId)
                ? categoriaInicialId
                : (categorias[0]?.id ?? '')
        setCatId(inicial)
        setError('')
    }, [isOpen, categoriaInicialId, categorias, limpiarTouchListeners])

    useEffect(() => {
        return () => limpiarTouchListeners()
    }, [limpiarTouchListeners])

    const cargarCategoria = useCallback(async (id: string) => {
        if (!id) {
            setItems([])
            setOrdenInicial([])
            return
        }
        const seq = ++cargaSeqRef.current
        setCargando(true)
        setError('')
        try {
            const primera = await panelListProducts({ categoryId: id, page: 1, limit: 100 })
            if (seq !== cargaSeqRef.current) return
            let todos = primera.data
            if (primera.total > primera.data.length) {
                const totalPags = Math.ceil(primera.total / 100)
                const resto = await Promise.all(
                    Array.from({ length: totalPags - 1 }, (_, i) =>
                        panelListProducts({ categoryId: id, page: i + 2, limit: 100 }),
                    ),
                )
                if (seq !== cargaSeqRef.current) return
                todos = [...primera.data, ...resto.flatMap(r => r.data)]
            }
            setItems(todos)
            setOrdenInicial(todos.map(p => p.id))
        } catch (err) {
            if (seq !== cargaSeqRef.current) return
            setItems([])
            setOrdenInicial([])
            setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los productos de la categoría')
        } finally {
            if (seq === cargaSeqRef.current) setCargando(false)
        }
    }, [])

    useEffect(() => {
        if (!isOpen || !catId) return
        void cargarCategoria(catId)
    }, [isOpen, catId, cargarCategoria])

    const mover = useCallback((origen: number, destino: number) => {
        if (origen === destino) return
        setItems(prev => {
            if (origen < 0 || destino < 0 || origen >= prev.length || destino >= prev.length) return prev
            const copia = [...prev]
            const [item] = copia.splice(origen, 1)
            copia.splice(destino, 0, item)
            return copia
        })
    }, [])

    const iniciarTouchDrag = useCallback((e: React.TouchEvent, idx: number) => {
        if (guardando || items.length <= 1) return
        if ((e.target as HTMLElement).closest('button, select, input, label')) return
        const touch = e.touches[0]
        if (!touch) return

        touchPosRef.current = { x: touch.clientX, y: touch.clientY }
        touchOriginRef.current = idx
        touchTargetRef.current = idx

        if (touchTimer.current) clearTimeout(touchTimer.current)
        touchTimer.current = setTimeout(() => {
            setIsTouchDragging(true)
            setArrastrando(idx)
            setSobre(idx)
            try { navigator.vibrate?.(35) } catch { /* noop */ }

            const onWindowTouchMove = (ev: TouchEvent) => {
                if (ev.cancelable) ev.preventDefault()
                const t = ev.touches[0]
                if (!t) return
                const elem = document.elementFromPoint(t.clientX, t.clientY)
                const card = elem?.closest(`[${DATA_ATTR}]`)
                if (card) {
                    const targetIdx = Number(card.getAttribute(DATA_ATTR))
                    if (!Number.isNaN(targetIdx) && targetIdx !== touchTargetRef.current) {
                        touchTargetRef.current = targetIdx
                        setSobre(targetIdx)
                    }
                }
            }

            const onWindowTouchEnd = () => {
                const origen = touchOriginRef.current
                const destino = touchTargetRef.current
                if (origen !== null && destino !== null && origen !== destino) {
                    mover(origen, destino)
                }
                limpiarTouchListeners()
            }

            activeListenersRef.current = { move: onWindowTouchMove, end: onWindowTouchEnd }
            window.addEventListener('touchmove', onWindowTouchMove, { passive: false })
            window.addEventListener('touchend', onWindowTouchEnd)
            window.addEventListener('touchcancel', onWindowTouchEnd)
        }, 180)
    }, [guardando, items.length, mover, limpiarTouchListeners])

    const verificarMovimientoTouch = useCallback((e: React.TouchEvent) => {
        if (!touchPosRef.current || isTouchDragging) return
        const touch = e.touches[0]
        if (!touch) return
        const dx = touch.clientX - touchPosRef.current.x
        const dy = touch.clientY - touchPosRef.current.y
        if (Math.hypot(dx, dy) > 8) {
            if (touchTimer.current) {
                clearTimeout(touchTimer.current)
                touchTimer.current = null
            }
            touchPosRef.current = null
            touchOriginRef.current = null
            touchTargetRef.current = null
        }
    }, [isTouchDragging])

    const cancelarTouchAntesDeIniciar = useCallback(() => {
        if (!isTouchDragging && touchTimer.current) {
            clearTimeout(touchTimer.current)
            touchTimer.current = null
            touchPosRef.current = null
        }
    }, [isTouchDragging])

    const sucio = useMemo(
        () => items.length === ordenInicial.length && items.some((p, i) => p.id !== ordenInicial[i]),
        [items, ordenInicial],
    )

    const catActual = useMemo(
        () => categorias.find(c => c.id === catId),
        [categorias, catId],
    )

    async function guardarOrden() {
        if (!catId || !sucio || guardando) return
        setGuardando(true)
        setError('')
        try {
            await panelReorderProducts(catId, items.map(p => p.id))
            onGuardado(catActual?.name ?? 'la categoría')
        } catch (err) {
            setError(err instanceof ApiError ? err.message : 'No se pudo guardar el orden')
        } finally {
            setGuardando(false)
        }
    }

    const puedeGuardar = sucio && !guardando && !cargando && items.length > 1

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Ordenar catálogo por categoría"
            maxWidth={920}
            dismissable={!guardando}
            footer={
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12.5, color: sucio ? 'var(--color-primary)' : 'var(--color-muted)', fontWeight: sucio ? 600 : 400 }}>
                        {sucio ? 'Tenés cambios sin guardar' : 'El orden coincide con tu tienda'}
                    </span>
                    <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
                        <Button variant="ghost" onClick={onClose} disabled={guardando}>Cancelar</Button>
                        <Button variant="primary" onClick={() => void guardarOrden()} disabled={!puedeGuardar}>
                            {guardando ? 'Guardando…' : 'Guardar orden'}
                        </Button>
                    </div>
                </div>
            }
        >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <label htmlFor="ord-cat-select" style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>
                        Categoría:
                    </label>
                    <select
                        id="ord-cat-select"
                        className="ds-field"
                        value={catId}
                        disabled={guardando}
                        onChange={e => setCatId(e.target.value)}
                        style={{
                            height: 36,
                            padding: '0 10px',
                            borderRadius: 8,
                            border: '1px solid var(--color-border)',
                            background: 'var(--color-bg)',
                            color: 'var(--color-text)',
                            fontSize: 13,
                            fontFamily: 'inherit',
                            cursor: 'pointer',
                            minWidth: 210,
                        }}
                    >
                        {categorias.map(c => (
                            <option key={c.id} value={c.id}>
                                {c.nivel === 1 ? `· ${c.name}` : c.name}
                            </option>
                        ))}
                    </select>
                    {!cargando && (
                        <span
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                height: 24,
                                padding: '0 10px',
                                borderRadius: 9999,
                                background: 'var(--color-surface-alt)',
                                color: 'var(--color-muted)',
                                fontSize: 12,
                                fontWeight: 600,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {items.length} producto{items.length === 1 ? '' : 's'}
                        </span>
                    )}
                </div>

                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-muted)', lineHeight: 1.45 }}>
                    Arrastrá las fotos o usá las flechas para elegir en qué orden aparecen los productos en esta categoría de tu tienda.
                </p>

                {error && (
                    <div
                        role="alert"
                        style={{
                            padding: '10px 12px',
                            borderRadius: 8,
                            background: 'var(--color-error-bg)',
                            border: '1px solid var(--color-error)',
                            color: 'var(--color-error)',
                            fontSize: 12.5,
                        }}
                    >
                        {error}
                    </div>
                )}

                {cargando ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))', gap: 10 }}>
                        {Array.from({ length: 8 }).map((_, i) => (
                            <div
                                key={i}
                                style={{
                                    borderRadius: 10,
                                    border: '1px solid var(--color-border)',
                                    background: 'var(--color-bg)',
                                    overflow: 'hidden',
                                    padding: 8,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 8,
                                }}
                            >
                                <Skeleton width="100%" height={0} radius={8} style={{ paddingTop: '100%' }} />
                                <Skeleton width="80%" height={11} radius={6} />
                                <Skeleton width="100%" height={26} radius={6} />
                            </div>
                        ))}
                    </div>
                ) : items.length === 0 ? (
                    <div
                        style={{
                            padding: '40px 16px',
                            textAlign: 'center',
                            borderRadius: 10,
                            border: '1px dashed var(--color-border)',
                            color: 'var(--color-muted)',
                            fontSize: 13.5,
                        }}
                    >
                        Esta categoría todavía no tiene productos.
                    </div>
                ) : (
                    <div
                        style={{
                            maxHeight: '56vh',
                            overflowY: 'auto',
                            padding: 2,
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))',
                            gap: 10,
                        }}
                    >
                        {items.map((p, idx) => {
                            const agarrado = arrastrando === idx
                            const encima = sobre === idx && arrastrando !== null && arrastrando !== idx
                            const sinStock = p.showStock !== false && p.totalStock === 0
                            const badgeEstado = p.status === 'DRAFT' ? 'Borrador' : sinStock ? 'Sin stock' : null
                            const hue = [...p.id].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 360
                            const fotoUrl = p.primaryImageUrl ?? p.images[0] ?? null

                            return (
                                <div
                                    key={p.id}
                                    {...{ [DATA_ATTR]: idx }}
                                    draggable={!guardando && items.length > 1}
                                    onDragStart={e => {
                                        e.dataTransfer.effectAllowed = 'move'
                                        e.dataTransfer.setData('text/plain', p.id)
                                        setArrastrando(idx)
                                    }}
                                    onDragOver={e => {
                                        if (arrastrando === null) return
                                        e.preventDefault()
                                        if (sobre !== idx) setSobre(idx)
                                    }}
                                    onDragLeave={() => setSobre(s => (s === idx ? null : s))}
                                    onDrop={e => {
                                        e.preventDefault()
                                        if (arrastrando !== null && arrastrando !== idx) mover(arrastrando, idx)
                                        setArrastrando(null)
                                        setSobre(null)
                                    }}
                                    onDragEnd={() => {
                                        setArrastrando(null)
                                        setSobre(null)
                                    }}
                                    onTouchStart={e => iniciarTouchDrag(e, idx)}
                                    onTouchMove={verificarMovimientoTouch}
                                    onTouchEnd={cancelarTouchAntesDeIniciar}
                                    style={{
                                        borderRadius: 10,
                                        border: encima
                                            ? '2px solid var(--color-primary)'
                                            : '1px solid var(--color-border)',
                                        background: 'var(--color-bg)',
                                        overflow: 'hidden',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        opacity: agarrado ? (isTouchDragging ? 0.8 : 0.45) : 1,
                                        transform: isTouchDragging && agarrado ? 'scale(1.03)' : 'none',
                                        boxShadow: isTouchDragging && agarrado ? '0 8px 20px rgba(15,23,42,0.22)' : 'none',
                                        transition: 'border-color 120ms, transform 120ms, opacity 120ms',
                                        cursor: items.length > 1 && !guardando ? 'grab' : 'default',
                                        userSelect: 'none',
                                        position: 'relative',
                                        zIndex: isTouchDragging && agarrado ? 5 : 1,
                                    }}
                                >
                                    <div
                                        style={{
                                            position: 'relative',
                                            width: '100%',
                                            paddingTop: '100%',
                                            background: 'var(--color-surface)',
                                            overflow: 'hidden',
                                        }}
                                    >
                                        <div
                                            style={{
                                                position: 'absolute',
                                                inset: 0,
                                                display: 'grid',
                                                placeItems: 'center',
                                                padding: fotoUrl ? 6 : 0,
                                            }}
                                        >
                                            {fotoUrl ? (
                                                <img
                                                    src={fotoUrl}
                                                    alt={p.name}
                                                    draggable={false}
                                                    style={{
                                                        width: '100%',
                                                        height: '100%',
                                                        objectFit: 'contain',
                                                        display: 'block',
                                                    }}
                                                />
                                            ) : (
                                                <ProductoThumb hue={hue} size={64} radius={8} />
                                            )}
                                        </div>

                                        <span
                                            style={{
                                                position: 'absolute',
                                                top: 6,
                                                left: 6,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 3,
                                                padding: '2px 7px',
                                                borderRadius: 9999,
                                                background: 'rgba(15, 23, 42, 0.82)',
                                                color: '#FFFFFF',
                                                fontSize: 10.5,
                                                fontWeight: 700,
                                                fontVariantNumeric: 'tabular-nums',
                                                lineHeight: '14px',
                                                pointerEvents: 'none',
                                            }}
                                        >
                                            <GripVertical size={10} />
                                            #{idx + 1}
                                        </span>

                                        {badgeEstado && (
                                            <span
                                                style={{
                                                    position: 'absolute',
                                                    top: 6,
                                                    right: 6,
                                                    padding: '2px 6px',
                                                    borderRadius: 9999,
                                                    background: p.status === 'DRAFT' ? 'rgba(71, 85, 105, 0.88)' : 'rgba(217, 119, 6, 0.90)',
                                                    color: '#FFFFFF',
                                                    fontSize: 9.5,
                                                    fontWeight: 700,
                                                    lineHeight: '13px',
                                                    pointerEvents: 'none',
                                                }}
                                            >
                                                {badgeEstado}
                                            </span>
                                        )}
                                    </div>

                                    <div style={{ padding: '7px 8px 8px', display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                                        <div
                                            title={p.name}
                                            style={{
                                                fontSize: 12,
                                                fontWeight: 600,
                                                color: 'var(--color-text)',
                                                lineHeight: 1.3,
                                                display: '-webkit-box',
                                                WebkitLineClamp: 2,
                                                WebkitBoxOrient: 'vertical',
                                                overflow: 'hidden',
                                                minHeight: 31,
                                            }}
                                        >
                                            {p.name}
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4, marginTop: 'auto' }}>
                                            <button
                                                type="button"
                                                title="Mover antes"
                                                aria-label={`Mover ${p.name} una posición antes`}
                                                disabled={idx === 0 || guardando}
                                                onClick={() => mover(idx, idx - 1)}
                                                style={btnControl(idx === 0 || guardando)}
                                            >
                                                <ChevronLeft size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                title="Enviar primero"
                                                aria-label={`Enviar ${p.name} al principio`}
                                                disabled={idx === 0 || guardando}
                                                onClick={() => mover(idx, 0)}
                                                style={btnControl(idx === 0 || guardando)}
                                            >
                                                <ArrowUpToLine size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                title="Mover después"
                                                aria-label={`Mover ${p.name} una posición después`}
                                                disabled={idx === items.length - 1 || guardando}
                                                onClick={() => mover(idx, idx + 1)}
                                                style={btnControl(idx === items.length - 1 || guardando)}
                                            >
                                                <ChevronRight size={14} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </Modal>
    )
}

function btnControl(disabled: boolean): React.CSSProperties {
    return {
        height: 26,
        borderRadius: 6,
        border: '1px solid var(--color-border)',
        background: 'var(--color-surface)',
        color: disabled ? 'var(--color-muted)' : 'var(--color-text)',
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? 'default' : 'pointer',
        display: 'grid',
        placeItems: 'center',
        padding: 0,
    }
}
