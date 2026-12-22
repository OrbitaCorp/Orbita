// De UN color de acento a toda la paleta de la landing, en oscuro y en claro.
//
// El equipo elige un color (o una temática lo trae) y acá se arma lo demás: los
// tonos del texto de acento, los bordes, los fondos tenues y el resplandor del
// planeta. Dos reglas:
//
//  · Legible siempre. El acento de texto se mueve de luminosidad hasta dar
//    4,5:1 contra el fondo de cada tema (3:1 para los títulos grandes). Con un
//    amarillo, en claro termina en un dorado oscuro: es lo que hay que hacer
//    para que se lea sobre blanco.
//  · Nada de lo que escribe una persona llega a un <style>. Entra un #rrggbb ya
//    validado (normalizar.ts) y de acá salen solo números armados por este
//    archivo.

import type { Paleta } from '@/design-system/EscenaEspacial'
import type { Tematica } from './tipos'

/** El azul de Órbita: lo que vale cuando la temática no trae color. */
export const AZUL_ORBITA = '#3b82f6'
const FONDO_OSCURO = '#000000'
const FONDO_CLARO = '#f6f8fc'

type Rgb = [number, number, number]
interface Hsl { h: number; s: number; l: number }

const HEX6 = /^#[0-9a-f]{6}$/

export function hexARgb(hex: string): Rgb {
    const limpio = HEX6.test(hex) ? hex : AZUL_ORBITA
    return [parseInt(limpio.slice(1, 3), 16), parseInt(limpio.slice(3, 5), 16), parseInt(limpio.slice(5, 7), 16)]
}

const aHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')

export function hexAHsl(hex: string): Hsl {
    const [r, g, b] = hexARgb(hex).map(v => v / 255)
    const max = Math.max(r, g, b), min = Math.min(r, g, b)
    const l = (max + min) / 2
    if (max === min) return { h: 0, s: 0, l: l * 100 }
    const d = max - min
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    return { h: h * 60, s: s * 100, l: l * 100 }
}

export function hslAHex({ h, s, l }: Hsl): string {
    const sn = Math.max(0, Math.min(100, s)) / 100, ln = Math.max(0, Math.min(100, l)) / 100
    const c = (1 - Math.abs(2 * ln - 1)) * sn
    const hp = (((h % 360) + 360) % 360) / 60
    const x = c * (1 - Math.abs((hp % 2) - 1))
    const [r, g, b] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x]
    const m = ln - c / 2
    return `#${aHex((r + m) * 255)}${aHex((g + m) * 255)}${aHex((b + m) * 255)}`
}

