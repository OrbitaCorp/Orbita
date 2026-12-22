import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthStatus, AuthUser } from '@/lib/auth/AuthContext'

// La entrada de la app (pages/app/index.tsx), dibujada en el servidor para
// cada estado de la sesión. Vive acá y no al lado de la página porque todo lo
// que hay dentro de `pages/` es una ruta.
//
// Lo que cuida: que la pantalla diga lo que tiene que decir en cada caso y,
// sobre todo, lo que NO puede tener dentro de una app de iOS o Android: alta
// de cuenta, planes, ni "Continuar con Google" (ver el comentario de la página).

const sesion = vi.hoisted(() => ({ status: 'anonymous' as AuthStatus, user: null as AuthUser | null }))

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ status: sesion.status, user: sesion.user, login: vi.fn(), verifyPlatformAdminCode: vi.fn() }),
}))

const { default: EntradaDeLaApp } = await import('@/pages/app/index')

const dibujar = () => renderToStaticMarkup(createElement(EntradaDeLaApp))

const miembro: AuthUser = {
  type: 'member',
  member: { id: 'm1', name: 'Ana', email: 'ana@x.com' },
  role: 'owner',
  permissions: [],
  business: { id: 'b1', name: 'Mi negocio', subdomain: 'minegocio', mode: 'FULL' },
}

beforeEach(() => {
  sesion.status = 'anonymous'
  sesion.user = null
})

describe('la entrada de la app', () => {
  it('sin sesión pide email y contraseña', () => {
    const html = dibujar()
    expect(html).toContain('Ingresá a tu negocio')
    expect(html).toContain('autoComplete="username"')
    expect(html).toContain('autoComplete="current-password"')
    expect(html).toContain('>Ingresar<')
    expect(html).toContain('href="/forgot-password"')
  })

  it('los campos tienen su etiqueta y el botón de ver la contraseña, su nombre', () => {
    const html = dibujar()
    expect(html).toMatch(/<label for="[^"]+">Email<\/label>/)
    expect(html).toMatch(/<label for="[^"]+">Contraseña<\/label>/)
    expect(html).toContain('aria-label="Mostrar la contraseña"')
    expect(html).toContain('aria-pressed="false"')
  })

  it('no ofrece crear una cuenta, ni planes, ni Google, ni volver a la portada', () => {
    const html = dibujar()
    expect(html).not.toMatch(/google/i)
    expect(html).not.toMatch(/onboarding|registr|signup|planes|empez[áa] ac[áa]/i)
    expect(html).not.toContain('href="/"')
    expect(html).not.toMatch(/atr[áa]s/i)
  })

  it('no se indexa', () => {
    // next/head no escribe nada fuera de Next: se mira que la página lo pida.
    const fuente = EntradaDeLaApp.toString()
    expect(fuente).toContain('noindex')
  })

  it('mientras se resuelve la sesión no muestra el formulario', () => {
    sesion.status = 'loading'
    const html = dibujar()
    expect(html).toContain('Un momento…')
    expect(html).not.toContain('<form')
  })

  it('con sesión avisa que está entrando y no muestra el formulario', () => {
    sesion.status = 'authenticated'
    sesion.user = miembro
    const html = dibujar()
    expect(html).toContain('Entrando a tu panel…')
    expect(html).not.toContain('<form')
  })

  it('una cuenta de cliente no tiene panel: lo dice y deja entrar con otra', () => {
    sesion.status = 'authenticated'
    sesion.user = {
      type: 'customer',
      customer: { id: 'c1', firstName: 'Cli', lastName: null, email: null, avatarUrl: null },
      business: miembro.business,
    }
    const html = dibujar()
    expect(html).toContain('Esta cuenta no tiene un panel para administrar.')
    expect(html).toContain('role="alert"')
    expect(html).toContain('<form')
  })
})
