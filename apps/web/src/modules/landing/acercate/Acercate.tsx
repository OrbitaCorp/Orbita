// «Acercate»: una pantallita de la portada donde se baja del planeta a la ciudad y de ahí adentro de un negocio. Pedido de Alan
// (31/12): un detalle creativo por negocio, simple, sin salirse de la marca. Por eso usa el encabezado, las pestañas y los colores
// de siempre (--oc-*, el azul del planeta) y nada más.
// La ciudad es una sola: pasar de un negocio a otro es volar por el mapa. Sumar uno es un dibujo nuevo, sus datos en datos.ts y una
// línea en DIBUJOS.
//
// Arranca sola cuando entra en pantalla, como los videos de «Qué incluye», y recorre un negocio y después el otro. Apenas alguien
// toca una habitación, una cancha o una pestaña, el recorrido se frena y maneja la persona. Con menos movimiento pedido no arranca:
// se ve el lugar abierto y se elige tocando, sin viajes.
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, ZoomOut } from 'lucide-react'
import { Encabezado, Reveal, Seccion } from '@/modules/landing/components/v2/Reveal'
import { contarContacto, WHATSAPP_ORBITA } from '@/modules/landing/components/v2/whatsappOrbita'
import { useModulosAlta } from '@/modules/onboarding/alta/modulosAlta'
import { useCamara, type Encuadre } from './camara'
import { Canchas, encuadresCanchas } from './Canchas'
import { Ciudad } from './Ciudad'
import { DETALLES, IDS, LUGARES, recorrido, type IdLugar, type Vista } from './datos'
import { encuadresGimnasio, Gimnasio } from './Gimnasio'
import { encuadresHotel, Hotel } from './Hotel'
import { encuadresKiosco, Kiosco } from './Kiosco'
import { encuadresPeluqueria, Peluqueria } from './Peluqueria'
import { Luces, type PropsDibujo } from './piezas'
import { encuadresTienda, Tienda } from './Tienda'
import { encuadresTraslados, Traslados } from './Traslados'

/** El dibujo de cada negocio y a qué se acerca la cámara, en las unidades de ese dibujo. */
const DIBUJOS: Record<IdLugar, { Dibujo: ComponentType<PropsDibujo>; mira: { frente?: Encuadre; adentro: Encuadre; detalle: (i: number) => Encuadre } }> = {
    hotel: { Dibujo: Hotel, mira: encuadresHotel },
    canchas: { Dibujo: Canchas, mira: encuadresCanchas },
    gimnasio: { Dibujo: Gimnasio, mira: encuadresGimnasio },
    peluqueria: { Dibujo: Peluqueria, mira: encuadresPeluqueria },
    tienda: { Dibujo: Tienda, mira: encuadresTienda },
    traslados: { Dibujo: Traslados, mira: encuadresTraslados },
    kiosco: { Dibujo: Kiosco, mira: encuadresKiosco },
}
/** Lo que se manda por WhatsApp cuando ese negocio todavía no se puede crear. */
const QUE_TIENE: Record<IdLugar, string> = { hotel: 'Tengo un alojamiento', canchas: 'Alquilo canchas', gimnasio: 'Tengo un gimnasio', peluqueria: 'Trabajo con turnos', tienda: 'Tengo una tienda', traslados: 'Hago traslados', kiosco: 'Tengo un comercio con mostrador' }
const pedir = (id: IdLugar) => `https://wa.me/${WHATSAPP_ORBITA}?text=${encodeURIComponent(`Hola! ${QUE_TIENE[id]} y quiero que me avisen cuando abra en Órbita`)}`
const ORBITA: Encuadre = { x: -3500, y: -2750, w: 8200, h: 6300 }

