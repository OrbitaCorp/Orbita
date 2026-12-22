import { describe, expect, it } from 'vitest'
import { destinoDeEntrada, pedidoDeLaUrl, rutaDeNotificacion, type ArmadoDeUrls } from '../destino'
import type { AuthUser, Business } from '@/lib/auth/AuthContext'

const produccion: ArmadoDeUrls = {
  viajaASubdominios: true,
  urlDelNegocio: (sub, ruta) => `https://${sub}.orbita.site${ruta}`,
  urlDeOrbita: ruta => `https://orbita.site${ruta}`,
}

const desarrollo: ArmadoDeUrls = { ...produccion, viajaASubdominios: false }

const negocio = (extra: Partial<Business> = {}): Business => ({ id: 'b1', name: 'Mi negocio', subdomain: 'minegocio', mode: 'FULL', ...extra })

const miembro = (business: Business): AuthUser => ({
  type: 'member',
  member: { id: 'm1', name: 'Ana', email: 'ana@x.com' },
  role: 'owner',
  permissions: [],
  business,
})

describe('destinoDeEntrada()', () => {
  it('el equipo de Órbita va al superadmin, en el dominio raíz', () => {
    const admin: AuthUser = { type: 'platform_admin', admin: { id: 'a1', name: 'Ale', email: 'a@x.com', role: 'superadmin' } }
    expect(destinoDeEntrada(admin, produccion)).toEqual({ tipo: 'ir', url: 'https://orbita.site/superadmin' })
  })

  it('recién logueado (la respuesta del login no trae rubro) va a /panel de su negocio, que decide', () => {
    expect(destinoDeEntrada(miembro(negocio()), produccion)).toEqual({ tipo: 'ir', url: 'https://minegocio.orbita.site/panel' })
  })

  it('con sesión previa, una tienda va derecho a su panel', () => {
    const tienda = miembro(negocio({ industry: 'Indumentaria', subrubros: [] }))
    expect(destinoDeEntrada(tienda, produccion)).toEqual({ tipo: 'ir', url: 'https://minegocio.orbita.site/admin/ventas/dashboard' })
  })

  it('un negocio sin rubro cargado es una tienda', () => {
    // GET /auth/me manda el campo aunque esté vacío en la base (null).
    const sinRubro = miembro({ ...negocio(), industry: null as unknown as string })
    expect(destinoDeEntrada(sinRubro, produccion)).toEqual({ tipo: 'ir', url: 'https://minegocio.orbita.site/admin/ventas/dashboard' })
  })

  it('un negocio de Alquileres va a su panel', () => {
    const alquileres = miembro(negocio({ industry: 'alquileres', subrubros: ['canchas'] }))
    expect(destinoDeEntrada(alquileres, produccion)).toEqual({ tipo: 'ir', url: 'https://minegocio.orbita.site/panel/alquileres' })
  })

  it('un negocio de Turnos va a su panel', () => {
    const turnos = miembro(negocio({ industry: 'turnos', subrubros: ['barberia'] }))
    expect(destinoDeEntrada(turnos, produccion)).toEqual({ tipo: 'ir', url: 'https://minegocio.orbita.site/panel/turnos' })
  })

  it('"turnos" escrito a mano como rubro de una tienda no la saca de Tienda', () => {
    const tienda = miembro(negocio({ industry: 'turnos', subrubros: [] }))
    expect(destinoDeEntrada(tienda, produccion)).toEqual({ tipo: 'ir', url: 'https://minegocio.orbita.site/admin/ventas/dashboard' })
  })

  it('en desarrollo sin subdominios se entra por la ruta con el id del negocio', () => {
    expect(destinoDeEntrada(miembro(negocio()), desarrollo)).toEqual({ tipo: 'ir', url: '/admin/b1/ventas/dashboard' })
    const alquileres = miembro(negocio({ industry: 'alquileres' }))
    expect(destinoDeEntrada(alquileres, desarrollo)).toEqual({ tipo: 'ir', url: '/admin/b1/ventas/dashboard' })
  })

  it('un cliente de una tienda no tiene panel', () => {
    const cliente: AuthUser = {
      type: 'customer',
      customer: { id: 'c1', firstName: 'Cli', lastName: null, email: null, avatarUrl: null },
      business: negocio(),
    }
    expect(destinoDeEntrada(cliente, produccion)).toEqual({ tipo: 'sin-panel' })
  })

  it('un negocio de Gimnasio va a su panel', () => {
    const gimnasio = miembro(negocio({ industry: 'gimnasio', subrubros: ['crossfit'] }))
    expect(destinoDeEntrada(gimnasio, produccion)).toEqual({ tipo: 'ir', url: 'https://minegocio.orbita.site/panel/gimnasio' })
  })
})

