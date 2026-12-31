import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { platformApi, type MarketingCanales, type TiktokCreador, type TiktokEstado, type TiktokPublicacion } from '@/lib/platform/api'
import { Clapperboard } from 'lucide-react'
import { Toast, type ToastVariant } from '@/design-system/components/Toast'
import { InstagramBandeja } from './InstagramBandeja'
import { InstagramBotVentas } from './InstagramBotVentas'
import { WhatsappEmpresa } from './WhatsappEmpresa'
import { InstagramComentarios, InstagramEstadisticas, InstagramPublicaciones } from './InstagramContenido'
import { TiktokContenido } from './TiktokContenido'
import { PanelLeads } from './Leads'
import { PanelVideos } from './Videos'
import { ConectarClaude } from './ConectarClaude'
import { Cuenta } from './contenidoUi'
import type { CharlaPedida } from './avisos/datos'
import {
  useFetch, Card, Table, Chip, Loader, ErrorBox, Empty, PageHeader, ConfirmModal, dateTime,
  Field, Foto, Medidor, Segmentos, Solapas, btnGhost, btnGhostSm, btnPrimary, inputStyle,
} from './ui'

// Marketing: los canales de la empresa para llegar a más gente (TikTok, Instagram y WhatsApp).
// Cada canal empieza igual: con qué cuenta se trabaja; abajo, lo que se hace con ella.
//
// TikTok, Instagram y WhatsApp se manejan desde acá: se conecta la cuenta de la empresa (sin pasar por el panel de ningún
// negocio). En WhatsApp, Orbi atiende el número de la empresa y les contesta a los socios (WhatsappEmpresa.tsx).
//
// Publicar en TikTok:
// La pantalla de publicar sigue las reglas de TikTok para la Content Posting API (es lo que revisan
// en la auditoría): se muestra con qué cuenta se publica, la visibilidad se elige a mano (sin valor
// por defecto) entre las que TikTok permite en ese momento, los comentarios, dúos y stitch arrancan
// apagados, el contenido comercial se declara, y antes de publicar se muestra la declaración de
// consentimiento. Qué hace cada llamada: apps/api/src/marketing/tiktok/tiktok.service.ts.

type Aviso = { variant: ToastVariant; title: string; description?: string }

const PRIVACIDAD: Record<string, string> = {
  PUBLIC_TO_EVERYONE: 'Todos',
  MUTUAL_FOLLOW_FRIENDS: 'Amigos (se siguen entre sí)',
  FOLLOWER_OF_CREATOR: 'Seguidores',
  SELF_ONLY: 'Solo yo',
  BORRADOR: 'Borrador',
}
// Azul: se está moviendo solo. Lo que terminó bien no lleva color.
const ESTADO: Record<string, { texto: string; tono: 'green' | 'red' | 'blue' | 'gray' }> = {
  PROCESSING_UPLOAD: { texto: 'Subiendo', tono: 'blue' },
  PROCESSING_DOWNLOAD: { texto: 'Procesando', tono: 'blue' },
  SEND_TO_USER_INBOX: { texto: 'En borradores', tono: 'gray' },
  PUBLISH_COMPLETE: { texto: 'Publicado', tono: 'green' },
  FAILED: { texto: 'Falló', tono: 'red' },
}
const EN_PROCESO = new Set(['PROCESSING_UPLOAD', 'PROCESSING_DOWNLOAD'])
const URL_MUSICA = 'https://www.tiktok.com/legal/page/global/music-usage-confirmation/en'
const URL_MARCA = 'https://www.tiktok.com/legal/page/global/bc-policy/en'

const textarea: React.CSSProperties = { ...inputStyle, height: 'auto', minHeight: 132, padding: '11px 13px', lineHeight: 1.5, resize: 'vertical', width: '100%' }

type Canal = 'tiktok' | 'instagram' | 'whatsapp' | 'leads' | 'videos'
type Tono = 'green' | 'amber' | 'gray'
type Estado = { texto: string; tono: Tono }

