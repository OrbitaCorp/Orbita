import { useCallback, useEffect, useState } from 'react'
import { platformApi, PlatformApiError, type CaptacionEstado } from '@/lib/platform/api'
import { Card, ConfirmModal, Loader, ErrorBox, btnGhostSm, btnPrimary, inputStyle } from './ui'

// Marketing → WhatsApp → «Captación de tiendas» (docs/marketing/CAPTACION-WHATSAPP.md): las tiendas de la lista de leads que
// dieron permiso reciben, desde el número de Órbita, un primer mensaje (N por día) y un solo recordatorio. Arranca apagada.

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
  const [como, setComo] = useState('')
  const [porDia, setPorDia] = useState(10)
  const [confirmar, setConfirmar] = useState(false)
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
  const tiendas = (n: number) => `${n} ${n === 1 ? 'tienda' : 'tiendas'}`
  const texto = { fontSize: 13.5, color: 'var(--color-body)', lineHeight: 1.6 } as const
  const suave = { fontSize: 12.5, color: 'var(--color-muted)' } as const

  return (
    <Card title="Captación de tiendas" subtitle="Mensajes diarios a las tiendas de la lista que dieron permiso. Arranca apagada.">
      {!estado && !error && <Loader />}
      {error && <div style={{ marginBottom: 12 }}><ErrorBox msg={error} /></div>}
      {estado && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {estado.pausa && <ErrorBox msg={`Se frenó sola: ${estado.pausa}`} />}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520 }}>
            <div style={suave}>Primer mensaje: las variantes se turnan</div>
            {estado.mensajes.map((m) => (
              <div key={m.id} style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--color-text)', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--color-border)', background: 'var(--color-surface)' }}>
                {m.texto}
                <div style={{ ...suave, marginTop: 8 }}>{estado.pie}</div>
                <div style={{ ...suave, marginTop: 4 }}>{m.id}: {ESTADO_PLANTILLA[m.estado ?? ''] ?? 'todavía sin pedir a Meta'}</div>
              </div>
            ))}
          </div>
          <div style={texto}>
            <div>Con permiso, por escribir: <b style={{ color: 'var(--color-text)' }}>{estado.conPermiso}</b>{estado.sinPermiso > 0 ? `. Sin permiso cargado: ${estado.sinPermiso}` : ''}</div>
            <div>Enviados hoy: <b style={{ color: 'var(--color-text)' }}>{estado.enviadosHoy}</b></div>
            <div>En total: {estado.totales.enviados} contactadas, {estado.totales.respondieron} respondieron, {estado.totales.tiendas} crearon su tienda, {estado.totales.bajas} pidieron la baja, {estado.totales.noLlego} no les llegó</div>
            <div style={suave}>Recordatorio: {ESTADO_PLANTILLA[estado.recordatorio ?? ''] ?? 'todavía sin pedir a Meta'}.</div>
          </div>

          {estado.proximos.length > 0 && (
            <div>
              <div style={{ ...suave, marginBottom: 6 }}>Las próximas</div>
              <ul style={{ ...texto, margin: 0, paddingLeft: 18 }}>
                {estado.proximos.map((p) => <li key={p.id}>{p.negocio} · {p.localidad}{p.telefono ? ` · ${p.telefono}` : ''}</li>)}
              </ul>
            </div>
          )}

          {estado.sinPermiso > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 520 }}>
              <label htmlFor="captacion-permiso" style={texto}>¿Cómo dieron el permiso? Queda guardado con tu nombre y la fecha.</label>
              <input id="captacion-permiso" value={como} onChange={(e) => setComo(e.target.value)} maxLength={300} style={inputStyle} placeholder="Ej.: nos lo dieron en persona al visitarlos" />
              <div>
                <button type="button" className="ds-hover" style={btnGhostSm} disabled={ocupado || como.trim().length < 10} onClick={() => setConfirmar(true)}>
                  Confirmar permiso de {tiendas(estado.sinPermiso)}
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="captacion-por-dia" style={texto}>Nuevas por tanda</label>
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
              ? 'Sale de lunes a sábado en dos tandas, a las 9 y a las 17, de a uno. Se frena sola si 2 de 20 piden la baja o si Meta baja la calidad del número.'
              : 'Para prenderla, primero tiene que estar Orbi atendiendo a los clientes en este número.'}
          </div>
        </div>
      )}
      {confirmar && estado && (
        <ConfirmModal
          title="Confirmar permiso"
          body={`Vas a dejar asentado que ${tiendas(estado.sinPermiso)} dieron permiso para que Órbita les escriba por WhatsApp. Si alguna no lo dio y denuncia el mensaje, Meta puede limitar el número de la empresa.`}
          confirmLabel="Sí, dieron permiso"
          onCancel={() => setConfirmar(false)}
          onConfirm={async () => {
            const e = await platformApi.waCaptacionPermiso(como)
            setConfirmar(false)
            setComo('')
            aplicar(e)
          }}
        />
      )}
    </Card>
  )
}
