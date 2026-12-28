import { Fragment, useState } from 'react'
import { Check, ChevronDown, MessageSquare, X } from 'lucide-react'
import { platformApi, type VideoComentario, type VideoDeCola, type VideoEstado, type VideoTipo } from '@/lib/platform/api'
import type { ToastVariant } from '@/design-system/components/Toast'
import { useFetch, Chip, Loader, ErrorBox, Empty, ConfirmModal, ModalShell, Solapas, dateTime, btnGhost, btnGhostSm, btnPrimary, inputStyle } from './ui'
import { URL_CONECTOR } from './ConectarClaude'
import { ListaDeTutoriales } from './ListaDeTutoriales'

// Marketing → Videos: la cola de videos que genera el equipo con su propio Claude (en su computadora, con el conector de
// Órbita). Hay dos pestañas que no se mezclan: Marketing (se usa afuera) y Tutoriales (internos, con la lista de lo que falta).
// Los tutoriales no esperan aprobación ni mandan correo: van por YouTube (el link lo carga Claude por el conector) y, si alguno
// se sube a la cola, entra aprobado. La aprobación es solo de marketing. Por eso la pestaña Tutoriales muestra solo la lista
// (con el progreso y cada video), sin la cola.
//
// Cualquiera del equipo puede COMENTAR cualquier video en todas sus fases y pedir que se MEJORE: «Mejorar con Claude» abre Claude
// con ese video (si la persona tiene el conector; si no, le explica cómo conectarlo) y Claude lee el video y sus comentarios por
// el conector. Aprobar, rechazar y desaprobar lo ofrece el servidor solo a quien corresponde (puedeAprobar / puedeRechazar /
// puedeDesaprobar): la pantalla no sabe ni muestra quién aprobó. Rechazar (un pendiente) y desaprobar (un aprobado) no borran:
// el video queda en «Rechazados». Una vez aprobado un video de marketing se descarga o se pasa como BORRADOR a TikTok o Instagram.
// Nada se publica solo. Qué hace cada llamada: apps/api/src/marketing/videos/.

type Aviso = { variant: ToastVariant; title: string; description?: string }
type Filtro = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'TODOS'

const FILTROS: { id: Filtro; texto: string }[] = [
  { id: 'PENDIENTE', texto: 'Para aprobar' },
  { id: 'APROBADO', texto: 'Aprobados' },
  { id: 'RECHAZADO', texto: 'Rechazados' },
  { id: 'TODOS', texto: 'Todos' },
]
const ESTADO: Record<VideoEstado, { texto: string; tono: 'amber' | 'green' | 'gray' | 'red' }> = {
  PENDIENTE: { texto: 'Para aprobar', tono: 'amber' },
  APROBADO: { texto: 'Aprobado', tono: 'green' },
  PUBLICADO: { texto: 'Pasado a borrador', tono: 'gray' },
  RECHAZADO: { texto: 'Rechazado', tono: 'red' },
}
/** En qué pestaña de estado cae cada video: lo pasado a borrador sigue estando aprobado. */
const FILTRO_DE: Record<VideoEstado, Filtro> = { PENDIENTE: 'PENDIENTE', APROBADO: 'APROBADO', PUBLICADO: 'APROBADO', RECHAZADO: 'RECHAZADO' }
const QUITAR = {
  rechazar: { titulo: 'Rechazar el video', cuerpo: 'pasa a «Rechazados», con su archivo y sus comentarios.', boton: 'Rechazar', listo: 'Video rechazado' },
  desaprobar: { titulo: 'Desaprobar el video', cuerpo: 'deja de estar aprobado y pasa a «Rechazados», con su archivo y sus comentarios. Lo que ya se pasó a TikTok o Instagram no se toca.', boton: 'Desaprobar', listo: 'Video desaprobado' },
} as const
const FORMATO = { REEL_9_16: 'Vertical 9:16', CUADRADO: 'Cuadrado', HORIZONTAL_16_9: 'Horizontal 16:9' } as const
const DESTINO = { tiktok: 'TikTok', instagram: 'Instagram' } as const

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
const diasPara = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : null)

