// Opción 3 · «¿Qué tenés?». La portada pregunta una sola cosa y después habla nada más que de ese negocio: el lío de hoy, lo
// que ve quien compra y lo que ve quien atiende, en un teléfono que queda clavado mientras se scrollea. Los otros cinco siguen
// a un toque. Lo elegido viaja en la dirección (?soy=gimnasio): un anuncio para gimnasios puede caer directo acá.
import { useRef, useState, type CSSProperties } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { DIAS_GRATIS } from '@/modules/landing/components/v2/whatsappOrbita'
import { BotonPausa, Clip, useReproduccion } from './Clip'
import { NEGOCIOS, rutaClip, type IdNegocio, type Negocio } from './datos'
import { Arranque, CSS_OPCIONES, Empezar, Estado, Precios, Preguntas, WhatsappDesdePrecios, useAbiertos } from './piezas'
import { Saludo } from './Saludo'
import { useAncho } from './useAncho'
import { entre, useAlScrollear } from './usePaso'

const ORDEN: IdNegocio[] = ['tienda', 'turnos', 'gimnasio', 'alquileres', 'traslados', 'pos']
const esNegocio = (x: unknown): x is IdNegocio => typeof x === 'string' && (ORDEN as string[]).includes(x)

/** El lío de hoy: los mensajes sin contestar o la libreta. Son ejemplos escritos acá, no conversaciones de nadie. */
type Lio = { es: 'chat'; con: string; lineas: { t: string; h: string }[] } | { es: 'libreta'; con: string; lineas: { t: string; h: string; tachado?: boolean }[] }
interface Cuento { lio: Lio; hoy: [string, string]; ellos: [string, string]; vos: [string, string] }
const CUENTOS: Record<IdNegocio, Cuento> = {
    tienda: {
        lio: { es: 'chat', con: 'Mensajes de hoy', lineas: [{ t: 'Hola! Precio?', h: '10:12' }, { t: 'Hay en talle 38?', h: '10:40' }, { t: 'Precio del pantalón verde', h: '11:03' }, { t: 'Tenés más colores?', h: '11:15' }, { t: 'Hola, precio?', h: '11:16' }, { t: '??', h: '13:50' }, { t: 'Me guardás uno?', h: '14:20' }, { t: 'Precio porfa', h: '15:02' }, { t: 'Ya compré, gracias', h: '15:40' }] },
        hoy: ['Contestás «precio» todo el día.', 'Y el que esperó tres horas ya le compró a otro.'],
        ellos: ['El precio ya está ahí.', 'Mandás tu enlace. Ven fotos, talles y cuánto sale, y el pantalón va al carrito.'],
        vos: ['Ves qué pedidos hay que confirmar.', 'También lo que se está por acabar y cuánto vendiste en la semana.'],
    },
    turnos: {
        lio: { es: 'chat', con: 'Mensajes de hoy', lineas: [{ t: 'Hola, tenés turno hoy?', h: '09:20' }, { t: 'Y mañana a la tarde?', h: '09:48' }, { t: 'Me anotás con Martín?', h: '10:05' }, { t: 'Al final no llego, perdón', h: '10:31' }, { t: 'Cuánto sale corte y barba?', h: '10:33' }, { t: 'Hola?', h: '12:10' }, { t: 'El viernes tenés algo?', h: '12:44' }, { t: 'Paso ahora?', h: '13:05' }, { t: 'Bueno, voy a otro', h: '13:30' }] },
        hoy: ['Dejás la tijera para mirar el teléfono.', 'Y el que canceló a último momento te dejó el hueco.'],
        ellos: ['Reservan sin llamarte.', 'Mandás tu link. Eligen qué se hacen, con quién y la hora. Si pedís seña, la pagan con Mercado Pago.'],
        vos: ['El día entero, de un vistazo.', 'Quién está en el sillón, quién sigue y qué huecos te quedan para ofrecer.'],
    },
    gimnasio: {
        lio: { es: 'libreta', con: 'Cuotas', lineas: [{ t: 'Valentina', h: 'pagó', tachado: true }, { t: 'Camila (¿octubre?)', h: 'debe' }, { t: 'Lautaro', h: 'pagó', tachado: true }, { t: 'el alto de las 7', h: '???' }, { t: 'Brenda, 3 por semana', h: 'vence' }, { t: 'Mateo', h: 'preguntar' }, { t: 'los de pilates', h: '¿?' }, { t: 'Agustina, efectivo', h: 'pagó', tachado: true }, { t: 'hermano de Juan', h: 'debe 2' }, { t: 'hacer lista nueva', h: '!!' }] },
        hoy: ['La cuota se cobra de memoria.', 'Y la clase de las 7 tiene doce anotados para diez lugares.'],
        ellos: ['Se anotan solos, con cupo.', 'Ven cuántos lugares quedan. Si está completa, entran a la lista de espera.'],
        vos: ['Sabés a quién se le vence la cuota.', 'Con nombre, teléfono y fecha. También quién está al día y cuánto viene cada uno.'],
    },
    alquileres: {
        lio: { es: 'libreta', con: 'Jueves', lineas: [{ t: '19 h, los de siempre', h: 'C1' }, { t: '20 h, Juan (¿seña?)', h: 'C2' }, { t: '21 h, Mateo', h: 'C1', tachado: true }, { t: '21 h, Camila', h: 'C1' }, { t: 'llamar a Agustina', h: '!!' }, { t: '22 h, ¿libre?', h: '' }, { t: 'Beto debe el lunes', h: '$' }, { t: 'viernes: ver atrás', h: '' }, { t: 'torneo, ¿qué día?', h: '¿?' }] },
        hoy: ['Todo está en el cuaderno.', 'Y el cuaderno quedó en la cancha. Te preguntan si hay lugar y tenés que ir a mirar.'],
        ellos: ['Ven qué está libre y reservan.', 'Eligen la cancha y la hora con el precio a la vista. Si alquilás cabañas, eligen las noches.'],
        vos: ['Abrís el panel y ves quién llega.', '«A las 17 llega Juan a la Cancha 1.» Qué te queda libre y, al lado, quién te debe.'],
    },
    traslados: {
        lio: { es: 'chat', con: 'Mensajes de hoy', lineas: [{ t: 'Buenas, cuánto al aeropuerto?', h: '07:55' }, { t: 'Somos 4 con valijas', h: '07:56' }, { t: 'Quanto custa até as Cataratas?', h: '08:30' }, { t: 'Tenés foto del auto?', h: '08:41' }, { t: 'Hola, sigue ahí?', h: '09:10' }, { t: 'Ya conseguimos, gracias', h: '09:32' }, { t: 'Oi, tem van para 8?', h: '10:15' }, { t: 'Cuánto a Ciudad del Este?', h: '10:20' }, { t: 'Hola?', h: '11:05' }] },
        hoy: ['Manejás o contestás. Las dos, no.', 'Y el que pregunta cuánto sale no espera a que estaciones.'],
        ellos: ['Ven el viaje y recién ahí te escriben.', 'Cada destino tiene su página, también en portugués y en inglés con el plan Avanzado. No se cobra ahí: el viaje lo cerrás vos.'],
        vos: ['Sabés qué destino te trae gente.', 'Cuántos tocaron Llamar o WhatsApp, y desde qué página.'],
    },
    pos: {
        lio: { es: 'libreta', con: 'Fiado', lineas: [{ t: 'Rosa 3.º B', h: '9.400' }, { t: 'Beto, taller', h: '22.100' }, { t: 'Beto (pagó algo)', h: '¿?' }, { t: 'la señora del perro', h: '1.500' }, { t: 'Rosa, lo de ayer', h: '¿?' }, { t: 'faltan 2.000 en caja', h: '!!' }, { t: 'el de la moto', h: '3.200' }, { t: 'Marta (ya pagó)', h: '4.000', tachado: true }, { t: '¿quién anotó esto?', h: '700' }, { t: 'sumar todo', h: '...' }] },
        hoy: ['La caja nunca da justo.', 'Y el fiado está en una libreta que entendés vos solo.'],
        ellos: ['Cobrás y te dice el vuelto.', 'Efectivo, QR, tarjeta o fiado. Sin internet seguís vendiendo; el QR de Mercado Pago sí necesita señal.'],
        vos: ['Quién te debe y si falta plata.', 'El fiado con nombre. Y a la noche contás el cajón y te dice si está justo, si falta o si sobra.'],
    },
}