// puedeEditarSocios: la lista de socios del WhatsApp de la empresa da acceso a los datos internos (cobros incluidos): solo superadmin.
// puedeEditarLeads: la lista de leads la llevan los socios; quien solo la ve (marketing) no marca, no carga ni borra.
// verWhatsapp: el WhatsApp de la empresa muestra quién escribe; a marketing no se le muestra (la API tampoco se lo da).
export function TabMarketing({ puedePublicar, puedeVerLeads = false, puedeEditarLeads = puedePublicar, verWhatsapp = true, puedeEditarSocios = false }: {
  puedePublicar: boolean; puedeVerLeads?: boolean; puedeEditarLeads?: boolean; verWhatsapp?: boolean; puedeEditarSocios?: boolean
}) {
  const router = useRouter()
  const [tick, setTick] = useState(0)
  const { data: tiktok, loading: cargandoTiktok } = useFetch(() => platformApi.tiktokEstado(), [tick])
  const [tickCanales, setTickCanales] = useState(0)
  const { data: canales } = useFetch(() => platformApi.marketingCanales(), [tickCanales])
  const [canal, setCanal] = useState<Canal>('tiktok')
  const [aviso, setAviso] = useState<Aviso | null>(null)
  // Desconectar una cuenta (pedido desde el detalle del canal): se confirma acá, en un solo lugar.
  const [confirmar, setConfirmar] = useState<'tiktok' | 'instagram' | null>(null)

  // TikTok vuelve a esta pantalla con el resultado de la conexión en la dirección.
  useEffect(() => {
    const r = router.query.tiktok
    if (r === 'conectado') setAviso({ variant: 'success', title: 'Cuenta de TikTok conectada' })
    else if (r === 'error') setAviso({ variant: 'error', title: 'No se pudo conectar TikTok', description: 'Probá de nuevo. Si sigue igual, revisá que la dirección de redirección de la app sea la correcta.' })
    if (r) { setCanal('tiktok'); void router.replace('/superadmin?seccion=marketing', undefined, { shallow: true }) }
  }, [router.query.tiktok]) // eslint-disable-line react-hooks/exhaustive-deps

  // Instagram vuelve igual: el login se inicia desde acá y termina en esta pantalla, sin pasar por el panel de ningún negocio.
  useEffect(() => {
    const r = router.query.ig
    if (r === 'conectado') setAviso({ variant: 'success', title: 'Cuenta de Instagram conectada' })
    else if (r === 'sin-suscripcion') setAviso({ variant: 'error', title: 'Instagram quedó conectada, pero sin recibir mensajes', description: 'No se pudo suscribir la cuenta a los mensajes. Probá "Renovar la conexión".' })
    else if (r === 'error') setAviso({ variant: 'error', title: 'No se pudo conectar Instagram', description: 'Probá de nuevo y asegurate de iniciar sesión con una cuenta profesional de Instagram.' })
    if (r) { setCanal('instagram'); setTickCanales((n) => n + 1); void router.replace('/superadmin?seccion=marketing', undefined, { shallow: true }) }
  }, [router.query.ig]) // eslint-disable-line react-hooks/exhaustive-deps

  // Un aviso del teléfono trae el canal y, si la hay, la charla (?canal=whatsapp&charla=…).
  const [pedida, setPedida] = useState<CharlaPedida | null>(null)
  useEffect(() => {
    const { canal: aCual, charla } = router.query
    if (aCual !== 'whatsapp' && aCual !== 'instagram') return
    // Un aviso viejo de WhatsApp en el teléfono de quien ya no lo ve: se queda donde estaba.
    if (aCual === 'whatsapp' && !verWhatsapp) { void router.replace('/superadmin?seccion=marketing', undefined, { shallow: true }); return }
    setCanal(aCual)
    setPedida(typeof charla === 'string' ? { charla } : null)
    void router.replace('/superadmin?seccion=marketing', undefined, { shallow: true })
  }, [router.query.canal, router.query.charla]) // eslint-disable-line react-hooks/exhaustive-deps

  const ig = canales?.instagram
  const sinLeer = ig?.conectado ? ig.mensajesSinLeer : 0
  // Los videos que esperan revisión, para el número de la sección Videos (se vuelve a mirar al cambiar de sección).
  const { data: cola } = useFetch(() => platformApi.videosCola(), [canal])
  const porRevisar = (cola ?? []).filter((v) => v.estado === 'PENDIENTE').length

  // Canales a la izquierda y herramientas a la derecha. El estado va siempre en palabras (lectores de pantalla): el punto solo lo acompaña.
  const secciones: { id: Canal; texto: string; punto?: 'ok' | 'sin'; cuenta?: number; grupo: 'canales' | 'herramientas' }[] = [
    { id: 'tiktok', texto: 'TikTok', punto: tiktok?.conectado ? 'ok' : 'sin', grupo: 'canales' },
    { id: 'instagram', texto: 'Instagram', punto: ig?.conectado ? 'ok' : 'sin', cuenta: sinLeer, grupo: 'canales' },
    ...(verWhatsapp ? [{ id: 'whatsapp' as const, texto: 'WhatsApp', grupo: 'canales' as const }] : []),
    ...(puedeVerLeads ? [{ id: 'leads' as const, texto: 'Leads', grupo: 'herramientas' as const }] : []),
    { id: 'videos', texto: 'Videos', cuenta: porRevisar, grupo: 'herramientas' },
  ]

  return (
    <div className="sa-pantalla">
      <div className="mk-portada">
        <PageHeader title="Marketing" />
        <ConectarClaude puedeEditar={puedePublicar} setAviso={setAviso} />
      </div>

      <Solapas
        etiqueta="Secciones de Marketing"
        valor={canal}
        onCambiar={setCanal}
        opciones={secciones.map((sec, i) => ({
          id: sec.id,
          texto: sec.texto,
          punto: sec.punto && (sec.punto === 'ok' ? { tono: 'green' as const, texto: 'conectado' } : { tono: 'gray' as const, texto: 'sin conectar' }),
          cuenta: sec.cuenta || undefined,
          aviso: sec.id === 'videos' ? 'para revisar' : 'sin leer',
          aparte: i > 0 && secciones[i - 1].grupo !== sec.grupo,
        }))}
      />

      {canal === 'tiktok' && <PanelTiktok estado={tiktok} puedePublicar={puedePublicar} refrescar={tick} onCambio={() => setTick((n) => n + 1)} onDesconectar={() => setConfirmar('tiktok')} setAviso={setAviso} />}
      {canal === 'instagram' && <PanelInstagram canales={canales} puedeVer={puedePublicar} pedida={pedida} onCambio={() => setTickCanales((n) => n + 1)} onDesconectar={() => setConfirmar('instagram')} setAviso={setAviso} />}
      {verWhatsapp && canal === 'whatsapp' && <WhatsappEmpresa permitido={puedePublicar} puedeEditarSocios={puedeEditarSocios} pedida={pedida} />}
      {puedeVerLeads && canal === 'leads' && <PanelLeads puedeEditar={puedeEditarLeads} setAviso={setAviso} />}
      {canal === 'videos' && <PanelVideos puedeEditar={puedePublicar} setAviso={setAviso} />}

      {confirmar === 'tiktok' && (
        <ConfirmModal
          title="Desconectar la cuenta de TikTok"
          body="Se revoca el acceso de Órbita a la cuenta y se borra la conexión. Los videos ya publicados no se tocan. Para volver a publicar hay que conectarla de nuevo."
          confirmLabel="Desconectar"
          onCancel={() => setConfirmar(null)}
          onConfirm={async () => {
            await platformApi.tiktokDesconectar()
            setConfirmar(null)
            setTick((n) => n + 1)
            setAviso({ variant: 'success', title: 'Cuenta de TikTok desconectada' })
          }}
        />
      )}
      {confirmar === 'instagram' && (
        <ConfirmModal
          title="Desconectar la cuenta de Instagram"
          body="Se deja de recibir mensajes de esta cuenta en Órbita y se borra el acceso guardado. Los mensajes que ya llegaron se conservan. Para volver a conectarla se usa «Conectar la cuenta» de esta pantalla."
          confirmLabel="Desconectar"
          onCancel={() => setConfirmar(null)}
          onConfirm={async () => {
            await platformApi.igDesconectar()
            setConfirmar(null)
            setTickCanales((n) => n + 1)
            setAviso({ variant: 'success', title: 'Cuenta de Instagram desconectada' })
          }}
        />
      )}
      {aviso && (
        <div className="sa-flotante">
          <Toast variant={aviso.variant} title={aviso.title} description={aviso.description} onClose={() => setAviso(null)} />
        </div>
      )}
    </div>
  )
}