/** Luminancia relativa (WCAG). */
export function luminancia(hex: string): number {
    const [r, g, b] = hexARgb(hex).map(v => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contraste WCAG entre dos colores (de 1 a 21). */
export function contraste(a: string, b: string): number {
    const la = luminancia(a), lb = luminancia(b)
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** El mismo color (matiz y saturación) con otra luminosidad. */
export function tono(hex: string, l: number): string {
    const c = hexAHsl(hex)
    return hslAHex({ h: c.h, s: c.s, l })
}

/**
 * Mueve la luminosidad del color, alejándolo del fondo, hasta llegar al
 * contraste pedido. Si ya lo cumple, lo devuelve igual.
 */
export function conContraste(hex: string, fondo: string, minimo: number): string {
    if (contraste(hex, fondo) >= minimo) return hex
    const c = hexAHsl(hex)
    const haciaClaro = luminancia(fondo) < 0.5
    for (let paso = 1; paso <= 100; paso++) {
        const l = haciaClaro ? Math.min(100, c.l + paso) : Math.max(0, c.l - paso)
        const candidato = hslAHex({ h: c.h, s: c.s, l })
        if (contraste(candidato, fondo) >= minimo) return candidato
        if (l === 0 || l === 100) return candidato
    }
    return hex
}

export function rgba(hex: string, alfa: number): string {
    const [r, g, b] = hexARgb(hex)
    return `rgba(${r},${g},${b},${alfa})`
}

/** Blanco o casi negro: el que mejor se lee encima de ese color. */
export function textoSobre(hex: string): string {
    return contraste('#ffffff', hex) >= contraste('#0b1220', hex) ? '#ffffff' : '#0b1220'
}

// ── Variables de la landing ──────────────────────────────────────────────────

export interface VariablesDeAcento {
    oscuro: Record<string, string>
    claro: Record<string, string>
}

/**
 * Las variables --oc-* que dependen del acento, para los dos temas. Los nombres
 * y las proporciones salen de la paleta azul de PaginaV2.tsx: con AZUL_ORBITA
 * esto da (casi) esos mismos valores.
 */
export function variablesDeAcento(color: string): VariablesDeAcento {
    // Oscuro: texto de acento claro (78 %) sobre negro; el título resaltado, más saturado (60 %).
    // Si el color elegido ya anda por ahí, el título lo usa TAL CUAL: quien elige
    // un rojo espera ver ese rojo, no uno parecido. Si es muy oscuro o muy claro
    // para un título, se lleva a 60 %.
    const l = hexAHsl(color).l
    const medio = conContraste(l >= 50 && l <= 68 ? color : tono(color, 60), FONDO_OSCURO, 3.2)
    const acento = conContraste(tono(color, 78), FONDO_OSCURO, 7)
    const fuerte = tono(color, 87)
    // Claro: el acento baja hasta leerse sobre el fondo casi blanco.
    const acentoClaro = conContraste(tono(color, 50), FONDO_CLARO, 4.6)
    const fuerteClaro = tono(acentoClaro, Math.max(0, hexAHsl(acentoClaro).l - 8))

    return {
        oscuro: {
            '--oc-title-2': medio,
            '--oc-accent': acento,
            '--oc-accent-fuerte': fuerte,
            '--oc-accent-soft': rgba(medio, 0.12),
            '--oc-accent-bd': rgba(acento, 0.2),
            '--oc-linea': rgba(acento, 0.42),
            '--oc-card-hover-bg': rgba(medio, 0.055),
            '--oc-card-hover-bd': rgba(acento, 0.34),
            '--oc-card-alt-bg': rgba(tono(color, 33), 0.16),
            '--oc-card-alt-bd': rgba(acento, 0.36),
            '--oc-panel-bd': rgba(acento, 0.16),
            '--oc-cta-bg-hover': tono(color, 97),
            '--oc-cta-sombra': `0 10px 40px ${rgba(acento, 0.22)}`,
        },
        claro: {
            '--oc-title-2': acentoClaro,
            '--oc-accent': acentoClaro,
            '--oc-accent-fuerte': fuerteClaro,
            '--oc-accent-soft': rgba(acentoClaro, 0.09),
            '--oc-accent-bd': rgba(acentoClaro, 0.2),
            '--oc-linea': rgba(acentoClaro, 0.38),
            '--oc-card-hover-bd': rgba(acentoClaro, 0.38),
            '--oc-card-alt-bg': rgba(tono(color, 93), 0.75),
            '--oc-card-alt-bd': rgba(acentoClaro, 0.32),
        },
    }
}

const bloque = (selector: string, vars: Record<string, string>) =>
    `${selector}{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')}}`

/** El <style> que pisa la paleta de la landing. '' si la temática no trae color. */
export function cssDeTematica(t: Pick<Tematica, 'color'>): string {
    if (!t.color) return ''
    const v = variablesDeAcento(t.color)
    return `${bloque('.oc-page', v.oscuro)}${bloque('html.light .oc-page', v.claro)}`
}

// ── El planeta ───────────────────────────────────────────────────────────────

/**
 * La paleta de la escena espacial teñida con el acento: el mismo dibujo (ver
 * PALETAS en design-system/EscenaEspacial.tsx) con otro color de resplandor.
 * Las estrellas quedan blancas a propósito: un cielo entero del color del
 * acento se ve como un filtro, no como una ambientación.
 */
export function paletaDeEscena(color: string, oscuro: boolean): Paleta {
    if (oscuro) {
        const medio = tono(color, 60)
        const prefijo = (hex: string) => { const [r, g, b] = hexARgb(hex); return `rgba(${r},${g},${b},` }
        return {
            cieloOpacidad: 0.7,
            estrella: 'rgba(226,240,255,',
            planeta: '#000',
            linea: rgba(tono(color, 97), 0.95),
            anillo: r => rgba(tono(color, 87), r === 1 ? 0.16 : 0.3),
            glow: [rgba(medio, 0.1), rgba(medio, 0.16), rgba(medio, 0.24), rgba(tono(color, 68), 0.36), rgba(tono(color, 78), 0.56), rgba(tono(color, 93), 0.85)],
            neblina: `radial-gradient(ellipse at 50% 100%, ${rgba(medio, 0.36)} 0%, ${rgba(medio, 0.2)} 24%, ${rgba(medio, 0.09)} 48%, rgba(0,0,0,0) 72%)`,
            cometa: ['rgba(226,240,255,', prefijo(tono(color, 68))],
            satelite: '#FFFFFF',
        }
    }
    const acento = conContraste(tono(color, 50), FONDO_CLARO, 4.6)
    const prefijo = (hex: string) => { const [r, g, b] = hexARgb(hex); return `rgba(${r},${g},${b},` }
    return {
        cieloOpacidad: 0.16,
        estrella: 'rgba(51,65,85,',
        planeta: '#e7edf7',
        linea: rgba(acento, 0.55),
        anillo: r => rgba(acento, r === 1 ? 0.1 : 0.16),
        glow: [rgba(acento, 0.05), rgba(acento, 0.06), rgba(tono(color, 60), 0.09), rgba(tono(color, 70), 0.13), rgba(tono(color, 78), 0.22), rgba(tono(color, 87), 0.55)],
        neblina: `radial-gradient(ellipse at 50% 100%, ${rgba(tono(color, 78), 0.42)} 0%, ${rgba(tono(color, 70), 0.22)} 24%, ${rgba(tono(color, 87), 0.12)} 48%, rgba(255,255,255,0) 74%)`,
        cometa: [prefijo(acento), prefijo(tono(color, 60))],
        satelite: tono(color, 60),
    }
}

// ── Anuncio, adornos y efectos ───────────────────────────────────────────────

export interface ColoresDeAnuncio { fondo: string; texto: string; borde: string }

/** Los colores de la barra de anuncio según su estilo. `sutil` usa las variables de la página. */
export function coloresDeAnuncio(t: Pick<Tematica, 'color' | 'color2' | 'anuncio'>): ColoresDeAnuncio | null {
    if (t.anuncio.estilo === 'sutil') return null
    const a = tono(t.color ?? AZUL_ORBITA, Math.min(hexAHsl(t.color ?? AZUL_ORBITA).l, 52))
    if (t.anuncio.estilo === 'solido') {
        const texto = textoSobre(a)
        return { fondo: conContraste(a, texto, 4.6), texto, borde: 'transparent' }
    }
    // Degradé: del acento al segundo color. El texto es el que mejor se lee
    // sobre los DOS extremos, y cada extremo se corre hasta que ese texto pase.
    const b = t.color2 ?? tono(a, Math.max(20, hexAHsl(a).l - 18))
    const peor = (texto: string) => Math.min(contraste(texto, a), contraste(texto, b))
    const texto = peor('#ffffff') >= peor('#0b1220') ? '#ffffff' : '#0b1220'
    return {
        fondo: `linear-gradient(90deg, ${conContraste(a, texto, 4.6)}, ${conContraste(b, texto, 4.6)})`,
        texto,
        borde: 'transparent',
    }
}

/** Los colores de las luces, los banderines y el confeti: el acento, el segundo y un neutro. */
export function coloresDeFiesta(t: Pick<Tematica, 'color' | 'color2'>): string[] {
    const a = t.color ?? AZUL_ORBITA
    const b = t.color2 ?? tono(a, 82)
    return [tono(a, 62), b, '#f8fafc', tono(a, 78)]
}
