// Las membresías y el QR del mostrador, del lado de la web: que lo guardado se lea entero y que lo que se le dice a cada
// uno sea lo que es. Las cuentas (cuántos quedan, qué se cobra) son de la API.
import { describe, expect, it } from 'vitest'
import { RUBROS_TURNOS, rubroPorKey } from '..'
import { MEMBRESIAS_DE_FABRICA, deQueEs, diaCorto, faltaEn, leerMembresias, letraChica, ofreceMembresias, pideCobro, planNuevo, porUrgencia, quedanTxt } from '../membresias'
import { MOSTRADOR_DE_FABRICA, enlaceDeResena, leerMostrador } from '../mostrador'
import { conMembresiaTxt } from '../../storefront/MembresiasSitio'
import { vistaDe, vistasDe } from '../../storefront/mostrador/MostradorReal'
import { rutaDelNegocio } from '../../storefront/piezas'
import { cuandoPidio, quePide } from '../../admin/PedidosMostrador'

const barberia = rubroPorKey('barberia')
const plan = planNuevo(barberia, [{ id: 's1', nombre: 'Corte', precio: 10000 }], 'Cuatro cortes')

describe('membresías: la configuración', () => {
  it('sin nada guardado, apagadas; lo guardado vuelve igual', () => {
    expect(leerMembresias(undefined)).toEqual(MEMBRESIAS_DE_FABRICA)
    const c = { ...MEMBRESIAS_DE_FABRICA, activa: true, planes: [plan], gracia: 5, comoPagar: 'Al alias mi.alias', online: false, comision: 'nada' as const }
    expect(leerMembresias(JSON.parse(JSON.stringify(c)))).toEqual(c)
  })

  it('una nueva se puede guardar tal como viene, y dice qué le falta', () => {
    expect(faltaEn(plan)).toBeNull()
    expect(plan.precio).toBeLessThan(40000)
    expect(faltaEn({ ...plan, nombre: ' ' })).toMatch(/nombre/)
    expect(faltaEn({ ...plan, precio: 0 })).toMatch(/precio/)
    expect(faltaEn({ ...plan, incluye: [], descuento: 0 })).toMatch(/no incluye nada/)
    expect(faltaEn({ ...plan, incluye: [], descuento: 20 })).toBeNull()
    expect(faltaEn({ ...plan, desde: 600, hasta: 540 })).toMatch(/hora de fin/)
  })

  it('va en barbería y peluquería, no en una consulta médica', () => {
    const con = RUBROS_TURNOS.filter(ofreceMembresias).map(r => r.key as string)
    expect(con).toEqual(expect.arrayContaining(['barberia', 'peluqueria', 'unas', 'kinesio']))
    for (const k of ['consulta', 'clinica', 'psico', 'tatuajes']) expect(con).not.toContain(k)
  })
})

