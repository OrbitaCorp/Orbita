// El catálogo online contra la API: va en `datos.publico.catalogo` sin pisar lo demás de `datos`.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const reservas = vi.hoisted(() => ({ config: vi.fn(), guardarConfig: vi.fn() }))
vi.mock('@/lib/reservasApi/cliente', () => ({ panel: reservas, claveDeIntento: () => 'k' }))
const api = vi.hoisted(() => ({ panelUploadStorefrontImage: vi.fn() }))
vi.mock('@/lib/api', () => ({
  ...api, crearPlantillaRecordatorio: vi.fn(), crearPlantillaVolver: vi.fn(), getPlantillaRecordatorio: vi.fn(), getPlantillaVolver: vi.fn(),
}))

import { origenApi } from '../api'
import { MAX_DATOS_CONFIG, type Catalogo } from '@/modules/turnos/datos/catalogo'

const catalogo: Catalogo = { activo: true, productos: [{ id: 'a', nombre: 'Pomada mate', precio: 12000, disponible: true }] }

beforeEach(() => { vi.clearAllMocks() })

describe('catálogo online con la API', () => {
  it('lee el guardado, validado', async () => {
    reservas.config.mockResolvedValue({ datos: { publico: { catalogo: { activo: true, productos: [{ id: 'a', nombre: 'Pomada mate', precio: 12000 }, { nombre: '' }] } } } })
    expect(await origenApi.catalogo!.leer()).toEqual(catalogo)
  })

  it('sin config, el error lo dice', async () => {
    reservas.config.mockResolvedValue(null)
    await expect(origenApi.catalogo!.leer()).rejects.toThrow('todavía no tiene Turnos')
  })

  it('guarda solo el catálogo: el resto de publico, turnos y lo ajeno quedan como estaban', async () => {
    reservas.config.mockResolvedValue({ datos: { publico: { tolerancia: 10, apariencia: { plantilla: 'x' } }, turnos: { grilla: 30 }, otro: 1 } })
    await origenApi.catalogo!.guardar(catalogo)
    expect(reservas.guardarConfig).toHaveBeenCalledWith({
      modulo: 'TURNOS',
      datos: { publico: { tolerancia: 10, apariencia: { plantilla: 'x' }, catalogo }, turnos: { grilla: 30 }, otro: 1 },
    })
  })

  it('si no entra en el tope de la API, no manda nada y lo dice con palabras', async () => {
    reservas.config.mockResolvedValue({ datos: { turnos: { mensajes: { a: 'x'.repeat(MAX_DATOS_CONFIG) } } } })
    await expect(origenApi.catalogo!.guardar(catalogo)).rejects.toThrow('El catálogo no entra')
    expect(reservas.guardarConfig).not.toHaveBeenCalled()
  })

  it('la foto va por la subida de imágenes del negocio', async () => {
    api.panelUploadStorefrontImage.mockResolvedValue({ url: 'https://x.supabase.co/p.webp' })
    const archivo = new Blob(['x'])
    expect(await origenApi.catalogo!.subirFoto(archivo, 'pomada.jpg')).toBe('https://x.supabase.co/p.webp')
    expect(api.panelUploadStorefrontImage).toHaveBeenCalledWith(archivo, 'pomada.jpg')
  })
})
