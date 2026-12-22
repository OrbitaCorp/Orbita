import { describe, expect, it } from 'vitest'
import { headersDeLaApp } from '../bff'

// La sesión del panel dura 60 días adentro de la app de celular y 7 en el
// navegador. A la API le llega el User-Agent del BFF, no el del teléfono: el BFF
// le avisa con X-Orbita-App cuando el pedido viene de la app.

const req = (userAgent?: string) =>
  ({ headers: userAgent === undefined ? {} : { 'user-agent': userAgent } }) as Parameters<typeof headersDeLaApp>[0]

describe('headersDeLaApp', () => {
  it('desde la app, la versión y la plataforma', () => {
    const android = 'Mozilla/5.0 (Linux; Android 15; sdk_gphone64_x86_64 Build/AE3A.240806.043; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.219 Mobile Safari/537.36 OrbitaApp/1.0.0 (android)'
    expect(headersDeLaApp(req(android))).toEqual({ 'X-Orbita-App': '1.0.0 (android)' })
    expect(headersDeLaApp(req('Mozilla/5.0 (iPad) AppleWebKit/605.1.15 OrbitaApp/1.2 (ios)'))).toEqual({ 'X-Orbita-App': '1.2 (ios)' })
    expect(headersDeLaApp(req('Mozilla/5.0 OrbitaApp/1.0.0'))).toEqual({ 'X-Orbita-App': '1.0.0' })
  })

  it('desde un navegador, o sin User-Agent, nada', () => {
    expect(headersDeLaApp(req('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36'))).toEqual({})
    expect(headersDeLaApp(req())).toEqual({})
    expect(headersDeLaApp(req(''))).toEqual({})
  })
})