// Una de las cosas de "qué se puede hacer": título, su estado en palabras y de qué depende.
function Fila({ titulo, detalle, estado }: { titulo: string; detalle: string; estado: Estado }) {
  return (
    <div>
      <b>{titulo}</b>
      <Chip text={estado.texto} tone={estado.tono} dot />
      <small>{detalle}</small>
    </div>
  )
}

// ─── TikTok ─────────────────────────────────────────────────────────────────────

function PanelTiktok({ estado, puedePublicar, refrescar, onCambio, onDesconectar, setAviso }: {
  estado: TiktokEstado | null; puedePublicar: boolean; refrescar: number; onCambio: () => void; onDesconectar: () => void; setAviso: (a: Aviso) => void
}) {
  const [conectando, setConectando] = useState(false)

  const conectar = async () => {
    setConectando(true)
    try {
      const { url } = await platformApi.tiktokConectar()
      window.location.href = url
    } catch {
      setAviso({ variant: 'error', title: 'No se pudo iniciar la conexión', description: 'Revisá que los secretos de la app de TikTok estén cargados.' })
      setConectando(false)
    }
  }

  if (!estado) return <Card title="TikTok"><Loader /></Card>

  const cuenta = !estado.configurado ? (
    <Card title="Cuenta de TikTok">
      <p className="sa-parrafo">TikTok todavía no está configurado en este entorno: faltan los datos de la app (client key, client secret y clave de cifrado).</p>
    </Card>
  ) : !estado.conectado || !estado.cuenta ? (
    <Card title="Cuenta de TikTok">
      <div className="mk-sin-cuenta">
        <p className="sa-parrafo">Todavía no hay una cuenta conectada.</p>
        {puedePublicar && (
          <button onClick={conectar} disabled={conectando} style={{ ...btnPrimary, opacity: conectando ? 0.6 : 1 }}>
            {conectando ? 'Redirigiendo…' : 'Conectar cuenta de TikTok'}
          </button>
        )}
      </div>
    </Card>
  ) : (
    <Cuenta
      titulo="Cuenta de TikTok"
      imagen={<Foto url={estado.cuenta.avatar} nombre={estado.cuenta.nombre ?? 'TikTok'} size={56} />}
      nombre={estado.cuenta.nombre ?? 'Cuenta de TikTok'}
      acciones={puedePublicar && <button onClick={onDesconectar} className="ds-hover" style={btnGhostSm}>Desconectar</button>}
    >
      <p>Conectada el {dateTime(estado.cuenta.conectadaEl)}</p>
      <p>Permisos: {estado.cuenta.permisos.join(', ') || '—'}</p>
    </Cuenta>
  )

  if (!estado.conectado) return cuenta
  return (
    <>
      {cuenta}
      <Publicar puedePublicar={puedePublicar} onPublicado={onCambio} setAviso={setAviso} />
      <Publicaciones refrescar={refrescar} />
      <TiktokContenido refrescar={refrescar} />
    </>
  )
}

