import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { negocioDeEjemplo, registrosDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import type { Registro } from '../../../datos/registros'
import Arreglos, { gastoNuevo } from '../Arreglos'
import { gastoDeArreglo } from '../contratoCuentas'

const arreglo = (c: Partial<Registro<'arreglo'>> = {}): Registro<'arreglo'> => ({ id: 'a', tipo: 'arreglo', estado: 'resuelto', recursoId: 'c1', fecha: '2026-11-01', datos: { titulo: 'Pierde el calefón', costo: 5000, resueltoEl: '2026-11-10' }, version: 1, creado: '', ...c })
const comoGasto = (a: Registro<'arreglo'>) => ({ id: 'g', estado: 'activo', version: 1, creado: '', ...gastoNuevo(a, 5000, '2026-11-10') }) as Registro<'gasto'>
const pantalla = (modulos: object, registros: Registro[]) => {
  const n = { ...negocioDeEjemplo('cochera'), modulos }, nada = async () => null
  return renderToStaticMarkup(<Arreglos negocio={n} reservas={[]} clientes={[]} real={false} modulo={infoDeModulo('cochera', 'arreglos')} registros={registros} crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
}

describe('el gasto de un arreglo', () => {
  it('se reconoce el que ya se anotó, aunque el dueño haya corregido el monto', () => {
    const g = comoGasto(arreglo())
    expect(g.datos).toEqual({ concepto: 'Arreglo: Pierde el calefón', categoria: 'Mantenimiento', monto: 5000, arregloId: 'a' })
    expect(gastoDeArreglo([{ ...g, datos: { ...g.datos, monto: 9 } }], arreglo())?.id).toBe('g')
  })
  it('aunque le cambien el concepto, y no es el de otro arreglo igual', () => {
    const g = comoGasto(arreglo())
    expect(gastoDeArreglo([{ ...g, datos: { ...g.datos, concepto: 'Calefón' } }], arreglo())?.id).toBe('g')
    expect(gastoDeArreglo([g], arreglo({ id: 'b' }))).toBeUndefined()
  })
  it('sin arregloId: no el de otro lugar ni el de la misma rotura de antes', () => {
    const g = comoGasto(arreglo())
    delete g.datos.arregloId
    expect(gastoDeArreglo([g], arreglo())?.id).toBe('g')
    expect(gastoDeArreglo([g], arreglo({ recursoId: 'c2' }))).toBeUndefined()
    expect(gastoDeArreglo([g], arreglo({ fecha: '2026-11-20' }))).toBeUndefined()
  })
})
it('se dibuja con los estados y dice si ya está en Gastos', () => {
  const p = arreglo({ estado: 'pendiente' })
  expect(pantalla({ arreglos: true, gastos: true }, [p, comoGasto(p)])).toContain('anotado en Gastos')
  expect(pantalla({ arreglos: true }, [p, comoGasto(p)])).not.toContain('anotado en Gastos')
  expect(pantalla({}, [])).toContain('No hay nada pendiente')
  const n = negocioDeEjemplo('depto-mes')
  expect(pantalla({}, registrosDeEjemplo(n.rubro))).toContain('Gasista Sosa')
})
