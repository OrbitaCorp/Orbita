// Opción 2 · «La cuadra». Seis locales, uno al lado del otro, con la persiana baja y un cartel pegado con lo que todo dueño
// escribió alguna vez («Precio por privado»). Al scrollear se levanta la persiana y la vidriera es el video de ese negocio
// andando. El cartel de la puerta dice la verdad: «Abierto» si se puede crear hoy, «Abre pronto» si todavía no.
//
// En la computadora se camina la cuadra de costado; en el celular los locales vienen de a uno. Con menos movimiento pedido,
// las persianas están arriba y no hay caminata. El cielo de arriba es la escena de siempre, con la temática que haya.
// Con ?soy=gimnasio, ese local va primero: un anuncio para gimnasios cae justo en su puerta.
import { useRef, useState, type CSSProperties, type FocusEvent, type MouseEvent } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { CalendarClock, Car, Dumbbell, KeyRound, ScanBarcode, ShoppingBag, type LucideIcon } from 'lucide-react'
import { DIAS_GRATIS } from '@/modules/landing/components/v2/whatsappOrbita'
import { DosCaras } from './Clip'
import { NEGOCIOS, type FormatoClip, type IdNegocio } from './datos'
import { Arranque, CSS_OPCIONES, Empezar, Precios, Preguntas, WhatsappDesdePrecios, useAbiertos } from './piezas'
import { Saludo } from './Saludo'
import { entre, useAlScrollear } from './usePaso'
import { useAncho } from './useAncho'

interface Local {
    id: IdNegocio; altura: number; Icono: LucideIcon; fuente: string
    /** El papel pegado en la persiana, con la letra del dueño. */
    papel: string
    titulo: string; texto: string
    /** Cuánto sube el edificio, para que la cuadra no sea una regla. */
    alto: number
    /** El tamaño del letrero en el celular: los nombres largos van más chicos. */
    cuerpo?: string
}
const LOCALES: Local[] = [
    { id: 'tienda', altura: 402, Icono: ShoppingBag, fuente: '"Abril Fatface", Georgia, serif', papel: 'Precio por privado', titulo: 'El precio está en la vidriera.', texto: 'Tu cliente ve los talles, los colores y cuánto sale. Vos mandás el enlace una vez y no escribís el precio nunca más.', alto: 6 },
    { id: 'pos', altura: 416, Icono: ScanBarcode, fuente: '"Bungee", Impact, sans-serif', papel: 'No hay sistema. Disculpen las molestias', titulo: 'Se cortó internet. Seguís vendiendo.', texto: 'La caja anota la venta igual y la sube cuando vuelve la conexión. Te dice el vuelto, lleva el fiado y al cerrar sabés si falta plata.', alto: 0 },
    { id: 'turnos', altura: 428, Icono: CalendarClock, fuente: '"Lobster", cursive', papel: 'Estoy cortando, no puedo atender el teléfono', titulo: 'Reservan mientras cortás.', texto: 'Eligen qué se hacen, con quién y a qué hora, aunque estés con la tijera en la mano o durmiendo.', alto: 11 },
    { id: 'traslados', altura: 440, Icono: Car, fuente: '"Yellowtail", cursive', papel: 'Estoy manejando. Te contesto cuando llegue', titulo: 'Ven el precio antes de escribirte.', texto: 'Cada destino con su foto, cuánto sale y tu WhatsApp. Y con el plan Avanzado, Orbi contesta por vos mientras manejás.', alto: 3 },
    { id: 'gimnasio', altura: 456, Icono: Dumbbell, fuente: '"Anton", Impact, sans-serif', papel: '¿Quién debe la cuota? Hay que mirar la planilla', titulo: 'Sabés quién debe la cuota.', texto: 'A quién se le venció, a quién se le vence esta semana y cuántos lugares quedan en cada clase.', alto: 9 },
    { id: 'alquileres', altura: 470, Icono: KeyRound, fuente: '"Graduate", Rockwell, serif', papel: '¿Hay cancha a las 9? Esperá que busco el cuaderno', titulo: 'Sabés qué cancha está libre.', texto: 'Quién llega, qué hora te queda y quién te debe. Sirve igual para una cabaña por noche o un salón por evento.', alto: 4, cuerpo: '6.6vw' },
]
// Solo las letras de los letreros: cada familia pesa unos pocos KB.
const letras = (xs: string[]) => encodeURIComponent([...new Set(xs.join(''))].join(''))
const FUENTES = `https://fonts.googleapis.com/css2?family=Abril+Fatface&family=Bungee&family=Lobster&family=Yellowtail&family=Anton&family=Graduate&text=${letras([...LOCALES.map(l => NEGOCIOS[l.id].muestra), 'Cuánto sale'])}&display=swap`
const MANUSCRITA = `https://fonts.googleapis.com/css2?family=Caveat+Brush&text=${letras([...LOCALES.map(l => l.papel), 'Preguntas'])}&display=swap`

