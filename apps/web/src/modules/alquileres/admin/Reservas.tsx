// La agenda del panel de Alquileres, una por modo:
//   canchas:  el día, cancha por cancha, hora por hora; en celular, una lista por cancha
//   salones:  el mes con los días que tienen evento y los eventos del día elegido, salón por salón
//   estadía:  la grilla de todas las propiedades (una fila por propiedad, una columna por noche,
//             cada estadía una barra con su canal) o el mes de una sola, con llegadas y salidas
// Desde cualquiera se abre el detalle (registrar seña, saldo o depósito,
// cancelar, marcar realizada) y se agenda a mano. Los bloqueos (del dueño o
// de un calendario externo) cierran la cancha, el salón o la propiedad ese
// día; los modales para bloquear están en Bloquear.tsx (los usa también la
// sección Días bloqueados). La reserva abierta en el detalle viaja en
// ?reserva=: así la campanita, el buscador, Ingresos y Qué hay libre la abren
// desde cualquier parte del panel. El modal de agendar a mano (NuevaReserva)
// también lo abre Qué hay libre, con lo elegido ya puesto.
import { useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AccesosDeReserva } from './modulos/accesos'
import { AvisoDeCliente, ChipsDeCliente } from './modulos/situacion'
import { NuevaEstadia } from './NuevaEstadia'
import { yaEmpezo } from './yaEmpezo'
import { festejaCumples, preguntaDelEvento } from '../datos'
import { ArrowRight, Ban, CalendarRange, Check, ChevronLeft, ChevronRight, Lock, MessageCircle, Phone, Plus, Wallet, UserX } from 'lucide-react'
import { MESES, diasDelMes, duracionTxt, fechaCorta, fechaLarga, fechaRelativa, hhmm, mesTxt, moverMes, partes, rangoTxt, sumarDias, diaSemana, diasEntre, type ISO } from '@/lib/reservas/fechas'
import { consecutivasDesde, franjasDelDia } from '@/lib/reservas/disponibilidad'
import { pesos, precioBloque, precioTurnosSeguidos } from '@/lib/reservas/precio'
import { motivoNoReservable, motivoNoReservableMes, nochesOcupadas, precioEstadia, precioMensual, salidaMaxima } from '@/lib/reservas/estadia'
import { AHORA, codigoDe, estadoDe, HOY, aperturaDe, bloqueoEn, bloquesDe, bloquesLibresEn, capital, clientePorId, cuenta, duracionEstadiaTxt, esMensual, fechaDeReserva, mesesTxt, ocupadoDelDia, palabrasDe, rangosOcupados, reservasDelDia, salonDe, senaPara, tituloEvento, unidadPorId, METODOS_DE_PAGO, pagadoDe, type Bloqueo, type Cliente, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../datos'
import { estadiaDelBloqueo } from '../datos/estadisticas'
import type { IngresoExterno } from '../datos'
import { CalendarioDia, CalendarioRango, type Rango } from '@/design-system/reservas/Calendario'
import { Area, Campo, Chip, Encabezado, FilaSwitch, Modal, Nota, Segmentado, Selector, Sigla, Vacio } from '@/design-system/reservas/piezas'
import GrillaOcupacion, { type BarraGrilla, type DiasGrilla, type TonoBarra } from '@/design-system/reservas/GrillaOcupacion'
import { inicioConHoy } from '@/design-system/reservas/ocupacion'
import { linkLlamar, linkWhatsApp } from '../datos/textos'
import { momentoTxt } from '../datos/origen/mapear'
import { BloquearDia, BloquearFechas } from './Bloquear'
import { BotonConfirmar, SinUnidades } from './piezas'
import { MoverReserva, RegistrarPago, type Cambiar } from './CambiosReserva'
import ListaReservas from './ListaReservas'
import { CampoNumero } from './configuracion/comun'

interface P {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  clientes: Cliente[]
  /** La reserva abierta en el detalle (viaja en ?reserva=) y cómo abrir otra o cerrar (null). */
  reservaAbierta: string | null
  onAbrirReserva: (id: string | null) => void
  onCambiar: Cambiar
  /** Resuelve con el motivo si no se pudo guardar, o null si quedó hecha. */
  onReservar: (r: Reserva, c: Cliente) => Promise<string | null>
  onBloqueo: (b: Bloqueo) => void
  onQuitarBloqueo: (id: string) => void
  /** Varios de una (un día en todas las canchas). Si no vienen, de a uno. */
  onBloqueos?: (bs: Bloqueo[]) => void
  onQuitarBloqueos?: (ids: string[]) => void
  /** A cargar lo que se alquila, cuando todavía no hay nada. */
  onCargar: () => void
}

export { yaEmpezo }

/** Id para lo que se agenda a mano. Se llama solo desde handlers: Date.now no va en el render. */
const idNuevo = (prefijo: string) => `${prefijo}${Date.now().toString(36)}`

/** La tira de siete días con sus flechas: la usan la agenda de canchas y Qué hay libre. */
export const CSS_TIRA = `
  .alg-tira { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; }
  /* Las flechas y "Hoy" no se encogen: lo que no entra lo absorbe la tira de días, que scrollea (si no, a 390 las flechas quedaban en 32 px). */
  .alg-tira > .rv-btn { flex-shrink: 0; }
  .alg-dias { position: relative; flex: 1 1 auto; min-width: 0; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .alg-dias::-webkit-scrollbar { display: none; }
  .alg-dia { flex: 0 0 auto; min-width: 64px; min-height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; border-radius: 10px; border: 1px solid var(--color-border); background: var(--color-bg); font: inherit; color: var(--color-body); cursor: pointer; }
  .alg-dia b { font-family: var(--rv-mono); font-size: 16px; color: var(--color-text); }
  .alg-dia small { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }
  /* El día elegido va tintado, no lleno: "HOY" a 11 px y el número a 16 px en blanco sobre el acento no llegaban a AA. */
  .alg-dia[aria-pressed='true'] { background: var(--color-primary-bg); border-color: var(--color-primary); color: var(--chip-primary-fg); }
  .alg-dia[aria-pressed='true'] b { color: inherit; }
  .alg-dia:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
`

const CSS = CSS_TIRA + `
  .alg-grilla { display: grid; grid-template-columns: 56px repeat(var(--n), minmax(120px, 1fr)); border: 1px solid var(--color-border); border-radius: var(--rv-r); overflow: auto; background: var(--color-bg); }
  .alg-cab { position: sticky; top: 0; z-index: 1; padding: 10px 8px; font-size: 13px; font-weight: 600; color: var(--color-text); background: var(--color-surface); border-bottom: 1px solid var(--color-border); border-left: 1px solid var(--color-border); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .alg-cab small { display: block; font-size: 11.5px; font-weight: 500; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; }
  .alg-hora { padding: 6px 8px; font-family: var(--rv-mono); font-size: 11.5px; color: var(--color-muted); border-top: 1px solid var(--color-border); min-height: 48px; }
  .alg-celda { position: relative; min-height: 48px; border-top: 1px solid var(--color-border); border-left: 1px solid var(--color-border); padding: 3px; }
  .alg-libre { width: 100%; height: 100%; min-height: 42px; border: none; border-radius: 6px; background: transparent; color: transparent; cursor: pointer; font: inherit; display: grid; place-items: center; }
  .alg-libre:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; color: var(--color-primary); }
  @media (hover: hover) { .alg-libre:hover { background: var(--color-surface); color: var(--color-primary); } }
  /* En táctil no hay hover que lo descubra: el + de los huecos libres se ve siempre. */
  @media (hover: none) { .alg-libre:not(:disabled) { color: var(--color-muted); } }
  .alg-libre:disabled { cursor: default; background: repeating-linear-gradient(135deg, transparent 0 6px, var(--color-surface-alt) 6px 8px); }
  /* En una hora (42 px) entran el nombre y el horario: con 6 px de aire y sin flex-shrink, el nombre se achicaba y quedaba cortado por la mitad. */
  .alg-reserva { position: absolute; left: 3px; right: 3px; top: 3px; z-index: 1; display: flex; flex-direction: column; justify-content: center; gap: 1px; padding: 4px 8px; border-radius: 6px; border: none; background: var(--color-primary-bg); color: var(--color-text); font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; overflow: hidden; }
  .alg-reserva[data-estado='pendiente'] { background: var(--color-warning-bg); }
  .alg-reserva[data-estado='completada'] { background: var(--color-surface-alt); color: var(--color-muted); }
  .alg-reserva b, .alg-reserva small { flex-shrink: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .alg-reserva b { font-weight: 600; line-height: 1.25; }
  .alg-reserva small { font-family: var(--rv-mono); font-size: 11px; line-height: 1.2; opacity: 0.85; }
  .alg-reserva:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .alg-lista { display: none; }
  .alg-ocupacion { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; }
  /* font primero: el atajo pisaba la tipografía mono y el tamaño si iba después. */
  .alg-noche { font: inherit; font-family: var(--rv-mono); font-size: 13px; min-height: 44px; border-radius: 8px; display: grid; place-items: center; color: var(--color-text); border: none; background: transparent; cursor: default; }
  .alg-noche[data-fuera='true'] { color: var(--color-muted); }
  .alg-noche[data-estado='reserva'] { background: var(--color-primary-bg); color: var(--chip-primary-fg); cursor: pointer; }
  .alg-noche[data-estado='pendiente'] { background: var(--color-warning-bg); color: var(--chip-warning-fg); cursor: pointer; }
  .alg-noche[data-estado='bloqueo'] { background: repeating-linear-gradient(135deg, var(--color-surface-alt) 0 4px, transparent 4px 8px); color: var(--color-muted); cursor: pointer; }
  .alg-noche[data-hoy='true'] { box-shadow: inset 0 0 0 2px var(--color-primary); }
  .alg-noche:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
  .alg-leyenda { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12.5px; color: var(--color-muted); margin-top: 8px; }
  .alg-leyenda i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; vertical-align: -2px; margin-right: 5px; }
  /* Ocupación del mes: un medidor, el relleno en el acento y la pista en el tono claro del mismo color. */
  .alg-medidor { height: 8px; border-radius: 999px; background: var(--color-primary-bg); overflow: hidden; margin: 6px 0; }
  .alg-medidor > i { display: block; height: 100%; border-radius: inherit; background: var(--color-primary); }
  .alg-dos { display: grid; grid-template-columns: minmax(0, 420px) minmax(0, 1fr); gap: 20px; align-items: start; }
  /* La cabecera de la columna de la derecha queda suelta sobre el fondo de la página (en claro,
     donde baja la curva del horizonte del panel): tinta de fondo del kit. */
  .alg-dos > div > .rv-entre .rv-ayuda { color: var(--rv-tinta-fondo, var(--color-muted)); }
  /* En el calendario del salón un día completo se abre igual (para ver sus eventos): va tintado, no tachado ni apagado. Tachado queda solo lo cerrado. */
  .alg-cal-salon .rv-cal-celda[data-ocupado='true'] { text-decoration: none; }
  .alg-cal-salon .rv-cal-celda[data-ocupado='true']:not([aria-pressed='true']) { color: var(--color-text); }
  .alg-extras { display: flex; flex-wrap: wrap; gap: 8px; }
  /* La hora elegida (data-elegido: la franja es un radio nativo) y, con dos o tres turnos seguidos, las que quedan adentro. */
  .alg-nueva .rv-franja[data-elegido='true'] { background: var(--color-primary); color: var(--color-on-primary); border-color: transparent; }
  .alg-nueva .rv-franja[data-en-rango='true'] { background: var(--color-primary-bg); border-color: var(--color-primary); color: var(--chip-primary-fg); }
  /* El selector de salón o de propiedad arriba del calendario: scrollea adentro si no entra. */
  .alg-unidades { margin-bottom: 16px; max-width: 100%; overflow-x: auto; }
  @media (max-width: 900px) { .alg-dos { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 768px) {
    .alg-grilla { display: none; }
    .alg-lista { display: flex; flex-direction: column; gap: 14px; }
    .alg-dia { min-width: 52px; }
  }
`

export default function Reservas(p: P) {
  const [nueva, setNueva] = useState<Partial<Reserva> | null>(null)
  const [bloquear, setBloquear] = useState(false)
  const reserva = p.reservaAbierta ? p.reservas.find(r => r.id === p.reservaAbierta) ?? null : null
  const tipo = p.negocio.tipo
  const titulo = tipo === 'cancha' ? 'Reservas' : 'Calendario'
  const pendientes = p.reservas.filter(r => r.estado === 'pendiente' && fechaDeReserva(r) >= HOY)
  return (
    <div className="rv-pagina">
      <style>{CSS}</style>
      <Encabezado rotulo={fechaLarga(HOY)} titulo={titulo}
        bajada={pendientes.length ? `${pendientes.length} ${pendientes.length === 1 ? 'reserva con seña pendiente' : 'reservas con seña pendiente'}. ${pendientes.some(r => r.seLibera) ? 'Las del sitio se liberan solas si no registrás la seña a tiempo: abrilas para ver el plazo.' : 'El lugar queda tomado hasta que la confirmes o la canceles.'}` : 'Todo al día: ninguna seña pendiente.'}
        acciones={<>
          <button type="button" className="rv-btn" onClick={() => setBloquear(true)}><Ban size={15} aria-hidden /> {tipo === 'estadia' ? 'Bloquear fechas' : 'Bloquear un día'}</button>
          <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva({})}><Plus size={16} aria-hidden /> {tipo === 'bloque' ? 'Nuevo evento' : 'Nueva reserva'}</button>
        </>} />
      {tipo === 'cancha' && <AgendaCanchas {...p} onAbrir={p.onAbrirReserva} onNueva={setNueva} />}
      {tipo === 'bloque' && <AgendaSalones {...p} onAbrir={p.onAbrirReserva} onNueva={setNueva} />}
      {tipo === 'estadia' && <Estadias {...p} onAbrir={p.onAbrirReserva} onNueva={setNueva} />}
      {reserva && <Detalle negocio={p.negocio} reservas={p.reservas} reserva={reserva} cliente={clientePorId(reserva.clienteId, p.clientes)} onCerrar={() => p.onAbrirReserva(null)} onCambiar={p.onCambiar} />}
      {nueva && <NuevaReserva negocio={p.negocio} reservas={p.reservas} clientes={p.clientes} pre={nueva} onCerrar={() => setNueva(null)} onReservar={p.onReservar} />}
      {bloquear && (tipo === 'estadia'
        ? <BloquearFechas negocio={p.negocio} reservas={p.reservas} onCerrar={() => setBloquear(false)} onBloqueo={b => { p.onBloqueo(b); setBloquear(false) }} />
        : <BloquearDia negocio={p.negocio} reservas={p.reservas} onCerrar={() => setBloquear(false)} onBloqueos={bs => { if (p.onBloqueos) p.onBloqueos(bs); else bs.forEach(b => p.onBloqueo(b)); setBloquear(false) }} />)}
    </div>
  )
}

