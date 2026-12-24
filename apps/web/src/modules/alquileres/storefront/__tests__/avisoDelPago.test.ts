import { describe, expect, it } from 'vitest'
import { avisoDelPago } from '../MiReserva'

describe('lo que se dice al volver de Mercado Pago', () => {
  const r = (acreditada: boolean, estado: 'PENDIENTE' | 'CONFIRMADA' | 'CANCELADA') => ({ acreditada, reserva: { estado } })
  it.each([
    [null, null, /No se completó/],
    [r(true, 'CONFIRMADA'), 'approved', /está confirmada/],
    [r(true, 'CANCELADA'), 'approved', /ya estaba cancelada/],
    [r(false, 'PENDIENTE'), 'pending', /en proceso/],
    [r(false, 'PENDIENTE'), 'approved', /no hace falta pagarla de nuevo/],
    [r(false, 'PENDIENTE'), 'rejected', /no aprobó/],
  ])('caso %#', (res, estado, texto) => expect(avisoDelPago(res, estado)).toMatch(texto))
})
