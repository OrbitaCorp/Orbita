// "Mis turnos" en el sitio de un negocio real: <slug>.orbita.site/mis-turnos.
// La demo tiene la suya (MisTurnos.tsx), con una cuenta de ejemplo por WhatsApp;
// esta usa la cuenta de Tienda, que es la que existe.
//
// Con sesión: los turnos que vienen y los anteriores, cada uno con su estado. Un
// turno se abre en su página (/mi-turno/<token>), que es donde se cambia o se
// cancela: acá no se repite. Solo aparecen los turnos guardados en la cuenta
// (ver cuenta.ts), no los que coinciden por email o teléfono, que pueden ser de
// otra persona.
//
// Sin sesión: para qué sirve la cuenta y cómo entrar, aclarando que no hace
// falta para reservar. Como el equipo puede ser compartido, se ve de quién es la
// cuenta y se puede cerrar la sesión acá mismo.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { CalendarCheck, ChevronRight, LogOut, RotateCcw } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { ReservasApiError, sitio } from '@/lib/reservasApi/cliente'
import type { Estado, MiReservaEnLista } from '@/lib/reservasApi/tipos'
import { fechaLarga, hhmm, partes } from '@/lib/reservas/fechas'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { ahoraArgentina } from '@/modules/turnos/datos/origen/mapear'
import { TurnosDelEquipo } from './TurnosDelEquipo'
import { rutaIngresar, tomarPorGuardar, useCuenta, type CuentaCliente } from './cuenta'
import SitioNegocio from './SitioNegocio'
import { rutaMiTurno, useRuta } from './piezas'
import { OrbitaVacia } from './reserva/Confirmacion'
import { EstiloReserva } from './reserva/estilo'
import { Fondo } from './reserva/piezas'
import type { TemaNegocio } from './tema'

/** En qué quedó cada turno, en una o dos palabras. Uno confirmado que ya pasó todavía no lo cerró el negocio. */
export function estadoEnLista(estado: Estado, yaPaso: boolean): string {
  if (estado === 'CANCELADA') return 'Cancelado'
  if (estado === 'AUSENTE') return 'No fuiste'
  if (estado === 'COMPLETADA' || yaPaso) return 'Pasado'
  return estado === 'PENDIENTE' ? 'Por confirmar' : 'Confirmado'
}

/** "Jueves 3 de diciembre", con el año si no es este. */
export const diaConAnio = (fecha: string, hoy: string) =>
  partes(fecha).anio === partes(hoy).anio ? fechaLarga(fecha) : `${fechaLarga(fecha)} de ${partes(fecha).anio}`

export default function MisTurnosReal({ slug, rubro }: { slug: string; rubro: RubroTurnos }) {
  const cuenta = useCuenta(slug)
  return (
    <SitioNegocio rubro={rubro} pagina="mis-turnos" forma="simple" ctaMovil={false}>
      {t => (
        <div className="tur" data-oscuro={t.oscuro} data-mayus={!!t.mayus}>
          <EstiloReserva />
          <style>{CSS}</style>
          <Fondo t={t} />
          <div className="tur-cont tumt">
            {cuenta === undefined
              ? <p role="status" className="tur-bajada">Abriendo tus turnos…</p>
              // key: si cambia la cuenta, no queda nada de la anterior en pantalla.
              : cuenta ? <ConCuenta key={cuenta.id} slug={slug} t={t} cuenta={cuenta} rubro={rubro} /> : <SinCuenta slug={slug} t={t} rubro={rubro} />}
          </div>
        </div>
      )}
    </SitioNegocio>
  )
}

function SinCuenta({ slug, t, rubro }: { slug: string; t: TemaNegocio; rubro: RubroTurnos }) {
  const ruta = useRuta()
  const aca = ruta('mis-turnos', rubro.key)
  return (
    <div className="tur-vacio tur-entra">
      <OrbitaVacia><CalendarCheck size={40} strokeWidth={1.5} aria-hidden /></OrbitaVacia>
      <h1 className="tur-h tumt-titulo">Tus turnos en {t.nombre}</h1>
      <p className="tur-bajada" style={{ margin: '12px auto 0' }}>Con tu cuenta ves todos tus turnos juntos. No hace falta para reservar: cada turno también se maneja desde su enlace.</p>
      <div className="tumt-acciones">
        <a href={rutaIngresar(slug, aca)} className="tur-btn">Ingresar</a>
        <a href={rutaIngresar(slug, aca, 'registro')} className="tur-btn tur-btn--sec">Crear cuenta</a>
      </div>
      <TurnosDelEquipo slug={slug} conQuitar />
    </div>
  )
}

