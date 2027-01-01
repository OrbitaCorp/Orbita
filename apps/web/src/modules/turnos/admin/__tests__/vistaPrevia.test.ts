// La vista previa de Apariencia en un negocio real: su sitio, no la demo (en producción /turnos-demo da 404).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RUBROS_TURNOS, rubroPorKey, semanaDe } from '../../datos'
import { temaDe, plantillasDelRubro } from '../../storefront/tema'
import { leerPrevia, rutaDelNegocio } from '../../storefront/piezas'
import { vestirDePrueba } from '../../storefront/SitioReal'
import { datosMini } from '../configuracion/MiniSitio'
import VistaPrevia, { armarPisar, direccionesDePrevia } from '../configuracion/VistaPrevia'
import { rubroDelPanel } from '../PanelTurnos'

const query = (src: string) => Object.fromEntries(new URL(src, 'https://x').searchParams)

describe('vista previa de un negocio real', () => {
  const de = (pagina: 'negocio' | 'reserva') => direccionesDePrevia({ slug: 'rios', rubroKey: 'barberia', pagina, simple: true, probar: 'oro', diseno: 'partida' })

  it('carga su sitio con lo que se está probando, y «en otra pestaña» abre el publicado', () => {
    expect(de('negocio')).toEqual({ src: '/tienda/rios?preview=1&probar=oro&diseno=partida', publica: '/tienda/rios' })
    expect(de('reserva')).toEqual({ src: '/tienda/rios/reserva?preview=1&probar=oro&diseno=partida', publica: '/tienda/rios/reserva' })
  })

  it('el marco nunca apunta a la demo y muestra la dirección del negocio', () => {
    const rubro = rubroDelPanel({ rubro: 'barberia', nombre: 'Ríos Barber', slug: 'rios' })
    const p = plantillasDelRubro(rubro)[0]
    const html = renderToStaticMarkup(createElement(VistaPrevia, { rubroKey: rubro.key, probar: p.id, pisar: armarPisar(rubro, p), alto: '600px', subdominio: 'rios', slug: 'rios', forma: 'simple' }))
    expect(html).toContain('src="/tienda/rios?preview=1')
    expect(html).toContain('rios.orbita.site')
    expect(html).not.toContain('turnos-demo')
  })

  it('sin negocio (la demo) sigue cargando el sitio del rubro', () => {
    expect(direccionesDePrevia({ rubroKey: 'barberia', pagina: 'negocio', simple: true, probar: 'oro', diseno: 'partida' }).src).toBe('/turnos-demo/simple?rubro=barberia&probar=oro&diseno=partida')
  })

  it('los links de adentro la conservan: desde la portada no se llega a una reserva de verdad', () => {
    const previa = leerPrevia(query(de('negocio').src))
    expect(previa).toEqual({ probar: 'oro', diseno: 'partida' })
    expect(leerPrevia(query(rutaDelNegocio('rios', previa)('reserva', 'barberia', { servicio: 'Corte' })))).toEqual(previa)
    // Una visita real no tiene nada de esto.
    expect(leerPrevia({ probar: 'oro' })).toBeNull()
    expect(rutaDelNegocio('rios')('reserva', 'barberia')).toBe('/tienda/rios/reserva')
  })

  it('viste el sitio con la plantilla elegida, en todos los rubros', () => {
    for (const { key } of RUBROS_TURNOS) {
      const rubro = rubroDelPanel({ rubro: key, nombre: 'Mío', slug: 'mio' })
      for (const p of plantillasDelRubro(rubro)) {
        const t = temaDe(vestirDePrueba(rubro, { probar: p.id, diseno: '' }))
        // Los mismos colores y la misma foto que el panel va a reemplazar por los ajustes.
        const pisar = armarPisar(rubro, p)
        expect([key, p.id, t.c, t.fotoHero]).toEqual([key, p.id, pisar.base, pisar.fotoOriginal])
      }
    }
    const sin = rubroPorKey('barberia')
    expect(vestirDePrueba(sin, null)).toBe(sin)
  })
})

describe('la identidad del negocio en su panel', () => {
  it('ninguna pantalla muestra el negocio de ejemplo del rubro', () => {
    for (const base of RUBROS_TURNOS) {
      const rubro = rubroDelPanel({ rubro: base.key, nombre: 'Ríos Barber', slug: 'rios' })
      const t = temaDe(rubro)
      expect([base.key, t.nombre, t.telefono, t.direccion, t.instagram]).toEqual([base.key, 'Ríos Barber', '', '', ''])
      expect(datosMini(rubro, t).ceja).toBe(base.label)
      // Lo que no es identidad queda como estaba.
      expect(semanaDe(rubro)).toEqual(semanaDe(rubroPorKey(base.key)))
      expect(rubro.servicios).toBe(rubroPorKey(base.key).servicios)
    }
  })
})
