// Las piezas con las que se arman las cinco portadas: el buscador por fechas,
// las tarjetas de propiedad, las comodidades, las fotos, el calendario, las
// preguntas y la ubicación. El contenido es el mismo en todas y sale de lo que
// el negocio cargó: nada de testimonios ni promesas que nadie escribió.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import {
  AirVent, ArrowRight, ArrowUpDown, Bath, BedDouble, Calendar, Car, Check, CookingPot, DoorOpen, Flame, MapPin, MessageCircle, PawPrint,
  Search, Shirt, Sofa, Thermometer, Tv, Users, WashingMachine, Waves, Wifi, X, type LucideIcon,
} from 'lucide-react'
import { fechaCorta, hhmm, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { CalendarioRango, type Rango } from '@/design-system/reservas/Calendario'
import { HOY, capital, cuenta, esMensual, mesesTxt, nochesTxt, palabrasDe, type NegocioAlquiler, type Propiedad, type Reserva } from '../../datos'
import { linkWhatsApp, politicaCancelacion } from '../../datos/textos'
import { Mapa } from '../Sitio'
import { Visor } from '../Galeria'
import { useSitio } from '../rutas'
import { calendarioDe, ordenadas, resultadoDe, type Resultado } from './busqueda'

export const ID_PROPIEDADES = 'propiedades'

// ─── La búsqueda ─────────────────────────────────────────────────────────────

export interface Busqueda {
  rango: Rango
  setRango: (r: Rango) => void
  huespedes: number
  setHuespedes: (n: number) => void
  resultado: (p: Propiedad) => Resultado
  /** Las propiedades, con lo libre primero. */
  lista: Propiedad[]
  buscando: boolean
}

export function useBusqueda(negocio: NegocioAlquiler, reservas: Reserva[]): Busqueda {
  const [rango, setRango] = useState<Rango>({ entrada: null, salida: null })
  const [huespedes, setHuespedes] = useState(() => Math.min(2, Math.max(1, ...negocio.propiedades.map(p => p.huespedes))))
  const resultado = (p: Propiedad) => resultadoDe(negocio, reservas, p, rango, huespedes)
  return { rango, setRango, huespedes, setHuespedes, resultado, lista: ordenadas(negocio.propiedades, resultado), buscando: !!rango.entrada && !!rango.salida }
}

/** El calendario de una o varias propiedades, con sus noches tomadas. */
export function CalendarioLibre({ negocio, reservas, propiedades, b }: { negocio: NegocioAlquiler; reservas: Reserva[]; propiedades: Propiedad[]; b: Busqueda }) {
  const { ultimoDia } = useSitio()
  const [mes, setMes] = useState<ISO>(b.rango.entrada ?? HOY)
  const cal = calendarioDe(negocio, reservas, propiedades)
  return (
    <CalendarioRango mes={mes} onMes={setMes} hoy={HOY} rango={b.rango} onRango={b.setRango} minMes={HOY} maxMes={ultimoDia ?? undefined}
      estadoDe={f => { const o = cal.ocupado(f); return { deshabilitado: f < HOY || (ultimoDia !== null && f > ultimoDia), ocupado: o, aria: o ? 'ocupado' : undefined } }}
      salidaMaxima={cal.salidaMaxima} />
  )
}

/** Entrada, salida y cuántos vienen. Con una sola propiedad lleva derecho a reservarla; con varias, muestra cuáles están libres. */
export function Buscador({ negocio, reservas, b, estilo = 'barra' }: { negocio: NegocioAlquiler; reservas: Reserva[]; b: Busqueda; estilo?: 'barra' | 'panel' | 'linea' }) {
  const router = useRouter()
  const { ruta } = useSitio()
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const primero = useRef<HTMLButtonElement>(null)
  const porNoche = negocio.propiedades.filter(p => !esMensual(p))
  const maximo = Math.max(1, ...negocio.propiedades.map(p => p.huespedes))

  useEffect(() => {
    if (!abierto) return
    const afuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAbierto(false); primero.current?.focus() } }
    document.addEventListener('mousedown', afuera)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('mousedown', afuera); document.removeEventListener('keydown', tecla) }
  }, [abierto])

  // En celular, la barra fija de reservar aparece recién cuando este buscador sale de la pantalla: juntos eran dos botones para lo mismo.
  useEffect(() => {
    const nodo = caja.current
    const raiz = nodo?.closest('.als')
    if (!nodo || !raiz || typeof IntersectionObserver === 'undefined') return
    const ver = new IntersectionObserver(([e]) => raiz.toggleAttribute('data-busca-a-la-vista', e.isIntersecting))
    ver.observe(nodo)
    return () => { ver.disconnect(); raiz.removeAttribute('data-busca-a-la-vista') }
  }, [])

  if (porNoche.length === 0) return null
  const una = negocio.propiedades.length === 1 ? negocio.propiedades[0] : null
  const deUna = una ? b.resultado(una) : null
  const buscar = () => {
    if (!b.buscando) { setAbierto(true); return }
    setAbierto(false)
    if (una) { if (deUna?.estado === 'libre') void router.push(hrefReserva(ruta, una, b)); else setAbierto(true); return }
    document.getElementById(ID_PROPIEDADES)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const fecha = (f: ISO | null) => (f ? fechaCorta(f) : 'Elegí el día')
  return (
    <div className="alp-busca" data-estilo={estilo} ref={caja}>
      <div className="alp-busca-campos">
        <button ref={primero} type="button" className="alp-busca-campo" aria-expanded={abierto} aria-haspopup="dialog" onClick={() => setAbierto(!abierto)}>
          <small>Entrada</small><span data-vacio={!b.rango.entrada || undefined}><Calendar size={16} aria-hidden /> {fecha(b.rango.entrada)}</span>
        </button>
        <button type="button" className="alp-busca-campo" aria-expanded={abierto} aria-haspopup="dialog" onClick={() => setAbierto(true)}>
          <small>Salida</small><span data-vacio={!b.rango.salida || undefined}><Calendar size={16} aria-hidden /> {fecha(b.rango.salida)}</span>
        </button>
        <label className="alp-busca-campo">
          <small>Huéspedes</small>
          <span><Users size={16} aria-hidden />
            <select value={b.huespedes} onChange={e => b.setHuespedes(Number(e.target.value))}>
              {Array.from({ length: maximo }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </span>
        </label>
        <button type="button" className="rv-btn rv-btn--primario alp-busca-ir" onClick={buscar}><Search size={17} aria-hidden /> {una && b.buscando ? 'Reservar' : 'Ver qué hay libre'}</button>
      </div>
      {deUna?.estado === 'libre' && <p className="alp-busca-dice" role="status"><Check size={15} aria-hidden /> Libre: {nochesTxt(deUna.noches)} por <b>{pesos(deUna.total)}</b></p>}
      {deUna?.estado === 'no' && <p className="alp-busca-dice" role="status">{deUna.motivo}</p>}
      {abierto && (
        <>
          <div className="alp-velo" aria-hidden onClick={() => setAbierto(false)} />
          <div className="alp-busca-cal" role="dialog" aria-label="Elegí las fechas">
            <div className="alp-busca-cal-cab"><b>{!b.rango.entrada ? 'Elegí la entrada' : !b.rango.salida ? 'Ahora, la salida' : 'Tus fechas'}</b><button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar"><X size={18} aria-hidden /></button></div>
            <CalendarioLibre negocio={negocio} reservas={reservas} propiedades={porNoche} b={b} />
            <div className="alp-busca-cal-pie">
              <button type="button" className="rv-btn" onClick={() => b.setRango({ entrada: null, salida: null })} disabled={!b.rango.entrada}>Borrar</button>
              <button type="button" className="rv-btn rv-btn--primario" onClick={buscar} disabled={!b.buscando || deUna?.estado === 'no'}>{una ? 'Reservar' : 'Ver qué hay libre'}</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const hrefReserva = (ruta: ReturnType<typeof useSitio>['ruta'], p: Propiedad, b: Busqueda) =>
  ruta('reserva', 'estadia', { propiedad: p.id, ...(b.rango.entrada && b.rango.salida ? { entrada: b.rango.entrada, salida: b.rango.salida, huespedes: String(b.huespedes) } : {}) })

// ─── Una propiedad ───────────────────────────────────────────────────────────

export const datosCortos = (p: Propiedad) => {
  const mes = esMensual(p)
  return [cuenta(p.huespedes, mes ? 'persona' : 'huésped', mes ? 'personas' : 'huéspedes'), cuenta(p.ambientes, 'ambiente', 'ambientes'), cuenta(p.camas, 'cama', 'camas')]
}

export function Precio({ p, r }: { p: Propiedad; r: Resultado }) {
  if (r.estado === 'libre') return <span className="alp-precio"><b>{pesos(r.total)}</b> por {nochesTxt(r.noches)}</span>
  if (r.estado === 'no') return <span className="alp-precio" data-no>{r.motivo}</span>
  return esMensual(p) && p.mensual
    ? <span className="alp-precio"><b>{pesos(p.mensual.precioMes)}</b> el mes, desde {mesesTxt(p.mensual.minMeses)}</span>
    : <span className="alp-precio">Desde <b>{pesos(p.tarifa.precioNoche)}</b> la noche</span>
}

/** A dónde lleva una propiedad: a reservarla con las fechas buscadas, o a su ficha. */
export function useHrefDe(b: Busqueda) {
  const { ruta } = useSitio()
  return (p: Propiedad) => (b.resultado(p).estado === 'libre' ? hrefReserva(ruta, p, b) : ruta('inicio', 'estadia', { propiedad: p.id }))
}

/** La foto de una propiedad; sin foto propia, un fondo con su nombre. */
export function Foto({ p, i = 0 }: { p: Propiedad; i?: number }) {
  const f = p.fotos[i] ?? p.fotos[0]
  return f ? <img src={f} alt="" loading="lazy" /> : <span className="alp-sinfoto" aria-hidden><BedDouble size={34} strokeWidth={1.3} /></span>
}

export function Tarjeta({ p, b, estilo = 'normal' }: { p: Propiedad; b: Busqueda; estilo?: 'normal' | 'sobre' }) {
  const r = b.resultado(p)
  const href = useHrefDe(b)(p)
  return (
    <Link href={href} className="alp-tj" data-estilo={estilo} data-no={r.estado === 'no' || undefined}>
      <div className="alp-tj-foto"><Foto p={p} />{r.estado === 'libre' && <span className="alp-tj-libre"><Check size={13} aria-hidden /> Libre</span>}</div>
      <div className="alp-tj-txt">
        <small>{[p.tipo, p.ciudad].filter(Boolean).join(' en ')}</small>
        <h3>{p.nombre}</h3>
        <p>{datosCortos(p).join(' · ')}</p>
        <Precio p={p} r={r} />
      </div>
    </Link>
  )
}

export function Fichas({ p }: { p: Propiedad }) {
  const d: [LucideIcon, string][] = [[Users, datosCortos(p)[0]], [DoorOpen, datosCortos(p)[1]], [BedDouble, datosCortos(p)[2]], [Bath, cuenta(p.banos, 'baño', 'baños')]]
  return <ul className="alp-fichas">{d.map(([Icon, t]) => <li key={t}><Icon size={17} strokeWidth={1.6} aria-hidden /> {t}</li>)}</ul>
}

// ─── Lo que tiene el lugar ───────────────────────────────────────────────────

const ICONOS: Record<string, LucideIcon> = {
  'Wi-Fi': Wifi, 'Aire acondicionado': AirVent, 'Calefacción': Thermometer, Pileta: Waves, Parrilla: Flame, 'Cocina equipada': CookingPot, Cocina: CookingPot,
  Estacionamiento: Car, 'Ropa blanca': Shirt, Ascensor: ArrowUpDown, Lavarropas: WashingMachine, TV: Tv, 'Mascotas permitidas': PawPrint, Amoblado: Sofa,
}

/** Lo que tiene alguna de las propiedades, de lo más común a lo menos. Con varias, dice si es en todas. */
export function Comodidades({ propiedades }: { propiedades: Propiedad[] }) {
  const veces = new Map<string, number>()
  for (const p of propiedades) for (const c of new Set(p.comodidades)) veces.set(c, (veces.get(c) ?? 0) + 1)
  const lista = [...veces].sort((a, b) => b[1] - a[1]).slice(0, 12)
  if (!lista.length) return null
  return (
    <ul className="alp-como">
      {lista.map(([c, n]) => { const Icon = ICONOS[c] ?? Check; return <li key={c}><Icon size={22} strokeWidth={1.5} aria-hidden /><span>{c}{propiedades.length > 1 && n < propiedades.length && <small>en {n} de {propiedades.length}</small>}</span></li> })}
    </ul>
  )
}

/** Todas las fotos del negocio, sin repetir: la de portada primero. */
export const fotosDe = (n: NegocioAlquiler) => [...new Set([n.fotoPortada, ...n.propiedades.flatMap(p => p.fotos)].filter(Boolean))]

/** Una tira de fotos que se recorre de costado y se abre en el visor. */
export function Tira({ fotos, etiqueta }: { fotos: string[]; etiqueta: string }) {
  const [abierta, setAbierta] = useState<number | null>(null)
  if (fotos.length < 2) return null
  return (
    <>
      <div className="alp-tira" role="group" aria-label={etiqueta}>
        {fotos.map((f, i) => <button key={f} type="button" onClick={() => setAbierta(i)} aria-label={`Ver foto ${i + 1} de ${fotos.length}`}><img src={f} alt="" loading="lazy" /></button>)}
      </div>
      <Visor fotos={fotos} abierta={abierta} onAbierta={setAbierta} />
    </>
  )
}

// ─── Fechas libres ───────────────────────────────────────────────────────────

/** El calendario abierto, con un selector si hay varias propiedades, y lo que sale. */
export function Disponibilidad({ negocio, reservas, b }: { negocio: NegocioAlquiler; reservas: Reserva[]; b: Busqueda }) {
  const { ruta } = useSitio()
  const porNoche = negocio.propiedades.filter(p => !esMensual(p))
  const [id, setId] = useState(porNoche[0]?.id)
  const p = porNoche.find(x => x.id === id) ?? porNoche[0]
  if (!p) return null
  const r = b.resultado(p)
  return (
    <div className="alp-dispo">
      {porNoche.length > 1 && (
        <div className="alp-pest" role="group" aria-label={`Elegí ${palabrasDe(negocio).genero === 'm' ? 'el' : 'la'} ${palabrasDe(negocio).unidad}`}>
          {porNoche.map(x => <button key={x.id} type="button" aria-pressed={x.id === p.id} onClick={() => { setId(x.id); b.setRango({ entrada: null, salida: null }) }}>{x.nombre}</button>)}
        </div>
      )}
      <CalendarioLibre key={p.id} negocio={negocio} reservas={reservas} propiedades={[p]} b={b} />
      <div className="alp-dispo-pie">
        <Precio p={p} r={r} />
        {r.estado === 'no'
          ? <button type="button" className="rv-btn rv-btn--primario" disabled>Reservar</button>
          : <Link className="rv-btn rv-btn--primario" href={hrefReserva(ruta, p, b)}>{r.estado === 'libre' ? 'Reservar estas fechas' : 'Reservar'} <ArrowRight size={16} aria-hidden /></Link>}
      </div>
    </div>
  )
}

// ─── Lo que conviene saber ───────────────────────────────────────────────────

/** Las preguntas de siempre, contestadas con lo que el negocio cargó. */
export function preguntasDe(n: NegocioAlquiler, real: boolean, confirmaElNegocio: boolean): { p: string; r: string }[] {
  const porNoche = n.propiedades.filter(p => !esMensual(p))
  const iguales = n.propiedades.every(p => p.checkIn === n.propiedades[0].checkIn && p.checkOut === n.propiedades[0].checkOut)
  const horas = (p: Propiedad) => `la entrada es desde las ${hhmm(p.checkIn)} y la salida hasta las ${hhmm(p.checkOut)}`
  const out = [{ p: '¿A qué hora se entra y se sale?', r: iguales ? `${capital(horas(n.propiedades[0]))}.` : `${n.propiedades.map(p => `En ${p.nombre}, ${horas(p)}`).join('. ')}.` }]
  if (n.senaPct) {
    const como = n.pagos.mpConectado ? `Con una seña del ${n.senaPct}% por Mercado Pago${real && confirmaElNegocio ? ', que confirma la reserva' : ''}` : `Con una seña del ${n.senaPct}%, que se coordina con ${n.nombre}`
    out.push({ p: '¿Cómo se paga?', r: `${como}. El resto, en el lugar.` })
  } else out.push({ p: '¿Cómo se paga?', r: 'Sin seña: se paga en el lugar.' })
  out.push({ p: '¿Y si tengo que cancelar?', r: politicaCancelacion(n) })
  if (porNoche.length) {
    const minimos = [...new Set(porNoche.map(p => p.tarifa.minNoches))]
    out.push({ p: '¿Cuántas noches hay que quedarse?', r: minimos.length === 1 ? (minimos[0] === 1 ? 'Podés venir una sola noche.' : `El mínimo es de ${minimos[0]} noches.`) : `${porNoche.map(p => `${p.nombre}: ${nochesTxt(p.tarifa.minNoches)} como mínimo`).join('. ')}.` })
  }
  const conMascotas = n.propiedades.filter(p => p.comodidades.includes('Mascotas permitidas'))
  if (conMascotas.length) out.push({ p: '¿Puedo ir con mi mascota?', r: conMascotas.length === n.propiedades.length ? 'Sí, se aceptan mascotas.' : `Sí, en ${conMascotas.map(p => p.nombre).join(' y ')}.` })
  return out
}

export function Preguntas({ negocio }: { negocio: NegocioAlquiler }) {
  const { real, confirmaElNegocio } = useSitio()
  return <div className="alp-preg">{preguntasDe(negocio, real, confirmaElNegocio).map(x => <details key={x.p}><summary>{x.p}</summary><p>{x.r}</p></details>)}</div>
}

export function Donde({ negocio }: { negocio: NegocioAlquiler }) {
  const donde = [negocio.direccion, negocio.ciudad].filter(Boolean).join(', ')
  const wa = linkWhatsApp(negocio.telefono, `Hola, te escribo desde la página de ${negocio.nombre}.`)
  return (
    <div className="alp-donde">
      <Mapa latLng={negocio.latLng} titulo={negocio.nombre} />
      <div className="alp-donde-pie">
        {donde && <a href={`https://www.google.com/maps/search/?api=1&query=${negocio.latLng.join('%2C')}`} target="_blank" rel="noopener noreferrer"><MapPin size={17} aria-hidden /> {donde}</a>}
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} aria-hidden /> Escribir por WhatsApp</a>}
      </div>
    </div>
  )
}

export function Seccion({ id, titulo, bajada, children, clase, ref }: { id: string; titulo: string; bajada?: string; children?: ReactNode; clase?: string; ref?: RefObject<HTMLElement | null> }) {
  return (
    <section id={id} ref={ref} className={`alp-sec${clase ? ` ${clase}` : ''}`} aria-labelledby={`${id}-t`}>
      <div className="alp-sec-cab"><h2 id={`${id}-t`}>{titulo}</h2>{bajada && <p>{bajada}</p>}</div>
      {children}
    </section>
  )
}
