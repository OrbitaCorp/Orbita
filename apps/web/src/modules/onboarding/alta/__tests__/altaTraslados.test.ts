// El alta de Traslados: un solo rubro, por consulta, con la ciudad base en vez de una dirección.
import { describe, expect, it } from 'vitest'
import { DATOS_INICIALES, RUBRO_TRASLADOS, moduloDelWizard, pasosDe, rutaDeVuelta, validar, type DatosAlta, type PasoId } from '../modelo'
import { altaTrasladosDe, datosDeAltaTraslados, destinosSugeridos } from '../altaTraslados'

const datos = (extra: Partial<DatosAlta> = {}): DatosAlta => ({ ...DATOS_INICIALES, modulo: 'traslados', negocio: 'Traslados del Litoral', ...extra })
const errores = (d: DatosAlta, paso: PasoId = 'ubicacion') => Object.keys(validar(paso, d, { rubro: null, servicios: [], sub: 'libre', mail: 'libre', validarReservas: () => ({}) } as Parameters<typeof validar>[2]))

describe('alta de Traslados', () => {
  it('después de la ciudad pide destinos, vehículos y diseño, y no pregunta qué vende', () => {
    expect(pasosDe('traslados').map(p => p.id)).toEqual(['modulo', 'negocio', 'ubicacion', 'destinos', 'flota', 'pagina', 'cuenta', 'pago'])
  })

  it('pide al menos un destino, con nombre y sin repetir', () => {
    const destino = (id: string, nombre: string) => ({ id, nombre, precio: 0, foto: '' })
    expect(errores(datos(), 'destinos')).toEqual(['destinos'])
    expect(errores(datos({ destinos: [destino('a', 'Aeropuerto'), destino('b', ' aeropuerto '), destino('c', ' ')] }), 'destinos')).toEqual(['destino-b', 'destino-c'])
    expect(errores(datos({ destinos: [destino('a', 'Aeropuerto')] }), 'destinos')).toEqual([])
  })

  it('los vehículos son opcionales, pero el que se agrega lleva nombre', () => {
    expect(errores(datos(), 'flota')).toEqual([])
    expect(errores(datos({ flota: [{ id: 'v', nombre: '', pasajeros: 4, valijas: 0, aire: false, foto: '' }] }), 'flota')).toEqual(['vehiculo-v'])
  })

  it('arma lo que recibe la API y lo vuelve a leer al retomar', () => {
    const alta = altaTrasladosDe(datos({
      destinos: [{ id: 'a', nombre: ' Aeropuerto ', precio: 25000, foto: '' }, { id: 'b', nombre: '', precio: 0, foto: '' }],
      flota: [{ id: 'v', nombre: 'Prisma', pasajeros: 4, valijas: 2, aire: true, foto: 'data:image/jpeg;base64,AA' }],
      plantilla: 'turismo-ruta',
    }))
    expect(alta).toEqual({
      destinos: [{ nombre: 'Aeropuerto', precio: 25000 }],
      vehiculos: [{ nombre: 'Prisma', pasajeros: 4, valijas: 2, aire: true, foto: 'data:image/jpeg;base64,AA' }],
      plantilla: 'turismo-ruta',
    })
    expect(altaTrasladosDe(datos(datosDeAltaTraslados(alta)))).toEqual(alta)
    expect(datosDeAltaTraslados(undefined)).toEqual({})
  })

  it('sugiere destinos según la ciudad, sin inventar los de otra', () => {
    expect(destinosSugeridos('Puerto Iguazú')).toContain('Cataratas, lado argentino')
    expect(destinosSugeridos('Posadas, Misiones')).toContain('Aeropuerto de Posadas')
    expect(destinosSugeridos('Salta')).not.toContain('Cataratas, lado argentino')
  })

  it('en Ubicación pide solo la ciudad', () => {
    expect(errores(datos())).toEqual(['ciudad'])
    expect(errores(datos({ ciudad: 'Puerto Iguazú' }))).toEqual([])
  })

  it('volver del pago cae en sus pasos, no en los de una tienda', () => {
    expect(moduloDelWizard(RUBRO_TRASLADOS)).toBe('traslados')
    expect(moduloDelWizard('tienda')).toBe('tienda')
    expect(rutaDeVuelta({ rubro: RUBRO_TRASLADOS, subrubros: [] })).toBe('/onboarding/rubro?paso=cuenta')
  })
})
