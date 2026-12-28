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
import { FormReglas, Resumen } from '../configuracion/Reservas'
import { BloquesReglas } from '../configuracion/reglas'
import { BENEFICIOS_INICIALES, POLITICA_INICIAL, politicaTxt } from '../../datos/negocio'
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

  it('muestra las señas por cobrar y el cobro online real, sin medios ni CBU de mentira', () => {
    const t = pagos(true)
    expect(t).toContain('Señas por cobrar')
    // El cobro online (11/12) es de verdad: la cuenta de Mercado Pago del negocio se lee de la API.
    expect(t).toContain('Cobro online')
    expect(t).toContain('Viendo tu cuenta de Mercado Pago')
    for (const demo of ['CBU', 'Alias', 'Efectivo', 'Guardar', 'conectada el 02/09/2026']) expect(t).not.toContain(demo)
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
  const propias = { ...guardadas, senaFijo: '5000', grilla: 30, elegirRecurso: true, cualquiera: true, esperaMin: 30, ausentes: true, obraSocial: false, dni: false, motivo: false }
  // La pantalla y lo que abre "Ver como cliente".
  const reglas = (api: boolean) => texto(renderToStaticMarkup(createElement(FormReglas, {
    rubro, avisar: () => {}, servicios: [{ nombre: 'Fade con navaja', precio: 20000, duracion: 40 }],
    ...(api ? { api: { reglas: { leer: async () => ({ reglas: guardadas, extras: {} }), guardar: async () => {} }, guardadas: { reglas: guardadas, extras: {} } } } : {}),
  })) + renderToStaticMarkup(createElement(Resumen, {
    v: propias, rubro, ejemplo: api ? { nombre: 'Fade con navaja', precio: 20000, duracion: 40 } : { nombre: 'Corte clásico', precio: 12000, duracion: 30 }, senaMonto: api ? 6000 : 3600, politica: POLITICA_INICIAL, motor: api,
  })))

  // Todas las reglas con lo que se despliega, y la política escrita (que en la pantalla va plegada).
  const alCambiar = (real: boolean) => { const textos = politicaTxt(POLITICA_INICIAL, { real }); return `${textos.cambios} ${textos.tarde} ` + texto(renderToStaticMarkup(createElement(BloquesReglas, {
    rubro, real, v: propias,
    set: () => {}, politica: POLITICA_INICIAL, ponerPolitica: () => {}, cuentas: BENEFICIOS_INICIALES, ponerCuenta: () => {},
    ejemplo: { nombre: 'Fade con navaja', precio: 20000, duracion: 40 }, senaMonto: 6000, textos, onCopiar: () => {},
  }))) }

  it('el ejemplo y la vista previa usan sus servicios y la fecha de hoy', () => {
    const t = reglas(true)
    expect(t).toContain('Fade con navaja')
    expect(t).toContain('seña de $6.000') // 30 % de 20.000
    expect(t).toMatch(/Hoy Mañana Sáb 5 Dom 6 Lun 7/)
    expect(t).not.toContain('Corte clásico')
  })

  it('no promete lo que no tiene: ni confirmación por WhatsApp ni beneficios de cuenta; la seña online depende de Pagos', () => {
    const t = reglas(true)
    expect(t).toContain('que pagás con Mercado Pago o coordinás con el negocio')
    expect(t).toContain('te avisa por email')
    expect(alCambiar(true)).toContain('desde el link del email de confirmación')
    expect(alCambiar(true)).toContain('el negocio te la devuelve')
    expect(alCambiar(true)).toMatch(/la seña es \$6\.000 \. Se paga con Mercado Pago si prendés el cobro online en Pagos/)
    for (const demo of ['por WhatsApp', 'Tarjeta de sellos', 'Descuento de bienvenida', 'Promos por WhatsApp', 'recordatorio', 'medio de pago', 'antes de pagar']) expect(`${t} ${alCambiar(true)}`).not.toContain(demo)
  })

  it('la demo sigue con su cuenta, sus beneficios y Mercado Pago', () => {
    const t = `${reglas(false)} ${alCambiar(false)}`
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

describe('Invitar a alguien al equipo (cuentas del equipo, 11/12)', () => {
  const invitar = (real: boolean) => texto(renderToStaticMarkup(createElement(InvitarPersona, {
    rubro, roles: [], personas: [], pago: pagoInicialDe(), onCerrar: () => {}, onInvitar: () => {}, onConfigurar: () => {}, real,
  })))

  it('en un negocio real la invitación es de verdad: mail y contraseña temporal', () => {
    const t = invitar(true)
    for (const real of ['Enviar invitación', 'contraseña temporal', 'Le llega un mail']) expect(t).toContain(real)
  })

  it('la demo sigue como estaba', () => {
    const t = invitar(false)
    for (const demo of ['Enviar invitación', 'contraseña temporal']) expect(t).toContain(demo)
  })
})
