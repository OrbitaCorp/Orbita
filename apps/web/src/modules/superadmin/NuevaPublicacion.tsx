import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { platformApi } from '@/lib/platform/api'
import type { InstagramArchivoSubido, InstagramPublicacion } from '@/lib/api'
import { Field, ModalShell, btnGhost, btnPrimary, inputStyle } from './ui'
import { motivoDe } from './contenidoUi'

// Subir una publicación a la cuenta de Instagram de la empresa: fotos y/o videos (de 1 a 10, varios forman un
// carrusel), el texto y si sale ahora o a una hora. Usa los mismos servicios que Difusión en el panel de un negocio
// (publicaciones y medios), ya atados al negocio de la empresa. Es de superadmin: sale con el nombre de la empresa y
// queda a la vista de los seguidores. Un video tarda en procesarse en Instagram: la pantalla consulta cada pocos
// segundos hasta que queda publicado o falla.

const MAX_ELEMENTOS = 10
const MAX_TEXTO = 2200
const CADA_MS = 3_000
const INTENTOS = 60 // ~3 minutos
const ANTICIPACION_MIN_MS = 5 * 60_000

type Archivo = InstagramArchivoSubido & { nombre: string }

// Valor para <input type="datetime-local"> (hora local, sin segundos).
const aInputLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

