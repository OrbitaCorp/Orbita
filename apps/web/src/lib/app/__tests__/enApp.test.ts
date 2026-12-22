import { describe, expect, it } from 'vitest'
import { appDesdeUserAgent, enApp } from '../enApp'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0.0.0 Mobile Safari/537.36'

describe('appDesdeUserAgent()', () => {
  it('reconoce la app en iOS con su versión', () => {
    expect(appDesdeUserAgent(`${IPHONE} OrbitaApp/1.0.0 (ios)`)).toEqual({ version: '1.0.0', plataforma: 'ios' })
  })

  it('reconoce la app en Android con su versión', () => {
    expect(appDesdeUserAgent(`${ANDROID} OrbitaApp/2.3.1 (android)`)).toEqual({ version: '2.3.1', plataforma: 'android' })
  })

  it('sin plataforma igual es la app', () => {
    expect(appDesdeUserAgent(`${ANDROID} OrbitaApp/1.2`)).toEqual({ version: '1.2', plataforma: null })
  })

  it('una plataforma desconocida no la inventa', () => {
    expect(appDesdeUserAgent(`${ANDROID} OrbitaApp/1.0.0 (windows)`)).toEqual({ version: '1.0.0', plataforma: null })
  })

  it('un navegador común no es la app', () => {
    expect(appDesdeUserAgent(IPHONE)).toBeNull()
    expect(appDesdeUserAgent(ANDROID)).toBeNull()
  })

  it('un WebView ajeno (Instagram, Facebook) no es la app', () => {
    expect(appDesdeUserAgent(`${IPHONE} Instagram 350.0.0.21.90 (iPhone15,2; iOS 19_1)`)).toBeNull()
    expect(appDesdeUserAgent(`${ANDROID} [FB_IAB/FB4A;FBAV/480.0.0.0;]`)).toBeNull()
  })

  it('la marca pegada a otra palabra no cuenta', () => {
    expect(appDesdeUserAgent(`${ANDROID} MiOrbitaApp/1.0.0`)).toBeNull()
  })

  it('sin User-Agent no es la app', () => {
    expect(appDesdeUserAgent(null)).toBeNull()
    expect(appDesdeUserAgent(undefined)).toBeNull()
    expect(appDesdeUserAgent('')).toBeNull()
  })
})

describe('enApp()', () => {
  it('en el servidor (sin navigator de la app) es false', () => {
    // El entorno de estas pruebas es node: navigator no trae la marca de la app.
    expect(enApp()).toBe(false)
  })
})
