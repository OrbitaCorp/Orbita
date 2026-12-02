// Resumen del día: lo primero que ve el dueño al entrar al panel de Turnos,
// con la forma del Dashboard de Tienda: el saludo con lo que hay que saber
// hoy, los números del día (contra el mismo día de la semana pasada), lo que
// está pasando ahora, los turnos que vienen, la semana, la ocupación y los
// huecos para ofrecer.
//
// Los indicadores (hoy, la semana y la ocupación) llegan ya calculados: en un
// negocio real, de la API; en la demo, de los turnos de ejemplo (la cuenta está
// en datos/resumen.ts). Si la API no contesta, se dice y se puede reintentar:
// no se muestran números calculados acá. Las listas (lo que sigue, los huecos)
// salen de la agenda, que el panel mantiene igual a lo que contó la API.
//
// Cada hueco es un botón: abre "Nuevo turno" con esa hora y esa agenda ya
// elegidas. "Compartir" arma el mensaje con los horarios libres para WhatsApp,
// y el aviso de los turnos sin confirmar abre el primero para confirmarlo o
// recordárselo.
//
// Los huecos y la ocupación se miden contra el horario de cada agenda (su
// mañana y su tarde), sin los feriados, las vacaciones ni los bloqueos: el
// corte del mediodía no es un hueco para ofrecer.
// Quien entra con un rol del equipo ve este mismo resumen con lo suyo: sus
// turnos, y sin los ingresos si su rol no ve los números.
import { useState } from 'react'
import { CalendarCheck, Gauge, UserX, Wallet, ArrowRight, Plus, Send, BellRing, CalendarDays, RotateCw } from 'lucide-react'
import { Avatar } from '@/design-system/components/Avatar'
import { Skeleton } from '@/design-system/components/Skeleton'
import { Encabezado, Kpi } from '@/design-system/reservas/piezas'
import { DIAS, horaTxt, type Turno, type Cliente, type Recurso, type RubroTurnos } from '@/modules/turnos/datos'
import { AHORA, HOY_TXT, HOY_DIA, type Tramo } from '@/modules/turnos/horario'
import { Barra } from './piezasPanel'
import TurnosLista from './TurnosLista'
import { SLOT, horariosLibres, huecosDe, lunesDe, rangoSemana, type MensajeWA, type NuevoTurnoPre } from '../datos/agenda'
import { ocupacion, sumar, type Resumenes } from '../datos/resumen'
import { plata } from '../datos/equipo'

