import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUser } from '@/lib/auth/AuthContext'
import type { AdminRow, PlatformAdminRole } from '@/lib/platform/api'
import { BusinessDetailPage } from './BusinessDetailPage'
import { SuperAdminShell } from './Shell'
import { AdminFormModal, NAV, SuperAdminDashboard, navDelRol } from './SuperAdminDashboard'
import { ROLE_LABELS } from './ui'

// El superadmin de la cuenta de demostración (rol REVISOR: la que se les da a Apple y
// a Google para revisar la app). Ve tres secciones, con negocios y consultas de
// ejemplo, y en todas queda a la vista que es una demostración. Para el resto del
// equipo no cambia nada.

// La sesión y la dirección, de mentira: las pantallas se pintan en el servidor.
const estado = vi.hoisted(() => ({ user: null as unknown, query: {} as Record<string, string> }))
vi.mock('next/router', () => ({
  useRouter: () => ({ query: estado.query, isReady: true, pathname: '/superadmin', push: () => Promise.resolve(true), replace: () => Promise.resolve(true) }),
}))
// Tanto el tablero (por hooks/useAuth) como RequireAuth leen la sesión de acá.
vi.mock('@/lib/auth/AuthContext', async (original) => ({
  ...(await original<typeof import('@/lib/auth/AuthContext')>()),
  useAuth: () => ({ status: 'authenticated', user: estado.user, logout: () => Promise.resolve(), marcarContrasenaPropia: () => {} }),
}))

const admin = (role: string, extra: Record<string, unknown> = {}): AuthUser =>
  ({ type: 'platform_admin', admin: { id: 'a1', name: 'Quien entra', email: 'quien.entra@ejemplo.com', role, ...extra } }) as AuthUser
const ids = (items: { id: string }[]) => items.map((n) => n.id)
const leer = (...ruta: string[]) => readFileSync(join(process.cwd(), 'src', 'modules', 'superadmin', ...ruta), 'utf8')

/** Los botones del menú, por su texto. */
const menuDe = (html: string) => [...html.matchAll(/<span class="flex-1 text-left">([^<]+)<\/span>/g)].map((m) => m[1])
/** La sección que el menú marca como abierta. */
const abiertaEn = (html: string) => /<button aria-current="page"[^>]*>(?:<svg[\s\S]*?<\/svg>)?<span class="flex-1 text-left">([^<]+)</.exec(html)?.[1]
const AVISO = /<div class="sa-demo" role="note"><strong>Demostración:<\/strong> los negocios y las consultas son de ejemplo<\/div>/

beforeEach(() => {
  estado.user = null
  estado.query = {}
})

describe('navDelRol', () => {
  it('la cuenta de demostración ve Resumen, Negocios y Soporte, en ese orden, y nada más', () => {
    expect(ids(navDelRol('REVISOR'))).toEqual(['resumen', 'negocios', 'soporte'])
    expect(navDelRol('REVISOR').map((n) => n.label)).toEqual(['Resumen', 'Negocios', 'Soporte'])
  })

  it('a la cuenta de demostración un permiso no le suma ninguna sección', () => {
    expect(ids(navDelRol('REVISOR', ['sitio']))).toEqual(['resumen', 'negocios', 'soporte'])
  })

  it('los demás roles ven lo mismo que antes', () => {
    // Superadmin y quien todavía no tiene rol: el menú entero, tal cual.
    expect(navDelRol('SUPERADMIN')).toBe(NAV)
    expect(navDelRol(undefined)).toBe(NAV)
    // El operador, todo menos «Plantillas», que la API le muestra solo al superadmin.
    expect(ids(navDelRol('OPERATOR'))).toEqual(ids(NAV).filter((id) => id !== 'plantillas'))
    expect(navDelRol('SUPERADMIN', ['sitio'])).toBe(NAV)
    // Y el menú entero sigue teniendo lo que la cuenta de demostración no ve.
    for (const seccion of ['wizard', 'sitio', 'clientes', 'seguimiento', 'dominios', 'duenos', 'descuentos', 'campanias', 'costos', 'orbi', 'modulos', 'auditoria', 'admins', 'logs', 'correo', 'testeo', 'marketing']) {
      expect(ids(NAV), seccion).toContain(seccion)
    }
    // Marketing: las suyas (de los negocios, la cartera y no la lista de siempre), y «Sitio web» solo si se lo habilitaron.
    expect(ids(navDelRol('MARKETING'))).toEqual(['resumen', 'clientes', 'marketing', 'plantillas', 'correo', 'wizard'])
    expect(ids(navDelRol('MARKETING', ['sitio']))).toEqual(['resumen', 'clientes', 'marketing', 'plantillas', 'correo', 'sitio', 'wizard'])
    expect(ids(navDelRol('MARKETING', ['otro']))).toEqual(['resumen', 'clientes', 'marketing', 'plantillas', 'correo', 'wizard'])
  })
})

