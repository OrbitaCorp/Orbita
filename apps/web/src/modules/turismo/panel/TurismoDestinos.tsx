// Panel Admin → Destinos y Servicios exclusivo para el rubro Turismo.
// Reutiliza la tabla `products` y `categories` por debajo (con `byOrder: true`
// para ignorar inventario), pero ofrece un formulario 100% de Turismo:
//   - Galería de fotos del destino
//   - Zona / Categoría (con alta rápida de zona)
//   - Precio estimado opcional O consulta directa por WhatsApp (basePrice = 0)
//   - Cero SKU, cero stock, cero envíos, cero costo/margen.

import { useEffect, useState } from 'react'
import {
  Plus, MapPin, Upload, Trash2, Pencil, Eye, EyeOff, MessageCircle, X, Image as ImageIcon,
} from 'lucide-react'
import {
  panelListProducts,
  panelGetProductFull,
  panelCreateProduct,
  panelUpdateProduct,
  panelDeleteProduct,
  panelUpdateProductStatus,
  panelUploadProductImage,
  panelDeleteProductImage,
  panelGetCategoriesFlat,
  panelCreateCategory,
  type ApiProductRow,
  type ApiProductImage,
  type ApiCategory,
} from '@/lib/api'
import { textoPrecioTurismo } from '../tipos'

