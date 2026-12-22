// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest'
import { armarGuion, avisarALaPagina } from '../guion'
import { leerMensaje } from '../mensajes'

// La app le cuenta a la página cómo están las notificaciones del teléfono
// (avisarALaPagina → app.recibir del guion). La web lo lee de
// window.__orbitaApp.notificaciones y se entera por el evento
// 'orbitaapp:notificaciones' (apps/web/src/lib/app/telefono.ts).

const correr = (codigo: string) => new Function(codigo)()
type ConNotificaciones = { notificaciones?: unknown }

beforeAll(() => {
  window.ReactNativeWebView = { postMessage: () => {} }
  correr(armarGuion({ version: '1.2.3', plataforma: 'android' }))
})

describe('las notificaciones, de la app a la página', () => {
  it('dejan el estado en la página y lo avisan', () => {
    let avisos = 0
    window.addEventListener('orbitaapp:notificaciones', () => { avisos++ })
    const estado = { disponible: true, permiso: 'concedido', puedePreguntar: false, token: 'ExponentPushToken[abcdefghij]' }
    correr(avisarALaPagina({ tipo: 'notificaciones', estado }))
    expect((window.__orbitaApp as ConNotificaciones).notificaciones).toEqual(estado)
    expect(avisos).toBe(1)
  })

  it('lo que no tiene la forma esperada no toca nada', () => {
    const antes = (window.__orbitaApp as ConNotificaciones).notificaciones
    correr('window.__orbitaApp.recibir({ tipo: "otra-cosa", estado: {} }); window.__orbitaApp.recibir(null); window.__orbitaApp.recibir({ tipo: "notificaciones", estado: "texto" });')
    expect((window.__orbitaApp as ConNotificaciones).notificaciones).toBe(antes)
  })

  it('sin el guion en la página no rompe nada', () => {
    const guardado = window.__orbitaApp
    window.__orbitaApp = undefined
    expect(() => correr(avisarALaPagina({ tipo: 'notificaciones', estado: {} }))).not.toThrow()
    window.__orbitaApp = guardado
  })
})

describe('cerrar la sesión, de la app a la página', () => {
  it('la pantalla de bloqueo le pide a la página que cierre la sesión, y no toca las notificaciones', () => {
    let pedidos = 0
    window.addEventListener('orbitaapp:salir', () => { pedidos++ })
    const antes = (window.__orbitaApp as ConNotificaciones).notificaciones
    correr(avisarALaPagina({ tipo: 'salir' }))
    expect(pedidos).toBe(1)
    expect((window.__orbitaApp as ConNotificaciones).notificaciones).toBe(antes)
  })
})

describe('las notificaciones, de la página a la app', () => {
  it('la app entiende lo que pide la web', () => {
    for (const accion of ['estado', 'pedir', 'ajustes'] as const) {
      expect(leerMensaje(JSON.stringify({ orbita: 1, tipo: 'notificaciones', accion }))).toEqual({ tipo: 'notificaciones', accion })
    }
    expect(leerMensaje(JSON.stringify({ orbita: 1, tipo: 'notificaciones', accion: 'borrar-todo' }))).toBeNull()
  })
})
