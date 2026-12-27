// Los mensajes por WhatsApp desde el turno (07/12): plantillas, número y guardado en la config.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { armarMensaje, enlaceWhatsApp, leerPlantillas, numeroWhatsApp, plantillaDe, plantillasDeFabrica, PLANTILLAS, textosAlAbrir } from '../mensajes'
import { conCambios, leerDatos } from '../origen/datosConfig'

const guardarConfig = vi.fn()
const orden: string[] = []
const crearPlantilla = vi.fn(async (_modulo: string) => { void _modulo; orden.push('plantilla'); return { plantilla: { estado: 'PENDING', motivo: null } } })
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  crearPlantillaRecordatorio: (m: string) => crearPlantilla(m),
  getPlantillaRecordatorio: async () => ({ plantilla: { estado: 'APPROVED', motivo: null } }),
}))
vi.mock('@/lib/reservasApi/cliente', () => ({
  panel: { config: async () => ({ datos: { publico: { tolerancia: 10 }, turnos: { grilla: 30 }, otraCosa: 1 } }), guardarConfig: (d: unknown) => { orden.push('config'); return guardarConfig(d) } },
}))
const { origenApi } = await import('../origen/api')
const { MensajeWhatsApp } = await import('../../admin/piezasPanel')
const { default: Mensajes, estadoPlantillaTxt } = await import('../../admin/configuracion/Mensajes')
const { rubroPorKey } = await import('../index')

describe('el número para WhatsApp', () => {
  it('pasa a 549 + código de área + número lo que se carga en Argentina', () => {
    for (const [tel, wa] of [
      ['11 5555-0101', '5491155550101'], ['011 5555 0101', '5491155550101'], ['3757 123456', '5493757123456'],
      ['+54 9 11 5555 0101', '5491155550101'], ['54 11 5555 0101', '5491155550101'], ['(0376) 442-1234', '5493764421234'],
    ]) expect(numeroWhatsApp(tel), tel).toBe(wa)
  })

  it('si no se puede saber cuál es, no inventa: sin código de área, con el 15, de otro país o vacío', () => {
    for (const tel of ['5555-0101', '011 15 5555 0101', '+1 415 555 0101', '', null, undefined, 'Sin teléfono']) expect(numeroWhatsApp(tel), String(tel)).toBeNull()
  })

  it('el link lleva el texto codificado; sin número, abre WhatsApp para elegir el contacto', () => {
    expect(enlaceWhatsApp('11 5555-0101', '¡Hola Ana! ¿Venís? 10 & 11 hs')).toBe(`https://wa.me/5491155550101?text=${encodeURIComponent('¡Hola Ana! ¿Venís? 10 & 11 hs')}`)
    expect(enlaceWhatsApp('5555-0101', 'Hola')).toBe('https://wa.me/?text=Hola')
  })
})

describe('el recordatorio en la config', () => {
  it('por WhatsApp, crea la plantilla en Meta antes de guardar el canal', async () => {
    orden.length = 0
    guardarConfig.mockClear()
    await origenApi.mensajes!.recordatorio({ canal: 'WHATSAPP', horas: 24 })
    expect(crearPlantilla).toHaveBeenCalledWith('TURNOS')
    expect(orden).toEqual(['plantilla', 'config'])
    expect(guardarConfig).toHaveBeenCalledWith({ modulo: 'TURNOS', recordatorioCanal: 'WHATSAPP', recordatorioHoras: 24 })
    await expect(origenApi.mensajes!.plantillaWhatsapp()).resolves.toEqual({ estado: 'APPROVED', motivo: null })
  })

  it('dice qué pasa con el recordatorio según cómo va la plantilla en Meta', () => {
    expect(estadoPlantillaTxt({ estado: 'APPROVED', motivo: null })).toMatch(/sale por WhatsApp/)
    expect(estadoPlantillaTxt({ estado: 'PENDING', motivo: null })).toMatch(/revisando.*sale por email/)
    expect(estadoPlantillaTxt({ estado: 'REJECTED', motivo: 'INVALID_FORMAT' })).toMatch(/rechazó.*INVALID_FORMAT.*sale por email/)
    expect(estadoPlantillaTxt({ estado: 'PAUSED', motivo: null })).toMatch(/pausó/)
    expect(estadoPlantillaTxt(null)).toMatch(/guardá de nuevo/)
  })

  it('se guarda en sus columnas, sin tocar datos; por email no crea plantillas', async () => {
    guardarConfig.mockClear()
    crearPlantilla.mockClear()
    await origenApi.mensajes!.recordatorio({ canal: 'EMAIL', horas: 12 })
    expect(guardarConfig).toHaveBeenCalledWith({ modulo: 'TURNOS', recordatorioCanal: 'EMAIL', recordatorioHoras: 12 })
    expect(crearPlantilla).not.toHaveBeenCalled()
  })
})