/** Lo que se le pide a Claude para mejorar un video: él lee el video y los comentarios por el conector (videos_obtener). */
export function instruccionDeMejora(v: Pick<VideoDeCola, 'id' | 'titulo' | 'tipo'>): string {
  return [
    `Mejorá el video «${v.titulo}» (id ${v.id}) de la cola de Órbita, con el conector de Órbita.`,
    '1. Leelo con videos_obtener: el guion, el texto sugerido, los controles y los comentarios del equipo.',
    '2. Armá una versión mejorada que atienda esos comentarios y conserve lo que funciona. Si algo no queda claro, preguntame antes de producir.',
    `3. Si podés producir el video (Claude Code en la computadora; si no tenés las herramientas de videos, bajalas como indican las instrucciones del conector), producilo con la skill ${v.tipo === 'TUTORIAL' ? 'videos-multiagente' : 'videos-cola'}, subilo con videos_pedir_subida (tipo ${v.tipo}) y registralo con videos_registrar indicando mejora_de ${v.id}; el original no se toca. Si estás en el chat web y no podés renderizar, no inventes: escribí el guion y el texto sugerido mejorados y decime que los pegue en Claude Code, con el conector de Órbita.`,
    '4. Si registraste un video nuevo, llamá a videos_avisar al terminar. No publiques nada: lo revisa el equipo.',
  ].join('\n')
}

