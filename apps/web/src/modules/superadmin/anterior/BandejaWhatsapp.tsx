import { useCallback, useEffect, useState } from 'react'
import { Bot, PauseCircle, PlayCircle, RefreshCw } from 'lucide-react'
import { platformApi, PlatformApiError, type WaBotEstado, type WaCharlaResumen, type WaMensajeBandeja, type WaRetomo } from '@/lib/platform/api'
import { Card, Chip, Loader, ErrorBox, btnGhostSm, btnPrimary } from './ui'

// Marketing → WhatsApp → Bandeja: todo lo que pasó por el número de la empresa, de solo lectura (pedido de Mateo, 14/12).
// Con coexistencia, lo que manda la API (los reportes semanales, los avisos, Orbi hablando con los dueños) no aparece en
// la app del celular: acá sí. Clientes, altas y socios vienen de la bandeja común; los dueños, de su chat con Orbi; las
// plantillas, del registro de envíos con el estado que avisa Meta. Se contesta desde el celular, no desde acá.

const hora = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

const ESTADO: Record<string, string> = { sent: 'Enviado', delivered: 'Entregado', read: 'Leído', failed: 'No se entregó' }

const NOMBRE_PLANTILLA: Record<string, string> = {
  orbita_reporte_semanal: 'Reporte semanal',
  orbita_prueba_vencida: 'Aviso de prueba vencida',
  orbita_pedido_envio: 'Pedido con envío',
  orbita_pedido_retiro: 'Pedido con retiro',
  orbita_pedido_envio_botones: 'Pedido con envío',
  orbita_pedido_retiro_botones: 'Pedido con retiro',
}

function etiquetaPlantilla(nombre?: string): string {
  if (!nombre) return 'Plantilla'
  return NOMBRE_PLANTILLA[nombre] ?? nombre.replace(/_/g, ' ')
}

function estaPausada(estado?: WaBotEstado): boolean {
  return estado === 'PAUSADO' || estado === 'DERIVADO' || estado === 'OFF'
}

function descripcionEstadoIa(estado: WaBotEstado | undefined, motivo: string | null | undefined): string {
  if (estado === 'OFF') return motivo || 'IA pausada manualmente. Orbi no contesta hasta que la vuelvas a activar.'
  if (estado === 'DERIVADO') return motivo || 'Orbi derivó esta charla al equipo.'
  if (estado === 'PAUSADO') return `${motivo || 'Contestó alguien del equipo.'} Orbi se reactiva solo a las 12 h sin respuesta del equipo, o ahora mismo.`
  return 'Orbi contesta automáticamente en esta charla.'
}

/** Qué hizo Orbi al volver a activarlo en una charla. */
export const AVISO_RETOMO: Record<WaRetomo, string> = {
  si: 'Orbi ya le escribió para seguir la charla.',
  nada: 'Orbi quedó activo y contesta cuando vuelva a escribir.',
  fuera_de_plazo: 'Pasaron más de 24 horas de su último mensaje y WhatsApp no deja escribirle. Orbi contesta cuando vuelva a escribir.',
  fallo: 'Orbi quedó activo, pero no pudo escribirle ahora. Contesta cuando vuelva a escribir.',
}

