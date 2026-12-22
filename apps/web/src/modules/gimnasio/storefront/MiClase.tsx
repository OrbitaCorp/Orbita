// "Mi clase": lo que abre el enlace personal de un lugar en el sitio de un
// gimnasio real (<slug>.orbita.site/mi-clase/<token>). Es el de los emails de
// la reserva (RUTA_MI_RESERVA en apps/api/src/reservas) y el del botón "Ver o
// cancelar tu lugar" del final de la reserva. Tarea del 25/11 del plan.
//
// El token es la única llave: no hay cuenta ni búsqueda por código. El mismo
// enlace sirve para un lugar en la lista de espera (otro token, que se busca
// ahí si no es de una reserva): se ve en qué lugar está y se puede salir.
//
// Qué se puede hacer lo dice la API (la política del negocio): cancelar hasta
// tantas horas antes. Gimnasio no se reprograma desde el sitio: para cambiar de
// clase se cancela y se reserva otra. Si ya no se puede cancelar, se dice por
// qué y cómo avisar (el WhatsApp del negocio, si lo tiene).
//
// Funciona aunque el negocio esté pausado: lo del negocio (nombre, profe,
// sala) se pide aparte y, si no llega, la pantalla se arma con la reserva sola.
// Los datos y las acciones están sin React en datos/origen/sitio.ts.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { CalendarPlus, CalendarX2, Check, Hourglass, MessageCircle, X } from 'lucide-react'
import { fechaLarga, hhmm } from '@/lib/reservas/fechas'
import { descargarICS, generarICS } from '@/lib/reservas/ics'
import { normalizarWhatsApp } from '@/lib/utils'
import { storefrontBase } from '@/lib/tenant'
import type { Recurso, Reserva } from '@/lib/reservasApi/tipos'
import { Modal, useAviso } from '@/design-system/reservas/piezas'
import type { NegocioGym } from '../datos'
import {
  apiDelSitio, buscarMiClase, cancelarMiLugar, mensajeParaElVisitante, negocioDeLaTienda, profeYSala, salirDeLaLista,
  type MiClase as LoQueAbre,
} from '../datos/origen/sitio'
import { relojArgentina, useRelojReal } from '../datos/reloj'
import { CSS_RESERVA } from './Reserva'
import Sitio from './Sitio'
import { Marco } from './SitioReal'
import { SitioProvider, miClaseDelNegocio, rutaDelNegocio, useSitio } from './rutas'

interface Carga {
  /** null: el token no es de nada de este negocio. */
  mia: LoQueAbre | null
  /** El negocio para la cabecera; null si no se pudo leer (se muestra la pantalla sola). */
  negocio: NegocioGym | null
  recursos: Recurso[]
}

/** "Lunes 30 de noviembre · 19:00 a 20:00", en hora de Argentina. */
const cuandoDe = (inicio: string, fin: string) => {
  const a = relojArgentina(new Date(inicio))
  const b = relojArgentina(new Date(fin))
  return `${fechaLarga(a.hoy)} · ${hhmm(a.ahora)} a ${hhmm(b.ahora)}`
}

