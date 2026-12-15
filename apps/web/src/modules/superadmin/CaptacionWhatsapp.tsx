import { useCallback, useEffect, useState } from 'react'
import { platformApi, PlatformApiError, type CaptacionEstado, type CaptacionInstagramTarea } from '@/lib/platform/api'
import { Card, Loader, ErrorBox, btnGhostSm, btnPrimary, inputStyle } from './ui'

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

const PASO_DE_INSTAGRAM: Record<CaptacionInstagramTarea['tipo'], string> = {
  primero: 'Primer mensaje (solo Instagram)',
  'despues-de-whatsapp': 'Ya se le escribió por WhatsApp',
  recordatorio: 'Recordatorio',
}

export function CaptacionWhatsapp() {
  const [estado, setEstado] = useState<CaptacionEstado | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [porDia, setPorDia] = useState(10)
  const [ocupado, setOcupado] = useState(false)
  const [copiado, setCopiado] = useState<string | null>(null)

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

  async function copiar(t: CaptacionInstagramTarea) {
    try {
      await navigator.clipboard.writeText(t.texto)
      setCopiado(t.id)
    } catch {
      setError('No se pudo copiar el mensaje. Seleccionalo y copialo a mano.')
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
            <div>En total: {estado.totales.enviados} contactadas, {estado.totales.respondieron} respondieron, {estado.totales.tiendas} crearon su tienda, {estado.totales.bajas} pidieron la baja, {estado.totales.noLlego} no les llegó, {estado.totales.porInstagram} mensajes por Instagram</div>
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 560 }}>
            <div style={suave}>
              Instagram: para escribir hoy ({estado.instagram.hechasHoy} de {estado.instagram.cupo} hechos). Instagram no deja mandar el primer mensaje
              desde el sistema: lo mandás vos desde la app. Con WhatsApp e Instagram, el de Instagram toca un día después del de WhatsApp.
            </div>
            {estado.instagram.tareas.length === 0 && (
              <div style={texto}>
                {estado.instagram.hechasHoy >= estado.instagram.cupo ? 'Ya están los de hoy.' : 'Hoy no hay nadie para escribir por Instagram.'}
                {estado.instagram.esperanPermiso > 0 ? ` ${estado.instagram.esperanPermiso} con Instagram esperan que se confirme su permiso.` : ''}
              </div>
            )}
            {estado.instagram.tareas.map((t) => (
              <div key={t.id} style={{ padding: '12px 14px', borderRadius: 12, border: '1px solid var(--color-border)', background: 'var(--color-surface)' }}>
                <div style={{ fontSize: 13.5, color: 'var(--color-text)' }}><b>{t.negocio}</b> · {t.localidad} · {t.usuario}</div>
                <div style={{ ...suave, marginBottom: 8 }}>{PASO_DE_INSTAGRAM[t.tipo]}</div>
                <div style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--color-text)', marginBottom: 10 }}>{t.texto}</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="ds-hover" style={btnGhostSm} onClick={() => copiar(t)}>{copiado === t.id ? 'Copiado' : 'Copiar mensaje'}</button>
                  <a className="ds-hover" style={{ ...btnGhostSm, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }} href={t.enlace} target="_blank" rel="noopener noreferrer">Abrir chat</a>
                  <button type="button" className="ds-hover" style={btnPrimary} disabled={ocupado} onClick={() => hacer(() => platformApi.waCaptacionInstagram(t.id, 'enviado'))}>Ya lo mandé</button>
                  <button type="button" className="ds-hover" style={btnGhostSm} disabled={ocupado} onClick={() => hacer(() => platformApi.waCaptacionInstagram(t.id, 'respondio'))}>Respondió</button>
                  <button type="button" className="ds-hover" style={btnGhostSm} disabled={ocupado} onClick={() => hacer(() => platformApi.waCaptacionInstagram(t.id, 'baja'))}>Pidió la baja</button>
                </div>
              </div>
            ))}
          </div>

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
    </Card>
  )
}