const estiloDe = (l: Local) => {
    const { pared, letrero, letra } = NEGOCIOS[l.id].color
    return { '--pared': pared, '--letrero': letrero, '--letra': letra, '--fuente': l.fuente, '--alto': `${l.alto}vh`, '--cuerpo': l.cuerpo ?? '8vw' } as CSSProperties
}

/** La cuadra en chico: para elegir, arriba, y otra vez al final con todas las persianas levantadas. */
function Frentes({ locales, abierto, alElegir, arriba = false }: { locales: Local[]; abierto: (id: IdNegocio) => boolean; alElegir: (e: MouseEvent, id: IdNegocio) => void; arriba?: boolean }) {
    return (
        <nav className="lc-frentes" data-arriba={arriba} aria-label={arriba ? 'Volver a un negocio de la cuadra' : 'Los negocios de la cuadra'}>
            {locales.map((l, i) => (
                <a key={l.id} href={`#${l.id}`} onClick={e => alElegir(e, l.id)} style={{ ...estiloDe(l), '--turno': i } as CSSProperties}>
                    <span className="lc-mini-letrero">{NEGOCIOS[l.id].comun}</span>
                    <span className="lc-mini-vidriera"><l.Icono size={34} strokeWidth={1.8} aria-hidden /><i /></span>
                    <span className="lc-mini-estado" data-abre={abierto(l.id)}>{abierto(l.id) ? 'Abierto' : 'Abre pronto'}</span>
                </a>
            ))}
        </nav>
    )
}