export default function TurismoDestinos() {
  const [destinos, setDestinos] = useState<ApiProductRow[]>([])
  const [zonas, setZonas] = useState<ApiCategory[]>([])
  const [zonaFiltro, setZonaFiltro] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Modal crear / editar destino
  const [abierto, setAbierto] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [editVariantId, setEditVariantId] = useState<string | undefined>(undefined)
  const [nombre, setNombre] = useState('')
  const [zonaId, setZonaId] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [modoPrecio, setModoPrecio] = useState<'consultar' | 'estimado'>('consultar')
  const [precioEstimado, setPrecioEstimado] = useState('')
  const [estado, setEstado] = useState<'PUBLISHED' | 'DRAFT'>('PUBLISHED')
  const [fotosExistentes, setFotosExistentes] = useState<ApiProductImage[]>([])
  const [fotosNuevas, setFotosNuevas] = useState<File[]>([])
  const [guardando, setGuardando] = useState(false)

  // Alta rápida de zona / categoría
  const [nuevaZonaNombre, setNuevaZonaNombre] = useState('')
  const [creandoZona, setCreandoZona] = useState(false)
  const [mostrarNuevaZona, setMostrarNuevaZona] = useState(false)

  const cargarTodo = async () => {
    setCargando(true)
    setError(null)
    try {
      const [prods, cats] = await Promise.all([
        panelListProducts({ limit: 100 }),
        panelGetCategoriesFlat(),
      ])
      setDestinos(prods.data)
      setZonas(cats)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cargar tus destinos')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    cargarTodo()
  }, [])

  const abrirNuevo = () => {
    setEditId(null)
    setEditVariantId(undefined)
    setNombre('')
    setZonaId(zonas[0]?.id ?? '')
    setDescripcion('')
    setModoPrecio('consultar')
    setPrecioEstimado('')
    setEstado('PUBLISHED')
    setFotosExistentes([])
    setFotosNuevas([])
    setMostrarNuevaZona(zonas.length === 0)
    setError(null)
    setAbierto(true)
  }

  const abrirEditar = async (id: string) => {
    setError(null)
    try {
      const full = await panelGetProductFull(id)
      setEditId(full.id)
      setEditVariantId(full.variants[0]?.id)
      setNombre(full.name)
      setZonaId(full.categoryId ?? zonas[0]?.id ?? '')
      setDescripcion(full.description ?? '')
      const p = Number(full.basePrice ?? 0)
      setModoPrecio(p > 0 ? 'estimado' : 'consultar')
      setPrecioEstimado(p > 0 ? String(Math.round(p)) : '')
      setEstado(full.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED')
      setFotosExistentes(full.images ?? [])
      setFotosNuevas([])
      setMostrarNuevaZona(false)
      setAbierto(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir el destino')
    }
  }

  const handleCrearZona = async () => {
    const clean = nuevaZonaNombre.trim()
    if (!clean) return
    setCreandoZona(true)
    try {
      const creada = await panelCreateCategory({ name: clean })
      const nuevasZonas = await panelGetCategoriesFlat()
      setZonas(nuevasZonas)
      setZonaId(creada.id)
      setNuevaZonaNombre('')
      setMostrarNuevaZona(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la zona')
    } finally {
      setCreandoZona(false)
    }
  }

  const handleEliminarFotoExistente = async (imageId: string) => {
    if (!editId) return
    try {
      await panelDeleteProductImage(editId, imageId)
      setFotosExistentes((prev) => prev.filter((f) => f.id !== imageId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la foto')
    }
  }

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    let catFinal = zonaId
    if (!catFinal) {
      // Si todavía no creó ninguna zona, creamos automáticamente "Destinos" para no trabarlo.
      try {
        const creada = await panelCreateCategory({ name: nuevaZonaNombre.trim() || 'Destinos' })
        catFinal = creada.id
        const nuevasZonas = await panelGetCategoriesFlat()
        setZonas(nuevasZonas)
        setZonaId(catFinal)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Creá una zona o categoría antes de guardar')
        return
      }
    }

    const precioNum = modoPrecio === 'estimado' ? Math.max(0, Number(precioEstimado.replace(/[^\d.]/g, '')) || 0) : 0
    if (modoPrecio === 'estimado' && precioNum <= 0) {
      setError('Ingresá un precio estimado mayor a $0 o elegí "Consultar por WhatsApp".')
      return
    }

    setGuardando(true)
    try {
      const payload = {
        name: nombre.trim(),
        categoryId: catFinal,
        description: descripcion.trim() || undefined,
        basePrice: precioNum,
        status: estado,
        byOrder: true,
        variants: [
          {
            ...(editVariantId ? { id: editVariantId } : {}),
            price: precioNum,
            optionValues: [],
            isActive: true,
            showStock: false,
          },
        ],
      }

      const saved = editId
        ? await panelUpdateProduct(editId, payload)
        : await panelCreateProduct(payload)

      // Subir fotos nuevas elegidas
      for (let i = 0; i < fotosNuevas.length; i++) {
        const f = fotosNuevas[i]
        await panelUploadProductImage(saved.id, f, f.name, {
          isPrimary: fotosExistentes.length === 0 && i === 0,
        })
      }

      setAbierto(false)
      await cargarTodo()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos guardar el destino')
    } finally {
      setGuardando(false)
    }
  }

  const toggleEstado = async (d: ApiProductRow) => {
    const nuevo = d.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED'
    try {
      await panelUpdateProductStatus(d.id, nuevo)
      await cargarTodo()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado')
    }
  }

  const eliminar = async (d: ApiProductRow) => {
    if (!window.confirm(`¿Eliminar "${d.name}"?`)) return
    try {
      await panelDeleteProduct(d.id)
      await cargarTodo()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el destino')
    }
  }

  const filtrados = zonaFiltro
    ? destinos.filter((d) => d.categoryId === zonaFiltro)
    : destinos

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '8px 4px 40px', color: 'var(--color-text)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Destinos y Traslados</h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-muted)' }}>
            Subí fotos de tus destinos y elegí si mostrar precio estimado o consulta directa por WhatsApp.
          </p>
        </div>

        <button
          type="button"
          data-ayuda="turismo-nuevo-destino"
          onClick={abrirNuevo}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 7,
            padding: '10px 18px', borderRadius: 10, border: 'none',
            background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14, fontWeight: 700, cursor: 'pointer',
          }}
        >
          <Plus size={17} /> Nuevo destino
        </button>
      </div>

      {/* Filtro de zonas */}
      {zonas.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
          <button
            type="button"
            onClick={() => setZonaFiltro('')}
            style={{
              padding: '7px 14px', borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              border: `1px solid ${!zonaFiltro ? 'var(--color-primary)' : 'var(--color-border)'}`,
              background: !zonaFiltro ? 'var(--color-primary)' : 'var(--color-surface)',
              color: !zonaFiltro ? 'var(--color-on-primary)' : 'var(--color-text)',
            }}
          >
            Todos ({destinos.length})
          </button>
          {zonas.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setZonaFiltro(z.id)}
              style={{
                padding: '7px 14px', borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                border: `1px solid ${zonaFiltro === z.id ? 'var(--color-primary)' : 'var(--color-border)'}`,
                background: zonaFiltro === z.id ? 'var(--color-primary)' : 'var(--color-surface)',
                color: zonaFiltro === z.id ? 'var(--color-on-primary)' : 'var(--color-text)',
              }}
            >
              {z.name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--color-error-bg)', border: '1px solid var(--color-error)', color: 'var(--chip-error-fg)', fontSize: 13.5, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {cargando ? (
        <p style={{ color: 'var(--color-muted)' }}>Cargando destinos...</p>
      ) : filtrados.length === 0 ? (
        <div
          style={{
            background: 'var(--color-surface)', border: '1px dashed var(--color-border-strong)',
            boxShadow: 'var(--shadow-card)',
            borderRadius: 16, padding: '48px 24px', textAlign: 'center',
          }}
        >
          <MapPin size={32} style={{ color: 'var(--color-muted)', marginBottom: 10 }} />
          <p style={{ margin: 0, fontWeight: 700, fontSize: 16 }}>Todavía no cargaste ningún destino</p>
          <p style={{ margin: '6px 0 18px', fontSize: 14, color: 'var(--color-muted)' }}>
            Empezá cargando tus traslados principales (ej. Aeropuerto, Cataratas del Iguazú, Ciudad del Este).
          </p>
          <button
            type="button"
            onClick={abrirNuevo}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7,
              padding: '10px 18px', borderRadius: 10, border: 'none',
              background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14, fontWeight: 700, cursor: 'pointer',
            }}
          >
            <Plus size={16} /> Crear mi primer destino
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 18 }}>
          {filtrados.map((d) => {
            const pInfo = textoPrecioTurismo(Number(d.basePrice ?? 0))
            return (
              <div
                key={d.id}
                style={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  boxShadow: 'var(--shadow-card)',
                  borderRadius: 14, overflow: 'hidden', display: 'flex', flexDirection: 'column',
                }}
              >
                <div style={{ position: 'relative', aspectRatio: '16 / 10', background: 'var(--color-surface-alt)' }}>
                  {d.primaryImageUrl ? (
                    <img src={d.primaryImageUrl} alt={d.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-muted)' }}>
                      <ImageIcon size={28} />
                    </div>
                  )}
                  <span
                    style={{
                      position: 'absolute', top: 10, right: 10,
                      padding: '4px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700,
                      background: 'var(--color-surface)',
                      border: `1px solid ${d.status === 'PUBLISHED' ? 'var(--color-success)' : 'var(--color-border)'}`,
                      color: d.status === 'PUBLISHED' ? 'var(--chip-success-fg)' : 'var(--color-muted)',
                    }}
                  >
                    {d.status === 'PUBLISHED' ? 'Publicado' : 'Borrador'}
                  </span>
                </div>

                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', flex: 1 }}>
                  {d.categoryName && (
                    <span style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--chip-primary-fg)' }}>
                      {d.categoryName}
                    </span>
                  )}
                  <strong style={{ fontSize: 16.5, marginTop: 3 }}>{d.name}</strong>
                  {d.description && (
                    <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--color-muted)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {d.description}
                    </p>
                  )}

                  <div style={{ marginTop: 'auto', paddingTop: 14 }}>
                    <span
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5,
                        fontSize: 13, fontWeight: 700,
                        color: pInfo.tienePrecio ? 'var(--chip-success-fg)' : 'var(--chip-warning-fg)',
                      }}
                    >
                      {!pInfo.tienePrecio && <MessageCircle size={14} />}
                      {pInfo.etiqueta}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}>
                    <button
                      type="button"
                      onClick={() => abrirEditar(d.id)}
                      style={{
                        flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border)',
                        background: 'var(--color-surface-alt)', color: 'var(--color-text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                      }}
                    >
                      <Pencil size={13} /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleEstado(d)}
                      title={d.status === 'PUBLISHED' ? 'Pasar a borrador' : 'Publicar'}
                      style={{
                        padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border)',
                        background: 'var(--color-surface-alt)', color: 'var(--color-text)', cursor: 'pointer',
                      }}
                    >
                      {d.status === 'PUBLISHED' ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => eliminar(d)}
                      title="Eliminar"
                      style={{
                        padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-error)',
                        background: 'var(--color-error-bg)', color: 'var(--chip-error-fg)', cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal Crear / Editar Destino */}
      {abierto && (
        <div
          onClick={() => setAbierto(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(0,0,0,0.72)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: 620, maxHeight: '92vh', overflowY: 'auto',
              background: 'var(--color-surface)', color: 'var(--color-text)', border: '1px solid var(--color-border)', borderRadius: 18, padding: 24, boxShadow: 'var(--shadow-card-hover)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
                {editId ? 'Editar destino' : 'Nuevo destino o traslado'}
              </h2>
              <button type="button" onClick={() => setAbierto(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text)' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleGuardar} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, fontWeight: 600 }}>
                Nombre del destino o traslado *
                <input
                  required
                  maxLength={150}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej: Cataratas del Iguazú — Lado Argentino"
                  style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14.5 }}
                />
              </label>

              {/* Zona / Categoría con creación rápida */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>Zona / Categoría *</span>
                  <button
                    type="button"
                    onClick={() => setMostrarNuevaZona((v) => !v)}
                    style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}
                  >
                    + Crear zona nueva
                  </button>
                </div>

                {zonas.length > 0 && (
                  <select
                    value={zonaId}
                    onChange={(e) => setZonaId(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }}
                  >
                    {zonas.map((z) => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </select>
                )}

                {mostrarNuevaZona && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <input
                      value={nuevaZonaNombre}
                      onChange={(e) => setNuevaZonaNombre(e.target.value)}
                      placeholder="Ej: Argentina, Brasil, Aeropuertos..."
                      style={{ flex: 1, padding: '9px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 13.5 }}
                    />
                    <button
                      type="button"
                      disabled={creandoZona || !nuevaZonaNombre.trim()}
                      onClick={handleCrearZona}
                      style={{
                        padding: '9px 14px', borderRadius: 9, border: 'none',
                        background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      {creandoZona ? '...' : 'Crear'}
                    </button>
                  </div>
                )}
              </div>

              {/* Fotos del destino */}
              <div>
                <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, marginBottom: 6 }}>
                  Fotos del destino
                </span>
                <label
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    padding: '16px 14px', borderRadius: 12, border: '1.5px dashed var(--color-border-strong)',
                    background: 'var(--color-surface-alt)', cursor: 'pointer', fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)',
                  }}
                >
                  <Upload size={17} />
                  <span>Subir fotos desde tu celular o PC</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? [])
                      if (files.length) setFotosNuevas((prev) => [...prev, ...files])
                      e.target.value = ''
                    }}
                  />
                </label>

                {(fotosExistentes.length > 0 || fotosNuevas.length > 0) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
                    {fotosExistentes.map((img) => (
                      <div key={img.id} style={{ position: 'relative', width: 88, height: 68, borderRadius: 10, overflow: 'hidden', border: '1px solid var(--color-border)' }}>
                        <img src={img.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button
                          type="button"
                          onClick={() => handleEliminarFotoExistente(img.id)}
                          aria-label="Quitar foto"
                          style={{
                            position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 999,
                            background: 'rgba(0,0,0,0.68)', color: '#fff', border: 'none', cursor: 'pointer',
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                          }}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                    {fotosNuevas.map((file, idx) => (
                      <div key={file.name + idx} style={{ position: 'relative', width: 88, height: 68, borderRadius: 10, overflow: 'hidden', border: '2px solid var(--color-primary)' }}>
                        <img src={URL.createObjectURL(file)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button
                          type="button"
                          onClick={() => setFotosNuevas((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Quitar foto"
                          style={{
                            position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 999,
                            background: 'rgba(0,0,0,0.68)', color: '#fff', border: 'none', cursor: 'pointer',
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                          }}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Descripción */}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, fontWeight: 600 }}>
                Descripción (qué incluye, tiempos, espera)
                <textarea
                  rows={4}
                  maxLength={5000}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Ej: Traslado ida y vuelta desde tu hotel hasta el Parque Nacional Iguazú con espera sin apuro."
                  style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14, resize: 'vertical' }}
                />
              </label>

              {/* Precio estimado opcional vs Consulta directa por WhatsApp */}
              <div style={{ background: 'var(--color-surface-alt)', border: '1px solid var(--color-border)', borderRadius: 12, padding: 14 }}>
                <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, marginBottom: 10 }}>
                  Tarifa en la página
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setModoPrecio('consultar')}
                    style={{
                      padding: '10px 12px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                      border: `1.5px solid ${modoPrecio === 'consultar' ? 'var(--color-primary)' : 'var(--color-border-strong)'}`,
                      background: modoPrecio === 'consultar' ? 'var(--color-primary-bg)' : 'var(--color-bg)',
                      color: modoPrecio === 'consultar' ? 'var(--chip-primary-fg)' : 'var(--color-muted)',
                    }}
                  >
                    Consulta directa por WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoPrecio('estimado')}
                    style={{
                      padding: '10px 12px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                      border: `1.5px solid ${modoPrecio === 'estimado' ? 'var(--color-primary)' : 'var(--color-border-strong)'}`,
                      background: modoPrecio === 'estimado' ? 'var(--color-primary-bg)' : 'var(--color-bg)',
                      color: modoPrecio === 'estimado' ? 'var(--chip-primary-fg)' : 'var(--color-muted)',
                    }}
                  >
                    Mostrar precio estimado
                  </button>
                </div>

                {modoPrecio === 'estimado' && (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 12, fontSize: 13, fontWeight: 600 }}>
                    Precio estimado desde (ARS)
                    <input
                      type="number"
                      min={1}
                      step="100"
                      value={precioEstimado}
                      onChange={(e) => setPrecioEstimado(e.target.value)}
                      placeholder="Ej: 25000"
                      style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 15, fontWeight: 700 }}
                    />
                  </label>
                )}
              </div>

              {/* Estado */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={estado === 'PUBLISHED'}
                    onChange={(e) => setEstado(e.target.checked ? 'PUBLISHED' : 'DRAFT')}
                  />
                  Mostrar publicado en la página
                </label>

                <button
                  type="submit"
                  disabled={guardando}
                  style={{
                    padding: '11px 22px', borderRadius: 10, border: 'none',
                    background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14.5, fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  {guardando ? 'Guardando...' : editId ? 'Guardar cambios' : 'Publicar destino'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
