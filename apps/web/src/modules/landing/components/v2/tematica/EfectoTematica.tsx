// El efecto de una temática: nieve, confeti, corazones, destellos, pétalos o
// fuegos artificiales, dibujados en un canvas fijo detrás del contenido.
//
// Es decoración, así que se porta como tal:
//  · Con "menos movimiento" en el sistema no se dibuja nada.
//  · Va DETRÁS del texto (las secciones están en z-10, esto en z-[5]): nunca
//    tapa lo que se lee ni recibe clics.
//  · Con la pestaña oculta se detiene, y la cantidad de partículas sale del
//    tamaño de la pantalla, con tope: en un celular son la mitad.
//
// Un solo canvas y un solo requestAnimationFrame para todos los efectos: cada
// uno es una función que crea sus partículas y otra que las mueve y las pinta.

import { useEffect, useRef } from 'react';
import type { Efecto, Intensidad } from '@/lib/sitio/tipos';

interface Mundo { W: number; H: number; colores: string[]; oscuro: boolean }

interface Particula {
    x: number; y: number; vx: number; vy: number;
    r: number; giro: number; vGiro: number; fase: number;
    vida: number; total: number; color: string; alfa: number;
}

const azar = (min: number, max: number) => min + Math.random() * (max - min);
const elegir = <T,>(lista: T[]): T => lista[Math.floor(Math.random() * lista.length)];
const FACTOR: Record<Intensidad, number> = { suave: 0.55, media: 1, fuerte: 1.7 };

function nueva(m: Mundo, o: Partial<Particula>): Particula {
    return { x: azar(0, m.W), y: azar(0, m.H), vx: 0, vy: 0, r: 2, giro: azar(0, Math.PI * 2), vGiro: 0, fase: azar(0, Math.PI * 2), vida: 0, total: 1, color: m.colores[0], alfa: 1, ...o };
}

interface Sistema {
    /** Partículas por millón de píxeles de pantalla (antes de la intensidad). */
    densidad: number;
    tope: number;
    crear: (m: Mundo, alArrancar: boolean) => Particula;
    /** Mueve y pinta. Devuelve false cuando la partícula terminó y hay que reemplazarla. */
    paso: (ctx: CanvasRenderingContext2D, p: Particula, dt: number, t: number, m: Mundo) => boolean;
}

function corazon(ctx: CanvasRenderingContext2D, r: number) {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.35);
    ctx.bezierCurveTo(-r * 1.1, -r * 0.35, -r * 0.55, -r * 1.05, 0, -r * 0.45);
    ctx.bezierCurveTo(r * 0.55, -r * 1.05, r * 1.1, -r * 0.35, 0, r * 0.35);
    ctx.closePath();
}

function destello(ctx: CanvasRenderingContext2D, r: number) {
    const fino = r * 0.22;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.quadraticCurveTo(fino, -fino, r, 0);
    ctx.quadraticCurveTo(fino, fino, 0, r); ctx.quadraticCurveTo(-fino, fino, -r, 0);
    ctx.quadraticCurveTo(-fino, -fino, 0, -r);
    ctx.closePath();
}

