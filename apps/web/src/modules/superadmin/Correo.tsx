import { useCallback, useEffect, useRef, useState } from 'react'
import { Pencil, Plus, RefreshCw, Send, Trash2 } from 'lucide-react'
import { platformApi, type CasillaCorreo, type CasillaCorreoInput, type CorreoEnviado, type CorreoRecibido } from '@/lib/platform/api'
import { Toast, type ToastVariant } from '@/design-system/components/Toast'
import { fechaRelativa, hhmm } from '@/modules/ventas/panel/configuracion/SoporteComun'
import {
  useFetch, Avatar, Card, Table, Chip, Loader, ErrorBox, Empty, PageHeader, ModalShell, Field, Renglon, dateTime,
  btnGhost, btnGhostSm, btnPrimary, inputStyle,
} from './ui'

// Correo: escribirle a alguien de afuera (un proveedor, un hotel, un posible
// cliente) con la plantilla de Órbita, desde una de las casillas del equipo y
// con su firma. No es para campañas: un destinatario por correo. A los
// negocios de Órbita se les escribe desde la cartera, sin copiar direcciones y a
// cada uno por separado (EscribirANegocios.tsx); acá queda dicho, con el atajo.
//
// El cuerpo se escribe como texto. Una línea en blanco separa párrafos, las
// líneas que arrancan con "- " arman una lista y **así** va en negrita (ver
// apps/api/src/mail/correo-directo.ts). La vista previa la arma el backend
// con el mismo código que el envío, así lo que se ve es lo que llega.

type Aviso = { variant: ToastVariant; title: string; description?: string }
type Borrador = { senderId: string; to: string; subject: string; body: string }

const CLAVE_BORRADOR = 'orbita:superadmin:correo-borrador'
const ESTADO: Record<CorreoEnviado['status'], { texto: string; tono: 'green' | 'red' | 'gray' }> = {
  SENT: { texto: 'Enviado', tono: 'green' },
  FAILED: { texto: 'No salió', tono: 'red' },
  SIMULATED: { texto: 'Simulado', tono: 'gray' },
}

function leerBorrador(): Partial<Borrador> {
  if (typeof window === 'undefined') return {}
  try {
    return JSON.parse(window.localStorage.getItem(CLAVE_BORRADOR) ?? '{}') as Partial<Borrador>
  } catch {
    return {}
  }
}

