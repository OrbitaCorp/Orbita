import { describe, expect, it } from 'vitest'
import type { StorefrontConfigResponse } from '@/lib/storefront/api'
import { crearTraductor, textosUsados } from './idiomas'
import { leerConfigTurismo, mensajeWhatsappCotizador, mensajeWhatsappDestino, textoPrecioTurismo, tituloDestino } from './tipos'

const en = crearTraductor('en', { 'Cataratas del Iguazú': 'Iguazu Falls', 'Viajá tranquilo': 'Travel at ease', 'Salimos todos los días': 'We leave every day' })
const pt = crearTraductor('pt')
const cfg = (secciones: Record<string, unknown>) =>
  ({ business: { name: 'Remises Sur' }, appearance: { storeName: 'Remises Sur', homeTemplateData: { secciones } } }) as unknown as StorefrontConfigResponse

describe('crearTraductor', () => {
  it('traduce lo fijo y completa los datos', () => {
    expect(en.t('Hasta {n} pasajeros', { n: 8 })).toBe('Up to 8 passengers')
    expect(pt.t('Hasta {n} pasajeros', { n: 8 })).toBe('Até 8 passageiros')
  })
  it('lo del dueño sin traducir queda como está', () => {
    expect(en.d('Cataratas del Iguazú ')).toBe('Iguazu Falls')
    expect(en.d('Salto Encantado')).toBe('Salto Encantado')
    expect(en.d('toString')).toBe('toString')
  })
  it('en español no toca nada', () => {
    const es = crearTraductor('es', { Hola: 'Hello' })
    expect([es.t('Llamar'), es.d('Hola')]).toEqual(['Llamar', 'Hola'])
  })
})

describe('la página en otro idioma', () => {
  it('sin nada cargado no queda español', () => {
    const c = leerConfigTurismo(cfg({}), en)
    expect(JSON.stringify(c)).not.toMatch(/[áéíóúñ¿¡]|WhatsApp o llamanos|Traslados/)
    expect(c.heroTitulo).toBe('Travel with Remises Sur')
  })
  it('lo del dueño manda sobre lo de fábrica', () => {
    const c = leerConfigTurismo(cfg({ turismoHero: { titulo: 'Viajá tranquilo', etiqueta: 'Traslados' }, turismoSobreMi: { texto: 'Salimos todos los días' } }), en)
    expect([c.heroTitulo, c.heroEtiqueta, c.sobreTexto]).toEqual(['Travel at ease', 'Transfers', 'We leave every day'])
  })
  it('el precio dice ARS: un «$» se lee como dólares', () => {
    expect(textoPrecioTurismo(25000, en).etiqueta).toBe('From ARS 25,000 approx.')
    expect(textoPrecioTurismo(25000, pt).etiqueta).toBe('A partir de ARS 25.000 aprox.')
  })
  it('título de un destino', () => {
    expect(tituloDestino('Cataratas del Iguazú', en)).toBe('Transfer to Iguazu Falls')
    expect(tituloDestino('Cataratas del Iguazú', pt)).toBe('Traslado para Cataratas del Iguazú')
  })
  it('el mensaje va en el idioma del pasajero, con el destino como lo escribió el dueño', () => {
    const m = mensajeWhatsappDestino('Cataratas del Iguazú', 0, undefined, en)
    expect(m).toContain('Hi!')
    expect(m).toContain('*Cataratas del Iguazú*')
    expect(mensajeWhatsappCotizador({ destino: 'Cataratas del Iguazú', idaYVuelta: true }, pt)).toMatch(/Cataratas del Iguazú[^]*ida e volta/)
  })
})

it('textosUsados deja solo lo que la página dibuja', () => {
  expect(textosUsados({ A: 'a', B: 'b' }, { x: [{ y: ' A ' }], z: 3, w: null })).toEqual({ A: 'a' })
})