export function BandejaWhatsapp({ onCambioBot }: { onCambioBot?: () => void } = {}) {
  const [charlas, setCharlas] = useState<WaCharlaResumen[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [mensajes, setMensajes] = useState<WaMensajeBandeja[] | null>(null)
  const [estadoCharla, setEstadoCharla] = useState<{ botEstado: WaBotEstado; botMotivo: string | null; esSocio: boolean } | null>(null)
  const [errorCharla, setErrorCharla] = useState<string | null>(null)
  const [cambiandoBot, setCambiandoBot] = useState(false)
  const [errorBot, setErrorBot] = useState<string | null>(null)
  const [avisoBot, setAvisoBot] = useState<string | null>(null)

  const cargar = useCallback(() => {
    setError(null)
    platformApi.waBandeja()
      .then((r) => setCharlas(r.charlas))
      .catch((e) => setError(e instanceof PlatformApiError ? e.message : 'No se pudo cargar la bandeja'))
  }, [])

  useEffect(() => { cargar() }, [cargar])

  useEffect(() => {
    if (!abierta) return
    setMensajes(null)
    setEstadoCharla(null)
    setErrorCharla(null)
    setErrorBot(null)
    setAvisoBot(null)
    platformApi.waCharla(abierta)
      .then((r) => {
        setMensajes(r.mensajes)
        setEstadoCharla({
          botEstado: r.botEstado ?? 'DEFAULT',
          botMotivo: r.botMotivo ?? null,
          esSocio: r.esSocio ?? false,
        })
      })
      .catch((e) => setErrorCharla(e instanceof PlatformApiError ? e.message : 'No se pudo abrir la charla'))
  }, [abierta])

  const seleccionada = charlas?.find((c) => c.waId === abierta) ?? null
  const botEstadoActual = estadoCharla?.botEstado ?? seleccionada?.botEstado ?? 'DEFAULT'
  const botMotivoActual = estadoCharla?.botMotivo ?? seleccionada?.botMotivo ?? null
  const esSocioActual = estadoCharla?.esSocio ?? seleccionada?.esSocio ?? false
  const pausada = estaPausada(botEstadoActual)

  async function cambiarEstadoIa(activar: boolean) {
    if (!abierta || cambiandoBot) return
    setCambiandoBot(true)
    setErrorBot(null)
    setAvisoBot(null)
    const charla = abierta
    try {
      const r = await platformApi.waCambiarBotCharla(charla, activar)
      setEstadoCharla((prev) => ({ botEstado: r.botEstado, botMotivo: r.botMotivo, esSocio: prev?.esSocio ?? esSocioActual }))
      setCharlas((prev) => prev?.map((c) => (c.waId === charla ? { ...c, botEstado: r.botEstado, botMotivo: r.botMotivo } : c)) ?? prev)
      onCambioBot?.()
      if (r.retomo) setAvisoBot(AVISO_RETOMO[r.retomo])
      // Lo que Orbi acaba de escribir, a la vista.
      if (r.retomo === 'si') {
        const nueva = await platformApi.waCharla(charla).catch(() => null)
        if (nueva) setMensajes(nueva.mensajes)
      }
    } catch (e) {
      setErrorBot(e instanceof PlatformApiError ? e.message : 'No se pudo cambiar el estado de la IA.')
    } finally {
      setCambiandoBot(false)
    }
  }

  return (
    <Card
      title="Bandeja"
      subtitle="Todo lo que pasó por el número, también lo que manda la API (reportes, avisos, Orbi con los dueños), que no aparece en el celular. Se contesta desde la app."
      action={<button type="button" onClick={() => { cargar(); if (abierta) { const a = abierta; setAbierta(null); setTimeout(() => setAbierta(a), 0) } }} className="ds-hover" style={btnGhostSm} aria-label="Actualizar la bandeja"><RefreshCw size={14} aria-hidden /> Actualizar</button>}
      noPad
    >
      <style>{CSS}</style>
      {error && <div style={{ padding: 16 }}><ErrorBox msg={error} /></div>}
      {!charlas && !error && <div style={{ padding: 20 }}><Loader /></div>}
      {charlas && charlas.length === 0 && <div style={{ padding: '4px 20px 20px', fontSize: 13, color: 'var(--color-muted)' }}>Todavía no hay mensajes.</div>}
      {charlas && charlas.length > 0 && (
        <div className="bwa">
          <div className="bwa-lista" role="list" aria-label="Charlas">
            {charlas.map((c) => (
              <button
                key={c.waId}
                type="button"
                role="listitem"
                onClick={() => setAbierta(c.waId)}
                aria-current={abierta === c.waId ? 'true' : undefined}
                className="bwa-item"
              >
                <span className="bwa-fila">
                  <b>{c.nombre || `+${c.waId}`}</b>
                  <span className="bwa-hora">{hora(c.fecha)}</span>
                </span>
                {(c.tienda || c.nombre || (!c.esSocio && estaPausada(c.botEstado))) && (
                  <span className="bwa-sub-fila">
                    <span className="bwa-sub">{c.tienda ? `Dueño de ${c.tienda}` : c.nombre ? `+${c.waId}` : ''}</span>
                    {!c.esSocio && estaPausada(c.botEstado) && <span className="bwa-pausa-tag">IA pausada</span>}
                  </span>
                )}
                <span className="bwa-ultimo">{c.deNosotros ? 'Vos: ' : ''}{c.ultimo || '…'}</span>
              </button>
            ))}
          </div>
          <div className="bwa-hilo" aria-live="polite">
            {!abierta && <p className="bwa-vacio">Elegí una charla para verla.</p>}
            {abierta && (
              <>
                <div className="bwa-cabecera">
                  <div>
                    <b>{seleccionada?.nombre || `+${abierta}`}</b>
                    <span>+{abierta}{seleccionada?.tienda ? ` · ${seleccionada.tienda}` : ''}</span>
                  </div>
                  {!esSocioActual && (
                    <Chip text={pausada ? 'IA pausada' : 'IA activa'} tone={pausada ? 'amber' : 'green'} dot />
                  )}
                </div>
                {!esSocioActual && (
                  <div role="status" className={`bwa-ia-bar${pausada ? ' bwa-ia-bar-pausada' : ''}`}>
                    <div className="bwa-ia-info">
                      <Bot size={15} aria-hidden style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>{descripcionEstadoIa(botEstadoActual, botMotivoActual)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void cambiarEstadoIa(pausada)}
                      disabled={cambiandoBot}
                      className="ds-hover"
                      style={{ ...(pausada ? btnPrimary : btnGhostSm), height: 34, padding: '0 12px', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, opacity: cambiandoBot ? 0.6 : 1 }}
                    >
                      {pausada ? <PlayCircle size={14} aria-hidden /> : <PauseCircle size={14} aria-hidden />}
                      {cambiandoBot ? (pausada ? 'Activando…' : 'Pausando…') : (pausada ? 'Volver a activar IA' : 'Pausar IA')}
                    </button>
                  </div>
                )}
                {avisoBot && <div role="status" className="bwa-ia-aviso">{avisoBot}</div>}
                {errorBot && <div role="alert" className="bwa-ia-err">{errorBot}</div>}
                {errorCharla && <ErrorBox msg={errorCharla} />}
                {!mensajes && !errorCharla && <Loader />}
                {mensajes && mensajes.length === 0 && <p className="bwa-vacio">Sin mensajes.</p>}
                {mensajes && mensajes.map((m) => (
                  <div key={`${m.origen}-${m.id}`} className={`bwa-msj${m.deNosotros ? ' bwa-nuestro' : ''}`}>
                    {m.origen === 'plantilla' && <span className="bwa-meta">{etiquetaPlantilla(m.plantilla)} · plantilla de la API</span>}
                    {m.origen === 'dueno' && m.tienda && <span className="bwa-meta">{m.deNosotros ? 'Orbi' : 'Dueño'} · {m.tienda}</span>}
                    {m.origen === 'chat' && m.deNosotros && <span className="bwa-meta">{m.porOrbi ? 'Orbi' : 'Equipo'}</span>}
                    <span className="bwa-texto">{m.texto || '[sin texto]'}</span>
                    <span className="bwa-pie">
                      {hora(m.fecha)}
                      {m.deNosotros && m.estado ? ` · ${ESTADO[m.estado] ?? m.estado}` : ''}
                      {m.error ? ` · ${m.error}` : ''}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}

const CSS = `
.bwa { display: grid; grid-template-columns: minmax(240px, 320px) minmax(0, 1fr); border-top: 1px solid var(--color-border); min-height: 420px; }
.bwa-lista { border-right: 1px solid var(--color-border); max-height: 560px; overflow-y: auto; }
.bwa-item { display: flex; flex-direction: column; gap: 2px; width: 100%; text-align: left; padding: 11px 16px; border: none; border-bottom: 1px solid var(--color-border); background: none; cursor: pointer; font: inherit; color: var(--color-text); min-height: 44px; transition: background 150ms; }
.bwa-item:hover { background: var(--color-surface); }
.bwa-item[aria-current="true"] { background: var(--color-surface); box-shadow: inset 2px 0 0 var(--color-primary); }
.bwa-item:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
.bwa-fila { display: flex; justify-content: space-between; gap: 8px; font-size: 13.5px; }
.bwa-fila b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bwa-hora { font-size: 12px; color: var(--color-muted); white-space: nowrap; }
.bwa-sub-fila { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.bwa-sub { font-size: 12px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bwa-pausa-tag { font-size: 11px; font-weight: 600; padding: 1px 7px; border-radius: 99px; background: var(--color-warning-bg); color: var(--chip-warning-fg); white-space: nowrap; flex-shrink: 0; }
.bwa-ultimo { font-size: 13px; color: var(--color-body); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bwa-hilo { padding: 16px; display: flex; flex-direction: column; gap: 8px; max-height: 560px; overflow-y: auto; background: var(--color-surface); }
.bwa-cabecera { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding-bottom: 10px; margin-bottom: 4px; border-bottom: 1px solid var(--color-border); font-size: 13.5px; color: var(--color-text); }
.bwa-cabecera > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.bwa-cabecera > div span { font-size: 12.5px; color: var(--color-muted); }
.bwa-ia-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--color-border); background: var(--color-bg); font-size: 12.5px; color: var(--color-body); line-height: 1.45; }
.bwa-ia-bar-pausada { background: var(--color-warning-bg); border-color: transparent; color: var(--chip-warning-fg); }
.bwa-ia-info { display: flex; align-items: flex-start; gap: 7px; min-width: 0; flex: 1 1 220px; }
.bwa-ia-aviso { font-size: 12.5px; color: var(--color-body); padding: 2px 4px; }
.bwa-ia-err { font-size: 12.5px; color: var(--color-error); padding: 2px 4px; }
.bwa-vacio { margin: auto; font-size: 13px; color: var(--color-muted); }
.bwa-msj { align-self: flex-start; max-width: 78%; display: flex; flex-direction: column; gap: 3px; padding: 9px 12px; border-radius: 12px; background: var(--color-bg); border: 1px solid var(--color-border); }
.bwa-nuestro { align-self: flex-end; }
.bwa-meta { font-size: 11.5px; color: var(--color-muted); }
.bwa-texto { font-size: 13.5px; color: var(--color-text); white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.45; }
.bwa-pie { font-size: 11.5px; color: var(--color-muted); align-self: flex-end; }
@media (max-width: 760px) {
  .bwa { grid-template-columns: 1fr; }
  .bwa-lista { border-right: none; max-height: 280px; }
}
@media (prefers-reduced-motion: reduce) { .bwa-item { transition: none; } }
`
