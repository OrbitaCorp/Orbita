import { describe, expect, it, vi } from 'vitest'
import { PlatformApiError, type AvisoRecibido } from '@/lib/platform/api'
import { cambiarAviso, porDia } from './datos'

describe('elegir qué avisos llegan', () => {
  const con = (guardar: (tipo: string, recibe: boolean) => Promise<unknown>) => {
    const visto: [string, boolean][] = []
    return { visto, op: { poner: (t: string, r: boolean) => void visto.push([t, r]), guardar } }
  }

  it('se ve al toque, antes de que conteste la API', async () => {
    let contestar = () => {}
    const { visto, op } = con(() => new Promise<void>((listo) => { contestar = listo }))
    const cambio = cambiarAviso('soporte', false, op)
    expect(visto).toEqual([['soporte', false]])
    contestar()
    expect(await cambio).toBeNull()
    expect(visto).toEqual([['soporte', false]])
  })

  it('si no se pudo guardar vuelve a como estaba, y lo dice', async () => {
    const { visto, op } = con(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await cambiarAviso('detalle', false, op)).toBe('No se pudo guardar el cambio. Revisá la conexión y probá de nuevo.')
    expect(visto).toEqual([['detalle', false], ['detalle', true]])
    // Lo que rechaza la API por no ser de su rol va con las palabras de la API; una caída, no.
    expect(await cambiarAviso('pagos', true, con(vi.fn().mockRejectedValue(new PlatformApiError(400, 'Ese aviso no le corresponde a tu cuenta'))).op)).toBe('Ese aviso no le corresponde a tu cuenta')
    expect(await cambiarAviso('pagos', true, con(vi.fn().mockRejectedValue(new PlatformApiError(500, 'Platform API 500'))).op)).toMatch(/^No se pudo guardar/)
  })
})

describe('los que ya llegaron', () => {
  const recibido = (id: string, enviadoEn: string, ir = '/superadmin?seccion=soporte'): AvisoRecibido => ({ id, evento: 'soporte_consulta', tipo: 'soporte', titulo: `Aviso ${id}`, cuerpo: 'x', ir, enviadoEn })
  // Lunes 28, 00:30 en la Argentina: en UTC ya son las 03:30.
  const AHORA = new Date('2026-12-28T03:30:00.000Z')

  it('van por día, en la hora de Argentina y sin cambiar el orden', () => {
    const dias = porDia([
      recibido('a', '2026-12-28T03:10:00.000Z'),
      recibido('b', '2026-12-28T02:55:00.000Z'),
      recibido('c', '2026-12-27T12:05:00.000Z'),
      recibido('d', '2026-12-26T23:00:00.000Z'),
    ], AHORA)
    expect(dias.map((d) => [d.nombre, d.avisos.map((a) => `${a.id} ${a.hora}`)])).toEqual([
      ['Hoy', ['a 00:10']],
      ['Ayer', ['b 23:55', 'c 09:05']],
      ['Sábado 26 de diciembre', ['d 20:00']],
    ])
    expect(porDia([], AHORA)).toEqual([])
  })

  it('solo llevan a pantallas del superadmin, igual que la notificación', () => {
    const [{ avisos }] = porDia([
      recibido('a', AHORA.toISOString(), '/superadmin/negocios/n-1'),
      recibido('b', AHORA.toISOString(), 'https://otro-sitio.com'),
      recibido('c', AHORA.toISOString(), '/admin/n-1'),
    ], AHORA)
    expect(avisos.map((a) => a.ir)).toEqual(['/superadmin/negocios/n-1', '/superadmin', '/superadmin'])
  })
})
