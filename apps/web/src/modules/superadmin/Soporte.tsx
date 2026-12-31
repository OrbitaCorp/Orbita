import { Fragment, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import {
  ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, X, Send, RotateCcw, CircleCheck,
  ThumbsUp, ThumbsDown, Paperclip, RefreshCw,
} from 'lucide-react'
import {
  platformApi,
  type AdminSupportDetail, type SupportSummary, type SupportManualChapter, type SupportMessageDto,
  type SupportAttachment, type SupportRequestStatus, type SupportCategory,
} from '@/lib/platform/api'
import {
  useFetch, Card, Table, Chip, Avatar, Solapas, Buscador, Loader, ErrorBox, Empty, ConfirmModal, PageHeader,
  btnGhost, btnGhostSm, btnPrimary, inputStyle, date, dateTime,
  SUPPORT_STATUS_LABELS, SUPPORT_CATEGORY_LABELS,
} from './ui'
import { CAPITULOS } from '@/modules/ventas/panel/manual/contenido'
import { fechaRelativa, hhmm } from '@/modules/ventas/panel/configuracion/SoporteComun'

// Misma base que lib/platform/api.ts (que no la exporta). /health es público
// y se pide sin sesión: no pasa por authedFetch a propósito, para que un 401
// de una sesión vencida no se confunda con "la API está caída".
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'
type Salud = { estado: 'cargando' } | { estado: 'ok' | 'sin-verificar'; hora: string }

// Soporte (super admin → Soporte): la bandeja de consultas que los negocios
// mandan desde Configuración → Soporte de su panel.
//
// Antes esto vivía solo en la casilla soporte@orbita.site: se respondía por
// mail y no quedaba registro de qué se contestó ni a quién. Acá está el hilo
// completo de cada consulta, se responde desde el panel (al negocio le llega
// por mail Y le queda en su historial) y la lista viene con las abiertas
// primero, que son las que esperan al equipo.
//
// Al pie está lo que opinan los negocios del manual (pulgar arriba/abajo por
// capítulo): es la otra cara de "en qué se traban", y se lee junto con las
// consultas para decidir qué capítulo reescribir.
//
// Arriba, junto a los conteos, va el estado de la API (ping a /health). Antes
// lo veía cada negocio en su Configuración → Soporte; Ale lo movió acá el
// 22/09/2026: es información para el equipo que atiende, no para el negocio.

const TONO_ESTADO: Record<SupportRequestStatus, 'amber' | 'green' | 'gray'> = {
  OPEN: 'amber',
  ANSWERED: 'green',
  CLOSED: 'gray',
}
const ESTADOS: SupportRequestStatus[] = ['OPEN', 'ANSWERED', 'CLOSED']
const CATEGORIAS: SupportCategory[] = ['DOMINIO', 'FACTURACION', 'TECNICO', 'CUENTA', 'OTRO']
const POR_PAGINA = 20
const MIN_RESPUESTA = 10
const MAX_RESPUESTA = 5000

// chapterId → título del capítulo, tal como lo ve el negocio en su manual. Si
// un capítulo se renombra o se borra del manual, la opinión vieja sigue
// existiendo: se muestra el id crudo antes que esconderla.
const TITULO_CAPITULO: Record<string, string> = Object.fromEntries(CAPITULOS.map((c) => [c.id, c.titulo]))
const tituloCapitulo = (id: string) => TITULO_CAPITULO[id] ?? id

export function TabSoporte({ onCambio }: { currentAdminId: string; onCambio?: () => void }) {
  // Default "Abiertas": lo que espera respuesta es lo único que hay que mirar
  // al entrar. Lo demás está a un select de distancia.
  const [estado, setEstado] = useState<SupportRequestStatus | ''>('OPEN')
  const [categoria, setCategoria] = useState<SupportCategory | ''>('')
  // Con cuenta / sin cuenta: lo que llega por el formulario de la web puede
  // ser de alguien que no es cliente (o todavía no).
  const [cuenta, setCuenta] = useState<'' | 'with' | 'without'>('')
  const [busqueda, setBusqueda] = useState('')
  const [debounced, setDebounced] = useState('')
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [abierta, setAbierta] = useState<string | null>(null)

  // Un aviso del teléfono trae el número de la consulta (?consulta=42). Se usa una vez y sale de la dirección: así tocar
  // de nuevo el mismo aviso la vuelve a abrir. Si no se la encuentra, queda la lista.
  const router = useRouter()
  const pedida = router.query.consulta
  useEffect(() => {
    if (typeof pedida !== 'string' || !/^\d{1,9}$/.test(pedida)) return
    void router.replace('/superadmin?seccion=soporte', undefined, { shallow: true })
    platformApi.supportRequests({ q: `#${pedida}` })
      .then((r) => setAbierta(r.data.find((x) => x.number === Number(pedida))?.id ?? null))
      .catch(() => {})
  }, [pedida]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cambiar un filtro vuelve a la primera página en el MISMO render (no en un
  // efecto aparte): si no, se pedía la página 3 con el filtro nuevo, llegaba
  // vacía, y recién ahí se corregía a la 1 con un segundo pedido.
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(busqueda.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [busqueda])
  const cambiarEstado = (v: SupportRequestStatus | '') => { setEstado(v); setPage(1) }
  const cambiarCategoria = (v: SupportCategory | '') => { setCategoria(v); setPage(1) }
  const cambiarCuenta = (v: '' | 'with' | 'without') => { setCuenta(v); setPage(1) }

  const { data: resumen, error: errorResumen, status: statusResumen } = useFetch(() => platformApi.supportSummary(), [reloadKey])

  // Estado del sistema: un ping a /health con tope de 5s. Si falla, NO se
  // dice que está caído: lo más probable es la red de quien mira. Se vuelve
  // a pedir con cada "reintentar" (reloadKey), así el dato no queda viejo.
  const [salud, setSalud] = useState<Salud>({ estado: 'cargando' })
  useEffect(() => {
    let vivo = true
    setSalud({ estado: 'cargando' })
    const ctrl = new AbortController()
    const timer = window.setTimeout(() => ctrl.abort(), 5000)
    fetch(`${API_BASE}/health`, { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => { if (vivo) setSalud({ estado: r.ok ? 'ok' : 'sin-verificar', hora: hhmm(new Date()) }) })
      .catch(() => { if (vivo) setSalud({ estado: 'sin-verificar', hora: hhmm(new Date()) }) })
      .finally(() => window.clearTimeout(timer))
    return () => { vivo = false; window.clearTimeout(timer); ctrl.abort() }
  }, [reloadKey])
  const { data: lista, error: errorLista, status: statusLista, loading } = useFetch(
    () => platformApi.supportRequests({
      status: estado || undefined,
      category: categoria || undefined,
      account: cuenta || undefined,
      q: debounced || undefined,
      page,
      limit: POR_PAGINA,
    }),
    [estado, categoria, cuenta, debounced, page, reloadKey],
  )

  // Si se respondió la última abierta de la página 2, esa página queda vacía:
  // se retrocede sola en vez de mostrar "Sin resultados" con un "Anterior".
  useEffect(() => {
    if (lista && lista.data.length === 0 && page > 1) setPage((p) => p - 1)
  }, [lista, page])

  // Después de responder o cerrar: lista, KPIs y la pastilla del sidebar
  // (onCambio la refresca desde el dashboard) tienen que contar lo mismo.
  const recargar = () => {
    setReloadKey((k) => k + 1)
    onCambio?.()
  }

  const total = lista?.total ?? 0
  const desde = total === 0 ? 0 : (page - 1) * POR_PAGINA + 1
  const hasta = lista ? Math.min(page * POR_PAGINA, total) : 0
  const hayFiltros = estado !== '' || categoria !== '' || cuenta !== '' || debounced !== ''

  // 404 en cualquiera de los dos pedidos = la API que está sirviendo no tiene
  // este módulo (frontend desplegado antes que la API). No es una caída: se
  // explica qué falta y se ofrece reintentar, en vez de dos cajas rojas.
  const moduloAusente = statusResumen === 404 || statusLista === 404
  const reintentar = (
    <button type="button" onClick={recargar} className="ds-hover" style={btnGhostSm}>
      <RefreshCw size={13} strokeWidth={2} aria-hidden="true" /> Reintentar
    </button>
  )

  if (moduloAusente) {
    return (
      <div className="sa-pantalla">
        <PageHeader
          title="Soporte"
          subtitle="Lo que respondas les llega por mail y les queda en su historial."
        />
        <ModuloPendiente onReintentar={recargar} />
      </div>
    )
  }

  const cuentaDe = (e: SupportRequestStatus | '') => (
    !resumen ? undefined : e === '' ? resumen.open + resumen.answered + resumen.closed : e === 'OPEN' ? resumen.open : e === 'ANSWERED' ? resumen.answered : resumen.closed
  )

  return (
    <div className="sa-pantalla">
      <PageHeader
        title="Soporte"
        subtitle="Lo que respondas les llega por mail y les queda en su historial."
        accion={salud.estado === 'sin-verificar' ? undefined : 'final'}
        action={<EstadoSistema salud={salud} />}
      />

      {errorResumen && <ErrorBox msg="No se pudo cargar el resumen de soporte." action={reintentar} />}

      <div className="sa-filtros">
        {/* Estado como solapas con el conteo al lado: es el filtro que se toca
            todo el tiempo y con el número ya se sabe si vale la pena entrar.
            Búsqueda, categoría y cuenta quedan como controles comunes. */}
        <Solapas
          etiqueta="Estado"
          valor={estado || 'todas'}
          onCambiar={(v) => cambiarEstado(v === 'todas' ? '' : v)}
          opciones={[
            ...ESTADOS.map((e) => ({ id: e, texto: `${SUPPORT_STATUS_LABELS[e]}s`, cuenta: cuentaDe(e) })),
            { id: 'todas' as const, texto: 'Todas', cuenta: cuentaDe('') },
          ]}
        />
        <div className="sa-herramientas sa-con-aire">
          <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Asunto, negocio o email" etiqueta="Buscar por asunto o negocio" />
          <select
            value={categoria}
            onChange={(e) => cambiarCategoria(e.target.value as SupportCategory | '')}
            aria-label="Categoría"
            className="ds-field"
            style={inputStyle}
          >
            <option value="">Toda categoría</option>
            {CATEGORIAS.map((c) => <option key={c} value={c}>{SUPPORT_CATEGORY_LABELS[c]}</option>)}
          </select>
          <select
            value={cuenta}
            onChange={(e) => cambiarCuenta(e.target.value as '' | 'with' | 'without')}
            aria-label="Cuenta en Órbita"
            className="ds-field"
            style={inputStyle}
          >
            <option value="">Con y sin cuenta</option>
            <option value="with">Con cuenta</option>
            <option value="without">Sin cuenta</option>
          </select>
        </div>
      </div>

      <section className="me-bandeja" aria-label="Las consultas que mandan los negocios desde su panel">
        {errorLista ? (
          <ErrorBox msg="No se pudieron cargar las consultas." action={reintentar} />
        ) : !lista ? (
          <Loader />
        ) : (
          // useFetch conserva la lista vieja mientras pide la nueva: se atenúa en
          // vez de reemplazarla por un spinner, así la página no salta de alto
          // con cada filtro.
          <Card noPad>
            <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity 150ms ease' }} aria-busy={loading || undefined}>
              {lista.data.length === 0 ? (
                hayFiltros ? (
                  <Empty text={estado === 'OPEN' && !categoria && !cuenta && !debounced ? 'No hay consultas abiertas: nada espera respuesta.' : 'No hay consultas con esos filtros.'} />
                ) : (
                  <div className="sa-vacia">
                    <strong>Todavía ningún negocio mandó una consulta</strong>
                    <p>Cuando escriban desde Configuración → Soporte de su panel o desde el formulario de orbita.site, aparecen acá y también llegan a soporte@orbita.site.</p>
                  </div>
                )
              ) : (
                <Table
                  head={['Consulta', 'Negocio', 'Categoría', 'Estado', 'Última actividad']}
                  alignRight={[4]}
                  rows={lista.data.map((r) => {
                    // De quién es la pelota, sin abrirla: lo que falta responder va en negrita, como un mail sin leer.
                    const espera = r.status === 'OPEN'
                    const quien = r.business?.name ?? r.contact.name
                    const origen = r.source === 'WHATSAPP' ? 'Por WhatsApp, con Orbi' : r.source === 'LANDING' ? 'Formulario de la web' : null
                    const ultimo = r.lastMessage && `${r.lastMessage.author === 'ADMIN' ? 'Órbita: ' : ''}${r.lastMessage.excerpt}`
                    return {
                      key: r.id,
                      onClick: () => setAbierta(r.id),
                      movil: {
                        imagen: <Avatar nombre={quien} persona={!r.business} size={42} />,
                        titulo: <span style={{ fontWeight: espera ? 650 : 500 }}>{r.subject}</span>,
                        detalle: [
                          `${quien} · ${r.business ? r.contact.name : 'sin cuenta'}`,
                          ultimo,
                          estado === '' && <Chip key="e" text={SUPPORT_STATUS_LABELS[r.status] ?? r.status} tone={TONO_ESTADO[r.status] ?? 'gray'} dot />,
                        ],
                        hora: fechaRelativa(r.lastMessageAt),
                      },
                      cells: [
                        <div key="s" className="sa-consulta">
                          <b style={{ fontWeight: espera ? 650 : 500 }}>{r.subject}</b>
                          <small><span>#{r.number}</span>{[r.contact.name, ultimo].filter(Boolean).join(' · ')}</small>
                        </div>,
                        <div key="b" className="sa-dos">
                          {r.business ? (
                            <b>{r.business.name}</b>
                          ) : (
                            /* Formulario de la web y el email no es de ningún miembro:
                               puede ser alguien que todavía no es cliente. */
                            <b>Sin cuenta</b>
                          )}
                          <small>{r.business ? `${r.business.subdomain}.orbita.site` : origen}</small>
                        </div>,
                        <div key="c" className="sa-dos">
                          {SUPPORT_CATEGORY_LABELS[r.category] ?? r.category}
                          {r.business && origen && <small>{origen}</small>}
                        </div>,
                        <Chip key="e" text={SUPPORT_STATUS_LABELS[r.status] ?? r.status} tone={TONO_ESTADO[r.status] ?? 'gray'} dot />,
                        <span key="t" title={dateTime(r.lastMessageAt)} style={{ whiteSpace: 'nowrap' }}>{fechaRelativa(r.lastMessageAt)}</span>,
                      ],
                    }
                  })}
                />
              )}
            </div>
            <div className="sa-paginas">
              <span>{total === 0 ? '' : total === 1 ? '1 consulta' : `${desde}–${hasta} de ${total}`}</span>
              {(page > 1 || hasta < total) && (
                <div className="sa-varios">
                  <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} aria-label="Página anterior" className="ds-hover" style={btnGhostSm}>
                    <ChevronLeft size={15} strokeWidth={2} /> Anterior
                  </button>
                  <button type="button" onClick={() => setPage((p) => p + 1)} disabled={hasta >= total} aria-label="Página siguiente" className="ds-hover" style={btnGhostSm}>
                    Siguiente <ChevronRight size={15} strokeWidth={2} />
                  </button>
                </div>
              )}
            </div>
          </Card>
        )}
      </section>

      {resumen && <OpinionesManual capitulos={resumen.manual} />}

      {abierta && (
        <DrawerConsulta
          id={abierta}
          onClose={() => setAbierta(null)}
          onCambio={recargar}
        />
      )}
    </div>
  )
}

// ─── Detalle: panel lateral ──────────────────────────────────────────────────
// Drawer y no ModalShell: el hilo puede ser largo y se responde leyéndolo, así
// que conviene alto completo. En la compu, la conversación a la izquierda y
// quién pregunta al costado; en el teléfono, una pantalla de mensajes con el
// cuadro para responder abajo (estiloMensajes.ts).

function DrawerConsulta({ id, onClose, onCambio }: { id: string; onClose: () => void; onCambio: () => void }) {
  const router = useRouter()
  const [reloadKey, setReloadKey] = useState(0)
  const { data, error, status } = useFetch(() => platformApi.supportRequest(id), [id, reloadKey])
  const [respuesta, setRespuesta] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [cambiandoEstado, setCambiandoEstado] = useState(false)
  const [errorAccion, setErrorAccion] = useState('')
  const [confirmarCierre, setConfirmarCierre] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const tituloRef = useRef<HTMLHeadingElement>(null)
  const cuerpoRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  // Recién después de mandar una respuesta se baja el hilo hasta el final,
  // para ver lo que uno acaba de escribir. Al abrir NO: una consulta se lee
  // desde el principio.
  const bajarAlFinalRef = useRef(false)

  // Foco al título al abrir y de vuelta a la fila (o al botón "Abrir") al
  // cerrar, que es donde el teclado estaba. Mientras está abierto, la página
  // de atrás no scrollea.
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    tituloRef.current?.focus()
    const overflowPrevio = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflowPrevio
      previo?.focus?.()
    }
  }, [])

  // Esc cierra (primero el modal de confirmación si está abierto, después el
  // drawer), y Tab queda dentro del panel: con aria-modal la lectora ya no
  // sale, pero el foco visual sí se iba a la tabla de atrás.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (confirmarCierre) setConfirmarCierre(false)
        else onClose()
        return
      }
      if (e.key !== 'Tab' || !panelRef.current) return
      const focables = Array.from(panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((el) => el.getClientRects().length > 0)
      if (focables.length === 0) return
      const primero = focables[0]
      const ultimo = focables[focables.length - 1]
      const activo = document.activeElement as HTMLElement | null
      if (e.shiftKey && (activo === primero || !activo || !focables.includes(activo))) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && activo === ultimo) {
        e.preventDefault()
        primero.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [confirmarCierre, onClose])

  useEffect(() => {
    if (!data || !bajarAlFinalRef.current || !cuerpoRef.current) return
    bajarAlFinalRef.current = false
    cuerpoRef.current.scrollTo({ top: cuerpoRef.current.scrollHeight })
  }, [data])

  const refrescar = () => {
    setReloadKey((k) => k + 1)
    onCambio()
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErrorAccion('')
    const texto = respuesta.trim()
    if (texto.length < MIN_RESPUESTA) {
      setErrorAccion(`Escribí al menos ${MIN_RESPUESTA} caracteres: una respuesta de dos palabras no le sirve al negocio.`)
      return
    }
    setEnviando(true)
    try {
      await platformApi.supportReply(id, texto)
      setRespuesta('')
      bajarAlFinalRef.current = true
      refrescar()
    } catch (err) {
      setErrorAccion(err instanceof Error ? err.message : 'No se pudo enviar la respuesta.')
    } finally {
      setEnviando(false)
    }
  }

  async function reabrir() {
    setErrorAccion('')
    setCambiandoEstado(true)
    try {
      await platformApi.supportStatus(id, 'OPEN')
      refrescar()
    } catch (err) {
      setErrorAccion(err instanceof Error ? err.message : 'No se pudo reabrir la consulta.')
    } finally {
      setCambiandoEstado(false)
    }
  }

  const faltan = Math.max(0, MIN_RESPUESTA - respuesta.trim().length)

  return (
    <>
      <div className="me-velo" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className="me-consulta"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-soporte-titulo"
        data-sola={error ? '' : undefined}
      >
        <div className="me-lado">
          {/* La cruz en la compu; en el teléfono, volver a la bandeja. */}
          <button type="button" onClick={onClose} aria-label="Cerrar" className="ds-hover me-cerrar">
            <X size={20} aria-hidden="true" />
            <ChevronLeft size={26} strokeWidth={2.2} aria-hidden="true" />
            <ArrowLeft size={24} aria-hidden="true" />
          </button>
          {data && <FichaConsulta data={data} onIrAlNegocio={(businessId) => router.push(`/superadmin/negocios/${businessId}`)} />}
        </div>

        <div className="me-charla">
          <div ref={cuerpoRef} className="me-hilo">
            <div className="me-asunto">
              <h2 id="sa-soporte-titulo" ref={tituloRef} tabIndex={-1}>{data ? data.subject : 'Consulta'}</h2>
              {data && (
                <p>
                  <Chip text={SUPPORT_STATUS_LABELS[data.status] ?? data.status} tone={TONO_ESTADO[data.status] ?? 'gray'} dot />
                  <span>Consulta #{data.number}</span>
                  <span>{SUPPORT_CATEGORY_LABELS[data.category] ?? data.category}</span>
                  <span>{data.messagesCount === 1 ? '1 mensaje' : `${data.messagesCount} mensajes`}</span>
                </p>
              )}
            </div>
            {error ? (
              <ErrorBox
                msg={status === 404 ? 'Esta consulta ya no existe o no se pudo encontrar.' : 'No se pudo cargar la consulta.'}
                action={status === 404 ? undefined : (
                  <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="ds-hover" style={btnGhostSm}>
                    <RefreshCw size={13} strokeWidth={2} aria-hidden="true" /> Reintentar
                  </button>
                )}
              />
            ) : !data ? (
              <Loader />
            ) : (
              <>
                {data.source === 'WHATSAPP' && (
                  <p className="me-apunte">Se lo contó a Orbi por el WhatsApp de Órbita{data.contactPhone ? ` desde el ${data.contactPhone}` : ''}. Tu respuesta le llega al mail del propietario.</p>
                )}
                {data.source === 'LANDING' && data.business && (
                  <p className="me-apunte">Escribió desde la web sin iniciar sesión. Como el email es de un miembro de este negocio, la consulta le quedó en su panel y la respuesta le llega con el link al hilo.</p>
                )}
                <ol className="me-mensajes">
                  {data.messages.map((m, i) => (
                    <Fragment key={m.id}>
                      {diaDe(m.createdAt) !== diaDe(data.messages[i - 1]?.createdAt) && <li className="me-dia">{diaDe(m.createdAt)}</li>}
                      <Burbuja mensaje={m} />
                    </Fragment>
                  ))}
                </ol>
              </>
            )}
          </div>

          {data && (
            <form ref={formRef} onSubmit={enviar} className="me-responder">
              {errorAccion && <ErrorBox msg={errorAccion} />}
              {data.status === 'CLOSED' && (
                <p className="sa-nota">
                  La consulta está cerrada. Si respondés igual, vuelve a quedar como respondida.
                </p>
              )}
              <div className="me-caja">
                <textarea
                  id="sa-soporte-respuesta"
                  aria-label="Respuesta"
                  value={respuesta}
                  onChange={(e) => setRespuesta(e.target.value)}
                  placeholder="Escribile al negocio. Le llega por mail y le queda en el panel."
                  rows={3}
                  maxLength={MAX_RESPUESTA}
                  disabled={enviando}
                  // Ctrl/Cmd + Enter manda, como en cualquier cliente de mail: se
                  // responde con las manos en el teclado. Enter solo sigue
                  // haciendo salto de línea.
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !enviando) {
                      e.preventDefault()
                      formRef.current?.requestSubmit()
                    }
                  }}
                />
                <div className="me-caja-pie">
                  <span className="sa-nota">
                    {respuesta.trim().length === 0
                      ? `Mínimo ${MIN_RESPUESTA} caracteres`
                      : faltan > 0
                        ? `Faltan ${faltan} caracteres`
                        : <>{respuesta.trim().length} / {MAX_RESPUESTA}<span className="me-solo-teclado"> · Ctrl + Enter envía</span></>}
                  </span>
                  {data.status === 'CLOSED' ? (
                    <button type="button" onClick={reabrir} disabled={cambiandoEstado || enviando} className="ds-hover me-callado">
                      <RotateCcw size={16} strokeWidth={2} aria-hidden="true" /> {cambiandoEstado ? 'Reabriendo…' : 'Reabrir'}
                    </button>
                  ) : (
                    <button type="button" onClick={() => setConfirmarCierre(true)} disabled={cambiandoEstado || enviando} className="ds-hover me-callado">
                      <CircleCheck size={16} strokeWidth={2} aria-hidden="true" /> Cerrar consulta
                    </button>
                  )}
                  <button type="submit" disabled={enviando} className="ds-hover me-enviar" style={btnPrimary}>
                    <Send size={16} strokeWidth={2} aria-hidden="true" /> <span>{enviando ? 'Enviando…' : 'Enviar respuesta'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {confirmarCierre && data && (
          <ConfirmModal
            title={`¿Cerrar la consulta #${data.number}?`}
            body="Queda como resuelta y deja de contar entre las pendientes. Si el negocio vuelve a escribir en el mismo hilo, se reabre sola."
            confirmLabel="Cerrar consulta"
            onCancel={() => setConfirmarCierre(false)}
            onConfirm={async () => {
              await platformApi.supportStatus(id, 'CLOSED')
              setConfirmarCierre(false)
              refrescar()
            }}
          />
        )}
      </div>
    </>
  )
}

