import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startPendingCheckout, type WizardData } from '@/lib/api'

// Lo que viaja de más con un alta es para el aviso que le llega al equipo de Órbita: de dónde vino. Es opcional y no puede
// frenar nada.

const visita = vi.hoisted(() => ({ origen: undefined as unknown }))
vi.mock('@/lib/analytics/origenVisita', () => ({ origenDeLaVisita: () => visita.origen }))

const pedidos: { ruta: string; cuerpo: unknown }[] = []
beforeEach(() => {
  pedidos.length = 0
  visita.origen = undefined
  vi.stubGlobal('fetch', async (ruta: string, init: RequestInit = {}) => {
    pedidos.push({ ruta: ruta.replace(/^.*(\/subscription\/)/, '$1'), cuerpo: init.body === undefined ? undefined : JSON.parse(String(init.body)) })
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })
  })
})
afterEach(() => vi.unstubAllGlobals())

const CUENTA = { ownerName: 'Carla', email: 'carla@ejemplo.com', password: 'una-clave-de-prueba', businessName: 'Tienda Luna' }
const DATOS = { rubro: 'indumentaria', subrubros: [], latLng: [0, 0] } as unknown as WizardData

describe('el alta dice de dónde vino', () => {
  it('si se sabe, y solo eso', async () => {
    visita.origen = { utmSource: 'instagram', utmMedium: 'paid' }
    await startPendingCheckout(CUENTA, DATOS, 'mensual', undefined, true)
    expect(pedidos).toMatchObject([{ ruta: '/subscription/checkout', cuerpo: { plan: 'mensual', prueba: true, wizard: { rubro: 'indumentaria', origen: { utmSource: 'instagram', utmMedium: 'paid' } } } }])
  })

  it('si no, el alta sale igual, sin mandar nada', async () => {
    await startPendingCheckout(CUENTA, DATOS, 'mensual')
    expect((pedidos[0].cuerpo as { wizard: object }).wizard).not.toHaveProperty('origen')
  })
})
