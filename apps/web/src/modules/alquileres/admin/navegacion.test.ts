import { describe, expect, it } from 'vitest'
import { debeCorregirRuta, resolverRuta, seccionesDe } from './navegacion'

describe('debeCorregirRuta', () => {
  it('no reescribe la URL mientras los datos no llegaron (el modo todavía es de relleno)', () => {
    const r = resolverRuta({ vista: 'propiedades' }, 'cancha')
    expect(r.corregir).toBe(true)
    expect(debeCorregirRuta(r, false)).toBe(false)
    expect(debeCorregirRuta(r, true)).toBe(true)
  })
})
import { TIPOS_ORDEN } from '../datos'

describe('seccionesDe', () => {
  it('cada modo tiene ids únicos, arranca con lo de hoy y termina en Calendarios y Configuración', () => {
    for (const tipo of TIPOS_ORDEN) {
      const ids = seccionesDe(tipo).map(s => s.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids.slice(-2)).toEqual(['calendarios', 'configuracion'])
      expect(ids.slice(0, 5)).toContain('ingresos')
      // El alojamiento abre en Hoy, con el calendario al lado.
      expect(ids.slice(0, 3)).toEqual(tipo === 'estadia' ? ['hoy', 'reservas', 'disponibilidad'] : ['reservas', 'disponibilidad', tipo === 'cancha' ? 'clientes' : 'eventos'])
    }
  })

  it('lo que se alquila va en su propio grupo: canchas, salones o propiedades', () => {
    expect(seccionesDe('cancha').filter(s => s.grupo === 'Canchas').map(s => s.id)).toEqual(['unidades', 'extras', 'precios'])
    expect(seccionesDe('bloque').filter(s => s.grupo === 'Salones').map(s => s.id)).toEqual(['salones', 'paquetes', 'extras'])
    expect(seccionesDe('estadia').filter(s => s.grupo === 'Propiedades').map(s => s.id)).toEqual(['propiedades', 'temporadas', 'bloqueos'])
  })

  it('las palabras del rubro cambian el grupo y la gente: salas en vez de canchas, inquilinos en vez de huéspedes', () => {
    const salas = seccionesDe('cancha', { unidades: 'salas', clientes: 'clientes' })
    expect(salas.find(s => s.id === 'unidades')).toMatchObject({ label: 'Salas', grupo: 'Salas' })
    expect(salas.filter(s => s.grupo === 'Salas').map(s => s.id)).toEqual(['unidades', 'extras', 'precios'])
    const deptos = seccionesDe('estadia', { unidades: 'deptos', clientes: 'inquilinos' })
    expect(deptos.find(s => s.id === 'clientes')?.label).toBe('Inquilinos')
    expect(deptos.find(s => s.id === 'propiedades')).toMatchObject({ label: 'Deptos', grupo: 'Deptos' })
    expect(seccionesDe('bloque').find(s => s.id === 'eventos')?.label).toBe('Eventos')
  })

  it('la estadía no tiene Horarios en Configuración (se entra y se sale a la hora de cada propiedad)', () => {
    const subs = (tipo: 'cancha' | 'bloque' | 'estadia') => seccionesDe(tipo).find(s => s.id === 'configuracion')?.subs?.map(s => s.id)
    expect(subs('cancha')).toEqual(['negocio', 'horarios', 'equipo'])
    expect(subs('bloque')).toEqual(['negocio', 'horarios', 'equipo'])
    expect(subs('estadia')).toEqual(['negocio', 'equipo'])
  })
})