// La API que está sirviendo no tiene /platform/support: el panel se desplegó
// (Vercel) antes que la API (Cloud Run, a mano con deploy.sh). Es un estado
// esperable en cada release que toque apps/api, no una falla: se dice qué
// falta y a quién le toca, en el tono del equipo (esta pantalla es interna).
function ModuloPendiente({ onReintentar }: { onReintentar: () => void }) {
  return (
    <Card title="La API en producción todavía no tiene el módulo de Soporte">
      <p className="sa-parrafo" style={{ maxWidth: 640 }}>
        El panel ya está actualizado, pero la API que está sirviendo es anterior a este módulo y responde 404 en <code className="sa-codigo">/platform/support</code>.
        Falta desplegar la API desde <code className="sa-codigo">apps/api</code> con <code className="sa-codigo">deploy/deploy.sh</code> (ver DEPLOYMENT.md).
      </p>
      <p className="sa-nota" style={{ margin: '10px 0 16px', maxWidth: 640 }}>
        Mientras tanto no se pierde nada: las consultas que manden los negocios siguen llegando por mail a soporte@orbita.site, y las que se guarden en la base van a aparecer acá apenas la API nueva esté sirviendo.
      </p>
      <button type="button" onClick={onReintentar} className="ds-hover" style={btnGhost}>
        <RefreshCw size={16} strokeWidth={2} aria-hidden="true" /> Volver a intentar
      </button>
    </Card>
  )
}