/** `van`: cuántos renglones entraron. Llegan de a uno con el scroll, hasta que no se aguanta más. */
function PantallaDelLio({ lio, van }: { lio: Lio; van: number }) {
    return (
        <div className="ln-lio" data-es={lio.es}>
            <p>{lio.con}</p>
            <ul>{lio.lineas.map((l, i) => <li key={i} data-ve={i < van} data-tachado={'tachado' in l && l.tachado}><span>{l.t}</span><small>{l.h}</small></li>)}</ul>
        </div>
    )
}

/** El pie toma el color del negocio elegido. Está afuera de esta página (PaginaV2), por eso va con sus propias variables. */
const pieDe = (n: Negocio) => {
    const tinta = n.color.claro ? '#ffffff' : '#0b1230'
    return `.oc-page > footer { background: ${n.color.pared}; --oc-panel: transparent; --oc-card-bd: transparent; ${['', '-2', '-3', '-4'].map(x => `--oc-text${x}: ${tinta};`).join(' ')} --oc-title-2: ${tinta}; --oc-accent: ${tinta}; }`
}
const MANUSCRITA = 'https://fonts.googleapis.com/css2?family=Caveat+Brush&display=swap'

export function TuNegocio() {
    const router = useRouter()
    const { abierto } = useAbiertos()
    const elegido = esNegocio(router.query.soy) ? router.query.soy : null
    const id: IdNegocio = elegido ?? 'tienda'
    const n = NEGOCIOS[id], c = CUENTOS[id]
    const escena = useRef<HTMLDivElement>(null)
    const titulo = useRef<HTMLHeadingElement>(null)
    const salida = useRef<HTMLDivElement>(null)
    const [paso, setPaso] = useState(0)
    const [van, setVan] = useState(3)
    const r = useReproduccion()
    const enCompu = useAncho('(min-width: 960px)')

    useAlScrollear(() => {
        if (!escena.current) return
        const caja = escena.current.getBoundingClientRect()
        const p = -caja.top / (caja.height - window.innerHeight)
        const nuevo = Math.min(2, Math.floor(entre(p) * 3))
        if (nuevo !== paso) setPaso(nuevo)
        // Tres ya están cuando el teléfono asoma; los demás, hasta un poco antes de pasar a la parte que sigue.
        const llegaron = 3 + Math.round(entre((p + 0.08) / 0.32) * 7)
        if (llegaron !== van) setVan(llegaron)
    })

    const elegir = (x: IdNegocio) => void router.replace({ pathname: router.pathname, query: { ...router.query, soy: x } }, undefined, { shallow: true, scroll: false })
    const irAlPaso = (i: number) => {
        if (!escena.current) return
        // Con menos movimiento no hay escena clavada: las pantallas están una abajo de la otra.
        const pantalla = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? escena.current.querySelectorAll('.ln-pantallas > div, .ln-compu')[i] : null
        if (pantalla) { pantalla.scrollIntoView({ block: 'center' }); return }
        const caja = escena.current.getBoundingClientRect()
        window.scrollTo({ top: caja.top + window.scrollY + (caja.height - window.innerHeight) * (i / 3 + 0.12) })
    }
    const verOtro = (x: IdNegocio) => { elegir(x); escena.current?.scrollIntoView(); titulo.current?.focus({ preventScroll: true }) }
    const pasos = [c.hoy, c.ellos, c.vos]
    const rotulos = ['Hoy', n.clips[0].rotulo, n.clips[1].rotulo]

    return (
        <div className="lo ln" style={{ '--pared': n.color.pared, '--letrero': n.color.letrero, '--letra': n.color.letra, '--tinta': n.color.claro ? '#fff' : '#0b1230' } as CSSProperties}>
            <Head><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href={MANUSCRITA} /></Head>
            <style>{CSS_OPCIONES + CSS + pieDe(n) + (elegido ? '.oc-page > header { background: #0b1230 !important; }' : '')}</style>
            <header className="ln-hero" data-elegido={!!elegido}>
                <Saludo />
                <h1 aria-live="polite">{elegido ? <><span>Tengo</span> <span key={id} className="ln-un">{n.un}.</span></> : '¿Qué negocio tenés?'}</h1>
                <p>Órbita es el sistema para vender, dar turnos, alquilar y cobrar desde el celular. Tocá el tuyo y te mostramos cómo sería.</p>
                <div className="ln-elegir" role="group" aria-label="Qué negocio tenés">
                    {ORDEN.map(x => (
                        <button key={x} type="button" aria-pressed={x === elegido} onClick={() => { elegir(x); requestAnimationFrame(() => requestAnimationFrame(() => salida.current?.scrollIntoView({ block: 'nearest' }))) }} style={{ '--pared': NEGOCIOS[x].color.pared, '--tinta': NEGOCIOS[x].color.claro ? '#fff' : '#0b1230' } as CSSProperties}>
                            <b>{NEGOCIOS[x].comun}</b><small>{NEGOCIOS[x].para}</small><Estado abierto={abierto(x)} />
                        </button>
                    ))}
                </div>
                {!elegido && <Arranque />}
                {elegido && (
                    <div ref={salida} className="ln-salida" data-claro={n.color.claro}>
                        {abierto(id) && <a href={n.alta} className="lo-boton">{n.crear}</a>}
                        <button type="button" className={abierto(id) ? 'lo-link' : 'lo-boton'} onClick={() => { escena.current?.scrollIntoView(); titulo.current?.focus({ preventScroll: true }) }}>Ver cómo funciona</button>
                        {abierto(id) && <p>{DIAS_GRATIS} días gratis, sin tarjeta.</p>}
                    </div>
                )}
            </header>

            <div ref={escena} id="negocios" className="ln-escena" data-paso={paso}>
                <div className="ln-clavada">
                    <div className="ln-textos">
                        <p className="ln-letrero">{n.comun}</p>
                        <div className="ln-pasos">
                            {pasos.map(([t, x], i) => (
                                <div key={i} className="ln-paso" data-va={i === paso}>
                                    <h2 ref={i === 0 ? titulo : undefined} tabIndex={i === 0 ? -1 : undefined}>{t}</h2><p>{x}</p>
                                </div>
                            ))}
                        </div>
                        <div className="ln-control" role="group" aria-label="Las tres partes">
                            {rotulos.map((x, i) => <button key={i} type="button" className="lo-solapa" aria-pressed={i === paso} onClick={() => irAlPaso(i)}>{x}</button>)}
                            <BotonPausa r={{ ...r, cambiar: () => { r.cambiar(); if (!r.quiere && paso === 0) irAlPaso(1) } }} de={n.nombre} />
                        </div>
                    </div>
                    <div className="ln-aparatos" key={id}>
                        {enCompu && <div className="lo-pant ln-compu" data-va={paso === 2}><Clip clip={n.clips[1]} formato="compu" r={r} activo={paso === 2} /></div>}
                        <div className="lo-tel ln-tel">
                            <div className="ln-pantallas">
                                <div data-va={paso === 0}><PantallaDelLio lio={c.lio} van={van} /></div>
                                <div data-va={paso === 1}><Clip clip={n.clips[0]} formato="celu" r={r} activo={paso === 1} /></div>
                                {!enCompu && <div data-va={paso === 2}><Clip clip={n.clips[1]} formato="celu" r={r} activo={paso === 2} /></div>}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <section className="ln-trae">
                <h2>Esto es lo que trae.</h2>
                <dl>{n.trae.map(x => <div key={x.titulo}><dt>{x.titulo}</dt><dd>{x.texto}</dd></div>)}</dl>
                <Empezar n={n} abierto={abierto(id)} claro={n.color.claro} />
            </section>

            <Precios de={id} className="ln-papel" />

            <section className="ln-otros">
                <h2>¿Tenés otra cosa?</h2>
                <ul>
                    {ORDEN.filter(x => x !== id).map(x => (
                        <li key={x}>
                            <button type="button" onClick={() => verOtro(x)} style={{ '--pared': NEGOCIOS[x].color.pared, '--tinta': NEGOCIOS[x].color.claro ? '#fff' : '#0b1230' } as CSSProperties}>
                                {/* eslint-disable-next-line @next/next/no-img-element -- la portada de un video propio, ya en el tamaño justo */}
                                <img src={rutaClip(NEGOCIOS[x].clips[1].archivo, 'celu').portada} alt="" width={540} height={1080} loading="lazy" />
                                <span><b>{NEGOCIOS[x].comun}</b><span>{CUENTOS[x].vos[0]}</span><small>{abierto(x) ? 'Se crea hoy' : 'Próximamente'}</small></span>
                            </button>
                        </li>
                    ))}
                </ul>
            </section>

            <Preguntas />
            <section className="ln-fin">
                <h2>Tu negocio, en órbita.</h2>
                <Empezar n={n} abierto={abierto(id)} claro={n.color.claro} />
            </section>
            <WhatsappDesdePrecios />
        </div>
    )
}

