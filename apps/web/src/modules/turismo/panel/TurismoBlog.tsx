// Panel → Blog, solo para el rubro Traslados: las notas que se ven en la página. Se escriben a mano o Orbi hace un borrador,
// que nunca se guarda ni se publica solo: queda en el formulario para que el dueño lo lea y complete.

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Newspaper, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import {
  panelCrearNota, panelBorradorNota, panelBorrarNota, panelEditarNota, panelListarNotas, panelListProducts, panelUploadStorefrontImage,
  type ApiNota, type ApiNotaDatos,
} from '@/lib/api'
import { Cargando } from '@/design-system/reservas/Cargando'
import { useAuthSiHay } from '@/lib/auth/AuthContext'
import { currentSlug } from '@/lib/tenant'
import { RUTA_BLOG, datosFaltantes, fechaDeNota } from '../blog'
import { EnlacePagina } from './EnlacePagina'

const MAX_PARTES = 12

const campo: React.CSSProperties = {
  width: '100%', minHeight: 44, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)',
  background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 16, fontWeight: 400, lineHeight: 1.5, fontFamily: 'inherit',
}
const etiqueta: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600 }
const primario: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 44, padding: '10px 18px', borderRadius: 10,
  border: 'none', background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14.5, fontWeight: 700, cursor: 'pointer',
}
const secundario: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, padding: '8px 14px', borderRadius: 10,
  border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
}
const avisoDeError: React.CSSProperties = { margin: 0, padding: '12px 14px', borderRadius: 10, background: 'var(--color-error-bg)', color: 'var(--chip-error-fg)', fontSize: 14 }
const tarjeta: React.CSSProperties = { background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 14 }

const mensajeDe = (e: unknown, si: string) => (e instanceof Error ? e.message : si)

interface Destino { id: string; nombre: string; foto: string | null }

const NOTA_VACIA: ApiNotaDatos = { title: '', excerpt: '', sections: [{ titulo: '', texto: '' }], imageUrl: null, productId: null, status: 'DRAFT' }

const datosDe = (n: ApiNota): ApiNotaDatos => ({
  title: n.title, excerpt: n.excerpt, sections: n.sections.length > 0 ? n.sections : NOTA_VACIA.sections, imageUrl: n.imageUrl, productId: n.productId, status: n.status,
})

