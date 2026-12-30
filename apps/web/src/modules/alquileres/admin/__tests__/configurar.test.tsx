// Las frases con huecos de Configuración y los datos de un mensaje.
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { diasTxt } from '../configuracion/frase'
import { aGuardar, aLeer } from '../configuracion/Mensajes'
import Airbnb from '../configuracion/Airbnb'
import Precios from '../configuracion/Precios'
import Reglas from '../configuracion/Reglas'
import Temporadas from '../configuracion/Temporadas'
import { RUBROS_ALQUILERES } from '../../datos'
import { negocioDeEjemplo } from '../../datos/ejemplos'

const nada = () => undefined

describe('los días en palabras', () => {
  it('seguidos, sueltos, uno solo y todos', () => {
    expect(diasTxt([])).toBe('todos los días')
    expect(diasTxt([0, 1, 2, 3, 4])).toBe('de lunes a viernes')
    expect(diasTxt([5, 6])).toBe('los sábados y domingos')
    expect(diasTxt([0, 2, 4])).toBe('los lunes, miércoles y viernes')
    expect(diasTxt([1])).toBe('los martes')
  })
})

describe('los datos de un mensaje', () => {
  const texto = '¡Hola {nombre}! Seña: {sena}. {otra}'
  it('se leen en palabras y se guardan igual que estaban', () => {
    expect(aLeer(texto)).toBe('¡Hola [Su nombre]! Seña: [La seña]. {otra}')
    expect(aGuardar(aLeer(texto))).toBe(texto)
  })
})

describe('las pantallas', () => {
  it('se dibujan en todos los subrubros', () => {
    for (const r of RUBROS_ALQUILERES) {
      const n = negocioDeEjemplo(r.key)
      expect(renderToStaticMarkup(<Reglas negocio={n} onGuardar={nada} onIr={nada} />), r.key).toContain('Cancelan gratis hasta')
      if (n.tipo === 'cancha') expect(renderToStaticMarkup(<Precios negocio={n} onGuardar={nada} />), r.key).toContain('Precios por horario')
      if (n.tipo === 'estadia') expect(renderToStaticMarkup(<Temporadas negocio={n} onGuardar={nada} />), r.key).toMatch(/vale \$/)
    }
  })
  it('Airbnb no afirma más de lo que sabe', () => {
    const n = negocioDeEjemplo('cabana'), si = async () => true
    const ver = (calendariosExternos: typeof n.calendariosExternos) => renderToStaticMarkup(<Airbnb negocio={{ ...n, calendariosExternos }} onConectar={si} onDesconectar={si} onSincronizar={si} onVerReserva={nada} />)
    const uno = (unidadId: string) => ({ id: unidadId, unidadId, nombre: 'Airbnb', url: 'https://x/1.ics', ultimaSync: '2026-11-14' })
    expect(ver([])).toContain('todavía no se hablan')
    expect(ver([uno(n.propiedades[0].id)])).toContain('Falta conectar')
    expect(ver(n.propiedades.map(p => uno(p.id)))).toContain('Airbnb no se entera')
  })
  it('una regla de precio con un ajuste que no está en la lista igual se lee', () => {
    const n = { ...negocioDeEjemplo('canchas'), reglasPrecio: [{ dias: [5], desde: 540, hasta: 600, ajuste: -12 }] }
    expect(renderToStaticMarkup(<Precios negocio={n} onGuardar={nada} />)).toContain('12% más barato')
  })
})
