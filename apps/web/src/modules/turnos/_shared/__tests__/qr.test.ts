// El QR de la confirmación lleva el enlace personal del turno. Con un texto que
// no entra, matrizQR() falla: quien lo dibuja pregunta antes (si no, se rompe la
// pantalla de alguien que acaba de reservar).
import { describe, expect, it } from 'vitest'
import { entraEnQR, matrizQR } from '../components/QR'

/** Como el de la API: 24 bytes en base64url (apps/api/src/reservas/dominio/codigos.ts). */
const TOKEN = 'a'.repeat(32)
const enlace = (slug: string) => `https://${slug}.orbita.site/mi-turno/${TOKEN}`

describe('QR', () => {
  it('entra el enlace de un turno de verdad, con un subdominio de largo normal', () => {
    expect(entraEnQR(enlace('barberia-martin-rios'))).toBe(true)
    expect(matrizQR(enlace('barberia-martin-rios'))).toHaveLength(37) // versión 5
    expect(entraEnQR(enlace('a'.repeat(44)))).toBe(true)
  })

  it('entraEnQR avisa justo cuando matrizQR fallaría, también con acentos (cuentan bytes)', () => {
    for (const texto of ['x'.repeat(106), 'x'.repeat(107), 'ñ'.repeat(53), 'ñ'.repeat(54), enlace('a'.repeat(63))]) {
      if (entraEnQR(texto)) expect(() => matrizQR(texto)).not.toThrow()
      else expect(() => matrizQR(texto)).toThrow()
    }
    expect(entraEnQR('x'.repeat(106))).toBe(true)
    expect(entraEnQR('x'.repeat(107))).toBe(false)
  })
})
