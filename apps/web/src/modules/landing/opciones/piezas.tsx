// Lo que comparten las tres opciones: qué se puede crear hoy, los botones, los precios, las preguntas y el CSS de base.
//
// Precios y preguntas son propios y no los de la portada de hoy (v2/Cierre.tsx): aquellos hablan solo de la tienda, dicen «Más
// elegido» sin clientes que lo respalden y cortaban la idea de cada opción. Los montos salen del mismo lugar (useOferta).
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { useModulosAlta } from '@/modules/onboarding/alta/modulosAlta'
import { MODULOS_ORDEN } from '@/modules/onboarding/alta/modelo'
import { useContacto } from '@/modules/landing/components/v2/Contacto'
import { anuncio, fmt, meses, precioCongelado } from '@/modules/landing/components/v2/planesDatos'
import { useOferta } from '@/modules/landing/components/v2/useOferta'
import { DIAS_GRATIS, IconoWhatsapp, LINK_CONSULTA, WHATSAPP_ORBITA, contarContacto } from '@/modules/landing/components/v2/whatsappOrbita'
import { NEGOCIOS, enumerar, preguntas, type IdNegocio, type Negocio } from './datos'

/** Primero lo que se puede crear hoy. Lo prende y lo apaga el superadmin (Superadmin → Wizard): la página se acomoda sola. */
export function useAbiertos() {
    const { abiertos } = useModulosAlta()
    return { abierto: (id: IdNegocio) => abiertos[id], abiertos: MODULOS_ORDEN.filter(id => abiertos[id]), cerrados: MODULOS_ORDEN.filter(id => !abiertos[id]) }
}
const comunes = (ids: readonly IdNegocio[]) => ids.map((id, i) => (i ? NEGOCIOS[id].comun.toLowerCase() : NEGOCIOS[id].comun))
export const linkWhatsapp = (n: Negocio) => `https://wa.me/${WHATSAPP_ORBITA}?text=${encodeURIComponent(n.mensaje)}`

/** El botón de un negocio: crearlo, si ya está abierto; si no, pedir que le avisen. Nunca ofrece crear lo que no se puede. */
export function Empezar({ n, abierto, claro = false }: { n: Negocio; abierto: boolean; claro?: boolean }) {
    return (
        <div className="lo-empezar" data-claro={claro}>
            {abierto
                ? <a href={n.alta} className="lo-boton">{n.crear} <ArrowRight size={18} strokeWidth={2.4} aria-hidden /></a>
                : <a href={linkWhatsapp(n)} onClick={contarContacto} target="_blank" rel="noopener noreferrer" className="lo-boton"><IconoWhatsapp size={18} /> Avisame cuando esté listo</a>}
            <p>{abierto ? `${DIAS_GRATIS} días gratis, sin tarjeta.` : 'Todavía no se puede crear. Se abre WhatsApp con el mensaje escrito: mandalo y te avisamos.'}</p>
        </div>
    )
}

/** La salida de la primera pantalla para quien ya puede crear: tienda como botón y traslados como link. */
export function Arranque({ claro = true }: { claro?: boolean }) {
    const { abierto } = useAbiertos()
    return (
        <div className="lo-arranque" data-claro={claro}>
            <a href={NEGOCIOS.tienda.alta} className="lo-boton">Crear mi tienda <ArrowRight size={18} strokeWidth={2.4} aria-hidden /></a>
            {abierto('traslados') && <a href={NEGOCIOS.traslados.alta} className="lo-link">Hago traslados: crear mi página</a>}
            <p>{DIAS_GRATIS} días gratis, sin tarjeta. ¿Querés probar antes? <Link href="/demo" className="lo-link">Entrá a la demo</Link></p>
        </div>
    )
}

export const Estado = ({ abierto }: { abierto: boolean }) => <span className="lo-estado" data-abre={abierto}>{abierto ? 'Se crea hoy' : 'Próximamente'}</span>

