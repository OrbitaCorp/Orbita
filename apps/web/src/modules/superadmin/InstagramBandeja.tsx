import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { platformApi, PlatformApiError, type IgConversacion, type IgMensaje } from '@/lib/platform/api'
import { Foto, Card, Loader, Empty, btnPrimary, inputStyle } from './ui'
import type { CharlaPedida } from './avisos/datos'

// La bandeja de mensajes directos de Instagram de la empresa (@orbita.site), dentro de Marketing → Instagram.
// Lista de conversaciones a la izquierda, la charla y la caja de respuesta a la derecha; en pantallas angostas se
// ve de a una (la lista, o la charla con un botón para volver). Se actualiza sola cada 20 segundos.
//
// Contestar sale por Instagram con el mismo servicio de la bandeja de los negocios (apps/api/src/marketing/
// instagram-bandeja.service.ts): Instagram solo deja contestar dentro de las 24 horas del último mensaje de la persona.
// Es de superadmin: son conversaciones privadas con gente de afuera.

const REFRESCO_MS = 20_000
const MAX_TEXTO = 1000

const mismoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString()
function fechaCorta(iso: string): string {
  const d = new Date(iso)
  return mismoDia(d, new Date())
    ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })
}

export function InstagramBandeja({ permitido, onCambio, pedida = null }: { permitido: boolean; onCambio?: () => void; pedida?: CharlaPedida | null }) {
  const [lista, setLista] = useState<IgConversacion[] | null>(null)
  const [errorLista, setErrorLista] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [mensajes, setMensajes] = useState<IgMensaje[] | null>(null)
  const [cargandoHilo, setCargandoHilo] = useState(false)
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState('')
  const [reactivando, setReactivando] = useState(false)
  const fin = useRef<HTMLDivElement>(null)

  const cargarLista = useCallback(async () => {
    try {
      setLista(await platformApi.igConversaciones())
      setErrorLista('')
    } catch (e) {
      setErrorLista(e instanceof PlatformApiError && e.status === 404 ? 'No se encontró el negocio al que está conectada la cuenta.' : 'No se pudieron cargar los mensajes.')
    }
  }, [])

  const cargarHilo = useCallback(async (id: string, silencioso: boolean) => {
    if (!silencioso) setCargandoHilo(true)
    try {
      setMensajes(await platformApi.igMensajes(id))
      // Abrir una conversación la marca leída: se refresca la lista para que desaparezca el punto.
      void cargarLista()
      onCambio?.()
    } catch {
      if (!silencioso) setMensajes([])
    } finally {
      if (!silencioso) setCargandoHilo(false)
    }
  }, [cargarLista, onCambio])

  useEffect(() => { if (permitido) void cargarLista() }, [permitido, cargarLista])

  // Se actualiza sola, pero solo con la pestaña a la vista.
  useEffect(() => {
    if (!permitido) return
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void cargarLista()
      if (abierta) void cargarHilo(abierta, true)
    }, REFRESCO_MS)
    return () => clearInterval(id)
  }, [permitido, abierta, cargarLista, cargarHilo])

  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }) }, [mensajes?.length, abierta])

  const abrir = (id: string) => {
    setAbierta(id); setMensajes(null); setTexto(''); setErrorEnvio('')
    void cargarHilo(id, false)
  }

  // La que pide un aviso del teléfono: se abre una vez.
  const atendida = useRef<CharlaPedida | null>(null)
  useEffect(() => {
    if (!permitido || !pedida || atendida.current === pedida) return
    atendida.current = pedida
    abrir(pedida.charla)
  }, [permitido, pedida]) // eslint-disable-line react-hooks/exhaustive-deps

  const enviar = async () => {
    const t = texto.trim()
    if (!abierta || !t || enviando) return
    setEnviando(true); setErrorEnvio('')
    try {
      const nuevo = await platformApi.igResponder(abierta, t)
      setMensajes((m) => [...(m ?? []), nuevo])
      setTexto('')
      void cargarLista()
    } catch (e) {
      setErrorEnvio(e instanceof PlatformApiError ? e.message : 'No se pudo enviar el mensaje.')
    } finally {
      setEnviando(false)
    }
  }

  // La charla estaba en manos del equipo: el bot de ventas vuelve a contestar ahí.
  const reactivarBot = async (id: string) => {
    setReactivando(true)
    try {
      await platformApi.igReactivarBot(id)
      await cargarLista()
    } catch (e) {
      setErrorEnvio(e instanceof PlatformApiError ? e.message : 'No se pudo reactivar el bot.')
    } finally {
      setReactivando(false)
    }
  }

  if (!permitido) {
    return <Card title="Mensajes directos"><Empty text="Solo los superadmin pueden ver y contestar los mensajes de la cuenta de la empresa." /></Card>
  }

  const actual = lista?.find((c) => c.id === abierta) ?? null
  const sinLeer = (lista ?? []).filter((c) => c.sinLeer).length

  return (
    <Card
      title="Mensajes directos"
      subtitle={sinLeer > 0 ? `${sinLeer} ${sinLeer === 1 ? 'conversación sin leer' : 'conversaciones sin leer'}` : undefined}
      noPad
    >
      <div className="mk-bandeja" data-abierta={abierta ? 'true' : 'false'}>
        <div className="mk-charlas" role="list" aria-label="Conversaciones de Instagram">
          {errorLista && !lista ? <div className="sa-vacia" style={{ color: 'var(--color-error)' }}>{errorLista}</div>
            : !lista ? <Loader />
            : lista.length === 0 ? <div className="sa-vacia">Todavía no hay mensajes. Cuando alguien le escriba a la cuenta, la conversación va a aparecer acá.</div>
            : lista.map((c) => (
              <button
                key={c.id}
                type="button"
                role="listitem"
                className="mk-charla"
                data-sin-leer={c.sinLeer ? '' : undefined}
                aria-current={c.id === abierta}
                aria-label={`${c.nombre}${c.sinLeer ? ', sin leer' : ''}`}
                onClick={() => abrir(c.id)}
              >
                <Foto nombre={c.nombre} url={c.avatar} size={40} />
                <span>
                  <span><b>{c.nombre}</b><small>{fechaCorta(c.ultimo?.fecha ?? c.actualizadaEl)}</small></span>
                  <span>
                    <em>{c.ultimo ? `${c.ultimo.esMio ? 'Vos: ' : ''}${c.ultimo.texto}` : 'Sin mensajes'}</em>
                    {c.bot?.enManosDelEquipo && <small>Equipo</small>}
                    {c.sinLeer && <i aria-hidden="true" />}
                  </span>
                </span>
              </button>
            ))}
        </div>

        <div className="mk-hilo">
          {!abierta ? (
            <div className="mk-hilo-vacio">Elegí una conversación para leerla y contestar.</div>
          ) : (
            <>
              <div className="mk-hilo-cab">
                <button type="button" className="mk-volver" onClick={() => setAbierta(null)} aria-label="Volver a la lista"><ArrowLeft size={20} /></button>
                {actual && <Foto nombre={actual.nombre} url={actual.avatar} size={36} />}
                <div><b>{actual?.nombre ?? 'Conversación'}</b><small>Instagram</small></div>
              </div>
              {actual?.bot?.enManosDelEquipo && (
                <div role="status" className="mk-hilo-aviso">
                  <span>{actual.bot.motivo ?? 'El bot no contesta en esta charla.'}</span>
                  {permitido && (
                    <button type="button" onClick={() => void reactivarBot(actual.id)} disabled={reactivando} className="mk-texto">
                      {reactivando ? 'Reactivando…' : 'Volver a activar el bot'}
                    </button>
                  )}
                </div>
              )}

              <div className="mk-mensajes" aria-live="polite">
                {cargandoHilo || !mensajes ? <Loader />
                  : mensajes.length === 0 ? <div className="mk-hilo-vacio">Sin mensajes.</div>
                  : mensajes.map((m) => (
                    <div key={m.id} className="mk-globo" data-mio={m.sender === 'STORE' ? '' : undefined}>
                      <p>{m.text}</p>
                      <small>{fechaCorta(m.createdAt)}</small>
                    </div>
                  ))}
                <div ref={fin} className="mk-fin" />
              </div>

              <div className="mk-responder">
                {errorEnvio && <div role="alert" className="sa-aviso" data-tono="red">{errorEnvio}</div>}
                <div>
                  <textarea
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void enviar() } }}
                    maxLength={MAX_TEXTO}
                    rows={2}
                    placeholder="Escribí una respuesta…"
                    aria-label="Respuesta"
                    className="ds-field"
                    style={{ ...inputStyle, height: 'auto', minHeight: 48, padding: '11px 14px', lineHeight: 1.45, resize: 'none', flex: 1 }}
                  />
                  <button type="button" onClick={enviar} disabled={!texto.trim() || enviando} style={btnPrimary}>
                    {enviando ? 'Enviando…' : 'Enviar'}
                  </button>
                </div>
                <p className="sa-nota">Instagram solo deja contestar dentro de las 24 horas del último mensaje de la persona. <span className="sa-solo-compu">Enter envía; Shift + Enter hace un salto de línea.</span></p>
              </div>
            </>
          )}
        </div>
      </div>
    </Card>
  )
}
