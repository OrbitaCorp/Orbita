import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { platformApi, PlatformApiError, type WaBotEstado, type WaCharlaResumen, type WaMensajeBandeja, type WaRetomo } from '@/lib/platform/api'
import { Avatar, Card, Chip, Loader, ErrorBox, btnGhostSm } from './ui'
import type { CharlaPedida } from './avisos/datos'

// Marketing → WhatsApp → Bandeja: todo lo que pasó por el número de la empresa, de solo lectura (pedido de Mateo, 14/12).
// Con coexistencia, lo que manda la API (los reportes semanales, los avisos, Orbi hablando con los dueños) no aparece en
// la app del celular: acá sí. Clientes, altas y socios vienen de la bandeja común; los dueños, de su chat con Orbi; las
// plantillas, del registro de envíos con el estado que avisa Meta. Se contesta desde el celular, no desde acá.

const hora = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
// En la lista va corta, para que entre el nombre: hoy, la hora; otro día, también la fecha.
const enLista = (iso: string) => {
  const d = new Date(iso)
  const h = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return d.toDateString() === new Date().toDateString() ? h : `${d.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })} ${h}`
}

const ESTADO: Record<string, string> = { sent: 'Enviado', delivered: 'Entregado', read: 'Leído', failed: 'No se entregó' }

const NOMBRE_PLANTILLA: Record<string, string> = {
  orbita_reporte_semanal: 'Reporte semanal',
  orbita_pagar_plan: 'Aviso para pagar el plan',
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

/** Las iniciales de la foto: sin el punto que separa el nombre de la tienda, y sin nombre, el final del número. */
const paraLaFoto = (nombre: string | null | undefined, waId: string) => nombre?.replace(/·/g, ' ') || waId.slice(-2).split('').join(' ')

export function BandejaWhatsapp({ onCambioBot, pedida = null }: { onCambioBot?: () => void; pedida?: CharlaPedida | null } = {}) {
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

  // La que pide un aviso del teléfono: se abre una vez, cuando está la lista, y se la trae a la vista (arriba está el estado de Orbi).
  const bandeja = useRef<HTMLDivElement>(null)
  const atendida = useRef<CharlaPedida | null>(null)
  useEffect(() => {
    if (!pedida || !charlas || atendida.current === pedida) return
    atendida.current = pedida
    const c = charlas.find((x) => x.conversacionId === pedida.charla)
    if (!c) return
    setAbierta(c.waId)
    // Con la charla ya dibujada: en el teléfono ocupa la pantalla y lo demás se esconde.
    requestAnimationFrame(() => bandeja.current?.scrollIntoView({ block: 'center' }))
  }, [pedida, charlas])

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
      subtitle="Todo lo que pasó por el número, también lo que manda la API (reportes, avisos, Orbi con los dueños), que no aparece en el celular."
      action={<button type="button" onClick={() => { cargar(); if (abierta) { const a = abierta; setAbierta(null); setTimeout(() => setAbierta(a), 0) } }} className="ds-hover" style={btnGhostSm} aria-label="Actualizar la bandeja">Actualizar</button>}
      noPad
    >
      {error && <div className="mk-con-aire"><ErrorBox msg={error} /></div>}
      {!charlas && !error && <Loader />}
      {charlas && charlas.length === 0 && <div className="sa-vacia">Todavía no hay mensajes.</div>}
      {charlas && charlas.length > 0 && (
        <div ref={bandeja} className="mk-bandeja" data-abierta={abierta ? 'true' : 'false'}>
          <div className="mk-charlas" role="list" aria-label="Charlas">
            {charlas.map((c) => (
              <button
                key={c.waId}
                type="button"
                role="listitem"
                onClick={() => setAbierta(c.waId)}
                aria-current={abierta === c.waId ? 'true' : undefined}
                className="mk-charla"
              >
                <Avatar persona nombre={paraLaFoto(c.nombre, c.waId)} size={40} />
                <span>
                  <span><b>{c.nombre || `+${c.waId}`}</b><small>{enLista(c.fecha)}</small></span>
                  {(c.tienda || c.nombre || (!c.esSocio && estaPausada(c.botEstado))) && (
                    <span>
                      <em>{c.tienda ? `Dueño de ${c.tienda}` : c.nombre ? `+${c.waId}` : ''}</em>
                      {!c.esSocio && estaPausada(c.botEstado) && <small className="mk-pausa">IA pausada</small>}
                    </span>
                  )}
                  <span><em className="mk-ultimo">{c.deNosotros ? 'Vos: ' : ''}{c.ultimo || '…'}</em></span>
                </span>
              </button>
            ))}
          </div>
          <div className="mk-hilo" aria-live="polite">
            {!abierta && <p className="mk-hilo-vacio">Elegí una charla para verla.</p>}
            {abierta && (
              <>
                <div className="mk-hilo-cab">
                  <button type="button" className="mk-volver" onClick={() => setAbierta(null)} aria-label="Volver a la lista"><ArrowLeft size={20} /></button>
                  <Avatar persona nombre={paraLaFoto(seleccionada?.nombre, abierta)} size={36} />
                  <div>
                    <b>{seleccionada?.nombre || `+${abierta}`}</b>
                    <small>+{abierta}{seleccionada?.tienda ? ` · ${seleccionada.tienda}` : ''}</small>
                  </div>
                  {!esSocioActual && (
                    <Chip text={pausada ? 'IA pausada' : 'IA activa'} tone={pausada ? 'amber' : 'green'} dot />
                  )}
                </div>
                {!esSocioActual && (
                  <div role="status" className="mk-hilo-aviso" data-tono={pausada ? 'amber' : undefined}>
                    <span>{descripcionEstadoIa(botEstadoActual, botMotivoActual)}</span>
                    <button type="button" onClick={() => void cambiarEstadoIa(pausada)} disabled={cambiandoBot} className="ds-hover" style={btnGhostSm}>
                      {cambiandoBot ? (pausada ? 'Activando…' : 'Pausando…') : (pausada ? 'Volver a activar IA' : 'Pausar IA')}
                    </button>
                  </div>
                )}
                <div className="mk-mensajes">
                  {avisoBot && <div role="status" className="sa-aviso" data-tono="green">{avisoBot}</div>}
                  {errorBot && <div role="alert" className="sa-aviso" data-tono="red">{errorBot}</div>}
                  {errorCharla && <ErrorBox msg={errorCharla} />}
                  {!mensajes && !errorCharla && <Loader />}
                  {mensajes && mensajes.length === 0 && <p className="mk-hilo-vacio">Sin mensajes.</p>}
                  {mensajes && mensajes.map((m) => (
                    <div key={`${m.origen}-${m.id}`} className="mk-globo" data-mio={m.deNosotros ? '' : undefined}>
                      {m.origen === 'plantilla' && <small>{etiquetaPlantilla(m.plantilla)} · plantilla de la API</small>}
                      {m.origen === 'dueno' && m.tienda && <small>{m.deNosotros ? 'Orbi' : 'Dueño'} · {m.tienda}</small>}
                      {m.origen === 'chat' && m.deNosotros && <small>{m.porOrbi ? 'Orbi' : 'Equipo'}</small>}
                      <p>{m.texto || '[sin texto]'}</p>
                      <small data-error={m.error ? '' : undefined}>
                        {hora(m.fecha)}
                        {m.deNosotros && m.estado ? ` · ${ESTADO[m.estado] ?? m.estado}` : ''}
                        {m.error ? ` · ${m.error}` : ''}
                      </small>
                    </div>
                  ))}
                </div>
                <p className="sa-nota mk-hilo-pie">Se contesta desde la app del celular.</p>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
