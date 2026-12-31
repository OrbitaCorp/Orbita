// El alta del punto de venta: sus pasos, los 13 rubros y a dónde vuelve si se corta en el pago.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CLAVES_SUBRUBROS, SUBRUBROS } from '@/modules/pos/datos/subrubros'
import { DATOS_INICIALES, moduloHabilitado, pasosDe, rutaDeVuelta, validar, type DatosAlta } from '../modelo'
import { PasoModulo } from '../PasoModulo'
import { PasoMostrador } from '../PasoMostrador'

const contexto = { sub: 'libre', mail: 'libre', servicios: [] } as unknown as Parameters<typeof validar>[2]
const errores = (mostradores: string[]) => Object.keys(validar('mostrador', { ...DATOS_INICIALES, modulo: 'pos', mostradores } as DatosAlta, contexto))

describe('alta del punto de venta', () => {
  it('no pide página: del rubro va a los datos del negocio y a la cuenta', () => {
    expect(pasosDe('pos').map(p => p.id)).toEqual(['modulo', 'mostrador', 'negocio', 'ubicacion', 'cuenta', 'pago'])
  })
  it('viene cerrada, y las demos no la muestran abierta', () => {
    expect(moduloHabilitado('pos', true)).toBe(false)
    expect(moduloHabilitado('pos', false)).toBe(false)
  })
  it('mientras está cerrada, su tarjeta no aparece ni como «Próximamente»', () => {
    for (const real of [true, false]) {
      const h = renderToStaticMarkup(<PasoModulo elegido={null} onElegir={() => {}} real={real} />)
      expect(h).toContain('Tienda')
      expect(h).not.toContain('Punto de venta')
    }
  })
  it('hay que elegir por lo menos un rubro', () => {
    expect(errores([])).toEqual(['mostradores'])
    expect(errores(['kiosco', 'verduleria'])).toEqual([])
  })
  it('ofrece los 13 y marca los elegidos', () => {
    const h = renderToStaticMarkup(<PasoMostrador elegidos={['kiosco', 'verduleria']} onCambio={() => {}} />)
    for (const k of CLAVES_SUBRUBROS) expect(h, k).toContain(`<b>${SUBRUBROS[k].nombre}</b>`)
    expect(h.match(/aria-pressed="true"/g)).toHaveLength(2)
    expect(h).toContain('2 elegidos')
  })
  it('al volver del plan sigue siendo un punto de venta', () => {
    expect(rutaDeVuelta({ rubro: 'pos', subrubros: ['kiosco'] })).toBe('/onboarding/rubro?paso=cuenta')
  })
})
