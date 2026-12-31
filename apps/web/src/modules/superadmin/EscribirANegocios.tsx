import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, Send } from 'lucide-react'
import { platformApi, type FilaDeCartera, type ResultadoDeNegocio } from '@/lib/platform/api'
import { VentanaDeCorreo } from './Correo'
import { useFetch, ErrorBox, Loader, ModalShell, btnGhost, btnPrimary } from './ui'
import { VARIABLES, avisoDe, correoDe, enviarEnTandas, ponerVariable, queFalta, resumenDe, salio, seReintenta, ultimoCorreo } from './correoANegocios'

// Escribirle a los negocios desde la cartera (29/12/2026): a uno, desde su detalle, o a todos los que se están viendo
// (un grupo, una búsqueda), sin copiar direcciones. Se escribe una vez y cada negocio recibe su propio correo, con su
// nombre, su negocio y la dirección de su tienda donde se pongan; nadie ve a quién más se le escribió. Sale desde una
// casilla del equipo, con su firma, y queda en Correo → Enviados.
//
// A la izquierda se escribe y a la derecha se ve cómo le llega a uno de ellos, armado por la API con el mismo código
// que el envío. Las reglas (a qué dirección va, el tope del día, que no se repita) están en la API:
// apps/api/src/platform/correo/a-negocios.ts. Lo que se decide acá sin dibujar, en correoANegocios.ts.

const CLAVE_BORRADOR = 'orbita:superadmin:correo-a-negocios'
type Borrador = { asunto: string; cuerpo: string }

/** Lo escrito sobrevive a cerrar el cuadro sin querer (Escape, la cruz): se guarda en este navegador hasta que sale. */
function leerBorrador(): Borrador {
  try {
    const b = JSON.parse(window.localStorage.getItem(CLAVE_BORRADOR) ?? 'null') as Partial<Borrador> | null
    return { asunto: typeof b?.asunto === 'string' ? b.asunto : '', cuerpo: typeof b?.cuerpo === 'string' ? b.cuerpo : '' }
  } catch {
    return { asunto: '', cuerpo: '' }
  }
}
function guardarBorrador(b: Borrador) {
  try {
    if (b.asunto || b.cuerpo) window.localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(b))
    else window.localStorage.removeItem(CLAVE_BORRADOR)
  } catch { /* sin almacenamiento no hay borrador, nada más */ }
}

const negocios = (n: number) => (n === 1 ? '1 negocio' : `${n.toLocaleString('es-AR')} negocios`)

