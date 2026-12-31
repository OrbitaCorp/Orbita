// Los fuegos artificiales de Año Nuevo (los dibuja EfectoTematica.tsx en su canvas).
//
// No son una lluvia pareja como la nieve: cada tanto sube un cohete desde abajo,
// frena y se abre. Tres formas, para que no se repita siempre la misma:
//
//   peonia   la bola redonda de chispas, la clásica;
//   aro      un anillo finito, visto de costado;
//   sauce    dorado, cae lento y titila antes de apagarse.
//
// Van a los COSTADOS cuando la pantalla es ancha: en el medio está el texto. En un
// celular no hay costados, así que se abren arriba, más chicos y más tenues.
//
// `finale` es la tanda grande de la medianoche, con papelitos: la pide la portada
// cuando cambia el año (EVENTO_FINALE).

import { tono } from '@/lib/sitio/color';
import type { Intensidad } from '@/lib/sitio/tipos';

/** Lo dispara la portada en el momento del cambio de año. */
export const EVENTO_FINALE = 'orbita:anio-nuevo';

/** El dorado del brindis. Es del dibujo, no de la marca (como el rojo del gorro de Navidad). */
export const ORO = '#f6c65b';
const ORO_SOBRE_CLARO = '#d08a10';

export interface MundoDeFuegos { W: number; H: number; colores: string[]; oscuro: boolean; sobreFotos?: boolean }

interface Cohete { x: number; y: number; desde: number; hasta: number; deriva: number; vida: number; total: number; color: string; forma: Forma; escala: number }
interface Chispa { x: number; y: number; vx: number; vy: number; r: number; vida: number; total: number; color: string; caida: number; freno: number; titila: boolean }
interface Fogonazo { x: number; y: number; r: number; vida: number; color: string }
interface Papelito { x: number; y: number; vx: number; vy: number; r: number; giro: number; vGiro: number; fase: number; vida: number; total: number; color: string }
type Forma = 'peonia' | 'aro' | 'sauce';

const azar = (min: number, max: number) => min + Math.random() * (max - min);
const elegir = <T,>(lista: readonly T[]): T => lista[Math.floor(Math.random() * lista.length)];

const CADA_CUANTO: Record<Intensidad, [number, number]> = { suave: [1.9, 3.6], media: [1.2, 2.4], fuerte: [0.6, 1.3] };
/** Con esto en pantalla no salen más cohetes: es el tope de trabajo por cuadro. */
const TOPE_DE_CHISPAS = 480;
const DURA_EL_FINALE = 8;

export interface Fuegos {
    paso: (ctx: CanvasRenderingContext2D, dt: number) => void;
    finale: () => void;
}

