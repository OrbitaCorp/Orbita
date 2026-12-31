// «Acercate»: una pantallita de la portada donde se baja del planeta a la ciudad y de ahí adentro de un negocio. Pedido de Alan
// (31/12): un detalle creativo por negocio, simple, sin salirse de la marca. Por eso usa el encabezado, las pestañas y los colores
// de siempre (--oc-*, el azul del planeta) y nada más.
// La ciudad es una sola: pasar de un negocio a otro es volar por el mapa. Sumar uno es un dibujo nuevo, sus datos en datos.ts y una
// línea en DIBUJOS.
//
// Arranca sola cuando entra en pantalla, como los videos de «Qué incluye», y recorre un negocio y después el otro. Apenas alguien
// toca algo, el recorrido se frena y maneja la persona: no se la vuelve a mover sin que lo pida. Se puede HACER lo que está
// pendiente (cobrar, marcar limpia, reservar una hora) y el dibujo cambia; nada sale de esta página ni se guarda. Con menos
// movimiento pedido no arranca: se ve el lugar abierto y se elige tocando, sin viajes.
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent, type PointerEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, Map as Mapa, Pause, Play, Undo2, ZoomOut } from 'lucide-react'
import { Encabezado, Reveal, Seccion } from '@/modules/landing/components/v2/Reveal'
import { contarContacto, WHATSAPP_ORBITA } from '@/modules/landing/components/v2/whatsappOrbita'
import { useModulosAlta } from '@/modules/onboarding/alta/modulosAlta'
import { useCamara, type Encuadre } from './camara'
import { Canchas, encuadresCanchas } from './Canchas'
import { Ciudad } from './Ciudad'
import { conCambio, DETALLES, IDS, LUGARES, recorrido, urge, type Cambio, type IdLugar, type Vista } from './datos'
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
/** Los siete negocios juntos. */
const MAPA: Encuadre = { x: 280, y: 105, w: 880, h: 690 }

/** El pedazo de ciudad que hay que mostrar para cada vista. */
function encuadreDe({ lugar, paso, cual = 0 }: Vista): Encuadre {
    if (paso === 'orbita') return ORBITA
    if (paso === 'mapa') return MAPA
    const { x, y, escala, w, h } = LUGARES[lugar].en
    if (paso === 'ciudad') return { x: x + w * escala / 2 - 210, y: y + h * escala / 2 - 160, w: 420, h: 310 }
    const { mira } = DIBUJOS[lugar]
    const local = paso === 'detalle' ? mira.detalle(cual) : paso === 'frente' ? mira.frente ?? mira.adentro : mira.adentro
    // Con el local entero a la vista, abajo se deja lugar para los botones: así no tapan nada.
    const alto = paso === 'adentro' ? local.h * 1.16 : local.h
    return { x: x + local.x * escala, y: y + local.y * escala, w: local.w * escala, h: alto * escala }
}