type Carga = { proximas: MiReservaEnLista[]; anteriores: MiReservaEnLista[]; hayMas: boolean; pagina: number }

const mensaje = (e: unknown, otro: string) => (e instanceof Error && e.message ? e.message : otro)

/** Guarda el turno que esperaba a que la persona ingresara, si hay uno. Devuelve qué decirle, o null. */
async function guardarPendiente(slug: string): Promise<string | null> {
  const token = tomarPorGuardar(slug)
  if (!token) return null
  try {
    await sitio(slug).guardar(token)
    return 'Listo: guardamos el turno en tu cuenta.'
  } catch (e) {
    return mensaje(e, 'No pudimos guardar el turno. Probá desde su enlace.')
  }
}

function ConCuenta({ slug, t, cuenta, rubro }: { slug: string; t: TemaNegocio; cuenta: CuentaCliente; rubro: RubroTurnos }) {
  const { logout } = useAuth()
  const ruta = useRuta()
  const [carga, setCarga] = useState<Carga | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [vencida, setVencida] = useState(false)
  const [masCargando, setMasCargando] = useState(false)
  const [vuelta, setVuelta] = useState(0)
  // Un solo guardado aunque el efecto corra dos veces (StrictMode en desarrollo): todos esperan el mismo.
  const guardado = useRef<Promise<string | null> | null>(null)

  useEffect(() => {
    let vivo = true
    const traer = async () => {
      // Si venía de "Guardar en Mis turnos", primero se guarda ese: así ya sale en la lista.
      guardado.current ??= guardarPendiente(slug)
      const aviso = await guardado.current
      if (vivo && aviso) setAviso(aviso)
      const r = await sitio(slug).mias({ modulo: 'TURNOS' })
      if (vivo) { setCarga({ ...r, pagina: 1 }); setError(null) }
    }
    traer().catch((e: unknown) => {
      if (!vivo) return
      if (e instanceof ReservasApiError && e.status === 401) setVencida(true)
      else setError(mensaje(e, 'No pudimos traer tus turnos. Probá de nuevo en un rato.'))
    })
    return () => { vivo = false }
  }, [slug, vuelta])

  // La sesión venció y no se pudo renovar: es lo mismo que no tener una.
  if (vencida) return <SinCuenta slug={slug} t={t} rubro={rubro} />

  const verMas = async () => {
    if (!carga) return
    setMasCargando(true)
    try {
      const pagina = carga.pagina + 1
      const r = await sitio(slug).mias({ modulo: 'TURNOS', pagina })
      // Si entró un turno nuevo en el medio, las páginas se corren: no se repite ninguno.
      setCarga(c => {
        if (!c) return c
        const vistos = new Set(c.anteriores.map(x => x.token))
        return { ...c, anteriores: [...c.anteriores, ...r.anteriores.filter(x => !vistos.has(x.token))], hayMas: r.hayMas, pagina }
      })
      setError(null)
    } catch (e) {
      setError(mensaje(e, 'No pudimos traer más turnos. Probá de nuevo.'))
    } finally {
      setMasCargando(false)
    }
  }

  const nada = carga && carga.proximas.length === 0 && carga.anteriores.length === 0
  return (
    <>
      <header className="tumt-cab">
        <div style={{ minWidth: 0 }}>
          <h1 className="tur-h tumt-titulo">Mis turnos</h1>
          <p className="tur-bajada tumt-cuenta">{cuenta.nombre}{cuenta.email ? ` · ${cuenta.email}` : ''}</p>
        </div>
        <button type="button" className="tur-enlace" onClick={() => void logout()}><LogOut size={16} aria-hidden /> Cerrar sesión</button>
      </header>

      {aviso && <p role="status" className="tur-aviso" style={{ margin: '0 0 24px' }}>{aviso}</p>}
      {!carga && !error && <p role="status" className="tur-bajada">Abriendo tus turnos…</p>}
      {error && (
        <div role="alert" className="tur-aviso tumt-error">
          <span>{error}</span>
          {!carga && <button type="button" className="tur-btn tur-btn--sec tur-btn--chico" onClick={() => { setError(null); setVuelta(v => v + 1) }}>Probar de nuevo</button>}
        </div>
      )}

      {nada && (
        <section className="tumt-nada">
          <h2 className="tur-h tumt-sub">Todavía no tenés turnos guardados</h2>
          <p className="tur-bajada">Los que reserves con tu cuenta abierta aparecen acá. Si ya reservaste uno, abrí su enlace y tocá “Guardar en Mis turnos”.</p>
          <Link href={ruta('reserva', rubro.key)} className="tur-btn" style={{ marginTop: 20 }}>Reservar turno</Link>
        </section>
      )}

      {carga && !nada && (
        <>
          <section aria-labelledby="tumt-prox">
            <h2 id="tumt-prox" className="tur-h tumt-sub">Próximos</h2>
            {carga.proximas.length > 0
              ? <Lista slug={slug} turnos={carga.proximas} />
              : <p className="tur-bajada">No tenés turnos por venir. <Link href={ruta('reserva', rubro.key)} className="tur-enlace">Reservar turno</Link></p>}
          </section>
          {carga.anteriores.length > 0 && (
            <section aria-labelledby="tumt-ant" style={{ marginTop: 40 }}>
              <h2 id="tumt-ant" className="tur-h tumt-sub">Anteriores</h2>
              <Lista slug={slug} turnos={carga.anteriores} yaPasaron />
              {carga.hayMas && (
                <button type="button" className="tur-btn tur-btn--sec tur-btn--chico" style={{ marginTop: 16 }} disabled={masCargando} onClick={() => void verMas()}>
                  {masCargando ? 'Buscando…' : 'Ver más'}
                </button>
              )}
            </section>
          )}
        </>
      )}
    </>
  )
}