describe('que se note que es una demostración', () => {
  it('el rol se muestra como «Demostración», y los otros como siempre', () => {
    expect(ROLE_LABELS).toEqual({ SUPERADMIN: 'Super administrador', OPERATOR: 'Operador', MARKETING: 'Marketing', REVISOR: 'Demostración' })
  })

  it('el armazón del superadmin lleva el aviso solo si se le pide', () => {
    const props = { items: navDelRol('REVISOR'), activo: 'resumen' as const, onNavegar: () => {}, usuario: { nombre: 'Quien entra', rol: 'Demostración' }, onCerrarSesion: () => {}, children: 'contenido' }
    const conAviso = renderToStaticMarkup(createElement(SuperAdminShell, { ...props, demostracion: true }))
    expect(conAviso).toMatch(AVISO)
    // El aviso va después de la barra del celular y antes del contenido: es lo primero que se lee.
    expect(conAviso.indexOf('class="sa-demo"')).toBeGreaterThan(conAviso.indexOf('aria-label="Abrir menú"'))
    expect(conAviso.indexOf('class="sa-demo"')).toBeLessThan(conAviso.indexOf('class="sa-contenido"'))
    const sinAviso = renderToStaticMarkup(createElement(SuperAdminShell, props))
    expect(sinAviso).not.toContain('class="sa-demo"')
    expect(sinAviso).not.toContain('son de ejemplo')
  })

  it('el aviso usa los colores del tema: nada fijo que se rompa en oscuro', () => {
    const estilo = /\.sa-demo \{([^}]*)\}/.exec(leer('estilo.ts'))?.[1] ?? ''
    expect(estilo).toContain('position: sticky')
    expect(estilo).toContain('color: var(--chip-warning-fg)')
    expect(estilo).toContain('var(--color-warning-bg)')
    expect(estilo).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/)
    // Sin alto ni ancho fijos, y sin impedir el corte: a 390 px el texto baja de renglón en vez de salirse.
    expect(estilo).not.toMatch(/(?<![-a-z])(?:height|width)\s*:|white-space\s*:|overflow/)
  })
})

describe('el tablero con la cuenta de demostración', () => {
  it('muestra sus tres secciones, su rol y el aviso', () => {
    estado.user = admin('REVISOR')
    const html = renderToStaticMarkup(createElement(SuperAdminDashboard))
    expect(menuDe(html)).toEqual(['Resumen', 'Negocios', 'Soporte', 'Cerrar sesión'])
    expect(abiertaEn(html)).toBe('Resumen')
    expect(html).toMatch(AVISO)
    expect(html).toContain('>Demostración</div>')
    expect(html).not.toContain('Admins')
  })

  it('abre sus secciones por la dirección, y una que no es suya cae en Resumen', () => {
    estado.user = admin('REVISOR')
    estado.query = { seccion: 'soporte' }
    const soporte = renderToStaticMarkup(createElement(SuperAdminDashboard))
    expect(abiertaEn(soporte)).toBe('Soporte')
    expect(soporte).toContain('Las consultas que mandan los negocios desde su panel')
    estado.query = { seccion: 'negocios' }
    const negocios = renderToStaticMarkup(createElement(SuperAdminDashboard))
    expect(abiertaEn(negocios)).toBe('Negocios')
    // La lista completa de negocios, no la de contactos que ve marketing.
    expect(negocios).toContain('Los negocios de clientes. Hacé clic en una fila para ver su detalle.')

    for (const seccion of ['wizard', 'sitio', 'clientes', 'seguimiento', 'dominios', 'duenos', 'descuentos', 'campanias', 'costos', 'orbi', 'modulos', 'auditoria', 'admins', 'logs', 'correo', 'testeo', 'marketing', 'cualquiera']) {
      estado.query = { seccion }
      const html = renderToStaticMarkup(createElement(SuperAdminDashboard))
      expect(abiertaEn(html), seccion).toBe('Resumen')
      expect(menuDe(html), seccion).toEqual(['Resumen', 'Negocios', 'Soporte', 'Cerrar sesión'])
    }
  })

  it('con la contraseña temporal primero elige una propia, como cualquier admin', () => {
    estado.user = admin('REVISOR', { hasTempPassword: true })
    const html = renderToStaticMarkup(createElement(SuperAdminDashboard))
    expect(html).toContain('Elegí tu contraseña')
    expect(menuDe(html)).toEqual([])
  })

  it('para un superadmin no cambia nada: el menú entero y sin aviso', () => {
    estado.user = admin('SUPERADMIN')
    const html = renderToStaticMarkup(createElement(SuperAdminDashboard))
    expect(menuDe(html)).toEqual([...NAV.map((n) => n.label), 'Cerrar sesión'])
    expect(html).not.toContain('class="sa-demo"')
    expect(html).toContain('>Super administrador</div>')
    // Y sigue abriendo cualquier sección por la dirección.
    estado.query = { seccion: 'soporte' }
    expect(abiertaEn(renderToStaticMarkup(createElement(SuperAdminDashboard)))).toBe('Soporte')
    estado.user = admin('MARKETING')
    estado.query = {}
    const marketing = renderToStaticMarkup(createElement(SuperAdminDashboard))
    expect(menuDe(marketing)).toEqual(['Resumen', 'Clientes', 'Marketing', 'Plantillas', 'Correo', 'Wizard', 'Cerrar sesión'])
    expect(marketing).not.toContain('class="sa-demo"')
  })

})