export function PanelVideos({ puedeEditar, setAviso }: { puedeEditar: boolean; setAviso: (a: Aviso) => void }) {
  const [tipo, setTipo] = useState<VideoTipo>('MARKETING')
  const [tick, setTick] = useState(0)
  const { data, loading, error } = useFetch(() => platformApi.videosCola(), [tick])
  const [filtro, setFiltro] = useState<Filtro>('PENDIENTE')
  const [quitando, setQuitando] = useState<{ v: VideoDeCola; accion: keyof typeof QUITAR } | null>(null)
  const [sinClaude, setSinClaude] = useState<VideoDeCola | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)

  const recargar = () => setTick((n) => n + 1)
  // Todas las acciones siguen el mismo camino: marcar ocupado, avisar el resultado y recargar la cola.
  const accion = async (clave: string, hacer: () => Promise<unknown>, exito: Aviso | ((r: unknown) => Aviso)) => {
    setOcupado(clave)
    try {
      const r = await hacer()
      setAviso(typeof exito === 'function' ? exito(r) : exito)
      recargar()
    } catch (e) {
      setAviso({ variant: 'error', title: 'No se pudo completar', description: e instanceof Error ? e.message : undefined })
    } finally {
      setOcupado(null)
    }
  }

  const delTipo = (data ?? []).filter((v) => v.tipo === tipo)
  const visibles = delTipo.filter((v) => filtro === 'TODOS' || FILTRO_DE[v.estado] === filtro)
  const pendientes = delTipo.filter((v) => v.estado === 'PENDIENTE').length
  const tituloDe = (id: string | null) => (id ? (data ?? []).find((v) => v.id === id)?.titulo ?? null : null)

  const descargar = async (v: VideoDeCola) => {
    setOcupado(`d-${v.id}`)
    try {
      const { url } = await platformApi.videoDescarga(v.id)
      window.location.href = url
    } catch (e) {
      setAviso({ variant: 'error', title: 'No se pudo preparar la descarga', description: e instanceof Error ? e.message : undefined })
    } finally {
      setOcupado(null)
    }
  }

  // «Mejorar con Claude»: si la persona ya conectó Claude a Órbita, se abre Claude con el video; si no, se le explica cómo conectarlo.
  const mejorar = async (v: VideoDeCola) => {
    setOcupado(`m-${v.id}`)
    try {
      const { conectado } = await platformApi.mcpEstado()
      if (conectado) window.open(`https://claude.ai/new?q=${encodeURIComponent(instruccionDeMejora(v))}`, '_blank', 'noopener')
      else setSinClaude(v)
    } catch {
      setSinClaude(v) // sin poder saberlo, lo seguro es mostrar las dos salidas
    } finally {
      setOcupado(null)
    }
  }

  return (
    <>
      <div className="sa-columna">
        <div className="sa-herramientas mk-linea">
          <div role="tablist" aria-label="Tipo de video" className="sa-segmentos">
            {([['MARKETING', 'Marketing'], ['TUTORIAL', 'Tutoriales']] as const).map(([id, texto]) => {
              const n = (data ?? []).filter((v) => v.tipo === id && v.estado === 'PENDIENTE').length
              return (
                <button key={id} type="button" role="tab" aria-selected={tipo === id} onClick={() => { setTipo(id); setFiltro('PENDIENTE') }}>
                  {texto}{n > 0 ? ` · ${n}` : ''}
                </button>
              )
            })}
          </div>
          {tipo === 'MARKETING' && <button type="button" onClick={recargar} className="ds-hover sa-empuja" style={btnGhost}>Actualizar</button>}
        </div>

        {tipo === 'TUTORIAL' && <ListaDeTutoriales puedeEditar={puedeEditar} setAviso={setAviso} />}

        {tipo === 'MARKETING' && (
          <>
            <Solapas
              etiqueta="Estado de los videos"
              valor={filtro}
              onCambiar={setFiltro}
              opciones={FILTROS.map((f) => ({ id: f.id, texto: f.texto, ...(f.id === 'PENDIENTE' && pendientes > 0 ? { cuenta: pendientes, aviso: 'para aprobar' } : {}) }))}
            />
            {loading ? <Loader /> : error || !data ? (
              <ErrorBox msg="No se pudo leer la cola de videos." action={<button type="button" onClick={recargar} style={btnGhostSm}>Reintentar</button>} />
            ) : visibles.length === 0 ? (
              <Empty text={filtro === 'PENDIENTE'
                ? `No hay videos para aprobar. Pedile a tu Claude, con el conector de Órbita, algo como «generame 3 videos» y aparecen acá.`
                : filtro === 'RECHAZADO' ? 'No hay videos rechazados.' : 'Todavía no hay videos en esta lista.'} />
            ) : (
              <div className="mk-videos">
                {visibles.map((v) => (
                  <TarjetaDeVideo
                    key={v.id} v={v} puedeEditar={puedeEditar} ocupado={ocupado} tituloOriginal={tituloDe(v.mejoraDeId)} setAviso={setAviso} onCambio={recargar}
                    onAprobar={() => accion(`a-${v.id}`, () => platformApi.videoAprobar(v.id), (r) => ((r as VideoDeCola).estado === 'PENDIENTE' ? { variant: 'success', title: 'Tu aprobación quedó registrada' } : { variant: 'success', title: 'Video aprobado' }))}
                    onRechazar={() => setQuitando({ v, accion: 'rechazar' })}
                    onDesaprobar={() => setQuitando({ v, accion: 'desaprobar' })}
                    onDescargar={() => descargar(v)}
                    onMejorar={() => mejorar(v)}
                    onTiktok={() => accion(`t-${v.id}`, () => platformApi.videoATiktok(v.id), { variant: 'success', title: 'Enviado a los borradores de TikTok', description: 'Abrí TikTok para terminarlo y publicarlo.' })}
                    onInstagram={() => accion(`i-${v.id}`, () => platformApi.videoAInstagram(v.id), { variant: 'success', title: 'Guardado como borrador en Instagram', description: 'Lo publicás o programás desde Instagram → Publicaciones.' })}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {quitando && (
        <ConfirmModal
          title={QUITAR[quitando.accion].titulo}
          body={`«${quitando.v.titulo}» ${QUITAR[quitando.accion].cuerpo}`}
          confirmLabel={QUITAR[quitando.accion].boton}
          onCancel={() => setQuitando(null)}
          onConfirm={async () => {
            await (quitando.accion === 'rechazar' ? platformApi.videoRechazar(quitando.v.id) : platformApi.videoDesaprobar(quitando.v.id))
            setAviso({ variant: 'success', title: QUITAR[quitando.accion].listo, description: 'Lo encontrás en «Rechazados».' })
            setQuitando(null)
            recargar()
          }}
        />
      )}

      {sinClaude && <ConectarParaMejorar v={sinClaude} setAviso={setAviso} onCerrar={() => setSinClaude(null)} />}
    </>
  )
}

// Para mejorar un video hace falta tener Claude conectado a Órbita: así Claude entiende cuál es el video y qué se opinó de él.
function ConectarParaMejorar({ v, setAviso, onCerrar }: { v: VideoDeCola; setAviso: (a: Aviso) => void; onCerrar: () => void }) {
  const copiar = async (texto: string, que: string) => {
    try {
      await navigator.clipboard.writeText(texto)
      setAviso({ variant: 'success', title: `${que} copiado` })
    } catch {
      setAviso({ variant: 'error', title: 'No se pudo copiar', description: 'Seleccionalo y copialo a mano.' })
    }
  }
  const abrir = () => window.open(`https://claude.ai/new?q=${encodeURIComponent(instruccionDeMejora(v))}`, '_blank', 'noopener')
  return (
    <ModalShell title="Primero conectá Claude a Órbita" onClose={onCerrar}>
      <div className="sa-formulario">
        <p className="sa-parrafo">
          Para mejorar «{v.titulo}», Claude tiene que poder leer el video y los comentarios del equipo, y eso lo hace por el conector de Órbita.
          Se conecta una sola vez por persona y sirve para todo Marketing.
        </p>
        <div>
          <p className="sa-parrafo">En Claude: Configuración → Conectores → «Agregar conector personalizado» (llamalo «Órbita») con esta dirección:</p>
          <div className="mk-direccion">
            <code>{URL_CONECTOR}</code>
            <button type="button" onClick={() => copiar(URL_CONECTOR, 'La dirección')} className="ds-hover" style={btnGhostSm}>Copiar</button>
          </div>
        </div>
        <p className="sa-parrafo">Claude te va a mandar a una pantalla del panel para que lo autorices. Después volvé y tocá «Mejorar con Claude» otra vez.</p>
        <p className="sa-nota">En el chat de Claude puede leer el video y proponer el guion mejorado; para <b>producir</b> el video nuevo hace falta Claude Code en tu computadora con este mismo conector (Claude baja solo las herramientas de videos la primera vez).</p>
        <div className="sa-acciones">
          <button type="button" onClick={() => copiar(instruccionDeMejora(v), 'La instrucción')} className="ds-hover" style={btnGhost}>Copiar la instrucción</button>
          <button type="button" onClick={abrir} className="ds-hover" style={btnGhost}>Abrir Claude igual</button>
          <button type="button" onClick={onCerrar} style={btnPrimary}>Listo</button>
        </div>
      </div>
    </ModalShell>
  )
}

function TarjetaDeVideo({ v, puedeEditar, ocupado, tituloOriginal, setAviso, onCambio, onAprobar, onRechazar, onDesaprobar, onDescargar, onMejorar, onTiktok, onInstagram }: {
  v: VideoDeCola; puedeEditar: boolean; ocupado: string | null; tituloOriginal: string | null; setAviso: (a: Aviso) => void; onCambio: () => void
  onAprobar: () => void; onRechazar: () => void; onDesaprobar: () => void; onDescargar: () => void; onMejorar: () => void; onTiktok: () => void; onInstagram: () => void
}) {
  // Un video propio que está pendiente y que esta persona NO puede aprobar es de alguien que no es socio (por ejemplo, marketing):
  // lo tiene que aprobar la dirección. (Los socios sí pueden aprobar el suyo.) No se dice quién ni cuántos: solo que lo aprueba la dirección.
  const esperaDireccion = v.estado === 'PENDIENTE' && !!v.esTuyo && !v.puedeAprobar && !v.yaAprobaste
  const e = esperaDireccion ? { texto: 'Esperando a la dirección', tono: 'amber' as const } : ESTADO[v.estado]
  const vence = v.estado === 'PENDIENTE' ? diasPara(v.expiraAt) : null
  const fallas = v.controles.filter((c) => !c.ok)
  const aprobado = v.estado === 'APROBADO' || v.estado === 'PUBLICADO'
  // Aprobar se distingue sin ser el botón azul de la pantalla: hay uno por video.
  const boton = (clave: string, texto: string, ocupadoTexto: string, onClick: () => void, peso: 'fuerte' | 'normal' | 'texto' = 'texto') => (
    <button
      type="button" onClick={onClick} disabled={!puedeEditar || ocupado !== null} className={peso === 'texto' ? 'mk-texto' : 'ds-hover'}
      style={peso === 'texto' ? undefined : peso === 'fuerte' ? { ...btnGhostSm, borderColor: 'transparent', background: 'var(--color-primary-bg)', color: 'var(--chip-primary-fg)' } : btnGhostSm}
    >{ocupado === clave ? ocupadoTexto : texto}</button>
  )
  const paraDecidir = [
    v.puedeAprobar && boton(`a-${v.id}`, 'Aprobar', 'Aprobando…', onAprobar, 'fuerte'),
    v.puedeRechazar && boton(`r-${v.id}`, v.esTuyo ? 'Descartar mi video' : 'Rechazar', 'Rechazando…', onRechazar, 'normal'),
    aprobado && v.tipo === 'MARKETING' && boton(`t-${v.id}`, 'Pasar a borrador de TikTok', 'Enviando…', onTiktok, 'normal'),
    aprobado && v.tipo === 'MARKETING' && boton(`i-${v.id}`, 'Pasar a borrador de Instagram', 'Guardando…', onInstagram, 'normal'),
  ].filter(Boolean)

  return (
    <article className="mk-video" data-formato={v.formato}>
      {/* El video se pide de a uno, recién al darle play (preload metadata): una cola larga no baja decenas de archivos. */}
      <video src={v.url} controls preload="metadata" playsInline aria-label={v.titulo} />

      <header>
        <h3>{v.titulo}</h3>
        <span className="sa-varios">
          <Chip text={e.texto} tone={e.tono} dot />
          {v.mejoraDeId && <Chip dot text="Versión mejorada" tone="gray" title={tituloOriginal ? `Mejora de «${tituloOriginal}»` : 'Mejora de otro video de la cola'} />}
        </span>
        <p className="sa-nota">
          {FORMATO[v.formato]}{v.duracionSeg ? ` · ${v.duracionSeg} s` : ''} · {mb(v.bytes)}
          <br />Generado el {dateTime(v.createdAt)}
          {vence !== null && <><br />Se borra solo {vence === 0 ? 'hoy' : `en ${vence} ${vence === 1 ? 'día' : 'días'}`} si nadie lo aprueba</>}
        </p>
      </header>

      <div className="mk-video-mas">
        {v.mejoraDeId && tituloOriginal && <p className="sa-nota">Mejora de «{tituloOriginal}»</p>}

        {v.controles.length > 0 && (
          <p className="mk-controles" aria-label="Controles de calidad">
            {v.controles.map((c, i) => (
              <span key={i} data-mal={c.ok ? undefined : ''} title={c.detalle || undefined}>
                {c.ok ? <Check size={13} strokeWidth={2.4} aria-label="Bien:" /> : <X size={13} strokeWidth={2.4} aria-label="Falló:" />}{c.nombre}
              </span>
            ))}
          </p>
        )}

        {esperaDireccion && (
          <div role="status" className="sa-aviso" data-tono="amber">
            <span><b>Este video lo tiene que aprobar la dirección de Órbita</b> antes de usarse. Mientras tanto el equipo lo puede ver y dejarte comentarios, y cuando esté aprobado va a figurar como «Aprobado».</span>
          </div>
        )}
        {fallas.length > 0 && (
          <div role="status" className="sa-aviso" data-tono="amber">
            <span>Falló: {fallas.map((c) => `${c.nombre}${c.detalle ? ` (${c.detalle})` : ''}`).join(', ')}. Miralo con atención antes de aprobarlo.</span>
          </div>
        )}

        {(v.caption || v.guion) && (
          <div className="mk-plegables">
            {v.caption && <details><summary>Texto sugerido<ChevronDown size={16} aria-hidden="true" /></summary><p>{v.caption}</p></details>}
            {v.guion && <details><summary>Guion<ChevronDown size={16} aria-hidden="true" /></summary><p>{v.guion}</p></details>}
          </div>
        )}

        {v.publicaciones.length > 0 && (
          <p className="sa-nota">{v.publicaciones.map((p) => `Borrador en ${DESTINO[p.destino]} (${dateTime(p.fecha)})`).join(' · ')}</p>
        )}

        {(paraDecidir.length > 0 || v.yaAprobaste) && (
          <div className="sa-varios mk-decidir">
            {v.yaAprobaste && <span className="sa-nota">Tu aprobación quedó registrada</span>}
            {paraDecidir.map((b, i) => <Fragment key={i}>{b}</Fragment>)}
          </div>
        )}
        <div className="mk-video-pie">
          {boton(`m-${v.id}`, 'Mejorar con Claude', 'Abriendo…', onMejorar)}
          {boton(`d-${v.id}`, 'Descargar', 'Preparando…', onDescargar)}
          {v.puedeDesaprobar && boton(`q-${v.id}`, 'Desaprobar', 'Desaprobando…', onDesaprobar)}
          <Comentarios v={v} setAviso={setAviso} onCambio={onCambio} />
        </div>
      </div>
    </article>
  )
}

// Comentarios de cualquiera del equipo, en todas las fases del video. Se cargan al abrir la sección.
function Comentarios({ v, setAviso, onCambio }: { v: VideoDeCola; setAviso: (a: Aviso) => void; onCambio: () => void }) {
  const [abierto, setAbierto] = useState(false)
  const [lista, setLista] = useState<VideoComentario[] | null>(null)
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [cuenta, setCuenta] = useState(v.comentarios)

  const abrir = async () => {
    const siguiente = !abierto
    setAbierto(siguiente)
    if (siguiente && lista === null) {
      try {
        const c = await platformApi.videoComentarios(v.id)
        setLista(c)
        setCuenta(c.length)
      } catch (e) {
        setAviso({ variant: 'error', title: 'No se pudieron leer los comentarios', description: e instanceof Error ? e.message : undefined })
        setAbierto(false)
      }
    }
  }

  const enviar = async () => {
    const t = texto.trim()
    if (!t) return
    setEnviando(true)
    try {
      const c = await platformApi.videoComentar(v.id, t)
      setLista((l) => [...(l ?? []), c])
      setCuenta((n) => n + 1)
      setTexto('')
      onCambio()
    } catch (e) {
      setAviso({ variant: 'error', title: 'No se pudo comentar', description: e instanceof Error ? e.message : undefined })
    } finally {
      setEnviando(false)
    }
  }

  const borrar = async (c: VideoComentario) => {
    try {
      await platformApi.videoBorrarComentario(v.id, c.id)
      setLista((l) => (l ?? []).filter((x) => x.id !== c.id))
      setCuenta((n) => Math.max(0, n - 1))
      onCambio()
    } catch (e) {
      setAviso({ variant: 'error', title: 'No se pudo borrar el comentario', description: e instanceof Error ? e.message : undefined })
    }
  }

  return (
    <>
      <button type="button" onClick={abrir} aria-expanded={abierto} className="mk-texto">
        <MessageSquare size={14} aria-hidden="true" />{abierto ? 'Ocultar comentarios' : `Comentarios${cuenta > 0 ? ` (${cuenta})` : ''}`}
      </button>
      {abierto && (
        <div className="mk-opiniones">
          {lista === null ? <Loader /> : lista.length === 0 ? (
            <p className="sa-nota">Todavía nadie opinó. Podés dejar tu opinión o una idea para mejorarlo.</p>
          ) : lista.map((c) => (
            <div key={c.id} className="mk-opinion">
              <div>
                <b>{c.autor}</b> <span className="sa-hora">{dateTime(c.fecha)}</span>
                {c.esTuyo && <button type="button" onClick={() => borrar(c)} aria-label="Borrar mi comentario" className="mk-texto">Borrar</button>}
              </div>
              <p>{c.texto}</p>
            </div>
          ))}
          <textarea
            value={texto} onChange={(ev) => setTexto(ev.target.value)} maxLength={1000} aria-label="Tu comentario"
            placeholder="Tu opinión o qué mejorarías (por ejemplo: «el gancho es lento», «falta el logo al final»)"
            className="ds-field"
            style={{ ...inputStyle, height: 'auto', minHeight: 76, padding: '10px 12px', lineHeight: 1.5, resize: 'vertical', width: '100%' }}
          />
          <div className="sa-acciones">
            <button type="button" onClick={enviar} disabled={enviando || !texto.trim()} className="ds-hover" style={btnGhostSm}>
              {enviando ? 'Enviando…' : 'Comentar'}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