const saludo = (min: number) => (min < 12 * 60 ? 'Buen día' : min < 20 * 60 ? 'Buenas tardes' : 'Buenas noches')
const faltan = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`)

const CSS = `
  .tu-res-aviso { width: 100%; align-items: center; margin-bottom: 16px; text-align: left; font: inherit; font-size: 13.5px; cursor: pointer; }
  .tu-res-aviso > span { flex: 1; min-width: 0; }
  .tu-res-aviso:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .tu-res-error { align-items: center; flex-wrap: wrap; margin-bottom: 16px; }
  .tu-res-error > span { flex: 1 1 220px; min-width: 0; }
  .tu-res-ahora { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }
  .tu-res-mini { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; }
  .tu-res-mini-cab { display: flex; align-items: center; gap: 8px; }
  .tu-res-mini-cab > .rv-num { margin-left: auto; font-size: 12px; color: var(--color-muted); }
  .tu-res-mini-quien { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .tu-res-mini-quien > span { min-width: 0; }
  .tu-res-mini-quien b { display: block; font-size: 14px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-res-mini-quien small { display: block; font-size: 12.5px; color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-res-hora { width: 54px; height: 34px; border-radius: 8px; flex-shrink: 0; display: grid; place-items: center; font-size: 13px; font-weight: 600; color: var(--chip-primary-fg); background: var(--color-primary-bg); }
  .tu-res-cols { display: grid; grid-template-columns: minmax(0, 2fr) minmax(290px, 1fr); gap: 16px; align-items: start; margin-top: 16px; }
  .tu-res-ocup { display: flex; flex-direction: column; gap: 14px; }
  .tu-res-ocup > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 10px; align-items: baseline; font-size: 13.5px; }
  .tu-res-ocup b { color: var(--color-text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tu-res-ocup small { font-size: 12.5px; color: var(--color-muted); white-space: nowrap; }
  .tu-res-ocup .tu-barra { grid-column: 1 / -1; }
  .tu-res-semana { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  .tu-res-semana th, .tu-res-semana td { padding: 9px 0; border-top: 1px solid var(--color-border); text-align: right; font-weight: 400; color: var(--color-muted); }
  .tu-res-semana thead th { padding: 0 0 8px; border-top: none; font-size: 12.5px; }
  .tu-res-semana th:first-child { text-align: left; color: var(--color-body); }
  .tu-res-semana td { padding-left: 12px; white-space: nowrap; }
  .tu-res-semana td:nth-child(2) { color: var(--color-text); font-weight: 600; }
  .tu-res-semana .skel { margin-left: auto; }
  .tu-res-huecos { display: flex; flex-wrap: wrap; gap: 6px; }
  .tu-res-agenda { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600; color: var(--color-body); margin: 14px 0 7px; }
  .tu-res-agenda > i { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  @media (max-width: 1024px) { .tu-res-cols { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 768px) {
    /* En celular cada hueco es un botón de 44 px en una grilla pareja. */
    .tu-res-huecos { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 8px; }
    .tu-res-huecos > .rv-chip { justify-content: center; }
  }
  @media (max-width: 640px) { .tu-res-ahora { grid-template-columns: minmax(0, 1fr); } }
`

interface Props {
  negocio: string
  /** A quién se saluda: el negocio o, si entra alguien del equipo, su nombre. */
  saludo: string
  rubro: RubroTurnos
  /** Los turnos de hoy. */
  turnos: Turno[]
  /** Los indicadores de cada agenda, o null mientras llegan (o si fallaron). */
  indicadores: Resumenes | null
  /** Por qué no se pudieron traer los indicadores. */
  error: string | null
  onReintentar: () => void
  /** El enlace donde reserva un cliente, para el mensaje con los huecos. */
  enlaceReserva: () => string
  clientes: Cliente[]
  recursos: Recurso[]
  /** En qué tramos atiende hoy cada agenda. */
  jornada: (recursoId: string) => Tramo[]
  /** Cuánto dura cada servicio que se puede dar (los activos del panel): el más corto define qué hueco se puede ofrecer. */
  duraciones: number[]
  /** Quien mira puede dar turnos. */
  puedeAgendar: boolean
  /** Quien mira puede ver los ingresos del negocio. */
  verNumeros: boolean
  onAbrir: (t: Turno) => void
  onIr: (vista: string) => void
  onNuevo: (pre?: NuevoTurnoPre) => void
  onCompartir: (m: MensajeWA) => void
}

const A_LA_VISTA = 6

export default function ResumenDia({ negocio, saludo: aQuien, rubro, turnos, indicadores, error, onReintentar, enlaceReserva, clientes, recursos, jornada, duraciones, puedeAgendar, verNumeros, onAbrir, onIr, onNuevo, onCompartir }: Props) {
  const [desplegados, setDesplegados] = useState<string[]>([])
  const nombre = (id: string) => clientes.find(c => c.id === id)?.nombre ?? '—'
  const activos = turnos.filter(t => t.estado !== 'cancelado')
  // Los indicadores de las agendas que ve quien mira, sumados.
  const agendas = recursos.map(r => r.id)
  const hoy = indicadores && sumar(indicadores.hoy, agendas)
  const pasado = indicadores && sumar(indicadores.mismoDiaPasado, agendas)
  const semana = indicadores && sumar(indicadores.semana, agendas)
  const semanaPasada = indicadores && sumar(indicadores.semanaPasada, agendas)
  // Mientras llegan, una silueta; si fallaron, una raya (arriba se dice por qué).
  const vacio = (ancho: number) => (error ? '—' : <Skeleton width={ancho} height={14} />)
  const pct = (n: number) => `${Math.round(n * 100)}%`
  const contraDia = `vs. ${DIAS[HOY_DIA].toLowerCase()} pasado`
  // La variación contra el mismo día de la semana pasada, para el chip del indicador: sin dato de antes, no hay chip.
  const variacion = (hoy: number, antes: number) => (antes > 0 ? { valor: Math.round(((hoy - antes) / antes) * 1000) / 10 } : undefined)
  const proximos = turnos.filter(t => t.inicio + t.duracion > AHORA && t.estado !== 'cancelado').sort((a, b) => a.inicio - b.inicio)
  // El tiempo libre de acá al cierre, en bloques de media hora.
  const libresFuturos = recursos.map(r => ({ r, libres: huecosDe(turnos, jornada(r.id), r.id).filter(m => m >= AHORA) }))
  const totalLibres = libresFuturos.reduce((s, x) => s + x.libres.length, 0)
  // Lo que se ofrece son los horarios donde entra al menos el servicio más corto: los mismos que
  // muestra "Nuevo turno". Media hora suelta no sirve si nada dura tan poco (la estética arranca en 40 min).
  const masCorto = duraciones.length ? Math.min(...duraciones) : SLOT
  const ofrecibles = recursos.map(r => ({ r, libres: horariosLibres(turnos, jornada(r.id), r.id, masCorto, 0) }))
  const totalOfrecibles = ofrecibles.reduce((s, x) => s + x.libres.length, 0)
  const pendientes = turnos.filter(t => t.estado === 'pendiente').sort((a, b) => a.inicio - b.inicio)
  const sinConfirmar = pendientes.length
  const etiquetaRecurso = rubro.modo === 'profesional' ? rubro.profesional : 'Espacio'
  const enCurso = turnos.find(t => t.estado === 'en-curso')
  const sigue = proximos.find(t => t.inicio > AHORA)
  const avance = enCurso ? Math.min(1, Math.max(0, (AHORA - enCurso.inicio) / enCurso.duracion)) : 0

  const compartir = () => {
    const conLugar = ofrecibles.filter(x => x.libres.length > 0)
    onCompartir({
      titulo: 'Compartir los huecos de hoy',
      texto: `¡Hola! Hoy en ${negocio} nos quedan estos horarios libres:\n\n${conLugar.map(({ r, libres }) => `${r.nombre}: ${libres.map(horaTxt).join(', ')}`).join('\n')}\n\nReservá el tuyo acá: ${enlaceReserva()}`,
    })
  }

  return (
    <div className="rv-pagina">
      <style>{CSS}</style>

      <Encabezado
        rotulo={HOY_TXT}
        titulo={`${saludo(AHORA)}, ${aQuien}`}
        bajada={<>Hoy tenés <b style={{ color: 'var(--color-text)' }}>{activos.length} turno{activos.length === 1 ? '' : 's'}</b>. Quedan <b style={{ color: 'var(--color-text)' }}>{proximos.length} por delante</b>{sigue ? <> y el próximo arranca en <b style={{ color: 'var(--color-text)' }}>{faltan(sigue.inicio - AHORA)}</b>.</> : '.'}</>}
        acciones={<>
          <button type="button" className="rv-btn" onClick={() => onIr('agenda')}><CalendarDays size={16} /> Ver agenda</button>
          {puedeAgendar && <button type="button" className="rv-btn rv-btn--primario" onClick={() => onNuevo()}><Plus size={16} /> Nuevo turno</button>}
        </>}
      />

      {sinConfirmar > 0 && (
        <button type="button" onClick={() => onAbrir(pendientes[0])} className="rv-nota rv-nota--aviso tu-res-aviso">
          <BellRing size={17} aria-hidden />
          <span>
            Tenés <b>{sinConfirmar} turno{sinConfirmar === 1 ? '' : 's'} sin confirmar</b> para hoy{sinConfirmar === 1 ? ':' : '. El primero:'} {nombre(pendientes[0].clienteId).split(' ')[0]} a las <span className="rv-num">{horaTxt(pendientes[0].inicio)}</span>. {puedeAgendar ? 'Tocá para confirmarlo o mandarle un recordatorio.' : 'Tocá para verlo.'}
          </span>
          <ArrowRight size={16} aria-hidden />
        </button>
      )}

      {error && (
        <div className="rv-nota rv-nota--aviso tu-res-error" role="alert">
          <span><b>No pudimos traer los indicadores.</b> {error}</span>
          <button type="button" className="rv-btn rv-btn--sm" onClick={onReintentar}><RotateCw size={14} /> Reintentar</button>
        </div>
      )}

      <div className={`rv-kpis${verNumeros ? '' : ' rv-kpis--3'}`} aria-busy={!indicadores && !error}>
        <Kpi label="Turnos hoy" valor={hoy ? hoy.turnos : vacio(36)} Icon={CalendarCheck} delta={hoy && pasado ? variacion(hoy.turnos, pasado.turnos) : undefined} nota={pasado && pasado.turnos > 0 ? contraDia : recursos.length > 1 ? 'en todas las agendas' : 'en la agenda'} />
        <Kpi label="Ocupación de hoy" valor={hoy ? pct(ocupacion(hoy)) : vacio(52)} Icon={Gauge} nota={!hoy ? 'del horario de atención' : hoy.abiertos ? `${faltan(hoy.minutos)} de ${faltan(hoy.abiertos)}` : 'hoy no hay atención'} />
        <Kpi label="Ausencias" valor={hoy ? hoy.ausentes : vacio(28)} Icon={UserX} nota="en lo que va del día" />
        {verNumeros && <Kpi label="Ingresos estimados" valor={hoy ? plata(hoy.ingresos) : vacio(96)} Icon={Wallet} delta={hoy && pasado ? variacion(hoy.ingresos, pasado.ingresos) : undefined} nota={pasado && pasado.ingresos > 0 ? contraDia : 'si vienen todos'} />}
      </div>

      {(enCurso || sigue) && (
        <div className="tu-res-ahora">
          {enCurso && (
            <button type="button" className="rv-card rv-card--accion tu-res-mini" onClick={() => onAbrir(enCurso)}>
              <span className="tu-res-mini-cab"><span className="rv-rotulo" style={{ color: 'var(--chip-primary-fg)' }}>En curso</span><span className="rv-num">hasta {horaTxt(enCurso.inicio + enCurso.duracion)}</span></span>
              <span className="tu-res-mini-quien">
                <Avatar name={nombre(enCurso.clienteId)} size={34} />
                <span><b>{nombre(enCurso.clienteId)}</b><small>{enCurso.servicio}</small></span>
              </span>
              <Barra valor={avance} label="Avance del turno" />
            </button>
          )}
          {sigue && (
            <button type="button" className="rv-card rv-card--accion tu-res-mini" onClick={() => onAbrir(sigue)}>
              <span className="tu-res-mini-cab"><span className="rv-rotulo">Sigue</span><span className="rv-num">en {faltan(sigue.inicio - AHORA)}</span></span>
              <span className="tu-res-mini-quien">
                <span className="tu-res-hora rv-num">{horaTxt(sigue.inicio)}</span>
                <span><b>{nombre(sigue.clienteId)}</b><small>{sigue.servicio} · {recursos.find(r => r.id === sigue.recursoId)?.nombre}</small></span>
              </span>
            </button>
          )}
        </div>
      )}

      <div className="tu-res-cols">
        <section style={{ minWidth: 0 }}>
          <div className="rv-entre" style={{ marginBottom: 10 }}>
            <h2 className="rv-h2">Próximos turnos</h2>
            <button type="button" onClick={() => onIr('agenda')} className="rv-btn rv-btn--sm rv-btn--fantasma" style={{ color: 'var(--rv-tinta-link, var(--chip-primary-fg))' }}>Ver agenda <ArrowRight size={14} /></button>
          </div>
          <TurnosLista turnos={proximos} clientes={clientes} recursos={recursos} onAbrir={onAbrir} etiquetaRecurso={etiquetaRecurso} />
        </section>

        <div className="rv-pila" style={{ gap: 16 }}>
          <section className="rv-card rv-card--pad">
            <h2 className="rv-h2" id="tu-res-semana">Esta semana</h2>
            <p className="rv-ayuda" style={{ margin: '3px 0 14px' }}>{rangoSemana(lunesDe(0), 6)}, con lo que ya está agendado.</p>
            <table className="tu-res-semana" aria-labelledby="tu-res-semana" aria-busy={!indicadores && !error}>
              <thead><tr><th scope="col"><span className="rv-sr">Indicador</span></th><th scope="col">Esta</th><th scope="col">La pasada</th></tr></thead>
              <tbody>
                <tr><th scope="row">Turnos</th><td className="rv-num">{semana ? semana.turnos : vacio(28)}</td><td className="rv-num">{semanaPasada ? semanaPasada.turnos : vacio(28)}</td></tr>
                <tr><th scope="row">Ocupación</th><td className="rv-num">{semana ? pct(ocupacion(semana)) : vacio(36)}</td><td className="rv-num">{semanaPasada ? pct(ocupacion(semanaPasada)) : vacio(36)}</td></tr>
                <tr><th scope="row">Ausencias</th><td className="rv-num">{semana ? semana.ausentes : vacio(20)}</td><td className="rv-num">{semanaPasada ? semanaPasada.ausentes : vacio(20)}</td></tr>
                {verNumeros && <tr><th scope="row">Ingresos estimados</th><td className="rv-num">{semana ? plata(semana.ingresos) : vacio(72)}</td><td className="rv-num">{semanaPasada ? plata(semanaPasada.ingresos) : vacio(72)}</td></tr>}
              </tbody>
            </table>
          </section>

          <section className="rv-card rv-card--pad">
            <h2 className="rv-h2">Ocupación de hoy</h2>
            <p className="rv-ayuda" style={{ margin: '3px 0 16px' }}>Tiempo tomado sobre el horario de atención de cada uno.</p>
            <div className="tu-res-ocup">
              {recursos.map(r => {
                const suyo = indicadores && sumar(indicadores.hoy, [r.id])
                const valor = suyo ? ocupacion(suyo) : 0
                return (
                  <div key={r.id}>
                    <b>{r.nombre}</b>
                    <small>{!suyo ? vacio(110)
                      : suyo.abiertos ? <>{suyo.turnos} turno{suyo.turnos === 1 ? '' : 's'} · {faltan(suyo.minutos)} de {faltan(suyo.abiertos)}</>
                        : rubro.modo === 'profesional' ? 'Hoy no atiende' : 'Hoy no se usa'}</small>
                    <Barra valor={valor} color={r.color} label={suyo ? `Ocupación de ${r.nombre}: ${pct(valor)}` : `Ocupación de ${r.nombre}: sin datos`} />
                  </div>
                )
              })}
            </div>
          </section>

          <section className="rv-card rv-card--pad">
            <div className="rv-entre" style={{ alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <h2 className="rv-h2">Huecos para ofrecer</h2>
                <p className="rv-ayuda" style={{ margin: '3px 0 0' }}>{totalLibres === 0 ? 'No queda tiempo libre de acá al cierre.' : <>Quedan <span className="rv-num">{(totalLibres * SLOT / 60).toLocaleString('es-AR', { maximumFractionDigits: 1 })} h</span> libres de acá al cierre.{puedeAgendar ? ' Compartilas para llenar el día.' : ''}</>}</p>
              </div>
              {puedeAgendar && <button type="button" onClick={compartir} disabled={totalOfrecibles === 0} className="rv-btn rv-btn--sm" aria-label="Compartir los huecos libres"><Send size={14} /> Compartir</button>}
            </div>
            {ofrecibles.map(({ r, libres }) => {
              const todos = desplegados.includes(r.id)
              return (
                <div key={r.id}>
                  <div className="tu-res-agenda"><i aria-hidden style={{ background: r.color }} />{r.nombre}</div>
                  <div className="tu-res-huecos">
                    {libres.length === 0
                      ? <span className="rv-chip rv-chip--gris">{jornada(r.id).length === 0 ? (rubro.modo === 'profesional' ? 'Hoy no atiende' : 'Hoy no se usa') : 'Completo'}</span>
                      : libres.slice(0, todos ? libres.length : A_LA_VISTA).map(m => puedeAgendar
                        ? <button key={m} type="button" onClick={() => onNuevo({ recursoId: r.id, inicio: m, dia: 0 })} className="rv-chip rv-chip--borde rv-num" aria-label={`Agendar a las ${horaTxt(m)} con ${r.nombre}`}>{horaTxt(m)}</button>
                        : <span key={m} className="rv-chip rv-chip--borde rv-num">{horaTxt(m)}</span>)}
                    {libres.length > A_LA_VISTA && (
                      <button type="button" onClick={() => setDesplegados(d => (todos ? d.filter(x => x !== r.id) : [...d, r.id]))} aria-expanded={todos} aria-label={todos ? `Ver menos horarios de ${r.nombre}` : `Ver los ${libres.length - A_LA_VISTA} horarios que faltan de ${r.nombre}`} className="rv-chip rv-chip--gris rv-num">
                        {todos ? 'Ver menos' : `+${libres.length - A_LA_VISTA}`}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </section>
        </div>
      </div>
    </div>
  )
}