function Lista({ slug, turnos, yaPasaron = false }: { slug: string; turnos: MiReservaEnLista[]; yaPasaron?: boolean }) {
  const ruta = useRuta()
  const { hoy } = ahoraArgentina()
  return (
    <ul className="tumt-lista">
      {turnos.map(x => (
        <li key={x.token}>
          <Link href={rutaMiTurno(slug, x.token)} className="tumt-fila" data-pasado={yaPasaron}>
            <span className="tumt-cuando">
              <span>{x.fecha === hoy ? 'Hoy' : diaConAnio(x.fecha, hoy)}</span>
              <span className="tur-num">{hhmm(x.inicioMinutos)}</span>
            </span>
            <span className="tumt-que">
              <b>{x.servicio ?? 'Turno'}</b>
              <span>{x.recurso} · {estadoEnLista(x.estado, yaPasaron)}</span>
            </span>
            <ChevronRight size={18} aria-hidden className="tumt-ir" />
          </Link>
          {yaPasaron && !!x.servicioIds?.length && (
            <Link href={ruta('reserva', '', { repetir: x.servicioIds.join(','), ...(x.recursoId ? { con: x.recursoId } : {}) })} className="tur-enlace tumt-repetir"><RotateCcw size={15} aria-hidden /> Repetir</Link>
          )}
        </li>
      ))}
    </ul>
  )
}

const CSS = `
  .tumt { max-width: 760px; padding-top: 40px; padding-bottom: 48px; }
  .tumt-titulo { font-size: clamp(28px, 5vw, 38px); font-weight: 700; }
  .tumt-sub { font-size: 20px; font-weight: 700; margin: 0 0 12px; }
  .tumt-cab { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; margin-bottom: 28px; }
  .tumt-cuenta { margin-top: 6px; overflow-wrap: anywhere; }
  .tumt-acciones { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin-top: 24px; }
  .tumt-acciones > a { text-decoration: none; }
  .tumt-error { flex-wrap: wrap; justify-content: space-between; margin: 0 0 24px; color: var(--color-text); }
  .tumt-nada .tur-btn { text-decoration: none; }
  .tumt-lista { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  .tumt-fila { display: grid; grid-template-columns: 210px minmax(0, 1fr) auto; align-items: center; gap: 4px 18px; min-height: 64px; padding: 14px 18px;
    border: 1px solid var(--color-border); border-radius: var(--tur-r); background: var(--color-surface); color: var(--color-text); text-decoration: none; transition: border-color 180ms ease; }
  .tumt-fila:hover { border-color: var(--color-primary); }
  .tumt-fila:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .tumt-cuando { display: flex; flex-direction: column; gap: 2px; font-size: 15px; font-weight: 600; }
  .tumt-cuando .tur-num { font-size: 18px; }
  .tumt-fila[data-pasado="true"] .tumt-cuando { font-weight: 500; color: var(--color-body); }
  .tumt-que { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 15px; line-height: 1.45; overflow-wrap: anywhere; }
  .tumt-que > span { font-size: 14px; color: var(--color-body); }
  .tumt-ir { color: var(--color-body); }
  .tumt-repetir { margin-left: 12px; }
  @media (max-width: 600px) {
    .tumt { padding-top: 28px; }
    .tumt-fila { grid-template-columns: minmax(0, 1fr) auto; }
    .tumt-cuando { grid-column: 1; flex-direction: row; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
    .tumt-que { grid-column: 1; }
    .tumt-ir { grid-column: 2; grid-row: 1 / span 2; }
  }
  @media (prefers-reduced-motion: reduce) { .tumt-fila { transition: none; } }
`