/** El pedazo de ciudad que hay que mostrar para cada vista. */
function encuadreDe({ lugar, paso, cual = 0 }: Vista): Encuadre {
    if (paso === 'orbita') return ORBITA
    const { x, y, escala, w, h } = LUGARES[lugar].en
    if (paso === 'ciudad') return { x: x + w * escala / 2 - 210, y: y + h * escala / 2 - 160, w: 420, h: 310 }
    const { mira } = DIBUJOS[lugar]
    const local = paso === 'detalle' ? mira.detalle(cual) : paso === 'frente' ? mira.frente ?? mira.adentro : mira.adentro
    return { x: x + local.x * escala, y: y + local.y * escala, w: local.w * escala, h: local.h * escala }
}

const DURA: Record<Vista['paso'], number> = { orbita: 0, ciudad: 1900, frente: 1700, adentro: 1500, detalle: 1300 }

export function Acercate() {
    const caja = useRef<HTMLDivElement>(null)
    const mundo = useRef<SVGGElement>(null)
    const ir = useCamara(caja, mundo)
    const [vista, setVista] = useState<Vista>({ lugar: 'hotel', paso: 'orbita' })
    // De qué negocio se viene: se sigue viendo mientras se vuela al otro. Los demás son una luz en el mapa.
    const [antes, setAntes] = useState<IdLugar>('hotel')
    const [solo, setSolo] = useState(true)
    const [aLaVista, setALaVista] = useState(false)
    const parada = useRef(-1)
    const tira = useRef<HTMLDivElement>(null)
    const { abiertos } = useModulosAlta()
    const { lugar, paso, cual } = vista
    const enDetalle = paso === 'detalle' && cual !== undefined
    const ficha = enDetalle ? DETALLES[lugar][cual] : null
    const cuantos = DETALLES[lugar].length
    const abre = abiertos[LUGARES[lugar].modulo]

    useEffect(() => {
        const el = caja.current
        if (!el) return
        // Con menos movimiento: directo adentro, y a mano.
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { const p = requestAnimationFrame(() => { setSolo(false); setVista({ lugar: 'hotel', paso: 'adentro' }) }); return () => cancelAnimationFrame(p) }
        const io = new IntersectionObserver(([e]) => setALaVista(e.isIntersecting), { threshold: 0.45 })
        io.observe(el)
        return () => io.disconnect()
    }, [])

    useEffect(() => {
        const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const ancho = caja.current?.clientWidth ?? 0
        ir(encuadreDe(vista), vista.paso === 'detalle' && ancho >= 760 ? 350 : 0, quieto ? 0 : DURA[vista.paso])
    }, [vista, ir])

    // La pestaña del negocio que se mira, centrada en su tira. Mueve solo la tira: nunca la página.
    useEffect(() => {
        const t = tira.current, b = t?.querySelector<HTMLElement>('[aria-pressed=true]')
        if (t && b) t.scrollTo({ left: b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' })
    }, [lugar])

    // El recorrido: cada parada dura lo suyo; al terminar un negocio, vuela al otro.
    useEffect(() => {
        if (!solo || !aLaVista) return
        const paradas = recorrido(lugar)
        const espera = parada.current < 0 ? 1100 : paradas[parada.current].ms
        const reloj = setTimeout(() => {
            const sigue = parada.current + 1
            if (sigue < paradas.length) { parada.current = sigue; setVista({ lugar, ...paradas[sigue].vista }) } else {
                const otro = IDS[(IDS.indexOf(lugar) + 1) % IDS.length]
                parada.current = 0
                setAntes(lugar)
                setVista({ lugar: otro, ...recorrido(otro)[0].vista })
            }
        }, espera)
        return () => clearTimeout(reloj)
    }, [solo, aLaVista, vista, lugar])

    const tocar = useCallback((i: number) => { setSolo(false); setVista(v => ({ lugar: v.lugar, paso: 'detalle', cual: i })) }, [])
    const pasar = (d: number) => { setSolo(false); setVista({ lugar, paso: 'detalle', cual: ((cual ?? 0) + d + cuantos) % cuantos }) }
    const elegir = (id: IdLugar) => {
        // Se sube a la ciudad, se vuela y el recorrido baja solo.
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setVista({ lugar: id, paso: 'adentro' }); return }
        parada.current = 0; setAntes(lugar); setSolo(true); setVista({ lugar: id, paso: 'ciudad' })
    }
    const alternar = () => {
        if (!solo) parada.current = Math.max(0, recorrido(lugar).findIndex(p => p.vista.paso === paso && p.vista.cual === cual))
        setSolo(!solo)
    }
    const alejar = () => { setSolo(false); setVista({ lugar, paso: 'adentro' }) }
    const adentro = paso === 'adentro' || paso === 'detalle'

    return (
        <Seccion id="acercate">
            <style>{CSS}</style>
            <Encabezado eyebrow="Tu negocio, de cerca" titulo="Acercate" resalte="y mirá qué pasa adentro." bajada="Siete negocios de una misma ciudad. Elegí el que se parece al tuyo y tocá donde quieras." />
            <Reveal className="mt-8">
                {/* En el celular se deslizan; la del negocio que se está mirando queda siempre a la vista. */}
                <div ref={tira} className="ac-pestanas" role="group" aria-label="Qué negocio mirar">
                    {IDS.map(id => <button key={id} type="button" aria-pressed={id === lugar} onClick={() => elegir(id)} className="ac-pestana">{LUGARES[id].nombre}</button>)}
                </div>

                <div ref={caja} className="ac-pantalla" data-paso={paso} data-lugar={lugar}>
                    <svg width="100%" height="100%" role="group" aria-label={`${LUGARES[lugar].cartel}, de muestra`}>
                        <g ref={mundo}>
                            <Ciudad />
                            <Luces />
                            {IDS.map(id => {
                                const { en, cartel } = LUGARES[id], aca = id === lugar, { Dibujo } = DIBUJOS[id]
                                return (
                                    <g key={id}>
                                        {/* Solo se dibujan el que se mira y el que se deja: los otros cinco no pesan. */}
                                        {(aca || id === antes) && <g className="ac-lugar" data-ve={(aca && paso !== 'orbita') || (id === antes && paso === 'ciudad')} transform={`translate(${en.x} ${en.y}) scale(${en.escala})`}>
                                            <Dibujo alTocar={tocar} cual={aca && enDetalle ? cual : null} abierto={aca && adentro} />
                                        </g>}
                                        {!aca && <circle className="ac-otro" data-ve={paso === 'ciudad' && id !== antes} cx={en.x + en.w * en.escala / 2} cy={en.y + en.h * en.escala / 2} r={9} />}
                                        <g className="ac-pin" data-ve={paso === 'ciudad' && aca} transform={`translate(${en.x + en.w * en.escala / 2} ${en.y - 15})`}>
                                            <circle className="ac-onda" r={16} /><circle r={7} fill="#fff" /><circle r={3.4} fill="#2563eb" />
                                            <text y={-22} textAnchor="middle">{cartel}</text>
                                        </g>
                                    </g>
                                )
                            })}
                        </g>
                    </svg>

                    <div className="ac-mandos">
                        <button type="button" onClick={alternar} aria-label={solo ? 'Pausar el recorrido' : 'Seguir el recorrido'}>{solo ? <Pause size={16} fill="currentColor" strokeWidth={0} aria-hidden /> : <Play size={16} fill="currentColor" strokeWidth={0} aria-hidden />}</button>
                        {enDetalle && <button type="button" onClick={alejar}><ZoomOut size={16} aria-hidden /> Alejar</button>}
                        {paso === 'adentro' && <span>{LUGARES[lugar].pista}</span>}
                    </div>
                </div>

                {/* La ficha: en la computadora flota al costado de lo que se mira; en el celular va debajo, con su lugar siempre reservado. */}
                <div className="ac-ficha" data-ve={!!ficha} aria-live={solo ? 'off' : 'polite'}>
                    {ficha ? (
                        <>
                            <div className="ac-ficha-cab">
                                <div><h3>{ficha.titulo}</h3><p>{ficha.bajada}</p></div>
                                {ficha.estado && <span>{ficha.estado}</span>}
                            </div>
                            <p className="ac-ahora">{ficha.ahora}</p>
                            {ficha.pendiente && <p className="ac-pendiente">{ficha.pendiente}</p>}
                            {ficha.chips && <ul>{ficha.chips.map(c => <li key={c.que} data-si={c.si}><b>{c.que}</b>{c.dice}</li>)}</ul>}
                            <div className="ac-pasar"><button type="button" onClick={() => pasar(-1)} aria-label="Ver la anterior"><ChevronLeft size={18} aria-hidden /></button><button type="button" onClick={() => pasar(1)} aria-label="Ver la siguiente"><ChevronRight size={18} aria-hidden /></button></div>
                        </>
                    ) : <><p className="ac-vacia">{LUGARES[lugar].resumen}</p><button type="button" className="ac-pestana ac-uno" onClick={() => tocar(0)}>Ver de a uno</button></>}
                </div>

                <p className="mt-6 text-center text-[13.5px] text-slate-400">
                    Son negocios de muestra. {abre
                        ? <a href={`/onboarding/rubro?modulo=${LUGARES[lugar].modulo}`} className="ac-enlace">{lugar === 'traslados' ? 'Creá tu página de traslados' : 'Creá tu tienda'}</a>
                        : <>Este sale pronto: <a href={pedir(lugar)} onClick={contarContacto} target="_blank" rel="noopener noreferrer" className="ac-enlace">escribinos y te avisamos</a>.</>}
                </p>
            </Reveal>
        </Seccion>
    )
}

const CSS = `
.ac-pestanas { position: relative; display: flex; gap: 8px; margin: 0 -24px 18px; padding: 4px 24px; overflow-x: auto; scrollbar-width: none; }
.ac-pestanas::-webkit-scrollbar { display: none; }
@media (min-width: 860px) { .ac-pestanas { justify-content: center; margin-inline: 0; } }
.ac-enlace { color: var(--oc-accent); font-weight: 600; text-decoration: underline; text-underline-offset: 4px; }
.ac-pestana { flex-shrink: 0; white-space: nowrap; min-height: 44px; padding: 0 18px; border-radius: 999px; border: 1px solid var(--oc-card-bd); background: var(--oc-panel); color: var(--oc-text-2); font-size: 14px; font-weight: 600; cursor: pointer; transition: color 200ms ease, background-color 200ms ease, border-color 200ms ease; }
.ac-pestana[aria-pressed=true] { border-color: var(--oc-accent-bd); background: var(--oc-accent-soft); color: var(--oc-text); }
.ac-pestana:focus-visible, .ac-mandos button:focus-visible, .ac-pasar button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 3px; }

.ac-pantalla { position: relative; height: clamp(340px, 104vw, 460px); overflow: hidden; border-radius: 18px; border: 1px solid var(--oc-card-bd); background: #02040c; transition: background-color 900ms ease; box-shadow: 0 30px 80px rgba(2,6,23,.38); }
.ac-pantalla:not([data-paso=orbita]) { background: #07122e; }
.ac-pantalla svg { display: block; }
/* geometricPrecision: el navegador no recalcula cada letra en cada cuadro del zoom. */
.ac-pantalla text { font-family: inherit; text-rendering: geometricPrecision; }
.ac-mapa { transition: opacity 700ms ease; }
.ac-planeta { transition: opacity 700ms ease, visibility 0s; }
/* De cerca no se ven: se sacan, así la cámara no los redibuja en cada cuadro. */
.ac-pantalla:not([data-paso=orbita]) .ac-planeta { opacity: 0; visibility: hidden; transition: opacity 1100ms ease 300ms, visibility 0s 1500ms; }
.ac-otro { fill: #93c5fd; fill-opacity: .9; stroke: #3b82f6; stroke-opacity: .35; stroke-width: 10px; opacity: 0; visibility: hidden; }
.ac-otro[data-ve=true] { opacity: 1; visibility: visible; }
.ac-pantalla[data-paso=orbita] .ac-mapa { opacity: .55; }
.ac-pantalla:is([data-paso=frente], [data-paso=adentro], [data-paso=detalle]) .ac-mapa { opacity: 0; visibility: hidden; transition: opacity 600ms ease, visibility 0s 600ms; }
.ac-lugar { opacity: 0; visibility: hidden; transition: opacity 500ms ease, visibility 0s 500ms; }
.ac-lugar[data-ve=true] { opacity: 1; visibility: visible; transition: opacity 400ms ease; }
.ac-pin { opacity: 0; transition: opacity 400ms ease; pointer-events: none; }
.ac-pin[data-ve=true] { opacity: 1; }
.ac-pin text { font-size: 19px; font-weight: 750; fill: #fff; paint-order: stroke; stroke: #050a1c; stroke-width: 5px; stroke-linejoin: round; }
/* Late solo con el cartel a la vista: animada y escondida dejaba borroso lo que tiene encima al acercarse. */
.ac-onda { fill: #3b82f6; fill-opacity: 0; }
.ac-pantalla:not([data-viaja]) .ac-pin[data-ve=true] .ac-onda { fill-opacity: .35; animation: acOnda 1.8s ease-out infinite; }
@keyframes acOnda { from { transform: scale(.5); opacity: 1; } to { transform: scale(2); opacity: 0; } }

.ac-fachada { transition: transform 900ms cubic-bezier(.6,0,.2,1), opacity 700ms ease 150ms; }
.ac-fachada[data-abierto=true] { transform: translateY(-26px); opacity: 0; pointer-events: none; }
.ac-num { font-size: 6.4px; font-weight: 750; fill: #fff; }
.ac-estado { font-size: 5px; font-weight: 600; fill: #bfdbfe; }
.ac-toca { cursor: pointer; outline: none; }
.ac-toca:hover .ac-borde, .ac-toca:focus-visible .ac-borde, .ac-toca[data-mira=true] .ac-borde { stroke: #fff; stroke-opacity: 1; stroke-width: 1.2; stroke-dasharray: none; }
.ac-pantalla[data-paso=detalle] .ac-toca:not([data-mira=true]) { opacity: .5; }
.ac-juega { animation: acJuega 4s ease-in-out infinite alternate; }
@keyframes acJuega { from { transform: translate(0, 0); } to { transform: translate(var(--dx), var(--dy)); } }
.ac-pelota { animation: acPelota 2.6s ease-in-out infinite alternate; }
@keyframes acPelota { 0% { transform: translate(calc(var(--dx) * -1), var(--dy)); } 45% { transform: translate(calc(var(--dx) * .3), calc(var(--dy) * -1)); } 100% { transform: translate(var(--dx), calc(var(--dy) * .4)); } }

.ac-entrena { animation: acEntrena 1.5s ease-in-out infinite; }
@keyframes acEntrena { 0%, 100% { transform: scaleY(1); } 50% { transform: scaleY(.84); } }
.ac-corta { transform-origin: 46px 104px; animation: acCorta .9s ease-in-out infinite alternate; }
@keyframes acCorta { from { transform: rotate(-5deg); } to { transform: rotate(6deg); } }
.ac-van { offset-rotate: auto; animation: acVan 6s ease-in-out infinite alternate; }
@keyframes acVan { from { offset-distance: 2%; } to { offset-distance: 94%; } }
.ac-cae { animation: acCae .7s linear infinite; }
@keyframes acCae { to { stroke-dashoffset: -18; } }

.ac-mandos { position: absolute; left: 14px; bottom: 14px; display: flex; align-items: center; gap: 8px; color: #fff; font-size: 13.5px; font-weight: 600; }
.ac-mandos button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 44px; height: 44px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(147,197,253,.28); background: rgba(5,10,28,.86); color: #fff; cursor: pointer; }
.ac-mandos button:hover { background: #14245a; }
.ac-mandos span { padding: 12px 16px; border-radius: 999px; background: rgba(5,10,28,.86); }

.ac-ficha { position: relative; min-height: 262px; margin-top: 12px; padding: 20px; border-radius: 18px; border: 1px solid var(--oc-panel-bd); background: var(--oc-panel); color: var(--oc-text); }
.ac-ficha h3 { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
.ac-ficha p { font-size: 15px; line-height: 1.45; color: var(--oc-text-2); }
.ac-ficha-cab { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
.ac-ficha-cab > span { flex-shrink: 0; padding: 5px 11px; border-radius: 999px; background: var(--oc-accent-soft); border: 1px solid var(--oc-accent-bd); color: var(--oc-accent); font-size: 13px; font-weight: 700; }
.ac-ficha .ac-ahora { margin-top: 12px; font-size: 16px; font-weight: 600; color: var(--oc-text); }
.ac-ficha .ac-pendiente { margin-top: 4px; font-weight: 600; color: var(--oc-accent); }
.ac-ficha ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(46px, 1fr)); gap: 6px; margin-top: 14px; }
.ac-ficha li { display: grid; gap: 1px; padding: 7px 4px; border-radius: 10px; border: 1px solid var(--oc-card-bd); text-align: center; font-size: 12.5px; color: var(--oc-text-3); }
.ac-ficha li b { font-size: 14px; color: inherit; }
.ac-ficha li[data-si=true] { border-color: #3b82f6; background: var(--oc-accent-soft); color: var(--oc-text); }
.ac-pasar { display: flex; gap: 8px; margin-top: 14px; }
.ac-pasar button { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 999px; border: 1px solid var(--oc-ghost-bd); background: var(--oc-ghost-bg); color: var(--oc-text); cursor: pointer; }
.ac-pasar button:hover { background: var(--oc-ghost-hover); }
.ac-vacia { max-width: 34ch; }
.ac-uno { margin-top: 16px; }

@media (min-width: 860px) {
  .ac-pantalla { height: min(600px, 68vh); }
  .ac-ficha { position: absolute; right: 22px; bottom: 66px; width: 316px; min-height: 0; margin: 0; background: rgba(5,10,28,.92); --oc-text: #fff; --oc-text-2: rgba(203,213,225,.9); --oc-text-3: #94a3b8; --oc-accent: #93c5fd; --oc-accent-soft: rgba(59,130,246,.18); --oc-accent-bd: rgba(147,197,253,.35); --oc-card-bd: rgba(147,197,253,.2); --oc-ghost-bg: rgba(147,197,253,.1); --oc-ghost-bd: rgba(147,197,253,.3); --oc-ghost-hover: rgba(147,197,253,.22); opacity: 0; visibility: hidden; transform: translateY(12px); transition: opacity 300ms ease, transform 400ms cubic-bezier(.16,1,.3,1), visibility 0s 300ms; }
  .ac-ficha[data-ve=true] { opacity: 1; visibility: visible; transform: none; transition: opacity 400ms ease 500ms, transform 500ms cubic-bezier(.16,1,.3,1) 500ms; }
}
.ac-pantalla[data-viaja] :is(.ac-juega, .ac-pelota, .ac-entrena, .ac-corta, .ac-cae) { animation: none; }
@media (prefers-reduced-motion: reduce) { .ac-pantalla .ac-pin .ac-onda, .ac-juega, .ac-pelota, .ac-entrena, .ac-corta, .ac-cae, .ac-van { animation: none; } .ac-van { offset-distance: 45%; } .ac-lugar, .ac-mapa, .ac-fachada, .ac-ficha, .ac-pin { transition: none !important; } }
`