export function EscribirANegocios({ candidatos, adminEmail, onCerrar, onEnviado }: {
  /** De quiénes se parte: uno (desde su detalle) o los que se estaban viendo en la lista. */
  candidatos: FilaDeCartera[]
  adminEmail: string
  onCerrar: () => void
  /** Salió al menos uno. Con `aviso`, salió todo y el cuadro se cierra; sin él, quedó abierto con lo que no salió. */
  onEnviado: (aviso: { texto: string; tono: 'green' | 'amber' } | null) => void
}) {
  const uno = candidatos.length === 1
  const conCorreo = candidatos.filter((f) => correoDe(f))
  const sinCorreo = candidatos.length - conCorreo.length

  const { data: casillas, error: errorCasillas } = useFetch(() => platformApi.correoCasillas(), [])
  const [vuelta, setVuelta] = useState(0)
  const { data: cupo } = useFetch(() => platformApi.correoCupo(), [vuelta])

  // Por defecto, la casilla de quien está usando el panel; si no tiene una, la primera.
  const [elegida, setElegida] = useState('')
  const casilla = casillas?.find((c) => c.id === elegida) ?? casillas?.find((c) => c.email === adminEmail.trim().toLowerCase()) ?? casillas?.[0] ?? null
  const senderId = casilla?.id ?? ''

  const [elegidos, setElegidos] = useState<Set<string>>(() => new Set(candidatos.filter((f) => correoDe(f)).map((f) => f.id)))
  const destinatarios = conCorreo.filter((f) => elegidos.has(f.id))
  const [verLista, setVerLista] = useState(false)

  const [inicial] = useState(leerBorrador)
  const [asunto, setAsunto] = useState(inicial.asunto)
  const [cuerpo, setCuerpo] = useState(inicial.cuerpo)
  useEffect(() => { guardarBorrador({ asunto, cuerpo }) }, [asunto, cuerpo])

  // La vista previa muestra cómo le llega a uno de los elegidos: el primero, o el que se elija.
  const [muestra, setMuestra] = useState('')
  const muestraId = destinatarios.some((f) => f.id === muestra) ? muestra : (destinatarios[0]?.id ?? '')
  const [vista, setVista] = useState<{ de: string; para: string | null; asunto: string; html: string } | null>(null)
  const turno = useRef(0)
  useEffect(() => {
    if (!senderId || !muestraId) return
    const mio = ++turno.current
    const t = setTimeout(() => {
      platformApi.correoANegocioVistaPrevia({ senderId, businessId: muestraId, subject: asunto, body: cuerpo })
        .then((r) => { if (turno.current === mio) setVista({ de: muestraId, para: r.to, asunto: r.subject, html: r.html }) })
        .catch(() => {})
    }, 400)
    return () => clearTimeout(t)
  }, [senderId, muestraId, asunto, cuerpo])

  const [paso, setPaso] = useState<'escribir' | 'confirmar' | 'enviando' | 'listo'>('escribir')
  const [error, setError] = useState('')
  const [hechos, setHechos] = useState<ResultadoDeNegocio[]>([])
  const [enCurso, setEnCurso] = useState(0)
  const detener = useRef(false)
  const [deteniendo, setDeteniendo] = useState(false)
  const ocupado = paso === 'enviando'
  // «Detener» corta antes de la tanda que sigue: lo que ya salió, salió, y al terminar se ve qué faltó. Cerrar el
  // cuadro en pleno envío (la cruz, Escape, atrás en el teléfono) es eso mismo: no sigue mandando por detrás.
  function pedirQueSeDetenga() {
    detener.current = true
    setDeteniendo(true)
  }
  useEffect(() => () => { detener.current = true }, [])

  // Una variable va al campo donde se estaba escribiendo (el asunto o el mensaje), en el lugar del cursor.
  const refAsunto = useRef<HTMLInputElement>(null)
  const refCuerpo = useRef<HTMLTextAreaElement>(null)
  const ultimoCampo = useRef<'asunto' | 'cuerpo'>('cuerpo')
  const cursorPendiente = useRef<{ campo: 'asunto' | 'cuerpo'; en: number } | null>(null)
  function poner(clave: string) {
    const cual = ultimoCampo.current
    const campo = cual === 'asunto' ? refAsunto.current : refCuerpo.current
    const valor = cual === 'asunto' ? asunto : cuerpo
    const tope = cual === 'asunto' ? 200 : 20000
    const r = ponerVariable(valor, campo?.selectionStart ?? valor.length, campo?.selectionEnd ?? valor.length, clave)
    if (r.texto.length > tope) return
    setError('')
    if (cual === 'asunto') setAsunto(r.texto)
    else setCuerpo(r.texto)
    cursorPendiente.current = { campo: cual, en: r.cursor }
  }
  // Al cambiarle el texto desde afuera, el navegador manda el cursor al final: se lo deja después de lo que se puso,
  // antes de que se dibuje, para seguir escribiendo desde ahí.
  useLayoutEffect(() => {
    const p = cursorPendiente.current
    if (!p) return
    cursorPendiente.current = null
    const campo = p.campo === 'asunto' ? refAsunto.current : refCuerpo.current
    campo?.focus()
    campo?.setSelectionRange(p.en, p.en)
  })

  function alternar(id: string) {
    setError('')
    setElegidos((antes) => {
      const ahora = new Set(antes)
      if (!ahora.delete(id)) ahora.add(id)
      return ahora
    })
  }

  function revisar() {
    setError('')
    if (!senderId) { setError('Elegí desde qué casilla sale.'); return }
    const falta = queFalta({ elegidos: destinatarios.length, asunto, cuerpo, quedan: cupo?.quedan ?? null })
    if (falta) { setError(falta); return }
    // A uno solo sale directo; a varios se pregunta antes, con el número a la vista.
    if (destinatarios.length === 1) void enviar()
    else setPaso('confirmar')
  }

  async function enviar() {
    const ids = destinatarios.map((f) => f.id)
    detener.current = false
    setDeteniendo(false)
    setHechos([])
    setEnCurso(ids.length)
    setPaso('enviando')
    const resultados = await enviarEnTandas({
      ids,
      enviar: (tanda) => platformApi.enviarCorreoANegocios({ senderId, businessIds: tanda, subject: asunto.trim(), body: cuerpo }),
      alAvanzar: setHechos,
      seguir: () => !detener.current,
      pausaMs: 400,
    })
    setHechos(resultados)
    setVuelta((n) => n + 1)
    if (resultados.every(salio)) {
      guardarBorrador({ asunto: '', cuerpo: '' })
      const primero = destinatarios[0]
      onEnviado(avisoDe(resultados, resultados.length === 1 ? (primero?.owner?.name ?? primero?.name) : undefined))
      return
    }
    if (resultados.some(salio)) onEnviado(null)
    setPaso('listo')
  }

  /** Vuelve al correo con los que no salieron ya elegidos, para corregirlo o mandarlo de nuevo. */
  function seguirConLosQueFaltan() {
    setElegidos(new Set(hechos.filter(seReintenta).map((r) => r.businessId)))
    setError('')
    setPaso('escribir')
  }

  const idLista = useId()
  const idMuestra = useId()
  const nombreDe = (id: string) => candidatos.find((f) => f.id === id)?.name ?? 'Un negocio'
  const elDeLaMuestra = destinatarios.find((f) => f.id === muestraId)
  const titulo = uno ? `Correo a ${candidatos[0].name}` : `Correo a ${negocios(paso === 'listo' ? hechos.length : destinatarios.length)}`
  const ahora = new Date()

  if (paso === 'listo') {
    const resumen = resumenDe(hechos)
    const noSalieron = hechos.filter((r) => !salio(r))
    const faltan = hechos.filter(seReintenta).length
    return (
      <ModalShell title={titulo} onClose={onCerrar} cerrarAlClickAfuera={false} ancho={520}>
        <div className="ca-salio">
          <p className="ca-salio-titulo" role="status">{resumen.titulo}</p>
          {resumen.salieron > 0 && <p className="sa-nota">Los que salieron quedaron en Correo → Enviados.</p>}
          <h4>{noSalieron.length === 1 ? 'El que no salió' : `Los ${noSalieron.length} que no salieron`}</h4>
          <ul className="ca-no-salieron">
            {noSalieron.map((r) => (
              <li key={r.businessId}><b>{r.negocio ?? nombreDe(r.businessId)}</b><span>{r.error ?? 'No salió'}</span></li>
            ))}
          </ul>
          <div className="sa-acciones">
            {faltan > 0 && (
              <button type="button" onClick={seguirConLosQueFaltan} className="ds-hover" style={btnGhost}>
                {faltan === 1 ? 'Seguir con el que falta' : `Seguir con los ${faltan} que faltan`}
              </button>
            )}
            <button type="button" onClick={onCerrar} className="ds-hover" style={btnPrimary}>Listo</button>
          </div>
        </div>
      </ModalShell>
    )
  }

  return (
    <ModalShell title={titulo} onClose={ocupado ? pedirQueSeDetenga : onCerrar} cerrarAlClickAfuera={false} ancho={1040}>
      {errorCasillas ? (
        <ErrorBox msg="No se pudo cargar el correo. Si la API se actualizó hace poco, probá de nuevo en unos minutos." />
      ) : !casillas ? (
        <Loader />
      ) : casillas.length === 0 ? (
        <ErrorBox msg="No hay casillas de correo. Un superadmin puede crear una en Correo → Casillas y firmas." />
      ) : conCorreo.length === 0 ? (
        <ErrorBox msg={uno ? 'Este negocio no tiene un email cargado: ni el de su dueña o dueño ni uno de contacto en su tienda.' : 'Ninguno de estos negocios tiene un email cargado.'} />
      ) : (
        <div className="me-escribir ca-escribir">
          <div className="sa-redactar">
            <label className="sa-redactar-fila">
              <span>Desde</span>
              <select value={senderId} disabled={ocupado} onChange={(e) => { setError(''); setElegida(e.target.value) }}>
                {casillas.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}
              </select>
              {casilla?.verified === false && (
                <small role="status" data-tono="amber">El dominio de esta casilla no está verificado: lo que mandes desde acá va a ser rechazado.</small>
              )}
            </label>

            {uno ? (
              <label className="sa-redactar-fila">
                <span>Para</span>
                <input readOnly value={[candidatos[0].owner?.name, correoDe(candidatos[0])].filter(Boolean).join(' · ')} />
              </label>
            ) : (
              <div className="sa-redactar-fila ca-para">
                <span>Para</span>
                <button type="button" aria-expanded={verLista} aria-controls={idLista} disabled={ocupado} onClick={() => setVerLista((v) => !v)}>
                  <b>{negocios(destinatarios.length)}</b>
                  <span>{verLista ? 'Ocultar' : 'Ver y elegir'}<ChevronDown size={15} strokeWidth={2} aria-hidden="true" /></span>
                </button>
                {sinCorreo > 0 && !verLista && <small>{sinCorreo === 1 ? 'Hay 1 que no tiene un email cargado: a ese no le llega.' : `Hay ${sinCorreo} que no tienen un email cargado: a esos no les llega.`}</small>}
              </div>
            )}
            {!uno && verLista && (
              <div id={idLista} className="ca-lista" role="group" aria-label="A quiénes les llega">
                <div className="ca-lista-cab">
                  <button type="button" className="cl-texto" disabled={ocupado} onClick={() => { setError(''); setElegidos(new Set(conCorreo.map((f) => f.id))) }}>Todos</button>
                  <button type="button" className="cl-texto" disabled={ocupado} onClick={() => { setError(''); setElegidos(new Set()) }}>Ninguno</button>
                </div>
                <ul>
                  {candidatos.map((f) => {
                    const correo = correoDe(f)
                    const antes = ultimoCorreo(f.ultimoCorreo, ahora)
                    return (
                      <li key={f.id}>
                        <label className="sa-tilde">
                          <input type="checkbox" checked={elegidos.has(f.id)} disabled={!correo || ocupado} onChange={() => alternar(f.id)} />
                          <span>
                            <b>{f.name}</b>
                            <small>{correo ? [f.owner?.name, correo].filter(Boolean).join(' · ') : 'No tiene un email cargado'}</small>
                            {antes && <small data-antes="">{antes}</small>}
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            <label className="sa-redactar-fila">
              <span>Asunto</span>
              <input ref={refAsunto} value={asunto} disabled={ocupado} maxLength={200} onFocus={() => { ultimoCampo.current = 'asunto' }} onChange={(e) => { setError(''); setAsunto(e.target.value) }} />
            </label>
            <textarea
              ref={refCuerpo}
              aria-label="Mensaje"
              value={cuerpo}
              disabled={ocupado}
              maxLength={20000}
              rows={11}
              placeholder={uno ? 'Escribí el mensaje. La firma se agrega sola.' : 'Escribí el mensaje una sola vez. La firma se agrega sola.'}
              onFocus={() => { ultimoCampo.current = 'cuerpo' }}
              onChange={(e) => { setError(''); setCuerpo(e.target.value) }}
            />
            <div className="ca-variables">
              <span>{uno ? 'Se completa solo:' : 'Se completa solo para cada uno:'}</span>
              {VARIABLES.map((v) => (
                // Con el mouse el foco no sale del campo: lo que se escriba enseguida sigue yendo ahí.
                <button key={v.clave} type="button" title={v.es} disabled={ocupado} onMouseDown={(e) => e.preventDefault()} onClick={() => poner(v.clave)}>{v.texto}</button>
              ))}
            </div>
            <p className="sa-nota">
              {uno ? 'Le llega con la firma de la casilla, y su respuesta vuelve a esa casilla.' : 'Cada negocio recibe su propio correo, con la firma de la casilla. Las respuestas vuelven a esa casilla.'}
              {cupo && cupo.quedan <= 20 && <> Hoy {cupo.quedan === 1 ? 'queda 1 correo' : `quedan ${cupo.quedan} correos`} de los {cupo.tope} del día.</>}
            </p>
          </div>

          <div className="me-escribir-pie">
            {error && <ErrorBox msg={error} />}
            {paso === 'enviando' ? (
              <div className="ca-avance" role="status" aria-live="polite">
                <p><b>{deteniendo ? 'Deteniendo…' : 'Enviando…'}</b> {hechos.length} de {enCurso}</p>
                <progress value={hechos.length} max={Math.max(1, enCurso)} />
                {enCurso > 1 && <button type="button" className="cl-texto" disabled={deteniendo} onClick={pedirQueSeDetenga}>Detener</button>}
              </div>
            ) : paso === 'confirmar' ? (
              <>
                <p className="ca-confirmar" role="status">
                  <b>Les vas a escribir a {negocios(destinatarios.length)}.</b> Cada uno recibe su propio correo: no ven a quién más le escribiste.
                </p>
                <div className="sa-acciones">
                  <button type="button" onClick={() => setPaso('escribir')} className="ds-hover" style={btnGhost}>Volver</button>
                  <button type="button" onClick={() => void enviar()} className="ds-hover" style={btnPrimary}>
                    <Send size={15} strokeWidth={2} aria-hidden="true" /> Sí, enviar los {destinatarios.length}
                  </button>
                </div>
              </>
            ) : (
              <div className="sa-acciones">
                <button type="button" onClick={onCerrar} className="ds-hover" style={btnGhost}>Cancelar</button>
                <button type="button" onClick={revisar} disabled={destinatarios.length === 0} className="ds-hover" style={btnPrimary}>
                  <Send size={15} strokeWidth={2} aria-hidden="true" /> {destinatarios.length > 1 ? `Enviar a ${negocios(destinatarios.length)}` : 'Enviar correo'}
                </button>
              </div>
            )}
          </div>

          <div className="me-escribir-vista">
            {destinatarios.length > 1 ? (
              <div className="ca-muestra">
                <label htmlFor={idMuestra}>Así le llega a</label>
                <select id={idMuestra} value={muestraId} onChange={(e) => setMuestra(e.target.value)}>
                  {destinatarios.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
            ) : (
              <h4>Vista previa</h4>
            )}
            <VentanaDeCorreo
              asunto={vista?.de === muestraId ? vista.asunto.trim() : ''}
              nombre={casilla?.name ?? ''}
              email={casilla?.email ?? ''}
              para={(vista?.de === muestraId ? vista.para : null) ?? (elDeLaMuestra ? correoDe(elDeLaMuestra) : null) ?? ''}
            >
              {vista && muestraId ? <iframe title="Vista previa del correo" srcDoc={vista.html} className="sa-hoja" /> : destinatarios.length === 0 ? <p className="sa-nota ca-sin-nadie">Elegí al menos un negocio para ver cómo le llega.</p> : <Loader />}
            </VentanaDeCorreo>
          </div>
        </div>
      )}
    </ModalShell>
  )
}