const BASE = ['Tu página publicada y tu panel', 'Dirección .orbita.site incluida, o tu propio dominio si ya tenés uno', 'Sin comisión de Órbita por lo que cobrás', 'Orbi, tu asistente, adentro del panel']
const SUMA: Partial<Record<IdNegocio, string>> = {
    tienda: 'En una tienda: la manejás por WhatsApp con Orbi, el asistente; 2x1 y ofertas relámpago, fotos sin fondo.',
    traslados: 'En traslados: Orbi contesta a tus pasajeros por WhatsApp y tu página sale también en inglés y portugués.',
}

/**
 * `de`: cuando ya se sabe qué negocio tiene. Si el suyo todavía no se puede crear, no se le muestran precios ajenos: se le
 * dice que no hay precio y se le ofrece avisarle.
 */
export function Precios({ de, className = '' }: { de?: IdNegocio; className?: string }) {
    const { campania, tarjetas } = useOferta()
    const { abierto, abiertos, cerrados } = useAbiertos()
    const n = de && NEGOCIOS[de]
    if (n && !abierto(n.id)) {
        return (
            <section id="precios" className={`lo-precios ${className}`}>
                <div className="lo-hoja">
                    <h2>¿Cuánto va a salir?</h2>
                    <p className="lo-precios-de">Para {n.un} todavía no hay precio. Te lo mandamos junto con el aviso, antes de que tengas que decidir nada.</p>
                    <Empezar n={n} abierto={false} claro={className.includes('noche')} />
                </div>
            </section>
        )
    }
    const suman = (n ? [n.id] : abiertos).map(id => SUMA[id]).filter(x => x !== undefined)
    return (
        <section id="precios" className={`lo-precios ${className}`}>
            <div className="lo-hoja">
                <h2>Cuánto sale</h2>
                <p className="lo-precios-de">{n ? `Los precios para ${n.un}.` : <>Son los precios de {enumerar(comunes(abiertos)).toLowerCase()}.{cerrados.length > 0 && <> Los de {enumerar(comunes(cerrados)).toLowerCase()} todavía no están.</>}</>}</p>
                {campania && <p className="lo-campania">{anuncio(campania)}</p>}
                <ul className="lo-planes">
                    {tarjetas.map(t => {
                        const congelado = campania ? precioCongelado(t.key, campania) : null
                        const rebaja = congelado !== null && congelado < t.precioLista
                        return (
                            <li key={t.key}>
                                <h3>{t.key === 'base' ? 'Plan Base' : 'Con Avanzado'}</h3>
                                <p className="lo-monto">{fmt(rebaja ? congelado : t.precioLista)} <small>por mes</small></p>
                                {rebaja && campania && <p>Durante {meses(campania.months)}. Después, {fmt(t.precioLista)} por mes.</p>}
                                {t.key === 'base' ? <ul>{BASE.map(x => <li key={x}>{x}</li>)}</ul> : <ul><li>Todo lo del plan Base</li>{suman.map(x => <li key={x}>{x}</li>)}</ul>}
                            </li>
                        )
                    })}
                </ul>
                <p className="lo-letra">Se paga por mes y cancelás cuando quieras. <a href={n?.id === 'traslados' ? '/traslados#precios' : '/planes'} className="lo-link">Ver los planes en detalle</a></p>
                {n ? <Empezar n={n} abierto claro={className.includes('noche')} /> : <Arranque claro={className.includes('noche')} />}
            </div>
        </section>
    )
}

export function Preguntas({ className = '', titulo = 'Preguntas' }: { className?: string; titulo?: ReactNode }) {
    const { abiertos, cerrados } = useAbiertos()
    const { abrir } = useContacto()
    return (
        <section id="faq" className={`lo-preguntas ${className}`}>
            <h2>{titulo}</h2>
            <div>
                {preguntas(comunes(abiertos), comunes(cerrados), DIAS_GRATIS).map(f => (
                    <details key={f.pregunta}>
                        <summary>{f.pregunta}</summary>
                        <p>{f.respuesta}</p>
                    </details>
                ))}
                <p className="lo-otra">¿Es otra cosa? <a href={LINK_CONSULTA} onClick={contarContacto} target="_blank" rel="noopener noreferrer" className="lo-link">Escribinos por WhatsApp</a> o <button type="button" className="lo-link" onClick={() => abrir()}>mandanos un mail</button>.</p>
            </div>
        </section>
    )
}