describe('membresías: con palabras', () => {
  const servicios = [{ id: 's1', nombre: 'Corte' }, { id: 's2', nombre: 'Barba' }]
  it('qué cubre y cuándo vale', () => {
    expect(deQueEs([], servicios)).toBe('Cualquier servicio')
    expect(deQueEs(['s1', 's2'], servicios)).toBe('Corte o Barba')
    expect(letraChica({ ...plan, dias: [1, 2, 3, 4], desde: 540, hasta: 1020, descuento: 10 }, [])).toEqual(['Vale de lunes a jueves, de 09:00 a 17:00', '10% menos en lo demás'])
  })

  it('cuántos quedan', () => {
    expect([quedanTxt({ quedan: null }), quedanTxt({ quedan: 0 }), quedanTxt({ quedan: 1 }), quedanTxt({ quedan: 2 }, 'Le')]).toEqual(['Sin límite', 'Ya no quedan este mes', 'Te queda 1', 'Le quedan 2'])
  })

  it('al reservar, dice que está incluido y cuántos más tiene', () => {
    const con = (quedan: number | null) => ({ uso: { renglones: [{ quedan }] } }) as Parameters<typeof conMembresiaTxt>[1]
    expect(conMembresiaTxt(null, con(2))).toBe('')
    expect(conMembresiaTxt({ incluido: true, descuento: 0 }, con(2))).toBe('Incluido en tu membresía. Te quedan 2 más este mes.')
    expect(conMembresiaTxt({ incluido: true, descuento: 0 }, con(0))).toBe('Incluido en tu membresía. Era el último de este mes.')
    expect(conMembresiaTxt({ incluido: true, descuento: 0 }, con(null))).toBe('Incluido en tu membresía.')
    expect(conMembresiaTxt({ incluido: false, descuento: 15 }, null)).toBe('15% menos por tu membresía')
  })

  it('en la lista van primero las que hay que cobrar', () => {
    const l = porUrgencia([{ situacion: 'AL_DIA', hasta: '2027-01-02' }, { situacion: 'POR_VENCER', hasta: '2027-01-01' }, { situacion: 'VENCIDA', hasta: '2026-12-01' }] as const)
    expect(l.map(x => x.situacion)).toEqual(['VENCIDA', 'POR_VENCER', 'AL_DIA'])
    expect(l.map(x => pideCobro(x.situacion))).toEqual([true, true, false])
    expect(diaCorto('2027-01-27', new Date(2026, 11, 28))).toBe('27/1/27')
  })
})

describe('el QR del mostrador', () => {
  it('el enlace de reseñas solo puede ser de Google', () => {
    expect(leerMostrador(null)).toEqual(MOSTRADOR_DE_FABRICA)
    expect(enlaceDeResena('g.page/r/abc/review')).toBe('https://g.page/r/abc/review')
    for (const malo of ['https://google.com.sitio.net/r', 'javascript:alert(1)', 'https://misitio.com', 'https://usuario@google.com/x']) expect(enlaceDeResena(malo)).toBe('')
  })

  it('muestra lo que el negocio tiene prendido', () => {
    const p = { mostrador: true, llegada: { servicios: [] }, puntos: false, membresias: null }
    expect(vistasDe(p)).toEqual(['llegada'])
    expect(vistaDe('puntos', p)).toBeNull()
    expect(vistaDe('llegada', p)).toBe('llegada')
    // Sin el QR, a esa página se llega solo para pedir una membresía.
    expect(vistaDe(undefined, { ...p, mostrador: false })).toBe('membresia')
    expect(rutaDelNegocio('la-barba')('mostrador', 'barberia', { ver: 'membresia' })).toBe('/tienda/la-barba/mostrador?ver=membresia')
  })

  it('en el panel dice qué quiere cada uno', () => {
    expect(quePide({ tipo: 'CANJE', datos: { premio: 'Pomada', puntos: 500 }, turnoDeHoy: null })).toMatch(/^Quiere canjear Pomada, 500/)
    expect(quePide({ tipo: 'LLEGADA', datos: { servicio: 'Corte' }, turnoDeHoy: null })).toBe('Vino sin turno: Corte')
    expect(quePide({ tipo: 'LLEGADA', datos: {}, turnoDeHoy: { id: 't', hora: 630 } })).toBe('Llegó. Tiene turno a las 10:30')
    expect(quePide({ tipo: 'MEMBRESIA', datos: { plan: 'Cuatro cortes' }, turnoDeHoy: null })).toBe('Quiere la membresía Cuatro cortes')
    expect(quePide({ tipo: 'MEMBRESIA', datos: { plan: 'Cuatro cortes', pagoMp: 34000 }, turnoDeHoy: null })).toMatch(/Mercado Pago: falta activarla/)
    const hoy = new Date(2026, 11, 28, 12, 0)
    expect(cuandoPidio(new Date(2026, 11, 28, 9, 5).toISOString(), hoy)).toBe('09:05')
    expect(cuandoPidio(new Date(2026, 11, 26, 18, 30).toISOString(), hoy)).toBe('26/12, 18:30')
  })
})