export default function MiClase({ slug, token, espera = false }: { slug: string; token: string; espera?: boolean }) {
  const api = useMemo(() => apiDelSitio(slug), [slug])
  // El reloj solo existe en el navegador: hasta tenerlo, la pantalla de carga (nada se dibuja distinto en el servidor).
  const foto = useRelojReal()
  const [carga, setCarga] = useState<Carga | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [vuelta, setVuelta] = useState(0)

  useEffect(() => {
    let vigente = true
    Promise.all([
      buscarMiClase(api, token, espera),
      api.tienda().catch(() => null),
      api.recursos().catch(() => [] as Recurso[]),
    ]).then(
      ([mia, tienda, recursos]) => {
        if (!vigente) return
        setCarga({ mia, negocio: tienda ? negocioDeLaTienda(slug, tienda).negocio : null, recursos })
        setError(null)
      },
      e => { if (vigente) setError(mensajeParaElVisitante(e)) },
    )
    return () => { vigente = false }
  }, [api, slug, token, espera, vuelta])

  const contexto = useMemo(() => {
    const base = storefrontBase(slug) || ''
    return { real: true, ruta: rutaDelNegocio(slug, base), miClase: miClaseDelNegocio(slug, base) }
  }, [slug])

  if (error && !carga) {
    return (
      <Marco>
        <h1 className="rv-h1" style={{ fontSize: 24 }}>No pudimos abrir tu lugar</h1>
        <p className="rv-bajada" role="alert" style={{ margin: '10px auto 0' }}>{error}</p>
        <button type="button" className="rv-btn rv-btn--primario" style={{ marginTop: 18 }} onClick={() => { setError(null); setVuelta(v => v + 1) }}>Probar de nuevo</button>
      </Marco>
    )
  }
  if (!carga || !foto) return <Marco><p role="status" aria-live="polite" style={{ margin: 0, color: 'var(--color-muted)' }}>Cargando…</p></Marco>

  const contenido = !carga.mia
    ? <NoEsta />
    : carga.mia.tipo === 'reserva'
      ? <DeLaReserva carga={carga} reserva={carga.mia.mia.reserva} politica={carga.mia.mia.politica} recurso={carga.mia.mia.recurso} nombreNegocio={carga.negocio?.nombre || carga.mia.mia.negocio.nombre} ahoraMs={foto.ms} onCambio={() => setVuelta(v => v + 1)} api={api} token={token} />
      : <DeLaEspera carga={carga} espera={carga.mia.mia} nombreNegocio={carga.negocio?.nombre ?? ''} onCambio={() => setVuelta(v => v + 1)} api={api} token={token} />

  return (
    <SitioProvider valor={contexto}>
      {carga.negocio
        ? <Sitio negocio={carga.negocio} pagina="mi-clase"><style>{CSS_RESERVA}</style>{contenido}</Sitio>
        : <Marco><style>{CSS_RESERVA}</style>{contenido}</Marco>}
    </SitioProvider>
  )
}

/** La tarjeta del centro, como el final de la reserva. */
function Tarjeta({ icono, tono, titulo, bajada, children }: { icono: ReactNode; tono?: 'espera' | 'apagado'; titulo: string; bajada: ReactNode; children: ReactNode }) {
  return (
    <div className="gis-cont" style={{ maxWidth: 640, paddingTop: 32, width: '100%' }}>
      <div className="rv-card rv-card--pad rv-entra gim-tarjeta" style={{ textAlign: 'center', padding: 28 }}>
        <span className="gir-ok" data-espera={tono === 'espera' || undefined} data-apagado={tono === 'apagado' || undefined} aria-hidden>{icono}</span>
        <h1 className="rv-h1" style={{ marginTop: 14 }}>{titulo}</h1>
        <p className="rv-bajada" style={{ margin: '10px auto 0' }}>{bajada}</p>
        {children}
      </div>
      <style>{`.gir-ok[data-apagado='true'] { background: var(--color-surface-alt); color: var(--color-muted); }`}</style>
    </div>
  )
}

function NoEsta() {
  const { ruta } = useSitio()
  return (
    <Tarjeta icono={<X size={24} />} tono="apagado" titulo="No encontramos ese lugar" bajada="Revisá que el enlace esté completo: es el que te llegó por email o el que te dio el sitio al reservar.">
      <div className="rv-fila" style={{ justifyContent: 'center', marginTop: 20 }}>
        <Link href={ruta('reserva', '')} className="rv-btn rv-btn--primario">Reservar una clase</Link>
      </div>
    </Tarjeta>
  )
}

/** Cómo avisar cuando ya no se puede cancelar desde acá: el WhatsApp que el negocio cargó en su tienda. */
function Avisar({ negocio, texto }: { negocio: NegocioGym | null; texto: string }) {
  const wa = negocio?.telefono ? normalizarWhatsApp(negocio.telefono) : ''
  return (
    <div className="rv-nota rv-nota--aviso" style={{ marginTop: 20, textAlign: 'left', display: 'block' }}>
      <p style={{ margin: 0 }}>{texto}</p>
      {wa && <a className="gis-link" style={{ marginTop: 6 }} href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} aria-hidden /> Escribirle a {negocio?.nombre} por WhatsApp</a>}
    </div>
  )
}

