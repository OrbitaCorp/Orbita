import { describe, expect, it } from 'vitest'
import { AZUL_ORBITA, coloresDeAnuncio, coloresDeFiesta, conContraste, contraste, cssDeTematica, hexAHsl, hslAHex, paletaDeEscena, textoSobre, variablesDeAcento } from '../color'
import { aInstante, diaEnArgentina, diaEnPalabras, diasDe, diasHasta, esDia, fechasDelAnio, fechasSinDia, nEsimo, pascua, proximasFechas, rangoEnPalabras, sumarDias, ventanaDe } from '../fechas'
import { TEMATICAS_DE_FABRICA, tematicaDeFabrica } from '../tematicas'

const FONDO_OSCURO = '#000000'
const FONDO_CLARO = '#f6f8fc'
const HEX = /^#[0-9a-f]{6}$/

describe('color', () => {
    it('ida y vuelta entre hex y HSL', () => {
        for (const c of ['#3b82f6', '#ef4444', '#22c55e', '#000000', '#ffffff', '#808080', '#f59e0b']) {
            expect(hslAHex(hexAHsl(c))).toBe(c)
        }
    })

    it('el contraste es el de WCAG', () => {
        expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5)
        expect(contraste('#ffffff', '#ffffff')).toBe(1)
        expect(contraste('#777777', '#ffffff')).toBeCloseTo(4.48, 1)
    })

    it('conContraste aleja el color del fondo hasta cumplir, y si ya cumple no lo toca', () => {
        const amarillo = '#fde047'
        const sobreClaro = conContraste(amarillo, FONDO_CLARO, 4.5)
        expect(contraste(sobreClaro, FONDO_CLARO)).toBeGreaterThanOrEqual(4.5)
        expect(hexAHsl(sobreClaro).l).toBeLessThan(hexAHsl(amarillo).l)
        expect(conContraste('#1d4ed8', FONDO_CLARO, 4.5)).toBe('#1d4ed8')
        // Aunque se pida algo imposible, devuelve un color válido.
        expect(conContraste('#808080', '#808080', 21)).toMatch(HEX)
    })

    it('textoSobre elige el que mejor se lee', () => {
        expect(textoSobre('#000000')).toBe('#ffffff')
        expect(textoSobre('#fde047')).toBe('#0b1220')
    })

    // Lo que importa de verdad: CUALQUIER color que se elija en el editor tiene
    // que dejar el sitio legible, en los dos temas.
    const DE_PRUEBA = [
        ...TEMATICAS_DE_FABRICA.map(t => t.tematica.color).filter((c): c is string => c !== null),
        AZUL_ORBITA, '#ffff00', '#00ff00', '#ffffff', '#000000', '#808080', '#0000ff', '#ff00ff', '#7f1d1d', '#fef9c3',
    ]

    it('el acento se lee sobre el fondo en oscuro y en claro, con cualquier color', () => {
        for (const c of DE_PRUEBA) {
            const v = variablesDeAcento(c)
            // Texto chico (enlaces, etiquetas): 4,5:1. Títulos grandes: 3:1.
            expect(contraste(v.oscuro['--oc-accent'], FONDO_OSCURO), `acento oscuro de ${c}`).toBeGreaterThanOrEqual(4.5)
            expect(contraste(v.oscuro['--oc-title-2'], FONDO_OSCURO), `título oscuro de ${c}`).toBeGreaterThanOrEqual(3)
            expect(contraste(v.claro['--oc-accent'], FONDO_CLARO), `acento claro de ${c}`).toBeGreaterThanOrEqual(4.5)
            expect(contraste(v.claro['--oc-title-2'], FONDO_CLARO), `título claro de ${c}`).toBeGreaterThanOrEqual(4.5)
        }
    })

    it('el título resaltado en oscuro usa el color elegido tal cual cuando sirve para un título', () => {
        expect(variablesDeAcento(AZUL_ORBITA).oscuro['--oc-title-2']).toBe('#3b82f6')
        expect(variablesDeAcento('#ef4444').oscuro['--oc-title-2']).toBe('#ef4444')
        // Uno casi negro no se vería sobre el fondo negro: se aclara.
        expect(variablesDeAcento('#1c1917').oscuro['--oc-title-2']).not.toBe('#1c1917')
    })

    it('el CSS de la temática solo trae variables --oc-* y colores armados acá', () => {
        expect(cssDeTematica({ color: null })).toBe('')
        const css = cssDeTematica({ color: '#ef4444' })
        expect(css.startsWith('.oc-page{')).toBe(true)
        expect(css).toContain('html.light .oc-page{')
        // Nada que cierre el <style> ni abra otra regla por la ventana.
        expect(css).not.toMatch(/[<>@]|url\(|expression|javascript/i)
        expect(css.replace(/\.oc-page\{|html\.light \.oc-page\{|\}/g, '').split(';').every(d => d.startsWith('--oc-'))).toBe(true)
    })

    it('el anuncio de color pleno y el degradé se leen con cualquier color', () => {
        for (const c of DE_PRUEBA) {
            for (const estilo of ['solido', 'degrade'] as const) {
                for (const color2 of [null, '#ffffff', '#000000', '#22c55e']) {
                    const a = coloresDeAnuncio({ color: c, color2, anuncio: { ...tematicaDeFabrica('navidad')!.tematica.anuncio, estilo } })!
                    const fondos = a.fondo.match(/#[0-9a-f]{6}/g)!
                    expect(fondos.length).toBe(estilo === 'solido' ? 1 : 2)
                    for (const f of fondos) expect(contraste(a.texto, f), `${estilo} ${c} ${color2}`).toBeGreaterThanOrEqual(4.5)
                }
            }
        }
        expect(coloresDeAnuncio({ color: '#ef4444', color2: null, anuncio: { ...tematicaDeFabrica('navidad')!.tematica.anuncio, estilo: 'sutil' } })).toBeNull()
    })

    it('la paleta de la escena tiene la forma que espera EscenaEspacial', () => {
        for (const oscuro of [true, false]) {
            const p = paletaDeEscena('#ef4444', oscuro)
            expect(p.glow).toHaveLength(6)
            expect(p.anillo(1)).toMatch(/^rgba\(/)
            expect(p.neblina).toMatch(/^radial-gradient\(/)
            // Los cometas y las estrellas son prefijos a los que el canvas les pega el alfa y el paréntesis.
            for (const prefijo of [p.estrella, ...p.cometa]) expect(prefijo).toMatch(/^rgba\(\d+,\d+,\d+,$/)
        }
    })

    it('los colores de fiesta son siempre cuatro hex', () => {
        for (const t of TEMATICAS_DE_FABRICA) {
            const colores = coloresDeFiesta(t.tematica)
            expect(colores).toHaveLength(4)
            for (const c of colores) expect(c).toMatch(HEX)
        }
    })
})

describe('fechas', () => {
    it('suma días cruzando meses, años y bisiestos', () => {
        expect(sumarDias('2026-12-25', 7)).toBe('2027-01-01')
        expect(sumarDias('2027-01-01', -6)).toBe('2026-12-26')
        expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29')
        expect(sumarDias('2027-02-28', 1)).toBe('2027-03-01')
        expect(diasHasta('2026-11-29', '2026-12-25')).toBe(26)
        expect(diasHasta('2026-12-25', '2026-11-29')).toBe(-26)
    })

    it('reconoce un día válido', () => {
        expect(esDia('2026-12-08')).toBe(true)
        for (const malo of ['2026-13-01', '2026-02-30', '8/12/2026', '', null, 20261208]) expect(esDia(malo)).toBe(false)
    })

    it('el n-ésimo día de la semana', () => {
        expect(nEsimo(2026, 6, 0, 3)).toBe('2026-06-21') // Día del Padre 2026
        expect(nEsimo(2026, 8, 0, 3)).toBe('2026-08-16') // Día del Niño 2026
        expect(nEsimo(2026, 10, 0, 3)).toBe('2026-10-18') // Día de la Madre 2026
        expect(nEsimo(2027, 6, 0, 3)).toBe('2027-06-20')
        expect(nEsimo(2026, 11, 4, 4)).toBe('2026-11-26') // cuarto jueves de noviembre
    })

    it('Pascua', () => {
        expect(pascua(2024)).toBe('2024-03-31')
        expect(pascua(2025)).toBe('2025-04-20')
        expect(pascua(2026)).toBe('2026-04-05')
        expect(pascua(2027)).toBe('2027-03-28')
    })

    it('los días son de Argentina: la ventana va de las 00:00 del primero a las 00:00 del siguiente al último', () => {
        expect(aInstante('2026-12-08')).toBe('2026-12-08T03:00:00.000Z')
        const v = ventanaDe('2026-12-08', '2026-12-25')
        expect(v).toEqual({ desde: '2026-12-08T03:00:00.000Z', hasta: '2026-12-26T03:00:00.000Z' })
        expect(diasDe(v)).toEqual({ desde: '2026-12-08', hasta: '2026-12-25' })
        // Un solo día.
        expect(diasDe(ventanaDe('2026-03-08', '2026-03-08'))).toEqual({ desde: '2026-03-08', hasta: '2026-03-08' })
    })

    it('qué día es en Argentina a una hora dada', () => {
        expect(diaEnArgentina('2026-12-08T02:59:59Z')).toBe('2026-12-07') // 23:59 del 7 en Argentina
        expect(diaEnArgentina('2026-12-08T03:00:00Z')).toBe('2026-12-08')
        expect(diaEnArgentina(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31')
    })

    it('las fechas del año: cada una con una temática que existe y la ventana bien armada', () => {
        const fechas = fechasDelAnio(2026)
        const ids = fechas.map(f => f.id)
        expect(new Set(ids).size).toBe(ids.length)
        for (const f of fechas) {
            expect(tematicaDeFabrica(f.tematica), `temática de ${f.nombre}`).not.toBeNull()
            if (f.dia === null) { expect(f.desde).toBeNull(); expect(f.hasta).toBeNull(); expect(f.nota).toBeTruthy(); continue }
            expect(f.desde! <= f.hasta!).toBe(true)
            expect(f.hasta).toBe(f.dia)
        }
        const por = Object.fromEntries(fechas.map(f => [f.id, f]))
        expect(por['navidad-2026']).toMatchObject({ desde: '2026-12-08', hasta: '2026-12-25' })
        expect(por['anio-nuevo-2026']).toMatchObject({ desde: '2025-12-26', hasta: '2026-01-01' })
        // Año Nuevo arranca el día siguiente al último de Navidad: las dos ventanas no se pisan.
        expect(por['anio-nuevo-2026'].desde! > fechasDelAnio(2025).find(f => f.id === 'navidad-2025')!.hasta!).toBe(true)
    })

    it('las fechas con temática son Navidad y Año Nuevo, y ninguna queda sin día', () => {
        expect(fechasDelAnio(2027).map(f => f.tematica).sort()).toEqual(['anio-nuevo', 'navidad'])
        expect(fechasSinDia(2027)).toEqual([])
    })

    it('lo que viene: desde hoy, en orden, cruzando de año', () => {
        const proximas = proximasFechas('2026-11-29', 4)
        expect(proximas.map(f => f.id)).toEqual(['navidad-2026', 'anio-nuevo-2027', 'navidad-2027'])
        // Una fecha cuya ventana ya empezó pero no terminó sigue figurando.
        expect(proximasFechas('2026-12-20', 1)[0].id).toBe('navidad-2026')
        // Y la que terminó ayer, no.
        expect(proximasFechas('2026-12-26', 1)[0].id).toBe('anio-nuevo-2027')
    })

    it('las fechas en palabras', () => {
        expect(diaEnPalabras('2026-12-08')).toBe('8 de diciembre')
        expect(diaEnPalabras('2026-12-08', true)).toBe('8 de diciembre de 2026')
        expect(rangoEnPalabras('2026-12-08', '2026-12-25')).toBe('del 8 al 25 de diciembre')
        expect(rangoEnPalabras('2026-12-26', '2027-01-01')).toBe('del 26 de diciembre al 1 de enero')
        expect(rangoEnPalabras('2026-03-08', '2026-03-08')).toBe('el 8 de marzo')
    })
})