// ─── Instagram ──────────────────────────────────────────────────────────────────

type VistaInstagram = 'mensajes' | 'bot' | 'publicaciones' | 'comentarios' | 'estadisticas'
const VISTAS_INSTAGRAM: { id: VistaInstagram; texto: string }[] = [
  { id: 'mensajes', texto: 'Mensajes' },
  { id: 'bot', texto: 'Respuestas automáticas' },
  { id: 'publicaciones', texto: 'Publicaciones' },
  { id: 'comentarios', texto: 'Comentarios' },
  { id: 'estadisticas', texto: 'Estadísticas' },
]

function PanelInstagram({ canales, puedeVer, pedida, onCambio, onDesconectar, setAviso }: { canales: MarketingCanales | null; puedeVer: boolean; pedida: CharlaPedida | null; onCambio: () => void; onDesconectar: () => void; setAviso: (a: Aviso) => void }) {
  const [conectando, setConectando] = useState(false)
  const [vista, setVista] = useState<VistaInstagram>('mensajes')
  useEffect(() => { if (pedida) setVista('mensajes') }, [pedida])
  if (!canales) return <Card title="Instagram"><Loader /></Card>
  const { instagram: ig, negocio } = canales
  // Sin los permisos del kit (publicar, comentarios y estadísticas) esas pestañas no pueden leer nada: hay que volver a conectar.
  const faltaKit = ig.conectado && !(ig.permisos.publicar && ig.permisos.comentarios && ig.permisos.estadisticas)

  // Conectar o renovar es de la empresa: el login de Instagram se inicia desde acá y vuelve a esta pantalla. Antes se
  // mandaba al panel del negocio al que está atada la cuenta, y el super admin no tiene sesión ahí (cada negocio
  // tiene sus propias credenciales) — caía en el login.
  const conectar = async () => {
    setConectando(true)
    try {
      const { url } = await platformApi.igConectar()
      window.location.href = url
    } catch {
      setAviso({ variant: 'error', title: 'No se pudo iniciar la conexión', description: 'Revisá que Instagram esté habilitado para el negocio de la empresa y que los secretos de la app de Meta estén cargados.' })
      setConectando(false)
    }
  }

  const acciones = (
    <span className="sa-varios">
      {negocio && puedeVer && (!ig.conectado || ig.diasRestantes < 10 || faltaKit) && (
        <button type="button" onClick={conectar} disabled={conectando} className="ds-hover" style={ig.conectado ? btnGhostSm : btnPrimary}>
          {conectando ? 'Abriendo Instagram…' : ig.conectado ? 'Renovar la conexión' : 'Conectar la cuenta'}
        </button>
      )}
      {ig.conectado && puedeVer && <button type="button" onClick={onDesconectar} className="ds-hover" style={btnGhostSm}>Desconectar</button>}
    </span>
  )

  return (
    <>
      {ig.conectado ? (
        <Cuenta
          titulo="Cuenta de Instagram"
          nombre={ig.usuario ? <a href={`https://www.instagram.com/${ig.usuario}`} target="_blank" rel="noreferrer">@{ig.usuario}</a> : 'Cuenta conectada'}
          acciones={acciones}
        >
          <p>
            <span data-tono={ig.diasRestantes > 0 ? undefined : 'red'}>{ig.diasRestantes > 0 ? `Acceso vigente por ${ig.diasRestantes} ${ig.diasRestantes === 1 ? 'día' : 'días'}` : 'Acceso vencido: hay que volver a conectar la cuenta'}</span>
            {' '}· se renueva solo cada noche
          </p>
        </Cuenta>
      ) : (
        <Card title="Cuenta de Instagram" action={acciones}>
          <p className="sa-parrafo">{negocio ? 'Todavía no hay una cuenta de Instagram conectada. Se conecta con el botón de arriba, iniciando sesión con la cuenta de Instagram de la empresa.' : 'No se encontró el negocio al que van conectadas las cuentas de la empresa.'}</p>
        </Card>
      )}

      {ig.conectado && faltaKit && puedeVer && (
        <div role="status" className="sa-aviso" data-tono="amber"><span>
          A la cuenta le faltan permisos para {[!ig.permisos.publicar && 'publicar', !ig.permisos.comentarios && 'ver y contestar comentarios', !ig.permisos.estadisticas && 'ver las estadísticas'].filter(Boolean).join(', ')}.
          Tocá «Renovar la conexión» y aceptá todos los permisos que pide Instagram.
        </span></div>
      )}

      {ig.conectado && (
        <div role="tablist" aria-label="Instagram" className="sa-segmentos" data-muchas="">
          {VISTAS_INSTAGRAM.map((v) => (
            <button key={v.id} type="button" role="tab" aria-selected={vista === v.id} onClick={() => setVista(v.id)}>{v.texto}</button>
          ))}
        </div>
      )}

      {ig.conectado && vista === 'mensajes' && <InstagramBandeja permitido={puedeVer} pedida={pedida} onCambio={onCambio} />}
      {ig.conectado && vista === 'bot' && <InstagramBotVentas permitido={puedeVer} />}
      {ig.conectado && vista === 'publicaciones' && <InstagramPublicaciones puedePublicar={puedeVer} permisoDePublicar={ig.permisos.publicar} setAviso={setAviso} />}
      {ig.conectado && vista === 'comentarios' && <InstagramComentarios puedePublicar={puedeVer} setAviso={setAviso} />}
      {ig.conectado && vista === 'estadisticas' && <InstagramEstadisticas />}

      <Card title="Qué se puede hacer">
        <div className="mk-alcances">
        <Fila
          titulo="Recibir y contestar mensajes directos"
          detalle="Los mensajes que llegan a la cuenta aparecen en la bandeja de arriba y se contestan desde ahí."
          estado={ig.conectado ? { texto: 'Disponible', tono: 'green' } : { texto: 'Sin conectar', tono: 'gray' }}
        />
        <Fila
          titulo="Publicar fotos y Reels"
          detalle="Pestaña Publicaciones. Para cuentas sin rol en la app de Meta hace falta el permiso de publicación, que Meta da después de revisar la app."
          estado={ig.conectado ? (ig.permisos.publicar ? { texto: 'Disponible', tono: 'green' } : { texto: 'Falta el permiso', tono: 'amber' }) : { texto: 'Sin conectar', tono: 'gray' }}
        />
        <Fila
          titulo="Métricas de la cuenta"
          detalle="Pestañas Comentarios y Estadísticas: alcance, seguidores, interacciones y qué publicar y cuándo. Depende de la misma revisión para cuentas sin rol."
          estado={ig.conectado ? (ig.permisos.estadisticas && ig.permisos.comentarios ? { texto: 'Disponible', tono: 'green' } : { texto: 'Falta el permiso', tono: 'amber' }) : { texto: 'Sin conectar', tono: 'gray' }}
        />
        </div>
      </Card>
    </>
  )
}

