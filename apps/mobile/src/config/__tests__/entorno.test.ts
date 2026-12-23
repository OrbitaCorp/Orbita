import { describe, expect, it } from 'vitest'
import { armarEntorno, WEB_DE_PRODUCCION } from '../entorno'
import { esOscuro } from '../../tema'

describe('armarEntorno()', () => {
  it('sin variables apunta a producción', () => {
    const e = armarEntorno({})
    expect(e.origenDeLaWeb).toBe(WEB_DE_PRODUCCION)
    expect(e.urlDeEntrada).toBe('https://www.orbita.site/app')
    // No hay otra puerta: el login común es de los clientes y la app no lo usa.
    expect(Object.keys(e)).not.toContain('urlDeRespaldo')
    expect(e.reglas).toEqual({ hostDeLaWeb: 'www.orbita.site', dominioRaiz: 'orbita.site', hostsDeLaApi: [] })
    expect(e.sinCifrar).toBe(false)
  })

  it('staging: otro dominio y la API en Cloud Run', () => {
    const e = armarEntorno({ web: 'https://caudaliguazu.com.ar/', api: 'https://orbita-api-staging-abc.a.run.app' })
    expect(e.urlDeEntrada).toBe('https://caudaliguazu.com.ar/app')
    expect(e.reglas).toEqual({ hostDeLaWeb: 'caudaliguazu.com.ar', dominioRaiz: 'caudaliguazu.com.ar', hostsDeLaApi: ['orbita-api-staging-abc.a.run.app'] })
  })

  it('local: http, con puerto, y la API en otro puerto', () => {
    const e = armarEntorno({ web: 'http://localhost:3001', api: 'http://localhost:3000, http://10.0.2.2:3000' })
    expect(e.urlDeEntrada).toBe('http://localhost:3001/app')
    expect(e.reglas).toEqual({ hostDeLaWeb: 'localhost:3001', dominioRaiz: 'localhost', hostsDeLaApi: ['localhost:3000', '10.0.2.2:3000'] })
    expect(e.sinCifrar).toBe(true)
  })

  it('local con subdominios: la web en www.orbita.local y los negocios (que van al navegador) colgando de orbita.local', () => {
    const e = armarEntorno({ web: 'http://www.orbita.local:3001', api: 'http://localhost:3000' })
    expect(e.urlDeEntrada).toBe('http://www.orbita.local:3001/app')
    expect(e.reglas).toEqual({ hostDeLaWeb: 'www.orbita.local:3001', dominioRaiz: 'orbita.local', hostsDeLaApi: ['localhost:3000'] })
  })

  it('inspeccionar la página: solo si se pide, y nunca contra producción', () => {
    expect(armarEntorno({}).depurable).toBe(false)
    expect(armarEntorno({ web: 'https://caudaliguazu.com.ar' }).depurable).toBe(false)
    expect(armarEntorno({ web: 'https://caudaliguazu.com.ar', depurar: '1' }).depurable).toBe(true)
    expect(armarEntorno({ web: 'http://localhost:3001', depurar: ' 1 ' }).depurable).toBe(true)
    expect(armarEntorno({ web: 'https://caudaliguazu.com.ar', depurar: 'true' }).depurable).toBe(false)
    // Contra producción no se puede ni pidiéndolo, tampoco si la variable de la web está mal escrita.
    expect(armarEntorno({ depurar: '1' }).depurable).toBe(false)
    expect(armarEntorno({ web: 'https://www.orbita.site/', depurar: '1' }).depurable).toBe(false)
    expect(armarEntorno({ web: 'cualquier cosa', depurar: '1' }).depurable).toBe(false)
  })

  it('el dominio raíz se puede indicar aparte', () => {
    const e = armarEntorno({ web: 'https://panel.ejemplo.com', dominio: '.Ejemplo.com.' })
    expect(e.reglas.dominioRaiz).toBe('ejemplo.com')
  })

  it('una variable mal escrita cae a producción, no a cualquier lado', () => {
    expect(armarEntorno({ web: 'orbita.site' }).origenDeLaWeb).toBe(WEB_DE_PRODUCCION)
    expect(armarEntorno({ web: 'ftp://orbita.site' }).origenDeLaWeb).toBe(WEB_DE_PRODUCCION)
    expect(armarEntorno({ web: '   ' }).origenDeLaWeb).toBe(WEB_DE_PRODUCCION)
    expect(armarEntorno({ web: 'https://www.orbita.site', api: 'no-es-una-url' }).reglas.hostsDeLaApi).toEqual([])
    expect(armarEntorno({ web: 'https://www.orbita.site', dominio: 'con espacios.com' }).reglas.dominioRaiz).toBe('orbita.site')
  })
})

describe('esOscuro()', () => {
  it('los fondos del panel', () => {
    expect(esOscuro('#000000')).toBe(true)
    expect(esOscuro('#070B14')).toBe(true)
    expect(esOscuro('#0F172A')).toBe(true)
    expect(esOscuro('#ffffff')).toBe(false)
    expect(esOscuro('#F8FAFC')).toBe(false)
  })

  it('un color vivo se decide por contraste', () => {
    // Sobre el azul de Órbita el texto oscuro contrasta más que el blanco.
    expect(esOscuro('#3B82F6')).toBe(false)
    expect(esOscuro('#1E3A8A')).toBe(true)
  })

  it('lo que no es un color se trata como oscuro (íconos claros, que es el fondo de la app)', () => {
    expect(esOscuro('rojo')).toBe(true)
    expect(esOscuro('')).toBe(true)
  })
})

describe('el servidor de prueba de las notificaciones', () => {
  it('solo con la web por http, que es probar en una computadora', () => {
    expect(armarEntorno({ web: 'http://localhost:3001', pushDePrueba: 'http://10.0.2.2:3999/' }).pushDePrueba).toBe('http://10.0.2.2:3999')
    expect(armarEntorno({ web: 'http://localhost:3001' }).pushDePrueba).toBeNull()
  })

  it('contra staging o producción no existe, aunque venga la variable', () => {
    expect(armarEntorno({ pushDePrueba: 'http://10.0.2.2:3999' }).pushDePrueba).toBeNull()
    expect(armarEntorno({ web: 'https://caudaliguazu.com.ar', pushDePrueba: 'http://10.0.2.2:3999' }).pushDePrueba).toBeNull()
  })
})
