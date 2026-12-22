import { describe, expect, it } from 'vitest'
import type { Reglas } from '../clasificar'
import { urlDeEnlace } from '../enlaces'

const reglas: Reglas = { hostDeLaWeb: 'www.orbita.site', dominioRaiz: 'orbita.site', hostsDeLaApi: [], entradaDeRespaldo: false }
const abrir = (url: string) => `orbita://abrir?url=${encodeURIComponent(url)}`

describe('urlDeEnlace()', () => {
  it('abre una pantalla del panel de un negocio', () => {
    const pedido = 'https://mitienda.orbita.site/admin/ventas/pedidos?id=36'
    expect(urlDeEnlace(abrir(pedido), reglas)).toBe(pedido)
  })

  it('abre el superadmin', () => {
    expect(urlDeEnlace(abrir('https://www.orbita.site/superadmin'), reglas)).toBe('https://www.orbita.site/superadmin')
  })

  it('acepta el link https directo (links universales)', () => {
    const url = 'https://mitienda.orbita.site/admin/ventas/dashboard'
    expect(urlDeEnlace(url, reglas)).toBe(url)
  })

  it('no abre un sitio de afuera con apariencia de Órbita', () => {
    expect(urlDeEnlace(abrir('https://otro.com/admin'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://orbita.site.otro.com/admin'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://www.orbita.site@otro.com/admin'), reglas)).toBeNull()
  })

  it('no abre la tienda, la API ni las rutas internas', () => {
    expect(urlDeEnlace(abrir('https://mitienda.orbita.site/'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://api.orbita.site/api/v1/algo'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://mitienda.orbita.site/api/auth/logout'), reglas)).toBeNull()
  })

  it('no abre nada sin cifrar ni con otro esquema adentro', () => {
    expect(urlDeEnlace(abrir('http://mitienda.orbita.site/admin/ventas'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('javascript:alert(1)'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('file:///etc/hosts'), reglas)).toBeNull()
  })

  it('la app de prueba contra la web local (toda http) acepta http, y nada más que eso', () => {
    const local: Reglas = { hostDeLaWeb: 'www.orbita.local:3001', dominioRaiz: 'orbita.local', hostsDeLaApi: [], entradaDeRespaldo: false }
    const pedidos = 'http://mitienda.orbita.local:3001/admin/ventas/pedidos'
    expect(urlDeEnlace(abrir(pedidos), local, true)).toBe(pedidos)
    expect(urlDeEnlace(abrir(pedidos), local)).toBeNull()
    expect(urlDeEnlace(abrir('http://otro.com/admin'), local, true)).toBeNull()
    expect(urlDeEnlace(abrir('javascript:alert(1)'), local, true)).toBeNull()
  })

  it('ignora lo que no es un link de la app', () => {
    expect(urlDeEnlace(null, reglas)).toBeNull()
    expect(urlDeEnlace('', reglas)).toBeNull()
    expect(urlDeEnlace('orbita://abrir', reglas)).toBeNull()
    expect(urlDeEnlace('orbita://otra-cosa?url=https%3A%2F%2Fmitienda.orbita.site%2Fadmin', reglas)).toBeNull()
    expect(urlDeEnlace('orbita://abrir?url=%E0%A4%A', reglas)).toBeNull()
    // Lo que manda Expo Go al abrir el proyecto en desarrollo.
    expect(urlDeEnlace('exp://192.168.0.10:8081', reglas)).toBeNull()
  })
})