// Elegir el video: se sube un archivo de la computadora (directo a R2, con barra de avance) o se pega una dirección https.
function SelectorDeVideo({ url, onUrl, onOcupado, duracionMaxMin }: { url: string; onUrl: (u: string) => void; onOcupado: (o: boolean) => void; duracionMaxMin: number }) {
  const [archivo, setArchivo] = useState<{ nombre: string; mb: string } | null>(null)
  const [progreso, setProgreso] = useState<number | null>(null)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const elegir = async (f: File) => {
    setError('')
    if (!TIPOS_DE_VIDEO.includes(f.type)) { setError('Tiene que ser un video mp4, mov o webm.'); return }
    if (f.size > MAX_VIDEO_MB * 1024 * 1024) { setError(`El video no puede pasar de ${MAX_VIDEO_MB} MB.`); return }
    onOcupado(true)
    setProgreso(0)
    try {
      const { uploadUrl, publicUrl } = await platformApi.tiktokUrlDeSubida(f.type)
      await subirArchivo(uploadUrl, f, setProgreso)
      setArchivo({ nombre: f.name, mb: (f.size / 1048576).toFixed(1) })
      onUrl(publicUrl)
    } catch (e) {
      setArchivo(null)
      onUrl('')
      setError(e instanceof Error && e.message ? e.message : 'No se pudo subir el video. Probá de nuevo.')
    } finally {
      setProgreso(null)
      onOcupado(false)
      if (input.current) input.current.value = ''
    }
  }

  const boton = (
    <button type="button" onClick={() => input.current?.click()} disabled={progreso !== null} className="ds-hover" style={archivo && progreso === null ? btnGhostSm : btnGhost}>
      {progreso !== null ? 'Subiendo…' : archivo ? 'Cambiar el archivo' : 'Subir desde mi computadora'}
    </button>
  )
  return (
    <div className="mk-toma">
      <h3 className="sa-subtitulo">Video</h3>
      <input ref={input} type="file" accept="video/mp4,video/quicktime,video/webm" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void elegir(f) }} />
      <div className="mk-ranura">
        {progreso !== null ? <Medidor nombre="Subiendo el video" texto={`${progreso}%`} pct={progreso} /> : <Clapperboard size={26} strokeWidth={1.5} aria-hidden="true" />}
        {progreso === null && archivo && <span className="mk-archivo">{archivo.nombre} · {archivo.mb} MB</span>}
        {boton}
      </div>
      {error && <span role="alert" className="mk-mal">{error}</span>}
      <Field label="O pegá la dirección de un video (https)" hint={`mp4, mov o webm, hasta ${MAX_VIDEO_MB} MB. Duración máxima de la cuenta: ${duracionMaxMin} min.`}>
        <input value={url} onChange={(e) => { setArchivo(null); onUrl(e.target.value) }} placeholder="https://…/video.mp4" className="ds-field" style={inputStyle} />
      </Field>
    </div>
  )
}

