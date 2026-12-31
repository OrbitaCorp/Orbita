// «Acercate»: una pantallita de la portada donde se baja del planeta a la ciudad y de ahí adentro de un negocio. Pedido de Alan
// (31/12): un detalle creativo por negocio, simple, sin salirse de la marca. Por eso usa el encabezado, las pestañas y los colores
// de siempre (--oc-*, el azul del planeta) y nada más.
//
// Arranca sola cuando entra en pantalla, como los videos de «Qué incluye», y recorre un negocio y después el otro. Apenas alguien
// toca una habitación, una cancha o una pestaña, el recorrido se frena y maneja la persona. Con menos movimiento pedido no arranca:
// se ve el lugar abierto y se elige tocando, sin viajes.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, ZoomOut } from 'lucide-react'
import { Encabezado, Reveal, Seccion } from '@/modules/landing/components/v2/Reveal'
import { contarContacto, WHATSAPP_ORBITA } from '@/modules/landing/components/v2/whatsappOrbita'
import { useModulosAlta } from '@/modules/onboarding/alta/modulosAlta'
import { useCamara, type Encuadre } from './camara'
import { Canchas, ENCUADRES_CANCHAS } from './Canchas'
import { Ciudad } from './Ciudad'
import { CANCHAS, HABITACIONES, LUGARES, RECORRIDO, ROTULO_HAB, type IdLugar, type Vista } from './datos'
import { ENCUADRES_HOTEL, Hotel } from './Hotel'

const IDS: IdLugar[] = ['hotel', 'canchas']
const ORBITA: Encuadre = { x: -3500, y: -2750, w: 8200, h: 6300 }
const PEDIR = `https://wa.me/${WHATSAPP_ORBITA}?text=${encodeURIComponent('Hola! Alquilo canchas, salones o cabañas y quiero que me avisen cuando abra en Órbita')}`

/** El pedazo de ciudad que hay que mostrar para cada vista. */
function encuadreDe({ lugar, paso, cual = 0 }: Vista): Encuadre {
    if (paso === 'orbita') return ORBITA
    const { x, y, escala } = LUGARES[lugar].en
    if (paso === 'ciudad') return { x: x - 190, y: y - 150, w: 440, h: 310 }
    const local = lugar === 'hotel'
        ? (paso === 'detalle' ? ENCUADRES_HOTEL.detalle(cual) : ENCUADRES_HOTEL[paso])
        : (paso === 'detalle' ? ENCUADRES_CANCHAS.detalle(cual) : ENCUADRES_CANCHAS.adentro)
    return { x: x + local.x * escala, y: y + local.y * escala, w: local.w * escala, h: local.h * escala }
}

const DURA: Record<Vista['paso'], number> = { orbita: 0, ciudad: 1900, frente: 1700, adentro: 1500, detalle: 1300 }

