import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NEGOCIOS_DEMO, type NegocioAlquiler, type Propiedad } from '../../../datos'
import { aparienciaDeConfig } from '../../../datos/origen/mapear'
import { configDeCambio } from '../../../datos/origen/escribir'
import { calendarioDe, ordenadas, resultadoDe } from '../busqueda'
import { PLANTILLAS, esPlantilla, plantillaPorId } from '../catalogo'
import { preguntasDe } from '../piezas'
import Portada from '../Portadas'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: () => Promise.resolve(true) }) }))

const base = NEGOCIOS_DEMO.estadia
const prop = (id: string, c: Partial<Propiedad> = {}): Propiedad => ({ ...base.propiedades[0], id, nombre: id, huespedes: 4, tarifa: { precioNoche: 100, temporadas: [], finDeSemanaPct: 0, limpieza: 10, minNoches: 2 }, ...c })
const negocio = (propiedades: Propiedad[], c: Partial<NegocioAlquiler> = {}): NegocioAlquiler => ({ ...base, propiedades, bloqueos: [], ...c })
const bloqueo = (unidadId: string, desde: string, hasta: string) => ({ id: `${unidadId}${desde}`, unidadId, desde, hasta, motivo: '', origen: 'dueno' as const })

describe('la búsqueda por fechas', () => {
  const n = negocio([prop('a'), prop('b')], { bloqueos: [bloqueo('a', '2027-03-10', '2027-03-12')] })
  const r = { entrada: '2027-03-10', salida: '2027-03-12' }
  it('dice cuál está libre, con el total que se va a cobrar, y la pone primero', () => {
    expect(resultadoDe(n, [], n.propiedades[0], r, 2)).toEqual({ estado: 'no', motivo: 'Ocupada en esas fechas' })
    expect(resultadoDe(n, [], n.propiedades[1], r, 2)).toEqual({ estado: 'libre', noches: 2, total: 210 })
    expect(ordenadas(n.propiedades, p => resultadoDe(n, [], p, r, 2)).map(p => p.id)).toEqual(['b', 'a'])
  })
  it('sin fechas, o por mes, no promete nada; si no entran, lo dice', () => {
    expect(resultadoDe(n, [], n.propiedades[1], { entrada: '2027-03-10', salida: null }, 2).estado).toBe('sin-buscar')
    expect(resultadoDe(n, [], prop('m', { modalidad: 'mes' }), r, 2).estado).toBe('sin-buscar')
    expect(resultadoDe(n, [], n.propiedades[1], r, 5)).toEqual({ estado: 'no', motivo: 'Entran hasta 4' })
    expect(resultadoDe(n, [], n.propiedades[1], { entrada: '2027-03-10', salida: '2027-03-11' }, 2).estado).toBe('no')
  })
  it('con varias propiedades, un día está tomado solo si lo está en todas', () => {
    expect(calendarioDe(n, [], n.propiedades).ocupado('2027-03-10')).toBe(false)
    expect(calendarioDe(n, [], [n.propiedades[0]]).ocupado('2027-03-10')).toBe(true)
    expect(calendarioDe(n, [], [n.propiedades[0]]).salidaMaxima('2027-03-08')).toBe('2027-03-10')
  })
})

describe('las plantillas', () => {
  it('son cinco, con ids únicos; una desconocida cae en la de fábrica', () => {
    expect(new Set(PLANTILLAS.map(p => p.id)).size).toBe(5)
    expect(esPlantilla('constructor')).toBe(false)
    expect(plantillaPorId('nada').id).toBe('horizonte')
  })
  const casos: [string, NegocioAlquiler][] = [
    ['la demo', base],
    ['una sola propiedad, sin fotos ni textos', negocio([prop('Única', { fotos: [], descripcion: '', comodidades: [], ciudad: '' })], { fotoPortada: '', descripcion: '', direccion: '', telefono: '', ciudad: '', apariencia: undefined })],
    ['solo por mes', negocio([base.propiedades[2]])],
  ]
  for (const p of PLANTILLAS) {
    it.each(casos)(`${p.nombre} se dibuja con %s`, (_n, n) => {
      const html = renderToStaticMarkup(<Portada negocio={n} reservas={[]} plantilla={p.id} />)
      expect(html).not.toMatch(/undefined|NaN|src=""/)
      expect(html.match(/<h1/g)).toHaveLength(1)
      expect(html).toContain('id="propiedades"')
      for (const x of n.propiedades) expect(html).toContain(x.nombre)
    })
  }
  it('la foto y los textos que cargó el dueño le ganan a los del negocio', () => {
    const html = renderToStaticMarkup(<Portada negocio={{ ...base, apariencia: { plantilla: 'agencia', titulo: 'Mi título', texto: 'Mi texto', foto: 'https://x/mia.jpg' } }} reservas={[]} plantilla="agencia" />)
    for (const t of ['Mi título', 'Mi texto', 'https://x/mia.jpg']) expect(html).toContain(t)
  })
})

describe('guardar y leer la apariencia', () => {
  const a = { plantilla: 'casona', titulo: 'T', texto: '', foto: '' }
  it('va en lo público, sin pisar lo demás, y se lee igual', () => {
    const c = configDeCambio({ apariencia: a }, { negocio: base, datos: { otra: 1, publico: { alias: 'x' } } })
    expect(c?.datos).toEqual({ otra: 1, publico: { alias: 'x', apariencia: a } })
    expect(aparienciaDeConfig((c?.datos as { publico: unknown }).publico)).toEqual(a)
  })
  it('si no cambió, no se manda; si lo guardado no sirve, no hay', () => {
    expect(configDeCambio({ apariencia: a }, { negocio: { ...base, apariencia: a }, datos: null })).toBeNull()
    expect(aparienciaDeConfig({ apariencia: 'x' })).toBeUndefined()
    expect(aparienciaDeConfig(null)).toBeUndefined()
  })
})

it('las preguntas salen de lo que cargó el negocio', () => {
  const p = preguntasDe(negocio([prop('a', { comodidades: ['Mascotas permitidas'] }), prop('b')], { senaPct: 0 }), true, true)
  expect(p.map(x => x.r).join(' ')).toMatch(/Sin seña.*mínimo es de 2 noches.*Sí, en a\./)
})