describe('la ficha de un negocio con la cuenta de demostración', () => {
  it('lleva el mismo menú recortado y el aviso', () => {
    estado.user = admin('REVISOR')
    estado.query = { id: 'demo-lapacho-deco' }
    const html = renderToStaticMarkup(createElement(BusinessDetailPage))
    expect(menuDe(html)).toEqual(['Resumen', 'Negocios', 'Soporte', 'Cerrar sesión'])
    expect(html).toMatch(AVISO)
    expect(html).toContain('Volver a Negocios')
  })

  it('para un superadmin, el menú entero y sin aviso', () => {
    estado.user = admin('SUPERADMIN')
    estado.query = { id: 'un-negocio' }
    const html = renderToStaticMarkup(createElement(BusinessDetailPage))
    expect(menuDe(html)).toEqual([...NAV.map((n) => n.label), 'Cerrar sesión'])
    expect(html).not.toContain('class="sa-demo"')
  })

  it('«Enviar a Google» muestra el motivo del 403 en vez de pedir que se pruebe de nuevo', () => {
    expect(leer('GoogleCard.tsx')).toContain('e instanceof PlatformApiError && e.status === 403 ? e.message')
  })
})

describe('Admins: crear la cuenta de demostración', () => {
  const fila = (role: PlatformAdminRole, permisos: string[] = []): AdminRow => ({
    id: 'a2', name: 'Otra cuenta', email: 'otra.cuenta@ejemplo.com', role, jobTitle: null, personalEmail: null, isActive: true,
    hasPassword: true, hasTempPassword: false, hasGoogle: false, lastAccessAt: null, createdAt: '2026-12-01T12:00:00.000Z', permisos,
  })
  const cuadro = (admin: AdminRow | null) => renderToStaticMarkup(createElement(AdminFormModal, { admin, onClose: () => {}, onSaved: () => {} }))
  const AYUDA = 'Es la cuenta que se les da a Apple y a Google para revisar la app. Entra sin el código por mail, ve negocios y consultas de ejemplo y no puede leer ni cambiar nada real.'

  it('el selector de rol la ofrece, junto a los tres de siempre', () => {
    const html = cuadro(null)
    expect([...html.matchAll(/<option value="([A-Z]+)"[^>]*>([^<]+)<\/option>/g)].map((m) => [m[1], m[2]])).toEqual([
      ['OPERATOR', 'Operador'],
      ['MARKETING', 'Marketing (Resumen, Clientes, Wizard, Marketing, Plantillas y Correo)'],
      ['SUPERADMIN', 'Super administrador'],
      ['REVISOR', 'Revisor de las tiendas (demostración)'],
    ])
    // Un admin nuevo sigue naciendo como operador, y sin la ayuda del revisor a la vista.
    expect(html).toContain('<option value="OPERATOR" selected="">')
    expect(html).not.toContain(AYUDA)
  })

  it('al elegirla explica para qué es, y no ofrece permisos extra', () => {
    const html = cuadro(fila('REVISOR'))
    expect(html).toContain('<option value="REVISOR" selected="">')
    expect(html).toContain(AYUDA)
    expect(html).toContain('La cuenta de demostración no lleva permisos extra')
    expect(html).not.toContain('type="checkbox"')
  })

  it('con los otros roles el cuadro es el de siempre', () => {
    const operador = cuadro(fila('OPERATOR', ['sitio']))
    expect(operador).not.toContain(AYUDA)
    expect(operador).toContain('type="checkbox"')
    expect(operador).toContain('Editar y publicar el sitio web')
    const superadmin = cuadro(fila('SUPERADMIN'))
    expect(superadmin).toContain('Un super administrador ya puede todo')
    expect(superadmin).not.toContain(AYUDA)
    // La nota de la contraseña inicial es solo para una cuenta nueva.
    expect(cuadro(null)).toContain('Sin contraseña inicial: entra vinculando su cuenta de Google')
    expect(operador).not.toContain('Sin contraseña inicial')
  })

  it('a la cuenta de demostración no se le mandan permisos, igual que a un superadmin', () => {
    expect(leer('SuperAdminDashboard.tsx')).toContain("permisos: role === 'SUPERADMIN' || esRevisor ? [] : permisos")
  })
})