describe('las plantillas', () => {
  it('cada estado del turno tiene la suya; uno en curso usa la del confirmado', () => {
    expect(PLANTILLAS.map(p => p.id)).toEqual(['pendiente', 'confirmado', 'completado', 'ausente', 'cancelado'])
    expect(plantillaDe('en-curso')).toBe('confirmado')
    expect(plantillaDe('ausente')).toBe('ausente')
  })

  it('arma el texto con los datos del turno y deja como está lo que no conoce', () => {
    const t = armarMensaje(plantillasDeFabrica().pendiente, { nombre: 'Ana', servicio: 'Control', cuando: 'mañana a las 10:00', negocio: 'Consultorio Sur' })
    expect(t).toBe('¡Hola Ana! Te escribimos de Consultorio Sur. Tenés un turno de Control mañana a las 10:00. ¿Nos confirmás que venís?')
    expect(armarMensaje('Hola {nombre}, {otra}', { nombre: 'Ana' })).toBe('Hola Ana, {otra}')
  })

  it('de lo guardado lee solo las que existen, con texto y de hasta 600 caracteres', () => {
    expect(leerPlantillas({ confirmado: 'Hola {nombre}', inventada: 'x', ausente: '   ', cancelado: 'x'.repeat(601), pendiente: 3 })).toEqual({ confirmado: 'Hola {nombre}' })
    for (const nada of [null, 'texto', [], {}]) expect(leerPlantillas(nada)).toBeUndefined()
    expect(leerDatos({ turnos: { mensajes: { completado: 'Gracias' } } }).turnos.mensajes).toEqual({ completado: 'Gracias' })
  })

  it('se guardan en la config sin pisar las reglas, la grilla ni lo que puso otro', async () => {
    await origenApi.mensajes!.guardar({ confirmado: 'Te esperamos, {nombre}' })
    expect(guardarConfig).toHaveBeenCalledWith({
      modulo: 'TURNOS',
      datos: { publico: { tolerancia: 10 }, turnos: { grilla: 30, mensajes: { confirmado: 'Te esperamos, {nombre}' } }, otraCosa: 1 },
    })
    expect(conCambios({ turnos: { mensajes: { ausente: 'a' } } }, { turnos: { grilla: 15 } })).toEqual({ publico: {}, turnos: { mensajes: { ausente: 'a' }, grilla: 15 } })
  })
})

const texto = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

describe('la ventana de WhatsApp', () => {
  const ventana = (real: boolean, telefono?: string) => texto(renderToStaticMarkup(createElement(MensajeWhatsApp, {
    mensaje: { titulo: 'Escribirle a Ana', para: 'Ana Pérez', ...(telefono ? { telefono } : {}), texto: 'Hola Ana' }, onCerrar: () => {}, avisar: () => {}, real,
  })))

  it('en un negocio real abre WhatsApp, no simula un envío', () => {
    const t = ventana(true, '11 5555-0101')
    expect(t).toContain('Abrir WhatsApp')
    expect(t).toContain('Lo mandás vos')
    for (const demo of ['Enviar', 'demo', 'de mentira']) expect(t).not.toContain(demo)
  })

  it('con un número que no se puede leer, o sin teléfono, avisa que se elige el contacto', () => {
    expect(ventana(true, '5555-0101')).toContain('No pudimos leer ese número')
    expect(ventana(true)).toContain('no tiene un teléfono cargado. Elegís el contacto en WhatsApp.')
  })

  it('la demo sigue simulando el envío', () => {
    const t = ventana(false, '11 5555-0101')
    expect(t).toContain('Enviar')
    expect(t).not.toContain('Abrir WhatsApp')
  })
})

