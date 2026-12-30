// Clientes (o huéspedes): el libro de visitas. Cada vez que alguien vino deja un
// sello con la forma y el color de la unidad donde estuvo; la próxima va en
// contorno. Así se ve quién vuelve, dónde le gusta y quién dejó de venir, sin
// leer números. Todo sale de las reservas: no hay una lista aparte que mantener.
// En el salón esta sección es Eventos (Eventos.tsx). La ficha abierta viaja en
// ?cliente=: el buscador del header la abre desde cualquier parte.
import { useState } from 'react'
import { ChevronRight, MessageCircle, Phone, Search } from 'lucide-react'
import { diasEntre, fechaCorta, hhmm, moverMes, rangoTxt } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { estadoDe, HOY, capital, cuenta, duracionEstadiaTxt, fechaDeReserva, pagadoDe, palabrasDe, unidadPorId, unidadesDe, type Cliente, type NegocioAlquiler, type Reserva } from '../datos'
import { linkLlamar, linkWhatsApp } from '../datos/textos'
import { Facil } from './facil'
import { Llavero } from './LlaveDibujo'
import { nombreDePila, siglaDeUnidad } from './llaves'
import { AvisoDeCliente, ChipsDeCliente } from './modulos/situacion'
import { CSS_RESUMEN, Opciones, Titular } from './resumen'
import { Chip, Modal, Vacio } from '@/design-system/reservas/piezas'

interface P {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  clientes: Cliente[]
  /** La ficha abierta (viaja en ?cliente=) y cómo abrir otra o cerrar (null). */
  abierto: string | null
  onAbrir: (id: string | null) => void
  onAbrirReserva: (id: string) => void
}

const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const CSS = `
  .lib { max-width: 760px; }
  .lib-buscar { position: relative; display: block; margin-bottom: 14px; }
  .lib-buscar svg { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); color: var(--color-muted); pointer-events: none; }
  .lib-buscar .rv-input { width: 100%; min-height: 52px; padding-left: 46px; border-radius: 14px; font-size: 16px; }
  .lib-fila { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  .lib-abrir { appearance: none; border: 0; background: none; font: inherit; text-align: left; color: var(--color-body); cursor: pointer; padding: 14px 6px 14px 16px; min-width: 0; }
  .lib-abrir > b { display: block; font-size: 18px; line-height: 1.2; letter-spacing: -0.02em; color: var(--color-text); overflow-wrap: anywhere; }
  .lib-abrir > span { display: block; font-size: 14.5px; line-height: 1.35; margin-top: 2px; }
  .lib-abrir > span b { color: var(--color-text); }
  .lib-abrir:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -3px; border-radius: 16px; }
  .lib-fila > .rv-btn { width: 48px; min-height: 48px; padding: 0; margin-right: 14px; border-radius: 14px; }
  .lib-sellos { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-top: 9px; }
  .lib-sellos > em { font-style: normal; font-size: 14px; font-weight: 600; margin-left: 3px; color: var(--color-body); }
  .lib-sellos .alh-llavero:nth-child(3n) { transform: rotate(-7deg); } .lib-sellos .alh-llavero:nth-child(3n + 1) { transform: rotate(5deg); }
  .lib-numeros { display: flex; gap: 22px; flex-wrap: wrap; margin: 16px 0 6px; }
  .lib-numeros div { font-size: 14.5px; color: var(--color-body); } .lib-numeros b { display: block; font-size: 26px; line-height: 1.1; letter-spacing: -0.03em; color: var(--color-text); font-variant-numeric: tabular-nums; }
`

/** Los que llegaron con la demo: desde el sitio (kn…) o agendados a mano en el panel (ka…). Se ven aunque hayan cancelado. */
const esNuevo = (c: Cliente) => c.id.startsWith('kn') || c.id.startsWith('ka')
type Que = 'todos' | 'ahora' | 'vuelven' | 'perdidos' | 'nuevos'
/** Con dos visitas o más, cuánto sin venir es "hace rato": a una cancha se va todas las semanas; a una cabaña, no. */
export const DIAS_SIN_VENIR = { cancha: 30, bloque: 180, estadia: 180 } as const
const MAX_SELLOS = 6

