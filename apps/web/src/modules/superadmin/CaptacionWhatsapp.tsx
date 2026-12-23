import { useCallback, useEffect, useState } from 'react'
import { platformApi, PlatformApiError, type CaptacionEstado } from '@/lib/platform/api'
import { Card, Loader, ErrorBox, btnGhostSm, btnPrimary, inputStyle } from './ui'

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
  const texto = { fontSize: 13.5, color: 'var(--color-body)', lineHeight: 1.6 } as const
  const suave = { fontSize: 12.5, color: 'var(--color-muted)' } as const

  return (
    <Card title="Captación de tiendas" subtitle="Mensajes diarios a las tiendas de la lista.">
      {!estado && !error && <Loader />}
      {error && <div style={{ marginBottom: 12 }}><ErrorBox msg={error} /></div>}
      {estado && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {estado.pausa && (/^Terminó el lote/.test(estado.pausa) ? <div style={texto}>{estado.pausa} Para mandar otro, prendela.</div> : <ErrorBox msg={`Se frenó sola: ${estado.pausa}`} />)}
          {[
            { titulo: 'Primer mensaje: salen parejo, la que menos salió', mensajes: estado.mensajes },
            { titulo: 'Segundo mensaje, a los 5 días, a quien no contestó', mensajes: estado.segundos ?? [] },
            { titulo: 'A quien ya tiene página web: este en lugar de los otros, una sola vez', mensajes: estado.conWeb ?? [] },
            { titulo: 'Después de la demo, de una tienda real o de la muestra: antes de las 24 h sale como mensaje común (gratis); esta plantilla, solo si ya pasaron', mensajes: estado.cierres ?? [] },
          ].filter((g) => g.mensajes.length > 0).map((g) => (
          <div key={g.titulo} style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520 }}>
            <div style={suave}>{g.titulo}</div>
            {g.mensajes.map((m) => (
              <div key={m.id} style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--color-text)', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--color-border)', background: 'var(--color-surface)' }}>
                {m.texto}
                <div style={{ ...suave, marginTop: 8 }}>{estado.pie}</div>
                <div style={{ ...suave, marginTop: 4 }}>{m.id}: {ESTADO_PLANTILLA[m.estado ?? ''] ?? 'todavía sin pedir a Meta'}</div>
              </div>
            ))}
          </div>
          ))}
          <div style={texto}>
            <div>Con permiso, por escribir: <b style={{ color: 'var(--color-text)' }}>{estado.conPermiso}</b>{estado.sinPermiso > 0 ? `. Sin permiso cargado: ${estado.sinPermiso}` : ''}</div>
            {estado.porSegunda !== undefined && <div>Para el segundo mensaje: <b style={{ color: 'var(--color-text)' }}>{estado.porSegunda}</b></div>}
            {estado.lote && <div>Lote actual: <b style={{ color: 'var(--color-text)' }}>{estado.lote.enviados}</b> de {estado.lote.de}</div>}
            <div>Enviados hoy: <b style={{ color: 'var(--color-text)' }}>{estado.enviadosHoy}</b></div>
            <div>En total: {estado.totales.enviados} contactadas, {estado.totales.respondieron} respondieron, {estado.totales.tiendas} crearon su tienda, {estado.totales.bajas} pidieron la baja, {estado.totales.noLlego} no les llegó</div>
          </div>

          {estado.proximos.length > 0 && (
            <div>
              <div style={{ ...suave, marginBottom: 6 }}>Las próximas, por puntaje</div>
              <ul style={{ ...texto, margin: 0, paddingLeft: 18 }}>
                {estado.proximos.map((p) => <li key={p.id}>{p.negocio} · {p.localidad}{p.telefono ? ` · ${p.telefono}` : ''}{p.puntaje !== undefined ? ` · ${p.puntaje} de 100` : ''}</li>)}
              </ul>
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="captacion-por-dia" style={texto}>Mensajes por tanda</label>
            <input id="captacion-por-dia" type="number" min={1} max={30} value={porDia} onChange={(e) => setPorDia(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} style={{ ...inputStyle, width: 90 }} />
            {andando ? (
              <>
                <button type="button" className="ds-hover" style={btnGhostSm} disabled={ocupado || porDia === estado.porDia} onClick={() => hacer(() => platformApi.waCaptacionGuardar({ activa: true, porDia }))}>Guardar</button>
                <button type="button" className="ds-hover" style={btnGhostSm} disabled={ocupado} onClick={() => hacer(() => platformApi.waCaptacionGuardar({ activa: false, porDia }))}>Apagar</button>
              </>
            ) : (
              <button type="button" className="ds-hover" style={btnPrimary} disabled={ocupado || !estado.botListo} onClick={() => hacer(() => platformApi.waCaptacionGuardar({ activa: true, porDia }))}>
                Prender
              </button>
            )}
          </div>
          <div style={suave}>
            {estado.botListo
              ? 'Sale de lunes a sábado en dos tandas, a las 9 y a las 17, de a uno. Cada 40 mensajes para, espera dos días y manda el resultado por correo. Se frena sola si 2 de 20 piden la baja o si Meta baja la calidad del número.'
              : 'Para prenderla, primero tiene que estar Orbi atendiendo a los clientes en este número.'}
          </div>
        </div>
      )}
    </Card>
  )
}