describe('resolverRuta', () => {
  it('sin nada en la URL abre la agenda, sin corregir', () => {
    expect(resolverRuta({}, 'cancha')).toEqual({ vista: 'reservas', corregir: false })
    // En un alojamiento, lo primero es qué pasa hoy.
    expect(resolverRuta({}, 'estadia', true)).toEqual({ vista: 'hoy', corregir: false })
  })

  it('los links viejos de Configuración abren la sección nueva y piden reescribir la URL', () => {
    expect(resolverRuta({ vista: 'configuracion', tab: 'reglas' }, 'cancha')).toEqual({ vista: 'reglas', corregir: true })
    expect(resolverRuta({ vista: 'configuracion', tab: 'unidades' }, 'cancha')).toEqual({ vista: 'unidades', corregir: true })
    expect(resolverRuta({ vista: 'configuracion', tab: 'precios' }, 'cancha')).toEqual({ vista: 'precios', corregir: true })
    expect(resolverRuta({ vista: 'configuracion', tab: 'salon' }, 'bloque')).toEqual({ vista: 'salones', corregir: true })
    expect(resolverRuta({ vista: 'configuracion', tab: 'propiedades' }, 'estadia')).toEqual({ vista: 'propiedades', corregir: true })
    expect(resolverRuta({ vista: 'configuracion', tab: 'calendarios' }, 'estadia')).toEqual({ vista: 'calendarios', corregir: true })
  })

  it('el link al salón único de antes abre Salones y corrige la URL', () => {
    expect(resolverRuta({ vista: 'salon' }, 'bloque')).toEqual({ vista: 'salones', corregir: true })
    expect(resolverRuta({ vista: 'salones' }, 'bloque')).toEqual({ vista: 'salones', corregir: false })
    expect(resolverRuta({ vista: 'disponibilidad' }, 'estadia')).toEqual({ vista: 'disponibilidad', corregir: false })
  })

  it('un link viejo a algo que este modo no tiene vuelve a la agenda', () => {
    expect(resolverRuta({ vista: 'configuracion', tab: 'salon' }, 'cancha')).toEqual({ vista: 'reservas', corregir: true })
    expect(resolverRuta({ vista: 'salon' }, 'cancha')).toEqual({ vista: 'reservas', corregir: true })
  })

  it('Datos del negocio y Horarios siguen adentro de Configuración', () => {
    expect(resolverRuta({ vista: 'configuracion', tab: 'horarios' }, 'cancha')).toEqual({ vista: 'configuracion', tab: 'horarios', corregir: false })
    expect(resolverRuta({ vista: 'configuracion' }, 'bloque')).toEqual({ vista: 'configuracion', tab: 'negocio', corregir: false })
    // La estadía no tiene Horarios: cae en la primera sub-sección y corrige.
    expect(resolverRuta({ vista: 'configuracion', tab: 'horarios' }, 'estadia')).toEqual({ vista: 'configuracion', tab: 'negocio', corregir: true })
  })

  it('una sección de otro modo o inventada vuelve a la agenda y corrige', () => {
    expect(resolverRuta({ vista: 'eventos' }, 'cancha')).toEqual({ vista: 'reservas', corregir: true })
    expect(resolverRuta({ vista: 'eventos' }, 'bloque')).toEqual({ vista: 'eventos', corregir: false })
    expect(resolverRuta({ vista: 'loquesea' }, 'estadia')).toEqual({ vista: 'hoy', corregir: true })
  })

  it('un tab suelto en una sección sin sub-secciones se limpia', () => {
    expect(resolverRuta({ vista: 'pagos', tab: 'negocio' }, 'cancha')).toEqual({ vista: 'pagos', corregir: true })
  })
})