// Quién pregunta y desde dónde, arriba del hilo: para responder bien hay que
// tener la ficha del negocio a un clic (plan, dominio, si está pausado). Si
// entró por el formulario de la web, decirlo antes que nada: cambia cómo se
// responde (no hay panel al que mandarlo, y puede no ser cliente).
function FichaConsulta({ data, onIrAlNegocio }: { data: AdminSupportDetail; onIrAlNegocio: (businessId: string) => void }) {
  // Solo en el teléfono: ahí los datos se abren desde la barra, para que lo primero sea la conversación.
  const [verDatos, setVerDatos] = useState(false)
  return (
    <section className="me-quien" aria-label="Quién pregunta" data-datos={verDatos ? '' : undefined}>
      <div className="me-quien-cab">
        <Avatar nombre={data.business?.name ?? data.contact.name} persona={!data.business} size={48} />
        <div>
          <b>{data.contact.name}</b>
          {data.business ? (
            <a className="sa-link" href={`/superadmin/negocios/${data.business.id}`} onClick={(e) => { e.preventDefault(); onIrAlNegocio(data.business!.id) }}>{data.business.name}</a>
          ) : (
            <small>Ese email no está en ningún negocio de Órbita.</small>
          )}
        </div>
      </div>
      <button type="button" className="ds-hover me-ver-datos" aria-expanded={verDatos} aria-controls="sa-soporte-datos" aria-label="Datos de quien pregunta" onClick={() => setVerDatos((v) => !v)}>
        <ChevronDown size={20} strokeWidth={2} aria-hidden="true" />
      </button>
      <dl id="sa-soporte-datos" className="me-datos">
        {data.business && <div><dt>Dirección web</dt><dd>{data.business.subdomain}.orbita.site</dd></div>}
        {data.contact.email && <div><dt>Email</dt><dd><a className="sa-link" href={`mailto:${data.contact.email}`}>{data.contact.email}</a></dd></div>}
        {data.contactPhone && <div><dt>Teléfono</dt><dd><a className="sa-link" href={`tel:${data.contactPhone.replace(/\s+/g, '')}`}>{data.contactPhone}</a></dd></div>}
        {data.source === 'LANDING' && <div><dt>Origen</dt><dd>Formulario de orbita.site, {data.hasAccount ? 'con cuenta' : 'sin cuenta'}</dd></div>}
        {data.source === 'WHATSAPP' && <div><dt>Origen</dt><dd>WhatsApp de Órbita, con Orbi</dd></div>}
        <div><dt>Abierta el</dt><dd>{dateTime(data.createdAt)}</dd></div>
        <div><dt>Última actividad</dt><dd>{dateTime(data.lastMessageAt)}</dd></div>
      </dl>
    </section>
  )
}