const TIPOS_DE_VIDEO = ['video/mp4', 'video/quicktime', 'video/webm']
const MAX_VIDEO_MB = 200

/** PUT del archivo a la dirección firmada de R2, con avance (fetch todavía no informa el progreso de una subida). */
function subirArchivo(uploadUrl: string, archivo: File, onProgreso: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', uploadUrl)
    xhr.setRequestHeader('Content-Type', archivo.type)
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgreso(Math.round((e.loaded / e.total) * 100)) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`El almacenamiento rechazó el archivo (${xhr.status}).`)))
    xhr.onerror = () => reject(new Error('Se cortó la subida. Revisá la conexión y probá de nuevo.'))
    xhr.send(archivo)
  })
}

// ─── Publicar un video ──────────────────────────────────────────────────────────

function Interruptor({ marcado, onChange, texto, deshabilitado }: { marcado: boolean; onChange: (v: boolean) => void; texto: string; deshabilitado?: boolean }) {
  return (
    <label className="sa-tilde">
      <input type="checkbox" checked={marcado} disabled={deshabilitado} onChange={(e) => onChange(e.target.checked)} />
      {texto}
    </label>
  )
}

function Publicar({ puedePublicar, onPublicado, setAviso }: { puedePublicar: boolean; onPublicado: () => void; setAviso: (a: Aviso) => void }) {
  const { data: creador, error } = useFetch<TiktokCreador>(() => platformApi.tiktokCreador(), [])
  const [videoUrl, setVideoUrl] = useState('')
  const [title, setTitle] = useState('')
  // Sin valor por defecto: TikTok pide que la visibilidad la elija una persona.
  const [privacidad, setPrivacidad] = useState('')
  const [comentarios, setComentarios] = useState(false)
  const [duetos, setDuetos] = useState(false)
  const [stitch, setStitch] = useState(false)
  const [declara, setDeclara] = useState(false)
  const [tuMarca, setTuMarca] = useState(false)
  const [deMarca, setDeMarca] = useState(false)
  const [ia, setIa] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [subiendo, setSubiendo] = useState(false) // se está subiendo el archivo elegido
  // Directo: se publica desde acá. Borrador: el video llega a los borradores de TikTok y una persona lo termina en la app.
  const [modo, setModo] = useState<'directo' | 'borrador'>('directo')

  if (error) return <Card title="Publicar un video"><ErrorBox msg="No se pudo consultar a TikTok qué se puede hacer con la cuenta. Puede que haya que volver a conectarla." /></Card>
  if (!creador) return <Card title="Publicar un video"><Loader /></Card>

  const sinTipoDeMarca = declara && !tuMarca && !deMarca
  // Un video de marca no puede ser privado: TikTok lo rechaza.
  const marcaYPrivado = declara && (tuMarca || deMarca) && privacidad === 'SELF_ONLY'
  const urlValida = videoUrl.startsWith('https://') && !subiendo
  const listo = modo === 'borrador'
    ? puedePublicar && !enviando && urlValida
    : puedePublicar && !enviando && urlValida && title.trim().length > 0 && !!privacidad && !sinTipoDeMarca && !marcaYPrivado

  const publicar = async () => {
    setEnviando(true)
    try {
      if (modo === 'borrador') {
        await platformApi.tiktokBorrador(videoUrl.trim())
        setAviso({ variant: 'success', title: 'Video enviado a los borradores de TikTok', description: 'Abrí TikTok con la cuenta de la empresa, buscá la notificación o los borradores y terminá de publicarlo desde ahí.' })
        setVideoUrl('')
        onPublicado()
        return
      }
      await platformApi.tiktokPublicar({
        title: title.trim(), videoUrl: videoUrl.trim(), privacyLevel: privacidad,
        disableComment: !comentarios, disableDuet: !duetos, disableStitch: !stitch,
        brandOrganic: declara && tuMarca, brandContent: declara && deMarca, isAigc: ia,
      })
      setAviso({ variant: 'success', title: 'Video enviado a TikTok', description: 'Se está procesando. El estado se actualiza abajo.' })
      setVideoUrl(''); setTitle(''); setPrivacidad(''); setComentarios(false); setDuetos(false); setStitch(false)
      setDeclara(false); setTuMarca(false); setDeMarca(false); setIa(false)
      onPublicado()
    } catch (e) {
      setAviso({ variant: 'error', title: 'No se pudo publicar', description: e instanceof Error ? e.message : undefined })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Card
      title="Publicar un video"
      action={<Segmentos etiqueta="Cómo enviarlo" valor={modo} onCambiar={setModo} opciones={[{ id: 'directo', texto: 'Publicar directo' }, { id: 'borrador', texto: 'Enviar a borradores' }]} />}
    >
      <div className="mk-armar" data-modo={modo}>
        <SelectorDeVideo url={videoUrl} onUrl={setVideoUrl} onOcupado={setSubiendo} duracionMaxMin={Math.round(creador.duracionMaximaSeg / 60)} />

        <div className="mk-armar-texto">
          <div className="sa-quien">
            <Foto url={creador.avatar} nombre={creador.nombre || creador.usuario || 'TikTok'} size={36} />
            <div>
              <small>Publicás como</small>
              <b>{creador.nombre || creador.usuario}{creador.usuario && <span className="mk-arroba"> @{creador.usuario}</span>}</b>
            </div>
          </div>

          {modo === 'borrador' && (
            <p className="sa-parrafo">
              El video llega a los borradores de la cuenta. El título, la visibilidad y el resto los completa una persona en la app de TikTok antes de publicarlo.
            </p>
          )}

          {modo === 'directo' && (<>
          <Field label="Título" hint={`${title.length} / 2200`}>
            <textarea value={title} onChange={(e) => setTitle(e.target.value)} maxLength={2200} placeholder="Descripción y #hashtags" className="ds-field" style={textarea} />
          </Field>

          <div className="mk-reglas">
            <div>
              <label htmlFor="tiktok-quien">Quién puede ver este video</label>
              <div>
                <select id="tiktok-quien" aria-describedby="tiktok-quien-nota" value={privacidad} onChange={(e) => setPrivacidad(e.target.value)} className="ds-field" style={inputStyle}>
                  <option value="">Elegí una opción…</option>
                  {creador.privacidades.map((p) => <option key={p} value={p}>{PRIVACIDAD[p] ?? p}</option>)}
                </select>
                <p id="tiktok-quien-nota" className="sa-nota">Mientras la app de TikTok no pase su auditoría, solo se puede publicar con la opción &quot;Solo yo&quot;.</p>
              </div>
            </div>

            <div role="group" aria-labelledby="tiktok-permitir">
              <h3 id="tiktok-permitir">Permitir que los demás</h3>
              <div className="sa-opciones mk-en-linea">
                <Interruptor marcado={comentarios} onChange={setComentarios} texto="Comenten" deshabilitado={creador.comentariosDeshabilitados} />
                <Interruptor marcado={duetos} onChange={setDuetos} texto="Hagan un dúo" deshabilitado={creador.duetosDeshabilitados} />
                <Interruptor marcado={stitch} onChange={setStitch} texto="Hagan un stitch" deshabilitado={creador.stitchDeshabilitado} />
              </div>
            </div>

            <div role="group" aria-labelledby="tiktok-sobre">
              <h3 id="tiktok-sobre">Sobre el video</h3>
              <div className="sa-opciones">
                <Interruptor marcado={declara} onChange={(v) => { setDeclara(v); if (!v) { setTuMarca(false); setDeMarca(false) } }} texto="Divulgar contenido comercial: este video promociona un negocio" />
                {declara && (
                  <div className="sa-opciones" data-adentro="">
                    <Interruptor marcado={tuMarca} onChange={setTuMarca} texto="Tu marca: promocionás tu propio negocio (es el caso de los videos de Órbita)" />
                    <Interruptor marcado={deMarca} onChange={setDeMarca} texto="Contenido de marca: es una promoción pagada por un tercero" />
                    {sinTipoDeMarca && <span className="mk-mal">Elegí al menos una de las dos opciones.</span>}
                    {marcaYPrivado && <span className="mk-mal">Un video de marca no puede ser privado: TikTok lo rechaza.</span>}
                    <span className="sa-nota">Se va a marcar el video como &quot;{deMarca ? 'Asociación pagada' : 'Promocional'}&quot;.</span>
                  </div>
                )}
                <Interruptor marcado={ia} onChange={setIa} texto="Este video fue generado o editado con IA" />
              </div>
            </div>
          </div>
          </>)}

          <div className="mk-armar-pie">
            {modo === 'directo' && (
              <p className="sa-nota">
                Al publicar aceptás la <a className="sa-link" href={URL_MUSICA} target="_blank" rel="noreferrer">Confirmación de uso de música de TikTok</a>
                {declara && deMarca && <> y la <a className="sa-link" href={URL_MARCA} target="_blank" rel="noreferrer">Política de contenido de marca</a></>}.
                {' '}El video puede tardar unos minutos en aparecer en la cuenta después de enviarlo.
              </p>
            )}
            <button onClick={publicar} disabled={!listo} className="mk-publicar" style={{ ...btnPrimary, cursor: listo ? 'pointer' : 'not-allowed' }}>
              {enviando ? 'Enviando a TikTok…' : modo === 'borrador' ? 'Enviar a borradores' : 'Publicar en TikTok'}
            </button>
          </div>
        </div>
      </div>
    </Card>
  )
}

// ─── Historial ──────────────────────────────────────────────────────────────────

function Publicaciones({ refrescar }: { refrescar: number }) {
  const [tick, setTick] = useState(0)
  const { data: posts, error } = useFetch<TiktokPublicacion[]>(() => platformApi.tiktokPublicaciones(), [refrescar, tick])
  const [actualizando, setActualizando] = useState<string | null>(null)

  // Mientras TikTok procesa un video, se le pregunta cada tanto cómo va.
  const pendientes = (posts ?? []).filter((p) => EN_PROCESO.has(p.status)).map((p) => p.publishId)
  useEffect(() => {
    if (pendientes.length === 0) return
    const id = setInterval(async () => {
      await Promise.all(pendientes.slice(0, 5).map((pid) => platformApi.tiktokEstadoPublicacion(pid).catch(() => null)))
      setTick((n) => n + 1)
    }, 6000)
    return () => clearInterval(id)
  }, [pendientes.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  const actualizar = async (publishId: string) => {
    setActualizando(publishId)
    try { await platformApi.tiktokEstadoPublicacion(publishId) } catch { /* el estado anterior se queda */ }
    setActualizando(null)
    setTick((n) => n + 1)
  }

  return (
    <Card title="Videos enviados" noPad>
      {error ? <ErrorBox msg="No se pudo cargar el historial." /> : !posts ? <Loader /> : posts.length === 0 ? <Empty text="Todavía no se envió ningún video." /> : (
        <Table
          head={['Fecha', 'Título', 'Visibilidad', 'Estado', '']}
          alignRight={[4]}
          rows={posts.map((p) => {
            const e = ESTADO[p.status] ?? { texto: p.status, tono: 'gray' as const }
            return {
              key: p.id,
              movil: {
                titulo: p.title,
                detalle: [`${dateTime(p.createdAt)} · ${PRIVACIDAD[p.privacyLevel] ?? p.privacyLevel}`, p.failReason],
                derecha: <Chip text={e.texto} tone={e.tono} dot />,
                pie: <button onClick={() => actualizar(p.publishId)} disabled={actualizando === p.publishId} className="ds-hover" style={btnGhostSm}>{actualizando === p.publishId ? 'Consultando…' : 'Actualizar'}</button>,
                alLado: true,
              },
              cells: [
                dateTime(p.createdAt),
                <span key="t" style={{ display: 'block', maxWidth: 'min(450px, 30vw)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.title}>{p.title}</span>,
                PRIVACIDAD[p.privacyLevel] ?? p.privacyLevel,
                <span key="e" className="sa-dos">
                  <Chip text={e.texto} tone={e.tono} dot />
                  {p.failReason && <small>{p.failReason}</small>}
                </span>,
                <button key="a" onClick={() => actualizar(p.publishId)} disabled={actualizando === p.publishId} className="mk-texto">
                  {actualizando === p.publishId ? 'Consultando…' : 'Actualizar'}
                </button>,
              ],
            }
          })}
        />
      )}
    </Card>
  )
}