describe('el panel real (con la API) muestra solo lo que ya guarda de verdad', () => {
  it('en estadía quedan la agenda, las estadísticas, las ganancias de Airbnb, las propiedades, los precios, los bloqueos, las reglas, la seña y Airbnb', () => {
    const ids = seccionesDe('estadia', undefined, true).map(s => s.id)
    expect(ids).toEqual(['hoy', 'reservas', 'disponibilidad', 'clientes', 'ingresos', 'ganancias', 'propiedades', 'temporadas', 'bloqueos', 'reglas', 'pagos', 'apariencia', 'calendarios'])
  })
  it('las ganancias de Airbnb tienen su propia entrada, al lado de Estadísticas (no se buscan adentro de Airbnb)', () => {
    const secciones = seccionesDe('estadia', undefined, true)
    const i = secciones.findIndex(s => s.id === 'ganancias')
    expect(secciones[i]).toEqual({ id: 'ganancias', label: 'Ganancias de Airbnb', grupo: 'Día a día' })
    expect(secciones[i - 1]).toMatchObject({ id: 'ingresos', label: 'Estadísticas', grupo: 'Día a día' })
    expect(resolverRuta({ vista: 'ganancias' }, 'estadia', true)).toEqual({ vista: 'ganancias', corregir: false })
  })
  it('las ganancias de Airbnb son solo de un alojamiento real: ni la demo ni canchas ni salones las tienen', () => {
    expect(seccionesDe('estadia').map(s => s.id)).not.toContain('ganancias')
    expect(seccionesDe('cancha', undefined, true).map(s => s.id)).not.toContain('ganancias')
    expect(seccionesDe('bloque', undefined, true).map(s => s.id)).not.toContain('ganancias')
    expect(resolverRuta({ vista: 'ganancias' }, 'estadia')).toEqual({ vista: 'hoy', corregir: true })
    expect(resolverRuta({ vista: 'ganancias' }, 'cancha', true)).toEqual({ vista: 'reservas', corregir: true })
  })
  it('los calendarios, en un negocio real de estadía, se llaman Airbnb (es lo único que se conecta); en la demo, como siempre', () => {
    expect(seccionesDe('estadia', undefined, true).find(s => s.id === 'calendarios')?.label).toBe('Airbnb')
    expect(seccionesDe('estadia').find(s => s.id === 'calendarios')?.label).toBe('Calendarios (.ics)')
  })
  it('canchas y salones reales todavía no tienen calendarios', () => {
    expect(seccionesDe('cancha', undefined, true).map(s => s.id)).not.toContain('calendarios')
    expect(seccionesDe('bloque', undefined, true).map(s => s.id)).not.toContain('calendarios')
  })
  it('Temporadas se llama igual que en la demo: el servidor ya cobra por temporada', () => {
    expect(seccionesDe('estadia', undefined, true).find(s => s.id === 'temporadas')?.label).toBe('Temporadas y precios')
    expect(seccionesDe('estadia').find(s => s.id === 'temporadas')?.label).toBe('Temporadas y precios')
  })
  it('un link a una sección que el panel real no tiene vuelve a la agenda', () => {
    expect(resolverRuta({ vista: 'mensajes' }, 'estadia', true)).toEqual({ vista: 'hoy', corregir: true })
    expect(resolverRuta({ vista: 'configuracion', tab: 'equipo' }, 'estadia', true)).toEqual({ vista: 'hoy', corregir: true })
    expect(resolverRuta({ vista: 'propiedades' }, 'estadia', true)).toEqual({ vista: 'propiedades', corregir: false })
  })
  it('el panel real de canchas: lo que ya guarda, con Precios por horario (el servidor cobra con ellos) y Horarios como sección propia', () => {
    expect(seccionesDe('cancha', undefined, true).map(s => s.id)).toEqual(['reservas', 'disponibilidad', 'clientes', 'ingresos', 'unidades', 'extras', 'precios', 'horarios', 'reglas', 'bloqueos', 'pagos'])
    expect(seccionesDe('cancha', undefined, true).find(s => s.id === 'horarios')).toEqual({ id: 'horarios', label: 'Horarios', grupo: 'Canchas' })
  })
  it('con las palabras del rubro, Horarios va en el grupo de lo que se alquila', () => {
    expect(seccionesDe('cancha', { unidades: 'salas', clientes: 'clientes' }, true).find(s => s.id === 'horarios')?.grupo).toBe('Salas')
  })
  it('la demo de canchas no cambia: Precios por horario sigue, y Horarios sigue adentro de Configuración', () => {
    const ids = seccionesDe('cancha').map(s => s.id)
    expect(ids).toContain('precios')
    expect(ids).not.toContain('horarios')
    expect(seccionesDe('cancha').find(s => s.id === 'configuracion')?.subs?.map(s => s.id)).toEqual(['negocio', 'horarios', 'equipo'])
  })
  it('los links: horarios abre en canchas reales; en la estadía real y en la demo vuelve a la agenda; precios abre en canchas, real o demo', () => {
    expect(resolverRuta({ vista: 'horarios' }, 'cancha', true)).toEqual({ vista: 'horarios', corregir: false })
    expect(resolverRuta({ vista: 'horarios' }, 'estadia', true)).toEqual({ vista: 'hoy', corregir: true })
    expect(resolverRuta({ vista: 'horarios' }, 'cancha')).toEqual({ vista: 'reservas', corregir: true })
    expect(resolverRuta({ vista: 'precios' }, 'cancha', true)).toEqual({ vista: 'precios', corregir: false })
    expect(resolverRuta({ vista: 'precios' }, 'estadia', true)).toEqual({ vista: 'hoy', corregir: true })
    expect(resolverRuta({ vista: 'precios' }, 'cancha')).toEqual({ vista: 'precios', corregir: false })
  })
  it('los salones reales siguen como estaban: sin Horarios propio (su panel todavía no guarda)', () => {
    expect(seccionesDe('bloque', undefined, true).map(s => s.id)).not.toContain('horarios')
  })
  it('la demo no cambia', () => {
    expect(seccionesDe('estadia').map(s => s.id)).toContain('mensajes')
    expect(resolverRuta({ vista: 'mensajes' }, 'estadia')).toEqual({ vista: 'mensajes', corregir: false })
  })
})
