// "Por WhatsApp" — la tienda también se crea y se maneja escribiéndole a Orbi, y el botón para empezar.
//
// Va pegada al hero: quien llega desde una publicidad y no se lleva bien con los formularios tiene que enterarse
// enseguida de que hay otra puerta. La charla de la derecha es un resumen de lo que Orbi contesta de verdad
// (alta/textos.ts y whatsapp-dueno-borrador.ts de la API): si cambia el recorrido, cambia esto. El nombre y las ventas son
// de ejemplo.

import { useEffect, useState, type ReactNode } from 'react';
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo';
import { Reveal, Seccion, Encabezado } from './Reveal';
import { DIAS_GRATIS, IconoWhatsapp, contarContacto, LINK_CONSULTA, LINK_CREAR, VERDE } from './whatsappOrbita';

interface Mensaje { de: 'vos' | 'orbi'; texto: ReactNode; foto?: string; botones?: string[] }
interface Ejemplo { titulo: string; texto: string; charla: Mensaje[] }

const EJEMPLOS: Ejemplo[] = [
    {
        titulo: 'Creás tu tienda',
        texto: 'Orbi te pregunta el nombre y qué vendés. En unos minutos tu tienda está online.',
        charla: [
            { de: 'vos', texto: 'Hola! Quiero crear mi tienda' },
            { de: 'orbi', texto: '¡Buenísimo! ¿Cómo se llama tu negocio?' },
            { de: 'vos', texto: 'Lo de Lucía' },
            { de: 'orbi', texto: <>Tu tienda va a estar en <strong>lodelucia.orbita.site</strong>. ¿Te gusta así?</>, botones: ['Sí, ese', 'Quiero otro'] },
        ],
    },
    {
        titulo: 'Cargás productos con una foto',
        texto: 'Mandás la foto con el nombre y el precio. Orbi arma la ficha y vos la confirmás.',
        charla: [
            { de: 'vos', texto: 'Set de tazas, 18 mil, tengo 5', foto: '/plantillas/casa-ceramica.jpg' },
            { de: 'orbi', texto: <><strong>Set de tazas</strong><br />Precio: $18.000<br />Stock: 5 unidades<br />¿Lo publico?</>, botones: ['Publicar', 'Cambiar'] },
        ],
    },
    {
        titulo: 'Pedís cambios y consultás',
        texto: 'Precios, stock, descuentos o cuánto vendiste. Nada cambia sin que lo confirmes.',
        charla: [
            { de: 'vos', texto: '¿Cuánto vendí hoy?' },
            { de: 'orbi', texto: 'Hoy vendiste $84.500 en 3 pedidos.' },
            { de: 'vos', texto: 'Subí 10% todos los precios' },
            { de: 'orbi', texto: 'Subir 10% el precio de toda la tienda (24 productos).', botones: ['Confirmar', 'Cancelar'] },
        ],
    },
];

