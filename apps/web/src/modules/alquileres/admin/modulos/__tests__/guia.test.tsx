import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, NEGOCIOS_DEMO } from '../../../datos'
import { registrosDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import { guiaDeMiReserva, leerGuia } from '../../../datos/origen/guiaApi'
import GuiaDelHuesped, { guiaVisible } from '../../../storefront/GuiaDelHuesped'
import Guia, { GUIA_VACIA, tieneAlgo } from '../Guia'

const g = { ...GUIA_VACIA, llegada: 'Portón verde', wifi: 'Red', claveWifi: 'clave123', acceso: 'Código 4821', normas: 'Sin fiestas' }

describe('guiaVisible', () => {
  it('sin confirmar no muestra nada', () => expect(guiaVisible(g, { confirmada: false, falta: 0, horasParaLlegar: 1 })).toBeNull())
  it('el wifi y el acceso esperan al pago y a las 48 horas, y no viajan antes', () => {
    const debe = guiaVisible(g, { confirmada: true, falta: 1, horasParaLlegar: 2 })
    expect(debe).toMatchObject({ llegada: 'Portón verde', wifi: null, claveWifi: null, acceso: null, faltaPara: 'pago' })
    expect(guiaVisible(g, { confirmada: true, falta: 0, horasParaLlegar: 49 })?.faltaPara).toBe('fecha')
    expect(guiaVisible(g, { confirmada: true, falta: 0, horasParaLlegar: 48 })).toMatchObject({ wifi: 'Red', claveWifi: 'clave123', acceso: 'Código 4821', faltaPara: null })
  })
  it('si no hay wifi ni acceso cargados, no los promete', () => expect(guiaVisible({ ...GUIA_VACIA, normas: 'x' }, { confirmada: true, falta: 1, horasParaLlegar: 90 })?.faltaPara).toBeNull())
})

describe('lo que ve el huésped', () => {
  const html = (o: Parameters<typeof guiaVisible>[1], datos = g) => renderToStaticMarkup(<GuiaDelHuesped guia={guiaVisible(datos, o)} />)
  it('explica cuándo aparece lo que falta', () => {
    const h = html({ confirmada: true, falta: 0, horasParaLlegar: 200 })
    expect(h).toContain('48 horas antes de tu llegada')
    expect(h).not.toContain('4821')
    expect(h).not.toContain('clave123')
  })
  it('una guía vacía no dibuja nada', () => expect(html({ confirmada: true, falta: 0, horasParaLlegar: 1 }, GUIA_VACIA)).toBe(''))
  it('los enlaces se tocan, y nada del texto se vuelve HTML', () => {
    const h = html({ confirmada: true, falta: 0, horasParaLlegar: 1 }, { ...GUIA_VACIA, llegada: 'Mapa: https://maps.app.goo.gl/x1. <b>hola</b> javascript:alert(1)' })
    expect(h).toContain('href="https://maps.app.goo.gl/x1"')
    expect(h).toContain('&lt;b&gt;hola')
    expect(h).not.toContain('href="javascript')
  })
})

describe('el pedido a la API', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('un 404, un corte o una respuesta rara dan null', async () => {
    for (const f of [async () => new Response('{"guia":{"normas":"x"}}', { status: 404 }), async () => { throw new Error('sin red') }, async () => new Response('<html>'), async () => new Response('{"guia":null}')]) {
      vi.stubGlobal('fetch', f)
      expect(await guiaDeMiReserva('s', 't')).toBeNull()
    }
  })
  it('lee la guía y completa lo que falte', async () => {
    const f = vi.fn<(url: string) => Promise<Response>>(async () => new Response('{"guia":{"llegada":"Portón","wifi":null,"faltaPara":"pago"}}'))
    vi.stubGlobal('fetch', f)
    expect(await guiaDeMiReserva('mi tienda', 'a/b')).toEqual({ llegada: 'Portón', normas: '', contacto: '', recomendaciones: '', wifi: null, claveWifi: null, acceso: null, faltaPara: 'pago' })
    expect(f.mock.calls[0][0]).toMatch(/\/storefront\/mi%20tienda\/alquileres\/guia\/a%2Fb$/)
    expect(leerGuia('hola')).toBeNull()
  })
})

it('la pantalla abre la guía de la primera unidad, con su vista previa', () => {
  const nada = async () => null
  const registros = registrosDeEjemplo('cabana')
  const html = renderToStaticMarkup(<Guia negocio={NEGOCIOS_DEMO.estadia} reservas={[]} clientes={CLIENTES} real modulo={infoDeModulo('cabana', 'guia')} registros={registros} crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  expect(html).toContain('Así lo ve')
  expect(html).toContain('Sin fiestas. Silencio de 23 a 8.')
  expect(html).toContain('(sin guía)')
  expect(tieneAlgo(GUIA_VACIA)).toBe(false)
})