export function NuevaPublicacion({ onClose, onListo }: { onClose: () => void; onListo: (mensaje: string) => void }) {
  const [archivos, setArchivos] = useState<Archivo[]>([])
  const [subiendo, setSubiendo] = useState<string | null>(null)
  const [progreso, setProgreso] = useState(0)
  const [texto, setTexto] = useState('')
  const [formato, setFormato] = useState<'cuadrado' | 'vertical'>('vertical')
  const [modo, setModo] = useState<'ahora' | 'programar'>('ahora')
  const [cuando, setCuando] = useState(() => aInputLocal(new Date(Date.now() + 60 * 60_000)))
  const [enviando, setEnviando] = useState(false)
  const [estado, setEstado] = useState('')
  const [error, setError] = useState('')
  const entrada = useRef<HTMLInputElement>(null)

  const hayFotos = archivos.some((a) => a.tipo === 'image')
  const ocupado = enviando || !!subiendo

  async function elegir(lista: FileList | null) {
    if (!lista || lista.length === 0) return
    setError('')
    const libres = MAX_ELEMENTOS - archivos.length
    const elegidos = Array.from(lista).slice(0, libres)
    if (lista.length > libres) setError(`Una publicación lleva hasta ${MAX_ELEMENTOS} elementos: se sumaron los primeros ${libres}.`)
    for (const f of elegidos) {
      const esVideo = f.type.startsWith('video/') || /\.(mp4|mov)$/i.test(f.name)
      setSubiendo(f.name)
      setProgreso(0)
      try {
        const subido = esVideo ? await platformApi.igSubirVideo(f, setProgreso) : await platformApi.igSubirFoto(f)
        setArchivos((a) => [...a, { ...subido, nombre: f.name }])
      } catch (e) {
        setError(motivoDe(e, `No se pudo subir ${f.name}.`))
        break
      }
    }
    setSubiendo(null)
    if (entrada.current) entrada.current.value = ''
  }

  async function esperarPublicada(p: InstagramPublicacion): Promise<InstagramPublicacion> {
    let actual = p
    for (let i = 0; i < INTENTOS && (actual.estado === 'PROCESSING' || actual.estado === 'PUBLISHING'); i++) {
      setEstado('Instagram está procesando el archivo…')
      await new Promise((r) => setTimeout(r, CADA_MS))
      actual = await platformApi.igContinuarPublicacion(actual.id)
    }
    return actual
  }

  async function enviar() {
    setError('')
    if (archivos.length === 0) return setError('Sumá al menos una foto o un video.')
    if (texto.length > MAX_TEXTO) return setError(`El texto pasa los ${MAX_TEXTO} caracteres que permite Instagram.`)
    let fecha: Date | null = null
    if (modo === 'programar') {
      fecha = new Date(cuando)
      if (Number.isNaN(fecha.getTime()) || fecha.getTime() < Date.now() + ANTICIPACION_MIN_MS) return setError('Elegí una hora que falte al menos 5 minutos.')
    }
    const input = { caption: texto.trim(), formato, items: archivos.map((a) => ({ origen: 'subida' as const, ref: a.ref, tipo: a.tipo })) }
    setEnviando(true)
    try {
      if (fecha) {
        await platformApi.igProgramar({ ...input, programarPara: fecha.toISOString() })
        return onListo(`Publicación programada para el ${fecha.toLocaleString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`)
      }
      setEstado('Publicando…')
      const final = await esperarPublicada(await platformApi.igPublicar(input))
      if (final.estado === 'PUBLISHED') return onListo('Publicación subida a Instagram')
      if (final.estado === 'FAILED') throw new Error(final.error ?? 'Instagram no pudo publicarla.')
      // Sigue procesándose pasados los 3 minutos: queda en la lista y se completa sola.
      return onListo('Instagram todavía la está procesando: va a aparecer en la cuenta en unos minutos')
    } catch (e) {
      setError(motivoDe(e, e instanceof Error && e.message ? e.message : 'No se pudo publicar. Probá de nuevo.'))
      setEnviando(false)
      setEstado('')
    }
  }

  return (
    <ModalShell title="Nueva publicación" onClose={() => { if (!ocupado) onClose() }} cerrarAlClickAfuera={false} ancho={780}>
      <div className="sa-formulario mk-nueva-pub">
        <div className="mk-nueva-fotos">
        <Field label={`Fotos y videos (${archivos.length}/${MAX_ELEMENTOS})`} hint="Más de uno forma un carrusel. Los videos se publican como reel.">
          <div className="mk-adjuntos" data-formato={formato}>
            {archivos.map((a, i) => (
              <div key={a.ref} data-video={a.tipo === 'image' ? undefined : ''}>
                {a.tipo === 'image'
                  ? <img src={a.url} alt={a.nombre} />
                  : <video src={a.url} muted preload="metadata" />}
                <button type="button" aria-label={`Quitar ${a.nombre}`} disabled={ocupado} onClick={() => setArchivos((x) => x.filter((_, j) => j !== i))}><X size={14} strokeWidth={2.4} /></button>
              </div>
            ))}
            {archivos.length < MAX_ELEMENTOS && (
              <button type="button" onClick={() => entrada.current?.click()} disabled={ocupado} className="mk-sumar"><ImagePlus size={20} aria-hidden="true" />Sumar</button>
            )}
          </div>
          <input ref={entrada} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" hidden onChange={(e) => void elegir(e.target.files)} />
          {subiendo && <span className="sa-nota">Subiendo {subiendo}{progreso > 0 && progreso < 100 ? ` · ${progreso}%` : '…'}</span>}
        </Field>

        {hayFotos && (
          <Field label="Formato de las fotos" hint="Instagram recorta las fotos a este lienzo.">
            <select value={formato} onChange={(e) => setFormato(e.target.value as 'cuadrado' | 'vertical')} className="ds-field" style={inputStyle} disabled={ocupado}>
              <option value="vertical">Vertical (4:5)</option>
              <option value="cuadrado">Cuadrado (1:1)</option>
            </select>
          </Field>
        )}
        </div>

        <div className="mk-nueva-texto">
        <Field label="Texto" hint={`${texto.length}/${MAX_TEXTO}`}>
          <textarea
            value={texto} onChange={(e) => setTexto(e.target.value)} disabled={ocupado} rows={5} maxLength={MAX_TEXTO}
            placeholder="Lo que se lee debajo de la foto: el texto y los #hashtags."
            className="ds-field"
            style={{ ...inputStyle, height: 'auto', minHeight: 168, padding: '11px 13px', lineHeight: 1.5, resize: 'vertical', width: '100%' }}
          />
        </Field>

        <Field label="Cuándo sale">
          <div className="sa-segmentos mk-cuando">
            {(['ahora', 'programar'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={modo === m} disabled={ocupado} onClick={() => setModo(m)}>{m === 'ahora' ? 'Publicar ahora' : 'Programar'}</button>
            ))}
          </div>
          {modo === 'programar' && <input type="datetime-local" value={cuando} min={aInputLocal(new Date(Date.now() + ANTICIPACION_MIN_MS))} onChange={(e) => setCuando(e.target.value)} disabled={ocupado} className="ds-field" style={{ ...inputStyle, marginTop: 4 }} />}
        </Field>
        </div>

        <p className="sa-nota">Sale con el nombre de la empresa y los seguidores lo ven. Queda anotado quién lo publicó.</p>

        {estado && <div role="status" className="sa-aviso">{estado}</div>}
        {error && <div role="alert" className="sa-aviso" data-tono="red">{error}</div>}

        <div className="sa-acciones">
          <button type="button" onClick={onClose} disabled={ocupado} className="ds-hover" style={btnGhost}>Cancelar</button>
          <button type="button" onClick={() => void enviar()} disabled={ocupado || archivos.length === 0} style={btnPrimary}>
            {enviando ? (modo === 'programar' ? 'Programando…' : 'Publicando…') : modo === 'programar' ? 'Programar' : 'Publicar'}
          </button>
        </div>
      </div>
    </ModalShell>
  )
}
