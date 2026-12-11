import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  panelGetBusiness: vi.fn(), panelGetBusinessConfig: vi.fn(), panelGetAppearance: vi.fn(), panelListBranches: vi.fn(),
  panelUpdateAppearance: vi.fn(), panelUpdateBranch: vi.fn(), panelUpdateBusinessConfig: vi.fn(), panelUploadStorefrontImage: vi.fn(), updateBusiness: vi.fn(),
}))
vi.mock('@/lib/api', () => api)
const reservas = vi.hoisted(() => ({ config: vi.fn(), guardarConfig: vi.fn() }))
vi.mock('@/lib/reservasApi/cliente', () => ({ panel: reservas }))

import { aparienciaApi, negocioApi, plantillaDeDatos, type DatosNegocio } from '../negocioApi'

const datos: DatosNegocio = { nombre: 'Barbería Sur', descripcion: 'Cortes', direccion: 'Mitre 10', whatsapp: '3764000000', email: 'hola@sur.invalid', instagram: 'sur', logo: null, subdominio: 'sur' }

beforeEach(() => { vi.clearAllMocks() })

describe('datos del negocio real', () => {
  it('lee de donde los lee el sitio: la apariencia de la tienda, su contacto y la sucursal principal', async () => {
    api.panelGetBusiness.mockResolvedValue({ name: 'Viejo', description: null, subdomain: 'sur' })
    api.panelGetBusinessConfig.mockResolvedValue({ whatsapp: '3764', email: null, instagram: '@sur' })
    api.panelGetAppearance.mockResolvedValue({ storeName: 'Barbería Sur', tagline: '', logoUrl: null })
    api.panelListBranches.mockResolvedValue([{ id: 'b2', address: 'Otra', isDefault: false }, { id: 'b1', address: 'Mitre 10', isDefault: true }])
    expect(await negocioApi.leer()).toEqual({ nombre: 'Barbería Sur', descripcion: '', direccion: 'Mitre 10', whatsapp: '3764', email: '', instagram: 'sur', logo: null, subdominio: 'sur' })
  })

  it('guarda solo lo que cambió', async () => {
    api.panelListBranches.mockResolvedValue([{ id: 'b1', address: 'Mitre 10', isDefault: true }])
    await negocioApi.guardar(datos, { ...datos, whatsapp: '3764111111' })
    expect(api.panelUpdateBusinessConfig).toHaveBeenCalledWith({ whatsapp: '3764111111', email: 'hola@sur.invalid', instagram: 'sur' })
    expect(api.updateBusiness).not.toHaveBeenCalled()
    expect(api.panelUpdateAppearance).not.toHaveBeenCalled()
    expect(api.panelUpdateBranch).not.toHaveBeenCalled()

    await negocioApi.guardar(datos, { ...datos, direccion: 'Mitre 20 ', nombre: 'Sur' })
    expect(api.panelUpdateBranch).toHaveBeenCalledWith('b1', { address: 'Mitre 20' })
    expect(api.updateBusiness).toHaveBeenCalledWith({ name: 'Sur', description: 'Cortes' })
    expect(api.panelUpdateAppearance).toHaveBeenCalledWith({ storeName: 'Sur', tagline: 'Cortes' })
  })
})

describe('apariencia real', () => {
  it('lee la plantilla de datos.publico y descarta lo que no tiene forma', () => {
    expect(plantillaDeDatos({ apariencia: { plantilla: 'noche', color: '#112233', tipo: 'serif', radio: 8, foto: 'https://x.invalid/a.jpg' }, simple: 'tarjeta' }))
      .toEqual({ plantilla: { plantilla: 'noche', color: '#112233', tipo: 'serif', radio: 8, foto: 'https://x.invalid/a.jpg' }, simple: 'tarjeta' })
    expect(plantillaDeDatos({ apariencia: { color: '#000' }, simple: 'cualquiera' })).toEqual({ plantilla: null, simple: null })
    expect(plantillaDeDatos(null)).toEqual({ plantilla: null, simple: null })
  })

  it('guarda en datos.publico sin pisar el resto', async () => {
    reservas.config.mockResolvedValue({ datos: { publico: { tolerancia: 10 }, turnos: { grilla: 15 }, otro: 1 } })
    await aparienciaApi.guardar({ plantilla: { plantilla: 'noche', color: '#112233', tipo: 'serif', radio: 8, foto: '' }, simple: 'tarjeta' })
    const enviado = reservas.guardarConfig.mock.calls[0][0]
    expect(enviado.datos).toMatchObject({ otro: 1, turnos: { grilla: 15 }, publico: { tolerancia: 10, simple: 'tarjeta', apariencia: { plantilla: 'noche' } } })
  })
})
