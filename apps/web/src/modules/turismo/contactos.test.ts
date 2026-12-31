import { describe, expect, it } from 'vitest'
import { canalDe, compararContactos, vieneDeAnuncio } from './contactos'
import { urlLlamar, urlWhatsappMensaje } from './tipos'

describe('contactos del sitio de Traslados', () => {
  it('cuenta los botones que arma el sitio, y no el de compartir ni los demás enlaces', () => {
    expect(canalDe(urlLlamar('5493757000000'))).toBe('llamar')
    expect(canalDe(urlWhatsappMensaje('5493757000000', 'Hola'))).toBe('whatsapp')
    expect(canalDe('https://wa.me/?text=mira')).toBeNull()
    expect(canalDe('/traslados/aeropuerto')).toBeNull()
    expect(canalDe('https://ejemplo.com/?u=https://wa.me/549')).toBeNull()
    expect(canalDe(null)).toBeNull()
  })

  it('sabe si la visita vino de un anuncio de Google', () => {
    expect(vieneDeAnuncio('?gclid=abc')).toBe(true)
    expect(vieneDeAnuncio('?utm_source=x&gbraid=1')).toBe(true)
    expect(vieneDeAnuncio('?gclid=')).toBe(false)
    expect(vieneDeAnuncio('')).toBe(false)
  })

  it('compara en palabras, y calla si antes no había nada', () => {
    expect(compararContactos(47, 31)).toBe('16 más que en los 30 días anteriores')
    expect(compararContactos(3, 5)).toBe('2 menos que en los 30 días anteriores')
    expect(compararContactos(5, 5)).toContain('Igual')
    expect(compararContactos(5, 0)).toBeNull()
  })
})