export function Cuadra() {
    const { abierto } = useAbiertos()
    const { soy } = useRouter().query
    const locales = [...LOCALES].sort((a, b) => Number(b.id === soy) - Number(a.id === soy))
    const calle = useRef<HTMLDivElement>(null)
    const fila = useRef<HTMLDivElement>(null)
    const formato: FormatoClip = useAncho('(min-width: 1000px)') ? 'compu' : 'celu'
    // Qué vidrieras se ven (persiana más arriba que la mitad): las demás no gastan video ni reciben el foco.
    const [visibles, setVisibles] = useState<string>('')

    useAlScrollear(() => {
        if (!calle.current || !fila.current) return
        const { innerWidth: vw, innerHeight: vh } = window
        const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const deCostado = vw >= 1000 && !quieto
        const recorrido = fila.current.scrollWidth - vw
        const techo = calle.current.getBoundingClientRect().top
        if (deCostado) {
            const alto = `${Math.round(recorrido + vh)}px`
            if (calle.current.style.height !== alto) calle.current.style.height = alto
            fila.current.style.transform = `translate3d(${-entre(-techo, 0, recorrido)}px, 0, 0)`
        } else if (calle.current.style.height) { calle.current.style.height = ''; fila.current.style.transform = '' }
        const ve: string[] = []
        for (const local of fila.current.children) {
            if (!(local instanceof HTMLElement)) continue
            const r = local.getBoundingClientRect()
            // De costado: el que sigue espera cerrado, con su papel a la vista, y sube cuando le toca. El primero sube al llegar a la
            // calle. En el celular, mientras está clavado.
            const p = quieto ? 1 : deCostado ? Math.min(entre((vw * 0.62 - r.left) / (vw * 0.42)), entre((vh * 0.42 - techo) / (vh * 0.42))) : entre((vh * 0.24 - r.top) / (vh * 0.5))
            local.style.setProperty('--p', p.toFixed(3))
            if (p > 0.5) ve.push(local.id)
        }
        if (ve.join() !== visibles) setVisibles(ve.join())
    })

    // De costado no hay un ancla donde caer: se calcula cuánto hay que bajar para tener el local enfrente.
    const lugarDe = (local: HTMLElement) => {
        if (!calle.current?.style.height) return local.getBoundingClientRect().top + window.scrollY + window.innerHeight * 0.3
        return calle.current.getBoundingClientRect().top + window.scrollY + local.offsetLeft
    }
    const irA = (e: MouseEvent, id: IdNegocio) => {
        const local = document.getElementById(id)
        if (!local) return
        e.preventDefault()
        window.scrollTo({ top: lugarDe(local) })
        local.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    }
    // Con el teclado se puede llegar a un local que está fuera de la vista: se camina hasta ahí.
    const alEnfocar = (e: FocusEvent<HTMLElement>) => {
        if (!calle.current?.style.height || !e.target.matches(':focus-visible')) return
        const r = e.target.getBoundingClientRect()
        if (r.left < 0 || r.right > window.innerWidth) window.scrollTo({ top: lugarDe(e.currentTarget), behavior: 'instant' })
    }

    return (
        <div className="lo lc">
            <Head><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href={FUENTES} /><link rel="stylesheet" href={MANUSCRITA} /></Head>
            <style>{CSS_OPCIONES + CSS}</style>
            <header className="lc-hero">
                <div className="lc-frase">
                    <Saludo />
                    <h1>Levantá la persiana desde el celular.</h1>
                    <p>Órbita es el sistema para vender, dar turnos, alquilar y cobrar. Tocá el local que se parece al tuyo y mirá cómo funciona.</p>
                    <Arranque />
                </div>
                <Frentes locales={locales} abierto={abierto} alElegir={irA} />
            </header>

            <div ref={calle} id="negocios" className="lc-calle">
                <div className="lc-ventana">
                    <div ref={fila} className="lc-fila">
                        {locales.map((l, i) => {
                            const n = NEGOCIOS[l.id], abre = abierto(l.id), seVe = visibles.split(',').includes(l.id)
                            return (
                                <section key={l.id} id={l.id} className="lc-local" data-claro={n.color.claro} style={estiloDe(l)} aria-labelledby={`lc-${l.id}`} onFocus={alEnfocar}>
                                    <div className="lc-frente">
                                        <div className="lc-letrero" aria-hidden="true"><span>{n.muestra}</span></div>
                                        <div className="lc-planta">
                                            <div className="lc-vidriera">
                                                <div inert={!seVe}><DosCaras clips={n.clips} formato={formato} nombre={n.nombre} prioridad={i === 0} activo={seVe} /></div>
                                                <div className="lc-persiana"><p className="lc-papel">{l.papel}</p></div>
                                            </div>
                                            <div className="lc-puerta" aria-hidden="true">
                                                <span className="lc-numero">{l.altura}</span>
                                                <span className="lc-cartel" data-abre={abre}>{abre ? 'Abierto' : <>Abre<br />pronto</>}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="lc-medianera">
                                        <h2 id={`lc-${l.id}`} tabIndex={-1}><span className="lc-rubro">{n.comun} </span>{l.titulo}</h2>
                                        <p className="lc-bajada">{l.texto}</p>
                                        <ul>{n.trae.slice(0, 2).map(x => <li key={x.titulo}><b>{x.titulo}.</b> {x.texto}</li>)}</ul>
                                        <Empezar n={n} abierto={abre} claro={n.color.claro} />
                                    </div>
                                </section>
                            )
                        })}
                    </div>
                    <div className="lc-vereda" aria-hidden="true" />
                </div>
            </div>

            <Precios className="lc-pared" />
            <Preguntas className="lc-papeles" />
            <section className="lc-fin">
                <h2>Ahora levantá la tuya.</h2>
                <p>Tu tienda o tu página de traslados se crea hoy: {DIAS_GRATIS} días gratis, sin tarjeta.</p>
                <Arranque />
                <Frentes locales={locales} abierto={abierto} alElegir={irA} arriba />
            </section>
            <WhatsappDesdePrecios />
        </div>
    )
}

