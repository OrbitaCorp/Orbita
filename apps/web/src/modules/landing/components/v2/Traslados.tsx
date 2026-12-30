// /traslados: qué ofrece Órbita a quien hace traslados (remís, taxi, agencia chica). La lista de lo que trae cada plan es la
// misma del alta y de Suscripción (modules/turismo/planes.ts) y los precios son los de Tienda, con la oferta vigente.
//
// Las dos imágenes son capturas de la muestra interna (/traslados-demo), con un negocio inventado y fotos propias.
import { GOOGLE_ADS_ABIERTO, GUIA_DE_GOOGLE } from '@/modules/turismo/googleAds';
import { AVANZADO_TRASLADOS, BASE_TRASLADOS, type DetallePlan } from '@/modules/turismo/planes';
import { pixelEvento } from '@/lib/analytics/metaPixel';
import { Card, Encabezado, Reveal, Seccion } from './Reveal';
import { fmt, meses, precioCongelado } from './planesDatos';
import { useOferta } from './useOferta';
import { DIAS_GRATIS, IconoWhatsapp, WHATSAPP_ORBITA } from './whatsappOrbita';

export const LINK_ALTA_TRASLADOS = '/onboarding/rubro?modulo=traslados';
// Sin «quiero una página»: esa frase arranca en WhatsApp el alta de una tienda (PEDIDOS_DE_ALTA en la API).
export const MENSAJE_TRASLADOS = 'Hola! Hago traslados y quiero saber cómo funciona Órbita';
const LINK_WHATSAPP = `https://wa.me/${WHATSAPP_ORBITA}?text=${encodeURIComponent(MENSAJE_TRASLADOS)}`;

const PASOS: DetallePlan[] = [
    { titulo: 'Creás tu página', texto: 'Ponés el nombre, tu WhatsApp y desde qué ciudad salís. Elegís uno de los diez diseños.' },
    { titulo: 'Cargás tus destinos', texto: 'Con fotos, precio o «a consultar», cuánto se tarda y qué incluye.' },
    { titulo: 'La compartís', texto: 'En tus anuncios de Google, en tu Instagram o en tu tarjeta. Quien entra te llama o te escribe con un toque.' },
];

const PREGUNTAS: DetallePlan[] = [
    { titulo: '¿Los pasajeros pagan desde la página?', texto: 'No. Te llaman o te escriben por WhatsApp y arreglás el viaje directo. Órbita no cobra comisión por viaje.' },
    { titulo: 'Tengo un solo auto, ¿me sirve?', texto: 'Sí. La página se acomoda a lo que cargues: un auto o varios, un destino o veinte.' },
    { titulo: '¿Órbita me hace los anuncios de Google?', texto: GOOGLE_ADS_ABIERTO
        ? 'Con el plan Avanzado los creás desde tu panel: elegís el destino y cuánto gastar por día, y Orbi escribe el texto. Conectás tu cuenta de Google Ads y se los pagás directo a Google. Con el plan Base los armás en Google, y cada destino tiene su propia dirección para que el anuncio lleve justo ahí.'
        : 'No. El anuncio lo armás en Google, con tu cuenta. Cada destino tiene su propia dirección para que el anuncio lleve justo ahí, y en tu panel ves cuántos te contactaron.' },
    { titulo: '¿Necesito comprar un dominio?', texto: 'No. Tu página sale con una dirección .orbita.site incluida. Si ya tenés un dominio, lo conectás.' },
];

/** El botón principal: al alta si está abierta, y si no, a hablar con nosotros. */
function Empezar({ abierto }: { abierto: boolean }) {
    const clases = 'inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl px-7 text-[15px] font-bold transition-colors duration-200 sm:w-auto';
    return abierto
        ? <a href={LINK_ALTA_TRASLADOS} className={`oc-cta ${clases}`} style={{ minHeight: 50 }}>Crear mi página</a>
        : <a href={LINK_WHATSAPP} onClick={() => pixelEvento('Contact')} target="_blank" rel="noopener noreferrer" className={`oc-cta ${clases}`} style={{ minHeight: 50 }}><IconoWhatsapp size={18} />Consultar por WhatsApp</a>;
}

