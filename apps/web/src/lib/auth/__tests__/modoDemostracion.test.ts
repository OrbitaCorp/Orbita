import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enModoDemo, esCuentaDeDemostracion, establecerModoDemo } from '@/lib/platform/demo/modo'
import { AuthProvider, useAuth, type AuthUser } from '../AuthContext'

// El modo demostración del superadmin se prende y se apaga con el usuario de la
// sesión, y lo hace AuthContext en el mismo paso en que lo cambia. Acá se cuida eso:
// que solo lo prenda la cuenta de demostración (rol REVISOR), que entrar con otra
// cuenta o salir lo apague, y que ningún `setUser` que pone o saca al usuario se
// escape de avisar.

vi.mock('next/router', () => ({ useRouter: () => ({ pathname: '/app', query: {} }) }))

const revisor = { type: 'platform_admin', admin: { id: 'r1', name: 'Revisión de las tiendas', email: 'revision@ejemplo.com', role: 'REVISOR' } } as AuthUser
const superadmin = { type: 'platform_admin', admin: { id: 'a1', name: 'Alguien del equipo', email: 'equipo@ejemplo.com', role: 'SUPERADMIN' } } as AuthUser
const negocio = { id: 'b1', name: 'Mi negocio', subdomain: 'minegocio', mode: 'FULL' }
const dueno = { type: 'member', member: { id: 'm1', name: 'Ana', email: 'ana@ejemplo.com' }, role: 'owner', permissions: [], business: negocio } as AuthUser
const cliente = { type: 'customer', customer: { id: 'c1', firstName: 'Cli', lastName: null, email: null, avatarUrl: null }, business: negocio } as AuthUser

const respuesta = (status: number, cuerpo: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => cuerpo }) as Response
const fetchMock = vi.fn()

/** Las funciones de la sesión, tomadas de un AuthProvider pintado en el servidor (sin navegador). */
function sesion(): ReturnType<typeof useAuth> {
  let tomada: ReturnType<typeof useAuth> | undefined
  const Espia = () => {
    tomada = useAuth()
    return null
  }
  renderToStaticMarkup(createElement(AuthProvider, null, createElement(Espia)))
  return tomada!
}

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(respuesta(200))
  vi.stubGlobal('fetch', fetchMock)
  establecerModoDemo(false)
})
afterEach(() => {
  vi.unstubAllGlobals()
  establecerModoDemo(false)
})

describe('quién es la cuenta de demostración', () => {
  it('solo el admin de plataforma con rol REVISOR', () => {
    expect(esCuentaDeDemostracion(revisor)).toBe(true)
    expect(esCuentaDeDemostracion(superadmin)).toBe(false)
    for (const role of ['OPERATOR', 'MARKETING', 'revisor', '']) {
      expect(esCuentaDeDemostracion({ type: 'platform_admin', admin: { id: 'a', name: 'x', email: 'x@ejemplo.com', role } }), role).toBe(false)
    }
    // El rol de un miembro de un negocio es otra cosa, se llame como se llame.
    expect(esCuentaDeDemostracion({ ...dueno, role: 'REVISOR' } as AuthUser)).toBe(false)
    expect(esCuentaDeDemostracion(cliente)).toBe(false)
    expect(esCuentaDeDemostracion(null)).toBe(false)
    expect(esCuentaDeDemostracion(undefined)).toBe(false)
  })

  it('el modo arranca apagado', () => {
    expect(enModoDemo()).toBe(false)
    establecerModoDemo(true)
    expect(enModoDemo()).toBe(true)
  })
})

