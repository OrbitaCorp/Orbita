// El cambio de año: cuánto falta para la medianoche del 1 de enero y cuánto
// asoma ya el número nuevo. Lo usan los globos y el contador de la portada
// (landing/components/v2/tematica/DetallesAnioNuevo.tsx).
//
// La medianoche es la de Argentina, igual que las fechas del Calendario
// (fechas.ts). No lleva el año escrito: sale del día, así que el año que viene
// los globos pasan solos de 2027 a 2028.

import { aInstante, diaEnArgentina } from './fechas'

export interface CambioDeAnio {
    /** El año que se va y el que llega. */
    de: number
    a: number
    /** Milisegundos que faltan. 0 = ya es año nuevo. */
    falta: number
}

/** En enero el cambio ya pasó (se festeja el año que empezó); el resto del año se cuenta hacia el que viene. */
export function cambioDeAnio(ahora: number): CambioDeAnio {
    const [anio, mes] = diaEnArgentina(new Date(ahora)).split('-').map(Number)
    if (mes === 1) return { de: anio - 1, a: anio, falta: 0 }
    return { de: anio, a: anio + 1, falta: Math.max(0, Date.parse(aInstante(`${anio + 1}-01-01`)) - ahora) }
}

export interface PartesDeCuenta { dias: number; horas: number; min: number; seg: number }

/** Se redondea para arriba: el contador llega a 0 justo cuando cambia el año, y no un segundo antes. */
export function partesDeCuenta(falta: number): PartesDeCuenta {
    const s = Math.ceil(Math.max(0, falta) / 1000)
    return { dias: Math.floor(s / 86_400), horas: Math.floor((s % 86_400) / 3600), min: Math.floor((s % 3600) / 60), seg: s % 60 }
}

const DIA = 86_400_000
/** Desde cuándo sube: los días que dura la temática (del 26 de diciembre al 1 de enero). */
const VENTANA = 6 * DIA
const ASOMO_MINIMO = 0.16
const ASOMO_MAXIMO = 0.34

/**
 * Cuánto asoma el número nuevo, de 0 (escondido) a 1 (en su lugar). Sube de a
 * poco todos los días y se frena antes de la mitad: hasta la medianoche el que
 * se lee es el año en curso.
 */
export function asomoDelNuevo(falta: number): number {
    if (falta <= 0) return 1
    const avance = 1 - Math.min(falta, VENTANA) / VENTANA
    return ASOMO_MINIMO + (ASOMO_MAXIMO - ASOMO_MINIMO) * avance
}