function Charla({ mensajes }: { mensajes: Mensaje[] }) {
    return (
        <div className="flex flex-col gap-2.5">
            {mensajes.map((m, i) => (
                <div key={i} className={`flex max-w-[84%] flex-col gap-1.5 ${m.de === 'vos' ? 'self-end' : 'self-start'}`}>
                    <div
                        className="rounded-2xl px-3.5 py-2.5 text-left text-[14px] leading-relaxed"
                        style={{
                            color: 'var(--oc-text)',
                            background: m.de === 'vos' ? 'var(--oc-accent-soft)' : 'var(--oc-card-bg)',
                            border: `1px solid ${m.de === 'vos' ? 'var(--oc-accent-bd)' : 'var(--oc-card-bd)'}`,
                        }}
                    >
                        {m.foto && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={m.foto} alt="" loading="lazy" width={520} height={347} className="mb-2 block h-auto w-full max-w-[210px] rounded-lg" />
                        )}
                        {m.texto}
                    </div>
                    {m.botones && (
                        <div className="flex gap-1.5">
                            {m.botones.map(b => (
                                <span key={b} className="flex-1 whitespace-nowrap rounded-xl px-3 py-2 text-center text-[13px] font-semibold"
                                    style={{ color: 'var(--oc-accent)', border: '1px solid var(--oc-card-bd)', background: 'var(--oc-card-bg)' }}>
                                    {b}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

export function PorWhatsapp() {
    const [activo, setActivo] = useState(0);

    return (
        <Seccion id="whatsapp">
            <style>{`
                .pw-item:focus-visible, .pw-btn:focus-visible, .pw-link:focus-visible { outline: 2px solid #93c5fd; outline-offset: 3px; }
                .pw-item:hover { background: var(--oc-card-hover-bg) !important; }
                .pw-btn { background: ${VERDE}; color: #06210f; transition: background-color 200ms ease; }
                .pw-btn:hover { background: #3be07a; }
                .pw-charla { transition: opacity 220ms ease; }
                @media (prefers-reduced-motion: reduce) { .pw-charla { transition: none; } }
            `}</style>

            <Encabezado
                eyebrow="También por WhatsApp"
                titulo="¿Preferís escribir?"
                resalte="Armala por WhatsApp."
                bajada="Le escribís a Orbi, nuestro asistente, y te crea la tienda en la charla. Con el plan Avanzado, que es el de los días gratis, también la manejás desde ahí mismo. Y siempre tenés tu panel."
            />

            <div className="mt-12 grid grid-cols-1 items-center gap-8 lg:grid-cols-2 lg:gap-12">
                <Reveal desde="izquierda">
                    <div className="flex flex-col gap-2">
                        {EJEMPLOS.map((e, i) => (
                            <button
                                key={e.titulo}
                                type="button"
                                onClick={() => setActivo(i)}
                                aria-pressed={activo === i}
                                className="pw-item w-full cursor-pointer rounded-2xl px-5 py-4 text-left transition-colors duration-200"
                                style={{
                                    background: activo === i ? 'var(--oc-card-alt-bg)' : 'transparent',
                                    border: `1px solid ${activo === i ? 'var(--oc-card-alt-bd)' : 'var(--oc-card-bd)'}`,
                                }}
                            >
                                <span className="block text-[16px] font-bold text-white">{e.titulo}</span>
                                <span className="mt-1 block text-[14px] leading-relaxed text-slate-400">{e.texto}</span>
                            </button>
                        ))}
                    </div>
                </Reveal>

                <Reveal desde="derecha">
                    <div className="mx-auto w-full max-w-[440px] overflow-hidden rounded-3xl" style={{ background: 'var(--oc-panel)', border: '1px solid var(--oc-panel-bd)' }}>
                        <div className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--oc-card-bd)' }}>
                            <OrbitaLogo size={28} />
                            <span className="text-[15px] font-bold text-white">Órbita</span>
                            <span className="ml-auto inline-flex items-center gap-1.5 text-[12.5px] text-slate-400">
                                <IconoWhatsapp size={14} color={VERDE} />
                                Charla de ejemplo
                            </span>
                        </div>
                        {/* Las tres charlas ocupan la misma celda: el alto es el de la más larga y la página no salta al cambiar. */}
                        <div className="grid px-5 py-5">
                            {EJEMPLOS.map((e, i) => (
                                <div
                                    key={e.titulo}
                                    aria-hidden={activo !== i}
                                    className="pw-charla"
                                    style={{ gridArea: '1 / 1', opacity: activo === i ? 1 : 0, visibility: activo === i ? 'visible' : 'hidden' }}
                                >
                                    <Charla mensajes={e.charla} />
                                </div>
                            ))}
                        </div>
                    </div>
                </Reveal>
            </div>

            <Reveal className="mt-10 flex flex-col items-center text-center">
                <a
                    href={LINK_CREAR} onClick={contarContacto}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pw-btn inline-flex w-full max-w-[320px] cursor-pointer items-center justify-center gap-2.5 rounded-xl px-7 text-[15px] font-bold sm:w-auto"
                    style={{ minHeight: 50 }}
                >
                    <IconoWhatsapp size={18} />
                    Crear mi tienda por WhatsApp
                </a>
                <p className="mt-4 text-[14px] text-slate-400">
                    {DIAS_GRATIS} días gratis, sin tarjeta. ¿Tenés dudas?{' '}
                    <a href={LINK_CONSULTA} onClick={contarContacto} target="_blank" rel="noopener noreferrer"
                        className="pw-link cursor-pointer text-blue-300 underline underline-offset-4 transition-colors hover:text-blue-200">
                        Preguntanos antes
                    </a>
                </p>
            </Reveal>
        </Seccion>
    );
}

/** El botón fijo de consultas: aparece al pasar el hero, que ya tiene el suyo. */
export function WhatsappFlotante() {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const medir = () => setVisible(window.scrollY > window.innerHeight * 0.9);
        medir();
        window.addEventListener('scroll', medir, { passive: true });
        return () => window.removeEventListener('scroll', medir);
    }, []);

    return (
        <a
            href={LINK_CONSULTA} onClick={contarContacto}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Escribinos por WhatsApp"
            tabIndex={visible ? 0 : -1}
            aria-hidden={!visible}
            className="fixed bottom-5 right-5 z-30 grid h-14 w-14 cursor-pointer place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
            style={{
                background: VERDE, color: '#fff', outlineColor: '#93c5fd', boxShadow: '0 8px 24px rgba(2,6,23,.35)',
                opacity: visible ? 1 : 0, pointerEvents: visible ? 'auto' : 'none', transition: 'opacity 220ms ease',
            }}
        >
            <IconoWhatsapp size={28} />
        </a>
    );
}