export default function TurismoBlog() {
  const user = useAuthSiHay()?.user
  const slug = currentSlug() ?? (user?.type === 'member' ? user.business?.subdomain : null) ?? ''
  const [notas, setNotas] = useState<ApiNota[] | null>(null)
  const [destinos, setDestinos] = useState<Destino[]>([])
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState<ApiNota | 'nueva' | null>(null)

  useEffect(() => {
    let cancelado = false
    panelListarNotas()
      .then((n) => { if (!cancelado) setNotas(n) })
      .catch((e) => { if (!cancelado) setError(mensajeDe(e, 'No pudimos cargar tus notas')) })
    // Sin los destinos se puede escribir igual.
    panelListProducts({ limit: 100 })
      .then(({ data }) => { if (!cancelado) setDestinos(data.filter((p) => p.status === 'PUBLISHED').map((p) => ({ id: p.id, nombre: p.name, foto: p.primaryImageUrl ?? null }))) })
      .catch(() => {})
    return () => { cancelado = true }
  }, [])

  if (!notas) {
    return error
      ? <p role="alert" style={{ color: 'var(--chip-error-fg)' }}>{error}</p>
      : <Cargando forma="pagina" texto="Buscando tus notas" />
  }

  if (editando) {
    return (
      <Editor
        key={editando === 'nueva' ? 'nueva' : editando.id}
        nota={editando === 'nueva' ? null : editando}
        destinos={destinos}
        onVolver={() => setEditando(null)}
        onGuardada={(n) => {
          setNotas((prev) => [n, ...(prev ?? []).filter((x) => x.id !== n.id)])
          setEditando(null)
        }}
      />
    )
  }

  const abrir = (n: ApiNota | 'nueva') => { setError(null); setEditando(n) }

  const borrar = async (n: ApiNota) => {
    if (!window.confirm(`¿Borrar "${n.title}"? No se puede recuperar.`)) return
    setError(null)
    try {
      await panelBorrarNota(n.id)
      setNotas((prev) => (prev ?? []).filter((x) => x.id !== n.id))
    } catch (e) {
      setError(mensajeDe(e, 'No se pudo borrar'))
    }
  }

  const nueva = (
    <button type="button" data-ayuda="turismo-nueva-nota" onClick={() => abrir('nueva')} style={primario}>
      <Plus size={17} aria-hidden="true" /> Escribir una nota
    </button>
  )

  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: '8px 4px 40px', color: 'var(--color-text)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Blog</h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-muted)' }}>Cada nota es otra página que se puede encontrar en Google.</p>
        </div>
        {notas.length > 0 && nueva}
      </div>

      {error && <p role="alert" style={{ ...avisoDeError, marginBottom: 16 }}>{error}</p>}

      {notas.length === 0 ? (
        <div style={{ ...tarjeta, border: '1px dashed var(--color-border-strong)', padding: '48px 24px', textAlign: 'center' }}>
          <Newspaper size={32} aria-hidden="true" style={{ color: 'var(--color-muted)' }} />
          <p style={{ margin: '10px 0 0', fontWeight: 700, fontSize: 16 }}>Contá lo que siempre te preguntan</p>
          <p style={{ margin: '6px auto 18px', maxWidth: 420, fontSize: 14, lineHeight: 1.5, color: 'var(--color-muted)' }}>
            Cómo llegar, qué llevar, cuánto se tarda. Si no sabés por dónde empezar, Orbi te hace el borrador.
          </p>
          {nueva}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
          {notas.map((n) => (
            <li key={n.id} style={{ ...tarjeta, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 16px', padding: 14 }}>
              {n.imageUrl && <img src={n.imageUrl} alt="" loading="lazy" style={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 10, flexShrink: 0 }} />}
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: 16.5, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{n.title}</strong>
                <span style={{ display: 'block', marginTop: 3, fontSize: 14, color: 'var(--color-muted)' }}>
                  {n.status === 'PUBLISHED' && n.publishedAt ? `Publicada el ${fechaDeNota(n.publishedAt)}` : 'Borrador, no se ve en tu página'}
                </span>
                {slug && n.status === 'PUBLISHED' && <EnlacePagina slug={slug} ruta={`${RUTA_BLOG}/${n.slug}`} />}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" onClick={() => abrir(n)} style={secundario}><Pencil size={15} aria-hidden="true" /> Editar</button>
                <button type="button" onClick={() => borrar(n)} aria-label={`Borrar ${n.title}`} style={{ ...secundario, width: 44, padding: 0 }}><Trash2 size={16} aria-hidden="true" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface EditorProps {
  nota: ApiNota | null
  destinos: Destino[]
  onVolver: () => void
  onGuardada: (n: ApiNota) => void
}

function Editor({ nota, destinos, onVolver, onGuardada }: EditorProps) {
  const [inicial] = useState(() => (nota ? datosDe(nota) : NOTA_VACIA))
  const [v, setV] = useState<ApiNotaDatos>(inicial)
  const [tema, setTema] = useState('')
  const [ocupado, setOcupado] = useState<'guardar' | 'borrador' | 'foto' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const titulo = useRef<HTMLInputElement>(null)

  const cambiar = (x: Partial<ApiNotaDatos>) => setV((prev) => ({ ...prev, ...x }))
  const cambiarParte = (i: number, x: Partial<ApiNotaDatos['sections'][number]>) =>
    setV((prev) => ({ ...prev, sections: prev.sections.map((s, j) => (j === i ? { ...s, ...x } : s)) }))

  const publicada = v.status === 'PUBLISHED'
  const faltan = datosFaltantes(v)
  const escrito = !!(v.title.trim() || v.excerpt.trim() || v.sections.some((s) => s.titulo.trim() || s.texto.trim()))
  const conCambios = JSON.stringify(v) !== JSON.stringify(inicial)
  const destino = destinos.find((d) => d.id === v.productId)

  // Cerrar la pestaña con algo escrito también avisa.
  useEffect(() => {
    if (!conCambios) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [conCambios])

  const volver = () => { if (!conCambios || window.confirm('¿Salir sin guardar? Se pierde lo que escribiste.')) onVolver() }

  const pedirBorrador = async () => {
    if (tema.trim().length < 5) return setError('Contanos de qué querés que trate la nota.')
    if (escrito && !window.confirm('El borrador reemplaza lo que ya escribiste. ¿Seguimos?')) return
    setOcupado('borrador')
    setError(null)
    try {
      const b = await panelBorradorNota({ tema: tema.trim(), ...(v.productId ? { productId: v.productId } : {}) })
      setV((prev) => ({ ...prev, title: b.title, excerpt: b.excerpt, sections: b.sections, imageUrl: prev.imageUrl ?? destino?.foto ?? null }))
      titulo.current?.focus()
    } catch (e) {
      setError(mensajeDe(e, 'Orbi no pudo escribir la nota. Probá de nuevo.'))
    } finally {
      setOcupado(null)
    }
  }

  const subirFoto = async (file: File) => {
    setOcupado('foto')
    setError(null)
    try {
      const { url } = await panelUploadStorefrontImage(file, file.name)
      cambiar({ imageUrl: url })
    } catch (e) {
      setError(mensajeDe(e, 'No se pudo subir la foto'))
    } finally {
      setOcupado(null)
    }
  }

  const guardar = async (status: ApiNotaDatos['status']) => {
    if (v.title.trim().length < 3) {
      setError('Escribí el título de la nota.')
      return titulo.current?.focus()
    }
    if (status === 'PUBLISHED' && faltan.length > 0) return setError(`Antes de publicar, completá o borrá lo que quedó marcado: ${faltan.join(', ')}.`)
    if (status === 'PUBLISHED' && !v.sections.some((s) => s.texto.trim())) return setError('Escribí el texto antes de publicar la nota.')
    setOcupado('guardar')
    setError(null)
    try {
      const datos = { ...v, status }
      onGuardada(nota ? await panelEditarNota(nota.id, datos) : await panelCrearNota(datos))
    } catch (e) {
      setError(mensajeDe(e, 'No se pudo guardar'))
      setOcupado(null)
    }
  }

  const ideas = destinos.slice(0, 2).flatMap((d) => [`Qué llevar y qué saber antes de ir a ${d.nombre}`, `Cómo llegar a ${d.nombre}`]).slice(0, 3)

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '8px 4px 40px', color: 'var(--color-text)' }}>
      <button type="button" onClick={volver} disabled={ocupado === 'guardar'} style={{ ...secundario, border: 'none', background: 'none', padding: 0 }}>
        <ArrowLeft size={17} aria-hidden="true" /> Volver al blog
      </button>
      <h1 style={{ margin: '6px 0 20px', fontSize: 24, fontWeight: 800 }}>{nota ? 'Editar nota' : 'Nueva nota'}</h1>

      <div style={{ display: 'grid', gap: 20 }}>
        {destinos.length > 0 && (
          <label style={etiqueta}>
            ¿Habla de un destino tuyo? (opcional)
            <select value={v.productId ?? ''} onChange={(e) => cambiar({ productId: e.target.value || null })} style={campo}>
              <option value="">No, es general</option>
              {/* Un destino que ya no está publicado se conserva hasta que elijan otro. */}
              {v.productId && !destino && <option value={v.productId}>Un destino que hoy no está publicado</option>}
              {destinos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </label>
        )}

        {!publicada && (
          <div style={{ ...tarjeta, padding: 16, display: 'grid', gap: 12 }}>
            <label style={etiqueta}>
              Pedile el borrador a Orbi
              <input value={tema} maxLength={300} onChange={(e) => setTema(e.target.value)} placeholder="Qué llevar para un día en las Cataratas" disabled={ocupado !== null} style={campo} />
            </label>
            {!tema && ideas.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {ideas.map((i) => <button key={i} type="button" onClick={() => setTema(i)} style={{ ...secundario, fontWeight: 500, textAlign: 'left' }}>{i}</button>)}
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 14px' }}>
              <button type="button" onClick={pedirBorrador} disabled={ocupado !== null} style={{ ...secundario, opacity: ocupado ? 0.6 : 1 }}>Escribir el borrador</button>
              <span style={{ flex: '1 1 240px', fontSize: 14, lineHeight: 1.45, color: 'var(--color-muted)' }}>Tarda hasta medio minuto. Leelo entero antes de publicar: puede decir algo que vos no hacés.</span>
            </div>
          </div>
        )}

        {ocupado === 'borrador' ? <Cargando forma="pagina" texto="Orbi está escribiendo la nota" /> : (
          <>
            {faltan.length > 0 && (
              <div role="status" style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--color-warning-bg)', color: 'var(--chip-warning-fg)', fontSize: 14, lineHeight: 1.5 }}>
                <strong>Orbi no sabe esto y lo dejó marcado en el texto:</strong> {faltan.join(', ')}. Escribí el dato o borrá esa parte.
              </div>
            )}

            <label style={etiqueta}>
              Título
              <input ref={titulo} value={v.title} maxLength={120} onChange={(e) => cambiar({ title: e.target.value })} placeholder="Cómo ir del aeropuerto al centro" style={campo} />
            </label>
            <label style={etiqueta}>
              De qué trata, en una frase
              <textarea rows={2} maxLength={300} value={v.excerpt} onChange={(e) => cambiar({ excerpt: e.target.value })} style={{ ...campo, resize: 'vertical' }} />
              <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--color-muted)' }}>Es lo que suele verse en Google debajo del título.</span>
            </label>

            <div>
              <span style={{ display: 'block', marginBottom: 6, fontSize: 14, fontWeight: 600 }}>Foto (opcional)</span>
              <div style={{ position: 'relative', maxWidth: 320 }}>
                <label className="blog-foto" style={{ display: 'grid', placeItems: 'center', aspectRatio: '3 / 2', borderRadius: 12, overflow: 'hidden', cursor: 'pointer', background: 'var(--color-surface-alt)', border: v.imageUrl ? '1px solid var(--color-border)' : '1.5px dashed var(--color-border-strong)', fontSize: 14, fontWeight: 600 }}>
                  <style>{`.blog-foto:focus-within { outline: 3px solid var(--color-primary); outline-offset: 2px; }`}</style>
                  {ocupado === 'foto' ? <Cargando texto="Subiendo" />
                    : v.imageUrl ? <img src={v.imageUrl} alt="Foto de la nota. Tocá para cambiarla" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><Upload size={16} aria-hidden="true" /> Subir foto</span>}
                  <input
                    type="file" accept="image/*" aria-label="Foto de la nota" disabled={ocupado !== null}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void subirFoto(f); e.target.value = '' }}
                    style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
                  />
                </label>
                {v.imageUrl && ocupado !== 'foto' && (
                  <button type="button" aria-label="Quitar la foto" onClick={() => cambiar({ imageUrl: null })} style={{ position: 'absolute', top: 2, right: 2, width: 44, height: 44, borderRadius: 999, border: 'none', background: 'rgba(0,0,0,0.68)', color: '#FFFFFF', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
                    <X size={17} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {v.sections.map((s, i) => (
              <fieldset key={i} style={{ margin: 0, padding: 0, border: 'none', display: 'grid', gap: 10 }}>
                <legend style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>Parte {i + 1}</legend>
                {/* La primera entra derecho al tema: no necesita subtítulo. */}
                {(i > 0 || s.titulo) && (
                  <label style={etiqueta}>
                    Subtítulo
                    <input value={s.titulo} maxLength={120} onChange={(e) => cambiarParte(i, { titulo: e.target.value })} style={campo} />
                  </label>
                )}
                <label style={etiqueta}>
                  {i === 0 ? 'Texto' : 'Texto de esta parte'}
                  <textarea rows={Math.min(16, Math.max(5, Math.ceil(s.texto.length / 75) + 1))} maxLength={4000} value={s.texto} onChange={(e) => cambiarParte(i, { texto: e.target.value })} style={{ ...campo, resize: 'vertical' }} />
                </label>
                {v.sections.length > 1 && (
                  <button type="button" onClick={() => cambiar({ sections: v.sections.filter((_, j) => j !== i) })} style={{ ...secundario, justifySelf: 'start' }}>
                    <Trash2 size={15} aria-hidden="true" /> Quitar esta parte
                  </button>
                )}
              </fieldset>
            ))}
            {v.sections.length < MAX_PARTES && (
              <button type="button" onClick={() => cambiar({ sections: [...v.sections, { titulo: '', texto: '' }] })} style={{ ...secundario, justifySelf: 'start' }}>
                <Plus size={16} aria-hidden="true" /> Agregar otra parte
              </button>
            )}
          </>
        )}

        {error && <p role="alert" style={avisoDeError}>{error}</p>}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, paddingTop: 4 }}>
          <button type="button" onClick={() => guardar('PUBLISHED')} disabled={ocupado !== null} style={{ ...primario, opacity: ocupado ? 0.6 : 1 }}>
            {ocupado === 'guardar' ? 'Guardando' : publicada ? 'Guardar cambios' : 'Publicar'}
          </button>
          <button type="button" onClick={() => guardar('DRAFT')} disabled={ocupado !== null} style={{ ...secundario, opacity: ocupado ? 0.6 : 1 }}>
            {publicada ? 'Ocultar de mi página' : 'Guardar borrador'}
          </button>
        </div>
      </div>
    </div>
  )
}
