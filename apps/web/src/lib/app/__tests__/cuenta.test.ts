import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AuthUser } from '@/lib/auth/AuthContext'
import { avisaLaEntrada, cuentaDe, EVENTO_SALIR } from '../cuenta'

// La sesión, a los ojos de la app de celular: es del equipo de Órbita, y con ella la
// app pide la huella, la cara o el patrón del teléfono (apps/mobile/src/bloqueo).
// Acá se cuida el acuerdo entre las dos puntas, que viven en carpetas distintas.

const negocio = { id: 'b1', name: 'Mi negocio', subdomain: 'minegocio', mode: 'FULL' } as const
const leer = (...ruta: string[]) => readFileSync(join(process.cwd(), ...ruta), 'utf8')

describe('cuentaDe()', () => {
  it('el superadmin es del equipo; el dueño o el empleado de un negocio no cuenta para la app', () => {
    const admin = { type: 'platform_admin', admin: { id: 'a1', name: 'Ale', email: 'ale@orbita.site', role: 'SUPERADMIN' } } as unknown as AuthUser
    const dueno = { type: 'member', member: { id: 'm1', name: 'Ana', email: 'ana@x.com' }, role: 'owner', permissions: [], business: negocio } as AuthUser
    expect(cuentaDe(admin)).toBe('equipo')
    expect(cuentaDe(dueno)).toBeNull()
  })

  it('un cliente de una tienda tampoco, y sin sesión no hay cuenta', () => {
    const cliente = { type: 'customer', customer: { id: 'c1', firstName: 'Cli', lastName: null, email: null, avatarUrl: null }, business: negocio } as AuthUser
    expect(cuentaDe(cliente)).toBeNull()
    expect(cuentaDe(null)).toBeNull()
    expect(cuentaDe(undefined)).toBeNull()
  })
})

describe('quién le avisa a la app', () => {
  it('en la entrada avisa la propia pantalla (sabe si la persona recién entró); en el resto, _app', () => {
    expect(avisaLaEntrada('/app')).toBe(true)
    expect(avisaLaEntrada('/superadmin')).toBe(false)
    expect(avisaLaEntrada('/admin/[negocioId]/ventas/[[...seccion]]')).toBe(false)
    expect(leer('src', 'pages', '_app.tsx')).toContain('<CuentaEnLaApp />')
  })

  it('la entrada dice de quién es la sesión ANTES de irse al panel', () => {
    const entrada = leer('src', 'pages', 'app', 'index.tsx')
    const cuenta = entrada.indexOf("avisarALaApp({ tipo: 'cuenta'")
    const yendose = entrada.indexOf("avisarALaApp({ tipo: 'entrada', estado: 'redirigiendo' })")
    expect(cuenta).toBeGreaterThan(-1)
    expect(yendose).toBeGreaterThan(cuenta)
    // "Recién entró" sale de un intento con contraseña, no de haber visto el formulario.
    expect(entrada).toContain('recien: entrandoConClave.current')
  })

  it('la entrada no deja en "Entrando…" a la cuenta de un negocio, tenga uno o varios', () => {
    const entrada = leer('src', 'pages', 'app', 'index.tsx')
    expect(entrada).toContain("resultado.type !== 'platform_admin'")
    expect(entrada).toContain("resultado.type !== 'elegir_espacio'")
  })
})

describe('el acuerdo con la app (apps/mobile)', () => {
  const mensajes = leer('..', 'mobile', 'src', 'puente', 'mensajes.ts')
  const guion = leer('..', 'mobile', 'src', 'puente', 'guion.ts')

  it('la app entiende el aviso de la cuenta con los mismos valores', () => {
    expect(mensajes).toContain("case 'cuenta':")
    expect(mensajes).toContain("m.de === 'equipo'")
    expect(mensajes).not.toContain("'negocio'")
  })

  it('el pedido de cerrar la sesión llega con el evento que la web escucha', () => {
    expect(EVENTO_SALIR).toBe('orbitaapp:salir')
    expect(guion).toContain(`new Event('${EVENTO_SALIR}')`)
  })
})
