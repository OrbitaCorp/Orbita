// "Mi turno": lo que abre el enlace personal de un turno reservado en el
// sitio de un negocio real (<slug>.orbita.site/mi-turno/<token>, el mismo que
// va en los emails: RUTA_MI_RESERVA en apps/api/src/reservas). Sin cuenta: el
// token es la única llave. Semana 4 del plan de Turnos (tarea del 26/11).
//
// Arriba, en qué está el turno; después cuándo, con quién y cuánto sale; al
// final lo que se puede hacer según la política del negocio: cambiar el
// horario o el servicio (MiTurnoCambios.tsx) o cancelar, con confirmación porque
// no se deshace. Con el plazo vencido se puede avisar igual que no va. Si la
// política no deja, se dice por qué con el texto de la API; y siempre se le
// puede escribir al negocio, si cargó su WhatsApp.
//
// Si el negocio cobra la seña online, acá se paga (Mercado Pago) y acá se
// vuelve: la URL trae ?sena=mp&payment_id=…, que se acredita al abrir.
//
// Va con un marco propio y simple (el kit de reservas): no depende de la
// portada de Turnos, que todavía no tiene sus rutas de producción.
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { BookmarkPlus, CalendarPlus, Gift, MessageCircle, Navigation, Repeat, RotateCcw, Scissors, Stamp, Star, X } from 'lucide-react'
import { ReservasApiError, sitio } from '@/lib/reservasApi/cliente'
import type { Estado, MiReserva, PuntosDeReserva, SenaAlCancelar, TarjetaDeReserva } from '@/lib/reservasApi/tipos'
import { fechaLarga, hhmm } from '@/lib/reservas/fechas'
import { getStorefrontConfig } from '@/lib/storefront/api'
import { Chip, Modal } from '@/design-system/reservas/piezas'
import { EstiloReservas } from '@/design-system/reservas/estilo'
import { Loader } from '@/design-system/components/Loader'
import { puntosTxt, venceTxt } from '@/modules/turnos/datos/puntos'
import { numeroWhatsApp } from '@/modules/turnos/datos/mensajes'
import { leerDatos } from '@/modules/turnos/datos/origen/datosConfig'
import { ahoraArgentina } from '@/modules/turnos/datos/origen/mapear'
import { anotarTurno, olvidarTurno, recordarPorGuardar, rutaIngresar, turnosDelEquipo, useCuenta } from './cuenta'
import { CambiarHorario, CambiarServicio, otrosServicios, type Ofrece } from './MiTurnoCambios'
import { MAX_DIAS } from './origenSitio'
import { conMembresiaTxt } from './MembresiasSitio'
import { rutaDelNegocio } from './piezas'
import { descargarICS, linkMapa } from './reserva/acciones'
import { fechaDeIso } from './reserva/calendario'
import { CSS_AGENDA } from './reserva/estilo'
import { PagarSena } from '@/design-system/reservas/PagarSena'

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`

/** En qué está el turno, en palabras de quien reservó. */
export const ESTADO_TXT: Record<Estado, { titulo: string; tono?: 'ok' | 'aviso' | 'error' }> = {
  RETENIDA: { titulo: 'Sin terminar', tono: 'aviso' },
  PENDIENTE: { titulo: 'Esperando que el negocio lo confirme', tono: 'aviso' },
  CONFIRMADA: { titulo: 'Confirmado', tono: 'ok' },
  COMPLETADA: { titulo: 'Ya fuiste' },
  CANCELADA: { titulo: 'Cancelado', tono: 'error' },
  VENCIDA: { titulo: 'No se terminó de reservar', tono: 'error' },
  AUSENTE: { titulo: 'No fuiste', tono: 'error' },
}

/** Qué pasa con la seña si cancela ahora. */
export function senaAlCancelarTxt(s: SenaAlCancelar, sena: number, pagado: number): string {
  if (s === 'SIN_SENA' || sena <= 0 || pagado <= 0) return ''
  return s === 'DEVUELTA' ? `Si cancelás ahora, te devolvemos la seña de ${pesos(Math.min(sena, pagado))}.` : `Si cancelás ahora, la seña de ${pesos(Math.min(sena, pagado))} no se devuelve.`
}

export default function MiTurno({ slug, token }: { slug: string; token: string }) {
  const api = sitio(slug)
  const [estado, setEstado] = useState<{ datos: MiReserva | null; error: string | null }>({ datos: null, error: null })
  const [vuelta, setVuelta] = useState(0)
  const [aviso, setAviso] = useState<string | null>(null)
  const [cancelando, setCancelando] = useState(false)
  const [moviendo, setMoviendo] = useState(false)
  const [confirmarCancelar, setCancelandoConfirmar] = useState(false)
  const [otroServicio, setOtroServicio] = useState(false)
  const [ofrece, setOfrece] = useState<Ofrece | null>(null)
  const [whatsapp, setWhatsapp] = useState<string | null>(null)
  const recargar = useCallback(() => setVuelta(n => n + 1), [])

  // De vuelta de Mercado Pago: se acredita el pago (MP decide si está aprobado) y se limpia la URL.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('sena') !== 'mp') return
    const pago = q.get('payment_id') ?? q.get('collection_id')
    const estadoMp = q.get('status') ?? q.get('collection_status')
    window.history.replaceState(null, '', window.location.pathname)
    if (!pago || !/^\d+$/.test(pago)) { setAviso('No se completó el pago de la seña. Podés intentarlo de nuevo.'); return }
    // Sin corte al desmontar: la URL ya se limpió, así que una segunda pasada del efecto no lo repetiría.
    sitio(slug).confirmarSena(token, pago).then(
      r => {
        setAviso(r.acreditada ? 'Listo: recibimos tu seña.' : estadoMp === 'pending' || estadoMp === 'in_process'
          ? 'Tu pago está en proceso: cuando Mercado Pago lo apruebe, la seña queda paga.'
          : estadoMp === 'approved' ? 'Estamos confirmando tu pago con Mercado Pago. En unos minutos la seña aparece como pagada: no hace falta pagarla de nuevo.'
            : 'Mercado Pago no aprobó el pago. Podés intentarlo de nuevo.')
        recargar()
      },
      () => setAviso('No pudimos confirmar el pago todavía. Si lo pagaste, en unos minutos aparece acá.'),
    )
  }, [slug, token, recargar])

  useEffect(() => {
    let vivo = true
    sitio(slug).miReserva(token).then(
      datos => { if (vivo) setEstado({ datos, error: null }) },
      (e: unknown) => { if (vivo) setEstado({ datos: null, error: e instanceof ReservasApiError && e.status === 404 ? 'No encontramos ese turno. Revisá que el enlace esté completo.' : e instanceof Error && e.message ? e.message : 'No pudimos abrir tu turno.' }) },
    )
    return () => { vivo = false }
  }, [slug, token, vuelta])

  // Lo que hace falta para cambiar el turno y para escribirle al negocio. Es apoyo: si falla, el turno se ve igual.
  useEffect(() => {
    let vivo = true
    const s = sitio(slug)
    Promise.all([s.config('TURNOS'), s.servicios('TURNOS'), s.recursos('TURNOS')]).then(([c, servicios, recursos]) => {
      if (vivo) setOfrece({ servicios, recursos, eligeRecurso: leerDatos({ publico: c.publico }).publico.elegirRecurso ?? true, maxDias: Math.min(MAX_DIAS, Math.max(1, c.anticipacionMaximaDias + 1)) })
    }, () => undefined)
    getStorefrontConfig(slug).then(t => { if (vivo) setWhatsapp(numeroWhatsApp(t.contact?.whatsapp ?? '')) }, () => undefined)
    return () => { vivo = false }
  }, [slug])

  // Si lo reservó desde este equipo, el acceso de la portada queda con el día y la hora de ahora (o se va, si lo canceló).
  const enPantalla = estado.datos?.reserva
  useEffect(() => {
    if (!enPantalla) return
    const { hoy } = ahoraArgentina()
    if (!turnosDelEquipo(slug, hoy).some(x => x.token === token)) return
    if (enPantalla.estado === 'CONFIRMADA' || enPantalla.estado === 'PENDIENTE') anotarTurno(slug, { token, fecha: enPantalla.fecha, inicio: enPantalla.inicioMinutos, servicio: enPantalla.servicio?.nombre ?? 'Turno' }, hoy)
    else olvidarTurno(slug, token, hoy)
  }, [slug, token, enPantalla])

  if (estado.error) return <Marco negocio={null}><p role="alert" className="rv-h3" style={{ margin: 0 }}>{estado.error}</p></Marco>
  if (!estado.datos) return <Marco negocio={null}><div role="status" aria-label="Abriendo tu turno"><Loader /></div></Marco>

  const { reserva: r, politica: p, recurso, negocio } = estado.datos
  const e = ESTADO_TXT[r.estado]
  const activo = r.estado === 'CONFIRMADA' || r.estado === 'PENDIENTE'
  const sena = senaAlCancelarTxt(p.senaSiCancela, r.sena, r.pagado)
  const faltaSena = Math.max(0, r.sena - r.pagado)
  const pagaOnline = activo && faltaSena > 0 && !!estado.datos.senaOnline
  const conMembresia = conMembresiaTxt(estado.datos.conMembresia, estado.datos.membresia)

  // Todavía no empezó, pero el plazo para cancelar ya pasó: puede avisar igual.
  const tarde = activo && !p.puedeCancelar && !!p.cancelarHasta
  const servicioIds = r.servicio?.partes?.map(x => x.id) ?? (r.servicioId ? [r.servicioId] : [])
  const paraCambiar = otrosServicios(ofrece, servicioIds.length > 1 ? null : r.servicioId, r.recursoId)
  const reservar = rutaDelNegocio(slug)('reserva', '', servicioIds.length ? { repetir: servicioIds.join(','), con: r.recursoId } : {})
  const mensaje = `Hola ${negocio.nombre}, te escribo por mi turno de ${r.servicio?.nombre ?? 'reserva'} del ${fechaLarga(r.fecha).toLowerCase()} a las ${hhmm(r.inicioMinutos)} (código ${r.codigo}).`

  const cancelar = async () => {
    setCancelando(true)
    try {
      await (tarde ? api.noVoy(token) : api.cancelar(token))
      setAviso(tarde ? 'Listo: le avisamos al negocio que no vas.' : 'Listo: cancelaste el turno. El horario quedó libre para otra persona.')
      recargar()
    } catch (err) {
      setAviso(err instanceof Error && err.message ? err.message : 'No pudimos cancelarlo. Probá de nuevo.')
    } finally {
      setCancelando(false)
    }
  }

  return (
    <Marco negocio={negocio.nombre}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Chip tono={e.tono}>{e.titulo}</Chip>
        <span className="rv-num" style={{ fontSize: 13, color: 'var(--color-muted)' }}>Código {r.codigo}</span>
      </div>
      <h1 className="rv-h2" style={{ margin: '14px 0 4px' }}>{r.servicio?.nombre ?? 'Tu turno'}</h1>
      <p style={{ margin: 0, fontSize: 16, color: 'var(--color-text)' }}>
        {fechaLarga(r.fecha)} · <span className="rv-num">{hhmm(r.inicioMinutos)}</span>
        {recurso ? <> · con {recurso.nombre}</> : null}
      </p>
      {estado.datos.direccion && <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-muted)', overflowWrap: 'anywhere' }}>{estado.datos.direccion}</p>}
      {activo && (estado.datos.direccion || r.estado === 'CONFIRMADA') && (
        <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {estado.datos.direccion && <a className="rv-btn" style={{ minHeight: 44 }} href={linkMapa(estado.datos.direccion, '')} target="_blank" rel="noopener noreferrer"><Navigation size={16} aria-hidden /> Cómo llegar</a>}
          {r.estado === 'CONFIRMADA' && (
            <button type="button" className="rv-btn" style={{ minHeight: 44 }} onClick={() => descargarICS({
              titulo: `${r.servicio?.nombre ?? 'Turno'} en ${negocio.nombre}`, fecha: fechaDeIso(r.fecha), inicio: r.inicioMinutos, duracion: r.finMinutos - r.inicioMinutos,
              lugar: estado.datos?.direccion ?? negocio.nombre, codigo: r.codigo,
            })}><CalendarPlus size={16} aria-hidden /> Agregar al calendario</button>
          )}
        </div>
      )}

      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 16px', margin: '20px 0 0', fontSize: 14 }}>
        <dt style={{ color: 'var(--color-muted)' }}>Precio</dt><dd className="rv-num" style={{ margin: 0 }}>{r.precio > 0 ? pesos(r.precio) : 'Sin cargo'}{conMembresia && <span style={{ display: 'block', fontSize: 13, color: 'var(--color-muted)' }}>{conMembresia}</span>}</dd>
        {r.sena > 0 && <><dt style={{ color: 'var(--color-muted)' }}>Seña</dt><dd className="rv-num" style={{ margin: 0 }}>{pesos(r.sena)} · {faltaSena <= 0 ? 'pagada' : pagaOnline ? (r.pagado > 0 ? `faltan ${pesos(faltaSena)}` : 'sin pagar') : 'a coordinar con el negocio'}</dd></>}
        {r.reprogramaciones > 0 && <><dt style={{ color: 'var(--color-muted)' }}>Cambios</dt><dd style={{ margin: 0 }}>Lo cambiaste {r.reprogramaciones === 1 ? '1 vez' : `${r.reprogramaciones} veces`}</dd></>}
      </dl>

      {estado.datos.fidelidad && r.estado !== 'RETENIDA' && r.estado !== 'VENCIDA' && <TarjetaFidelidad t={estado.datos.fidelidad} />}
      {estado.datos.puntos && r.estado !== 'RETENIDA' && r.estado !== 'VENCIDA' && <TarjetaPuntos p={estado.datos.puntos} sigueEnPie={activo} />}

      {/* A todos los que se atendieron, sin preguntar antes si les gustó: es lo que pide Google. */}
      {estado.datos.resena && (
        <div style={{ marginTop: 20 }}>
          <a href={estado.datos.resena} target="_blank" rel="noopener noreferrer" className="rv-btn" style={{ minHeight: 48, width: '100%', justifyContent: 'center' }}><Star size={16} aria-hidden /> Dejar una reseña en Google</a>
        </div>
      )}

      {aviso && <p role="status" style={{ margin: '20px 0 0', fontSize: 14, color: 'var(--color-text)' }}>{aviso}</p>}

      {pagaOnline && <PagarSena slug={slug} token={token} monto={faltaSena} className="rv-btn rv-btn--primario rv-btn--ancho" />}

      {activo && (
        <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {p.puedeReprogramar && r.servicioId ? (
            <button type="button" className="rv-btn" onClick={() => setMoviendo(true)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Repeat size={16} aria-hidden /> Cambiar el horario
            </button>
          ) : null}
          {p.puedeReprogramar && paraCambiar.length > 0 && (
            <button type="button" className="rv-btn" onClick={() => setOtroServicio(true)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Scissors size={16} aria-hidden /> Cambiar el servicio
            </button>
          )}
          {p.puedeCancelar || tarde ? (
            <button type="button" className="rv-btn" onClick={() => setCancelandoConfirmar(true)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <X size={16} aria-hidden /> {tarde ? 'Avisar que no voy' : 'Cancelar el turno'}
            </button>
          ) : null}
          {(!p.puedeCancelar || !p.puedeReprogramar) && p.motivo && <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-muted)' }}>{p.motivo}</p>}
        </div>
      )}

      {!activo && r.estado !== 'RETENIDA' && (
        <a href={reservar} className="rv-btn rv-btn--primario" style={{ minHeight: 48, marginTop: 20, width: '100%', justifyContent: 'center' }}><RotateCcw size={16} aria-hidden /> Sacar otro turno</a>
      )}
      {whatsapp && (
        <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener noreferrer" className="rv-btn" style={{ minHeight: 44, marginTop: 12, width: '100%', justifyContent: 'center' }}>
          <MessageCircle size={16} aria-hidden /> Escribirle al negocio
        </a>
      )}

      {r.estado !== 'RETENIDA' && r.estado !== 'VENCIDA' && estado.datos.guardada !== undefined && (
        <EnMiCuenta slug={slug} token={token} guardada={estado.datos.guardada} onGuardado={recargar} />
      )}

      {confirmarCancelar && (
        <Modal titulo={tarde ? '¿Avisamos que no vas?' : '¿Cancelás el turno?'} bajada={`${fechaLarga(r.fecha)} a las ${hhmm(r.inicioMinutos)}. No se puede deshacer.`} onCerrar={() => setCancelandoConfirmar(false)}
          pie={<>
            <button type="button" className="rv-btn" onClick={() => setCancelandoConfirmar(false)}>Volver</button>
            <button type="button" className="rv-btn rv-btn--primario" disabled={cancelando} onClick={() => { setCancelandoConfirmar(false); void cancelar() }}>{tarde ? 'Sí, avisar' : 'Sí, cancelar'}</button>
          </>}>
          {sena ? <p style={{ margin: 0 }}>{sena}</p> : <p style={{ margin: 0 }}>El horario queda libre para otra persona.</p>}
        </Modal>
      )}

      {moviendo && r.servicioId && (
        <CambiarHorario slug={slug} token={token} recurso={{ id: r.recursoId, nombre: recurso?.nombre ?? 'La misma persona' }} servicioId={r.servicioId} servicio={r.servicio} ofrece={ofrece} actual={{ fecha: r.fecha, inicio: r.inicioMinutos }}
          restantes={p.reprogramacionesRestantes}
          onCerrar={() => setMoviendo(false)}
          onListo={(f, m) => { setMoviendo(false); setAviso(`Listo: tu turno pasó al ${fechaLarga(f).toLowerCase()} a las ${hhmm(m)}.`); recargar() }} />
      )}
      {otroServicio && (
        <CambiarServicio slug={slug} token={token} opciones={paraCambiar} version={r.version} restantes={p.reprogramacionesRestantes}
          onCerrar={() => setOtroServicio(false)} onListo={n => { setOtroServicio(false); setAviso(`Listo: tu turno ahora es de ${n}.`); recargar() }} />
      )}
    </Marco>
  )
}

/**
 * Guardar el turno en "Mis turnos". Sin sesión se ingresa primero: el token no
 * viaja en la URL, espera en la pestaña y lo guarda la página de Mis turnos.
 * Si ya está guardado no se dice de quién es: el enlace puede abrirlo otra persona.
 */
/**
 * La tarjeta de sellos (Avanzado → Tarjeta de fidelidad): cuántos lleva y, si este es el turno de premio, que lo es.
 * Los sellos son los turnos atendidos: el de hoy se suma cuando el negocio lo marca como atendido.
 */
function TarjetaFidelidad({ t }: { t: TarjetaDeReserva }) {
  const premio = t.premio === 100 ? 'gratis' : `con ${t.premio}% de descuento`
  const falta = t.meta - t.sellos
  const texto = t.canje ? `Este turno es ${premio} por tu tarjeta.`
    : t.premioListo ? `Tu próximo turno es ${premio}.`
      : `Te ${falta === 1 ? 'falta 1 turno' : `faltan ${falta} turnos`} para un turno ${premio}.`
  const llenos = t.canje ? t.meta : t.sellos
  return (
    <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--color-border)' }}>
      <p className="rv-rotulo" style={{ margin: '0 0 8px' }}>Tu tarjeta</p>
      <div role="img" aria-label={`${llenos} de ${t.meta} sellos`} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {Array.from({ length: t.meta + 1 }, (_, i) => {
          const lleno = i < llenos
          const esPremio = i === t.meta
          return (
            <span key={i} style={{
              width: 28, height: 28, borderRadius: 999, display: 'grid', placeItems: 'center',
              border: `1.5px ${lleno ? 'solid' : 'dashed'} ${lleno || esPremio ? 'var(--color-primary)' : 'var(--color-border)'}`,
              background: lleno ? 'var(--color-primary)' : 'transparent', color: lleno ? 'var(--color-on-primary)' : 'var(--color-primary)',
            }}>
              {lleno ? <Stamp size={13} aria-hidden /> : esPremio ? <Gift size={13} aria-hidden /> : null}
            </span>
          )
        })}
      </div>
      <p style={{ margin: '8px 0 0', fontSize: 13.5, color: 'var(--color-text)' }}>{texto}</p>
      {!t.suma && !t.canje && <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--color-muted)' }}>Este servicio no suma sellos.</p>}
    </div>
  )
}

/** Lo que da (o ya dio) este turno, en una frase. Un turno cancelado o al que no fue no dice nada. */
export function delTurnoTxt(p: Pick<PuntosDeReserva, 'delTurno' | 'sumados'>, sigueEnPie: boolean): string | null {
  if (p.sumados) return p.delTurno > 0 ? `Con este turno sumaste ${puntosTxt(p.delTurno)}.` : null
  if (!sigueEnPie) return null
  return p.delTurno > 0 ? `Con este turno sumás ${puntosTxt(p.delTurno)}, cuando te atiendan.` : 'Este servicio no suma puntos.'
}

/** Sus puntos y los premios del negocio (el otro modo de la tarjeta de fidelidad). Se canjean en el local. */
function TarjetaPuntos({ p, sigueEnPie }: { p: PuntosDeReserva; sigueEnPie: boolean }) {
  const delTurno = delTurnoTxt(p, sigueEnPie)
  return (
    <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--color-border)' }}>
      <p className="rv-rotulo" style={{ margin: 0 }}>Tus puntos</p>
      <p className="rv-num" style={{ margin: '4px 0 0', fontSize: 28, fontWeight: 600, lineHeight: 1.2, color: 'var(--color-text)' }}>{p.saldo.toLocaleString('es-AR')}</p>
      {delTurno && <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--color-text)' }}>{delTurno}</p>}
      {p.porVencer && <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--color-muted)' }}>{venceTxt(p.porVencer)}.</p>}
      {p.premios.length > 0 && <>
        <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0 }}>
          {p.premios.map(x => (
            <li key={x.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 0', borderTop: '1px solid var(--color-border)', fontSize: 14 }}>
              <span style={{ minWidth: 0, overflowWrap: 'anywhere', color: 'var(--color-text)' }}>{x.nombre}<small className="rv-num" style={{ display: 'block', fontSize: 12.5, color: 'var(--color-muted)' }}>{puntosTxt(x.puntos)}</small></span>
              <span className="rv-num" style={{ flexShrink: 0, fontSize: 13, ...(p.saldo >= x.puntos ? { fontWeight: 600, color: 'var(--color-text)' } : { color: 'var(--color-muted)' }) }}>{p.saldo >= x.puntos ? 'Te alcanza' : `Te faltan ${(x.puntos - p.saldo).toLocaleString('es-AR')}`}</span>
            </li>
          ))}
        </ul>
        <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--color-muted)' }}>Los premios se piden en el local.</p>
      </>}
    </div>
  )
}

function EnMiCuenta({ slug, token, guardada, onGuardado }: { slug: string; token: string; guardada: boolean; onGuardado: () => void }) {
  const cuenta = useCuenta(slug)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const misTurnos = rutaDelNegocio(slug)('mis-turnos', '')
  if (cuenta === undefined) return null

  const guardar = async () => {
    setGuardando(true); setError(null)
    try {
      await sitio(slug).guardar(token)
      onGuardado()
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No pudimos guardarlo. Probá de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  const pie = { marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--color-border)' }
  if (guardada) return cuenta ? <div style={pie}><a href={misTurnos} className="rv-btn" style={{ minHeight: 44 }}>Ver Mis turnos</a></div> : null
  return (
    <div style={pie}>
      {cuenta ? (
        <button type="button" className="rv-btn" style={{ minHeight: 44 }} disabled={guardando} onClick={() => void guardar()}>
          <BookmarkPlus size={16} aria-hidden /> {guardando ? 'Guardando…' : 'Guardar en Mis turnos'}
        </button>
      ) : (
        <a href={rutaIngresar(slug, misTurnos)} className="rv-btn" style={{ minHeight: 44 }} onClick={() => recordarPorGuardar(slug, token)}>
          <BookmarkPlus size={16} aria-hidden /> Ingresar y guardar en Mis turnos
        </a>
      )}
      {error && <p role="alert" style={{ margin: '10px 0 0', fontSize: 13.5, color: 'var(--color-error)' }}>{error}</p>}
    </div>
  )
}

/** El marco de la página: el kit de reservas, con el nombre del negocio arriba. */
function Marco({ negocio, children }: { negocio: string | null; children: ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-surface-alt)', padding: '32px 16px' }}>
      <EstiloReservas />
      <style>{CSS_AGENDA}</style>
      <main style={{ maxWidth: 560, margin: '0 auto' }}>
        {negocio && <p className="rv-rotulo" style={{ margin: '0 0 12px' }}>{negocio}</p>}
        <section className="rv-card" style={{ padding: '24px 20px' }}>{children}</section>
      </main>
    </div>
  )
}
