// Las fechas en las que conviene ambientar el sitio, con la temática que le toca
// a cada una y la ventana sugerida. Lo usa Superadmin → Sitio web → Calendario
// para ofrecer "Programar" con todo cargado.
//
// Hoy son dos, las que tienen temática de fábrica: Navidad y Año Nuevo (ver
// tematicas.ts). Una fecha nueva se suma en fechasDelAnio junto con su temática;
// para las que se mueven de un año a otro están nEsimo (el tercer domingo de
// octubre) y pascua.
//
// Las fechas son DÍAS en hora de Argentina ('AAAA-MM-DD'), no instantes: recién
// al programar se pasan a instantes (aInstante). Argentina no cambia la hora
// desde 2009, así que el corrimiento es fijo (UTC-3).

export type Dia = string // 'AAAA-MM-DD'

const DOS = (n: number) => String(n).padStart(2, '0')
const dia = (anio: number, mes: number, d: number): Dia => `${anio}-${DOS(mes)}-${DOS(d)}`

// Las cuentas de días van en UTC puro (mediodía, para que ningún corrimiento
// cruce de día): acá no hay husos, solo aritmética de calendario.
const aUtc = (d: Dia) => new Date(`${d}T12:00:00Z`)
const deUtc = (f: Date): Dia => dia(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate())

export function sumarDias(d: Dia, n: number): Dia {
    const f = aUtc(d)
    f.setUTCDate(f.getUTCDate() + n)
    return deUtc(f)
}

export function esDia(v: unknown): v is Dia {
    return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && deUtc(aUtc(v)) === v
}

/** El n-ésimo día de la semana de un mes (diaSemana: 0 = domingo … 6 = sábado). */
export function nEsimo(anio: number, mes: number, diaSemana: number, n: number): Dia {
    const primero = new Date(Date.UTC(anio, mes - 1, 1, 12))
    const corrimiento = (diaSemana - primero.getUTCDay() + 7) % 7
    return dia(anio, mes, 1 + corrimiento + (n - 1) * 7)
}

/** Domingo de Pascua (calendario gregoriano, algoritmo anónimo de Meeus/Jones/Butcher). */
export function pascua(anio: number): Dia {
    const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
    const i = Math.floor(c / 4), k = c % 4
    const l = (32 + 2 * e + 2 * i - h - k) % 7
    const m = Math.floor((a + 11 * h + 22 * l) / 451)
    const mes = Math.floor((h + l - 7 * m + 114) / 31)
    return dia(anio, mes, ((h + l - 7 * m + 114) % 31) + 1)
}

// ── Días ↔ instantes ─────────────────────────────────────────────────────────

/** Las 00:00 de ese día en Argentina, como instante. */
export function aInstante(d: Dia): string {
    return new Date(`${d}T00:00:00-03:00`).toISOString()
}

/** Qué día es en Argentina en ese instante. */
export function diaEnArgentina(instante: Date | string): Dia {
    const t = typeof instante === 'string' ? new Date(instante) : instante
    return deUtc(new Date(t.getTime() - 3 * 60 * 60 * 1000))
}

/**
 * De "del 8 al 25 inclusive" a la ventana que guarda la API: desde las 00:00 del
 * primer día hasta las 00:00 del día SIGUIENTE al último (el final no entra).
 */
export function ventanaDe(desde: Dia, hastaInclusive: Dia): { desde: string; hasta: string } {
    return { desde: aInstante(desde), hasta: aInstante(sumarDias(hastaInclusive, 1)) }
}

/** El camino inverso: de la ventana guardada a los dos días que ve la persona. */
export function diasDe(ventana: { desde: string; hasta: string }): { desde: Dia; hasta: Dia } {
    return { desde: diaEnArgentina(ventana.desde), hasta: sumarDias(diaEnArgentina(ventana.hasta), -1) }
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** "8 de diciembre" (con el año si se pide: "8 de diciembre de 2026"). */
export function diaEnPalabras(d: Dia, conAnio = false): string {
    const [a, m, x] = d.split('-').map(Number)
    return `${x} de ${MESES[m - 1]}${conAnio ? ` de ${a}` : ''}`
}

/** "8 dic". */
export function diaCorto(d: Dia): string {
    const [, m, x] = d.split('-').map(Number)
    return `${x} ${MESES_CORTOS[m - 1]}`
}

/** "del 8 al 25 de diciembre" / "del 26 de diciembre al 1 de enero". */
export function rangoEnPalabras(desde: Dia, hasta: Dia): string {
    if (desde === hasta) return `el ${diaEnPalabras(desde)}`
    const mismoMes = desde.slice(0, 7) === hasta.slice(0, 7)
    return mismoMes
        ? `del ${Number(desde.slice(8))} al ${diaEnPalabras(hasta)}`
        : `del ${diaEnPalabras(desde)} al ${diaEnPalabras(hasta)}`
}

/** Cuántos días faltan de `hoy` a `d` (negativo si ya pasó). */
export function diasHasta(hoy: Dia, d: Dia): number {
    return Math.round((aUtc(d).getTime() - aUtc(hoy).getTime()) / 86_400_000)
}

// ── Las fechas ───────────────────────────────────────────────────────────────

export interface FechaImportante {
    id: string
    nombre: string
    /** La temática de fábrica que le va (tematicas.ts). */
    tematica: string
    /** El día en sí. null = no tiene fecha fija (hoy ninguna: quedó previsto para las que anuncia CACE cada año). */
    dia: Dia | null
    /** Ventana sugerida para tener el sitio ambientado, los dos días incluidos. */
    desde: Dia | null
    hasta: Dia | null
    /** Aclaración para el editor (por qué esos días, cómo se calcula). */
    nota?: string
}

const conVentana = (id: string, nombre: string, tematica: string, d: Dia, diasAntes: number, nota?: string): FechaImportante =>
    ({ id, nombre, tematica, dia: d, desde: sumarDias(d, -diasAntes), hasta: d, nota })

/** Las fechas de un año, en orden. Los `id` llevan el año para poder mezclar dos años en una lista. */
export function fechasDelAnio(anio: number): FechaImportante[] {
    const fechas: FechaImportante[] = [
        conVentana('anio-nuevo', 'Año Nuevo', 'anio-nuevo', dia(anio, 1, 1), 6, 'Desde el 26 de diciembre, cuando termina la Navidad.'),
        conVentana('navidad', 'Navidad', 'navidad', dia(anio, 12, 25), 17, 'Desde el 8 de diciembre, cuando se arma el arbolito.'),
    ]
    return fechas.map(f => ({ ...f, id: `${f.id}-${anio}` }))
}

/**
 * Lo que viene: las fechas con día cuya ventana todavía no terminó, de este año
 * y del que sigue, en orden. Las que no tienen fecha fija van aparte
 * (fechasSinDia).
 */
export function proximasFechas(hoy: Dia, cantidad = 8): FechaImportante[] {
    const anio = Number(hoy.slice(0, 4))
    return [...fechasDelAnio(anio), ...fechasDelAnio(anio + 1)]
        .filter((f): f is FechaImportante & { dia: Dia; desde: Dia; hasta: Dia } => f.hasta !== null && f.hasta >= hoy)
        .sort((a, b) => (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0))
        .slice(0, cantidad)
}

export function fechasSinDia(anio: number): FechaImportante[] {
    return fechasDelAnio(anio).filter(f => f.dia === null)
}
