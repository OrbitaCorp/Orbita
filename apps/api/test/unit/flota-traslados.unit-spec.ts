import { BusinessesService } from '../../src/businesses/businesses.service';

// La flota cargada por Orbi queda en el mismo lugar y con los mismos campos que la que se carga en el panel (Vehículos).
function armar(secciones: Record<string, Record<string, string>>, industry = 'turismo') {
  const prisma: any = {
    business: { findUnique: jest.fn().mockResolvedValue({ industry }) },
    storefrontConfig: {
      findUnique: jest.fn().mockResolvedValue({ homeTemplateData: { titulo: 'Hola', secciones } }),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const service = Object.create(BusinessesService.prototype) as BusinessesService;
  (service as any).prisma = prisma;
  return { service, guardado: () => prisma.storefrontConfig.update.mock.calls[0]?.[0].data.homeTemplateData };
}
const SPIN = { id: 'v1', nombre: 'Chevrolet Spin', foto: 'https://f/1.jpg', foto2: '', pasajeros: '6', valijas: '4', aire: 'true', detalle: '' };
const TRAFIC = { ...SPIN, id: 'v2', nombre: 'Renault Trafic' };

describe('flota de Traslados desde Orbi', () => {
  it('agrega con lo que se dijo y sin tocar el resto de la página', async () => {
    const t = armar({ turismoVehiculo_0: SPIN, turismoSobreMi: { texto: 'Mi historia' } });
    await expect(t.service.gestionarTurismoVehiculos('b1', { accion: 'agregar', nombre: ' Toyota Etios ', pasajeros: 4 })).resolves.toEqual({ total: 2, vehiculos: ['Chevrolet Spin', 'Toyota Etios'] });
    const g = t.guardado();
    expect(g.titulo).toBe('Hola');
    expect(g.secciones.turismoSobreMi).toEqual({ texto: 'Mi historia' });
    expect(g.secciones.turismoVehiculo_0).toEqual(SPIN);
    expect(g.secciones.turismoVehiculo_1).toMatchObject({ nombre: 'Toyota Etios', pasajeros: '4', valijas: '', aire: 'false', foto: '' });
  });

  it('actualiza solo lo que cambia, sin importar mayúsculas ni tildes', async () => {
    const t = armar({ turismoVehiculo_0: SPIN });
    await t.service.gestionarTurismoVehiculos('b1', { accion: 'actualizar', nombre: 'chevrolet SPIN', nombreNuevo: 'Chevrolet Spin blanca', valijas: 3 });
    expect(t.guardado().secciones.turismoVehiculo_0).toEqual({ ...SPIN, nombre: 'Chevrolet Spin blanca', valijas: '3' });
  });

  it('al sacar uno no queda un hueco', async () => {
    const t = armar({ turismoVehiculo_0: SPIN, turismoVehiculo_1: TRAFIC });
    await t.service.gestionarTurismoVehiculos('b1', { accion: 'eliminar', nombre: 'Chevrolet Spin' });
    expect(t.guardado().secciones).toEqual({ turismoVehiculo_0: TRAFIC });
  });

  it('no pisa uno que se llama igual, no pasa de doce, y es solo de Traslados', async () => {
    const igual = armar({ turismoVehiculo_0: SPIN });
    await expect(igual.service.gestionarTurismoVehiculos('b1', { accion: 'agregar', nombre: 'Chevrolet Spin' })).rejects.toThrow('distinga');
    const llena = armar(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`turismoVehiculo_${i}`, { ...SPIN, nombre: `Auto ${i}` }])));
    await expect(llena.service.gestionarTurismoVehiculos('b1', { accion: 'agregar', nombre: 'Otro' })).rejects.toThrow('hasta 12');
    await expect(armar({}, 'tienda').service.gestionarTurismoVehiculos('b1', { accion: 'agregar', nombre: 'Otro' })).rejects.toThrow('Traslados');
    for (const t of [igual, llena]) expect(t.guardado()).toBeUndefined();
  });
});
