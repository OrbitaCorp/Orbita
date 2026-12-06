// El texto de error que ve la persona cuando la API contesta mal (lib/api.ts).
import { describe, expect, it } from 'vitest'
import { mensajeDeError } from '../api'

describe('mensajeDeError', () => {
  it('el límite de pedidos no se muestra en inglés técnico (QA de Turnos del 06/12)', () => {
    expect(mensajeDeError(429, { statusCode: 429, message: 'ThrottlerException: Too Many Requests' })).toMatch(/demasiados pedidos/)
    expect(mensajeDeError(429, null)).toMatch(/demasiados pedidos/)
  })
  it('un 429 con mensaje propio se respeta', () => {
    expect(mensajeDeError(429, { message: 'Llegaste al tope de fotos de hoy.' })).toBe('Llegaste al tope de fotos de hoy.')
  })
  it('lo demás sigue igual', () => {
    expect(mensajeDeError(400, { message: ['a', 'b'] })).toBe('a, b')
    expect(mensajeDeError(500, { error: 'INTERNAL_ERROR' })).toMatch(/servidor/)
    expect(mensajeDeError(404, {})).toBe('Error 404')
  })
})
