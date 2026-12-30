// Presupuestos: la cuenta, cuándo vence, qué se pide y lo que sale para el cliente.
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Registro } from '../../../datos/registros'
import { negocioDeEjemplo } from '../../../datos/ejemplos'
import { paginaParaImprimir } from '../hojaComun'
import Presupuestos, { reservaDe } from '../Presupuestos'
import { estaVencido, mensajePresupuesto, motivoDePasar, motivoDelPresupuesto, preciosDelNegocio, presupuestoParaImprimir, totalPresupuesto, type DatosPresupuesto } from '../presupuestoCuentas'
import { HOY, props } from './hojaPrueba'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, pathname: '/', push: () => Promise.resolve(true) }) }))

const datos: DatosPresupuesto = { clienteNombre: 'Laura Sosa', telefono: '3757 55-0188', evento: 'Capacitación', items: [{ id: 'a', concepto: 'Sala', cantidad: 2, precio: 320000 }, { id: 'b', concepto: 'Café', cantidad: 1, precio: 5000 }], vence: '2026-11-13' }
const pres = (c: Partial<Registro<'presupuesto'>> = {}): Registro<'presupuesto'> => ({ id: 'p', tipo: 'presupuesto', estado: 'enviado', version: 1, creado: '', datos, ...c })

describe('la cuenta', () => {
  it('suma cantidad por precio', () => { expect(totalPresupuesto(datos.items)).toBe(645000); expect(totalPresupuesto([])).toBe(0) })
  it('vence al día siguiente, y solo si nadie contestó', () => {
    expect(estaVencido(pres(), HOY)).toBe(true)
    expect(estaVencido(pres({ datos: { ...datos, vence: HOY } }), HOY)).toBe(false)
    expect(estaVencido(pres({ estado: 'aceptado' }), HOY)).toBe(false)
    expect(estaVencido(pres({ datos: { ...datos, vence: undefined } }), HOY)).toBe(false)
  })
  it('parte de los paquetes y los extras del negocio, y de uno solo si se eligió', () => {
    const n = negocioDeEjemplo('salon-eventos')
    const todos = preciosDelNegocio(n)
    expect(todos).toHaveLength(n.salones.length * 2 + n.extras.length)
    expect(preciosDelNegocio(n, n.salones[0].id)).toHaveLength(2 + n.extras.length)
    expect(todos).toContainEqual({ concepto: 'DJ y luces', precio: 380000 })
    expect(preciosDelNegocio(negocioDeEjemplo('estudio'))[0]).toEqual({ concepto: 'Estudio de foto, por hora', precio: 38000 })
  })
})

describe('qué se pide', () => {
  it('la empresa, solo donde se le vende a empresas; el CUIT, entero o nada', () => {
    expect(motivoDelPresupuesto(datos, 'salon-eventos')).toBeNull()
    expect(motivoDelPresupuesto(datos, 'auditorio')).toMatch('empresa')
    expect(motivoDelPresupuesto({ ...datos, empresa: 'Norte' }, 'sala-reuniones')).toBeNull()
    expect(motivoDelPresupuesto({ ...datos, empresa: 'Norte', cuit: '30-123' }, 'auditorio')).toMatch('11')
    expect(motivoDelPresupuesto({ ...datos, empresa: 'Norte', cuit: '30-00000000-0' }, 'auditorio')).toBeNull()
  })
  it('sin precio no se puede mandar ni aceptar, pero sí perder', () => {
    const vacio = pres({ estado: 'consulta', datos: { ...datos, items: [] } })
    expect(motivoDePasar(vacio, 'enviado')).toMatch('precio')
    expect(motivoDePasar(vacio, 'aceptado')).toMatch('precio')
    expect(motivoDePasar(vacio, 'perdido')).toBeNull()
    expect(motivoDePasar(pres(), 'aceptado')).toBeNull()
  })
})

describe('para el cliente', () => {
  const n = negocioDeEjemplo('auditorio')
  it('el mensaje lleva el detalle, el total y hasta cuándo vale', () => {
    const t = mensajePresupuesto(n, pres({ fecha: '2026-12-05', recursoId: n.salones[0].id }))
    expect(t).toContain('Hola Laura')
    expect(t).toContain('• 2 × Sala: $640.000')
    expect(t).toContain('Total: $645.000')
    expect(t).toContain('Vale hasta el vie 13 nov.')
    expect(t).toContain(n.salones[0].nombre)
  })
  it('lo que se imprime escapa todo lo escrito y avisa que no reserva', () => {
    const mala = '"><script>alert(1)</script>'
    const p = pres({ datos: { clienteNombre: mala, telefono: mala, empresa: mala, cuit: mala, evento: mala, notas: mala, items: [{ id: 'a', concepto: mala, cantidad: 1, precio: 10 }] } })
    const html = paginaParaImprimir(mala, presupuestoParaImprimir({ ...n, nombre: mala, direccion: mala }, p, HOY))
    expect(html).not.toContain('<script')
    expect(html).toContain('ni reserva la fecha')
  })
})

describe('la pantalla', () => {
  it('abre en los que esperan respuesta y se dibuja en todos los subrubros que la ofrecen', () => {
    expect(renderToStaticMarkup(<Presupuestos {...props('salon-eventos', 'presupuestos')} />)).toContain('Julieta y Marcos')
    for (const rubro of ['auditorio', 'sala-reuniones', 'estudio', 'salon-cumples', 'pelotero']) expect(renderToStaticMarkup(<Presupuestos {...props(rubro, 'presupuestos')} />), rubro).toContain('Nuevo presupuesto')
  })
  it('marca los vencidos', () => {
    expect(renderToStaticMarkup(<Presupuestos {...props('salon-eventos', 'presupuestos', { registros: [pres()] })} />)).toContain('Vencido</span>')
  })
})

it('reconoce la reserva que ya se cargó: la misma persona y el mismo día', () => {
  const x = { ...pres(), fecha: '2026-12-29', datos: { ...datos, clienteNombre: 'Ana Ruiz', telefono: '' } }
  const ana = { id: 'k', nombre: 'Ana Ruiz', telefono: '' }
  const r = (c: object) => ({ id: 'r', unidadId: 's1', clienteId: 'k', estado: 'confirmada', creada: '2026-11-01', fecha: '2026-12-29', extras: [], total: 1, sena: 0, senaPagada: false, saldoPagado: false, ...c }) as never
  expect(reservaDe(x, [r({})], [ana])?.id).toBe('r')
  expect(reservaDe(x, [r({ fecha: '2026-12-30' })], [ana])).toBeUndefined()
  expect(reservaDe(x, [r({ estado: 'cancelada' })], [ana])).toBeUndefined()
})
