import { describe, expect, it } from 'vitest'
import { aOrbiEnWhatsapp, enlaceDeOrbi } from './orbiPorWhatsapp'

describe('el WhatsApp de Orbi en el panel', () => {
    it('abre el chat con el número en formato wa.me y el saludo escrito', () => {
        expect(enlaceDeOrbi('+54 9 3757 31-4451')).toBe('https://wa.me/5493757314451?text=Hola%20Orbi')
    })

    it('con el plan Base se muestra igual, marcado; apagado no se muestra; una API anterior cuenta como disponible', () => {
        expect(aOrbiEnWhatsapp({ numero: '+54 1', disponible: false })).toEqual({ numero: '+54 1', sinPlan: true })
        expect(aOrbiEnWhatsapp({ numero: '+54 1', disponible: true })).toEqual({ numero: '+54 1', sinPlan: false })
        expect(aOrbiEnWhatsapp({ numero: '+54 1' })).toEqual({ numero: '+54 1', sinPlan: false })
        expect(aOrbiEnWhatsapp({ numero: null, disponible: false })).toBeNull()
    })
})
