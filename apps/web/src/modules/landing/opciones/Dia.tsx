// Opción 1 · «Un día». La portada es un día entero: arranca antes del amanecer, el cielo cambia con el scroll y a cada hora hay
// un negocio trabajando. Las horas no son decorado: son las que se ven en los videos (la clase de las 7 completa, la caja
// abierta a las 8:05, la barbería a las 10:40, Juan que llega a la cancha a las 17). Los precios se leen de noche y el cierre
// vuelve a amanecer.
//
// El cielo es el fondo de cada tramo, liso, y solo cambia en el hueco entre dos: ahí no hay texto, así que el contraste nunca
// depende del scroll. El sol sale detrás de cada hora, nunca detrás de un renglón; en la barra de arriba, el satélite del logo
// marca por dónde va el día.
import { useRef, type CSSProperties } from 'react'
import { BotonPausa, Clip, DosCaras, useReproduccion } from './Clip'
import { NEGOCIOS, type IdNegocio } from './datos'
import { Arranque, CSS_OPCIONES, Empezar, Estado, Precios, Preguntas, WhatsappDesdePrecios, useAbiertos } from './piezas'
import { Saludo } from './Saludo'
import { entre, useAlScrollear } from './usePaso'

interface Tramo {
    id: IdNegocio; hora: string; cielo: string; noche?: boolean; titulo: string; texto: string
    /** Dónde está el sol a esa hora, en % del alto de la hora. Negativo: más arriba. */
    sol: number
    /** El color por el que pasa el cielo hasta la hora que sigue. */
    via?: string
}
const TRAMOS: Tramo[] = [
    { id: 'gimnasio', hora: '07:00', sol: 62, cielo: '#ffb488', titulo: 'La clase de las 7 ya se llenó.', texto: 'Y no contestaste ni un mensaje. Cada alumno reservó su lugar desde el celular; el que quedó afuera se anotó en la lista de espera.' },
    { id: 'pos', hora: '08:05', sol: 22, cielo: '#ffd88a', titulo: 'La cola llega a la puerta.', texto: 'Una gaseosa, dos alfajores, unas papas. Paga con veinte mil y la pantalla te dice cuánto darle de vuelto. Si se corta internet, seguís vendiendo.' },
    { id: 'turnos', hora: '10:40', sol: -18, cielo: '#c4e6ff', titulo: 'Vibra el teléfono y estás cortando.', texto: 'Dejalo. El que quiere turno lo saca solo: elige qué se hace, con quién y a qué hora.' },
    { id: 'traslados', hora: '14:00', sol: -34, cielo: '#86c9ff', titulo: '«¿Cuánto sale hasta el hotel?»', texto: 'Mandás el link. Ahí están la foto, el precio, cuánto se tarda y tu WhatsApp para cerrar el viaje.' },
    { id: 'alquileres', hora: '16:50', sol: 10, cielo: '#ffc04a', via: '#ef7f77, #7a4a8c', titulo: 'Llega Juan. ¿A\u00a0qué\u00a0cancha?', texto: 'Juega a las 5 en la cancha 1. La 2 está libre y ya sabés quién te debe: es lo primero que leés al abrir el panel.' },
    { id: 'tienda', hora: '22:30', sol: -10, cielo: '#14205a', noche: true, titulo: 'Estás cenando y eligen un talle.', texto: 'Vio el pantalón, eligió el 38 y lo sumó al carrito. No te preguntó el precio por privado: estaba en la página.' },
]

function EnCompu({ id }: { id: IdNegocio }) {
    const r = useReproduccion()
    const n = NEGOCIOS[id]
    return (
        <div className="ld-compu">
            <div className="lo-pant"><Clip clip={n.clips[1]} formato="compu" r={r} /></div>
            <div className="lo-tel"><Clip clip={n.clips[0]} formato="celu" r={r} /></div>
            <div className="ld-control"><BotonPausa r={r} de={n.nombre} /></div>
        </div>
    )
}