export function Acercate() {
    const caja = useRef<HTMLDivElement>(null)
    const mundo = useRef<SVGGElement>(null)
    const ir = useCamara(caja, mundo)
    const [vista, setVista] = useState<Vista>({ lugar: 'hotel', paso: 'orbita' })
    const [solo, setSolo] = useState(true)
    const [aLaVista, setALaVista] = useState(false)
    const parada = useRef(-1)
    const { abiertos } = useModulosAlta()
    const { lugar, paso, cual } = vista
    const enDetalle = paso === 'detalle' && cual !== undefined
    const ficha = enDetalle ? (lugar === 'hotel' ? HABITACIONES[cual] : CANCHAS[cual]) : null
    const cuantos = lugar === 'hotel' ? HABITACIONES.length : CANCHAS.length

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

    // El recorrido: cada parada dura lo suyo; al terminar un negocio, vuela al otro.
    useEffect(() => {
        if (!solo || !aLaVista) return
        const paradas = RECORRIDO[lugar]
        const espera = parada.current < 0 ? 1100 : paradas[parada.current].ms
        const reloj = setTimeout(() => {
            const sigue = parada.current + 1
            if (sigue < paradas.length) { parada.current = sigue; setVista({ lugar, ...paradas[sigue].vista }) } else {
                const otro = IDS[(IDS.indexOf(lugar) + 1) % IDS.length]
                parada.current = 0
                setVista({ lugar: otro, ...RECORRIDO[otro][0].vista })
            }
        }, espera)
        return () => clearTimeout(reloj)
    }, [solo, aLaVista, vista, lugar])

    const tocar = useCallback((i: number) => { setSolo(false); setVista(v => ({ lugar: v.lugar, paso: 'detalle', cual: i })) }, [])
    const pasar = (d: number) => { setSolo(false); setVista({ lugar, paso: 'detalle', cual: ((cual ?? 0) + d + cuantos) % cuantos }) }
    const elegir = (id: IdLugar) => {
        // Se sube a la ciudad, se vuela y el recorrido baja solo.
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setVista({ lugar: id, paso: 'adentro' }); return }
        parada.current = 0; setSolo(true); setVista({ lugar: id, paso: 'ciudad' })
    }
    const alternar = () => {
        if (!solo) parada.current = Math.max(0, RECORRIDO[lugar].findIndex(p => p.vista.paso === paso && p.vista.cual === cual))
        setSolo(!solo)
    }
    const alejar = () => { setSolo(false); setVista({ lugar, paso: 'adentro' }) }
    const adentro = paso === 'adentro' || paso === 'detalle'

    return (
        <Seccion id="acercate">
            <style>{CSS}</style>
            <Encabezado eyebrow="Tu negocio, de cerca" titulo="Acercate" resalte="y mirá qué pasa adentro." bajada="Quién llega, qué está libre y quién te debe. Tocá donde quieras." />
            <Reveal className="mt-8">
                <div className="mb-5 flex justify-center gap-2" role="group" aria-label="Qué negocio mirar">
                    {IDS.map(id => (
                        <button key={id} type="button" aria-pressed={id === lugar} onClick={() => elegir(id)} className="ac-pestana">{LUGARES[id].nombre}</button>
                    ))}
                </div>

                <div ref={caja} className="ac-pantalla" data-paso={paso} data-lugar={lugar}>
                    <svg width="100%" height="100%" role="group" aria-label={`${LUGARES[lugar].cartel}, de muestra`}>
                        <g ref={mundo}>
                            <Ciudad />
                            {IDS.map(id => {
                                const { en, cartel } = LUGARES[id], aca = id === lugar
                                const cerca = paso === 'ciudad' || (aca && paso !== 'orbita')
                                const cx = en.x + (id === 'hotel' ? 24 : 39), cy = en.y - (id === 'hotel' ? 16 : 12)
                                return (
                                    <g key={id}>
                                        <g className="ac-lugar" data-ve={cerca} transform={`translate(${en.x} ${en.y}) scale(${en.escala})`}>
                                            {id === 'hotel' ? <Hotel alTocar={tocar} cual={aca && enDetalle ? cual : null} abierto={aca && adentro} /> : <Canchas alTocar={tocar} cual={aca && enDetalle ? cual : null} abierto={aca && adentro} />}
                                        </g>
                                        <g className="ac-pin" data-ve={paso === 'ciudad'} data-aca={aca} transform={`translate(${cx} ${cy})`}>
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
                                {'estado' in ficha && <span data-estado={ficha.estado}>{ROTULO_HAB[ficha.estado]}</span>}
                            </div>
                            <p className="ac-ahora">{ficha.ahora}</p>
                            {ficha.pendiente && <p className="ac-pendiente">{ficha.pendiente}</p>}
                            {ficha.horas && <ul aria-label="Las horas de hoy">{ficha.horas.map(h => <li key={h.hora} data-libre={h.libre}><b>{h.hora} h</b>{h.libre ? 'Libre' : 'Tomada'}</li>)}</ul>}
                            <div className="ac-pasar"><button type="button" onClick={() => pasar(-1)} aria-label="Ver la anterior"><ChevronLeft size={18} aria-hidden /></button><button type="button" onClick={() => pasar(1)} aria-label="Ver la siguiente"><ChevronRight size={18} aria-hidden /></button></div>
                        </>
                    ) : <p className="ac-vacia">{lugar === 'hotel' ? 'Cada habitación, con quién está, quién llega y qué falta cobrar.' : 'Cada cancha, con quién juega ahora y qué horas quedan.'}</p>}
                </div>

                <p className="mt-6 text-center text-[13.5px] text-slate-400">
                    Son negocios de muestra.{!abiertos.alquileres && <> Alquileres sale pronto: <a href={PEDIR} onClick={contarContacto} target="_blank" rel="noopener noreferrer" className="cursor-pointer text-blue-300 underline underline-offset-4 transition-colors hover:text-blue-200">escribinos y te avisamos</a>.</>}
                </p>
            </Reveal>
        </Seccion>
    )
}

const CSS = `
.ac-pestana { min-height: 44px; padding: 0 18px; border-radius: 999px; border: 1px solid var(--oc-card-bd); background: var(--oc-panel); color: var(--oc-text-2); font-size: 14px; font-weight: 600; cursor: pointer; transition: color 200ms ease, background-color 200ms ease, border-color 200ms ease; }
.ac-pestana[aria-pressed=true] { border-color: var(--oc-accent-bd); background: var(--oc-accent-soft); color: var(--oc-text); }
.ac-pestana:focus-visible, .ac-mandos button:focus-visible, .ac-pasar button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 3px; }

.ac-pantalla { position: relative; height: clamp(340px, 104vw, 460px); overflow: hidden; border-radius: 18px; border: 1px solid var(--oc-card-bd); background: #02040c; box-shadow: 0 30px 80px rgba(2,6,23,.38); }
.ac-pantalla svg { display: block; }
.ac-pantalla text { font-family: inherit; }
.ac-mapa { transition: opacity 700ms ease; }
.ac-planeta { transition: opacity 700ms ease; }
.ac-pantalla[data-paso=orbita] .ac-mapa { opacity: .55; }
.ac-pantalla:is([data-paso=frente], [data-paso=adentro], [data-paso=detalle]) .ac-mapa { opacity: .16; }
.ac-brillo { transition: opacity 900ms ease; }
.ac-pantalla:not([data-paso=orbita]) .ac-brillo { opacity: 0; }
.ac-lugar { opacity: 0; visibility: hidden; transition: opacity 500ms ease, visibility 0s 500ms; }
.ac-lugar[data-ve=true] { opacity: 1; visibility: visible; transition: opacity 600ms ease 250ms; }
.ac-pin { opacity: 0; transition: opacity 400ms ease; pointer-events: none; }
.ac-pin[data-ve=true] { opacity: .55; }
.ac-pin[data-ve=true][data-aca=true] { opacity: 1; }
.ac-pin text { font-size: 19px; font-weight: 750; fill: #fff; paint-order: stroke; stroke: #050a1c; stroke-width: 5px; stroke-linejoin: round; }
.ac-onda { fill: #3b82f6; fill-opacity: .35; animation: acOnda 1.8s ease-out infinite; }
@keyframes acOnda { from { transform: scale(.5); opacity: 1; } to { transform: scale(2); opacity: 0; } }

.ac-fachada { transition: transform 900ms cubic-bezier(.6,0,.2,1), opacity 700ms ease 150ms; }
.ac-fachada[data-abierto=true] { transform: translateY(-26px); opacity: 0; pointer-events: none; }
.ac-num { font-size: 6.4px; font-weight: 750; fill: #fff; }
.ac-estado { font-size: 5px; font-weight: 600; fill: #bfdbfe; }
.ac-toca { cursor: pointer; outline: none; }
.ac-toca .ac-borde { transition: stroke 200ms ease, stroke-width 200ms ease; }
.ac-toca:hover .ac-borde, .ac-toca:focus-visible .ac-borde, .ac-toca[data-mira=true] .ac-borde { stroke: #fff; stroke-width: 1.2; stroke-dasharray: none; }
.ac-pantalla[data-paso=detalle] .ac-toca:not([data-mira=true]) { opacity: .5; }
.ac-toca { transition: opacity 400ms ease; }
.ac-juega { animation: acJuega 4s ease-in-out infinite alternate; }
@keyframes acJuega { from { transform: translate(0, 0); } to { transform: translate(var(--dx), var(--dy)); } }
.ac-pelota { animation: acPelota 2.6s ease-in-out infinite alternate; }
@keyframes acPelota { 0% { transform: translate(calc(var(--dx) * -1), var(--dy)); } 45% { transform: translate(calc(var(--dx) * .3), calc(var(--dy) * -1)); } 100% { transform: translate(var(--dx), calc(var(--dy) * .4)); } }

.ac-mandos { position: absolute; left: 14px; bottom: 14px; display: flex; align-items: center; gap: 8px; color: #fff; font-size: 13.5px; font-weight: 600; }
.ac-mandos button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 44px; height: 44px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(147,197,253,.28); background: rgba(5,10,28,.86); color: #fff; cursor: pointer; }
.ac-mandos button:hover { background: #14245a; }
.ac-mandos span { padding: 0 6px; text-shadow: 0 1px 8px #050a1c; }

.ac-ficha { position: relative; min-height: 214px; margin-top: 12px; padding: 20px; border-radius: 18px; border: 1px solid var(--oc-panel-bd); background: var(--oc-panel); color: var(--oc-text); }
.ac-ficha h3 { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
.ac-ficha p { font-size: 15px; line-height: 1.45; color: var(--oc-text-2); }
.ac-ficha-cab { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
.ac-ficha-cab > span { flex-shrink: 0; padding: 5px 11px; border-radius: 999px; background: var(--oc-accent-soft); border: 1px solid var(--oc-accent-bd); color: var(--oc-accent); font-size: 13px; font-weight: 700; }
.ac-ficha .ac-ahora { margin-top: 12px; font-size: 16px; font-weight: 600; color: var(--oc-text); }
.ac-ficha .ac-pendiente { margin-top: 4px; font-weight: 600; color: var(--oc-accent); }
.ac-ficha ul { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin-top: 14px; }
.ac-ficha li { display: grid; gap: 1px; padding: 7px 4px; border-radius: 10px; border: 1px solid var(--oc-card-bd); text-align: center; font-size: 12.5px; color: var(--oc-text-3); }
.ac-ficha li b { font-size: 14px; color: inherit; }
.ac-ficha li[data-libre=true] { border-color: #3b82f6; background: var(--oc-accent-soft); color: var(--oc-text); }
.ac-pasar { display: flex; gap: 8px; margin-top: 14px; }
.ac-pasar button { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 999px; border: 1px solid var(--oc-ghost-bd); background: var(--oc-ghost-bg); color: var(--oc-text); cursor: pointer; }
.ac-pasar button:hover { background: var(--oc-ghost-hover); }
.ac-vacia { max-width: 34ch; }

@media (min-width: 860px) {
  .ac-pantalla { height: min(600px, 68vh); }
  .ac-ficha { position: absolute; right: 22px; bottom: 66px; width: 316px; min-height: 0; margin: 0; background: rgba(5,10,28,.92); --oc-text: #fff; --oc-text-2: rgba(203,213,225,.9); --oc-text-3: #94a3b8; --oc-accent: #93c5fd; opacity: 0; visibility: hidden; transform: translateY(12px); transition: opacity 300ms ease, transform 400ms cubic-bezier(.16,1,.3,1), visibility 0s 300ms; }
  .ac-ficha[data-ve=true] { opacity: 1; visibility: visible; transform: none; transition: opacity 400ms ease 500ms, transform 500ms cubic-bezier(.16,1,.3,1) 500ms; }
}
@media (prefers-reduced-motion: reduce) { .ac-onda, .ac-juega, .ac-pelota { animation: none; } .ac-lugar, .ac-mapa, .ac-fachada, .ac-ficha, .ac-pin { transition: none !important; } }
`
