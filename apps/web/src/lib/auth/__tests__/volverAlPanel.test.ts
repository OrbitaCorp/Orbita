import { beforeEach, describe, expect, it, vi } from 'vitest'

// El link directo a una pantalla del panel sobrevive al login: con contraseña, con Google y eligiendo espacio.
const APARIENCIA = '/admin/ventas/configuracion?vista=apariencia'

async function en(url: string) {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_ROOT_DOMAIN', 'orbita.site')
  const u = new URL(url)
  const guardado = new Map<string, string>()
  const sessionStorage = {
    getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k),
  }
  vi.stubGlobal('sessionStorage', sessionStorage)
  vi.stubGlobal('window', { location: u, sessionStorage })
  return { ...(await import('../volverAlPanel')), ...(await import('../espacios')) }
}

beforeEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('volver a la pantalla del panel después del login', () => {
  it('sin sesión va al login con la pantalla, y al entrar vuelve a ella', async () => {
    const panel = await en(`https://rama.orbita.site${APARIENCIA}`)
    const login = panel.urlDelLoginDelPanel()
    expect(new URL(login).pathname).toBe('/login')
    const m = await en(login)
    expect(m.urlDelPanel({ id: 'b1', subdomain: 'rama' }, m.vueltaDelLogin())).toBe(`https://rama.orbita.site${APARIENCIA}`)
  })

  it('si entra a otro negocio, va al inicio de ese panel', async () => {
    const m = await en(`https://orbita.site/login?ir=${encodeURIComponent(APARIENCIA)}&de=rama`)
    expect(m.urlDelPanel({ id: 'b2', subdomain: 'otra' }, m.vueltaDelLogin())).toBe('https://otra.orbita.site/panel')
  })

  it('con Google espera guardada, y se usa una sola vez', async () => {
    const m = await en(`https://www.orbita.site/login?ir=${encodeURIComponent(APARIENCIA)}&de=rama`)
    m.guardarVuelta(m.vueltaDelLogin())
    expect(m.tomarVuelta()).toEqual({ ruta: APARIENCIA, slug: 'rama' })
    expect(m.tomarVuelta()).toBeNull()
    m.guardarVuelta({ ruta: APARIENCIA, slug: 'rama' })
    m.guardarVuelta(null) // un login de siempre no arrastra el link de antes
    expect(m.tomarVuelta()).toBeNull()
  })

  it('el inicio del panel y el cierre de sesión llevan al login de siempre', async () => {
    for (const ruta of ['/panel', '/admin/ventas/dashboard', '/admin']) expect((await en(`https://rama.orbita.site${ruta}`)).urlDelLoginDelPanel()).toBe('https://orbita.site/login')
    const m = await en(`https://rama.orbita.site${APARIENCIA}`)
    m.marcarCierreDeSesion()
    expect(m.urlDelLoginDelPanel()).toBe('https://orbita.site/login')
  })

  it('los paneles de los otros módulos también', async () => {
    const m = await en('https://barberia.orbita.site/panel/turnos?seccion=agenda')
    expect(m.urlDelLoginDelPanel()).toBe('https://orbita.site/login?ir=%2Fpanel%2Fturnos%3Fseccion%3Dagenda&de=barberia')
  })

  it('nunca lleva fuera del panel', async () => {
    const { leerVuelta } = await en('https://orbita.site/login')
    for (const ir of ['https://malo.com/admin', '//malo.com/admin', '/\\malo.com', '/admin/../tienda/x', '/administracion', '/superadmin', 'javascript:alert(1)', '/', null, 3]) {
      expect(leerVuelta(ir, 'rama')).toBeNull()
    }
    for (const de of ['malo.com', 'a/b', '', null, 'x@y']) expect(leerVuelta(APARIENCIA, de)).toBeNull()
  })
})
