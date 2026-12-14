import { describe, expect, it } from 'vitest'
import { enlaceDeOrbi } from './orbiPorWhatsapp'

describe('el WhatsApp de Orbi en el panel', () => {
    it('abre el chat con el número en formato wa.me y el saludo escrito', () => {
        expect(enlaceDeOrbi('+54 9 3757 31-4451')).toBe('https://wa.me/5493757314451?text=Hola%20Orbi')
    })
})
