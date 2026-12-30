import { useCallback, useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { platformApi, PlatformApiError, type CaptacionEstado } from '@/lib/platform/api'
import { Card, Loader, ErrorBox, btnGhost, inputStyle } from './ui'
import { Numero } from './contenidoUi'

// Marketing → WhatsApp → «Captación de tiendas» (docs/marketing/CAPTACION-WHATSAPP.md): las tiendas de la lista de leads que
// dieron permiso reciben, desde el número de Órbita, un primer mensaje y un solo segundo mensaje, en lotes. Arranca apagada.

const ESTADO_PLANTILLA: Record<string, string> = {
  APPROVED: 'aprobado por Meta',
  PENDING: 'en revisión de Meta',
  IN_APPEAL: 'en revisión de Meta',
  REJECTED: 'rechazado por Meta',
  PAUSED: 'pausado por Meta',
  DISABLED: 'desactivado por Meta',
}

export function CaptacionWhatsapp() {
  const [estado, setEstado] = useState<CaptacionEstado | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [porDia, setPorDia] = useState(10)
  const [ocupado, setOcupado] = useState(false)

  const aplicar = useCallback((e: CaptacionEstado | null) => {
    setEstado(e)
    if (e) setPorDia(e.porDia)
  }, [])
  useEffect(() => {
    platformApi.waCaptacion()
      .then(aplicar)
      .catch((e) => setError(e instanceof PlatformApiError ? e.message : 'No se pudo cargar la captación'))
  }, [aplicar])

  async function hacer(accion: () => Promise<CaptacionEstado | null>) {
    setOcupado(true)
    setError(null)
    try {
      aplicar(await accion())
    } catch (e) {
      setError(e instanceof PlatformApiError ? e.message : 'No se pudo guardar')
    } finally {
      setOcupado(false)
    }
  }

  const andando = !!estado?.activa && !estado.pausa
  return (
    <Card title="Captación de tiendas">
      {!estado && !error && <Loader />}
      {error && <div style={{ marginBottom: 14 }}><ErrorBox msg={error} /></div>}
      {estado && (
        <div className="mk-ajustes">
          {estado.pausa && <ErrorBox msg={`Se frenó sola: ${estado.pausa}`} />}

          <div>
            <div className="sa-varios">
              <label htmlFor="captacion-por-dia" className="mk-por-tanda">Mensajes por tanda</label>
              <input id="captacion-por-dia" type="number" min={1} max={30} value={porDia} onChange={(e) => setPorDia(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} className="ds-field" style={{ ...inputStyle, width: 84 }} />
              {andando ? (
                <>
                  <button type="button" className="ds-hover" style={btnGhost} disabled={ocupado || porDia === estado.porDia} onClick={() => hacer(() => platformApi.waCaptacionGuardar({ activa: true, porDia }))}>Guardar</button>
                  <button type="button" className="ds-hover" style={btnGhost} disabled={ocupado} onClick={() => hacer(() => platformApi.waCaptacionGuardar({ activa: false, porDia }))}>Apagar</button>
                </>
              ) : (
                <button type="button" className="ds-hover" style={btnGhost} disabled={ocupado || !estado.botListo} onClick={() => hacer(() => platformApi.waCaptacionGuardar({ activa: true, porDia }))}>
                  Prender
                </button>
              )}
            </div>
            <p className="sa-nota" style={{ marginTop: 10 }}>
              {estado.botListo
                ? 'Sale de lunes a sábado en dos tandas, a las 9 y a las 17, de a uno. Los domingos no sale nada. Cada 40 mensajes espera un día las respuestas, sigue sola y manda el resultado por correo. Se frena sola si 2 de 20 piden la baja o si Meta baja la calidad del número.'
                : 'Para prenderla, primero tiene que estar Orbi atendiendo a los clientes en este número.'}
            </p>
          </div>

          <div>
            <div className="mk-numeros">
              <Numero principal etiqueta="Contactadas en total" valor={String(estado.totales.enviados)} />
              <Numero etiqueta="Enviados hoy" valor={String(estado.enviadosHoy)} />
              {estado.lote && <Numero etiqueta="Lote actual" valor={`${estado.lote.enviados} de ${estado.lote.de}`} />}
              {estado.porSegunda !== undefined && <Numero etiqueta="Para el segundo mensaje" valor={String(estado.porSegunda)} />}
              <Numero etiqueta="Con permiso, por escribir" valor={String(estado.conPermiso)} />
              {estado.sinPermiso > 0 && <Numero etiqueta="Sin permiso cargado" valor={String(estado.sinPermiso)} />}
            </div>
            <p className="sa-nota mk-bajo-numeros">
              De las contactadas, {estado.totales.respondieron} respondieron, {estado.totales.tiendas} crearon su tienda, {estado.totales.bajas} pidieron la baja y a {estado.totales.noLlego} no les llegó.
            </p>
          </div>

          {estado.proximos.length > 0 && (
            <div>
              <h3 className="sa-subtitulo">Las próximas, por puntaje</h3>
              <ul className="mk-proximas">
                {estado.proximos.map((p) => (
                  <li key={p.id} className="sa-renglon">
                    <div><b>{p.negocio}</b><small>{p.localidad}{p.telefono ? ` · ${p.telefono}` : ''}</small></div>
                    {p.puntaje !== undefined && <span className="sa-hora">{p.puntaje} de 100</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className="sa-subtitulo">Los mensajes que salen</h3>
            <div className="mk-plegables mk-mensajes-tipo">
              {[
                { titulo: 'Primer mensaje: salen parejo, la que menos salió', mensajes: estado.mensajes },
                { titulo: 'Segundo mensaje, a los 5 días, a quien no contestó', mensajes: estado.segundos ?? [] },
                { titulo: 'A quien ya tiene página web: este en lugar de los otros, una sola vez', mensajes: estado.conWeb ?? [] },
                { titulo: 'Después de la demo, de una tienda real o de la muestra: antes de las 24 h sale como mensaje común (gratis); esta plantilla, solo si ya pasaron', mensajes: estado.cierres ?? [] },
              ].filter((g) => g.mensajes.length > 0).map((g) => (
                <details key={g.titulo}>
                  <summary>{g.titulo}<ChevronDown size={16} aria-hidden="true" /></summary>
                  {g.mensajes.map((m) => (
                    <div key={m.id} className="mk-globo">
                      <p>{m.texto}<small>{estado.pie}</small></p>
                      <small>{m.id}: {ESTADO_PLANTILLA[m.estado ?? ''] ?? 'todavía sin pedir a Meta'}</small>
                    </div>
                  ))}
                </details>
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