const CSS = `
.ln-hero { min-height: 100svh; display: grid; grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: start; gap: 20px; padding: 88px var(--lo-margen) 36px; }
.ln-hero { transition: background-color 400ms ease; }
/* La respuesta pinta la página: de acá al pie, todo es del color de ese negocio. */
.ln-hero[data-elegido=true] { background: var(--pared); color: var(--tinta); --oc-text: var(--tinta); }
.ln-hero[data-elegido=true] .ln-elegir button[aria-pressed=true] { background: #fff; color: #0b1230; }
.ln-salida p { flex-basis: 100%; font-size: 16px; }
.ln-hero h1 { font-size: clamp(46px, 9.6vw, 156px); color: var(--oc-text); }
.ln-un { display: inline-block; animation: lnEntra 520ms cubic-bezier(.16,1,.3,1); }
@keyframes lnEntra { from { transform: translateY(.35em); opacity: 0; } }
.ln-hero > p { max-width: 46ch; font-size: clamp(18px, 1.6vw, 22px); line-height: 1.4; color: var(--oc-text); }
.ln-elegir { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; width: 100%; margin-top: 6px; }
.ln-elegir button { display: grid; align-content: start; gap: 5px; padding: 13px 15px; border: 0; border-radius: 16px; background: #1b2860; color: #fff; text-align: left; transition: background-color 180ms ease, color 180ms ease, transform 180ms ease; }
.ln-elegir button:hover { background: #2c3f92; transform: translateY(-2px); }
.ln-elegir button[aria-pressed=true] { background: var(--pared); color: var(--tinta); }
.ln-elegir button[aria-pressed=true] .lo-estado { color: inherit; }
.ln-elegir b { font-size: 18px; line-height: 1.12; letter-spacing: -0.01em; }
.ln-elegir small { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-size: 14px; line-height: 1.3; }
.ln-salida { scroll-margin-bottom: 28px; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 26px; margin-top: 6px; color: var(--oc-text); }
@media (min-width: 900px) { .ln-elegir { grid-template-columns: repeat(6, minmax(0, 1fr)); } .ln-elegir button { padding: 18px; grid-template-rows: auto 1fr auto; } .ln-elegir small { display: block; font-size: 15px; } }

/* La escena toma el color de cada negocio. En el celular el teléfono asoma y el texto va abajo, sobre la misma pared. */
.ln-escena { height: 330svh; background: var(--pared); color: var(--tinta); transition: background-color 400ms ease; }
.ln-clavada { position: sticky; top: 0; height: 100svh; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; overflow: hidden; overflow: clip; }
.ln-aparatos { order: -1; display: grid; justify-items: center; align-items: start; min-height: 0; padding-top: 80px; }
.ln-tel { width: clamp(230px, calc((100svh - 304px) / 2), 320px); }
.ln-pantallas { position: relative; aspect-ratio: 1 / 2; border-radius: 31px; overflow: hidden; }
.ln-pantallas > div { position: absolute; inset: 0; opacity: 0; transform: translateY(5%); transition: opacity 360ms ease, transform 520ms cubic-bezier(.16,1,.3,1); }
.ln-pantallas > div[data-va=true] { opacity: 1; transform: none; z-index: 1; }
.ln-textos { position: relative; z-index: 2; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 16px var(--lo-margen) 16px; background: var(--pared); transition: background-color 400ms ease; }
.ln-letrero { display: none; }
.ln-pasos { display: grid; }
.ln-paso { grid-area: 1 / 1; display: grid; gap: 8px; align-content: start; opacity: 0; transform: translateY(18px); transition: opacity 220ms ease, transform 480ms cubic-bezier(.16,1,.3,1); }
.ln-paso[data-va=true] { opacity: 1; transform: none; transition: opacity 360ms ease 80ms, transform 480ms cubic-bezier(.16,1,.3,1) 80ms; }
.ln-paso h2 { font-size: clamp(28px, 4.6vw, 76px); outline: none; box-shadow: none; }
.ln-paso p { font-size: clamp(17px, 1.6vw, 22px); line-height: 1.38; max-width: 40ch; }
.ln-control { display: flex; gap: 4px; padding: 4px; border-radius: 999px; background: #060a1c; max-width: 440px; }
@media (min-width: 960px) {
  .ln-clavada { grid-template: minmax(0, 1fr) / minmax(0, 5fr) minmax(0, 7fr); align-items: center; gap: 4vw; padding: 90px var(--lo-margen) 40px; }
  .ln-aparatos { order: 0; height: 100%; align-items: center; padding: 0; }
  .ln-tel { width: min(calc((100svh - 150px) / 2), 380px); grid-area: 1 / 1; transition: transform 700ms cubic-bezier(.16,1,.3,1), opacity 300ms ease; }
  .ln-escena[data-paso='2'] .ln-tel { transform: translateX(-60%) scale(.9); opacity: 0; }
  .ln-compu { grid-area: 1 / 1; width: 100%; opacity: 0; transform: translateX(14%); transition: opacity 420ms ease, transform 700ms cubic-bezier(.16,1,.3,1); }
  .ln-compu[data-va=true] { opacity: 1; transform: none; }
  .ln-textos { gap: 26px; padding: 0; }
  .ln-letrero { display: block; justify-self: start; padding: 10px 18px 11px; background: var(--letrero); color: var(--letra); font-size: 20px; font-weight: 750; line-height: 1.1; }
  .ln-paso { gap: 16px; }
}
@media (max-width: 959px) and (max-height: 720px) { .ln-aparatos { padding-top: 74px; } .ln-paso h2 { font-size: 25px; } .ln-paso p { font-size: 16px; } }

.ln-lio { height: 100%; padding: 26px 16px; font-size: 16px; }
.ln-lio > p { font-size: 21px; font-weight: 750; letter-spacing: -0.02em; margin-bottom: 18px; }
.ln-lio { overflow: hidden; }
.ln-lio ul { display: grid; gap: 9px; }
.ln-lio li { opacity: 0; transform: translateY(14px); transition: opacity 260ms ease, transform 380ms cubic-bezier(.16,1,.3,1); }
.ln-lio li[data-ve=true] { opacity: 1; transform: none; }
.ln-lio li { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.ln-lio[data-es=chat] { background: #e6ecf5; color: #0b1230; }
.ln-lio[data-es=chat] li { width: fit-content; max-width: 94%; padding: 10px 14px; background: #fff; border-radius: 4px 16px 16px 16px; line-height: 1.25; }
.ln-lio small { font-size: 13px; color: #4a5878; flex-shrink: 0; }
.ln-lio[data-es=libreta] { background: repeating-linear-gradient(#fdfdf6 0 41px, #b9cdea 41px 43px); color: #1b2a6b; padding-top: 14px; font-family: "Caveat Brush", "Segoe Print", "Bradley Hand", cursive; }
.ln-lio[data-es=libreta] > p { font-size: 27px; font-weight: 400; letter-spacing: 0; line-height: 43px; margin: 0; }
.ln-lio[data-es=libreta] ul { gap: 0; }
.ln-lio[data-es=libreta] li { height: 43px; line-height: 43px; font-size: 21px; white-space: nowrap; }
.ln-lio[data-es=libreta] small { font-size: 21px; color: #a3122b; }
.ln-lio li[data-tachado=true] { text-decoration: line-through; }

.ln-trae { background: var(--pared); color: var(--tinta); display: grid; grid-template-columns: minmax(0, 1fr); gap: 40px; padding: clamp(80px, 10vw, 160px) var(--lo-margen); }
.ln-trae h2, .ln-otros h2 { font-size: clamp(38px, 6vw, 96px); max-width: 16ch; }
.ln-trae dl { display: grid; gap: 32px; }
.ln-trae dt { font-size: clamp(24px, 2.4vw, 36px); font-weight: 750; letter-spacing: -0.03em; line-height: 1.1; }
.ln-trae dd { margin-top: 10px; font-size: 18px; line-height: 1.5; max-width: 38ch; }
@media (min-width: 900px) { .ln-trae dl { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5vw; } }

/* Los precios, en la misma hoja de la libreta, ya prolija. */
.ln-papel { background: repeating-linear-gradient(#fdfdf6 0 41px, #cfdcf1 41px 43px); color: #1b2a6b; }
.ln-papel h2 { font-family: "Caveat Brush", "Segoe Print", cursive; font-weight: 400; letter-spacing: 0; }
.ln-papel .lo-boton { background: #1b2a6b; }

.ln-otros { background: #0b1230; color: #fff; display: grid; grid-template-columns: minmax(0, 1fr); gap: 34px; padding: clamp(80px, 9vw, 140px) var(--lo-margen); }
.ln .lo-preguntas { background: var(--pared); color: var(--tinta); }
.ln-otros ul { display: grid; gap: 10px; }
.ln-otros button { width: 100%; height: 100%; display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 18px; align-items: start; height: 156px; padding: 20px 20px 0; border: 0; border-radius: 20px; background: var(--pared); color: var(--tinta); text-align: left; overflow: hidden; transition: transform 200ms cubic-bezier(.16,1,.3,1); }
.ln-otros button:hover { transform: translateY(-3px); }
.ln-otros img { width: 100%; height: auto; border: 4px solid #060a1c; border-radius: 14px; }
.ln-otros b { display: block; font-size: 25px; font-weight: 800; letter-spacing: -0.03em; line-height: 1.02; margin-bottom: 8px; }
.ln-otros span span { display: block; font-size: 17px; line-height: 1.25; }
.ln-otros small { display: block; margin-top: 6px; font-size: 15px; font-weight: 750; }
@media (min-width: 900px) { .ln-otros ul { grid-template-columns: repeat(5, minmax(0, 1fr)); } .ln-otros button { grid-template-columns: minmax(0, 1fr); height: 440px; max-height: none; align-content: start; } .ln-otros button > span { order: -1; min-height: 142px; } }
.ln-fin { background: var(--pared); color: var(--tinta); display: grid; grid-template-columns: minmax(0, 1fr); gap: 34px; justify-items: start; padding: clamp(40px, 6vw, 90px) var(--lo-margen) clamp(70px, 8vw, 120px); }
.ln-fin h2 { font-size: clamp(56px, 12.4vw, 208px); }

@media (prefers-reduced-motion: reduce) {
  .ln-lio li { opacity: 1; transform: none; } .ln-pantallas .ln-lio { height: auto !important; }
  .ln-escena { height: auto; } .ln-clavada { position: static; height: auto; display: block; padding-bottom: 40px; }
  .ln-textos { padding: 84px var(--lo-margen) 24px; } .ln-pasos { display: block; } .ln-paso { opacity: 1; transform: none; margin-bottom: 26px; }
  .ln-aparatos { display: grid; height: auto; gap: 20px; padding: 0 var(--lo-margen); } .ln-tel, .ln-compu { grid-area: auto; width: min(100%, 340px); opacity: 1 !important; transform: none !important; } .ln-compu { width: 100%; }
  .ln-pantallas { aspect-ratio: auto; display: grid; gap: 14px; border-radius: 0; overflow: visible; } .ln-pantallas > div { position: static; opacity: 1; transform: none; } .ln-pantallas .ln-lio { height: 340px; }
}
`