function Celular({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
    return (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={src} alt={alt} width={780} height={1600} className={`block h-auto w-1/2 max-w-[260px] rounded-[26px] ${className}`} style={{ border: '6px solid var(--oc-panel-bd)' }} />
    );
}

function Lista({ items }: { items: DetallePlan[] }) {
    return (
        <dl className="mt-12 grid grid-cols-1 gap-x-12 gap-y-8 sm:grid-cols-2">
            {items.map(i => (
                <div key={i.titulo} style={{ borderTop: '1px solid var(--oc-card-bd)', paddingTop: 18 }}>
                    <dt className="text-[17px] font-bold text-white">{i.titulo}</dt>
                    <dd className="m-0 mt-1.5 text-[15px] leading-relaxed text-slate-400">{i.texto}</dd>
                </div>
            ))}
        </dl>
    );
}

export function Traslados({ abierto }: { abierto: boolean }) {
    const { campania, tarjetas } = useOferta();

    return (
        <>
            <Seccion className="pt-28 sm:pt-32">
                <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
                    <div>
                        <Encabezado
                            centrado={false} nivel="h1" eyebrow="Traslados, remises y taxis"
                            titulo="Tu página de traslados," resalte="lista para que te llamen."
                            bajada="Cada destino tiene su propia página, con fotos, precio y los botones de Llamar y WhatsApp siempre a mano. Para compartir, o para llevar ahí a la gente desde Google Ads."
                        />
                        <Reveal className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                            <Empezar abierto={abierto} />
                            <a href="#precios" className="oc-ghost inline-flex cursor-pointer items-center justify-center rounded-xl px-7 text-[15px] font-bold transition-colors duration-200" style={{ minHeight: 50, border: '1px solid var(--oc-ghost-bd)' }}>Ver precios</a>
                        </Reveal>
                        {abierto && <p className="mt-4 text-[14px] text-slate-400">{DIAS_GRATIS} días gratis, sin tarjeta.</p>}
                    </div>
                    <div className="flex items-start justify-center gap-4">
                        <Celular src="/traslados/portada.jpg" alt="Portada de una página de traslados en el celular, con los botones Llamar y WhatsApp" />
                        <Celular src="/traslados/destino.jpg" alt="Página de un destino: fotos de las Cataratas del Iguazú, precio, distancia y tiempo de viaje" className="mt-10" />
                    </div>
                </div>
            </Seccion>

            <Seccion>
                <Encabezado centrado={false} eyebrow="" titulo="Qué trae" bajada="Todo esto está en el plan Base." />
                <Lista items={BASE_TRASLADOS} />
            </Seccion>

            <Seccion>
                <Encabezado centrado={false} eyebrow="" titulo="Cómo se arranca" />
                <ol className="m-0 mt-12 grid list-none grid-cols-1 gap-8 p-0 sm:grid-cols-3">
                    {PASOS.map((x, i) => (
                        <li key={x.titulo}>
                            <span className="text-[15px] font-bold text-slate-400">{i + 1}</span>
                            <h3 className="m-0 mt-1 text-[17px] font-bold text-white">{x.titulo}</h3>
                            <p className="m-0 mt-1.5 text-[15px] leading-relaxed text-slate-400">{x.texto}</p>
                        </li>
                    ))}
                </ol>
            </Seccion>

            <Seccion id="precios">
                <Encabezado eyebrow="" titulo="Precios" bajada="Pagás por mes, sin permanencia y sin comisión por viaje." />
                <div className="mx-auto mt-10 grid max-w-[820px] grid-cols-1 gap-4 sm:grid-cols-2">
                    {tarjetas.map(t => {
                        const congelado = campania ? precioCongelado(t.key, campania) : null;
                        const rebajado = congelado !== null && congelado < t.precioLista;
                        return (
                            <Card key={t.key} className="flex h-full flex-col p-7">
                                <h3 className="m-0 text-[17px] font-bold text-white">{t.nombre}</h3>
                                <p className="m-0 mt-3 text-[34px] font-black tracking-[-0.04em] text-white" style={{ lineHeight: 1 }}>
                                    {fmt(rebajado ? congelado : t.precioLista)}<span className="text-[14px] font-normal tracking-normal text-slate-400"> /mes</span>
                                </p>
                                {rebajado && campania && <p className="m-0 mt-2 text-[14px] text-slate-400">Durante {meses(campania.months)}; después, {fmt(t.precioLista)} por mes.</p>}
                                <p className="m-0 mt-5 text-[15px] leading-relaxed text-slate-300">
                                    {t.key === 'base' ? 'Tu página completa, con todo lo de arriba.' : 'Todo lo del plan Base, y además:'}
                                </p>
                                {t.key !== 'base' && (
                                    <ul className="m-0 mt-3 list-none space-y-3 p-0 text-[15px] leading-relaxed text-slate-300">
                                        {AVANZADO_TRASLADOS.map(d => <li key={d.titulo}><strong className="text-white">{d.titulo}.</strong> {d.texto}</li>)}
                                    </ul>
                                )}
                            </Card>
                        );
                    })}
                </div>
            </Seccion>

            <Seccion>
                <Encabezado centrado={false} eyebrow="" titulo="Preguntas" />
                <Lista items={PREGUNTAS} />
                {GOOGLE_ADS_ABIERTO && (
                    <p className="m-0 mt-8 text-[14px] text-slate-400">
                        ¿Vas a anunciar en Google? Leé la <a href={GUIA_DE_GOOGLE} target="_blank" rel="noopener noreferrer" className="font-semibold text-white underline underline-offset-4">guía de Google para anunciantes</a>.
                    </p>
                )}
                <Reveal className="mt-14 flex justify-center"><Empezar abierto={abierto} /></Reveal>
            </Seccion>
        </>
    );
}
