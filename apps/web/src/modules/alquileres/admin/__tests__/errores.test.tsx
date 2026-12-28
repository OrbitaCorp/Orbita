// Los errores de la revisión del 25/12/2026 que se pueden probar sin navegador.
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NEGOCIOS_DEMO, type NegocioAlquiler, type Propiedad } from '../../datos'
import { leerCantidad, leerPesos } from '../../datos/textos'
import { propiedadDeApi } from '../../datos/origen/mapear'
import { Mapa, linkMapa } from '../../storefront/Sitio'
import { anotarSinGuardar, hayCambiosSinGuardar } from '@/design-system/reservas/sinGuardar'
import { problemaDePrecios } from '../configuracion/tarifas'
import Disponibilidad from '../Disponibilidad'
import Reservas, { yaEmpezo } from '../Reservas'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: () => Promise.resolve(true) }) }))

const base = NEGOCIOS_DEMO.estadia
const prop = (c: Partial<Propiedad> = {}): Propiedad => ({ ...base.propiedades[0], id: 'a', nombre: 'Lapacho', modalidad: 'noche', checkIn: 900, tarifa: { precioNoche: 90000, temporadas: [], finDeSemanaPct: 0, limpieza: 10000, minNoches: 1 }, ...c })

describe('los números que se escriben', () => {
  it('los centavos se descartan en vez de multiplicar por cien', () => {
    expect(leerPesos('45.000,50')).toBe(45000)
    expect(leerPesos('45.000,')).toBe(45000)
    expect(leerPesos('45000.50')).toBe(45000)
  })
  it('escribir y borrar con el punto de los miles sigue andando', () => {
    expect(leerPesos('45.0000')).toBe(450000)
    expect(leerPesos('45.00')).toBe(4500)
    expect(leerPesos('1.250.000')).toBe(1250000)
  })
  it('una cantidad corta en el punto o la coma', () => {
    expect(leerCantidad('2.5')).toBe(2)
    expect(leerCantidad('2,5')).toBe(2)
    expect(leerCantidad('16')).toBe(16)
    expect(leerCantidad('')).toBe(0)
  })
})

describe('los precios que no se pueden guardar', () => {
  const t = (c: object) => ({ id: 't', nombre: 'Alta', desde: '2027-01-01', hasta: '2027-02-01', precioNoche: 1000, ...c })
  it('en cero, o una temporada al revés o sin precio', () => {
    expect(problemaDePrecios([prop()])).toBeUndefined()
    expect(problemaDePrecios([prop({ tarifa: { ...prop().tarifa, precioNoche: 0 } })])).toBe('Falta el precio por noche de Lapacho.')
    expect(problemaDePrecios([prop({ tarifa: { ...prop().tarifa, temporadas: [t({ hasta: '2026-12-01' })] } })])).toBe('Alta (Lapacho) termina antes de empezar.')
    expect(problemaDePrecios([prop({ tarifa: { ...prop().tarifa, temporadas: [t({ precioNoche: 0 })] } })])).toBe('Alta (Lapacho) no tiene precio.')
    expect(problemaDePrecios([prop({ tarifa: { ...prop().tarifa, temporadas: [t({ hasta: '2027-01-01' })] } })])).toBeUndefined()
  })
})

describe('el mapa', () => {
  const recurso = (latLng: unknown) => ({ id: 'x', nombre: 'X', descripcion: null, precio: 1, datos: { latLng } }) as never
  it('el punto de relleno de Iguazú no es una ubicación; uno elegido sí', () => {
    expect(propiedadDeApi(recurso([-25.5972, -54.5786])).latLng).toBeNull()
    expect(propiedadDeApi(recurso(undefined)).latLng).toBeNull()
    expect(propiedadDeApi(recurso([-24.78, -65.41])).latLng).toEqual([-24.78, -65.41])
  })
  it('sin punto no se dibuja y el enlace busca la dirección escrita', () => {
    expect(renderToStaticMarkup(<Mapa latLng={null} titulo="X" />)).toBe('')
    expect(linkMapa(null, 'Caseros 500, Salta')).toBe('https://www.google.com/maps/search/?api=1&query=Caseros%20500%2C%20Salta')
    expect(linkMapa([-24.78, -65.41], 'Caseros 500, Salta')).toContain('query=-24.78%2C-65.41')
    expect(linkMapa(null, ' ')).toBeNull()
  })
})

describe('marcar realizada', () => {
  const n = { propiedades: [prop()] }
  const r = (c: object) => ({ unidadId: 'a', entrada: undefined, fecha: undefined, inicio: undefined, ...c })
  it('recién desde la hora de entrada', () => {
    expect(yaEmpezo(n, r({ entrada: '2027-01-11' }), '2027-01-10', 1000)).toBe(false)
    expect(yaEmpezo(n, r({ entrada: '2027-01-10' }), '2027-01-10', 600)).toBe(false)
    expect(yaEmpezo(n, r({ entrada: '2027-01-10' }), '2027-01-10', 900)).toBe(true)
    expect(yaEmpezo(n, r({ entrada: '2027-01-09' }), '2027-01-10', 0)).toBe(true)
  })
  it('por hora, desde que arranca el turno', () => {
    expect(yaEmpezo(n, r({ fecha: '2027-01-10', inicio: 1200 }), '2027-01-10', 1100)).toBe(false)
    expect(yaEmpezo(n, r({ fecha: '2027-01-10', inicio: 1200 }), '2027-01-10', 1200)).toBe(true)
  })
})

describe('las pantallas', () => {
  const negocio = (propiedades: Propiedad[]): NegocioAlquiler => ({ ...base, propiedades, bloqueos: [], calendariosExternos: [] })
  const nada = () => {}
  const libre = (propiedades: Propiedad[]) => renderToStaticMarkup(<Disponibilidad negocio={negocio(propiedades)} reservas={[]} clientes={[]} onReservar={() => Promise.resolve(null)} onCambiar={() => Promise.resolve(null)} onCargar={nada} />)
  it('Qué hay libre dice el total de esas fechas, con la temporada y la limpieza', () => {
    const html = libre([prop({ tarifa: { ...prop().tarifa, temporadas: [{ id: 't', nombre: 'Alta', desde: '2020-01-01', hasta: '2040-01-01', precioNoche: 126000 }] } })])
    expect(html).toContain('$136.000')
    expect(html).toContain('1 × $126.000 (alta) + limpieza $10.000')
    expect(html).not.toContain('$90.000')
  })
  it('sin propiedades, el botón que lleva a cargar la primera (y no a Configuración, que no existe)', () => {
    const agenda = renderToStaticMarkup(<Reservas negocio={negocio([])} reservas={[]} clientes={[]} reservaAbierta={null} onAbrirReserva={nada} onCambiar={() => Promise.resolve(null)} onReservar={() => Promise.resolve(null)} onBloqueo={nada} onQuitarBloqueo={nada} onCargar={nada} />)
    for (const html of [agenda, libre([])]) {
      expect(html).toMatch(/Cargar (la primera|el primero)<\/button>/)
      expect(html).not.toContain('Configuración')
    }
  })
})

describe('los cambios sin guardar', () => {
  it('se cuentan mientras haya un formulario con cambios', () => {
    const a = anotarSinGuardar(), b = anotarSinGuardar()
    a(); a()
    expect(hayCambiosSinGuardar()).toBe(true)
    b()
    expect(hayCambiosSinGuardar()).toBe(false)
  })
})