const dominioDe = (email: string) => email.split('@')[1] ?? ''
const EMAIL_VALIDO = /^[^\s@,;<>"()]+@[^\s@,;<>"()]+\.[^\s@,;<>"()]+$/
const MAX_DESTINATARIOS = 20

function extraerDestinatarios(raw: string): string[] {
  const vistos = new Set<string>()
  const lista: string[] = []
  for (const parte of raw.split(/[,;]+/)) {
    const limpio = parte.trim().toLowerCase()
    if (!limpio || vistos.has(limpio)) continue
    vistos.add(limpio)
    lista.push(limpio)
  }
  return lista
}

/** «hoy 22:16», «ayer 17:34», «14 dic 10:05»: corta para una lista y con la hora. Entera va en el title y al abrirlo. */
const cuando = (iso: string) => {
  const dia = fechaRelativa(iso)
  return dia.startsWith('hoy') ? dia : `${dia} ${hhmm(new Date(iso))}`
}

/** Quién escribe, como lo muestra un programa de correo: iniciales, nombre, dirección y abajo lo demás. */
function DeQuien({ nombre, email, children }: { nombre: string; email: string; children?: React.ReactNode }) {
  return (
    <div className="me-de">
      <Avatar nombre={nombre} persona size={36} />
      <div>
        <div className="me-nombre"><b>{nombre}</b>{email !== nombre && <span>{email}</span>}</div>
        {children}
      </div>
    </div>
  )
}

/** El correo como lo abre quien lo recibe: el asunto, quién escribe y el mensaje, en una sola ventana. La usa también Seguimiento. */
export function VentanaDeCorreo({ asunto, nombre, email, para, children }: { asunto: string; nombre: string; email: string; para: string; children: React.ReactNode }) {
  return (
    <div className="me-mail">
      <div className="me-mail-cab">
        <strong data-vacio={asunto ? undefined : ''}>{asunto || '(sin asunto)'}</strong>
        <DeQuien nombre={nombre} email={email}>{para && <div>para {para}</div>}</DeQuien>
      </div>
      {children}
    </div>
  )
}

const CORREOS_CEO = new Set(['ceo@orbita-corp.com', 'ceo@orbita.site', 'mateo@orbita.site', 'mateo@orbita-corp.com'])

export function TabCorreo({ puedeEnviar, puedeEditarCasillas, adminEmail, onIrACartera }: {
  puedeEnviar: boolean
  puedeEditarCasillas: boolean
  adminEmail?: string
  /** Si esa persona ve la cartera, cómo ir: desde ahí se les escribe a los negocios. */
  onIrACartera?: () => void
}) {
  const esCeo = !!adminEmail && CORREOS_CEO.has(adminEmail.trim().toLowerCase())
  const [tickRecibidos, setTickRecibidos] = useState(0)
  const { data: recibidos, error: errorRecibidos, loading: cargandoRecibidos } = useFetch(
    () => (esCeo ? platformApi.correosRecibidos() : Promise.resolve(null)),
    [esCeo, tickRecibidos],
  )
  const [recibidoAbierto, setRecibidoAbierto] = useState<CorreoRecibido | null>(null)
  const [htmlRecibido, setHtmlRecibido] = useState<string | null>(null)
  const [errorDetalleRecibido, setErrorDetalleRecibido] = useState('')

  useEffect(() => {
    if (!recibidoAbierto) {
      setHtmlRecibido(null)
      setErrorDetalleRecibido('')
      return
    }
    let cancelado = false
    setHtmlRecibido(null)
    setErrorDetalleRecibido('')
    platformApi.correoRecibidoDetalle(recibidoAbierto.folderId, recibidoAbierto.messageId)
      .then((r) => { if (!cancelado) setHtmlRecibido(r.html) })
      .catch((err) => { if (!cancelado) setErrorDetalleRecibido(err instanceof Error ? err.message : 'No se pudo cargar el contenido del correo.') })
    return () => { cancelado = true }
  }, [recibidoAbierto])

  const [tickCasillas, setTickCasillas] = useState(0)
  const [tickEnviados, setTickEnviados] = useState(0)
  const { data: casillas, error: errorCasillas } = useFetch(() => platformApi.correoCasillas(), [tickCasillas])
  const { data: enviados, error: errorEnviados } = useFetch(() => platformApi.correosEnviados(), [tickEnviados])

  // El borrador sobrevive a un cambio de sección o a recargar la página: un
  // correo largo no se pierde por un clic en el sidebar. Se lee al montar (la
  // sección solo se dibuja en el navegador, con la sesión ya cargada).
  const [inicial] = useState(leerBorrador)
  const [elegida, setElegida] = useState(inicial.senderId ?? '')
  const [to, setTo] = useState(inicial.to ?? '')
  const [subject, setSubject] = useState(inicial.subject ?? '')
  const [body, setBody] = useState(inicial.body ?? '')

  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [gestionando, setGestionando] = useState(false)
  const [abierto, setAbierto] = useState<CorreoEnviado | null>(null)

  // La casilla elegida puede haberse borrado (o no haber elegido ninguna
  // todavía): en ese caso vale la primera.
  const casilla = casillas?.find((c) => c.id === elegida) ?? casillas?.[0] ?? null
  const senderId = casilla?.id ?? ''

  useEffect(() => {
    try {
      window.localStorage.setItem(CLAVE_BORRADOR, JSON.stringify({ senderId, to, subject, body }))
    } catch { /* sin localStorage no hay borrador, nada más */ }
  }, [senderId, to, subject, body])

  // Vista previa: se pide medio segundo después de dejar de escribir. `turno`
  // descarta la respuesta de un pedido viejo que llegue después de uno nuevo.
  const turno = useRef(0)
  useEffect(() => {
    if (!senderId) return
    const mio = ++turno.current
    const t = setTimeout(() => {
      platformApi.correoVistaPrevia({ senderId, body })
        .then((r) => { if (turno.current === mio) setHtml(r.html) })
        .catch(() => { if (turno.current === mio) setHtml(null) })
    }, 500)
    return () => clearTimeout(t)
  }, [senderId, body, tickCasillas])

  useEffect(() => {
    if (!aviso || aviso.variant === 'error') return
    const t = setTimeout(() => setAviso(null), 5000)
    return () => clearTimeout(t)
  }, [aviso])

  const recargarCasillas = useCallback(() => setTickCasillas((k) => k + 1), [])

  function revisar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!casilla) { setError('Elegí desde qué casilla sale.'); return }
    const destinatarios = extraerDestinatarios(to)
    if (destinatarios.length === 0) { setError('Escribí al menos un email de destino.'); return }
    const invalido = destinatarios.find((d) => !EMAIL_VALIDO.test(d))
    if (invalido) {
      setError(destinatarios.length === 1 ? 'Escribí un email de destino válido.' : `"${invalido}" no es un email válido.`)
      return
    }
    if (destinatarios.length > MAX_DESTINATARIOS) {
      setError(`Podés enviar a hasta ${MAX_DESTINATARIOS} destinatarios por correo.`)
      return
    }
    if (subject.trim().length < 3) { setError('Ponele un asunto.'); return }
    if (body.trim().length < 10) { setError('El mensaje está vacío.'); return }
    setConfirmando(true)
  }

  async function enviar() {
    if (!casilla) return
    setEnviando(true)
    try {
      const destino = extraerDestinatarios(to).join(', ')
      const r = await platformApi.enviarCorreo({ senderId: casilla.id, to: destino, subject: subject.trim(), body })
      setConfirmando(false)
      setTickEnviados((k) => k + 1)
      if (!r.sent) {
        setAviso({ variant: 'error', title: 'El correo no salió', description: r.error ?? 'El proveedor de correo lo rechazó.' })
        return
      }
      setAviso(r.simulated
        ? { variant: 'success', title: 'Envío simulado', description: 'Este entorno no tiene proveedor de correo: quedó registrado, pero no salió.' }
        : { variant: 'success', title: `Enviado a ${destino}`, description: `Las respuestas llegan a ${casilla.email}.` })
      setTo(''); setSubject(''); setBody('')
    } catch (err) {
      setConfirmando(false)
      setAviso({ variant: 'error', title: 'El correo no salió', description: err instanceof Error ? err.message : undefined })
    } finally {
      setEnviando(false)
    }
  }

  function usarComoBorrador(c: CorreoEnviado) {
    const misma = casillas?.find((x) => x.email === c.fromEmail)
    if (misma) setElegida(misma.id)
    setTo(c.to); setSubject(c.subject); setBody(c.body)
    setAbierto(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function responderRecibido(r: CorreoRecibido) {
    const destinoPropio = r.to.toLowerCase()
    const misma = casillas?.find((x) => destinoPropio.includes(x.email.toLowerCase())) ?? casillas?.find((x) => x.email === 'mateo@orbita.site' || x.email === 'ceo@orbita.site')
    if (misma) setElegida(misma.id)
    setTo(r.fromEmail)
    const asuntoBase = r.subject.trim()
    setSubject(/^re:/i.test(asuntoBase) ? asuntoBase : `Re: ${asuntoBase}`)
    setRecibidoAbierto(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (errorCasillas || !casillas) {
    return (
      <div className="sa-pantalla">
        <PageHeader title="Correo" />
        {errorCasillas ? (
          <ErrorBox msg="No se pudo cargar Correo. Si la API se desplegó hace poco, puede que todavía no tenga esta sección." />
        ) : (
          <div className="sa-correo">
            <Card title="Redactar"><Loader /></Card>
            <Card title="Vista previa"><Loader /></Card>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="sa-pantalla">
      <PageHeader
        title="Correo"
        accion="barra"
        subtitle="Las respuestas llegan a la casilla desde la que escribís."
        action={<button onClick={() => setGestionando(true)} className="ds-hover" style={btnGhost}>Casillas y firmas</button>}
      />

      <div className="sa-correo">
        <Card title="Redactar">
          {casillas.length === 0 ? (
            <Empty text="Todavía no hay ninguna casilla. Agregá una en «Casillas y firmas» para empezar a escribir." />
          ) : (
            <form onSubmit={revisar} className="sa-redactar">
              <label className="sa-redactar-fila">
                <span>De</span>
                <select value={senderId} onChange={(e) => setElegida(e.target.value)}>
                  {casillas.map((c) => <option key={c.id} value={c.id}>{c.name} &lt;{c.email}&gt;</option>)}
                </select>
                {casilla?.verified === false && (
                  <small role="status" data-tono="amber">
                    El dominio {dominioDe(casilla.email)} no está verificado en Resend: hasta verificarlo, lo que mandes desde esta casilla va a ser rechazado.
                  </small>
                )}
              </label>
              <label className="sa-redactar-fila">
                <span>Para</span>
                <input type="text" inputMode="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="nombre@empresa.com, otro@empresa.com" autoComplete="off" />
              </label>
              {puedeEnviar && onIrACartera && (
                <p className="sa-nota me-a-cartera">
                  ¿Es para negocios de Órbita? No hace falta copiar sus direcciones: <button type="button" className="cl-texto" onClick={onIrACartera}>elegilos en Clientes</button> y le llega a cada uno por separado.
                </p>
              )}
              <label className="sa-redactar-fila">
                <span>Asunto</span>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
              </label>
              <textarea aria-label="Mensaje" value={body} onChange={(e) => setBody(e.target.value)} maxLength={20000} placeholder="Escribí el mensaje. La firma se agrega sola." />

              {error && <p role="alert" className="sa-error me-antes">{error}</p>}

              <div className="sa-redactar-pie">
                <p className="sa-nota">
                  Una línea en blanco separa párrafos, «- » arma una lista y **así** queda en negrita.{' '}
                  {puedeEnviar ? 'El borrador se guarda solo en este navegador.' : 'Solo un super administrador puede enviar.'}
                </p>
                <button type="submit" disabled={!puedeEnviar} className="ds-hover" style={btnPrimary}>
                  <Send size={15} strokeWidth={2} /> Enviar
                </button>
              </div>
            </form>
          )}
        </Card>

        <Card title="Vista previa">
          {!casilla ? (
            <Empty text="Elegí una casilla para ver cómo queda." />
          ) : (
            <VentanaDeCorreo asunto={subject.trim()} nombre={casilla.name} email={casilla.email} para={extraerDestinatarios(to).join(', ')}>
              {html === null ? (
                <Loader />
              ) : (
                <iframe
                  title="Vista previa del correo"
                  srcDoc={html}
                  sandbox=""
                  className="sa-hoja"
                />
              )}
            </VentanaDeCorreo>
          )}
        </Card>
      </div>

      {esCeo && (
        <Card
          title="Recibidos (CEO)"
          subtitle="Bandeja de entrada de mateo@orbita.site / ceo@orbita.site — visible solo desde tu cuenta de CEO"
          action={recibidos && (
            <button
              type="button"
              onClick={() => setTickRecibidos((k) => k + 1)}
              disabled={cargandoRecibidos}
              className="ds-hover"
              style={btnGhostSm}
            >
              <RefreshCw size={13} aria-hidden="true" /> {cargandoRecibidos ? 'Actualizando…' : 'Actualizar'}
            </button>
          )}
          noPad
        >
          {errorRecibidos ? (
            <ErrorBox msg="No se pudieron cargar los correos recibidos." />
          ) : !recibidos ? (
            <Loader />
          ) : recibidos.length === 0 ? (
            <Empty text="No hay correos recibidos en la bandeja." />
          ) : (
            // Como en cualquier bandeja: lo que falta leer va en negrita y con el punto azul; lo leído, callado.
            <div className="me-callada">
              <Table
                head={['Asunto', 'De', 'Para', 'Estado', 'Fecha']}
                alignRight={[4]}
                rows={recibidos.map((r) => ({
                  key: `${r.folderId}-${r.messageId}`,
                  onClick: () => setRecibidoAbierto(r),
                  movil: {
                    titulo: <span style={{ fontWeight: r.unread ? 700 : 500 }}>{r.fromName || r.fromEmail}</span>,
                    detalle: [r.subject, r.summary, r.unread && <Chip key="e" text="Sin leer" tone="blue" dot />],
                    hora: cuando(r.receivedAt),
                  },
                  cells: [
                    <span key="a" className="sa-dos">
                      <b className="me-renglon" title={r.subject} style={{ fontWeight: r.unread ? 700 : 500 }}>{r.subject}</b>
                      {r.summary && <small>{r.summary}</small>}
                    </span>,
                    <span key="d" className="sa-dos">
                      {r.fromName && r.fromName !== r.fromEmail ? <><b style={{ fontWeight: r.unread ? 700 : 500 }}>{r.fromName}</b><small>{r.fromEmail}</small></> : <b style={{ fontWeight: r.unread ? 700 : 500 }}>{r.fromEmail}</b>}
                    </span>,
                    <span key="p" className="me-renglon" title={r.to || 'mateo@orbita.site'}>{r.to || 'mateo@orbita.site'}</span>,
                    <Chip key="e" text={r.unread ? 'Sin leer' : 'Leído'} tone={r.unread ? 'blue' : 'green'} dot />,
                    <span key="f" title={dateTime(r.receivedAt)} style={{ whiteSpace: 'nowrap' }}>{cuando(r.receivedAt)}</span>,
                  ],
                }))}
              />
            </div>
          )}
        </Card>
      )}

      <Card title="Enviados" subtitle="Los últimos 100" noPad>
        {errorEnviados ? (
          <ErrorBox msg="No se pudieron cargar los enviados." />
        ) : !enviados ? (
          <Loader />
        ) : enviados.length === 0 ? (
          <Empty text="Todavía no se envió ningún correo desde esta sección." />
        ) : (
          <div className="me-callada">
            <Table
              head={['Asunto', 'Para', 'De', 'Estado', 'Fecha']}
              alignRight={[4]}
              rows={enviados.map((c) => ({
                key: c.id,
                onClick: () => setAbierto(c),
                movil: { titulo: c.subject, detalle: [`Para ${c.to}`, `Desde ${c.fromEmail}`, c.status !== 'SENT' && <Chip key="e" text={ESTADO[c.status].texto} tone={ESTADO[c.status].tono} dot />], hora: cuando(c.createdAt) },
                cells: [
                  <b key="a" className="me-renglon" title={c.subject}>{c.subject}</b>,
                  <span key="p" className="me-renglon" title={c.to}>{c.to}</span>,
                  <span key="d" className="me-renglon" title={c.fromEmail}>{c.fromEmail}</span>,
                  <Chip key="e" text={ESTADO[c.status].texto} tone={ESTADO[c.status].tono} dot />,
                  <span key="f" title={dateTime(c.createdAt)} style={{ whiteSpace: 'nowrap' }}>{cuando(c.createdAt)}</span>,
                ],
              }))}
            />
          </div>
        )}
      </Card>

      {confirmando && casilla && (
        <ModalShell title="Enviar el correo" onClose={() => { if (!enviando) setConfirmando(false) }} cerrarAlClickAfuera={false}>
          <dl className="sa-datos" style={{ margin: 0 }}>
            <div><dt>De</dt><dd style={{ overflowWrap: 'anywhere' }}>{casilla.name} &lt;{casilla.email}&gt;</dd></div>
            <div><dt>Para</dt><dd style={{ overflowWrap: 'anywhere' }}>{extraerDestinatarios(to).join(', ')}</dd></div>
            <div><dt>Asunto</dt><dd style={{ overflowWrap: 'anywhere' }}>{subject.trim()}</dd></div>
          </dl>
          <p className="sa-nota sa-separada">Sale ahora y no se puede deshacer.</p>
          <div className="sa-acciones" style={{ marginTop: 18 }}>
            <button type="button" onClick={() => setConfirmando(false)} disabled={enviando} className="ds-hover" style={btnGhost}>Volver</button>
            <button type="button" onClick={() => void enviar()} disabled={enviando} className="ds-hover" style={{ ...btnPrimary, ...(enviando ? { opacity: 0.6, cursor: 'default' } : {}) }}>
              {enviando ? 'Enviando…' : 'Enviar ahora'}
            </button>
          </div>
        </ModalShell>
      )}

      {abierto && (
        <ModalShell title={abierto.subject} onClose={() => setAbierto(null)} ancho={640}>
          <DeQuien nombre={abierto.fromName} email={abierto.fromEmail}>
            <div>para {abierto.to}</div>
            <div>{dateTime(abierto.createdAt)} · lo envió {abierto.adminName}</div>
          </DeQuien>
          {abierto.status === 'FAILED' && (
            <div style={{ marginTop: 16 }}><ErrorBox msg={`No salió: ${abierto.error ?? 'el proveedor de correo lo rechazó.'}`} /></div>
          )}
          <p className="sa-lectura sa-separada">{abierto.body}</p>
          <div className="sa-acciones" style={{ marginTop: 18 }}>
            <button type="button" onClick={() => setAbierto(null)} className="ds-hover" style={btnGhost}>Cerrar</button>
            <button type="button" onClick={() => usarComoBorrador(abierto)} className="ds-hover" style={btnPrimary}>Usar como borrador</button>
          </div>
        </ModalShell>
      )}

      {recibidoAbierto && (
        <ModalShell title={recibidoAbierto.subject} onClose={() => setRecibidoAbierto(null)} ancho={720}>
          <DeQuien nombre={recibidoAbierto.fromName || recibidoAbierto.fromEmail} email={recibidoAbierto.fromEmail}>
            <div>para {recibidoAbierto.to || 'mateo@orbita.site'}</div>
            <div>{dateTime(recibidoAbierto.receivedAt)}</div>
          </DeQuien>
          <div className="me-cuerpo">
            {errorDetalleRecibido ? (
              <ErrorBox msg={errorDetalleRecibido} />
            ) : htmlRecibido === null ? (
              <Loader />
            ) : (
              <iframe
                title={recibidoAbierto.subject}
                srcDoc={htmlRecibido}
                sandbox=""
                className="sa-hoja"
              />
            )}
          </div>
          <div className="sa-acciones" style={{ marginTop: 18 }}>
            <button type="button" onClick={() => setRecibidoAbierto(null)} className="ds-hover" style={btnGhost}>Cerrar</button>
            <button type="button" onClick={() => responderRecibido(recibidoAbierto)} className="ds-hover" style={btnPrimary}>
              <Send size={14} strokeWidth={2} aria-hidden="true" /> Responder
            </button>
          </div>
        </ModalShell>
      )}

      {gestionando && (
        <ModalCasillas casillas={casillas} puedeEditar={puedeEditarCasillas} onClose={() => setGestionando(false)} onCambio={recargarCasillas} />
      )}

      {aviso && (
        <div className="sa-flotante">
          <Toast variant={aviso.variant} title={aviso.title} description={aviso.description} onClose={() => setAviso(null)} />
        </div>
      )}
    </div>
  )
}

// ─── Casillas y firmas ───────────────────────────────────────────────────────

const VACIA: CasillaCorreoInput = { email: '', name: '', jobTitle: '', phone: '', whatsapp: '', signatureImageUrl: null, signatureBanner: false }

function ModalCasillas({ casillas, puedeEditar, onClose, onCambio }: {
  casillas: CasillaCorreo[]
  puedeEditar: boolean
  onClose: () => void
  onCambio: () => void
}) {
  // null = la lista; 'nueva' o un id = el formulario.
  const [editando, setEditando] = useState<string | null>(null)
  const [borrando, setBorrando] = useState<string | null>(null)
  const [error, setError] = useState('')
  const actual = editando && editando !== 'nueva' ? casillas.find((c) => c.id === editando) ?? null : null

  async function borrar(id: string) {
    setError('')
    setBorrando(id)
    try {
      await platformApi.borrarCasillaCorreo(id)
      onCambio()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar la casilla.')
    } finally {
      setBorrando(null)
    }
  }

  if (editando) {
    return (
      <ModalShell title={actual ? actual.email : 'Nueva casilla'} onClose={onClose} cerrarAlClickAfuera={false} ancho={520}>
        <FormCasilla casilla={actual} onVolver={() => setEditando(null)} onGuardada={() => { onCambio(); setEditando(null) }} />
      </ModalShell>
    )
  }

  const iconBtn: React.CSSProperties = { ...btnGhostSm, width: 'var(--sa-boton-chico, 30px)', padding: 0, justifyContent: 'center' }

  return (
    <ModalShell title="Casillas y firmas" onClose={onClose} ancho={520}>
      <p className="sa-nota">El dominio de cada una tiene que estar verificado en Resend para que el correo salga.</p>
      {casillas.length === 0 ? (
        <Empty text="No hay casillas cargadas." />
      ) : (
        <div className="me-casillas">
          {casillas.map((c) => (
            <Renglon
              key={c.id}
              imagen={<Avatar nombre={c.name} persona size={38} />}
              titulo={c.email}
              detalle={<>{c.name}{c.jobTitle ? ` · ${c.jobTitle}` : ''}{c.verified === false && <span className="me-ambar"> · dominio sin verificar</span>}</>}
              derecha={puedeEditar && (
                <span className="sa-varios">
                  <button type="button" onClick={() => setEditando(c.id)} aria-label={`Editar ${c.email}`} className="ds-hover" style={iconBtn}><Pencil size={15} /></button>
                  <button type="button" onClick={() => void borrar(c.id)} disabled={borrando === c.id} aria-label={`Borrar ${c.email}`} className="ds-hover" style={iconBtn}><Trash2 size={15} /></button>
                </span>
              )}
            />
          ))}
        </div>
      )}
      {error && <p role="alert" className="sa-error" style={{ marginTop: 12 }}>{error}</p>}
      <div className="sa-acciones" style={{ marginTop: 18, justifyContent: 'space-between' }}>
        {puedeEditar
          ? <button type="button" onClick={() => setEditando('nueva')} className="ds-hover" style={btnGhost}><Plus size={15} strokeWidth={2} /> Agregar casilla</button>
          : <span />}
        <button type="button" onClick={onClose} className="ds-hover" style={btnPrimary}>Listo</button>
      </div>
    </ModalShell>
  )
}

// Las tarjetas de firma del equipo son de 1120 × 344 (3,3 a 1); un logo o una
// firma escaneada rara vez pasa de 2,5 a 1.
function esApaisada(file: File): Promise<boolean> {
  return new Promise((resolve) => {
    const src = URL.createObjectURL(file)
    const img = new Image()
    const listo = (valor: boolean) => { URL.revokeObjectURL(src); resolve(valor) }
    img.onload = () => listo(img.naturalHeight > 0 && img.naturalWidth / img.naturalHeight >= 2.5)
    img.onerror = () => listo(false)
    img.src = src
  })
}

function FormCasilla({ casilla, onVolver, onGuardada }: { casilla: CasillaCorreo | null; onVolver: () => void; onGuardada: () => void }) {
  const [v, setV] = useState<CasillaCorreoInput>(() => casilla
    ? { email: casilla.email, name: casilla.name, jobTitle: casilla.jobTitle ?? '', phone: casilla.phone ?? '', whatsapp: casilla.whatsapp ?? '', signatureImageUrl: casilla.signatureImageUrl, signatureBanner: casilla.signatureBanner }
    : VACIA)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const archivo = useRef<HTMLInputElement>(null)
  const campo = (k: 'email' | 'name' | 'jobTitle' | 'phone' | 'whatsapp') => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value }))

  async function subir(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setSubiendo(true)
    try {
      const [{ url }, apaisada] = await Promise.all([platformApi.subirImagenFirma(file), esApaisada(file)])
      // Una imagen bien apaisada es una tarjeta de firma, no un logo: se marca
      // sola como firma completa (se puede destildar).
      setV((x) => ({ ...x, signatureImageUrl: url, signatureBanner: apaisada }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir la imagen.')
    } finally {
      setSubiendo(false)
    }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!v.email.includes('@')) { setError('Escribí el email de la casilla.'); return }
    if (v.name.trim().length < 2) { setError('Escribí con qué nombre firma.'); return }
    setGuardando(true)
    try {
      if (casilla) await platformApi.editarCasillaCorreo(casilla.id, v)
      else await platformApi.crearCasillaCorreo(v)
      onGuardada()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la casilla.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="sa-formulario">
      <Field label="Email" hint="Desde acá sale el correo y acá llegan las respuestas.">
        <input type="email" value={v.email} onChange={campo('email')} placeholder="nombre@orbita.site" className="ds-field" style={inputStyle} />
      </Field>
      <Field label="Nombre" hint="El que ve quien recibe el correo, y el que va en la firma.">
        <input value={v.name} onChange={campo('name')} maxLength={60} className="ds-field" style={inputStyle} />
      </Field>
      <div className="sa-campos">
        <Field label="Cargo (opcional)">
          <input value={v.jobTitle ?? ''} onChange={campo('jobTitle')} maxLength={60} placeholder="CEO" className="ds-field" style={{ ...inputStyle, width: '100%' }} />
        </Field>
        <Field label="Teléfono (opcional)">
          <input value={v.phone ?? ''} onChange={campo('phone')} maxLength={40} className="ds-field" style={{ ...inputStyle, width: '100%' }} />
        </Field>
      </div>
      <Field label="WhatsApp (opcional)" hint="Con código de país, por ejemplo +54 9 3757 123456. Es el número del botón «Escribime por WhatsApp» de los correos de Seguimiento. Si lo dejás vacío, se usa el teléfono.">
        <input value={v.whatsapp ?? ''} onChange={campo('whatsapp')} maxLength={25} inputMode="tel" placeholder="+54 9 3757 123456" className="ds-field" style={inputStyle} />
      </Field>

      <div>
        <div style={{ fontSize: 14, fontWeight: 550, color: 'var(--color-text)', marginBottom: 7 }}>Imagen de la firma (opcional)</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {v.signatureImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={v.signatureImageUrl} alt="Imagen de la firma" style={{ ...(v.signatureBanner ? { width: '100%', height: 'auto' } : { height: 48, width: 'auto', maxWidth: 140 }), border: '1px solid var(--color-border)', borderRadius: 8, background: '#fff' }} />
          )}
          <input ref={archivo} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => void subir(e)} style={{ display: 'none' }} />
          <button type="button" onClick={() => archivo.current?.click()} disabled={subiendo} className="ds-hover" style={btnGhostSm}>
            {subiendo ? 'Subiendo…' : v.signatureImageUrl ? 'Cambiar' : 'Subir imagen'}
          </button>
          {v.signatureImageUrl && (
            <button type="button" onClick={() => setV((x) => ({ ...x, signatureImageUrl: null, signatureBanner: false }))} className="ds-hover" style={btnGhostSm}>Quitar</button>
          )}
        </div>
        <p className="sa-nota" style={{ marginTop: 7 }}>
          {v.signatureBanner
            ? 'La imagen se muestra a todo el ancho del correo y reemplaza al nombre, el cargo y el teléfono de arriba.'
            : 'Un logo o tu firma escaneada. Va a la izquierda del nombre, a 48 px de alto.'}
        </p>
        {v.signatureImageUrl && (
          <label className="sa-tilde" style={{ marginTop: 6 }}>
            <input type="checkbox" checked={v.signatureBanner} onChange={(e) => setV((x) => ({ ...x, signatureBanner: e.target.checked }))} />
            Usar la imagen como firma completa
          </label>
        )}
      </div>

      {error && <p role="alert" className="sa-error">{error}</p>}

      <div className="sa-acciones" style={{ marginTop: 8 }}>
        <button type="button" onClick={onVolver} className="ds-hover" style={btnGhost}>Volver</button>
        <button type="submit" disabled={guardando || subiendo} className="ds-hover" style={{ ...btnPrimary, ...(guardando || subiendo ? { opacity: 0.6, cursor: 'default' } : {}) }}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}