const SISTEMAS: Record<Exclude<Efecto, 'ninguno' | 'fuegos'>, Sistema> = {
    nieve: {
        densidad: 62, tope: 150,
        crear: (m, alArrancar) => {
            const r = azar(1, 3.3);
            return nueva(m, {
                y: alArrancar ? azar(0, m.H) : -8, r, vy: 16 + r * 13, vGiro: azar(0.5, 1.4),
                // Sobre el fondo claro un copo blanco no se ve: va en gris azulado.
                color: m.oscuro ? '255,255,255' : '100,116,139', alfa: azar(0.35, 0.9),
            });
        },
        paso: (ctx, p, dt, t, m) => {
            p.y += p.vy * dt;
            p.x += Math.sin(t * p.vGiro + p.fase) * 14 * dt;
            if (p.y > m.H + 8) return false;
            ctx.fillStyle = `rgba(${p.color},${p.alfa})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
            return true;
        },
    },
    confeti: {
        densidad: 44, tope: 110,
        crear: (m, alArrancar) => nueva(m, {
            y: alArrancar ? azar(0, m.H) : -14, r: azar(5, 9), vy: azar(42, 108), vGiro: azar(-3.2, 3.2),
            color: elegir(m.colores), alfa: azar(0.7, 0.95),
        }),
        paso: (ctx, p, dt, t, m) => {
            p.y += p.vy * dt;
            p.x += Math.sin(t * 1.3 + p.fase) * 26 * dt;
            p.giro += p.vGiro * dt;
            if (p.y > m.H + 14) return false;
            ctx.save();
            ctx.translate(p.x, p.y); ctx.rotate(p.giro);
            // El papelito "aletea": se angosta y se ensancha mientras cae.
            ctx.scale(1, Math.cos(t * 3.4 + p.fase));
            ctx.globalAlpha = p.alfa; ctx.fillStyle = p.color;
            ctx.fillRect(-p.r / 2, -p.r * 0.8, p.r, p.r * 1.6);
            ctx.restore();
            return true;
        },
    },
    corazones: {
        densidad: 22, tope: 54,
        crear: (m, alArrancar) => {
            const total = azar(7, 13);
            return nueva(m, {
                y: alArrancar ? azar(0, m.H) : m.H + 16, r: azar(6, 13), vy: -azar(16, 40), color: elegir(m.colores),
                total, vida: alArrancar ? azar(0, total) : 0, alfa: azar(0.45, 0.85),
            });
        },
        paso: (ctx, p, dt, t) => {
            p.vida += dt;
            p.y += p.vy * dt;
            p.x += Math.sin(t * 0.9 + p.fase) * 16 * dt;
            if (p.vida > p.total || p.y < -20) return false;
            // Aparece y se va de a poco, en vez de cortarse en el borde.
            const k = Math.sin((p.vida / p.total) * Math.PI);
            ctx.save();
            ctx.translate(p.x, p.y); ctx.rotate(Math.sin(t + p.fase) * 0.22);
            ctx.globalAlpha = p.alfa * k; ctx.fillStyle = p.color;
            corazon(ctx, p.r); ctx.fill();
            ctx.restore();
            return true;
        },
    },
    destellos: {
        densidad: 26, tope: 64,
        crear: (m, alArrancar) => {
            const total = azar(1.6, 3.6);
            return nueva(m, { r: azar(4, 10), color: elegir(m.colores), total, vida: alArrancar ? azar(0, total) : 0, alfa: azar(0.5, 0.95) });
        },
        paso: (ctx, p, dt) => {
            p.vida += dt;
            if (p.vida > p.total) return false;
            const k = Math.sin((p.vida / p.total) * Math.PI) ** 2;
            ctx.save();
            ctx.translate(p.x, p.y); ctx.rotate(p.giro);
            ctx.globalAlpha = p.alfa * k; ctx.fillStyle = p.color;
            destello(ctx, p.r * (0.6 + 0.4 * k)); ctx.fill();
            ctx.restore();
            return true;
        },
    },
    petalos: {
        densidad: 34, tope: 84,
        crear: (m, alArrancar) => nueva(m, {
            y: alArrancar ? azar(0, m.H) : -14, x: azar(-m.W * 0.2, m.W), r: azar(5, 9.5),
            vy: azar(24, 54), vx: azar(12, 36), vGiro: azar(-1.6, 1.6), color: elegir(m.colores), alfa: azar(0.5, 0.85),
        }),
        paso: (ctx, p, dt, t, m) => {
            p.y += p.vy * dt;
            p.x += (p.vx + Math.sin(t * 1.1 + p.fase) * 18) * dt;
            p.giro += p.vGiro * dt;
            if (p.y > m.H + 14 || p.x > m.W + 20) return false;
            ctx.save();
            ctx.translate(p.x, p.y); ctx.rotate(p.giro);
            ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(t * 2 + p.fase)));
            ctx.globalAlpha = p.alfa; ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
            return true;
        },
    },
};

// Los fuegos no son una lluvia pareja: son estallidos sueltos, cada tanto, en la
// mitad de arriba. Cada chispa sale del centro, frena y cae mientras se apaga.
const CADA_CUANTO: Record<Intensidad, [number, number]> = { suave: [2.6, 4.4], media: [1.4, 2.8], fuerte: [0.7, 1.5] };

function estallido(m: Mundo): Particula[] {
    const x = azar(m.W * 0.1, m.W * 0.9), y = azar(m.H * 0.1, m.H * 0.46);
    const color = elegir(m.colores);
    const cantidad = Math.round(azar(26, 40));
    return Array.from({ length: cantidad }, (_, i) => {
        const angulo = (i / cantidad) * Math.PI * 2 + azar(-0.1, 0.1);
        const velocidad = azar(70, 190);
        return nueva(m, { x, y, vx: Math.cos(angulo) * velocidad, vy: Math.sin(angulo) * velocidad, r: azar(1.2, 2.2), color, total: azar(1.1, 1.8), alfa: 1 });
    });
}

function pasoDeChispa(ctx: CanvasRenderingContext2D, p: Particula, dt: number): boolean {
    p.vida += dt;
    if (p.vida > p.total) return false;
    const freno = 0.985 ** (dt * 60);
    p.vx *= freno; p.vy = p.vy * freno + 62 * dt;
    const antesX = p.x, antesY = p.y;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const k = 1 - p.vida / p.total;
    ctx.globalAlpha = k;
    ctx.strokeStyle = p.color; ctx.lineWidth = p.r; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(antesX - p.vx * dt * 2, antesY - p.vy * dt * 2); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.globalAlpha = 1;
    return true;
}

export function EfectoTematica({ efecto, intensidad, colores, oscuro }: { efecto: Efecto; intensidad: Intensidad; colores: string[]; oscuro: boolean }) {
    const ref = useRef<HTMLCanvasElement>(null);
    // Los colores llegan como una lista nueva en cada render: se compara por valor.
    const claveColores = colores.join(',');

    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx || efecto === 'ninguno') return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const mundo: Mundo = { W: 0, H: 0, colores: claveColores.split(','), oscuro };
        let particulas: Particula[] = [];
        let proximoEstallido = 0.6;
        const sistema = efecto === 'fuegos' ? null : SISTEMAS[efecto];

        const cantidad = () => {
            if (!sistema) return 0;
            const porArea = (mundo.W * mundo.H) / 1_000_000 * sistema.densidad * FACTOR[intensidad];
            const tope = sistema.tope * FACTOR[intensidad] * (mundo.W < 640 ? 0.5 : 1);
            return Math.max(8, Math.round(Math.min(porArea, tope)));
        };

        const medir = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            mundo.W = window.innerWidth; mundo.H = window.innerHeight;
            canvas.width = Math.round(mundo.W * dpr); canvas.height = Math.round(mundo.H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            if (sistema) {
                const n = cantidad();
                // Achicar la ventana no reparte de nuevo todo: se ajusta la cantidad.
                while (particulas.length < n) particulas.push(sistema.crear(mundo, true));
                particulas.length = Math.min(particulas.length, n);
            }
        };
        medir();
        window.addEventListener('resize', medir);

        let raf = 0;
        let anterior = performance.now();
        const cuadro = (ahora: number) => {
            // Tras volver de una pestaña oculta el salto de tiempo sería enorme: se acota.
            const dt = Math.min((ahora - anterior) / 1000, 0.05);
            anterior = ahora;
            const t = ahora / 1000;
            ctx.clearRect(0, 0, mundo.W, mundo.H);

            if (sistema) {
                for (let i = 0; i < particulas.length; i++) {
                    if (!sistema.paso(ctx, particulas[i], dt, t, mundo)) particulas[i] = sistema.crear(mundo, false);
                }
            } else {
                proximoEstallido -= dt;
                if (proximoEstallido <= 0 && particulas.length < 260) {
                    particulas.push(...estallido(mundo));
                    proximoEstallido = azar(...CADA_CUANTO[intensidad]);
                }
                particulas = particulas.filter(p => pasoDeChispa(ctx, p, dt));
            }
            raf = requestAnimationFrame(cuadro);
        };

        const arrancar = () => { cancelAnimationFrame(raf); anterior = performance.now(); raf = requestAnimationFrame(cuadro); };
        const alCambiarVisibilidad = () => { if (document.hidden) cancelAnimationFrame(raf); else arrancar(); };
        document.addEventListener('visibilitychange', alCambiarVisibilidad);
        if (!document.hidden) arrancar();

        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', medir);
            document.removeEventListener('visibilitychange', alCambiarVisibilidad);
            ctx.clearRect(0, 0, mundo.W, mundo.H);
        };
    }, [efecto, intensidad, claveColores, oscuro]);

    if (efecto === 'ninguno') return null;
    return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0" style={{ zIndex: 5, width: '100%', height: '100%' }} />;
}