type Sub = P & { onAbrir: (id: string) => void; onNueva: (pre: Partial<Reserva>) => void }

// ─── Canchas: el día, hora por hora ──────────────────────────────────────────

export function TiraDias({ dia, onDia }: { dia: ISO; onDia: (f: ISO) => void }) {
  const desde = sumarDias(dia, -3)
  const tira = useRef<HTMLDivElement>(null)
  // En celular no entran los siete días: la tira se corre sola para que el elegido quede a la vista.
  useEffect(() => {
    const el = tira.current
    const elegido = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!el || !elegido) return
    el.scrollLeft = Math.max(0, elegido.offsetLeft - (el.clientWidth - elegido.offsetWidth) / 2)
  }, [dia])
  return (
    <div className="alg-tira">
      <button type="button" className="rv-btn rv-btn--icono rv-btn--sm" onClick={() => onDia(sumarDias(dia, -7))} aria-label="Semana anterior"><ChevronLeft size={16} /></button>
      <div ref={tira} className="alg-dias" role="group" aria-label="Día">
        {Array.from({ length: 7 }, (_, i) => sumarDias(desde, i)).map(f => (
          <button key={f} type="button" className="alg-dia" aria-pressed={f === dia} onClick={() => onDia(f)} aria-label={fechaLarga(f)}>
            <small>{f === HOY ? 'Hoy' : fechaCorta(f).split(' ')[0]}</small><b>{partes(f).dia}</b>
          </button>
        ))}
      </div>
      <button type="button" className="rv-btn rv-btn--icono rv-btn--sm" onClick={() => onDia(sumarDias(dia, 7))} aria-label="Semana siguiente"><ChevronRight size={16} /></button>
      {dia !== HOY && <button type="button" className="rv-btn rv-btn--sm" onClick={() => onDia(HOY)}>Hoy</button>}
    </div>
  )
}