describe('AuthContext prende y apaga el modo con el usuario de la sesión', () => {
  it('la cuenta de demostración entra sin el código, y el modo ya está prendido cuando login() termina', async () => {
    fetchMock.mockResolvedValueOnce(respuesta(200, { ...revisor, token: 'un-token' }))
    const entro = await sesion().login('revision@ejemplo.com', 'una-clave')
    expect(entro).toEqual(revisor)
    expect(enModoDemo()).toBe(true)
  })

  it('al salir se apaga', async () => {
    establecerModoDemo(true)
    await sesion().logout()
    expect(enModoDemo()).toBe(false)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/logout')
  })

  it('alguien del equipo no lo prende; y si venía prendido, se apaga recién cuando termina de entrar', async () => {
    establecerModoDemo(true)
    // La contraseña está bien pero falta el código del mail: todavía no hay sesión nueva, la que estaba sigue siendo la de antes.
    fetchMock.mockResolvedValueOnce(respuesta(200, { type: 'platform_admin_mfa_required', email: 'equipo@ejemplo.com' }))
    const s = sesion()
    expect(await s.login('equipo@ejemplo.com', 'una-clave')).toEqual({ type: 'platform_admin_mfa_required', email: 'equipo@ejemplo.com' })
    expect(enModoDemo()).toBe(true)
    // Con el código entra: ahora sí la sesión es de alguien del equipo.
    fetchMock.mockResolvedValueOnce(respuesta(200, { ...superadmin, token: 'otro-token' }))
    expect(await s.verifyPlatformAdminCode('equipo@ejemplo.com', '123456')).toEqual(superadmin)
    expect(enModoDemo()).toBe(false)
  })

  it('el dueño de un negocio y quien recién se registra tampoco lo prenden, y lo apagan si venía prendido', async () => {
    establecerModoDemo(true)
    fetchMock.mockResolvedValueOnce(respuesta(200, { ...dueno, token: 't' }))
    await sesion().login('ana@ejemplo.com', 'una-clave')
    expect(enModoDemo()).toBe(false)

    establecerModoDemo(true)
    fetchMock.mockResolvedValueOnce(respuesta(200, { ...cliente, token: 't' }))
    await sesion().register({ firstName: 'Cli', email: 'cli@ejemplo.com', password: 'una-clave' })
    expect(enModoDemo()).toBe(false)
  })

  it('una contraseña mal no toca el modo', async () => {
    fetchMock.mockResolvedValueOnce(respuesta(401, { error: 'INVALID_CREDENTIALS' }))
    await expect(sesion().login('revision@ejemplo.com', 'mal')).rejects.toMatchObject({ status: 401 })
    expect(enModoDemo()).toBe(false)
  })
})

describe('ningún cambio de usuario se escapa', () => {
  const fuente = readFileSync(join(process.cwd(), 'src', 'lib', 'auth', 'AuthContext.tsx'), 'utf8')

  it('cada setUser que pone o saca al usuario pasa por conSuModo, que fija el modo antes de avisarle a React', () => {
    const llamadas = [...fuente.matchAll(/\bsetUser\(([^\r\n]*)/g)].map((m) => m[1])
    // Los que solo retocan al usuario que ya está (el avatar, la contraseña temporal, el modo de venta) reciben una función.
    const retoques = llamadas.filter((a) => a.startsWith('(prev)'))
    const cambios = llamadas.filter((a) => !a.startsWith('(prev)'))
    expect(retoques).toHaveLength(3)
    // Al rearmar la sesión con /me (3), al entrar, con el código, al registrarse y al salir (2).
    expect(cambios).toHaveLength(8)
    for (const argumento of cambios) expect(argumento.startsWith('conSuModo(')).toBe(true)
    expect(fuente).toMatch(/function conSuModo<U extends AuthUser \| null>\(user: U\): U \{\s*establecerModoDemo\(esCuentaDeDemostracion\(user\)\)\s*return user\s*\}/)
  })

  it('el modo no se fija en un efecto: llegaría después de que los hijos ya pidieron sus datos', () => {
    // La única llamada es la de conSuModo.
    expect(fuente.match(/establecerModoDemo\(/g)).toHaveLength(1)
  })

  it('nadie más lo prende ni lo apaga: solo AuthContext', () => {
    const raiz = join(process.cwd(), 'src')
    for (const archivo of [['lib', 'platform', 'api.ts'], ['modules', 'superadmin', 'SuperAdminDashboard.tsx'], ['modules', 'superadmin', 'BusinessDetailPage.tsx'], ['modules', 'superadmin', 'Shell.tsx'], ['lib', 'platform', 'demo', 'resolver.ts']]) {
      expect(readFileSync(join(raiz, ...archivo), 'utf8'), archivo.join('/')).not.toContain('establecerModoDemo')
    }
  })
})
