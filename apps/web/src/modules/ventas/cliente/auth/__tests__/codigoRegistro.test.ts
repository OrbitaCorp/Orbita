// El paso del código al registrarse con un email que ya está en la tienda.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AuthError } from '@/lib/auth/authClient'
import { CodigoRegistro, mensajeDeCodigo, soloCodigo } from '../CodigoRegistro'

describe('soloCodigo', () => {
  it('deja los 6 números, se escriba o se pegue como sea', () => {
    for (const texto of ['123456', ' 123 456 ', '123-456', 'Código: 123456', '123456\n', '12345678']) expect(soloCodigo(texto)).toBe('123456')
    expect(soloCodigo('12a')).toBe('12')
    expect(soloCodigo('hola')).toBe('')
  })
})

describe('mensajeDeCodigo', () => {
  it('distingue el código equivocado, el límite de intentos y un problema de conexión', () => {
    expect(mensajeDeCodigo(new AuthError(400, { message: 'Código inválido o expirado' }))).toMatch(/no es correcto o venció/)
    expect(mensajeDeCodigo(new AuthError(429, null))).toMatch(/Demasiados intentos/)
    expect(mensajeDeCodigo(new AuthError(500, null))).toMatch(/No se pudo confirmar/)
    expect(mensajeDeCodigo(new TypeError('Failed to fetch'))).toMatch(/conexión/)
  })
})

describe('la pantalla', () => {
  const html = (email = 'ana@example.com') => renderToStaticMarkup(createElement(CodigoRegistro, {
    email, nombreTienda: 'Mi Tienda', hrefIngresar: '/login?returnTo=%2Fperfil',
    onConfirmar: async () => {}, onReenviar: async () => {}, onVolver: () => {},
  }))

  it('dice a qué email se mandó, qué pasa con la contraseña y cómo salir', () => {
    const h = html()
    for (const texto of ['Mi Tienda', 'ana@example.com', 'Confirmar y entrar', 'Cambiar el email', 'la reemplaza', 'correo no deseado']) expect(h).toContain(texto)
    expect(h).toContain('href="/login?returnTo=%2Fperfil"')
  })

  it('el campo tiene su etiqueta, abre el teclado numérico y se completa solo desde el celular', () => {
    const h = html()
    expect(h).toMatch(/<label for="registro-codigo"/)
    expect(h).toMatch(/<input id="registro-codigo"[^>]*inputMode="numeric"/i)
    expect(h).toMatch(/autoComplete="one-time-code"/i)
    // Sin maxLength: al pegar "123 456" el navegador lo cortaría antes de sacar el espacio.
    expect(h).not.toMatch(/maxLength/i)
  })

  it('no deja reenviar enseguida', () => {
    expect(html()).toMatch(/<button[^>]*disabled=""[^>]*>Reenviar en 45 s<\/button>/)
  })

  it('un email que trae HTML se ve como texto', () => {
    expect(html('<img src=x>@example.com')).not.toContain('<img')
  })
})