/** El botón fijo de WhatsApp, recién desde los precios: antes tapaba los renglones de cada negocio en el celular. */
export function WhatsappDesdePrecios() {
    const [visible, setVisible] = useState(false)
    useEffect(() => {
        const el = document.getElementById('precios')
        if (!el) return
        const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting || e.boundingClientRect.top < 0), { rootMargin: '0px 0px -40% 0px' })
        io.observe(el)
        return () => io.disconnect()
    }, [])
    return (
        <a href={LINK_CONSULTA} onClick={contarContacto} target="_blank" rel="noopener noreferrer" aria-label="Escribinos por WhatsApp" className="lo-flotante" data-ve={visible} tabIndex={visible ? 0 : -1} aria-hidden={!visible}>
            <IconoWhatsapp size={28} />
        </a>
    )
}

export const CSS_OPCIONES = `
.lo { position: relative; z-index: 10; isolation: isolate; color: var(--oc-text); --lo-tinta: #0b1230; --lo-margen: clamp(20px, 4.4vw, 72px); overflow-wrap: break-word; }
:where(.lo) :where(h1, h2) { font-weight: 800; letter-spacing: -0.04em; line-height: 0.98; text-wrap: balance; }
.lo a, .lo button { cursor: pointer; }
/* Dos anillos, claro y oscuro: con tantos fondos, uno solo se perdía en alguno. */
.lo :is(a, button, summary):focus-visible { outline: 3px solid #fff; outline-offset: 2px; box-shadow: 0 0 0 7px #0b1230; }

.lo-clip { position: relative; overflow: hidden; background: #0b1230; width: 100%; }
.lo-clip[data-formato=celu] { aspect-ratio: 1 / 2; }
.lo-clip[data-formato=compu] { aspect-ratio: 16 / 10; }
.lo-clip video { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; }
.lo-pausa { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border: 0; padding: 0; border-radius: 50%; background: #1b2860; color: #fff; transition: background-color 180ms ease, transform 180ms ease; }
.lo-pausa:hover { background: #2c3f92; }
.lo-pausa:active { transform: scale(.94); }

/* El teléfono y la pantalla: un marco oscuro parejo, sin sombras ni brillos. */
.lo-tel { border: 7px solid #060a1c; border-radius: 38px; overflow: hidden; background: #060a1c; }
.lo-tel .lo-clip { border-radius: 31px; }
.lo-pant { border: 7px solid #060a1c; border-radius: 18px; overflow: hidden; background: #060a1c; }
.lo-pant .lo-clip { border-radius: 11px; }

.lo-caras { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.lo-solapas { display: flex; gap: 4px; padding: 4px; border-radius: 999px; background: #060a1c; }
.lo-solapa { flex: 1 1 auto; min-width: 0; min-height: 44px; padding: 0 8px; white-space: nowrap; border: 0; border-radius: 999px; background: transparent; color: #dbe5ff; font-size: 15px; font-weight: 650; transition: background-color 200ms ease, color 200ms ease; }
.lo-solapa[aria-pressed=true] { background: #fff; color: #0b1230; }
.lo-pila { position: relative; display: grid; border: 7px solid #060a1c; border-radius: 38px; overflow: hidden; background: #060a1c; }
.lo-pila[data-formato=compu] { border-radius: 18px; }
.lo-pila > div { grid-area: 1 / 1; min-width: 0; opacity: 0; visibility: hidden; transition: opacity 320ms ease, visibility 0s 320ms; }
.lo-pila > div[data-activa=true] { opacity: 1; visibility: visible; transition: opacity 320ms ease; }

.lo-empezar { display: grid; gap: 10px; justify-items: start; }
.lo-empezar p { font-size: 16px; line-height: 1.4; max-width: 42ch; }
.lo-arranque { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 26px; }
.lo-arranque p { flex-basis: 100%; font-size: 16px; line-height: 1.4; }
.lo-boton { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 54px; padding: 8px 26px; border-radius: 999px; background: #0b1230; color: #fff; font-size: 17px; font-weight: 700; text-decoration: none; transition: transform 180ms cubic-bezier(.16,1,.3,1), background-color 180ms ease; }
.lo-boton:hover { transform: translateY(-2px); background: #24346f; }
.lo-boton:active { transform: scale(.98); }
[data-claro=true] > .lo-boton { background: #fff; color: #0b1230; }
[data-claro=true] > .lo-boton:hover { background: #dbe5ff; }
.lo-link { display: inline-block; padding: 12px 0; margin: -12px 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 4px; }
.lo-estado { font-size: 14px; font-weight: 700; color: #ffd88a; }
.lo-estado[data-abre=true] { color: #8ff0b4; }

.lo-precios { padding: clamp(80px, 9vw, 140px) var(--lo-margen); }
.lo-hoja { display: grid; gap: 22px; grid-template-columns: minmax(0, 1fr); justify-items: start; }
.lo-precios h2 { font-size: clamp(44px, 7vw, 104px); }
.lo-preguntas h2 { font-size: clamp(44px, 5.4vw, 84px); }
.lo-precios-de { font-size: clamp(18px, 1.7vw, 23px); line-height: 1.4; max-width: 46ch; }
.lo-campania { font-size: 18px; font-weight: 700; }
.lo-planes { display: grid; gap: 40px 6vw; width: 100%; margin-top: 18px; }
.lo-planes h3 { font-size: 24px; font-weight: 750; letter-spacing: -0.02em; }
.lo-monto { font-size: min(clamp(56px, 7.4vw, 108px), 21vw); white-space: nowrap; font-weight: 800; letter-spacing: -0.055em; line-height: 1; margin: 6px 0 18px; font-variant-numeric: tabular-nums; }
.lo-monto small { font-size: 18px; font-weight: 600; letter-spacing: 0; }
.lo-planes li ul { display: grid; gap: 8px; font-size: 17px; line-height: 1.4; max-width: 38ch; }
.lo-letra { font-size: 16px; line-height: 1.5; max-width: 60ch; margin-top: 12px; }
@media (min-width: 760px) { .lo-planes { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

.lo-preguntas { display: grid; gap: 34px; grid-template-columns: minmax(0, 1fr); padding: clamp(80px, 9vw, 140px) var(--lo-margen); }
.lo-preguntas > div { display: grid; gap: 10px; align-content: start; grid-template-columns: minmax(0, 1fr); }
.lo-preguntas details { border-radius: 18px; background: #22307a; color: #fff; }
.lo-preguntas summary { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 62px; padding: 14px 22px; font-size: 18px; font-weight: 700; line-height: 1.25; cursor: pointer; border-radius: 18px; list-style: none; }
.lo-preguntas summary::-webkit-details-marker { display: none; }
.lo-preguntas summary::after { content: '+'; font-size: 28px; font-weight: 500; line-height: 1; transition: transform 200ms ease; }
.lo-preguntas details[open] summary::after { transform: rotate(45deg); }
.lo-preguntas details p { padding: 0 22px 22px; font-size: 17px; line-height: 1.55; max-width: 62ch; }
.lo-otra { margin-top: 14px; font-size: 17px; line-height: 1.7; }
@media (min-width: 960px) { .lo-preguntas { grid-template-columns: minmax(0, 4fr) minmax(0, 7fr); gap: 5vw; } .lo-preguntas h2 { position: sticky; top: 110px; align-self: start; } }

.lo-flotante { position: fixed; right: 20px; bottom: 20px; z-index: 30; display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: #25d366; color: #fff; opacity: 0; visibility: hidden; transition: opacity 220ms ease, visibility 0s 220ms; }
.lo-flotante[data-ve=true] { opacity: 1; visibility: visible; transition: opacity 220ms ease; }
@media (prefers-reduced-motion: reduce) { .lo *, .lo *::before, .lo *::after { transition-duration: 1ms !important; animation: none !important; } }
`