/** El día de un mensaje, escrito una vez arriba de los de ese día: «Ayer, 27 de diciembre». */
function diaDe(iso: string | undefined): string {
  if (!iso) return ''
  const d = new Date(iso), hoy = new Date()
  const fecha = d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: d.getFullYear() === hoy.getFullYear() ? undefined : 'numeric' })
  const dias = Math.round((new Date(hoy).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000)
  if (dias === 0) return `Hoy, ${fecha}`
  if (dias === 1) return `Ayer, ${fecha}`
  const semana = d.toLocaleDateString('es-AR', { weekday: 'long' })
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)} ${fecha}`
}

// El hilo se lee como un chat: el negocio a la izquierda, Órbita a la
// derecha. El color de fondo ya dice quién habla, el nombre lo confirma.
function Burbuja({ mensaje }: { mensaje: SupportMessageDto }) {
  const esOrbita = mensaje.author === 'ADMIN'
  return (
    <li className="me-mensaje" data-de={esOrbita ? 'orbita' : 'negocio'}>
      <span title={dateTime(mensaje.createdAt)}>
        <b>{mensaje.authorName}</b>
        {esOrbita && <> · {mensaje.authorTitle ? `${mensaje.authorTitle} de Órbita` : 'Órbita'}</>}
        {', '}{hhmm(new Date(mensaje.createdAt))}
      </span>
      <div>
        {mensaje.body}
        {mensaje.attachments.length > 0 && <Adjuntos items={mensaje.attachments} />}
      </div>
    </li>
  )
}

// Solo se aceptan imágenes al subir (ver support.controller), pero `type` es
// opcional en el JSON: sin tipo se asume imagen; con un tipo que no lo sea se
// muestra como link con nombre antes que una miniatura rota.
const esImagen = (a: SupportAttachment) => !a.type || a.type.startsWith('image/')

function Adjuntos({ items }: { items: SupportAttachment[] }) {
  return (
    <div className="me-adjuntos">
      {items.map((a, i) => esImagen(a) ? (
        <a
          key={`${a.url}-${i}`}
          href={a.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir adjunto ${a.name} en otra pestaña`}
          title={a.name}
          className="ds-hover"
          data-foto=""
        >
          {/* Bucket público de Supabase, fuera de los dominios de next/image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.url} alt={a.name} loading="lazy" />
        </a>
      ) : (
        <a
          key={`${a.url}-${i}`}
          href={a.url}
          target="_blank"
          rel="noopener noreferrer"
          className="ds-hover"
        >
          <Paperclip size={13} strokeWidth={2} aria-hidden="true" /> {a.name}
        </a>
      ))}
    </div>
  )
}

// ─── Qué dice el manual ──────────────────────────────────────────────────────
function OpinionesManual({ capitulos }: { capitulos: SupportManualChapter[] }) {
  const conVotos = capitulos
    .filter((c) => c.helpful + c.notHelpful > 0)
    // Los más votados primero: es donde la opinión pesa más.
    .sort((a, b) => (b.helpful + b.notHelpful) - (a.helpful + a.notHelpful))
  const comentarios = capitulos
    .flatMap((c) => c.comments.map((k) => ({ ...k, chapterId: c.chapterId })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return (
    <Card
      title="Qué dice el manual"
      subtitle="Lo que marcan los negocios en cada capítulo del manual de su panel"
      noPad
    >
      {conVotos.length === 0 ? (
        <Empty text="Todavía nadie calificó capítulos del manual." />
      ) : (
        <div className="me-manual">
          <div>
            <Table
              head={['Capítulo', 'Útil', 'No útil', 'Cómo viene']}
              alignRight={[1, 2, 3]}
              rows={conVotos.map((c) => {
                const pct = Math.round((c.helpful / (c.helpful + c.notHelpful)) * 100)
                const viene = <span key="b" className="me-util"><b>{pct}%</b> útil</span>
                return {
                  key: c.chapterId,
                  movil: { titulo: tituloCapitulo(c.chapterId), detalle: `${c.helpful} útil · ${c.notHelpful} no útil`, derecha: <span className="me-util"><b>{pct}%</b></span> },
                  cells: [
                    <b key="c" className="sa-fuerte">{tituloCapitulo(c.chapterId)}</b>,
                    c.helpful,
                    c.notHelpful,
                    viene,
                  ],
                }
              })}
            />
          </div>
          <div className="sa-comentarios">
            <h3>{comentarios.length === 0 ? 'Sin comentarios por ahora' : comentarios.length === 1 ? '1 comentario' : `${comentarios.length} comentarios`}</h3>
            {comentarios.map((k, i) => (
              <article key={`${k.chapterId}-${k.createdAt}-${i}`}>
                <p>{k.comment}</p>
                <small>
                  {k.helpful ? <ThumbsUp size={13} strokeWidth={2} aria-hidden="true" /> : <ThumbsDown size={13} strokeWidth={2} aria-hidden="true" />}
                  {k.helpful ? 'Útil' : 'No útil'} · {tituloCapitulo(k.chapterId)} · {k.businessName}, {date(k.createdAt)}
                </small>
              </article>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

// Un renglón arriba a la derecha y no una tarjeta más: casi siempre dice que
// está todo bien. El punto de color nunca va solo, la frase dice lo mismo
// (accesibilidad y modo oscuro).
function EstadoSistema({ salud }: { salud: Salud }) {
  return (
    <div role="status" className="sa-salud">
      <Chip
        dot
        tone={salud.estado === 'ok' ? 'green' : salud.estado === 'sin-verificar' ? 'amber' : 'gray'}
        text={salud.estado === 'cargando' ? 'Revisando la API…' : salud.estado === 'ok' ? 'API funcionando' : 'No se pudo verificar la API'}
      />
      {salud.estado !== 'cargando' && <span>revisado {salud.hora}</span>}
    </div>
  )
}