const PERSIANA = 'repeating-linear-gradient(#aab6c9 0 13px, #8492aa 13px 16px)'
const CSS = `
.lc-hero { min-height: 100svh; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 1fr auto; padding-top: 84px; }
.lc-frase { align-self: center; display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; justify-items: start; padding: 16px var(--lo-margen) 30px; }
.lc-hero h1 { font-size: clamp(46px, 13.4vw, 60px); color: var(--oc-text); max-width: 14ch; }
.lc-frase > p { max-width: 44ch; font-size: clamp(18px, 1.6vw, 22px); line-height: 1.4; color: var(--oc-text); }
html.light :is(.lc-hero, .lc-fin) .lo-boton { background: #0b1230; color: #fff; }
.lc-frentes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: end; border-bottom: 14px solid #5b667d; }
.lc-frentes a { display: grid; align-content: end; gap: 6px; height: 100%; padding: 8px 8px 0; background: var(--pared); text-decoration: none; }
.lc-mini-letrero { display: grid; place-items: center; min-height: 40px; padding: 4px 6px; background: var(--letrero); color: var(--letra); font-size: 14px; font-weight: 750; line-height: 1.1; text-align: center; }
.lc-mini-vidriera { position: relative; display: grid; place-items: center; height: clamp(54px, 8vh, 150px); overflow: hidden; background: #0b1230; color: #ffe9a8; }
.lc-mini-vidriera i { position: absolute; inset: 0; background: ${PERSIANA}; transform: translateY(-86%); animation: lcSube 700ms cubic-bezier(.5,0,.2,1) calc(500ms + var(--turno) * 130ms) backwards; transition: transform 320ms cubic-bezier(.16,1,.3,1); }
@keyframes lcSube { from { transform: none; } }
.lc-frentes[data-arriba=true] i { animation: none; transform: translateY(-100%); }
.lc-frentes a:hover i { transform: translateY(-100%); }
.lc-mini-estado { justify-self: center; padding: 3px 8px; margin-bottom: 7px; border-radius: 4px; background: #fff; color: #a3122b; font-size: 13px; font-weight: 800; }
.lc-mini-estado[data-abre=true] { background: #0c6b3a; color: #fff; }
@media (min-width: 640px) { .lc-hero h1 { font-size: clamp(70px, 8.8vw, 146px); } }
@media (min-width: 1000px) {
  .lc-frentes { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  .lc-frentes a { padding: 14px 16px 0; height: auto; }
  .lc-frentes a::before { content: ''; height: calc(var(--alto) * .7); }
  .lc-mini-letrero { min-height: 48px; font-size: 17px; }
}

/* Un local. --p es cuánto subió la persiana (0 baja, 1 arriba); sin script queda arriba. */
.lc-local { --p: 1; --tinta: #0b1230; background: var(--pared); color: var(--tinta); }
.lc-local[data-claro=true] { --tinta: #fff; }
.lc-letrero { display: grid; place-items: center; min-height: 66px; padding: 6px 14px; background: var(--letrero); color: var(--letra); font-family: var(--fuente); font-size: min(var(--cuerpo), 40px); line-height: 1.05; text-align: center; white-space: nowrap; overflow: hidden; }
.lc-planta { display: grid; grid-template-columns: auto minmax(74px, 1fr); gap: 8px; align-items: stretch; }
.lc-vidriera { position: relative; overflow: hidden; background: #0b1230; border: 6px solid #0b1230; border-bottom-width: 10px; }
.lc-vidriera .lo-caras { gap: 0; }
.lc-vidriera .lo-pila { border: 0; border-radius: 0; }
.lc-vidriera .lo-solapas { height: 52px; border-radius: 0; background: #0b1230; }
.lc-persiana { position: absolute; inset: -6px; display: grid; place-items: center; background: ${PERSIANA}; border-bottom: 12px solid #5b667d; transform: translate3d(0, calc(var(--p) * -104%), 0); will-change: transform; }
.lc-papel { width: min(80%, 300px); padding: 26px 20px; background: #fff; color: #1b2a6b; font-family: "Caveat Brush", "Segoe Print", cursive; font-size: 32px; line-height: 1.05; text-align: center; transform: rotate(-2.2deg); }
.lc-puerta { display: grid; grid-template-rows: auto auto 1fr; justify-items: center; gap: 16px; padding: 14px 4px; background: color-mix(in srgb, var(--pared) 72%, #0b1230); }
.lc-numero { padding: 3px 8px; background: #12328a; color: #fff; font-size: 16px; font-weight: 750; border-radius: 4px; }
.lc-cartel { display: grid; place-items: center; width: 64px; min-height: 60px; background: #fff; color: #a3122b; font-size: 14px; font-weight: 800; line-height: 1.1; text-align: center; border-radius: 4px; }
.lc-cartel[data-abre=true] { background: #0c6b3a; color: #fff; }
.lc-medianera { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; align-content: start; justify-items: start; }
.lc-medianera h2 { font-size: clamp(36px, 3.3vw, 56px); outline: none; box-shadow: none; }
.lc-rubro { display: block; font-size: 19px; font-weight: 750; letter-spacing: -0.01em; line-height: 1.2; margin-bottom: 10px; }
.lc-bajada { font-size: clamp(18px, 1.4vw, 20px); line-height: 1.45; max-width: 40ch; }
.lc-medianera ul { display: grid; gap: 10px; font-size: 17px; line-height: 1.42; max-width: 44ch; }

@media (max-width: 999px) {
  .lc-local { padding-bottom: 60px; }
  .lc-frente { position: sticky; top: 68px; padding: 10px 10px 0; }
  /* La vidriera toma el alto que haya y saca su ancho de ahí, así el video entra entero también en un teléfono bajo. */
  .lc-vidriera { width: min(calc(100vw - 20px - 82px), calc((100svh - 68px - 10px - 66px - 16px - 52px - 14px) / 2 + 12px)); }
  .lc-medianera { position: relative; padding: 44px 20px 0; margin-top: 88svh; background: var(--pared); }
  .lc-vereda { display: none; }
}
@media (min-width: 1000px) {
  .lc-ventana { position: sticky; top: 0; height: 100vh; overflow: hidden; overflow: clip; }
  .lc-fila { display: flex; align-items: flex-end; height: calc(100vh - 54px); width: max-content; will-change: transform; }
  .lc-local { display: grid; grid-template-columns: auto minmax(0, 370px); gap: 44px; align-items: end; width: max-content; height: calc(100vh - 54px - 78px - 11vh + var(--alto)); padding: 0 56px 0 36px; }
  .lc-frente { display: grid; gap: 12px; }
  .lc-letrero { min-height: 78px; font-size: 42px; }
  .lc-planta { grid-template-columns: auto 104px; gap: 12px; }
  .lc-vidriera { width: min(54vw, calc((100vh - 54px - 78px - 11vh - 78px - 12px - 24px - 52px - 16px) * 1.6 + 12px)); }
  .lc-papel { width: 330px; font-size: 40px; padding: 32px 24px; }
  .lc-medianera { align-self: center; gap: 18px; }
  .lc-medianera ul { display: none; }
  .lc-cartel { width: 84px; min-height: 70px; font-size: 16px; }
  .lc-vereda { height: 54px; background: #5b667d; }
}
@media (min-width: 1000px) and (prefers-reduced-motion: reduce) {
  .lc-ventana { position: static; height: auto; } .lc-fila { display: block; width: auto; height: auto; } .lc-local { width: auto; height: auto; padding-block: 60px; justify-content: center; } .lc-vereda { display: none; }
}
@media (max-width: 999px) and (prefers-reduced-motion: reduce) { .lc-frente { position: static; } .lc-medianera { margin-top: 0; } }
@media (prefers-reduced-motion: reduce) { .lc-persiana { position: static; transform: none; background: none; border: 0; } .lc-vidriera .lc-papel { margin: 14px auto; } }

/* La cuadra sigue: los precios, pintados en una pared; las preguntas, papeles pegados en una persiana. */
.lc-pared { background: #ffcb3d; color: #0b1230; }
.lc-pared h2 { padding: .16em .3em .2em; background: #d7263d; color: #fff; font-family: "Bungee", Impact, sans-serif; font-weight: 400; letter-spacing: -0.02em; font-size: clamp(34px, 6vw, 88px); }
.lc-papeles { background: ${PERSIANA}; }
.lc-papeles h2 { justify-self: start; padding: .28em .4em .32em; background: #fff; color: #1b2a6b; font-family: "Caveat Brush", "Segoe Print", cursive; font-weight: 400; letter-spacing: 0; transform: rotate(-2.4deg); }
.lc-papeles details, .lc-papeles .lo-otra { border-radius: 2px; background: #fff; color: #0b1230; }
.lc-papeles summary { border-radius: 2px; }
.lc-papeles .lo-otra { padding: 16px 22px; }
.lc-fin { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; justify-items: start; padding-top: clamp(80px, 10vw, 160px); }
.lc-fin > :is(h2, p, .lo-arranque) { margin-inline: var(--lo-margen); }
.lc-fin h2 { font-size: clamp(48px, 9vw, 140px); color: var(--oc-text); }
.lc-fin p { font-size: clamp(18px, 1.6vw, 22px); line-height: 1.45; color: var(--oc-text); max-width: 42ch; }
.lc-fin .lc-frentes { width: 100%; margin-top: 40px; }
`