export function crearFuegos(m: MundoDeFuegos, intensidad: Intensidad): Fuegos {
    let cohetes: Cohete[] = [];
    let chispas: Chispa[] = [];
    let fogonazos: Fogonazo[] = [];
    let papelitos: Papelito[] = [];
    let proximo = 0.5;
    let quedaDelFinale = 0;
    let lado = Math.random() < 0.5;

    const oro = m.oscuro ? ORO : ORO_SOBRE_CLARO;
    // Sobre el fondo claro el casi blanco y el celeste pálido no se ven: va el mismo color, más fuerte.
    const azules = m.oscuro ? m.colores : [tono(m.colores[0], 46), tono(m.colores[0], 58)];
    const color = () => (Math.random() < 0.3 ? oro : elegir(azules));

    const lanzarCohete = (deFiesta: boolean) => {
        const ancha = m.W >= 900;
        lado = !lado;
        // En el finale también se abren en el medio: ahí el festejo es lo que hay que mirar.
        const x = ancha
            ? (deFiesta && Math.random() < 0.3 ? azar(0.36, 0.64) : lado ? azar(0.06, 0.25) : azar(0.75, 0.94)) * m.W
            : azar(0.12, 0.88) * m.W;
        const forma: Forma = elegir(['peonia', 'peonia', 'aro', 'sauce'] as const);
        cohetes.push({
            x, y: m.H, desde: m.H * (ancha ? 0.84 : 0.7), // Por encima del título, que en la portada ocupa casi todo el ancho.
            hasta: m.H * (ancha ? azar(0.17, 0.33) : azar(0.1, 0.34)),
            deriva: azar(-26, 26), vida: 0, total: azar(0.85, 1.25), color: forma === 'sauce' ? oro : color(), forma,
            escala: (ancha ? azar(0.85, 1.25) : azar(0.55, 0.75)) * (deFiesta ? 1.15 : 1),
        });
    };

    const abrir = (c: Cohete, x: number, y: number) => {
        fogonazos.push({ x, y, r: 70 * c.escala, vida: 0, color: c.color });
        const cantidad = Math.round((c.forma === 'aro' ? 38 : c.forma === 'sauce' ? 40 : 54) * Math.min(1, c.escala + 0.15));
        const segundo = Math.random() < 0.5 ? color() : c.color;
        const inclinado = azar(0.3, 0.6), giro = azar(-0.5, 0.5);
        for (let i = 0; i < cantidad; i++) {
            const a = (i / cantidad) * Math.PI * 2 + azar(-0.06, 0.06);
            let vx: number, vy: number;
            if (c.forma === 'aro') {
                const ax = Math.cos(a) * 285, ay = Math.sin(a) * 285 * inclinado;
                vx = ax * Math.cos(giro) - ay * Math.sin(giro);
                vy = ax * Math.sin(giro) + ay * Math.cos(giro);
            } else {
                // La raíz reparte las chispas por toda la bola y no solo por el borde.
                const v = (c.forma === 'sauce' ? 225 : 320) * Math.sqrt(azar(0.12, 1));
                vx = Math.cos(a) * v; vy = Math.sin(a) * v;
            }
            const sauce = c.forma === 'sauce';
            chispas.push({
                x, y, vx: vx * c.escala, vy: vy * c.escala, r: azar(1.1, 2) * Math.min(1, c.escala + 0.2),
                vida: 0, total: sauce ? azar(2, 3) : azar(1.3, 2.1), color: i % 3 === 0 ? segundo : c.color,
                caida: sauce ? 66 : 40, freno: sauce ? 0.966 : 0.96, titila: sauce || Math.random() < 0.25,
            });
        }
    };

    const soltarPapelitos = () => {
        const cuantos = m.W < 640 ? 40 : 90;
        for (let i = 0; i < cuantos; i++) {
            papelitos.push({
                x: azar(0, m.W), y: azar(-m.H * 0.6, -10), vx: azar(-14, 14), vy: azar(70, 150), r: azar(4, 7.5),
                giro: azar(0, 6.3), vGiro: azar(-3, 3), fase: azar(0, 6.3), vida: 0, total: azar(7, 11), color: Math.random() < 0.4 ? oro : elegir(azules),
            });
        }
    };

    const paso = (ctx: CanvasRenderingContext2D, dt: number) => {
        const enFinale = quedaDelFinale > 0;
        if (enFinale) quedaDelFinale -= dt;
        proximo -= dt;
        if (proximo <= 0) {
            if (chispas.length < TOPE_DE_CHISPAS) lanzarCohete(enFinale);
            proximo = enFinale ? azar(0.18, 0.5) : azar(...CADA_CUANTO[intensidad]);
        }

        // Sobre el fondo oscuro la luz se suma, como en el cielo de verdad. Sobre una foto no: se lavaba,
        // y ahí las chispas van además más gruesas.
        const tenue = 0.9 * (m.W < 900 && !enFinale ? 0.7 : 1);
        ctx.save();
        if (m.oscuro && !m.sobreFotos) ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        const grosor = m.sobreFotos ? 1.5 : 1;

        cohetes = cohetes.filter(c => {
            c.vida += dt;
            const k = Math.min(1, c.vida / c.total);
            const frena = 1 - (1 - k) ** 2.4;
            const y = c.desde + (c.hasta - c.desde) * frena;
            const x = c.x + c.deriva * k + Math.sin(c.vida * 22) * 0.8;
            if (k >= 1) { abrir(c, x, y); return false; }
            const cola = 46 * (1 - k) + 8;
            const estela = ctx.createLinearGradient(x, y, x, y + cola);
            estela.addColorStop(0, c.color); estela.addColorStop(1, 'transparent');
            // Aparece de a poco: sale de atrás del planeta, no de la nada.
            ctx.globalAlpha = tenue * Math.min(1, k * 5) * 0.75;
            ctx.strokeStyle = estela; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - c.deriva * 0.05, y + cola); ctx.stroke();
            return true;
        });

        fogonazos = fogonazos.filter(f => {
            f.vida += dt;
            const k = 1 - f.vida / 0.32;
            if (k <= 0) return false;
            const luz = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
            luz.addColorStop(0, f.color); luz.addColorStop(1, 'transparent');
            ctx.globalAlpha = tenue * k * 0.5; ctx.fillStyle = luz;
            ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
            return true;
        });

        chispas = chispas.filter(p => {
            p.vida += dt;
            if (p.vida > p.total) return false;
            const freno = p.freno ** (dt * 60);
            p.vx *= freno; p.vy = p.vy * freno + p.caida * dt;
            p.x += p.vx * dt; p.y += p.vy * dt;
            const k = 1 - p.vida / p.total;
            const brillo = p.titila && k < 0.55 ? 0.35 + 0.65 * Math.abs(Math.sin(p.vida * 19 + p.r * 9)) : 1;
            ctx.globalAlpha = tenue * Math.min(1, k * 1.5) * brillo;
            ctx.strokeStyle = p.color; ctx.lineWidth = p.r * (0.5 + 0.5 * k) * grosor;
            ctx.beginPath(); ctx.moveTo(p.x - p.vx * 0.11, p.y - p.vy * 0.11); ctx.lineTo(p.x, p.y); ctx.stroke();
            return true;
        });
        ctx.restore();

        papelitos = papelitos.filter(p => {
            p.vida += dt;
            if (p.vida > p.total || p.y > m.H + 14) return false;
            p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.vida * 1.6 + p.fase) * 30) * dt; p.giro += p.vGiro * dt;
            ctx.save();
            ctx.translate(p.x, p.y); ctx.rotate(p.giro); ctx.scale(1, Math.cos(p.vida * 4 + p.fase));
            ctx.globalAlpha = 0.9 * Math.min(1, (p.total - p.vida) / 1.5); ctx.fillStyle = p.color;
            ctx.fillRect(-p.r / 2, -p.r * 0.8, p.r, p.r * 1.6);
            ctx.restore();
            return true;
        });
    };

    return {
        paso,
        finale: () => { quedaDelFinale = DURA_EL_FINALE; proximo = 0; soltarPapelitos(); },
    };
}