function AgendaCanchas({ negocio, reservas, clientes, onAbrir, onNueva, onQuitarBloqueo, onQuitarBloqueos }: Sub) {
  const [dia, setDia] = useState<ISO>(HOY)
  const palabras = palabrasDe(negocio)
  const apertura = aperturaDe(negocio, dia)
  const horas = apertura.length ? Array.from({ length: Math.ceil((apertura[0][1] - apertura[0][0]) / negocio.pasoMin) }, (_, i) => apertura[0][0] + i * negocio.pasoMin) : []
  const delDia = reservasDelDia(reservas, dia)
  const nombre = (r: Reserva) => clientePorId(r.clienteId, clientes)?.nombre ?? '—'
  const enCelda = (u: string, h: number) => delDia.find(r => r.unidadId === u && r.inicio === h)
  const tapada = (u: string, h: number) => delDia.some(r => r.unidadId === u && r.inicio !== undefined && r.fin !== undefined && r.inicio < h && h < r.fin)
  const pasada = (h: number) => dia < HOY || (dia === HOY && h < AHORA)
  const bloqueo = (u: string) => bloqueoEn(negocio, u, dia)
  // Las canchas bloqueadas ese día, juntas por motivo: "Todas las canchas" si cerró el complejo entero.
  const bloqueadas: { nombres: string[]; ids: string[]; motivo: string; dueno: boolean }[] = []
  for (const u of negocio.unidades) {
    const b = bloqueo(u.id)
    if (!b) continue
    const g = bloqueadas.find(x => x.motivo === b.motivo && x.dueno === (b.origen === 'dueno'))
    if (g) { g.nombres.push(u.nombre); g.ids.push(b.id) } else bloqueadas.push({ nombres: [u.nombre], ids: [b.id], motivo: b.motivo, dueno: b.origen === 'dueno' })
  }
  return (
    <>
      <TiraDias dia={dia} onDia={setDia} />
      {bloqueadas.length > 0 && (
        <div className="rv-pila" style={{ gap: 8, marginBottom: 12 }}>
          {bloqueadas.map(g => (
            <Nota key={g.ids.join()} tono="aviso">
              <span style={{ flex: 1, minWidth: 0 }}><b>{g.nombres.length === negocio.unidades.length ? `Todas las ${palabras.unidades}` : g.nombres.join(', ')}</b>: no se puede reservar este día ({g.motivo}).{g.dueno ? '' : ' Vino de un calendario externo: se quita en Configuración.'}</span>
              {g.dueno && <BotonConfirmar pregunta="¿Quitar el bloqueo?" onConfirmar={() => (onQuitarBloqueos ? onQuitarBloqueos(g.ids) : g.ids.forEach(id => onQuitarBloqueo(id)))}>Quitar</BotonConfirmar>}
            </Nota>
          ))}
        </div>
      )}
      {!apertura.length ? <Vacio titulo="Cerrado" texto={`${fechaLarga(dia)}: no se abre.`} /> : (
        <>
          <div className="alg-grilla" style={{ ['--n' as string]: negocio.unidades.length } as CSSProperties} role="grid" aria-label={`Agenda del ${fechaLarga(dia)}`}>
            <div className="alg-cab" style={{ borderLeft: 'none' }} />
            {negocio.unidades.map(u => {
              const b = bloqueo(u.id)
              return <div key={u.id} className="alg-cab" role="columnheader">{u.nombre}{b && <small title={b.motivo}>No disponible: {b.motivo}</small>}</div>
            })}
            {horas.map(h => (
              <div key={h} style={{ display: 'contents' }} role="row">
                <div className="alg-hora" role="rowheader">{hhmm(h)}</div>
                {negocio.unidades.map(u => {
                  const r = enCelda(u.id, h)
                  const b = bloqueo(u.id)
                  const alto = r && r.fin !== undefined && r.inicio !== undefined ? Math.max(1, Math.round((r.fin - r.inicio) / negocio.pasoMin)) : 1
                  return (
                    <div key={u.id} className="alg-celda" role="gridcell">
                      {r ? (
                        <button type="button" className="alg-reserva" data-estado={r.estado} style={{ height: `calc(${alto * 100}% + ${(alto - 1)}px - 6px)` }} onClick={() => onAbrir(r.id)}>
                          <b>{nombre(r)}</b><small>{hhmm(r.inicio ?? 0)}–{hhmm(r.fin ?? 0)} · {estadoDe(r).label}</small>
                        </button>
                      ) : tapada(u.id, h) ? null : (
                        <button type="button" className="alg-libre" disabled={pasada(h) || !!b} onClick={() => onNueva({ unidadId: u.id, fecha: dia, inicio: h })} aria-label={b ? `${u.nombre} a las ${hhmm(h)}: no disponible` : `Reservar ${u.nombre} a las ${hhmm(h)}`}><Plus size={16} aria-hidden /></button>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
          <div className="alg-lista">
            {negocio.unidades.map(u => {
              const suyas = delDia.filter(r => r.unidadId === u.id)
              const b = bloqueo(u.id)
              return (
                <section key={u.id} className="rv-card" style={{ padding: '4px 14px' }} aria-label={u.nombre}>
                  <div className="rv-entre" style={{ padding: '10px 0' }}><b style={{ color: 'var(--color-text)' }}>{u.nombre}</b><span className="rv-ayuda">{b ? `No disponible: ${b.motivo}` : suyas.length ? `${suyas.length} ${suyas.length === 1 ? 'reserva' : 'reservas'}` : 'Libre todo el día'}</span></div>
                  <div className="rv-lista">
                    {suyas.map(r => (
                      <button key={r.id} type="button" className="rv-item" onClick={() => onAbrir(r.id)}>
                        <span className="rv-num" style={{ width: 96, flexShrink: 0, fontSize: 13 }}>{hhmm(r.inicio ?? 0)}–{hhmm(r.fin ?? 0)}</span>
                        <span className="rv-item-cuerpo"><span className="rv-item-titulo">{nombre(r)}</span></span>
                        <Chip tono={estadoDe(r).tono}>{estadoDe(r).label}</Chip>
                      </button>
                    ))}
                    {!b && <button type="button" className="rv-item" onClick={() => onNueva({ unidadId: u.id, fecha: dia })} style={{ color: 'var(--color-primary)', fontWeight: 600, minHeight: 44 }}><Plus size={16} aria-hidden /> Agendar en {u.nombre}</button>}
                  </div>
                </section>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}

// ─── Salones: el mes y los eventos del día, salón por salón ──────────────────

/** El selector de unidad arriba de un calendario (salón, propiedad): con una sola, no se muestra. */
export function SelectorUnidad({ opciones, valor, onChange, label }: { opciones: { id: string; nombre: string }[]; valor: string; onChange: (id: string) => void; label: string }) {
  if (opciones.length < 2) return null
  return (
    <div className="rv-seg alg-unidades" role="group" aria-label={label}>
      {opciones.map(o => <button key={o.id} type="button" aria-pressed={o.id === valor} onClick={() => onChange(o.id)}>{o.nombre}</button>)}
    </div>
  )
}

function AgendaSalones({ negocio, reservas, clientes, onAbrir, onNueva, onQuitarBloqueo }: Sub) {
  const palabras = palabrasDe(negocio)
  const [salonId, setSalonId] = useState(negocio.salones[0]?.id ?? '')
  const [dia, setDia] = useState<ISO>(HOY)
  const [mes, setMes] = useState<ISO>(HOY)
  const s = salonDe(negocio, salonId) ?? negocio.salones[0]
  if (!s) return <Vacio titulo={`Sin ${palabras.unidades}`} texto={`Cargá ${palabras.unidad === 'salón' ? 'el primero' : 'el primero'} en ${capital(palabras.unidades)}.`} />
  const bloques = bloquesDe(negocio, s)
  const delDia = reservasDelDia(reservas, dia).filter(r => r.unidadId === s.id)
  const libres = bloquesLibresEn(negocio, reservas, s, dia)
  const bloqueoDia = bloqueoEn(negocio, s.id, dia)
  const cuantos = (f: ISO) => reservasDelDia(reservas, f).filter(r => r.unidadId === s.id).length
  const varios = negocio.salones.length > 1
  return (
    <>
      <SelectorUnidad opciones={negocio.salones} valor={s.id} onChange={setSalonId} label={capital(palabras.unidad)} />
      <div className="alg-dos">
        <div className="rv-card rv-card--pad">
          <CalendarioDia className="alg-cal-salon" mes={mes} onMes={setMes} hoy={HOY} elegido={dia} onElegir={setDia}
            estadoDe={f => {
              const n = cuantos(f)
              const b = bloqueoEn(negocio, s.id, f)
              return { deshabilitado: !negocio.apertura.dias.includes(diaSemana(f)), ocupado: n >= bloques.length || !!b, aria: b ? `bloqueado, ${b.motivo}` : n ? `${n} ${n === 1 ? 'evento' : 'eventos'}` : undefined }
            }} />
          <div className="alg-leyenda"><span><i style={{ background: 'var(--color-surface-alt)' }} />Completo o bloqueado</span><span><i style={{ background: 'var(--color-primary)' }} />Elegido</span></div>
        </div>
        <div>
          <div className="rv-entre" style={{ marginBottom: 10 }}>
            <h2 className="rv-h2">{dia === HOY ? 'Hoy' : fechaLarga(dia)}{varios ? ` · ${s.nombre}` : ''}</h2>
            <span className="rv-ayuda">{delDia.length} de {bloques.length} bloques tomados</span>
          </div>
          {bloqueoDia && (
            <div style={{ marginBottom: 10 }}>
              <Nota tono="aviso">
                <span style={{ flex: 1, minWidth: 0 }}>Día bloqueado: {bloqueoDia.motivo}. Nadie puede reservar {varios ? s.nombre : `el ${palabras.unidad}`} ese día.{bloqueoDia.origen === 'ical' ? ' Vino de un calendario externo: se quita en Configuración.' : ''}</span>
                {bloqueoDia.origen === 'dueno' && <BotonConfirmar pregunta="¿Quitar el bloqueo?" onConfirmar={() => onQuitarBloqueo(bloqueoDia.id)}>Quitar</BotonConfirmar>}
              </Nota>
            </div>
          )}
          <div className="rv-pila">
            {bloques.map(b => {
              const r = delDia.find(x => x.bloqueId === b.id)
              const libre = libres.some(x => x.id === b.id)
              if (r) {
                const c = clientePorId(r.clienteId, clientes)
                return (
                  <button key={b.id} type="button" className="rv-card rv-card--pad rv-card--accion" onClick={() => onAbrir(r.id)}>
                    <div className="rv-entre">
                      <div style={{ minWidth: 0 }}>
                        <span className="rv-rotulo">{b.nombre} · {hhmm(b.inicio)}–{hhmm(b.fin)}</span>
                        <div className="rv-h2" style={{ marginTop: 4 }}>{tituloEvento(r.evento)}</div>
                        <div className="rv-ayuda">{c?.nombre ?? '—'} · {r.evento?.invitados ?? 0} invitados · {s.paquetes.find(x => x.id === r.paqueteId)?.nombre ?? ''}{r.extras.length ? ` · ${cuenta(r.extras.length, 'extra', 'extras')}` : ''}</div>
                      </div>
                      <Chip tono={estadoDe(r).tono}>{estadoDe(r).label}</Chip>
                    </div>
                  </button>
                )
              }
              return (
                <div key={b.id} className="rv-card rv-card--pad rv-entre" style={{ borderStyle: 'dashed' }}>
                  <div style={{ minWidth: 0 }}><span className="rv-rotulo">{b.nombre} · {hhmm(b.inicio)}–{hhmm(b.fin)}</span><div className="rv-ayuda" style={{ marginTop: 4 }}>{libre ? 'Libre' : bloqueoDia ? 'Bloqueado' : 'No se puede reservar: queda pegado a otro evento sin tiempo de limpieza.'}</div></div>
                  {libre && dia >= HOY && <button type="button" className="rv-btn rv-btn--sm" onClick={() => onNueva({ unidadId: s.id, fecha: dia, bloqueId: b.id })}><Plus size={15} aria-hidden /> Agendar</button>}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}

// ─── Estadía: ocupación por propiedad (por noche o por mes) ──────────────────

function Ocupacion({ negocio, reservas, clientes, onAbrir, onNueva, onQuitarBloqueo, onCargar }: Sub) {
  const palabras = palabrasDe(negocio)
  const [propId, setPropId] = useState(negocio.propiedades[0]?.id ?? '')
  const [mes, setMes] = useState<ISO>(HOY)
  const [bloqueoAbierto, setBloqueoAbierto] = useState<string | null>(null)
  const prop = negocio.propiedades.find(p => p.id === propId) ?? negocio.propiedades[0]
  if (!prop) return <SinUnidades palabras={palabras} onCargar={onCargar} />
  const mensual = esMensual(prop)
  const suyas = reservas.filter(r => r.unidadId === prop.id && r.estado !== 'cancelada' && r.entrada && r.salida)
  const bloqueos = negocio.bloqueos.filter(b => b.unidadId === prop.id)
  const { anio, mes: m } = partes(mes)
  const primero = `${anio}-${String(m).padStart(2, '0')}-01`
  const desde = sumarDias(primero, -diaSemana(primero))
  const celdas = Array.from({ length: 42 }, (_, i) => sumarDias(desde, i))
  const reservaDe = (f: ISO) => suyas.find(x => x.entrada! <= f && f < x.salida!)
  const bloqueoDe = (f: ISO) => bloqueos.find(x => x.desde <= f && f < x.hasta)
  const estadoNoche = (f: ISO) => {
    const r = reservaDe(f)
    if (r) return { estado: r.estado === 'pendiente' ? 'pendiente' : 'reserva', id: r.id, titulo: `${clientePorId(r.clienteId, clientes)?.nombre ?? ''} · ${rangoTxt(r.entrada!, r.salida!)}` }
    const b = bloqueoDe(f)
    if (b) return { estado: 'bloqueo', id: b.id, titulo: `${b.motivo} · ${rangoTxt(b.desde, b.hasta)}` }
    return null
  }
  // Ocupación del mes que se mira: noches (o días del contrato) reservadas sobre las del mes (los bloqueos aparte).
  const nochesMes = Array.from({ length: diasDelMes(anio, m) }, (_, i) => sumarDias(primero, i))
  const reservadas = nochesMes.filter(f => reservaDe(f)).length
  const bloqueadas = nochesMes.filter(f => !reservaDe(f) && bloqueoDe(f)).length
  const pct = Math.round((reservadas / nochesMes.length) * 100)
  const bloqueo = bloqueoAbierto ? bloqueos.find(b => b.id === bloqueoAbierto) ?? null : null
  const proximas = suyas.filter(r => r.salida! > HOY).sort((a, b) => a.entrada!.localeCompare(b.entrada!)).slice(0, 8)
  const enSemana = (f: ISO) => { const n = diasEntre(HOY, f); return n >= 0 && n < 7 }
  const semana = suyas.filter(r => enSemana(r.entrada!) || enSemana(r.salida!))
  const quien = (r: Reserva) => clientePorId(r.clienteId, clientes)?.nombre
  return (
    <>
      <SelectorUnidad opciones={negocio.propiedades} valor={prop.id} onChange={setPropId} label={capital(palabras.unidad)} />
      <div className="alg-dos">
        <div className="rv-card rv-card--pad">
          <div className="rv-cal-cab">
            <button type="button" className="rv-btn rv-btn--icono rv-btn--sm" onClick={() => setMes(moverMes(primero, -1))} aria-label="Mes anterior"><ChevronLeft size={16} /></button>
            <span className="rv-cal-mes" style={{ textTransform: 'capitalize' }}>{mesTxt(primero)}</span>
            <button type="button" className="rv-btn rv-btn--icono rv-btn--sm" onClick={() => setMes(moverMes(primero, 1))} aria-label="Mes siguiente"><ChevronRight size={16} /></button>
          </div>
          <div className="rv-cal-dias" aria-hidden>{['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => <span key={d}>{d}</span>)}</div>
          <div className="alg-ocupacion">
            {celdas.map(f => {
              const e = estadoNoche(f)
              return (
                <button key={f} type="button" className="alg-noche" data-fuera={partes(f).mes !== m} data-hoy={f === HOY} data-estado={e?.estado} title={e?.titulo}
                  aria-label={`${fechaLarga(f)}${e ? `, ${e.titulo}` : ', libre'}`} onClick={() => { if (!e) return; if (e.estado === 'bloqueo') setBloqueoAbierto(e.id); else onAbrir(e.id) }} disabled={!e}>
                  {partes(f).dia}
                </button>
              )
            })}
          </div>
          <div className="alg-leyenda">
            <span><i style={{ background: 'var(--color-primary-bg)' }} />{mensual ? 'Alquilada' : 'Reservada'}</span>
            <span><i style={{ background: 'var(--color-warning-bg)' }} />Seña pendiente</span>
            <span><i style={{ background: 'repeating-linear-gradient(135deg, var(--color-surface-alt) 0 3px, transparent 3px 6px)' }} />Bloqueada</span>
          </div>
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}>
            <div className="rv-entre"><span className="rv-rotulo">Ocupación de {MESES[m - 1]}</span><b style={{ fontSize: 15, color: 'var(--color-text)' }}>{pct}%</b></div>
            <div className="alg-medidor" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Ocupación de ${prop.nombre} en ${mesTxt(primero)}`}><i style={{ width: `${pct}%` }} /></div>
            <p className="rv-ayuda" style={{ margin: 0 }}>{reservadas} de {nochesMes.length} {mensual ? 'días alquilados' : 'noches reservadas'}{bloqueadas ? ` · ${cuenta(bloqueadas, 'bloqueada', 'bloqueadas')}` : ''}.</p>
          </div>
          {mensual && prop.mensual && <p className="rv-ayuda" style={{ margin: '10px 0 0' }}>Se alquila por mes: {pesos(prop.mensual.precioMes)} el mes, de {prop.mensual.minMeses} a {prop.mensual.maxMeses} meses.</p>}
          <button type="button" className="rv-btn rv-btn--sm" style={{ marginTop: 12 }} onClick={() => onNueva({ unidadId: prop.id })}><Plus size={15} aria-hidden /> Agendar a mano</button>
        </div>
        <div className="rv-pila">
          <section className="rv-card rv-card--pad">
            <h2 className="rv-h2" style={{ marginBottom: 8 }}>Esta semana en {prop.nombre}</h2>
            {semana.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Sin {mensual ? 'entradas ni salidas' : 'llegadas ni salidas'} en los próximos 7 días.</p> : (
              <div className="rv-lista">
                {semana.map(r => {
                  const llega = enSemana(r.entrada!)
                  return (
                    <button key={r.id} type="button" className="rv-item" onClick={() => onAbrir(r.id)}>
                      <Chip tono={llega ? 'ok' : 'gris'}>{llega ? `${mensual ? 'Entra' : 'Llega'} ${fechaRelativa(r.entrada!, HOY).toLowerCase()}` : `Sale ${fechaRelativa(r.salida!, HOY).toLowerCase()}`}</Chip>
                      <span className="rv-item-cuerpo"><span className="rv-item-titulo">{quien(r)}</span><span className="rv-item-sub">{rangoTxt(r.entrada!, r.salida!)} · {mensual ? duracionEstadiaTxt(r) : cuenta(r.huespedes ?? 1, 'huésped', 'huéspedes')} · {hhmm(llega ? prop.checkIn : prop.checkOut)}</span></span>
                      <ArrowRight size={16} aria-hidden style={{ color: 'var(--color-subtle)', flexShrink: 0 }} />
                    </button>
                  )
                })}
              </div>
            )}
          </section>
          <section className="rv-card rv-card--pad">
            <h2 className="rv-h2" style={{ marginBottom: 8 }}>{mensual ? 'Contratos' : 'Próximas reservas'}</h2>
            <div className="rv-lista">
              {proximas.map(r => (
                <button key={r.id} type="button" className="rv-item" onClick={() => onAbrir(r.id)}>
                  <span className="rv-item-cuerpo"><span className="rv-item-titulo">{quien(r)}</span><span className="rv-item-sub">{rangoTxt(r.entrada!, r.salida!)} · {duracionEstadiaTxt(r)} · {pesos(r.total)}</span></span>
                  <Chip tono={estadoDe(r).tono}>{estadoDe(r).label}</Chip>
                </button>
              ))}
              {proximas.length === 0 && <p className="rv-ayuda" style={{ margin: '6px 0' }}>{mensual ? 'Sin contratos en curso ni por venir.' : 'Nada reservado todavía.'}</p>}
            </div>
          </section>
        </div>
      </div>
      {bloqueo && <ModalBloqueo bloqueo={bloqueo} estadia={estadiaDelBloqueo(bloqueo, negocio.ingresosExternos)} onCerrar={() => setBloqueoAbierto(null)} onQuitar={onQuitarBloqueo} />}
    </>
  )
}

/** Unas fechas bloqueadas, abiertas desde el calendario o la grilla: las del dueño se quitan acá; las de un calendario externo, desconectándolo. */
/** `estadia`: si el bloqueo es de Airbnb y se importaron sus ganancias, quién fue y cuánto pagó Airbnb. */
function ModalBloqueo({ bloqueo, estadia, onCerrar, onQuitar }: { bloqueo: Bloqueo; estadia?: IngresoExterno; onCerrar: () => void; onQuitar: (id: string) => void }) {
  return (
    <Modal titulo="Fechas bloqueadas" onCerrar={onCerrar}
      pie={<><button type="button" className="rv-btn" onClick={onCerrar}>Cerrar</button>{bloqueo.origen === 'dueno' && <BotonConfirmar className="rv-btn rv-btn--peligro" pregunta="¿Quitar? Esas fechas quedan libres." onConfirmar={() => { onQuitar(bloqueo.id); onCerrar() }}>Quitar el bloqueo</BotonConfirmar>}</>}>
      <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>{rangoTxt(bloqueo.desde, bloqueo.hasta)}</p>
      <p style={{ margin: '6px 0 0', fontSize: 14 }}>{bloqueo.motivo}</p>
      {estadia && (
        <p style={{ margin: '6px 0 0', fontSize: 14 }}>
          {estadia.huesped ? <>Huésped: <b>{estadia.huesped}</b> · </> : null}Airbnb pagó <b className="rv-num">{estadia.moneda === 'ARS' ? pesos(estadia.neto) : `${estadia.moneda} ${estadia.neto.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`}</b> (neto de comisión)
        </p>
      )}
      <p className="rv-ayuda" style={{ marginTop: 8 }}>{bloqueo.origen === 'ical' ? 'Vino de un calendario externo: se quita desconectando el calendario en Configuración.' : 'Lo pusiste vos. Mientras esté, nadie puede reservar esas fechas.'}</p>
    </Modal>
  )
}

// ─── Estadía: la grilla de todas las propiedades ─────────────────────────────

/** El canal de una reserva: la cargó el dueño (directo) o entró por el sitio. La demo no lo trae: sin canal, la barra no lleva etiqueta. */
const CANAL: Record<NonNullable<Reserva['canal']>, string> = { directo: 'Directo', sitio: 'Sitio' }

/** De qué calendario externo vino un bloqueo, por su nombre: "Airbnb · Cabaña Lapacho" → "Airbnb". */
function canalExterno(n: NegocioAlquiler, b: Bloqueo): string {
  const nombre = n.calendariosExternos.find(c => c.id === b.calendarioId)?.nombre ?? b.motivo
  return /airbnb/i.test(nombre) ? 'Airbnb' : nombre.split(' · ')[0] || 'Externo'
}

/**
 * Las barras de la grilla: las reservas (menos las canceladas) y los bloqueos, del dueño o de un
 * calendario externo. Una estadía de Airbnb llega solo con fechas (el .ics no trae el huésped):
 * su barra dice el canal y "Reservado".
 */
function barrasDeEstadia(n: NegocioAlquiler, reservas: Reserva[], clientes: Cliente[]): BarraGrilla[] {
  const deReservas = reservas
    .filter(r => r.estado !== 'cancelada' && r.entrada && r.salida)
    .map((r): BarraGrilla => ({
      id: r.id, filaId: r.unidadId, desde: r.entrada!, hasta: r.salida!,
      titulo: clientePorId(r.clienteId, clientes)?.nombre ?? 'Sin nombre',
      etiqueta: r.canal ? CANAL[r.canal] : undefined,
      tono: r.estado === 'pendiente' ? 'pendiente' : r.estado === 'completada' || r.salida! <= HOY ? 'pasada' : 'reserva',
    }))
  const deBloqueos = n.bloqueos.map((b): BarraGrilla => {
    if (b.origen === 'dueno') return { id: b.id, filaId: b.unidadId, desde: b.desde, hasta: b.hasta, titulo: b.motivo || 'Bloqueado', etiqueta: 'Bloqueo', tono: 'bloqueo' }
    const cerrado = b.externoTipo === 'CERRADO'
    return { id: b.id, filaId: b.unidadId, desde: b.desde, hasta: b.hasta, titulo: cerrado ? 'Cerrado' : canalExterno(n, b), etiqueta: cerrado ? canalExterno(n, b) : 'Reservado', tono: cerrado ? 'cerrado' : 'externo' }
  })
  return [...deReservas, ...deBloqueos]
}

const LEYENDA: Record<TonoBarra, string> = { reserva: 'Confirmada', pendiente: 'Seña pendiente', pasada: 'Ya se fue', externo: 'Reservado en Airbnb', cerrado: 'Cerrado en Airbnb', bloqueo: 'Bloqueada por vos' }

function GrillaEstadias({ negocio, reservas, clientes, onAbrir, onNueva, onQuitarBloqueo, onCargar }: Sub) {
  const palabras = palabrasDe(negocio)
  const [desde, setDesde] = useState<ISO>(() => inicioConHoy(HOY))
  const [dias, setDias] = useState<DiasGrilla>(14)
  const [bloqueoAbierto, setBloqueoAbierto] = useState<string | null>(null)
  if (!negocio.propiedades.length) return <SinUnidades palabras={palabras} onCargar={onCargar} />
  const filas = negocio.propiedades.map(p => ({ id: p.id, nombre: p.nombre, detalle: `${p.tipo} · ${esMensual(p) ? 'por mes' : cuenta(p.huespedes, 'huésped', 'huéspedes')}` }))
  const barras = barrasDeEstadia(negocio, reservas, clientes)
  const bloqueo = bloqueoAbierto ? negocio.bloqueos.find(b => b.id === bloqueoAbierto) ?? null : null
  // Una noche libre abre Agendar a mano con la entrada puesta y el mínimo de noches (o de meses); el precio lo calcula NuevaReserva.
  const libre = (unidadId: string, entrada: ISO) => {
    const prop = negocio.propiedades.find(x => x.id === unidadId)
    if (!prop) return
    if (esMensual(prop) && prop.mensual) onNueva({ unidadId, entrada, meses: prop.mensual.minMeses })
    else onNueva({ unidadId, entrada, salida: sumarDias(entrada, Math.max(1, prop.tarifa.minNoches)) })
  }
  return (
    <>
      <GrillaOcupacion filas={filas} barras={barras} hoy={HOY} desde={desde} dias={dias} onDesde={setDesde} onDias={setDias}
        rotuloFilas={capital(palabras.unidad)}
        onBarra={b => { if (b.tono === 'bloqueo' || b.tono === 'externo' || b.tono === 'cerrado') setBloqueoAbierto(b.id); else onAbrir(b.id) }}
        onLibre={libre}
        leyenda={LEYENDA} />
      {bloqueo && <ModalBloqueo bloqueo={bloqueo} estadia={estadiaDelBloqueo(bloqueo, negocio.ingresosExternos)} onCerrar={() => setBloqueoAbierto(null)} onQuitar={onQuitarBloqueo} />}
    </>
  )
}

/** Estadía: la grilla de todas las propiedades o el mes de una sola, con sus llegadas y salidas. */
function Estadias(p: Sub) {
  const [vista, setVista] = useState<'grilla' | 'propiedad' | 'lista'>('grilla')
  return (
    <>
      <div style={{ marginBottom: 16 }}>
        <Segmentado label="Cómo ver el calendario" valor={vista} onChange={setVista} opciones={[{ id: 'grilla', label: 'Todas' }, { id: 'propiedad', label: `Por ${palabrasDe(p.negocio).unidad}` }, { id: 'lista', label: 'Lista' }]} />
      </div>
      {vista === 'grilla' ? <GrillaEstadias {...p} /> : vista === 'propiedad' ? <Ocupacion {...p} /> : <ListaReservas negocio={p.negocio} reservas={p.reservas} clientes={p.clientes} onAbrir={p.onAbrir} />}
    </>
  )
}

// ─── Detalle de una reserva ──────────────────────────────────────────────────

// Afuera de Detalle: definido adentro sería un componente nuevo en cada render y React lo remontaría.
const Fila = ({ k, v }: { k: string; v: ReactNode }) => <div className="rv-entre" style={{ padding: '7px 0', borderTop: '1px solid var(--color-border)', fontSize: 14, flexWrap: 'nowrap', alignItems: 'flex-start' }}><span className="rv-muted" style={{ flexShrink: 0 }}>{k}</span><span style={{ textAlign: 'right', color: 'var(--color-text)', fontWeight: 500, minWidth: 0, overflowWrap: 'anywhere' }}>{v}</span></div>

/**
 * El detalle de una reserva, con lo que se registra a mano (seña, saldo,
 * depósito). En un salón es la ficha del evento: quién cumple, edad,
 * invitados, paquete, extras, notas y lo que falta cobrar. En un alquiler por
 * mes, el contrato: desde cuándo, cuántos meses y el depósito. Lo usan también
 * las listas de Eventos y de Qué hay libre.
 */
export function Detalle({ negocio, reservas, reserva: r, cliente, onCerrar, onCambiar }: { negocio: NegocioAlquiler; reservas: Reserva[]; reserva: Reserva; cliente?: Cliente; onCerrar: () => void; onCambiar: P['onCambiar'] }) {
  const u = unidadPorId(negocio, r.unidadId)
  const modulos = useContext(AccesosDeReserva)
  const mensual = !!r.meses
  const cuando = r.entrada && r.salida ? `${rangoTxt(r.entrada, r.salida)} · ${duracionEstadiaTxt(r)}` : r.fecha ? `${fechaLarga(r.fecha)} · ${hhmm(r.inicio ?? 0)} a ${hhmm(r.fin ?? 0)}` : ''
  const pagado = pagadoDe(r)
  /** Lo que falta cobrar, sea seña o saldo. */
  const saldo = Math.max(0, r.total - pagado)
  const activa = r.estado === 'pendiente' || r.estado === 'confirmada'
  const salon = negocio.tipo === 'bloque' ? salonDe(negocio, r.unidadId) : undefined
  const paquete = salon?.paquetes.find(p => p.id === r.paqueteId)
  const extras = negocio.extras.filter(e => r.extras.includes(e.id))
  const ev = r.evento
  const notas = ev?.notas ?? r.nota
  // En el salón el título es el evento y el salón va en la bajada, para saber en cuál es.
  const bajada = ev && negocio.salones.length > 1 && u ? `${u.nombre} · ${cuando}` : cuando
  // Lo que no se deshace se pregunta antes, en el mismo pie: cancelar, y cerrar una reserva con saldo sin registrar.
  const [preguntando, setPreguntando] = useState<null | 'cancelar' | 'realizada' | 'novino'>(null)
  const [ventana, setVentana] = useState<null | 'pago' | 'mover'>(null)
  const [metodo, setMetodo] = useState<MetodoDePago>('EFECTIVO')
  const debeSaldo = saldo > 0
  const seMueve = activa && negocio.tipo === 'estadia' && !mensual
  // Lo que ya entró: al cancelar hay que decidir si se devuelve, porque al cliente se le avisa eso.
  const cobrado = pagado
  const cancelar = (mantenerSena?: boolean) => {
    void onCambiar(r.id, { estado: 'cancelada', ...(mantenerSena !== undefined ? { mantenerSena } : {}) }, mantenerSena === undefined ? 'Reserva cancelada. El lugar quedó libre.' : mantenerSena ? 'Reserva cancelada, sin devolución. El lugar quedó libre.' : `Reserva cancelada. Acordate de devolver ${pesos(cobrado)}: Órbita no hace la transferencia.`)
    onCerrar()
  }
  const realizar = (cobrado: boolean) => {
    void onCambiar(r.id, { estado: 'completada', ...(cobrado ? { saldoPagado: true, pagado: r.total, pagoMetodo: metodo } : {}) }, mensual ? 'Contrato terminado.' : cobrado || !debeSaldo ? 'Marcada como realizada.' : `Marcada como realizada. El saldo de ${pesos(saldo)} sigue en "Por cobrar".`)
    onCerrar()
  }
  const quien = cliente?.nombre ?? palabrasDe(negocio).cliente
  const whatsapp = cliente?.telefono ? linkWhatsApp(cliente.telefono, `Hola ${cliente.nombre.split(' ')[0]}, te escribimos de ${negocio.nombre} por tu ${ev ? 'evento' : 'reserva'} (${cuando}).`) : null
  const llamar = cliente?.telefono ? linkLlamar(cliente.telefono) : null
  const pie = preguntando === 'cancelar' ? (
    <>
      <span className="rv-modal-izq rv-ayuda" style={{ color: 'var(--color-text)' }}><b>¿Cancelar {mensual ? 'el contrato' : ev ? 'el evento' : 'la reserva'} de {quien}?</b> El lugar queda libre.{cobrado > 0 ? ` Ya cobraste ${pesos(cobrado)}: elegí si se devuelve. Si dejó su email, se lo avisamos; la devolución la hacés vos.` : ''}</span>
      <button type="button" className="rv-btn" onClick={() => setPreguntando(null)} autoFocus>No, volver</button>
      {cobrado > 0 ? (
        <>
          <button type="button" className="rv-btn rv-btn--peligro" onClick={() => cancelar(true)}>Cancelar sin devolver</button>
          <button type="button" className="rv-btn rv-btn--peligro" onClick={() => cancelar(false)}><Ban size={15} aria-hidden /> Cancelar y devolver</button>
        </>
      ) : <button type="button" className="rv-btn rv-btn--peligro" onClick={() => cancelar()}><Ban size={15} aria-hidden /> Sí, cancelar</button>}
    </>
  ) : preguntando === 'novino' ? (
    <>
      <span className="rv-modal-izq rv-ayuda" style={{ color: 'var(--color-text)' }}><b>¿{quien} no vino?</b> Se le anota una falta. No se puede deshacer, pero después podés perdonarla.{cobrado > 0 ? ` Lo que pagó (${pesos(cobrado)}) queda anotado.` : ''}</span>
      <button type="button" className="rv-btn" onClick={() => setPreguntando(null)} autoFocus>No, volver</button>
      <button type="button" className="rv-btn rv-btn--peligro" onClick={() => { void onCambiar(r.id, { estado: 'cancelada', noVino: true }, 'Falta anotada'); onCerrar() }}><UserX size={15} aria-hidden /> Sí, no vino</button>
    </>
  ) : preguntando === 'realizada' ? (
    <>
      <span className="rv-modal-izq rv-ayuda" style={{ color: 'var(--color-text)' }}><b>¿Se cobró el saldo de {pesos(saldo)}?</b></span>
      <button type="button" className="rv-btn" onClick={() => realizar(false)}>No, sigue pendiente</button>
      <button type="button" className="rv-btn rv-btn--primario" onClick={() => realizar(true)} autoFocus><Check size={15} aria-hidden /> Sí, se cobró</button>
    </>
  ) : (
    <>
      {r.estado === 'pendiente' && <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana('pago')}><Wallet size={15} aria-hidden /> Registrar la seña</button>}
      {r.estado === 'confirmada' && debeSaldo && <button type="button" className="rv-btn" onClick={() => setVentana('pago')}><Wallet size={15} aria-hidden /> Registrar un pago</button>}
      {seMueve && <button type="button" className="rv-btn" onClick={() => setVentana('mover')}><CalendarRange size={15} aria-hidden /> Cambiar</button>}
      {r.estado === 'confirmada' && r.deposito && !r.depositoRegistrado && !modulos.accesos.some(m => m.id === 'entrega') ? <button type="button" className="rv-btn" onClick={() => void onCambiar(r.id, { depositoRegistrado: true }, `Depósito de ${pesos(r.deposito ?? 0)} registrado.`)}><Lock size={15} aria-hidden /> Registrar depósito</button> : null}
      {r.estado === 'confirmada' && yaEmpezo(negocio, r) && <button type="button" className="rv-btn rv-btn--primario" onClick={() => (debeSaldo && !mensual ? setPreguntando('realizada') : realizar(true))}><Check size={15} aria-hidden /> {mensual ? 'Terminar contrato' : 'Marcar realizada'}</button>}
      {modulos.conFaltas && r.estado === 'confirmada' && !mensual && yaEmpezo(negocio, r) && <button type="button" className="rv-btn" onClick={() => setPreguntando('novino')}><UserX size={15} aria-hidden /> No vino</button>}
      {/* Cancelar va último: abajo de todo en celular, a la izquierda en escritorio (ala-ultimo). */}
      {activa && <button type="button" className="rv-btn rv-btn--peligro ala-ultimo" onClick={() => setPreguntando('cancelar')}><Ban size={15} aria-hidden /> Cancelar {mensual ? 'contrato' : 'reserva'}</button>}
      {!activa && <button type="button" className="rv-btn" onClick={onCerrar}>Cerrar</button>}
    </>
  )
  if (ventana === 'pago') return <RegistrarPago reserva={r} quien={`${quien} · ${cuando}`} onCerrar={() => setVentana(null)} onCambiar={onCambiar} />
  if (ventana === 'mover') return <MoverReserva negocio={negocio} reservas={reservas} reserva={r} quien={`${quien} · ${cuando}`} onCerrar={() => setVentana(null)} onCambiar={onCambiar} />
  return (
    <Modal titulo={ev ? tituloEvento(ev) : u?.nombre ?? negocio.nombre} bajada={bajada} onCerrar={onCerrar} ancho={560}
      pie={pie}>
      <div className="rv-fila" style={{ marginBottom: 12 }}>
        <Chip tono={estadoDe(r).tono}>{estadoDe(r).label}</Chip>
        <span className="rv-rotulo">Código {codigoDe(r)}</span>
      </div>
      <div className="rv-fila" style={{ marginBottom: 10, flexWrap: 'nowrap' }}>
        <Sigla nombre={cliente?.nombre ?? '?'} />
        <div style={{ minWidth: 0, flex: 1 }}><b style={{ color: 'var(--color-text)' }}>{cliente?.nombre ?? '—'}</b> <ChipsDeCliente id={r.clienteId} /><div className="rv-ayuda">{cliente?.telefono}{cliente?.email ? ` · ${cliente.email}` : ''}</div></div>
      </div>
      {(whatsapp || llamar) && (
        <div className="rv-fila" style={{ marginBottom: 10 }}>
          {whatsapp && <a className="rv-btn rv-btn--sm" href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} aria-hidden /> WhatsApp</a>}
          {llamar && <a className="rv-btn rv-btn--sm" href={llamar}><Phone size={15} aria-hidden /> Llamar</a>}
        </div>
      )}
      {ev ? (
        <>
          <div className="rv-rotulo" style={{ margin: '14px 0 2px' }}>Ficha del evento</div>
          {negocio.salones.length > 1 && <Fila k={capital(palabrasDe(negocio).unidad)} v={u?.nombre ?? '—'} />}
          <Fila k={preguntaDelEvento(negocio).ficha} v={ev.agasajado || '—'} />
          {(ev.edad || festejaCumples(negocio)) && <Fila k="Edad" v={ev.edad ? `${ev.edad} años` : '—'} />}
          <Fila k="Invitados" v={paquete ? `${ev.invitados} (el paquete es hasta ${paquete.hastaInvitados})` : ev.invitados} />
          {paquete && <Fila k="Paquete" v={`${paquete.nombre} · ${pesos(paquete.precio)}`} />}
          <Fila k="Extras" v={extras.length ? extras.map(e => `${e.nombre} (${pesos(e.precio)})`).join(', ') : 'Sin extras'} />
          <Fila k="Notas" v={notas || '—'} />
          <div className="rv-rotulo" style={{ margin: '14px 0 2px' }}>Pagos</div>
        </>
      ) : (
        <>
          {mensual && r.meses && <Fila k="Contrato" v={`${mesesTxt(r.meses)} · desde el ${fechaCorta(r.entrada ?? HOY)}`} />}
          {r.huespedes && <Fila k={mensual ? 'Personas' : 'Huéspedes'} v={r.huespedes} />}
          {extras.length > 0 && <Fila k="Extras" v={extras.map(e => `${e.nombre} (${pesos(e.precio)})`).join(', ')} />}
          {notas && <Fila k="Nota" v={notas} />}
        </>
      )}
      <Fila k="Total" v={<b className="rv-num">{pesos(r.total)}</b>} />
      {pagado > 0 && <Fila k={r.estado === 'cancelada' ? 'Había pagado' : 'Ya pagó'} v={<span className="rv-num">{pesos(pagado)}{r.pagoMetodo ? ` · ${(METODOS_DE_PAGO.find(m => m.id === r.pagoMetodo)?.label ?? '').toLowerCase()}` : ''}</span>} />}
      {r.sena > 0 && r.estado === 'pendiente' && <Fila k="Seña" v={<span className="rv-num">{pesos(r.sena)} · {pagado > 0 ? `faltan ${pesos(Math.max(0, r.sena - pagado))}` : 'pendiente'}</span>} />}
      {r.seLibera && r.estado === 'pendiente' && <Fila k="Se libera sola" v={`el ${momentoTxt(r.seLibera)}, si no registrás la seña`} />}
      {saldo > 0 && r.estado !== 'cancelada' && <Fila k="Falta cobrar" v={<span className="rv-num">{pesos(saldo)}{mensual ? ' · mes a mes' : ''}</span>} />}
      {preguntando === 'realizada' && <div style={{ marginTop: 12 }}><Selector label="Si lo cobraste, ¿cómo te pagó?" valor={metodo} onChange={setMetodo} opciones={METODOS_DE_PAGO} /></div>}
      {r.deposito ? <Fila k="Depósito de garantía" v={`${pesos(r.deposito)} · ${r.depositoRegistrado ? 'registrado' : 'pendiente'} (no se cobra desde Órbita)`} /> : null}
      <Fila k="Reservada el" v={fechaCorta(r.creada)} />
      {r.estado !== 'cancelada' && modulos.accesos.length > 0 && (
        <div className="rv-fila" style={{ marginTop: 14, flexWrap: 'wrap' }}>
          {modulos.accesos.map(m => <button key={m.id} type="button" className="rv-btn rv-btn--sm" onClick={() => modulos.onIr(m.id, r.id)}><m.Icon size={15} aria-hidden /> {m.label}</button>)}
        </div>
      )}
    </Modal>
  )
}

// ─── Nueva reserva, a mano ───────────────────────────────────────────────────

/**
 * Agendar a mano: lo que llega por teléfono o en el mostrador. `pre` trae lo
 * ya elegido (la cancha y la hora de la celda, el salón y el bloque, la
 * propiedad y la entrada desde Qué hay libre). Lo usan la agenda y Qué hay libre.
 */
interface DeNueva { negocio: NegocioAlquiler; reservas: Reserva[]; clientes: Cliente[]; pre: Partial<Reserva>; onCerrar: () => void; onReservar: (r: Reserva, c: Cliente) => Promise<string | null> }
export function NuevaReserva(p: DeNueva) {
  const [porMes, setPorMes] = useState<string | null>(null)
  const pedida = p.negocio.propiedades.find(x => x.id === p.pre.unidadId)
  // Por noche va paso a paso (NuevaEstadia); por mes, por hora y por bloque, el formulario de una página.
  if (p.negocio.tipo === 'estadia' && !porMes && !(pedida && esMensual(pedida)) && p.negocio.propiedades.some(x => !esMensual(x))) return <NuevaEstadia {...p} onPorMes={setPorMes} />
  return <NuevaDeUnaPagina key={porMes ?? 'pre'} {...p} pre={porMes ? { unidadId: porMes } : p.pre} />
}

function NuevaDeUnaPagina({ negocio, reservas, clientes, pre, onCerrar, onReservar }: DeNueva) {
  const tipo = negocio.tipo
  const palabras = palabrasDe(negocio)
  // Nombre del grupo de radios de los horarios.
  const prefijo = useId()
  // Sin nadie elegido de entrada: antes arrancaba con el primero de la lista y una reserva podía quedar a nombre de otro.
  const [clienteId, setClienteId] = useState('')
  const [buscar, setBuscar] = useState('')
  const [yaPago, setYaPago] = useState(false)
  const [metodo, setMetodo] = useState<MetodoDePago>('TRANSFERENCIA')
  // El precio que arregló el dueño; null = el de sus precios.
  const [acordado, setAcordado] = useState<number | null>(null)
  const [nuevoNombre, setNuevoNombre] = useState('')
  const [nuevoTel, setNuevoTel] = useState('')
  const [unidadId, setUnidadId] = useState(pre.unidadId ?? (tipo === 'cancha' ? negocio.unidades[0]?.id : tipo === 'estadia' ? negocio.propiedades[0]?.id : negocio.salones[0]?.id) ?? '')
  const [fecha, setFecha] = useState<ISO>(pre.fecha ?? pre.entrada ?? HOY)
  const [hora, setHora] = useState<number | ''>(pre.inicio ?? '')
  const [horas, setHoras] = useState(1)
  const [bloqueId, setBloqueId] = useState(pre.bloqueId ?? '')
  const [paqueteId, setPaqueteId] = useState(salonDe(negocio, pre.unidadId ?? negocio.salones[0]?.id)?.paquetes[0]?.id ?? '')
  const [agasajado, setAgasajado] = useState('')
  const [edad, setEdad] = useState('')
  const [invitados, setInvitados] = useState('')
  const [extrasElegidos, setExtrasElegidos] = useState<string[]>([])
  const [notas, setNotas] = useState('')
  const [rango, setRango] = useState<Rango>({ entrada: pre.entrada ?? null, salida: pre.salida ?? null })
  const [mes, setMes] = useState<ISO>(pre.entrada ?? HOY)
  const [meses, setMeses] = useState(pre.meses ?? 0)
  const [huespedes, setHuespedes] = useState(String(pre.huespedes ?? 2))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  // La ventana se cierra recién cuando quedó guardada: si la API la rechaza (justo se ocuparon esas noches, se cortó
  // internet), el motivo se ve acá y lo que se escribió sigue estando.
  const mandar = async (r: Reserva, c: Cliente) => {
    setError('')
    setGuardando(true)
    const motivo = await onReservar(r, c)
    if (motivo === null) { onCerrar(); return }
    setGuardando(false)
    setError(motivo)
  }

  const q = buscar.trim().toLowerCase()
  const qTel = q.replace(/\D/g, '')
  const filtrados = q ? clientes.filter(c => c.id === clienteId || c.nombre.toLowerCase().includes(q) || (qTel !== '' && c.telefono.replace(/\D/g, '').includes(qTel))) : clientes
  const unidad = negocio.unidades.find(u => u.id === unidadId)
  const s = tipo === 'bloque' ? salonDe(negocio, unidadId) : undefined
  const prop = negocio.propiedades.find(p => p.id === unidadId)
  const mensual = !!prop && esMensual(prop) && !!prop.mensual
  const bloqueoDia = bloqueoEn(negocio, unidadId, fecha)
  // Como en el sitio: hoy no se ofrecen los horarios que ya pasaron.
  const franjas = tipo === 'cancha' && unidad ? franjasDelDia(aperturaDe(negocio, fecha), ocupadoDelDia(negocio, reservas, unidad.id, fecha), { paso: negocio.pasoMin, duracion: negocio.duracionMin, desde: fecha === HOY ? AHORA : undefined }) : []
  // Como en el sitio: desde la hora elegida, solo las franjas seguidas que siguen libres; si no, se pisaría otra reserva.
  const maxSeguidas = hora === '' ? negocio.maxFranjas : Math.max(1, consecutivasDesde(franjas, hora, negocio.maxFranjas))
  const seguidas = Math.min(horas, maxSeguidas)
  const bloques = bloquesDe(negocio, s)
  const libresDelDia = bloquesLibresEn(negocio, reservas, s, fecha)
  const paquete = s?.paquetes.find(p => p.id === paqueteId)
  const ocupadas = prop ? rangosOcupados(negocio, reservas, prop.id) : []
  const tomadas = nochesOcupadas(ocupadas)
  const mesesElegidos = mensual && prop.mensual ? (meses || prop.mensual.minMeses) : 0

  // Como en el sitio: cada turno con el ajuste de su franja. La base (la cancha, el paquete, las
  // noches o el primer mes, sin extras ni limpieza) es sobre lo que puede calcularse la seña, según Pagos y señas.
  const precioCancha = tipo === 'cancha' && unidad && hora !== '' ? precioTurnosSeguidos(unidad.tarifaHora, negocio.duracionMin, seguidas, diaSemana(fecha), hora, negocio.reglasPrecio).final : 0
  const precioNoches = tipo === 'estadia' && prop && !mensual && rango.entrada && rango.salida ? precioEstadia(rango.entrada, rango.salida, prop.tarifa) : null
  const precioMes = mensual && prop.mensual ? precioMensual(fecha, mesesElegidos, prop.mensual) : null
  const base = tipo === 'cancha' ? precioCancha : tipo === 'bloque' ? paquete?.precio ?? 0 : mensual ? precioMes?.precioMes ?? 0 : precioNoches?.subtotal ?? 0
  const deLista = tipo === 'cancha' ? (precioCancha ? precioBloque(precioCancha, negocio.extras, extrasElegidos).total : 0)
    : tipo === 'bloque' && s ? precioBloque(paquete?.precio ?? 0, negocio.extras, extrasElegidos).total
      : mensual ? precioMes?.total ?? 0 : precioNoches?.total ?? 0
  const conAcuerdo = acordado !== null && !!precioNoches
  const total = conAcuerdo ? acordado : deLista
  const sena = conAcuerdo ? senaPara(negocio, acordado, acordado) : senaPara(negocio, base, total)
  const listaExtras = tipo === 'estadia' ? [] : negocio.extras

  const guardar = () => {
    const cliente: Cliente | undefined = clienteId === 'nuevo' ? { id: idNuevo('ka'), nombre: nuevoNombre.trim(), telefono: nuevoTel.trim() } : clientePorId(clienteId, clientes)
    if (!cliente) { setError(`Elegí a quién es la reserva.`); return }
    if (clienteId === 'nuevo' && cliente.nombre.length < 3) { setError(`Escribí el nombre del ${palabras.cliente}.`); return }
    // "Ya pagó la seña": lo que se cobró en el mostrador o por transferencia nace confirmado.
    const senaYa = sena > 0 && yaPago
    const base = { id: idNuevo('n'), unidadId, clienteId: cliente.id, creada: HOY, extras: extrasElegidos, total, sena, senaPagada: senaYa, saldoPagado: false, ...(senaYa ? { pagoMetodo: metodo } : {}), ...(conAcuerdo ? { precioAcordado: true } : {}), estado: (sena > 0 && !senaYa ? 'pendiente' : 'confirmada') as Reserva['estado'], nota: notas.trim() || undefined }
    if (tipo === 'cancha') {
      if (hora === '') { setError('Elegí un horario.'); return }
      if (!franjas.some(f => f.inicio === hora && f.libre)) { setError('Ese horario ya está tomado. Elegí otro.'); return }
      void mandar({ ...base, fecha, inicio: hora, fin: hora + negocio.duracionMin * seguidas }, cliente)
    } else if (tipo === 'bloque') {
      const b = bloques.find(x => x.id === bloqueId)
      const n = Number(invitados)
      if (!s) { setError(`Elegí un ${palabras.unidad}.`); return }
      if (!aperturaDe(negocio, fecha).length) { setError('Ese día no se abre.'); return }
      if (bloqueoDia) { setError(`Ese día está bloqueado: ${bloqueoDia.motivo}.`); return }
      if (!b) { setError('Elegí un bloque.'); return }
      if (!libresDelDia.some(x => x.id === b.id)) { setError('Ese bloque ya está tomado, o queda pegado a otro evento sin tiempo de limpieza.'); return }
      if (agasajado.trim().length < 2 || !n) { setError(`${preguntaDelEvento(negocio).falta} y cuántos vienen.`); return }
      if (paquete && n > paquete.hastaInvitados) { setError(`Ese paquete es hasta ${paquete.hastaInvitados} invitados.`); return }
      if (n > s.capacidad) { setError(`${s.nombre} tiene lugar para ${s.capacidad} personas.`); return }
      void mandar({ ...base, nota: undefined, fecha, inicio: b.inicio, fin: b.fin, bloqueId: b.id, paqueteId, evento: { agasajado: agasajado.trim(), edad: Number(edad) || undefined, invitados: n, notas: notas.trim() || undefined }, deposito: s.deposito || undefined, depositoRegistrado: false }, cliente)
    } else if (mensual && prop.mensual && precioMes) {
      if (fecha < HOY) { setError('La entrada no puede ser un día que ya pasó.'); return }
      const motivo = motivoNoReservableMes(fecha, mesesElegidos, prop.mensual, ocupadas)
      if (motivo) { setError(motivo); return }
      void mandar({ ...base, entrada: fecha, salida: precioMes.salida, meses: mesesElegidos, huespedes: Number(huespedes) || 1, deposito: prop.mensual.deposito || undefined, depositoRegistrado: false }, cliente)
    } else {
      if (!prop || !rango.entrada || !rango.salida) { setError('Elegí entrada y salida.'); return }
      const motivo = motivoNoReservable(rango.entrada, rango.salida, prop.tarifa, ocupadas)
      if (motivo) { setError(motivo); return }
      if (total <= 0) { setError('Escribí el precio.'); return }
      void mandar({ ...base, entrada: rango.entrada, salida: rango.salida, huespedes: Number(huespedes) || 1 }, cliente)
    }
  }

  return (
    <Modal titulo={tipo === 'bloque' ? 'Nuevo evento' : mensual ? 'Nuevo contrato' : 'Nueva reserva'} bajada="Para reservas que llegan por teléfono o en el mostrador." onCerrar={onCerrar} ancho={620}
      pie={<>
        {/* El error va acá, al lado del botón: al final del formulario quedaba fuera de la vista y parecía que Agendar no hacía nada. */}
        {error ? <span className="rv-modal-izq rv-error" role="alert">{error}</span> : <span className="rv-modal-izq rv-ayuda">{total ? <>Total <b className="rv-num" style={{ color: 'var(--color-text)' }}>{pesos(total)}</b>{sena ? ` · seña ${pesos(sena)}` : ''}</> : ''}</span>}
        <button type="button" className="rv-btn" onClick={onCerrar} disabled={guardando}>Cancelar</button>
        <button type="button" className="rv-btn rv-btn--primario" onClick={guardar} disabled={guardando} aria-busy={guardando}><Check size={15} aria-hidden /> {guardando ? 'Guardando…' : 'Agendar'}</button>
      </>}>
      <div className="rv-pila alg-nueva">
        {/* Primero "Alguien nuevo" (lo más común por teléfono) y, con muchos, un buscador por nombre o teléfono. */}
        {clientes.length > 8 && <Campo label={`Buscar ${palabras.cliente}`} value={buscar} onChange={setBuscar} placeholder="Nombre o teléfono" ayuda={buscar ? `${cuenta(filtrados.length, 'coincide', 'coinciden')}.` : undefined} />}
        <Selector label={capital(palabras.cliente)} valor={clienteId} onChange={setClienteId} opciones={[{ id: '', label: 'Elegí a quién' }, { id: 'nuevo', label: '+ Alguien nuevo' }, ...filtrados.map(c => ({ id: c.id, label: `${c.nombre} · ${c.telefono}` }))]} />
        {clienteId === 'nuevo' && <div className="rv-dos"><Campo label="Nombre" value={nuevoNombre} onChange={setNuevoNombre} /><Campo label="Celular" value={nuevoTel} onChange={setNuevoTel} inputMode="tel" /></div>}
        <AvisoDeCliente id={clienteId} />
        {tipo === 'cancha' && (
          <>
            <div className="rv-dos">
              <Selector label={capital(palabras.unidad)} valor={unidadId} onChange={v => { setUnidadId(v); setHora('') }} opciones={negocio.unidades.map(u => ({ id: u.id, label: u.nombre }))} />
              <Campo label="Día" type="date" value={fecha} onChange={v => { if (v) { setFecha(v); setHora('') } }} />
            </div>
            <div>
              <div className="rv-rotulo" style={{ marginBottom: 8 }}>Horario</div>
              {bloqueoDia ? <p className="rv-ayuda" style={{ margin: 0 }}>{unidad?.nombre} está bloqueada ese día: {bloqueoDia.motivo}.</p> : (
                <div className="rv-franjas" role="radiogroup" aria-label="Horario">
                  {/* Radios de verdad, como en el sitio: una sola parada de Tab, las flechas mueven y eligen, y
                      una hora tomada va disabled. Se elige solo la hora de inicio (los turnos seguidos van en
                      "Cuánto tiempo"); con dos o tres se marcan también los que quedan adentro. */}
                  {franjas.map(f => (
                    <div key={f.inicio} className="rv-franja rv-card--radio" data-elegido={hora === f.inicio} data-deshabilitado={!f.libre} data-en-rango={(hora !== '' && f.inicio > hora && f.inicio < hora + negocio.duracionMin * seguidas) || undefined}>
                      <input type="radio" name={`${prefijo}-hora`} value={f.inicio} checked={hora === f.inicio} disabled={!f.libre} onChange={() => setHora(f.inicio)} aria-label={hhmm(f.inicio)} />
                      {hhmm(f.inicio)}
                    </div>
                  ))}
                  {franjas.length === 0 && <p className="rv-ayuda">Ese día está cerrado.</p>}
                </div>
              )}
            </div>
            <Selector label="Cuánto tiempo" valor={seguidas} onChange={setHoras} opciones={Array.from({ length: maxSeguidas }, (_, i) => ({ id: i + 1, label: i === 0 ? `Un turno (${duracionTxt(negocio.duracionMin)})` : `${i + 1} turnos seguidos (${duracionTxt(negocio.duracionMin * (i + 1))})` }))} />
          </>
        )}
        {tipo === 'bloque' && s && (
          <>
            {negocio.salones.length > 1 && (
              <Selector label={capital(palabras.unidad)} valor={s.id} onChange={v => { setUnidadId(v); setBloqueId(''); setPaqueteId(salonDe(negocio, v)?.paquetes[0]?.id ?? '') }} opciones={negocio.salones.map(x => ({ id: x.id, label: `${x.nombre} · hasta ${x.capacidad}` }))} />
            )}
            <div className="rv-dos">
              <Campo label="Día" type="date" value={fecha} onChange={v => { if (v) { setFecha(v); setBloqueId('') } }} />
              <Selector label="Bloque" valor={bloqueId} onChange={setBloqueId} opciones={[{ id: '', label: 'Elegí uno' }, ...bloques.map(b => ({ id: b.id, label: `${b.nombre} · ${hhmm(b.inicio)}–${hhmm(b.fin)}${libresDelDia.some(x => x.id === b.id) ? '' : ' (no disponible)'}` }))]} />
            </div>
            {bloqueoDia && <Nota tono="aviso">Ese día está bloqueado: {bloqueoDia.motivo}.</Nota>}
            <div className="rv-dos">
              <Campo label={preguntaDelEvento(negocio).label} value={agasajado} onChange={setAgasajado} />
              {festejaCumples(negocio) && <Campo label="Edad (opcional)" value={edad} onChange={v => setEdad(v.replace(/\D/g, ''))} inputMode="numeric" maxLength={3} />}
            </div>
            <div className="rv-dos">
              <Campo label="Invitados" value={invitados} onChange={v => setInvitados(v.replace(/\D/g, ''))} inputMode="numeric" maxLength={3} ayuda={`${s.nombre} tiene lugar para ${s.capacidad}.`} />
              <Selector label="Paquete" valor={paqueteId} onChange={setPaqueteId} opciones={s.paquetes.map(p => ({ id: p.id, label: `${p.nombre} · ${pesos(p.precio)}` }))} />
            </div>
          </>
        )}
        {listaExtras.length > 0 && (
          <div>
            <div className="rv-rotulo" style={{ marginBottom: 8 }}>Extras</div>
            <div className="alg-extras" role="group" aria-label="Extras">
              {listaExtras.map(e => {
                const on = extrasElegidos.includes(e.id)
                return <button key={e.id} type="button" className="rv-chip rv-chip--borde" aria-pressed={on} onClick={() => setExtrasElegidos(on ? extrasElegidos.filter(x => x !== e.id) : [...extrasElegidos, e.id])}>{e.nombre} · {pesos(e.precio)}</button>
              })}
            </div>
          </div>
        )}
        {tipo === 'estadia' && prop && (
          <>
            <div className="rv-dos">
              <Selector label={capital(palabras.unidad)} valor={unidadId} onChange={v => { setUnidadId(v); setRango({ entrada: null, salida: null }); setMeses(0); setAcordado(null) }} opciones={negocio.propiedades.map(p => ({ id: p.id, label: `${p.nombre}${esMensual(p) ? ' · por mes' : ''}` }))} />
              <Selector label={mensual ? 'Personas' : 'Huéspedes'} valor={huespedes} onChange={setHuespedes} opciones={Array.from({ length: prop.huespedes }, (_, i) => ({ id: String(i + 1), label: String(i + 1) }))} />
            </div>
            {mensual && prop.mensual ? (
              <>
                <div className="rv-dos">
                  <Campo label="Entra el" type="date" value={fecha} onChange={v => { if (v) setFecha(v) }} min={HOY} />
                  <Selector label="Cuántos meses" valor={mesesElegidos} onChange={setMeses} opciones={Array.from({ length: prop.mensual.maxMeses - prop.mensual.minMeses + 1 }, (_, i) => prop.mensual!.minMeses + i).map(n => ({ id: n, label: mesesTxt(n) }))} />
                </div>
                <p className="rv-ayuda" style={{ margin: 0 }}>{precioMes ? `Hasta el ${fechaCorta(precioMes.salida)} · ${pesos(prop.mensual.precioMes)} por mes${prop.mensual.deposito ? ` · depósito de ${pesos(prop.mensual.deposito)} aparte` : ''}.` : ''}</p>
              </>
            ) : (
              <>
                <CalendarioRango mes={mes} onMes={setMes} hoy={HOY} rango={rango} onRango={x => { setRango(x); setAcordado(null) }} minMes={HOY}
                  estadoDe={f => ({ deshabilitado: f < HOY, ocupado: tomadas.has(f) })} salidaMaxima={e => salidaMaxima(e, ocupadas)} />
                {rango.entrada && rango.salida && <p className="rv-ayuda" style={{ margin: 0 }}>{rangoTxt(rango.entrada, rango.salida)} · {duracionEstadiaTxt({ entrada: rango.entrada, salida: rango.salida })}</p>}
              </>
            )}
          </>
        )}
        {precioNoches && <CampoNumero label="Precio total" plata valor={total} onValor={setAcordado} ayuda={total !== deLista ? `Con tus precios serían ${pesos(deLista)}.` : 'Sale de tus precios. Podés poner otro si arreglaste distinto.'} />}
        {sena > 0 && <FilaSwitch titulo={`Ya pagó la seña (${pesos(sena)})`} ayuda="Si la cobraste en el lugar o por transferencia: la reserva queda confirmada." on={yaPago} onChange={setYaPago} />}
        {sena > 0 && yaPago && <Selector label="Cómo la pagó" valor={metodo} onChange={setMetodo} opciones={METODOS_DE_PAGO} />}
        <Area label={tipo === 'bloque' ? 'Notas del evento (opcional)' : 'Nota (opcional)'} value={notas} onChange={setNotas} maxLength={300} placeholder={tipo === 'bloque' ? 'Temática, alergias, horario de la torta…' : ''} />
      </div>
    </Modal>
  )
}
