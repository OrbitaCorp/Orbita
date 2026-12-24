// Las novedades de Turnos: la lista está completa, lleva a pantallas que existen y no se mezcla con la de Tienda.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ESTADO_AYUDA_VACIO } from '@/modules/ventas/panel/ayuda/almacen'
import { BotonDeNovedades } from '@/modules/ventas/panel/ayuda/NovedadesBoton'
import { NOVEDADES, NOVEDAD_LEIDA_DURA_MS, conNovedadLeida, indiceInicialNovedades, novedadesSinVer, novedadesVigentes } from '@/modules/ventas/panel/ayuda/novedades'
import { SUBS_CONFIG } from '../configuracion/datos'
import { NOVEDADES_TURNOS } from '../novedades'
import { REGLAS_SECCIONES } from '../secciones'

const PUBLIC = fileURLToPath(new URL('../../../../../public', import.meta.url))

describe('novedades de Turnos', () => {
  it('cada una está completa, con ids propios que no usa Tienda', () => {
    const ids = NOVEDADES_TURNOS.map(n => n.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.filter(id => NOVEDADES.some(n => n.id === id))).toEqual([])
    for (const n of NOVEDADES_TURNOS) {
      expect(n.titulo.length).toBeGreaterThan(5)
      expect(n.descripcion.length).toBeGreaterThan(20)
      expect(n.imagenes.length).toBeGreaterThan(0)
    }
  })

  it('las imágenes existen', () => {
    for (const n of NOVEDADES_TURNOS) for (const i of n.imagenes) expect({ src: i.src, existe: existsSync(PUBLIC + i.src) }).toEqual({ src: i.src, existe: true })
  })

  it('el botón de cada una lleva a una vista que existe en los dos modos de agenda', () => {
    for (const n of NOVEDADES_TURNOS) {
      if (!n.irA) continue
      const regla = REGLAS_SECCIONES.find(r => r.id === n.irA!.seccion)
      expect({ id: n.id, modos: regla?.modos.length }).toEqual({ id: n.id, modos: 2 })
      if (n.irA.query?.tab) expect(SUBS_CONFIG.map(s => s.id as string)).toContain(n.irA.query.tab)
    }
  })

  it('leer una la saca de las sin leer, y se va a los 3 días contados desde la primera vez', () => {
    const [a, b] = NOVEDADES_TURNOS
    const leida = conNovedadLeida(ESTADO_AYUDA_VACIO, a.id, 1000)
    expect(novedadesSinVer(leida.novedadesVistas, NOVEDADES_TURNOS)).toHaveLength(NOVEDADES_TURNOS.length - 1)
    expect(indiceInicialNovedades(leida.novedadesVistas, NOVEDADES_TURNOS)).toBe(1)
    expect(conNovedadLeida(leida, a.id, 999_999)).toBe(leida)
    expect(novedadesVigentes(leida, 1000 + NOVEDAD_LEIDA_DURA_MS - 1, NOVEDADES_TURNOS)[0].id).toBe(a.id)
    expect(novedadesVigentes(leida, 1000 + NOVEDAD_LEIDA_DURA_MS, NOVEDADES_TURNOS)[0].id).toBe(b.id)
  })

  it('el botón dice cuántas hay sin leer, y el punto solo está si hay', () => {
    const boton = (sinVer: number) => renderToStaticMarkup(createElement(BotonDeNovedades, { sinVer, onAbrir: () => {} }))
    expect(boton(2)).toContain('aria-label="Novedades del panel (2 sin leer)"')
    expect(boton(2)).toContain('<span')
    expect(boton(0)).toContain('aria-label="Novedades del panel"')
    expect(boton(0)).not.toContain('<span')
  })
})
