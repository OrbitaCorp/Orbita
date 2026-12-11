// Lo que ve el dueño de un negocio real en las secciones conectadas: nada de la demo (03/12).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { rubroPorKey } from '../../datos'
import { fijarReloj } from '../../horario'
import type { Reserva } from '@/lib/reservasApi/tipos'
import { enEsperaDeApi, turnoDeApi } from '../../datos/origen/mapear'
import type { ReglasApi } from '../../datos/origen/mapear'
import Pagos from '../configuracion/Pagos'
import { FormReglas } from '../configuracion/Reservas'
import InvitarPersona from '../InvitarPersona'
import { pagoInicialDe } from '../../datos/equipo'

const rubro = { ...rubroPorKey('barberia'), sena: 30 }
const texto = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
beforeEach(() => fijarReloj({ hoy: '2026-12-03', minutos: 11 * 60 }))
afterEach(() => fijarReloj(null))

describe('Pagos en un negocio real', () => {
  const pagos = (real: boolean) => texto(renderToStaticMarkup(createElement(Pagos, {
    rubro, avisar: () => {}, senas: [], nombreDe: () => 'Ana', onAbrir: () => {}, onRegistrar: () => {}, onIr: () => {}, real,
  })))

  it('muestra las señas por cobrar y cómo se cobra hoy, sin Mercado Pago, medios ni CBU de mentira', () => {
    const t = pagos(true)
    expect(t).toContain('Señas por cobrar')
    expect(t).toContain('Todavía no se cobra al reservar')
    for (const demo of ['Mercado Pago', 'Conectar', 'CBU', 'Alias', 'Efectivo', 'Guardar']) expect(t).not.toContain(demo)
  })

  it('la demo sigue como estaba', () => {
    const t = pagos(false)
    for (const demo of ['Mercado Pago', 'CBU', 'Efectivo']) expect(t).toContain(demo)
  })
})

describe('Reglas de reserva en un negocio real', () => {
  const guardadas: ReglasApi = {
    minAnt: 60, maxAnt: 30, buffer: 0, confirmacion: 'manual', sena: true, senaTipo: 'pct', senaPct: 30, senaFijo: 5000, reprogramar: true, reproHoras: 24, reproMax: 2,
    limite: 2, espera: true, cancelaHasta: 24,
  }
  const reglas = (api: boolean) => texto(renderToStaticMarkup(createElement(FormReglas, {
    rubro, avisar: () => {}, servicios: [{ nombre: 'Fade con navaja', precio: 20000, duracion: 40 }],
    ...(api ? { api: { reglas: { leer: async () => ({ reglas: guardadas, extras: {} }), guardar: async () => {} }, guardadas: { reglas: guardadas, extras: {} } } } : {}),
  })))

  it('el ejemplo y la vista previa usan sus servicios y la fecha de hoy', () => {
    const t = reglas(true)
    expect(t).toContain('Fade con navaja')
    expect(t).toContain('la seña es $6.000') // 30 % de 20.000
    expect(t).toMatch(/Hoy Mañana Sáb 5 Dom 6 Lun 7/)
    expect(t).not.toContain('Corte clásico')
  })

  it('no promete lo que no tiene: ni Mercado Pago, ni confirmación por WhatsApp, ni beneficios de cuenta', () => {
    const t = reglas(true)
    expect(t).toContain('que coordinás con el negocio')
    expect(t).toContain('te avisa por email')
    expect(t).toContain('Mis turnos')
    expect(t).toContain('desde el link del email de confirmación')
    expect(t).toContain('el negocio te la devuelve')
    for (const demo of ['Mercado Pago', 'por WhatsApp', 'Tarjeta de sellos', 'Descuento de bienvenida', 'Promos por WhatsApp', 'recordatorio', 'medio de pago', 'antes de pagar']) expect(t).not.toContain(demo)
  })

  it('la demo sigue con su cuenta, sus beneficios y Mercado Pago', () => {
    const t = reglas(false)
    for (const demo of ['Mercado Pago', 'Tarjeta de sellos', 'Corte clásico', 'link del recordatorio', 'al mismo medio de pago']) expect(t).toContain(demo)
  })
})

describe('a quién le llega el aviso', () => {
  const r = (clienteEmail: string | null) => ({
    id: 'r1', recursoId: 'a', estado: 'CONFIRMADA', fecha: '2026-12-04', inicioMinutos: 600, finMinutos: 630, precio: 1, sena: 0, pagado: 0,
    clienteId: null, clienteNombre: 'Ana', clienteTelefono: '1155550000', clienteEmail, notas: null, servicio: null,
  }) as unknown as Reserva

  it('un turno y alguien de la lista de espera dicen si dejaron email: la API avisa solo por ahí', () => {
    expect(turnoDeApi(r('ana@example.com'), '2026-12-03', 0)?.conEmail).toBe(true)
    expect(turnoDeApi(r(null), '2026-12-03', 0)?.conEmail).toBe(false)
    const espera = (clienteEmail: string | null) => enEsperaDeApi({ id: 'e1', recursoId: 'a', inicio: '2026-12-04T13:00:00.000Z', fin: '2026-12-04T13:30:00.000Z', clienteNombre: 'Ana', clienteTelefono: null, clienteEmail } as never, '2026-12-03')
    expect([espera('ana@example.com').conEmail, espera(null).conEmail]).toEqual([true, false])
  })
})

describe('Sumar a alguien al equipo en un negocio real (QA del 06/12)', () => {
  const invitar = (real: boolean) => texto(renderToStaticMarkup(createElement(InvitarPersona, {
    rubro, roles: [], personas: [], pago: pagoInicialDe(), onCerrar: () => {}, onInvitar: () => {}, onConfigurar: () => {}, real,
  })))

  it('no promete un email ni una contraseña que no existen', () => {
    const t = invitar(true)
    expect(t).toContain('Sumar al equipo')
    for (const demo of ['Enviar invitación', 'contraseña temporal', 'Le llega un mail']) expect(t).not.toContain(demo)
  })

  it('la demo sigue como estaba', () => {
    const t = invitar(false)
    for (const demo of ['Enviar invitación', 'contraseña temporal']) expect(t).toContain(demo)
  })
})
