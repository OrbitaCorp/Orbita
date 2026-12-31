// El catálogo de fotos por destino del alta de Traslados.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { WizardData } from '@/lib/api'
import { destinosSugeridos, masDestinos } from '../altaTraslados'
import { conFotosDelCatalogo, esDeCatalogo, fotoDeCatalogo, renombrar } from '../fotosDestinos'

const PUBLICA = join(process.cwd(), 'public')
const destino = (nombre: string, foto = '') => ({ id: 'a', nombre, precio: 0, foto })
// Los que se ofrecen con un toque y todavía no tienen una foto que se pueda usar.
const SIN_FOTO = ['Terminal de Posadas', 'Ituzaingó', 'Oberá', 'Saltos del Moconá', 'Saltos del Tabay', 'Jardín Botánico de Oberá', 'Icebar Iguazú', 'Jardín de los Picaflores']
const OFRECIDOS = [...new Set(['Puerto Iguazú', 'Posadas'].flatMap(c => [...destinosSugeridos(c), ...masDestinos(c).flatMap(z => z.lugares)]))]
const LUGARES = OFRECIDOS.filter(l => !SIN_FOTO.includes(l))

describe('fotos por destino', () => {
  it.each(LUGARES)('%s tiene su foto, que existe y dice de dónde sale', lugar => {
    const foto = fotoDeCatalogo(lugar)
    expect(esDeCatalogo(foto)).toBe(true)
    expect(existsSync(join(PUBLICA, foto))).toBe(true)
    expect(readFileSync(join(PUBLICA, 'destinos/FUENTES.md'), 'utf8')).toContain(foto.replace('/destinos/', ''))
  })

  it('los demás no llevan ninguna, y todas las fotos se usan', () => {
    for (const l of SIN_FOTO) expect([l, fotoDeCatalogo(l)]).toEqual([l, ''])
    const usadas = LUGARES.map(fotoDeCatalogo)
    // La única que se repite: el avión, igual para todos los aeropuertos.
    expect(usadas.filter((f, i) => usadas.indexOf(f) !== i)).toEqual(['/destinos/aeropuerto.jpg'])
    expect(readdirSync(join(PUBLICA, 'destinos')).filter(f => f.endsWith('.jpg')).filter(f => !usadas.includes(`/destinos/${f}`))).toEqual([])
  })

  it('distingue los dos lados de las Cataratas', () => {
    expect(fotoDeCatalogo('Cataratas, lado brasileño')).not.toBe(fotoDeCatalogo('Cataratas, lado argentino'))
    expect(fotoDeCatalogo('CATARATAS')).toBe(fotoDeCatalogo('Cataratas, lado argentino'))
  })

  it('no le pone la foto de la ciudad a un aeropuerto, una terminal o un hotel, ni inventa una', () => {
    for (const n of ['Aeropuerto de Posadas', 'Aeropuerto de Ezeiza', 'Aeroparque']) expect(fotoDeCatalogo(n)).toBe('/destinos/aeropuerto.jpg')
    for (const n of ['Terminal de Posadas', 'Hotel Cataratas', 'Salta', '']) expect(fotoDeCatalogo(n)).toBe('')
  })

  it('al escribir el nombre aparece la foto; la propia no se toca y la que se sacó no vuelve', () => {
    const posadas = fotoDeCatalogo('Posadas')
    expect(renombrar(destino('Posada'), 'Posadas')).toEqual({ nombre: 'Posadas', foto: posadas })
    expect(renombrar(destino('Posadas', posadas), 'Salta')).toEqual({ nombre: 'Salta', foto: '' })
    expect(renombrar(destino('Posada', 'data:image/jpeg;base64,AA'), 'Posadas')).toEqual({ nombre: 'Posadas' })
    expect(renombrar(destino('Posadas'), 'Posadas centro')).toEqual({ nombre: 'Posadas centro' })
  })
})

describe('al enviar el alta', () => {
  afterEach(() => vi.unstubAllGlobals())
  const wizard = (fotos: (string | undefined)[]) => ({ traslados: { vehiculos: [], destinos: fotos.map((foto, i) => ({ nombre: `d${i}`, precio: 0, foto })) } }) as unknown as WizardData

  it('la del catálogo viaja como imagen y la propia queda igual', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['x'], { type: 'image/jpeg' }))))
    vi.stubGlobal('FileReader', class { result = ''; onload?: () => void; readAsDataURL(b: Blob) { this.result = `data:${b.type};base64,eA==`; this.onload?.() } })
    const listo = await conFotosDelCatalogo(wizard(['/destinos/posadas.jpg', 'data:image/png;base64,AA', undefined]))
    expect(listo.traslados?.destinos.map(d => d.foto)).toEqual(['data:image/jpeg;base64,eA==', 'data:image/png;base64,AA', undefined])
  })

  it('si una no baja, el alta sigue sin esa foto', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('sin red') }))
    expect((await conFotosDelCatalogo(wizard(['/destinos/posadas.jpg']))).traslados?.destinos[0].foto).toBeUndefined()
  })
})
