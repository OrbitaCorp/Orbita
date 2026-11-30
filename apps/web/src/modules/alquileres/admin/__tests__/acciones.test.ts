import { describe, expect, it, vi } from 'vitest'
import { avisoDeCalendario, ejecutar, fechasPorDelante, unaPorVez } from '../acciones'
import { HechoConAviso } from '../../datos/origen/aviso'
import type { Bloqueo, CalendarioExterno } from '../../datos'

describe('ejecutar: una escritura del panel y cómo se avisa', () => {
  it('si sale bien, avisa lo hecho y devuelve true', async () => {
    const avisar = vi.fn()
    await expect(ejecutar(async () => undefined, avisar, { real: true, texto: 'Calendario conectado', detalle: 'Ya se bajaron las noches.' })).resolves.toBe(true)
    expect(avisar.mock.calls).toEqual([['Guardando…'], ['Calendario conectado', 'Ya se bajaron las noches.']])
  })

  it('en la demo no dice "Guardando…": la escritura es al instante', async () => {
    const avisar = vi.fn()
    await ejecutar(() => undefined, avisar, { real: false, texto: 'Bloqueo quitado' })
    expect(avisar.mock.calls).toEqual([['Bloqueo quitado', undefined]])
  })

  it('si la API lo rechaza, el aviso es de error (no un tilde verde) con su motivo, y devuelve false', async () => {
    const avisar = vi.fn()
    const ok = await ejecutar(async () => { throw new Error('Pegá el enlace de Airbnb que termina en .ics') }, avisar, { real: true, texto: 'Calendario conectado' })
    expect(ok).toBe(false)
    expect(avisar).toHaveBeenLastCalledWith('No se pudo guardar', 'Pegá el enlace de Airbnb que termina en .ics', 'error')
  })

  it('si el pedido ni llegó (sin conexión), no se muestra el texto en inglés del navegador', async () => {
    const avisar = vi.fn()
    await ejecutar(async () => { throw new TypeError('Failed to fetch') }, avisar, { real: true })
    expect(avisar).toHaveBeenLastCalledWith('No se pudo guardar', 'No pudimos conectarnos.', 'error')
  })

  it('un error sin mensaje dice qué hacer', async () => {
    const avisar = vi.fn()
    await ejecutar(async () => { throw new Error('') }, avisar, { real: true })
    expect(avisar).toHaveBeenLastCalledWith('No se pudo guardar', 'Probá de nuevo.', 'error')
  })

  it('lo que se hizo pero con una salvedad se avisa como error con su propio título, y cuenta como hecho', async () => {
    const avisar = vi.fn()
    const ok = await ejecutar(async () => { throw new HechoConAviso('No se pudo bajar el calendario', 'Airbnb respondió 404.') }, avisar, { real: true, texto: 'Calendario sincronizado' })
    expect(ok).toBe(true)
    expect(avisar).toHaveBeenLastCalledWith('No se pudo bajar el calendario', 'Airbnb respondió 404.', 'error')
    expect(avisar).not.toHaveBeenCalledWith('Calendario sincronizado', undefined)
  })
})

describe('unaPorVez: un doble clic en Guardar no manda dos veces lo mismo', () => {
  it('mientras una escritura está en curso, otra no arranca; cuando termina, la siguiente sí', async () => {
    const turno = unaPorVez()
    let soltar: (v: boolean) => void = () => undefined
    const lenta = vi.fn(() => new Promise<boolean>(r => { soltar = r }))
    const primera = turno(lenta)
    const segunda = turno(lenta)
    await expect(segunda).resolves.toBe(false)
    expect(lenta).toHaveBeenCalledTimes(1)
    soltar(true)
    await expect(primera).resolves.toBe(true)
    await expect(turno(async () => true)).resolves.toBe(true)
  })

  it('si la escritura tira, el turno se libera igual', async () => {
    const turno = unaPorVez()
    await expect(turno(async () => { throw new Error('se rompió') })).rejects.toThrow('se rompió')
    await expect(turno(async () => true)).resolves.toBe(true)
  })
})

describe('fechasPorDelante: lo que la campanita cuenta de un calendario', () => {
  const b = (id: string, desde: string, hasta: string, over: Partial<Bloqueo> = {}): Bloqueo => ({ id, unidadId: 'p1', desde, hasta, motivo: 'Airbnb', origen: 'ical', calendarioId: 'cal-1', ...over })

  it('cuenta los bloqueos del calendario que todavía no terminaron: las estadías de Airbnb que ya pasaron quedan como historia, no como "fechas bloqueadas"', () => {
    const bloqueos = [
      b('pasada', '2026-11-10', '2026-11-14'),
      b('sale-hoy', '2026-11-25', '2026-11-28'),
      b('en-curso', '2026-11-26', '2026-11-30'),
      b('futura', '2026-12-20', '2026-12-27'),
    ]
    expect(fechasPorDelante(bloqueos, 'cal-1', '2026-11-28')).toBe(2)
  })

  it('no cuenta los del dueño ni los de otro calendario', () => {
    const bloqueos = [b('mio', '2026-12-01', '2026-12-03', { origen: 'dueno', calendarioId: undefined }), b('otro', '2026-12-05', '2026-12-07', { calendarioId: 'cal-2' }), b('suyo', '2026-12-10', '2026-12-12')]
    expect(fechasPorDelante(bloqueos, 'cal-1', '2026-11-28')).toBe(1)
  })
})

describe('avisoDeCalendario: lo que dice la campanita de un calendario conectado', () => {
  const cal = (c: Partial<CalendarioExterno> = {}): CalendarioExterno => ({ id: 'cal-1', unidadId: 'p1', nombre: 'Airbnb', url: 'u', ultimaSync: '2026-11-25', ...c })

  it('uno que se bajó bien dice "sincronizado" y cuántas fechas bloquea', () => {
    expect(avisoDeCalendario(cal(), { fechas: 2, propiedad: 'Cabaña del Monte', cuando: 'hace 12 min' }))
      .toEqual({ titulo: 'Airbnb: sincronizado', detalle: '2 fechas bloqueadas en Cabaña del Monte', cuando: 'hace 12 min' })
  })

  it('uno que falló no dice "sincronizado": dice que no se pudo, por qué, y va en tono de aviso', () => {
    expect(avisoDeCalendario(cal({ error: 'Airbnb respondió 404.' }), { fechas: 2, propiedad: 'Cabaña del Monte', cuando: 'recién' }))
      .toEqual({ tono: 'aviso', titulo: 'Airbnb: no se pudo sincronizar', detalle: 'Cabaña del Monte · Airbnb respondió 404.', cuando: 'recién' })
  })
})