export default function Clientes({ negocio, reservas, clientes, abierto, onAbrir, onAbrirReserva }: P) {
  const [q, setQ] = useState('')
  const [que, setQue] = useState<Que>('todos')
  const palabras = palabrasDe(negocio)
  const estadia = negocio.tipo === 'estadia'
  const unidades = unidadesDe(negocio)
  const primerDia = moverMes(HOY, 0)
  const filas = clientes.map(c => {
    // Las canceladas se ven en su historial (puede haber una devolución pendiente), pero no cuentan como visitas.
    const historial = reservas.filter(r => r.clienteId === c.id).sort((a, b) => fechaDeReserva(b).localeCompare(fechaDeReserva(a)))
    const suyas = historial.filter(r => r.estado !== 'cancelada')
    const ahora = suyas.find(r => (r.entrada && r.salida ? r.entrada <= HOY && r.salida > HOY : r.fecha === HOY))
    const pasadas = suyas.filter(r => fechaDeReserva(r) < HOY && r.id !== ahora?.id)
    const proxima = suyas.filter(r => fechaDeReserva(r) >= HOY && r.id !== ahora?.id).sort((a, b) => fechaDeReserva(a).localeCompare(fechaDeReserva(b)))[0]
    const ultima = pasadas[0] ? pasadas[0].salida ?? fechaDeReserva(pasadas[0]) : null
    const hace = ultima ? diasEntre(ultima, HOY) : 0
    return {
      c, historial, ahora, proxima, pasadas, hace, reciente: suyas[0] ? fechaDeReserva(suyas[0]) : '',
      // Lo que pagó de verdad: antes sumaba el total de reservas todavía sin cobrar.
      gastado: suyas.reduce((s, r) => s + pagadoDe(r), 0),
      nuevo: suyas.length ? fechaDeReserva(suyas[suyas.length - 1]) >= primerDia : true,
      perdido: !ahora && !proxima && pasadas.length >= 2 && hace >= DIAS_SIN_VENIR[negocio.tipo],
    }
  }).filter(f => f.historial.length > 0 || esNuevo(f.c))
    // Primero los que están, después los que vuelven antes, y al final los demás por su última visita.
    .sort((a, b) => Number(!!b.ahora) - Number(!!a.ahora) || Number(!!b.proxima) - Number(!!a.proxima) || (a.proxima && b.proxima ? fechaDeReserva(a.proxima).localeCompare(fechaDeReserva(b.proxima)) : b.reciente.localeCompare(a.reciente)))
  const es: Record<Que, (f: (typeof filas)[number]) => boolean> = { todos: () => true, ahora: f => !!f.ahora, vuelven: f => !!f.proxima, perdidos: f => f.perdido, nuevos: f => f.nuevo }
  const n = (k: Que) => filas.filter(es[k]).length
  const opciones: { id: Que; label: string }[] = [{ id: 'todos', label: 'Todos' }, { id: 'ahora', label: estadia ? 'Están ahora' : 'Vienen hoy' }, { id: 'vuelven', label: 'Vuelven' }, { id: 'perdidos', label: 'Hace rato que no vienen' }, { id: 'nuevos', label: 'Nuevos' }]
  const visibles = filas.filter(f => es[que](f) && (!q.trim() || plano(`${f.c.nombre} ${f.c.telefono} ${f.c.email ?? ''}`).includes(plano(q.trim()))))
  const fila = abierto ? filas.find(f => f.c.id === abierto) ?? null : null
  const cuando = (r: Reserva) => r.entrada && r.salida ? `${rangoTxt(r.entrada, r.salida)}, ${duracionEstadiaTxt(r)}` : r.fecha ? `${fechaCorta(r.fecha)}, ${hhmm(r.inicio ?? 0)}` : ''
  const sello = (r: Reserva, size: number, lleno = true) => { const i = unidades.findIndex(u => u.id === r.unidadId); return <Llavero key={r.id} i={Math.max(0, i)} sigla={siglaDeUnidad(unidades[i]?.nombre ?? '·')} size={size} lleno={lleno} /> }
  const sellos = (f: (typeof filas)[number], size = 30, max = MAX_SELLOS) => {
    const l = [...(f.ahora ? [f.ahora] : []), ...f.pasadas]
    return <span className="lib-sellos">{l.slice(0, max).reverse().map(r => sello(r, size))}{f.proxima && sello(f.proxima, size, false)}{l.length > max && <em>{cuenta(l.length, 'visita', 'visitas')}</em>}</span>
  }
  const donde = (r: Reserva) => unidadPorId(negocio, r.unidadId)?.nombre ?? negocio.nombre
  const frase = (f: (typeof filas)[number]) => f.ahora ? <>{estadia ? <>Está en <b>{donde(f.ahora)}</b> hasta el {fechaCorta(f.ahora.salida!)}</> : <>Hoy a las <b>{hhmm(f.ahora.inicio ?? 0)}</b> en {donde(f.ahora)}</>}</>
    : f.proxima ? <>{f.pasadas.length ? 'Vuelve' : 'Viene por primera vez'} el <b>{fechaCorta(fechaDeReserva(f.proxima))}</b></>
      : f.pasadas.length ? <>{f.hace <= 1 ? 'Vino recién' : `Vino hace ${f.hace > 60 ? `${Math.round(f.hace / 30)} meses` : cuenta(f.hace, 'día', 'días')}`}</> : <>Todavía no vino</>
  const saludo = (f: (typeof filas)[number]) => f.perdido ? `¡Hola ${nombreDePila(f.c.nombre)}! Te escribo de ${negocio.nombre}. Hace rato que no te vemos: ¿cuándo te reservo?` : `Hola ${nombreDePila(f.c.nombre)}`
  const estan = n('ahora'), vuelven = n('vuelven'), nuevos = n('nuevos')

  return (
    <div className="rv-pagina res"><style>{CSS_RESUMEN + CSS}</style>
      <div className="lib">
        <Titular bajada={<>{cuenta(filas.length, palabras.cliente, palabras.clientes)} en total{nuevos > 0 && <>, <b>{cuenta(nuevos, 'nuevo', 'nuevos')} este mes</b></>}. Cada sello es una visita.</>}>
          {estan ? `${estadia ? 'Ahora hay' : estan === 1 ? 'Hoy viene' : 'Hoy vienen'} ${estan}${estadia ? (estan === 1 ? ' huésped' : ' huéspedes') : ''}${estadia && vuelven ? ` y ${vuelven === 1 ? 'vuelve' : 'vuelven'} ${vuelven}` : ''}` : vuelven ? `${vuelven === 1 ? 'Viene' : 'Vienen'} ${vuelven} más adelante` : `Tus ${palabras.clientes}`}
        </Titular>
        <label className="lib-buscar"><span className="rv-sr">Buscar</span><Search size={19} aria-hidden /><input className="rv-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre o teléfono" /></label>
        <Opciones label="Quiénes" valor={que} onChange={setQue} opciones={opciones.filter(o => o.id === 'todos' || o.id === que || n(o.id) > 0).map(o => ({ ...o, cuantos: n(o.id) }))} />
        {visibles.length === 0 ? <Vacio titulo={q.trim() ? `Nada coincide con “${q}”` : filas.length ? 'Nadie por acá' : `Todavía no hay ${palabras.clientes}`} texto={filas.length ? undefined : 'La lista se arma sola con cada reserva.'} /> : (
          <ul className="res-lista">
            {visibles.map(f => (
              <li key={f.c.id} className="lib-fila">
                <button type="button" className="lib-abrir" onClick={() => onAbrir(f.c.id)} aria-label={`Ver a ${f.c.nombre}: ${cuenta(f.pasadas.length + (f.ahora ? 1 : 0), 'visita', 'visitas')}`}><b>{f.c.nombre} <ChipsDeCliente id={f.c.id} /></b><span>{frase(f)}</span>{sellos(f)}</button>
                {linkWhatsApp(f.c.telefono) && <a className="rv-btn" href={linkWhatsApp(f.c.telefono, saludo(f)) ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${f.c.nombre} por WhatsApp`}><MessageCircle size={20} aria-hidden /></a>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {fila && (
        <Modal titulo={fila.c.nombre} sinCabecera ancho={500} onCerrar={() => onAbrir(null)} pie={<>
          {linkLlamar(fila.c.telefono) && <a className="rv-btn" style={{ flex: '0 0 auto', minHeight: 52, borderRadius: 14 }} href={linkLlamar(fila.c.telefono) ?? undefined}><Phone size={18} aria-hidden /> Llamar</a>}
          {linkWhatsApp(fila.c.telefono) ? <a className="rv-btn rv-btn--primario" style={{ flex: 1, minHeight: 52, borderRadius: 14, fontSize: 16 }} href={linkWhatsApp(fila.c.telefono, saludo(fila)) ?? undefined} target="_blank" rel="noopener noreferrer"><MessageCircle size={19} aria-hidden /> WhatsApp</a> : <button type="button" className="rv-btn" style={{ minHeight: 52 }} onClick={() => onAbrir(null)}>Cerrar</button>}
        </>}>
          <Facil>
            <h3 aria-hidden style={{ paddingRight: 48, marginBottom: 2 }}>{fila.c.nombre}</h3>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.4 }}>{[fila.c.telefono, fila.c.email].filter(Boolean).join(' · ')}<br />{frase(fila)}</p>
            {sellos(fila, 40, 18)}
            {fila.c.nota && <p className="rv-nota" style={{ margin: 0 }}>{fila.c.nota}</p>}
            <AvisoDeCliente id={fila.c.id} />
            <div className="lib-numeros"><div><b>{fila.pasadas.length + (fila.ahora ? 1 : 0)}</b>{fila.pasadas.length + (fila.ahora ? 1 : 0) === 1 ? 'visita' : 'visitas'}</div><div><b>{pesos(fila.gastado)}</b>pagó en total</div></div>
            {fila.historial.length > 0 && <><h4>Sus {negocio.tipo === 'bloque' ? 'eventos' : 'reservas'}</h4><ul className="aln-lista">{fila.historial.map(r => (
              <li key={r.id}><button type="button" className="aln-op" onClick={() => onAbrirReserva(r.id)}>{sello(r, 34, r.estado !== 'cancelada' && fechaDeReserva(r) <= HOY)}<span>{capital(cuando(r))}<small>{donde(r)}{r.evento ? `, ${r.evento.agasajado}` : ''}, {pesos(r.total)}</small></span>{(r.estado === 'cancelada' || r.estado === 'pendiente') && <Chip tono={estadoDe(r).tono}>{estadoDe(r).label}</Chip>}<ChevronRight size={17} aria-hidden /></button></li>
            ))}</ul></>}
          </Facil>
        </Modal>
      )}
    </div>
  )
}
