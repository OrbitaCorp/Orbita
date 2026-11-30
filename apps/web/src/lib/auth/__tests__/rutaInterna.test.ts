// A dónde se vuelve después de ingresar: siempre a este mismo sitio.
import { describe, expect, it } from 'vitest'
import { rutaInterna } from '../rutaInterna'

/** Lo que hace el navegador con `location.href = destino` parado en la tienda. */
const llegaA = (destino: string) => new URL(destino, 'https://tienda.orbita.site/login')

describe('rutaInterna', () => {
  it('deja pasar las rutas del sitio, con su query y su ancla', () => {
    for (const ruta of [
      '/', '/checkout/datos', '/perfil', '/tienda/rios/mis-turnos', '/tienda/rios/checkout/datos?paso=2&cupon=HOLA%2010',
      '/producto/remera#opiniones', '/tienda/rios/?reclamarSesion=1&reclamarTipo=ruleta', '/buscar?q=https://otro.com//x',
    ]) expect(rutaInterna(ruta)).toBe(ruta)
  })

  const ajenas = [
    'https://otro.com', 'http://otro.com/login', '//otro.com', '///otro.com', '/\\otro.com', '\\\\otro.com', '/\\/otro.com',
    '/\t/otro.com', '/\n/otro.com', '/\r\n//otro.com', '\t//otro.com', ' //otro.com', '/.//otro.com', '/..//otro.com', '/./\\otro.com',
    '/a/..//otro.com', '/%2e//otro.com', '/%2E%2E//otro.com', '//usuario:clave@otro.com',
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', ' javascript:alert(1)', 'data:text/html,x', 'vbscript:x',
    'otro.com', 'tienda/rios', '', '//', 'https:/otro.com', 'https:otro.com',
  ]
  it.each(ajenas)('no acepta %j', (valor) => {
    expect(rutaInterna(valor)).toBe('')
  })

  it('lo que devuelve nunca sale del sitio, sea lo que sea que entre', () => {
    const piezas = ['/', '\\', '.', '..', '\t', '\n', '%2e', '%2f', '%5c', '@', ':', 'otro.com', 'javascript:', '?', '#', ' ', 'a']
    let probadas = 0
    for (const a of piezas) for (const b of piezas) for (const c of piezas) for (const d of piezas) {
      const destino = rutaInterna(`/${a}${b}${c}${d}`)
      if (!destino) continue
      probadas++
      const url = llegaA(destino)
      if (url.origin !== 'https://tienda.orbita.site') throw new Error(`"/${a}${b}${c}${d}" sale a ${url.href}`)
    }
    expect(probadas).toBeGreaterThan(1000)
  })

  it('lo que no es texto no vale (un parámetro repetido llega como lista)', () => {
    for (const valor of [undefined, null, ['/perfil', '//otro.com'], 1, {}]) expect(rutaInterna(valor)).toBe('')
  })
})
