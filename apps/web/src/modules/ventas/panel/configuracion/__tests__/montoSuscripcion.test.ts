import { describe, expect, it } from 'vitest'
import { cadaCuanto, congeladoQueAplica, fmtMonto, precioPorMes, resumenCobro, textosOpcion } from '../montoSuscripcion'

// Intl separa "$" del número con un espacio duro: se normaliza para comparar.
const n = (s: string) => s.replace(/ /g, ' ')

const MENSUAL = { monto: 16500, meses: 1 }
const SEMESTRAL = { monto: 88000, meses: 6 }
const ANUAL = { monto: 156000, meses: 12 }
const ANUAL_AVANZADO = { monto: 205000, meses: 12 }

describe('fmtMonto', () => {
    it('sin decimales cuando el monto es redondo', () => {
        expect(n(fmtMonto(156000))).toBe('$ 156.000')
    })
    it('con centavos cuando un descuento los deja', () => {
        expect(n(fmtMonto(124800.5))).toBe('$ 124.800,50')
    })
})

describe('precio por período', () => {
    it('el total del período es el monto que se cobra, no el por mes × meses', () => {
        // 14.667 × 6 = 88.002 y 17.083 × 12 = 204.996: el redondeo no tiene que llegar al total.
        expect(precioPorMes(SEMESTRAL)).toBe(14667)
        expect(precioPorMes(ANUAL_AVANZADO)).toBe(17083)
        expect(n(textosOpcion(SEMESTRAL).detalle)).toBe('$ 88.000 cada 6 meses')
        expect(n(textosOpcion(ANUAL_AVANZADO).detalle)).toBe('$ 205.000 por año')
    })
    it('el mensual dice sin compromiso', () => {
        expect(n(textosOpcion(MENSUAL).porMes)).toBe('$ 16.500/mes')
        expect(textosOpcion(MENSUAL).detalle).toBe('Sin compromiso')
    })
    it('cadaCuanto', () => {
        expect(cadaCuanto(1)).toBe('por mes')
        expect(cadaCuanto(6)).toBe('cada 6 meses')
        expect(cadaCuanto(12)).toBe('por año')
    })
})

describe('resumenCobro', () => {
    it('sin código: se cobra el total del período', () => {
        const r = resumenCobro({ precio: ANUAL })
        expect(r.primerCobro).toBe(156000)
        expect(r.motivo).toBe('lista')
        expect(r.detalle).toContain('Pago por Mercado Pago (por año)')
    })

    it('con código: el primer cobro es el amountFinal del backend, después vuelve a la lista', () => {
        const r = resumenCobro({
            precio: SEMESTRAL,
            descuento: { code: 'VUELVO20', percentOff: 20, amountBase: 88000, amountFinal: 70400 },
        })
        expect(r.primerCobro).toBe(70400)
        expect(r.lista).toBe(88000)
        expect(r.motivo).toBe('codigo')
        expect(n(r.detalle)).toBe('Con el código VUELVO20, solo en el primer cobro. Desde el segundo, $ 88.000 cada 6 meses.')
    })
})

// Los comercios de la campaña (precio congelado) que eligen semestral o anual.
describe('precio congelado de campaña', () => {
    const congelado = { monto: 9900, cobros: 3 }

    it('en el mensual se cobra el precio congelado', () => {
        const r = resumenCobro({ precio: MENSUAL, congelado })
        expect(r.primerCobro).toBe(9900)
        expect(r.motivo).toBe('congelado')
        expect(n(r.detalle)).toBe('Precio congelado en tus próximos 3 cobros. Después, $ 16.500 por mes.')
        expect(n(textosOpcion(MENSUAL, 9900).porMes)).toBe('$ 9.900/mes')
        expect(n(textosOpcion(MENSUAL, 9900).tachado ?? '')).toBe('$ 16.500')
        expect(textosOpcion(MENSUAL).tachado).toBeUndefined()
    })

    it('con semestral o anual se cobra la lista y se avisa que el congelado no aplica', () => {
        const r = resumenCobro({ precio: ANUAL, congelado })
        expect(r.primerCobro).toBe(156000)
        expect(r.motivo).toBe('lista')
        expect(r.detalle).toContain('vale solo para el plan mensual')
        expect(congeladoQueAplica(ANUAL, 9900)).toBeNull()
        expect(n(textosOpcion(ANUAL, 9900).detalle)).toBe('$ 156.000 por año')
    })

    it('con semestral o anual puede usar un código sobre la lista', () => {
        const r = resumenCobro({
            precio: ANUAL, congelado,
            descuento: { code: 'X10', percentOff: 10, amountBase: 156000, amountFinal: 140400 },
        })
        expect(r.primerCobro).toBe(140400)
        expect(r.detalle).toContain('vale solo para el plan mensual')
    })

    it('un congelado que no rebaja la lista no se aplica (igual que el backend)', () => {
        expect(resumenCobro({ precio: MENSUAL, congelado: { monto: 18000, cobros: 2 } }).primerCobro).toBe(16500)
    })

    it('un solo cobro congelado', () => {
        expect(resumenCobro({ precio: MENSUAL, congelado: { monto: 9900, cobros: 1 } }).detalle).toContain('en este cobro')
    })
})
