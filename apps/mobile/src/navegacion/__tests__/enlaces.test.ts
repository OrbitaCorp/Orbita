import { describe, expect, it } from 'vitest'
import type { Reglas } from '../clasificar'
import { urlDeEnlace } from '../enlaces'

const reglas: Reglas = { hostDeLaWeb: 'www.orbita.site', dominioRaiz: 'orbita.site', hostsDeLaApi: [] }
const abrir = (url: string) => `orbita://abrir?url=${encodeURIComponent(url)}`

describe('urlDeEnlace()', () => {
  it('abre una pantalla del superadmin', () => {
    const negocio = 'https://www.orbita.site/superadmin/negocios/b1?pestana=equipo'
    expect(urlDeEnlace(abrir(negocio), reglas)).toBe(negocio)
    expect(urlDeEnlace(abrir('https://www.orbita.site/superadmin'), reglas)).toBe('https://www.orbita.site/superadmin')
  })

  it('acepta el link https directo (links universales)', () => {
    const url = 'https://www.orbita.site/superadmin?seccion=sitio'
    expect(urlDeEnlace(url, reglas)).toBe(url)
  })

  it('no abre el panel de un negocio: en la app no existe', () => {
    expect(urlDeEnlace(abrir('https://mitienda.orbita.site/admin/ventas/pedidos?id=36'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://mitienda.orbita.site/panel'), reglas)).toBeNull()
    expect(urlDeEnlace('https://mitienda.orbita.site/admin/ventas/dashboard', reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://www.orbita.site/admin/b1/ventas/dashboard'), reglas)).toBeNull()
  })

  it('no abre un sitio de afuera con apariencia de Órbita', () => {
    expect(urlDeEnlace(abrir('https://otro.com/superadmin'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://orbita.site.otro.com/superadmin'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://www.orbita.site@otro.com/superadmin'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://mitienda.orbita.site/superadmin'), reglas)).toBeNull()
  })

  it('no abre la entrada, la portada, la API ni las rutas internas', () => {
    expect(urlDeEnlace(abrir('https://www.orbita.site/app'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://www.orbita.site/'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://api.orbita.site/api/v1/algo'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('https://www.orbita.site/api/auth/logout'), reglas)).toBeNull()
  })

  it('no abre nada sin cifrar ni con otro esquema adentro', () => {
    expect(urlDeEnlace(abrir('http://www.orbita.site/superadmin'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('javascript:alert(1)'), reglas)).toBeNull()
    expect(urlDeEnlace(abrir('file:///etc/hosts'), reglas)).toBeNull()
  })

  it('la app de prueba contra la web local (toda http) acepta http, y nada más que eso', () => {
    const local: Reglas = { hostDeLaWeb: 'localhost:3001', dominioRaiz: 'localhost', hostsDeLaApi: [] }
    const admins = 'http://localhost:3001/superadmin?seccion=admins'
    expect(urlDeEnlace(abrir(admins), local, true)).toBe(admins)
    expect(urlDeEnlace(abrir(admins), local)).toBeNull()
    expect(urlDeEnlace(abrir('http://otro.com/superadmin'), local, true)).toBeNull()
    expect(urlDeEnlace(abrir('javascript:alert(1)'), local, true)).toBeNull()
  })

  it('ignora lo que no es un link de la app', () => {
    expect(urlDeEnlace(null, reglas)).toBeNull()
    expect(urlDeEnlace('', reglas)).toBeNull()
    expect(urlDeEnlace('orbita://abrir', reglas)).toBeNull()
    expect(urlDeEnlace('orbita://otra-cosa?url=https%3A%2F%2Fwww.orbita.site%2Fsuperadmin', reglas)).toBeNull()
    expect(urlDeEnlace('orbita://abrir?url=%E0%A4%A', reglas)).toBeNull()
    // Lo que manda Expo Go al abrir el proyecto en desarrollo.
    expect(urlDeEnlace('exp://192.168.0.10:8081', reglas)).toBeNull()
  })
})
