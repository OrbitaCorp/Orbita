// Lo que cobra Meta por mes: las cuentas de la tabla de Recordatorios y mensajes.
import { describe, expect, it } from 'vitest'
import { PRECIOS_META, VIGENTE_DESDE, costoDe, dolares, fechaCorta, filasDeCosto, porDia, precioPorMensaje } from '../configuracion/preciosMeta'

describe('costo de WhatsApp por mes', () => {
  it('la tabla: 100, 300, 500 y 1.000 recordatorios', () => {
    expect(filasDeCosto()).toEqual([
      { mensajes: '100', porDia: 'unos 4 por día', costo: 'US$ 2,60' },
      { mensajes: '300', porDia: 'unos 12 por día', costo: 'US$ 7,80' },
      { mensajes: '500', porDia: 'unos 19 por día', costo: 'US$ 13' },
      { mensajes: '1.000', porDia: 'unos 38 por día', costo: 'US$ 26' },
    ])
  })

  it('redondea al centavo, sin arrastrar decimales de más', () => {
    expect(costoDe(0)).toBe(0)
    expect(costoDe(7)).toBe(0.18)
    expect(costoDe(100, PRECIOS_META.promocion)).toBe(6.18)
    expect(dolares(1234.5)).toBe('US$ 1.234,50')
    expect(porDia(26)).toBe(1)
  })

  it('el precio por mensaje va completo y la fecha se lee', () => {
    expect(precioPorMensaje(PRECIOS_META.recordatorio)).toBe('US$ 0,026')
    expect(precioPorMensaje(PRECIOS_META.promocion)).toBe('US$ 0,0618')
    expect(PRECIOS_META.promocion).toBeGreaterThan(PRECIOS_META.recordatorio)
    expect(fechaCorta(VIGENTE_DESDE)).toBe('1/10/2026')
  })
})
