import { dondeEs, linkGoogleCalendar, linkMapa } from './donde-turnos';

describe('dónde es un turno', () => {
  const local = { operatesPhysical: true, direccion: ' Av. Victoria Aguirre 100 ' };

  it('en el local, con su dirección; sin dirección cargada no se inventa', () => {
    expect(dondeEs(local)).toEqual({ tipo: 'local', direccion: 'Av. Victoria Aguirre 100' });
    expect(dondeEs({ ...local, direccion: '  ' })).toBeNull();
    expect(dondeEs({ ...local, direccion: null })).toBeNull();
  });

  it('a domicilio si lo pidió quien reservó, aunque también atienda en un local', () => {
    expect(dondeEs(local, 'A domicilio: Córdoba 200 · timbre 3')).toEqual({ tipo: 'domicilio' });
    expect(dondeEs(local, 'llego 5 minutos tarde')).toMatchObject({ tipo: 'local' });
  });

  it('quien no atiende en un local nunca muestra su dirección', () => {
    expect(dondeEs({ operatesPhysical: false, direccion: 'Mi casa 123' })).toBeNull();
    expect(dondeEs({ operatesPhysical: false, direccion: 'Mi casa 123' }, 'A domicilio: Córdoba 200')).toEqual({ tipo: 'domicilio' });
  });

  it('los links: el mapa y el calendario, con la hora en UTC', () => {
    expect(linkMapa('Av. San Martín 5 & Brasil')).toBe('https://www.google.com/maps/search/?api=1&query=Av.%20San%20Mart%C3%ADn%205%20%26%20Brasil');
    const u = new URL(linkGoogleCalendar({ titulo: 'Corte en Uno', inicio: new Date('2027-01-05T13:00:00Z'), fin: new Date('2027-01-05T13:30:00Z'), lugar: 'Calle 1' }));
    expect(u.searchParams.get('dates')).toBe('20270105T130000Z/20270105T133000Z');
    expect(u.searchParams.get('location')).toBe('Calle 1');
    expect(u.searchParams.has('details')).toBe(false);
  });
});