export function Dia() {
    const { abierto } = useAbiertos()
    const dia = useRef<HTMLDivElement>(null)
    const antes = useRef(-1)
    const punto = useRef<HTMLElement>(null)
    const hora = useRef<HTMLElement>(null)
    const quien = useRef<HTMLSpanElement>(null)

    useAlScrollear(() => {
        if (!dia.current) return
        const vh = window.innerHeight
        const nodos = [...dia.current.querySelectorAll<HTMLElement>('.ld-tramo')]
        const tramos = nodos.map(x => x.getBoundingClientRect())
        const linea = vh * 0.5
        const fuera = String(tramos[0].top > vh * 0.6 || tramos[tramos.length - 1].bottom < vh * 0.5)
        if (dia.current.dataset.fuera !== fuera) dia.current.dataset.fuera = fuera
        // El sol sale (o se pone, a la tarde) detrás de su hora mientras esa hora cruza la pantalla.
        nodos.forEach((x, k) => {
            const { top } = tramos[k]
            if (top > vh || top < -vh * 0.6) return
            const sube = TRAMOS[k].id !== 'alquileres'
            x.style.setProperty('--viaje', `${((top / vh) * (sube ? 125 : -110)).toFixed(1)}%`)
        })
        const i = Math.max(0, tramos.findLastIndex(r => r.top <= linea))
        const dentro = entre((linea - tramos[i].top) / tramos[i].height)
        if (antes.current !== i) {
            antes.current = i
            if (hora.current) hora.current.textContent = TRAMOS[i].hora
            if (quien.current) quien.current.textContent = NEGOCIOS[TRAMOS[i].id].comun
        }
        if (punto.current) punto.current.style.transform = `translate3d(${((i + dentro) / TRAMOS.length * 100).toFixed(2)}%, 0, 0)`
    })

    return (
        <div className="lo ld">
            <style>{CSS_OPCIONES + CSS}</style>
            <header className="ld-hero">
                <Saludo />
                <h1><span>Abrís a las 7.</span> <span>Cerrás cuando podés.</span></h1>
                <p>Órbita es el sistema para vender, dar turnos, alquilar y cobrar desde el celular. Mirá seis negocios, de la mañana a la noche.</p>
                <Arranque />
                <nav className="ld-horas" aria-label="Elegí tu negocio">
                    <ul>{TRAMOS.map(x => <li key={x.id}><a href={`#${x.id}`}><b>{NEGOCIOS[x.id].comun}</b><span>{x.hora}</span><Estado abierto={abierto(x.id)} /></a></li>)}</ul>
                </nav>
            </header>

            <div ref={dia} id="negocios" className="ld-dia">
                <div className="ld-barra" aria-hidden="true">
                    <div><b ref={hora}>07:00</b><span ref={quien}>Gimnasio</span><i><em ref={punto} /></i></div>
                </div>
                <div className="ld-amanece" aria-hidden="true" />
                {TRAMOS.map((t, i) => {
                    const n = NEGOCIOS[t.id]
                    return (
                        <section key={t.id} id={t.id} className="ld-tramo" data-noche={t.noche} data-lado={i % 2 ? 'der' : 'izq'} style={{ '--cielo': t.cielo, '--sigue': TRAMOS[i + 1]?.cielo ?? t.cielo, '--via': t.via ?? t.cielo, '--sol': `${t.sol}%` } as CSSProperties}>
                            <div className="ld-cuerpo">
                                <p className="ld-hora" aria-hidden="true"><i /><span>{t.hora}</span></p>
                                <div className="ld-texto">
                                    <h2><span className="sr-only">{t.hora}, {n.comun.toLowerCase()}: </span>{t.titulo}</h2>
                                    <p className="ld-bajada">{t.texto}</p>
                                </div>
                                <div className="ld-celu"><DosCaras clips={n.clips} formato="celu" nombre={n.nombre} /></div>
                                <EnCompu id={t.id} />
                                <div className="ld-mas">
                                    <ul>{n.trae.slice(0, 2).map(x => <li key={x.titulo}><b>{x.titulo}.</b> {x.texto}</li>)}</ul>
                                    <Empezar n={n} abierto={abierto(t.id)} claro={t.noche} />
                                </div>
                            </div>
                            {!t.noche && <div className="ld-paso" aria-hidden="true" />}
                        </section>
                    )
                })}
            </div>

            <div className="ld-noche">
                <Precios className="noche" />
                <Preguntas />
                <div className="ld-aclara" aria-hidden="true" />
            </div>
            <section className="ld-fin">
                <p className="ld-hora" aria-hidden="true"><i /><span>07:00</span></p>
                <h2>Mañana abrís de nuevo.</h2>
                <p>Empezá hoy tu tienda o tu página de traslados, entre cliente y cliente.</p>
                <Arranque claro={false} />
            </section>
            <WhatsappDesdePrecios />
        </div>
    )
}