interface PropsReserva {
  carga: Carga
  reserva: Reserva
  politica: { puedeCancelar: boolean; motivo: string | null; cancelarHasta: string | null }
  recurso: { id: string; nombre: string } | null
  nombreNegocio: string
  ahoraMs: number
  onCambio: () => void
  api: ReturnType<typeof apiDelSitio>
  token: string
}

function DeLaReserva({ carga, reserva: r, politica, recurso, nombreNegocio, ahoraMs, onCambio, api, token }: PropsReserva) {
  const { ruta } = useSitio()
  const [preguntar, setPreguntar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [avisar, aviso] = useAviso()
  const clase = recurso?.nombre || 'Tu clase'
  const { profe, sala } = profeYSala(carga.recursos, r.recursoId)
  const cuando = cuandoDe(r.inicio, r.fin)
  const empezo = Date.parse(r.inicio) <= ahoraMs
  const termino = Date.parse(r.fin) <= ahoraMs
  const activa = (r.estado === 'CONFIRMADA' || r.estado === 'PENDIENTE') && !empezo
  const negocio = nombreNegocio || 'el negocio'
  const hasta = politica.cancelarHasta ? relojArgentina(new Date(politica.cancelarHasta)) : null

  const cabecera = ((): { icono: ReactNode; tono?: 'espera' | 'apagado'; titulo: string; bajada: string } => {
    if (r.estado === 'CANCELADA') {
      const porElNegocio = r.canceladaPor === 'NEGOCIO'
      return {
        icono: <CalendarX2 size={24} />, tono: 'apagado',
        titulo: porElNegocio ? `${negocio} canceló tu lugar` : 'Cancelaste tu lugar',
        bajada: porElNegocio && r.motivoCancelacion ? r.motivoCancelacion : 'El lugar quedó libre para otra persona. Si querés, reservá otra clase.',
      }
    }
    if (r.estado === 'COMPLETADA') return { icono: <Check size={26} strokeWidth={3} />, titulo: 'Ya fuiste a esta clase', bajada: '¡Gracias por venir! Cuando quieras, reservá la próxima.' }
    if (r.estado === 'AUSENTE') return { icono: <CalendarX2 size={24} />, tono: 'apagado', titulo: 'Esta clase quedó como ausente', bajada: `Si fuiste y es un error, avisale a ${negocio}.` }
    if (r.estado === 'RETENIDA' || r.estado === 'VENCIDA') return { icono: <Hourglass size={24} />, tono: 'apagado', titulo: 'Esta reserva no se terminó', bajada: 'El lugar se guardó unos minutos y no se confirmó. Podés reservar de nuevo.' }
    if (termino) return { icono: <Check size={26} strokeWidth={3} />, titulo: 'Esta clase ya pasó', bajada: 'Cuando quieras, reservá la próxima.' }
    if (empezo) return { icono: <Check size={26} strokeWidth={3} />, titulo: 'Tu clase ya empezó', bajada: `Si estás por llegar, avisale a ${negocio}.` }
    if (r.estado === 'PENDIENTE') return { icono: <Hourglass size={24} />, tono: 'espera', titulo: 'Recibimos tu pedido', bajada: `${negocio} tiene que confirmarlo.${r.clienteEmail ? ` Te avisamos a ${r.clienteEmail}.` : ''}` }
    return { icono: <Check size={26} strokeWidth={3} />, titulo: 'Tu lugar está reservado', bajada: `Te esperamos, ${r.clienteNombre.trim().split(/\s+/)[0] || 'te esperamos'}.` }
  })()

  const cancelar = async () => {
    if (enviando) return
    setEnviando(true)
    const res = await cancelarMiLugar(api, token)
    setEnviando(false)
    if (!res.ok) { avisar(res.mensaje, undefined, 'error'); return }
    setPreguntar(false)
    avisar('Listo: cancelaste tu lugar', 'Quedó libre para otra persona.')
    onCambio()
  }

  const calendario = () => {
    const a = relojArgentina(new Date(r.inicio))
    const b = relojArgentina(new Date(r.fin))
    descargarICS(generarICS([{
      uid: `${r.codigo}-${a.hoy}@orbita`, titulo: `${clase} · ${negocio}`,
      inicio: { fecha: a.hoy, minuto: a.ahora }, fin: { fecha: b.hoy, minuto: b.ahora }, lugar: [sala, carga.negocio?.direccion].filter(Boolean).join(' · ') || negocio,
    }], { nombre: negocio }), `clase-${a.hoy}`)
  }

  return (
    <Tarjeta icono={cabecera.icono} tono={cabecera.tono} titulo={cabecera.titulo} bajada={cabecera.bajada}>
      <div className="gir-codigo"><span className="rv-rotulo">Código</span><b className="rv-num">{r.codigo}</b></div>
      <dl className="gir-ticket" style={{ textAlign: 'left', marginTop: 20 }}>
        <div><dt>Clase</dt><dd>{clase}</dd></div>
        <div><dt>Cuándo</dt><dd>{cuando}</dd></div>
        {(sala || profe) && <div><dt>Dónde</dt><dd>{[sala, profe ? `con ${profe}` : ''].filter(Boolean).join(' · ')}</dd></div>}
        <div><dt>A nombre de</dt><dd>{r.clienteNombre}</dd></div>
      </dl>

      {activa && !politica.puedeCancelar && <Avisar negocio={carga.negocio} texto={politica.motivo ?? `Ya no se puede cancelar desde acá: avisale a ${negocio}.`} />}

      <div className="rv-fila" style={{ justifyContent: 'center', marginTop: 20 }}>
        {activa && <button type="button" className="rv-btn" onClick={calendario}><CalendarPlus size={16} aria-hidden /> Agregar al calendario</button>}
        {activa && politica.puedeCancelar && <button type="button" className="rv-btn rv-btn--peligro" onClick={() => setPreguntar(true)}><CalendarX2 size={16} aria-hidden /> Cancelar mi lugar</button>}
        <Link href={ruta('reserva', '')} className={`rv-btn${activa ? '' : ' rv-btn--primario'}`}>{activa ? 'Reservar otra clase' : 'Reservar una clase'}</Link>
      </div>
      {activa && politica.puedeCancelar && hasta && (
        <p className="rv-ayuda" style={{ margin: '14px 0 0' }}>Podés cancelar desde acá hasta el {fechaLarga(hasta.hoy).toLowerCase()} a las {hhmm(hasta.ahora)}. Para cambiar de clase, cancelá y reservá otra.</p>
      )}

      {preguntar && (
        <Modal
          titulo="¿Cancelás tu lugar?" icono={<CalendarX2 size={20} aria-hidden style={{ color: 'var(--color-error)', flexShrink: 0 }} />}
          bajada={`${clase}, ${cuando.toLowerCase()}. Queda libre para otra persona y no se puede deshacer.`}
          onCerrar={() => { if (!enviando) setPreguntar(false) }}
          pie={<>
            <button type="button" className="rv-btn" onClick={() => setPreguntar(false)} disabled={enviando}>No, lo mantengo</button>
            <button type="button" className="rv-btn rv-btn--peligro" onClick={() => void cancelar()} disabled={enviando} aria-busy={enviando}>{enviando ? 'Cancelando…' : 'Sí, cancelar'}</button>
          </>}
        >
          <p className="rv-ayuda" style={{ margin: 0 }}>Si después querés venir, vas a tener que reservar de nuevo (si queda lugar).</p>
        </Modal>
      )}
      {aviso}
    </Tarjeta>
  )
}

interface PropsEspera {
  carga: Carga
  espera: { estado: 'ESPERANDO' | 'TOMADA' | 'CANCELADA'; posicion: number | null; inicio: string; fin: string; reserva: { token: string } | null; recurso?: { nombre: string } | null }
  nombreNegocio: string
  onCambio: () => void
  api: ReturnType<typeof apiDelSitio>
  token: string
}

function DeLaEspera({ espera: e, nombreNegocio, onCambio, api, token }: PropsEspera) {
  const { ruta, miClase } = useSitio()
  const [preguntar, setPreguntar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [avisar, aviso] = useAviso()
  const clase = e.recurso?.nombre || 'La clase'
  const cuando = cuandoDe(e.inicio, e.fin)
  const negocio = nombreNegocio || 'el negocio'

  const salir = async () => {
    if (enviando) return
    setEnviando(true)
    const res = await salirDeLaLista(api, token)
    setEnviando(false)
    if (!res.ok) { avisar(res.mensaje, undefined, 'error'); return }
    setPreguntar(false)
    avisar('Listo: saliste de la lista de espera')
    onCambio()
  }

  const ticket = (
    <dl className="gir-ticket" style={{ textAlign: 'left', marginTop: 20 }}>
      <div><dt>Clase</dt><dd>{clase}</dd></div>
      <div><dt>Cuándo</dt><dd>{cuando}</dd></div>
    </dl>
  )

  if (e.estado === 'TOMADA') {
    return (
      <Tarjeta icono={<Check size={26} strokeWidth={3} />} titulo="Se liberó un lugar y es tuyo" bajada="Estabas en la lista de espera y pasaste a tener tu lugar en la clase.">
        {ticket}
        <div className="rv-fila" style={{ justifyContent: 'center', marginTop: 20 }}>
          {e.reserva && miClase && <Link href={miClase(e.reserva.token)} className="rv-btn rv-btn--primario">Ver o cancelar tu lugar</Link>}
        </div>
      </Tarjeta>
    )
  }
  if (e.estado === 'CANCELADA') {
    return (
      <Tarjeta icono={<CalendarX2 size={24} />} tono="apagado" titulo="Ya no estás en la lista de espera" bajada="Si todavía querés ir, fijate si se liberó un lugar o anotate en otra clase.">
        {ticket}
        <div className="rv-fila" style={{ justifyContent: 'center', marginTop: 20 }}>
          <Link href={ruta('reserva', '')} className="rv-btn rv-btn--primario">Reservar una clase</Link>
        </div>
        {aviso}
      </Tarjeta>
    )
  }
  return (
    <Tarjeta icono={<Hourglass size={24} />} tono="espera" titulo="Estás en la lista de espera" bajada={`${e.posicion ? `Estás en el lugar ${e.posicion} de la lista. ` : ''}Si alguien cancela, el lugar pasa a ser tuyo y ${negocio} te avisa.`}>
      {ticket}
      <div className="rv-fila" style={{ justifyContent: 'center', marginTop: 20 }}>
        <button type="button" className="rv-btn rv-btn--peligro" onClick={() => setPreguntar(true)}>Salir de la lista</button>
        <Link href={ruta('reserva', '')} className="rv-btn">Ver otras clases</Link>
      </div>
      {preguntar && (
        <Modal
          titulo="¿Salís de la lista de espera?" bajada={`${clase}, ${cuando.toLowerCase()}.`}
          onCerrar={() => { if (!enviando) setPreguntar(false) }}
          pie={<>
            <button type="button" className="rv-btn" onClick={() => setPreguntar(false)} disabled={enviando}>No, sigo esperando</button>
            <button type="button" className="rv-btn rv-btn--peligro" onClick={() => void salir()} disabled={enviando} aria-busy={enviando}>{enviando ? 'Saliendo…' : 'Sí, salir'}</button>
          </>}
        >
          <p className="rv-ayuda" style={{ margin: 0 }}>Si se libera un lugar, ya no va a ser para vos.</p>
        </Modal>
      )}
      {aviso}
    </Tarjeta>
  )
}
