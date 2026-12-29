import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EstadoDelTelefono } from '@/lib/app/puente'
import { CuadroDeInvitacion } from './Invitacion'
import { anotarAhoraNo, dijoAhoraNoHoy, loQueFalta } from './cuandoInvitar'

const TOKEN = 'ExponentPushToken[abcdefghijklmnop]'
const sinPreguntar: EstadoDelTelefono = { disponible: true, permiso: 'sin-preguntar', puedePreguntar: true, token: null }
const negado: EstadoDelTelefono = { disponible: true, permiso: 'denegado', puedePreguntar: false, token: null }
const concedido: EstadoDelTelefono = { disponible: true, permiso: 'concedido', puedePreguntar: false, token: TOKEN }

describe('a qué teléfono se invita', () => {
  it('al que no las tiene activadas, también si ya había dicho que no', () => {
    expect(loQueFalta(sinPreguntar)).toBe('activar')
    // El iPhone pregunta una sola vez: después de un «no», quedan los ajustes.
    expect(loQueFalta(negado)).toBe('ajustes')
    // Android deja preguntar otra vez.
    expect(loQueFalta({ ...negado, puedePreguntar: true })).toBe('activar')
  })

  it('no al que ya las recibe, ni a la app que no las tiene, ni en el navegador', () => {
    expect(loQueFalta(concedido)).toBeNull()
    expect(loQueFalta({ ...sinPreguntar, disponible: false })).toBeNull()
    expect(loQueFalta(null)).toBeNull()
  })
})

describe('después de un «Ahora no»', () => {
  afterEach(() => vi.unstubAllGlobals())
  const lunes = new Date(2026, 11, 28, 23, 50)
  const martes = new Date(2026, 11, 29, 0, 5)

  it('no insiste ese día, y al otro vuelve', () => {
    const guardado = new Map<string, string>()
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) } })
    expect(dijoAhoraNoHoy(lunes)).toBe(false)
    anotarAhoraNo(lunes)
    expect(dijoAhoraNoHoy(lunes)).toBe(true)
    expect(dijoAhoraNoHoy(martes)).toBe(false)
  })

  it('si el teléfono no deja guardar, vale mientras la app siga abierta', () => {
    const falla = () => { throw new Error('sin permiso') }
    vi.stubGlobal('window', { localStorage: { getItem: falla, setItem: falla } })
    anotarAhoraNo(martes)
    expect(dijoAhoraNoHoy(martes)).toBe(true)
    expect(dijoAhoraNoHoy(lunes)).toBe(false)
  })
})

describe('el cuadro', () => {
  const pintar = (telefono: EstadoDelTelefono) => renderToStaticMarkup(createElement(CuadroDeInvitacion, { telefono, onCerrar: () => {} }))
  const botones = (html: string) => [...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[1])

  it('invita a activarlas, y siempre deja decir que no', () => {
    const html = pintar(sinPreguntar)
    expect(html).toContain('<h3>Activá las notificaciones</h3>')
    expect(botones(html)).toEqual(['Ahora no', 'Activar notificaciones'])
    // Lo que la app necesita de lo que se abre encima (apps/mobile/README.md, § El contrato con la web).
    expect(html).toMatch(/role="dialog"[^>]*aria-label="Activá las notificaciones"|aria-label="Activá las notificaciones"[^>]*role="dialog"/)
    expect(html).toContain('aria-label="Cerrar')
  })

  it('a quien ya le dijo que no al iPhone, lo lleva a los ajustes', () => {
    const html = pintar(negado)
    expect(html).toContain('<h3>Las notificaciones están apagadas</h3>')
    expect(botones(html)).toEqual(['Ahora no', 'Abrir los ajustes'])
  })

  it('no dice que están activadas hasta que salió la de prueba', () => {
    expect(botones(pintar(concedido))).toEqual(['Ahora no', 'Activando…'])
    // Con permiso y sin token el teléfono no se pudo conectar: se ofrece reintentar.
    expect(botones(pintar({ ...concedido, token: null }))).toEqual(['Cerrar', 'Reintentar'])
  })

  it('los ejemplos dicen lo mismo que las notificaciones de verdad', () => {
    const api = (ruta: string) => readFileSync(new URL(`../../../../../api/src/${ruta}`, import.meta.url), 'utf8')
    const html = pintar(sinPreguntar)
    expect(html).toContain('Ana pide hablar con una persona')
    expect(api('marketing/whatsapp-ventas/aviso-al-telefono.ts')).toContain('pide hablar con una persona')
    expect(html).toContain('Negocio nuevo: Lapacho Deco')
    expect(html).toContain('Tienda, prueba gratis de 25 días. Llegó por Instagram.')
    const alta = api('subscriptions/avisos-al-telefono.ts')
    for (const parte of ['Negocio nuevo: ', 'prueba gratis de ', '. Llegó por ']) expect(alta, parte).toContain(parte)
    const prueba = api('notificaciones-app/notificaciones-equipo.service.ts')
    const pantalla = readFileSync(new URL('./Invitacion.tsx', import.meta.url), 'utf8')
    for (const parte of ['Notificaciones activadas', 'Este teléfono ya recibe los avisos de Órbita.']) {
      expect(prueba, parte).toContain(`'${parte}'`)
      expect(pantalla, parte).toContain(`'${parte}'`)
    }
  })
})