const CSS = `
/* El pie sigue en la mañana. */
.oc-page > footer { background: #ffb488; --oc-panel: transparent; --oc-card-bd: transparent; --oc-text: #0b1230; --oc-text-2: #0b1230; --oc-text-3: #0b1230; --oc-text-4: #0b1230; --oc-title-2: #0b1230; --oc-accent: #0b1230; }
.ld-hero { min-height: 100svh; display: grid; grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: start; gap: 24px; padding: 104px var(--lo-margen) 44px; max-width: 1560px; margin: 0 auto; }
.ld-hero h1 { font-size: clamp(44px, 8.6vw, 140px); color: var(--oc-text); }
.ld-hero h1 span { display: block; }
.ld-hero > p { max-width: 44ch; font-size: clamp(18px, 1.6vw, 22px); line-height: 1.45; color: var(--oc-text); }
html.light .ld-hero .lo-boton { background: #0b1230; color: #fff; }
.ld-horas { width: 100%; margin-top: 8px; }
.ld-horas ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.ld-horas a { display: grid; gap: 3px; height: 100%; align-content: start; padding: 13px 16px; border-radius: 16px; text-decoration: none; color: #fff; background: #1b2860; transition: background-color 180ms ease, transform 180ms ease; }
.ld-horas a:hover { background: #2c3f92; transform: translateY(-2px); }
.ld-horas a b { font-size: 17px; line-height: 1.15; letter-spacing: -0.01em; }
.ld-horas a > span:nth-child(2) { font-size: 15px; font-variant-numeric: tabular-nums; }
@media (min-width: 760px) { .ld-horas ul { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (min-width: 1100px) { .ld-horas ul { grid-template-columns: repeat(6, minmax(0, 1fr)); } }

/* La hora de ahora y el satélite que recorre el día: pegada al menú, una sola barra. */
.ld-dia { position: relative; }
.ld-barra { position: sticky; top: 67px; height: 0; z-index: 5; }
.ld-barra > div { display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 var(--lo-margen); background: #0b1230; color: #fff; font-size: 15px; white-space: nowrap; transition: opacity 200ms ease; }
.ld-dia[data-fuera=true] .ld-barra > div { opacity: 0; }
.ld-barra b { font-size: 17px; font-variant-numeric: tabular-nums; }
.ld-barra i { position: relative; flex: 1; height: 12px; margin-left: 10px; }
.ld-barra i::before { content: ''; position: absolute; inset: 5px 0; border-radius: 1px; background: #3d4d9c; }
.ld-barra em { position: absolute; inset: 0; will-change: transform; }
.ld-barra em::before { content: ''; position: absolute; left: 0; top: 0; width: 12px; height: 12px; border-radius: 50%; background: #ffd88a; }

.ld-tramo { background: var(--cielo); color: var(--lo-tinta); scroll-margin-top: 60px; }
.ld-tramo[data-noche=true] { color: #fff; }
.ld-amanece { height: 44vh; background: linear-gradient(var(--oc-bg), #4a3a78 34%, #d8748c 68%, #ffb488); }
html.light .ld-amanece { background: linear-gradient(var(--oc-bg), #ffb488); }
.ld-paso { height: 14vh; background: linear-gradient(var(--cielo), var(--via), var(--sigue)); }
#alquileres .ld-paso { height: 30vh; }
.ld-cuerpo { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; padding: 40px var(--lo-margen) 44px; max-width: 1560px; margin: 0 auto; }
.ld-hora { position: relative; font-size: clamp(104px, 21vw, 330px); font-weight: 800; letter-spacing: -0.07em; line-height: 0.8; font-variant-numeric: tabular-nums; margin: 0 0 6px -0.04em; }
.ld-hora span { position: relative; }
.ld-hora { clip-path: inset(-100vh -100vw 0); }
.ld-hora i { position: absolute; right: 2%; top: var(--sol, 40%); width: 0.86em; height: 0.86em; border-radius: 50%; background: #fff3c4; transform: translate3d(0, var(--viaje, 0%), 0); }
.ld-tramo[data-noche=true] .ld-hora i { background: #3d4d9c; }
.ld-tramo[data-lado=der] .ld-hora i { right: 6%; }
.ld-texto { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-content: start; }
.ld-texto h2 { font-size: clamp(34px, 4.3vw, 66px); max-width: 15ch; }
.ld-bajada { font-size: clamp(18px, 1.5vw, 21px); line-height: 1.45; max-width: 40ch; }
.ld-mas { display: grid; gap: 22px; align-content: start; justify-items: start; }
.ld-mas ul { display: grid; gap: 12px; font-size: 17px; line-height: 1.45; max-width: 46ch; }
.ld-compu { display: none; }
.ld-celu { width: min(100%, 340px, 44svh); margin: 4px auto 0; }
@media (min-width: 960px) {
  .ld-celu { display: none; }
  .ld-cuerpo { grid-template-columns: minmax(0, 5fr) minmax(0, 8fr); grid-template-areas: 'hora hora' 'texto compu' 'mas compu'; grid-template-rows: auto auto 1fr; column-gap: 5vw; row-gap: 30px; padding-block: 70px 80px; }
  .ld-hora { grid-area: hora; margin-bottom: 20px; }
  .ld-hora i { right: 8%; }
  .ld-texto { grid-area: texto; } .ld-mas { grid-area: mas; }
  .ld-compu { grid-area: compu; display: block; position: relative; padding-bottom: 60px; align-self: start; }
  .ld-compu .lo-pant { width: 88%; margin-left: auto; }
  .ld-compu .lo-tel { position: absolute; left: 0; bottom: 0; width: 27%; }
  .ld-control { position: absolute; right: 0; bottom: 0; }
  .ld-tramo[data-lado=der] .ld-cuerpo { grid-template-columns: minmax(0, 8fr) minmax(0, 5fr); grid-template-areas: 'hora hora' 'compu texto' 'compu mas'; }
  .ld-tramo[data-lado=der] .ld-hora { text-align: right; }
  .ld-tramo[data-lado=der] .ld-hora i { right: auto; left: 8%; }
  .ld-tramo[data-lado=der] .ld-compu .lo-pant { margin-left: 0; }
  .ld-tramo[data-lado=der] .ld-compu .lo-tel { left: auto; right: 0; }
  .ld-tramo[data-lado=der] .ld-control { right: auto; left: 0; }
}
.ld-noche { background: #14205a; color: #fff; }
.ld-noche .lo-preguntas { max-width: 1560px; margin: 0 auto; padding-top: 0; }
.ld-noche .lo-hoja { max-width: calc(1560px - 2 * var(--lo-margen)); }
.ld-aclara { height: 44vh; background: linear-gradient(#14205a, #4a3a78 30%, #d8748c 66%, #ffb488); }
.ld-fin { background: #ffb488; color: var(--lo-tinta); display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; justify-items: start; padding: 30px var(--lo-margen) clamp(80px, 9vw, 140px); }
.ld-fin .ld-hora { grid-area: auto; --sol: 8%; width: 100%; text-align: left; }
.ld-fin .ld-hora i { right: auto; left: 2.1em; }
.ld-fin h2 { font-size: clamp(40px, 7vw, 108px); }
.ld-fin > p:not(.ld-hora) { font-size: clamp(18px, 1.7vw, 23px); line-height: 1.45; max-width: 42ch; }
`