describe('Recordatorios y mensajes en un negocio real', () => {
  const pantalla = (real: boolean, canal: 'NINGUNO' | 'EMAIL' = 'EMAIL', conEquipo = true) => texto(renderToStaticMarkup(createElement(Mensajes, {
    rubro: rubroPorKey('barberia'), avisar: () => {}, turnosHoy: [], nombreDe: () => 'Ana', onAbrir: () => {},
    ...(real ? { real: {
      negocio: 'Barbería Norte', plantillas: { confirmado: 'Te esperamos, {nombre}' }, servicio: 'Fade', enlaceReserva: () => 'https://norte.example/reserva', onGuardar: async () => {},
      recordatorio: { canal, horas: 24 }, onRecordatorio: async () => {}, avisos: { duenoDia: false }, onAvisos: async () => {}, conEquipo, plantillaWhatsapp: async () => null,
    } } : {}),
  })))

  it('dice lo que pasa de verdad: el recordatorio por email, los otros emails y WhatsApp desde el turno', () => {
    const t = pantalla(true)
    expect(t).toContain('Recordatorio automático')
    expect(t).toContain('Los de la reserva salen siempre')
    for (const quien of ['A tus clientes', 'A vos', 'A tu equipo']) expect(t).toContain(quien)
    expect(pantalla(true, 'EMAIL', false)).not.toContain('A tu equipo')
    for (const p of PLANTILLAS) expect(t).toContain(p.titulo)
    for (const demo of ['Verificado', 'Mensajes automáticos', 'salió ayer', 'Número que envía', 'prendidos']) expect(t).not.toContain(demo)
  })

  it('arranca con los mensajes plegados, y con el texto que guardó el dueño', () => {
    expect(pantalla(true)).not.toContain('Así le llega')
    expect(textosAlAbrir({ confirmado: 'Te esperamos, {nombre}' })).toEqual({ ...plantillasDeFabrica(), confirmado: 'Te esperamos, {nombre}' })
  })

  it('el recordatorio se elige: sin él o por email (con cuándo sale); WhatsApp, recién con el número conectado', () => {
    const conEmail = pantalla(true, 'EMAIL')
    for (const op of ['Sin recordatorio', 'Por email', 'Por WhatsApp', 'Mirando si tenés WhatsApp conectado', 'Cuándo sale', '24 h antes', '2 días antes']) expect(conEmail).toContain(op)
    expect(pantalla(true, 'NINGUNO')).not.toContain('Cuándo sale')
    const h = renderToStaticMarkup(createElement(Mensajes, {
      rubro: rubroPorKey('barberia'), avisar: () => {}, turnosHoy: [], nombreDe: () => 'Ana', onAbrir: () => {},
      real: { negocio: 'N', plantillas: {}, enlaceReserva: () => '', onGuardar: async () => {}, recordatorio: { canal: 'EMAIL', horas: 24 }, onRecordatorio: async () => {}, avisos: {}, onAvisos: async () => {}, conEquipo: false, plantillaWhatsapp: async () => null },
    }))
    expect(h.match(/role="radio"/g)).toHaveLength(2)
    expect(h).toMatch(/aria-checked="true"[^>]*>.{0,40}Por email/)
    expect(h).toContain('aria-disabled="true"')
  })

  it('la demo sigue con sus mensajes automáticos', () => {
    expect(pantalla(false)).toContain('Mensajes automáticos')
  })
})
