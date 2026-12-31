import { describe, expect, it } from 'vitest'
import { ANCHO_CARTEL, lugarDelCartel } from '../cartel'

const ALTO = 200
const PANTALLAS = {
    'celular chico': { ancho: 320, alto: 568 }, celular: { ancho: 390, alto: 844 }, 'celular acostado': { ancho: 844, alto: 390 },
    tablet: { ancho: 768, alto: 1024 }, notebook: { ancho: 1366, alto: 650 }, compu: { ancho: 1920, alto: 1080 },
}

describe.each(Object.entries(PANTALLAS))('el cartel en %s', (_, p) => {
    // Botones chicos en toda la pantalla: esquinas, bordes y centro.
    const cajas = [0.02, 0.5, 0.98].flatMap(x => [0.02, 0.5, 0.98].map(y => ({ left: x * (p.ancho - 100), top: y * (p.alto - 40), width: 100, height: 40 })))

    it('no tapa un botón ni se sale de la pantalla', () => {
        for (const caja of cajas) {
            const l = lugarDelCartel(caja, ALTO, p)
            const celular = p.ancho < 640
            const r = l.tipo === 'suelto' ? { top: l.top, left: l.left, ancho: ANCHO_CARTEL }
                : l.tipo === 'arriba' ? { top: 12, left: 12, ancho: p.ancho - 24 }
                    : { top: p.alto - ALTO - (celular ? 12 : 20), left: celular ? 12 : p.ancho - ANCHO_CARTEL - 20, ancho: celular ? p.ancho - 24 : ANCHO_CARTEL }
            expect(r.top).toBeGreaterThanOrEqual(0)
            expect(r.top + ALTO).toBeLessThanOrEqual(p.alto)
            expect(r.left).toBeGreaterThanOrEqual(0)
            expect(r.left + r.ancho).toBeLessThanOrEqual(p.ancho)
            const separados = r.top >= caja.top + caja.height || r.top + ALTO <= caja.top || r.left >= caja.left + caja.width || r.left + r.ancho <= caja.left
            expect(separados, JSON.stringify({ caja, l })).toBe(true)
        }
    })
})

it('en el celular va al pie, y arriba si lo señalado está abajo', () => {
    const p = PANTALLAS.celular
    expect(lugarDelCartel(null, ALTO, p).tipo).toBe('pie')
    expect(lugarDelCartel({ left: 12, top: 100, width: 366, height: 60 }, ALTO, p).tipo).toBe('pie')
    expect(lugarDelCartel({ left: 12, top: 780, width: 366, height: 50 }, ALTO, p).tipo).toBe('arriba')
    expect(lugarDelCartel({ left: 0, top: 90, width: 390, height: 2000 }, ALTO, p).tipo).toBe('pie')
})
it('una columna alta en la compu deja el cartel al costado', () => {
    expect(lugarDelCartel({ left: 0, top: 0, width: 240, height: 1080 }, ALTO, PANTALLAS.compu)).toEqual({ tipo: 'suelto', top: 12, left: 258 })
})