const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const DURA: Record<Vista['paso'], number> = { orbita: 0, mapa: 1700, ciudad: 1900, frente: 1700, adentro: 1500, detalle: 1300 }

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
    // Lo que hizo quien mira, por negocio y detalle. Vive acá y se pierde al recargar.
    const [cambios, setCambios] = useState<Record<string, Cambio>>({})
    const datos = useMemo(() => Object.fromEntries(IDS.map(id => [id, DETALLES[id].map((d, i) => conCambio(d, cambios[`${id}-${i}`]))])) as typeof DETALLES, [cambios])
    const ficha = enDetalle ? datos[lugar][cual] : null
    const faltan = datos[lugar].filter(urge).length
    const hizoAlgo = Object.keys(cambios).some(k => k.startsWith(`${lugar}-`))
    const gesto = useRef<{ x: number; y: number } | null>(null)
    const arrastro = useRef(false)
    const fichaRef = useRef<HTMLDivElement>(null)
    const cuantos = DETALLES[lugar].length
    const abre = abiertos[LUGARES[lugar].modulo]

    useEffect(() => {
        const el = caja.current
        if (!el) return
        // Con menos movimiento: directo adentro, y a mano.
        if (sinMovimiento()) { const p = requestAnimationFrame(() => { setSolo(false); setVista({ lugar: 'hotel', paso: 'adentro' }) }); return () => cancelAnimationFrame(p) }
        const io = new IntersectionObserver(([e]) => setALaVista(e.isIntersecting), { threshold: 0.45 })
        io.observe(el)
        return () => io.disconnect()
    }, [])

    useEffect(() => {
        const quieto = sinMovimiento()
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
        const espera = paso === 'orbita' ? 1100 : paso === 'mapa' ? 3000 : paradas[Math.max(0, parada.current)].ms
        const reloj = setTimeout(() => {
            // La primera bajada para en el mapa: ahí se ve que son siete y que se pueden tocar.
            if (paso === 'orbita') { setVista({ lugar, paso: 'mapa' }); return }
            const sigue = parada.current + 1
            if (sigue < paradas.length) { parada.current = sigue; setVista({ lugar, ...paradas[sigue].vista }) } else {
                const otro = IDS[(IDS.indexOf(lugar) + 1) % IDS.length]
                parada.current = 0
                setAntes(lugar)
                setVista({ lugar: otro, ...recorrido(otro)[0].vista })
            }
        }, espera)
        return () => clearTimeout(reloj)
    }, [solo, aLaVista, vista, lugar, paso])

    // Quien eligió un negocio llega, entra y se queda: de ahí en más decide la persona.
    useEffect(() => {
        if (solo || paso !== 'ciudad') return
        const reloj = setTimeout(() => setVista({ lugar, paso: 'adentro' }), DURA.ciudad + 150)
        return () => clearTimeout(reloj)
    }, [solo, paso, lugar])

    const tocar = useCallback((i: number) => { setSolo(false); setVista(v => ({ lugar: v.lugar, paso: 'detalle', cual: i })) }, [])
    const pasar = (d: number) => { setSolo(false); setVista({ lugar, paso: 'detalle', cual: ((cual ?? 0) + d + cuantos) % cuantos }) }
    const elegir = (id: IdLugar) => {
        setSolo(false)
        // Desde el mapa se baja derecho; desde otro negocio se sube a la ciudad y se vuela.
        if (sinMovimiento() || (id === lugar && paso !== 'orbita')) { setVista({ lugar: id, paso: 'adentro' }); return }
        setAntes(lugar); setVista({ lugar: id, paso: 'ciudad' })
    }
    const alternar = () => {
        if (!solo) parada.current = paso === 'orbita' || paso === 'mapa' ? -1 : Math.max(0, recorrido(lugar).findIndex(p => p.vista.paso === paso && p.vista.cual === cual))
        setSolo(!solo)
    }
    const subir = () => { setSolo(false); setVista({ lugar, paso: paso === 'detalle' ? 'adentro' : 'mapa' }) }
    const cambiar = (como: (c: Cambio) => Cambio) => {
        if (cual === undefined) return
        setSolo(false)
        const clave = `${lugar}-${cual}`
        setCambios(c => ({ ...c, [clave]: como(c[clave] ?? {}) }))
    }
    // Si la acción trae otras horas u otros talles, lo que se había tocado ya no vale; si no, se conserva.
    const hacer = () => cambiar(c => ({ hecho: !c.hecho, chips: ficha?.accion?.queda.chips ? undefined : c.chips }))
    const tocarChip = (k: number) => cambiar(c => {
        const n = c.chips?.[k] ?? 0, esHora = ficha?.chips?.[k].quedan === undefined
        return { ...c, chips: { ...c.chips, [k]: esHora && n ? 0 : n + 1 } }
    })
    // El botón desaparece al soltar: el foco pasa a la ficha para que el teclado siga andando.
    const soltar = () => { cambiar(c => ({ hecho: c.hecho })); fichaRef.current?.focus({ preventScroll: true }) }
    const siguienteUrgente = () => { const i = datos[lugar].findIndex(urge); if (i >= 0) tocar(i) }

    // Deslizar pasa a lo que sigue: de una habitación a otra o, si se está viendo el local entero, al otro negocio.
    const alApoyar = (e: PointerEvent) => { gesto.current = { x: e.clientX, y: e.clientY }; arrastro.current = false }
    const alSoltar = (e: PointerEvent) => {
        const g = gesto.current
        gesto.current = null
        if (!g) return
        const dx = e.clientX - g.x, dy = e.clientY - g.y
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.6) return
        arrastro.current = true
        const d = dx < 0 ? 1 : -1
        if (enDetalle) pasar(d)
        else if (paso === 'adentro') elegir(IDS[(IDS.indexOf(lugar) + d + IDS.length) % IDS.length])
    }
    const deslizar = { onPointerDown: alApoyar, onPointerUp: alSoltar, onPointerCancel: () => { gesto.current = null } }
    const conTecla = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && (paso === 'detalle' || paso === 'adentro')) { e.preventDefault(); subir() }
        else if (enDetalle && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); pasar(e.key === 'ArrowRight' ? 1 : -1) }
    }
    const adentro = paso === 'adentro' || paso === 'detalle'

    return (
        <Seccion id="acercate">
            <style>{CSS}</style>
            <Encabezado seccion="acercate" />
            <Reveal className="mt-8">
                {/* En el celular se deslizan; la del negocio que se está mirando queda siempre a la vista. */}
                <div ref={tira} className="ac-pestanas" role="group" aria-label="Qué negocio mirar">
                    {IDS.map(id => <button key={id} type="button" aria-pressed={id === lugar} onClick={() => elegir(id)} className="ac-pestana">{LUGARES[id].nombre}{id === lugar && solo && aLaVista && paso !== 'orbita' && paso !== 'mapa' && <i key={id} aria-hidden style={{ animationDuration: `${recorrido(id).reduce((t, p) => t + p.ms, 0)}ms` }} />}</button>)}
                </div>

                <div className="ac-todo" onKeyDown={conTecla}>
                <div ref={caja} className="ac-pantalla" data-paso={paso} data-lugar={lugar}>
                    <svg width="100%" height="100%" role="group" aria-label={paso === 'mapa' ? 'El mapa con los siete negocios' : `${LUGARES[lugar].cartel}, de muestra`} {...deslizar} onClickCapture={e => { if (arrastro.current) { arrastro.current = false; e.stopPropagation() } }}>
                        <g ref={mundo}>
                            <Ciudad />
                            <Luces />
                            {IDS.map(id => {
                                const { en } = LUGARES[id], aca = id === lugar, { Dibujo } = DIBUJOS[id]
                                return (
                                    <g key={id}>
                                        {/* Solo se dibujan el que se mira y el que se deja: los otros cinco no pesan. */}
                                        {(aca || id === antes) && <g className="ac-lugar" data-ve={(aca && paso !== 'orbita' && paso !== 'mapa') || (id === antes && paso === 'ciudad')} transform={`translate(${en.x} ${en.y}) scale(${en.escala})`}>
                                            <Dibujo datos={datos[id]} alTocar={tocar} cual={aca && enDetalle ? cual : null} abierto={aca && adentro} />
                                        </g>}
                                    </g>
                                )
                            })}
                            {/* Los carteles van últimos, así ningún local tapa a otro. En el mapa y en la ciudad se tocan para ir. */}
                            {IDS.map(id => {
                                const { en, cartel, nombre, corto } = LUGARES[id], aca = id === lugar, tocable = paso === 'mapa' || (paso === 'ciudad' && !aca)
                                return (
                                    <g key={id} className="ac-pin" data-ve={paso === 'mapa' || (paso === 'ciudad' && id !== antes) || (paso === 'ciudad' && aca)} data-toca={tocable} transform={`translate(${en.x + en.w * en.escala / 2} ${en.y - 15})`}
                                        role="button" tabIndex={tocable ? 0 : -1} aria-hidden={!tocable} aria-label={`Entrar a ${cartel}, ${nombre.toLowerCase()}`} onClick={() => elegir(id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(id) } }}>
                                        <g className="ac-pin-cuerpo">
                                            <rect x={-46} y={-38} width={92} height={62} fill="#fff" fillOpacity={0} />
                                            {aca && paso === 'ciudad' && <circle className="ac-onda" r={16} />}<circle className="ac-pin-punto" r={8} fill="#fff" /><circle r={3.8} fill="#2563eb" />
                                            <text y={-17} textAnchor="middle">{paso === 'ciudad' && aca ? cartel : corto ?? nombre}</text>
                                        </g>
                                    </g>
                                )
                            })}
                        </g>
                    </svg>

                    <div className="ac-mandos">
                        <button type="button" onClick={alternar} aria-label={solo ? 'Pausar el recorrido' : 'Seguir el recorrido'}>{solo ? <Pause size={16} fill="currentColor" strokeWidth={0} aria-hidden /> : <Play size={16} fill="currentColor" strokeWidth={0} aria-hidden />}</button>
                        {adentro && <button type="button" onClick={subir} aria-label={enDetalle ? 'Alejar' : 'Ver el mapa'}>{enDetalle ? <><ZoomOut size={16} aria-hidden /> <span className="ac-solo-compu">Alejar</span></> : <><Mapa size={16} aria-hidden /> Mapa</>}</button>}
                        {enDetalle && <div className="ac-flechas"><button type="button" onClick={() => pasar(-1)} aria-label="Ver la anterior"><ChevronLeft size={18} aria-hidden /></button><small>{cual + 1} de {cuantos}</small><button type="button" onClick={() => pasar(1)} aria-label="Ver la siguiente"><ChevronRight size={18} aria-hidden /></button></div>}
                        {paso === 'mapa' && <span>Tocá un negocio y entrá</span>}
                        {paso === 'adentro' && (faltan > 0
                            ? <button type="button" className="ac-faltan" onClick={siguienteUrgente}><b>{faltan}</b> {faltan === 1 ? 'pendiente' : 'pendientes'}</button>
                            : <span className="ac-listo"><Check size={16} aria-hidden /> Todo al día</span>)}
                    </div>
                </div>

                {/* La ficha: en la computadora flota al costado de lo que se mira; en el celular va debajo, con su lugar siempre reservado. */}
                <div ref={fichaRef} tabIndex={-1} className="ac-ficha" data-ve={!!ficha} aria-live={solo ? 'off' : 'polite'} {...deslizar}>
                    {ficha ? (
                        <>
                            <div className="ac-ficha-cab">
                                <div><h3>{ficha.titulo}</h3><p>{ficha.bajada}</p></div>
                                {ficha.estado && <span>{ficha.estado}</span>}
                            </div>
                            <p className="ac-ahora">{ficha.ahora}</p>
                            {ficha.pendiente && <p className="ac-pendiente">{ficha.pendiente}</p>}
                            {ficha.chips && <ul>{ficha.chips.map((c, k) => <li key={c.que}><button type="button" disabled={!c.si} aria-pressed={!!c.mia} aria-label={c.quedan === undefined ? `${c.que}, ${c.dice.toLowerCase()}. ${c.mia ? 'Soltar' : 'Reservar'}` : `Talle ${c.que}, ${c.dice.toLowerCase()}. Vender uno`} onClick={() => tocarChip(k)}><b>{c.que}</b>{c.dice}</button></li>)}</ul>}
                            {(ficha.accion || ficha.chips?.some(c => c.mia)) && <div className="ac-pasar">
                                {/* Un solo botón que cambia de texto: así el foco no se pierde al apretarlo. */}
                                {ficha.accion && <button type="button" className={ficha.hecho ? 'ac-deshacer' : 'ac-hacer'} onClick={hacer}>{ficha.hecho ? <><Undo2 size={16} aria-hidden /> Deshacer</> : ficha.accion.boton}</button>}
                                {ficha.chips?.some(c => c.mia) && <button type="button" className="ac-deshacer" onClick={soltar}>{ficha.chips.some(c => c.mia && c.quedan === undefined) ? 'Soltar la hora' : 'Devolver'}</button>}
                            </div>}
                        </>
                    ) : <><p className="ac-vacia">{paso === 'mapa' || paso === 'orbita' ? 'Siete negocios de muestra. Tocá uno en el mapa o elegilo arriba.' : faltan > 0 ? `${LUGARES[lugar].resumen} ${LUGARES[lugar].pista}.` : 'Quedó todo al día. Así de corto es en el panel de verdad.'}</p>{adentro && <button type="button" className="ac-pestana ac-uno" onClick={() => (faltan > 0 ? siguienteUrgente() : tocar(0))}>{faltan > 0 ? 'Resolver lo pendiente' : 'Ver de a uno'}</button>}</>}
                </div>
                </div>

                <p className="mt-6 text-center text-[13.5px] text-slate-400">
                    {hizoAlgo ? 'Es una muestra: no se guardó nada.' : 'Son negocios de muestra.'} {abre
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
.ac-pantalla svg { display: block; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
.ac-pantalla .ac-mandos svg { touch-action: auto; }
.ac-aviso { pointer-events: none; }
.ac-pestana { position: relative; overflow: hidden; }
.ac-pestana > i { position: absolute; left: 0; bottom: 0; width: 100%; height: 3px; background: #3b82f6; transform-origin: left; animation: acCorre linear both; }
@keyframes acCorre { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.ac-todo { position: relative; }
/* geometricPrecision: el navegador no recalcula cada letra en cada cuadro del zoom. */
.ac-pantalla text { font-family: inherit; text-rendering: geometricPrecision; }
.ac-mapa { transition: opacity 700ms ease; }
.ac-planeta { transition: opacity 700ms ease, visibility 0s; }
/* De cerca no se ven: se sacan, así la cámara no los redibuja en cada cuadro. */
.ac-pantalla:not([data-paso=orbita]) .ac-planeta { opacity: 0; visibility: hidden; transition: opacity 1100ms ease 300ms, visibility 0s 1500ms; }
.ac-pantalla[data-paso=orbita] .ac-mapa { opacity: .55; }
.ac-pantalla:is([data-paso=frente], [data-paso=adentro], [data-paso=detalle]) .ac-mapa { opacity: 0; visibility: hidden; transition: opacity 600ms ease, visibility 0s 600ms; }
.ac-lugar { opacity: 0; visibility: hidden; transition: opacity 500ms ease, visibility 0s 500ms; }
.ac-lugar[data-ve=true] { opacity: 1; visibility: visible; transition: opacity 400ms ease; }
.ac-pin { opacity: 0; visibility: hidden; outline: none; }
.ac-pin[data-ve=true] { opacity: 1; visibility: visible; transition: opacity 400ms ease; }
.ac-pin[data-toca=true] { cursor: pointer; }
.ac-pin[data-toca=false] { pointer-events: none; }
.ac-pin-cuerpo { transform: scale(var(--ac-pin, 1)); }
.ac-pin text { font-size: 14px; font-weight: 750; fill: #fff; paint-order: stroke; stroke: #050a1c; stroke-width: 5px; stroke-linejoin: round; }
.ac-pin-punto { stroke: #3b82f6; stroke-opacity: .45; stroke-width: 9px; }
.ac-pin[data-toca=true]:is(:hover, :focus-visible) .ac-pin-punto { stroke-opacity: .9; stroke-width: 12px; }
.ac-pin[data-toca=true]:is(:hover, :focus-visible) text { fill: #bfdbfe; }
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

.ac-mandos { position: absolute; left: 14px; right: 14px; bottom: 14px; pointer-events: none; display: flex; align-items: center; gap: 8px; color: #fff; font-size: 13.5px; font-weight: 600; }
.ac-mandos > * , .ac-flechas > button { pointer-events: auto; }
.ac-mandos > span { pointer-events: none; }
.ac-flechas { display: inline-flex; align-items: center; margin-left: auto; border-radius: 999px; background: rgba(5,10,28,.86); }
.ac-flechas small { min-width: 52px; text-align: center; font-size: 13px; font-variant-numeric: tabular-nums; }
@media (max-width: 859px) { .ac-solo-compu { display: none; } }
@media (min-width: 860px) { .ac-flechas { margin-left: 0; } }
.ac-mandos button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 44px; height: 44px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(147,197,253,.28); background: rgba(5,10,28,.86); color: #fff; cursor: pointer; }
.ac-mandos button:hover { background: #14245a; }
.ac-mandos > span { display: inline-flex; align-items: center; gap: 7px; min-height: 44px; padding: 0 16px; border-radius: 999px; background: rgba(5,10,28,.86); }
.ac-mandos .ac-faltan { background: #2563eb; border-color: #93c5fd; }
.ac-mandos .ac-faltan:hover { background: #1d4ed8; }
.ac-faltan b { display: grid; place-items: center; min-width: 22px; height: 22px; border-radius: 999px; background: #fff; color: #1d4ed8; font-size: 13px; }

.ac-ficha { position: relative; outline: none; min-height: 236px; margin-top: 12px; padding: 20px; border-radius: 18px; border: 1px solid var(--oc-panel-bd); background: var(--oc-panel); color: var(--oc-text); }
.ac-ficha h3 { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
.ac-ficha p { font-size: 15px; line-height: 1.45; color: var(--oc-text-2); }
.ac-ficha-cab { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
.ac-ficha-cab > span { flex-shrink: 0; padding: 5px 11px; border-radius: 999px; background: var(--oc-accent-soft); border: 1px solid var(--oc-accent-bd); color: var(--oc-accent); font-size: 13px; font-weight: 700; }
.ac-ficha .ac-ahora { margin-top: 12px; font-size: 16px; font-weight: 600; color: var(--oc-text); }
.ac-ficha .ac-pendiente { margin-top: 4px; font-weight: 600; color: var(--oc-accent); }
.ac-ficha ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(46px, 1fr)); gap: 6px; margin-top: 14px; }
.ac-ficha li button { display: grid; gap: 1px; width: 100%; min-height: 48px; padding: 6px 3px; border-radius: 10px; border: 1px solid var(--oc-card-bd); background: none; text-align: center; font-size: 12.5px; color: var(--oc-text-3); }
.ac-ficha li b { font-size: 14px; color: inherit; }
.ac-ficha li button:enabled { border-color: #3b82f6; background: var(--oc-accent-soft); color: var(--oc-text); cursor: pointer; }
.ac-ficha li button:enabled:hover { border-color: #93c5fd; }
.ac-ficha li button[aria-pressed=true] { background: #2563eb; border-color: #2563eb; color: #fff; }
.ac-ficha li button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
.ac-pasar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 14px; }
.ac-pasar button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 44px; height: 44px; border-radius: 999px; border: 1px solid var(--oc-ghost-bd); background: var(--oc-ghost-bg); color: var(--oc-text); font-size: 14.5px; font-weight: 700; cursor: pointer; }
.ac-pasar button:hover { background: var(--oc-ghost-hover); }
.ac-pasar .ac-hacer { padding: 0 18px; border-color: #2563eb; background: #2563eb; color: #fff; }
.ac-pasar .ac-hacer:hover { background: #1d4ed8; }
.ac-pasar .ac-hacer:active { transform: scale(.97); }
.ac-pasar .ac-deshacer { padding: 0 16px; }
.ac-vacia { max-width: 34ch; }
.ac-uno { margin-top: 16px; }

@media (max-width: 859px) { .ac-pasar .ac-hacer { flex: 1 1 100%; max-width: 100%; } .ac-pasar button { height: 48px; } }
@media (min-width: 860px) {
  .ac-pantalla { height: min(600px, 68vh); }
  .ac-ficha { position: absolute; right: 22px; bottom: 66px; width: 340px; min-height: 0; margin: 0; background: rgba(5,10,28,.92); --oc-text: #fff; --oc-text-2: rgba(203,213,225,.9); --oc-text-3: #94a3b8; --oc-accent: #93c5fd; --oc-accent-soft: rgba(59,130,246,.18); --oc-accent-bd: rgba(147,197,253,.35); --oc-card-bd: rgba(147,197,253,.2); --oc-ghost-bg: rgba(147,197,253,.1); --oc-ghost-bd: rgba(147,197,253,.3); --oc-ghost-hover: rgba(147,197,253,.22); opacity: 0; visibility: hidden; transform: translateY(12px); transition: opacity 300ms ease, transform 400ms cubic-bezier(.16,1,.3,1), visibility 0s 300ms; }
  .ac-ficha[data-ve=true] { opacity: 1; visibility: visible; transform: none; transition: opacity 400ms ease 500ms, transform 500ms cubic-bezier(.16,1,.3,1) 500ms; }
}
.ac-pantalla[data-viaja] :is(.ac-juega, .ac-pelota, .ac-entrena, .ac-corta, .ac-cae) { animation: none; }
@media (prefers-reduced-motion: reduce) { .ac-pantalla .ac-pin .ac-onda, .ac-juega, .ac-pelota, .ac-entrena, .ac-corta, .ac-cae, .ac-van { animation: none; } .ac-van { offset-distance: 45%; } .ac-lugar, .ac-mapa, .ac-fachada, .ac-ficha, .ac-pin { transition: none !important; } }
`
