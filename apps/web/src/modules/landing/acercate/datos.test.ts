import { describe, expect, it } from 'vitest'
import { conCambio, DETALLES, IDS, LUGARES, recorrido, urge } from './datos'

describe('«Acercate»: lo que se puede hacer en cada negocio', () => {
    it('cada negocio tiene algo pendiente, y haciéndolo todo queda al día', () => {
        for (const id of IDS) {
            const antes = DETALLES[id].filter(urge)
            expect(antes.length, id).toBeGreaterThan(0)
            expect(DETALLES[id].map(d => conCambio(d, d.accion ? { hecho: true } : undefined)).filter(urge), id).toEqual([])
        }
    })

    it('hacer algo siempre cambia lo que dice la ficha, y deshacerlo la deja como estaba', () => {
        for (const id of IDS) for (const d of DETALLES[id]) {
            if (d.accion) { const { ahora, pendiente } = conCambio(d, { hecho: true }); expect([ahora, pendiente], `${id}: ${d.titulo}`).not.toEqual([d.ahora, d.pendiente]) }
            expect(conCambio(d, { hecho: false })).toEqual(d)
            expect(conCambio(d, undefined)).toBe(d)
        }
    })

    it('reservar una hora libre la toma; una tomada no se puede reservar', () => {
        const cancha = DETALLES.canchas[0] // x.xx. desde las 18
        const con = conCambio(cancha, { chips: { 1: 1 } })
        expect(con.chips?.[1]).toMatchObject({ dice: 'Tuya', mia: true })
        expect(con.ahora).toContain('19 h: reservada')
        expect(conCambio(cancha, { chips: { 0: 1 } })).toEqual(cancha)
    })

    it('cobrar no pierde la hora que ya se había reservado', () => {
        const con = conCambio(DETALLES.canchas[0], { hecho: true, chips: { 1: 1 } })
        expect(con.pendiente).toBeUndefined()
        expect(con.chips?.[1].mia).toBe(true)
    })

    it('vender un talle descuenta el stock y no baja de cero', () => {
        const pantalon = DETALLES.tienda[1] // del 38 queda uno
        expect(conCambio(pantalon, { chips: { 1: 1 } }).chips?.[1]).toMatchObject({ dice: 'No hay', si: false, quedan: 0 })
        expect(conCambio(pantalon, { chips: { 1: 9 } }).chips?.[1].quedan).toBe(0)
    })

    it('el recorrido solo pasa por detalles que existen', () => {
        for (const id of IDS) {
            for (const i of LUGARES[id].muestra) expect(DETALLES[id][i], `${id} ${i}`).toBeDefined()
            expect(recorrido(id)[0].vista.paso).toBe('ciudad')
        }
    })
})
