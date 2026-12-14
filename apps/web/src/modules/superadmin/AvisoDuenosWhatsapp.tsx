import { useCallback, useEffect, useState } from 'react'
import { platformApi, PlatformApiError } from '@/lib/platform/api'
import { Card, ConfirmModal, Loader, ErrorBox, btnGhostSm, btnPrimary } from './ui'

// Marketing → WhatsApp → «Aviso a los dueños»: un envío único que les cuenta que pueden manejar su tienda escribiéndole a
// Orbi por el WhatsApp de Órbita (WhatsappVentasService.enviarAviso). Nunca sale solo: primero se pide la plantilla a
// Meta y, aprobada, una persona lo envía. Cada número lo recibe una sola vez aunque se vuelva a tocar «Enviar».

type Estado = { plantilla: string | null; motivo: string | null; destinatarios: number; yaEnviados: number; ejemplo: string }

const ESTADO_PLANTILLA: Record<string, string> = {
  APPROVED: 'Aprobado por Meta',
  PENDING: 'En revisión de Meta (minutos a unas horas)',
  IN_APPEAL: 'En revisión de Meta',
  REJECTED: 'Meta lo rechazó',
  PAUSED: 'Meta lo pausó',
  DISABLED: 'Meta lo desactivó',
}

export function AvisoDuenosWhatsapp() {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pidiendo, setPidiendo] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [resultado, setResultado] = useState<string | null>(null)
  const [revisando, setRevisando] = useState(false)
  // Qué contestó Meta la última vez que se tocó «Ver si ya lo aprobó»: sin esto, si seguía en revisión no cambiaba nada
  // en pantalla y el botón parecía no andar.
  const [revisado, setRevisado] = useState<string | null>(null)

  const cargar = useCallback(() => {
    platformApi.waAvisoDuenos()
      .then(setEstado)
      .catch((e) => setError(e instanceof PlatformApiError ? e.message : 'No se pudo cargar el aviso'))
  }, [])
  useEffect(() => { cargar() }, [cargar])

  async function revisar() {
    setRevisando(true)
    setError(null)
    try {
      const e = await platformApi.waAvisoDuenos(true)
      setEstado(e)
      const hora = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
      setRevisado(e.plantilla === 'APPROVED'
        ? null
        : `Le preguntamos a Meta a las ${hora}: ${e.plantilla ? (ESTADO_PLANTILLA[e.plantilla] ?? e.plantilla).toLowerCase() : 'no tiene el mensaje'}. Se vuelve a revisar solo cada 5 minutos.`)
    } catch (e) {
      setError(e instanceof PlatformApiError ? e.message : 'No se pudo consultar a Meta')
    } finally {
      setRevisando(false)
    }
  }

  async function pedir() {
    setPidiendo(true)
    setError(null)
    try {
      await platformApi.waAvisoPedirPlantilla()
      cargar()
    } catch (e) {
      setError(e instanceof PlatformApiError ? e.message : 'No se pudo pedir la aprobación')
    } finally {
      setPidiendo(false)
    }
  }

  const faltan = estado ? estado.destinatarios - estado.yaEnviados : 0
  const aprobada = estado?.plantilla === 'APPROVED'

  return (
    <Card title="Aviso a los dueños" subtitle="Un mensaje único que les cuenta que pueden manejar su tienda por este WhatsApp. Lo enviás vos; nunca sale solo.">
      {!estado && !error && <Loader />}
      {error && <div style={{ marginBottom: 12 }}><ErrorBox msg={error} /></div>}
      {estado && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginBottom: 6 }}>Así le llega (con el nombre de su tienda)</div>
            <div style={{ whiteSpace: 'pre-wrap', fontSize: 13.5, lineHeight: 1.5, color: 'var(--color-text)', padding: '12px 14px', borderRadius: 12, border: '1px solid var(--color-border)', background: 'var(--color-surface)', maxWidth: 520 }}>
              {estado.ejemplo}
              <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--color-border)', textAlign: 'center', color: 'var(--color-primary)', fontWeight: 600 }}>Ver qué puedo hacer</div>
            </div>
          </div>
          <div style={{ fontSize: 13.5, color: 'var(--color-body)', lineHeight: 1.6 }}>
            <div>Mensaje: <b style={{ color: 'var(--color-text)' }}>{estado.plantilla ? ESTADO_PLANTILLA[estado.plantilla] ?? estado.plantilla : 'Todavía no se pidió a Meta'}</b>{estado.motivo ? ` (${estado.motivo})` : ''}</div>
            <div>Dueños con celular: <b style={{ color: 'var(--color-text)' }}>{estado.destinatarios}</b>{estado.yaEnviados > 0 ? `, ya lo recibieron ${estado.yaEnviados}` : ''}</div>
            <div style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>Meta lo cobra como mensaje de marketing a la cuenta de la empresa, unos US$0,06 cada uno.</div>
          </div>
          {revisado && <div role="status" style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>{revisado}</div>}
          {resultado && <div role="status" style={{ fontSize: 13.5, color: 'var(--color-text)' }}>{resultado}</div>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {(!estado.plantilla || estado.plantilla === 'REJECTED') && (
              <button type="button" onClick={pedir} disabled={pidiendo} className="ds-hover" style={btnGhostSm}>
                {pidiendo ? 'Pidiendo…' : 'Pedir aprobación a Meta'}
              </button>
            )}
            {estado.plantilla && !aprobada && estado.plantilla !== 'REJECTED' && (
              <button type="button" onClick={revisar} disabled={revisando} className="ds-hover" style={btnGhostSm}>
                {revisando ? 'Consultando a Meta…' : 'Ver si ya lo aprobó'}
              </button>
            )}
            {aprobada && faltan > 0 && (
              <button type="button" onClick={() => setConfirmar(true)} className="ds-hover" style={btnPrimary}>
                Enviar a {faltan} {faltan === 1 ? 'dueño' : 'dueños'}
              </button>
            )}
            {aprobada && faltan === 0 && <span style={{ fontSize: 13, color: 'var(--color-muted)' }}>Ya lo recibieron todos.</span>}
          </div>
        </div>
      )}
      {confirmar && (
        <ConfirmModal
          title="Enviar el aviso"
          body={`Le llega por WhatsApp a ${faltan} ${faltan === 1 ? 'dueño' : 'dueños'}, desde el número de Órbita. No se puede deshacer. Los que ya lo recibieron no lo vuelven a recibir.`}
          confirmLabel="Enviar ahora"
          onCancel={() => setConfirmar(false)}
          onConfirm={async () => {
            const r = await platformApi.waAvisoEnviar()
            setConfirmar(false)
            setResultado(`Listo: ${r.enviados} enviados${r.fallaron ? `, ${r.fallaron} no salieron (ver la bandeja)` : ''}.`)
            cargar()
          }}
        />
      )}
    </Card>
  )
}
