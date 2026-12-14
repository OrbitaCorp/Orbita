import { clasificarOrigen } from '../../src/wizard-analytics/origen';
import { armarOrigenes } from '../../src/wizard-analytics/wizard-analytics.service';
import { esEventoConocido } from '../../src/wizard-analytics/events';

// De dónde llega la gente a orbita.site (Superadmin → Wizard, pedido de Mateo 14/12): el reel promocionado de
// Instagram tiene que poder separarse del resto.

describe('clasificarOrigen', () => {
  it.each([
    [{ utmSource: 'instagram', utmMedium: 'paid', fbclid: true, app: 'instagram' }, 'anuncio_instagram'],
    [{ utmSource: 'ig', utmMedium: 'paid' }, 'anuncio_instagram'],
    [{ utmSource: 'fb', utmMedium: 'cpc' }, 'anuncio_facebook'],
    [{ utmMedium: 'anuncio', app: 'instagram' }, 'anuncio_instagram'], // sin utm_source: lo dice la app
    [{ utmSource: 'newsletter', utmMedium: 'paid' }, 'anuncio_otro'],
    [{ gclid: true }, 'anuncio_google'],
    [{ utmSource: 'ig', utmMedium: 'social' }, 'instagram'], // el link de la bio que arma Instagram
    [{ fbclid: true, app: 'instagram' }, 'instagram'],
    [{ fbclid: true, app: 'facebook' }, 'facebook'],
    [{ fbclid: true }, 'instagram'],
    [{ ref: 'google' }, 'google'],
    [{ ref: 'whatsapp' }, 'whatsapp'],
    [{ ref: 'otro' }, 'otro_sitio'],
    [{ utmSource: 'diario-local' }, 'otro_sitio'],
    [{ ref: 'orbita' }, 'directo'], // vino de otra página de Órbita
    [{}, 'directo'],
    [null, 'directo'],
  ])('%j → %s', (meta, esperado) => {
    expect(clasificarOrigen(meta as never)).toBe(esperado);
  });
});

describe('armarOrigenes', () => {
  it('cuenta personas por su primera visita y su avance en el alta', () => {
    const anuncio = { utmSource: 'instagram', utmMedium: 'paid' };
    const r = armarOrigenes(
      [
        { anon_id: 'a', meta: anuncio },
        { anon_id: 'b', meta: anuncio },
        { anon_id: 'c', meta: { ref: 'google' } },
        { anon_id: 'a', meta: null }, // volvió escribiendo la dirección: sigue siendo del anuncio
      ],
      [
        { anon_id: 'a', entro: true, completo: true, pago: true },
        { anon_id: 'b', entro: true, completo: false, pago: false },
        { anon_id: 'zz', entro: true, completo: true, pago: true }, // sin visita registrada: no suma
      ],
    );
    expect(r.personas).toBe(3);
    expect(r.visitas).toBe(4);
    const ig = r.filas.find((f) => f.origen === 'anuncio_instagram')!;
    expect(ig).toMatchObject({ etiqueta: 'Anuncio de Instagram', personas: 2, visitas: 2, entraron: 2, completaron: 1, salieronAPagar: 1 });
    expect(r.filas.find((f) => f.origen === 'directo')).toMatchObject({ personas: 0, visitas: 1 });
    expect(r.filas[0].origen).toBe('anuncio_instagram'); // primero el que más gente trae
  });

  it('landing_view es un evento que la ingesta acepta', () => {
    expect(esEventoConocido('landing_view')).toBe(true);
  });
});
