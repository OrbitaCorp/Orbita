import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IconoResumen } from '../iconos'
import { CuadroDeNovedades } from './Novedades'
import { anotarVistas, leerVistas, loNuevo, yaTiene } from './cuales'
import { NOVEDADES, type Novedad } from './lista'

const iphone = (version: string) => ({ version, plataforma: 'ios' as const })
const android = (version: string) => ({ version, plataforma: 'android' as const })
const cambio = (titulo: string, solo?: 'ios' | 'android') => ({ icono: IconoResumen, titulo, texto: 'Algo.', solo })

describe('la lista', () => {
  it('la versión de la app que se compila tiene su entrada: es lo que se cuenta al actualizarla', () => {
    const { expo } = JSON.parse(readFileSync(new URL('../../../../../mobile/app.json', import.meta.url), 'utf8')) as { expo: { version: string } }
    const suya = NOVEDADES.find((n) => n.version === expo.version)
    expect(suya, `sumá la ${expo.version} en novedades/lista.ts`).toBeDefined()
    // Y le dice algo a los dos teléfonos.
    for (const app of [iphone(expo.version), android(expo.version)]) expect(loNuevo(app, [], [suya!])).not.toBeNull()
  })

  it('cada entrada se reconoce, y se lee de un vistazo', () => {
    expect(new Set(NOVEDADES.map((n) => n.id)).size).toBe(NOVEDADES.length)
    for (const { titulo, texto } of NOVEDADES.flatMap((n) => n.cambios)) {
      expect(titulo.length, titulo).toBeLessThanOrEqual(34)
      expect(titulo, titulo).not.toMatch(/\.$/)
      expect(texto.length, texto).toBeLessThanOrEqual(120)
      expect(texto, texto).toMatch(/\.$/)
    }
  })
})

describe('qué le falta ver a cada teléfono', () => {
  const todas: Novedad[] = [
    { id: 'app-1.0.10', version: '1.0.10', cambios: [cambio('Diez')] },
    { id: 'web', cambios: [cambio('Web'), cambio('Web en iPhone', 'ios')] },
    { id: 'app-1.0.9', version: '1.0.9', cambios: [cambio('Nueve')] },
  ]
  const titulos = (app: ReturnType<typeof iphone> | ReturnType<typeof android>, vistas: string[]) => loNuevo(app, vistas, todas)?.cambios.map((c) => c.titulo)

  it('la 1.0.10 viene después de la 1.0.9', () => {
    expect(yaTiene('1.0.10', '1.0.9')).toBe(true)
    expect(yaTiene('1.0.9', '1.0.10')).toBe(false)
    expect(yaTiene('1.1', '1.1.0')).toBe(true)
    expect(yaTiene('2.0.0', '1.9.9')).toBe(true)
  })

  it('lo de una versión sale recién con esa versión instalada; lo de la web, siempre', () => {
    expect(titulos(iphone('1.0.8'), [])).toEqual(['Web', 'Web en iPhone'])
    expect(titulos(iphone('1.0.9'), [])).toEqual(['Web', 'Web en iPhone', 'Nueve'])
    expect(titulos(android('1.0.10'), [])).toEqual(['Diez', 'Web', 'Nueve'])
  })

  it('cada una se ve una sola vez, aunque una más nueva se haya visto antes', () => {
    // Con la 1.0.8 vio lo de la web; al actualizar le falta lo de las dos versiones.
    expect(titulos(iphone('1.0.10'), ['web'])).toEqual(['Diez', 'Nueve'])
    expect(titulos(iphone('1.0.10'), ['web', 'app-1.0.9', 'app-1.0.10'])).toBeUndefined()
  })

  it('dice la versión solo si algo vino con ella', () => {
    expect(loNuevo(iphone('1.0.8'), [], todas)?.version).toBeNull()
    expect(loNuevo(iphone('1.0.9'), ['web'], todas)?.version).toBe('1.0.9')
  })

  it('después de meses se muestra lo último, y lo demás se da por visto', () => {
    const muchas: Novedad[] = Array.from({ length: 9 }, (_, i) => ({ id: `n${9 - i}`, cambios: [cambio(`Cambio ${9 - i}`)] }))
    const hay = loNuevo(iphone('1.0.0'), [], muchas)
    expect(hay?.cambios.map((c) => c.titulo)).toEqual(['Cambio 9', 'Cambio 8', 'Cambio 7', 'Cambio 6'])
    expect(hay?.ids).toHaveLength(9)
  })
})

describe('las que ya vio', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

  it('quedan anotadas en el teléfono', () => {
    const guardado = new Map<string, string>()
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) } })
    expect(leerVistas()).toEqual([])
    anotarVistas(['a'])
    anotarVistas(['a', 'b'])
    expect(leerVistas()).toEqual(expect.arrayContaining(['a', 'b']))
    expect(JSON.parse([...guardado.values()][0])).toEqual(['a', 'b'])
  })

  it('si no se puede guardar, o lo guardado está roto, el cartel no se repite mientras la app siga abierta', async () => {
    const { anotarVistas: anotar, leerVistas: leer } = await import('./cuales')
    const falla = () => { throw new Error('sin permiso') }
    vi.stubGlobal('window', { localStorage: { getItem: falla, setItem: falla } })
    anotar(['c'])
    expect(leer()).toContain('c')
    vi.stubGlobal('window', { localStorage: { getItem: () => '{roto', setItem: falla } })
    expect(leer()).toContain('c')
  })
})

describe('el cartel', () => {
  const pintar = (hay = loNuevo(iphone('1.0.2'), [])!) => renderToStaticMarkup(createElement(CuadroDeNovedades, { nuevo: hay, onCerrar: () => {} }))

  it('dice qué cambió y se cierra con «Entendido»', () => {
    const html = pintar()
    expect(html).toContain('<h3>La app se actualizó</h3>')
    expect(html).toContain('Ya tenés la versión 1.0.2.')
    expect(html).toContain('Face ID apenas la abrís')
    expect(html).toContain('>Entendido</button>')
    // Lo que la app necesita de lo que se abre encima (apps/mobile/README.md, § El contrato con la web).
    expect(html).toMatch(/role="dialog"[^>]*aria-label="La app se actualizó"/)
    expect(html).toContain('aria-label="Cerrar')
  })

  it('sin una versión nueva no la nombra', () => {
    expect(pintar(loNuevo(iphone('1.0.0'), [])!)).not.toContain('versión')
  })
})