describe('al tocar una notificación del teléfono', () => {
  const PEDIDO = '/admin/ventas/pedidos?vista=detalle&id=0b8f3c1e-5a2d-4c6b-9e7f-1a2b3c4d5e6f'
  const tienda = miembro(negocio({ industry: 'Indumentaria', subrubros: [] }))

  it('abre la pantalla del aviso en el subdominio del negocio', () => {
    expect(destinoDeEntrada(tienda, produccion, { ir: PEDIDO, negocio: 'minegocio' }))
      .toEqual({ tipo: 'ir', url: `https://minegocio.orbita.site${PEDIDO}` })
    const turnos = miembro(negocio({ industry: 'turnos', subrubros: ['barberia'] }))
    expect(destinoDeEntrada(turnos, produccion, { ir: '/panel/turnos?vista=agenda', negocio: 'minegocio' }))
      .toEqual({ tipo: 'ir', url: 'https://minegocio.orbita.site/panel/turnos?vista=agenda' })
  })

  it('un aviso de otro negocio (la persona entró después con otra cuenta) lleva a su panel de siempre', () => {
    expect(destinoDeEntrada(tienda, produccion, { ir: PEDIDO, negocio: 'otronegocio' }))
      .toEqual({ tipo: 'ir', url: 'https://minegocio.orbita.site/admin/ventas/dashboard' })
  })

  it('el equipo de Órbita sigue yendo al superadmin', () => {
    const admin: AuthUser = { type: 'platform_admin', admin: { id: 'a1', name: 'Ale', email: 'a@x.com', role: 'superadmin' } }
    expect(destinoDeEntrada(admin, produccion, { ir: PEDIDO, negocio: null })).toEqual({ tipo: 'ir', url: 'https://orbita.site/superadmin' })
  })

  it('en desarrollo sin subdominios, la pantalla de Tienda lleva el id del negocio', () => {
    expect(destinoDeEntrada(tienda, desarrollo, { ir: PEDIDO, negocio: 'minegocio' }))
      .toEqual({ tipo: 'ir', url: `/admin/b1/ventas/pedidos?vista=detalle&id=0b8f3c1e-5a2d-4c6b-9e7f-1a2b3c4d5e6f` })
    expect(destinoDeEntrada(tienda, desarrollo, { ir: '/admin/b1/ventas/catalogo', negocio: null }))
      .toEqual({ tipo: 'ir', url: '/admin/b1/ventas/catalogo' })
  })

  it('lee el pedido de la URL de /app', () => {
    const q = new URLSearchParams({ ir: PEDIDO, negocio: 'minegocio' })
    expect(pedidoDeLaUrl(`?${q}`)).toEqual({ ir: PEDIDO, negocio: 'minegocio' })
    expect(pedidoDeLaUrl(`?ir=${encodeURIComponent('/panel/gimnasio?vista=clases&dia=2026-12-07')}`))
      .toEqual({ ir: '/panel/gimnasio?vista=clases&dia=2026-12-07', negocio: null })
    expect(pedidoDeLaUrl('')).toBeNull()
    expect(pedidoDeLaUrl('?negocio=minegocio')).toBeNull()
  })

  it('solo abre pantallas del panel de un negocio: nada de otro sitio, del superadmin ni con vueltas', () => {
    for (const ir of [
      'https://otro.com/admin', '//otro.com/admin', '/superadmin', '/login', '/admin/../superadmin', '/admin/%2e%2e/superadmin',
      '/admin\\otro', '/administrador', '/panelito', '/admin/ventas?x=<script>', 'javascript:alert(1)', `/admin/${'a'.repeat(300)}`,
    ]) {
      expect(rutaDeNotificacion(ir), ir).toBeNull()
    }
    expect(rutaDeNotificacion('/admin/ventas/dashboard')).toBe('/admin/ventas/dashboard')
    expect(rutaDeNotificacion('/panel')).toBe('/panel')
    expect(pedidoDeLaUrl(`?ir=${encodeURIComponent(PEDIDO)}&negocio=${encodeURIComponent('Otro.Sitio')}`)).toBeNull()
  })
})
