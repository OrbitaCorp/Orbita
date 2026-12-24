import { describe, expect, it } from 'vitest'
import type { AuthUser } from '@/lib/auth/AuthContext'
import { destinoDeEntrada, pedidoDeLaUrl, rutaDeAviso } from '../destino'

// A dónde va quien entra a la app (lib/app/destino.ts): la app es del equipo de
// Órbita, así que solo una cuenta de la plataforma tiene a dónde ir.

const urls = { urlDeOrbita: (ruta: string) => `https://www.orbita.site${ruta}` }
const negocio = { id: 'b1', name: 'Mi negocio', subdomain: 'minegocio', mode: 'FULL' } as const

const delEquipo = (role: string): AuthUser =>
  ({ type: 'platform_admin', admin: { id: 'a1', name: 'Ale', email: 'ale@orbita.site', role } }) as unknown as AuthUser

describe('destinoDeEntrada()', () => {
  it('el equipo de Órbita va al superadmin, con cualquier rol', () => {
    for (const rol of ['SUPERADMIN', 'OPERATOR', 'MARKETING']) {
      expect(destinoDeEntrada(delEquipo(rol), urls)).toEqual({ tipo: 'ir', url: 'https://www.orbita.site/superadmin' })
    }
  })

  it('el dueño o el empleado de un negocio no entra: la app no muestra el panel de un negocio', () => {
    const dueno = { type: 'member', member: { id: 'm1', name: 'Ana', email: 'ana@x.com' }, role: 'owner', permissions: [], business: negocio } as AuthUser
    expect(destinoDeEntrada(dueno, urls)).toEqual({ tipo: 'solo-equipo' })
    const empleado = { ...dueno, role: 'staff' } as AuthUser
    expect(destinoDeEntrada(empleado, urls)).toEqual({ tipo: 'solo-equipo' })
  })

  it('el cliente de una tienda tampoco', () => {
    const cliente = { type: 'customer', customer: { id: 'c1', firstName: 'Cli', lastName: null, email: null, avatarUrl: null }, business: negocio } as AuthUser
    expect(destinoDeEntrada(cliente, urls)).toEqual({ tipo: 'solo-equipo' })
  })

  it('con la pantalla de una notificación, el equipo va a esa pantalla del superadmin', () => {
    expect(destinoDeEntrada(delEquipo('OPERATOR'), urls, '/superadmin?seccion=soporte')).toEqual({ tipo: 'ir', url: 'https://www.orbita.site/superadmin?seccion=soporte' })
    // Lo que no es del superadmin no se abre aunque llegue: va al inicio.
    expect(destinoDeEntrada(delEquipo('SUPERADMIN'), urls, '/admin/ventas/pedidos')).toEqual({ tipo: 'ir', url: 'https://www.orbita.site/superadmin' })
    expect(destinoDeEntrada(delEquipo('SUPERADMIN'), urls, 'https://otro.com/superadmin')).toEqual({ tipo: 'ir', url: 'https://www.orbita.site/superadmin' })
  })

  it('la notificación no le abre nada a la cuenta de un negocio', () => {
    const dueno = { type: 'member', member: { id: 'm1', name: 'Ana', email: 'ana@x.com' }, role: 'owner', permissions: [], business: negocio } as AuthUser
    expect(destinoDeEntrada(dueno, urls, '/superadmin?seccion=soporte')).toEqual({ tipo: 'solo-equipo' })
  })
})

describe('rutaDeAviso() y pedidoDeLaUrl()', () => {
  it('acepta las pantallas del superadmin, con su sección', () => {
    expect(rutaDeAviso('/superadmin')).toBe('/superadmin')
    expect(rutaDeAviso('/superadmin?seccion=soporte')).toBe('/superadmin?seccion=soporte')
    expect(rutaDeAviso('/superadmin/negocios/b1')).toBe('/superadmin/negocios/b1')
    expect(pedidoDeLaUrl('?ir=%2Fsuperadmin%3Fseccion%3Dnegocios')).toBe('/superadmin?seccion=negocios')
  })

  it('no abre el panel de un negocio, otro sitio, ni nada raro', () => {
    for (const mala of [
      '/admin/ventas/pedidos', '/panel/turnos', '/app', '/', '/superadministracion',
      'https://otro.com/superadmin', '//otro.com/superadmin', '/superadmin/../admin', '/superadmin//x',
      '/superadmin?seccion=<script>', 'javascript:alert(1)', '', 12, null, undefined, 'x'.repeat(400),
    ]) expect(rutaDeAviso(mala), String(mala).slice(0, 40)).toBeNull()
    expect(pedidoDeLaUrl('')).toBeNull()
    expect(pedidoDeLaUrl('?ir=%2Fadmin')).toBeNull()
    expect(pedidoDeLaUrl('?otra=cosa')).toBeNull()
  })
})
