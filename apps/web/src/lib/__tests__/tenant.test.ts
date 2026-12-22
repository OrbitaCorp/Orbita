// De quién es un host: de la plataforma (orbita.site) o de un negocio (lib/tenant.ts).
import { describe, expect, it } from 'vitest'
import { ROOT_DOMAIN, esHostDePlataforma, slugFromHost } from '../tenant'

describe('esHostDePlataforma', () => {
  it('el apex, su www, localhost y una IP son de la plataforma, con o sin puerto', () => {
    for (const host of [ROOT_DOMAIN, `www.${ROOT_DOMAIN}`, `${ROOT_DOMAIN}:3001`, `WWW.${ROOT_DOMAIN.toUpperCase()}`, 'localhost', 'localhost:3001', '127.0.0.1:3001', '192.168.0.14:3001', '10.0.2.2', '[::1]:3001']) {
      expect(esHostDePlataforma(host), host).toBe(true)
    }
  })

  it('el subdominio de un negocio no', () => {
    expect(esHostDePlataforma(`tienda1.${ROOT_DOMAIN}`)).toBe(false)
    expect(esHostDePlataforma(`tienda1.${ROOT_DOMAIN}:3001`)).toBe(false)
    expect(esHostDePlataforma(`www.tienda1.${ROOT_DOMAIN}`)).toBe(false)
  })

  it('el dominio propio de un negocio tampoco, aunque por el nombre no se reconozca como tienda', () => {
    // Es el caso que `slugFromHost` no distingue del apex: los dos dan null.
    expect(slugFromHost('midominiopropio.com')).toBeNull()
    expect(slugFromHost(ROOT_DOMAIN)).toBeNull()
    expect(esHostDePlataforma('midominiopropio.com')).toBe(false)
    expect(esHostDePlataforma('www.midominiopropio.com')).toBe(false)
    // Un nombre que solo termina parecido al de la plataforma no es la plataforma.
    expect(esHostDePlataforma(`no${ROOT_DOMAIN}`)).toBe(false)
  })

  it('sin host no se asume que es la plataforma', () => {
    expect(esHostDePlataforma(null)).toBe(false)
    expect(esHostDePlataforma(undefined)).toBe(false)
    expect(esHostDePlataforma('')).toBe(false)
  })
})
