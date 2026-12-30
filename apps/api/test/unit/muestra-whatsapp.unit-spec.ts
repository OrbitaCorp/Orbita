import * as M from '../../src/marketing/whatsapp-ventas/muestra/muestra';
import { MUESTRAS, MUESTRAS_ANTERIORES, MUESTRA_SEGUNDO, MUESTRA_SEGUNDO_ANTERIOR, MUESTRA_VENCE, ejemploDe, esBaja, esBotonDePlantilla, esExplicativa, ofreceMuestra, pideLaMuestra, plantillaDeVariante, vaAMandarFotos } from '../../src/marketing/captacion/mensajes';

describe('La muestra con las fotos del comercio: reglas y textos', () => {
  it('las plantillas que la ofrecen se reconocen después en la charla, y sus botones no son una baja', () => {
    for (const v of [...MUESTRAS, ...MUESTRAS_ANTERIORES, MUESTRA_SEGUNDO, MUESTRA_SEGUNDO_ANTERIOR]) {
      expect(ofreceMuestra(ejemploDe(v))).toBe(true);
      expect(esExplicativa(ejemploDe(v))).toBe(true);
    }
    for (const v of [...MUESTRAS, ...MUESTRAS_ANTERIORES, MUESTRA_SEGUNDO, MUESTRA_SEGUNDO_ANTERIOR, MUESTRA_VENCE]) {
      for (const b of v.botones ?? []) {
        expect(b.length).toBeLessThanOrEqual(25);
        expect(esBaja(b)).toBe(false);
        expect(esBotonDePlantilla(b)).toBe(true);
      }
      expect(JSON.stringify(plantillaDeVariante(v))).not.toContain('undefined');
    }
  });

  it('las que la ofrecen llevan tres botones: mandar fotos, un ejemplo o una duda', () => {
    for (const v of [...MUESTRAS, ...MUESTRAS_ANTERIORES, MUESTRA_SEGUNDO, MUESTRA_SEGUNDO_ANTERIOR]) expect(v.botones).toEqual(['Les mando fotos', 'Ver un ejemplo', 'Tengo una duda']);
    for (const v of [...MUESTRAS, ...MUESTRAS_ANTERIORES, MUESTRA_SEGUNDO, MUESTRA_SEGUNDO_ANTERIOR]) {
      expect(ejemploDe(v)).toMatch(/fotos/);
      expect(ejemploDe(v).length).toBeLessThanOrEqual(1024);
    }
    expect(M.BOTONES_OFERTA.map((b) => b.titulo)).toEqual(MUESTRAS[0].botones);
  });

  it('avisar que manda las fotos con sus palabras', () => {
    for (const t of ['te mando fotos', 'Ahora les paso las fotos', 'dale, ya te envío unas fotos']) expect(vaAMandarFotos(t)).toBe(true);
    for (const t of ['no te mando fotos', 'mando a domicilio', 'tengo fotos en Instagram']) expect(vaAMandarFotos(t)).toBe(false);
  });

  it('pedir la muestra con sus palabras', () => {
    expect(pideLaMuestra('quiero la muestra')).toBe(true);
    expect(pideLaMuestra('me armás una muestra?')).toBe(true);
    expect(pideLaMuestra('tenés muestras de tela?')).toBe(false);
  });

  it('los nombres de Google Maps se acortan y el subdominio no se adivina', () => {
    expect(M.nombreLimpio('BOMBÓN Indumentaria femenina - Puerto Iguazú')).toBe('BOMBÓN Indumentaria femenina');
    expect(M.nombreLimpio('A - Z')).toBe('A - Z');
    expect(M.subdominioDeMuestra('Ropa Lucía', () => 0)).toMatch(/^muestra-ropa-?lucia-a{8}$/);
    expect(M.subdominioDeMuestra('✨', () => 0)).toBe('muestra-aaaaaaaa');
    expect(M.subdominioDeMuestra('x'.repeat(80)).length).toBeLessThanOrEqual(63);
  });

  it('vence a los 7 días, a la medianoche, y avisa el día anterior', () => {
    const vence = M.vencimientoDe(new Date('2027-01-04T15:00:00-03:00'));
    expect(vence.toISOString()).toBe(new Date('2027-01-11T23:59:59-03:00').toISOString());
    expect(M.venceManana(vence, new Date('2027-01-10T09:00:00-03:00'))).toBe(true);
    expect(M.venceManana(vence, new Date('2027-01-11T09:00:00-03:00'))).toBe(false);
  });

  it('entiende nombre y precio, y no toma un talle por precio', () => {
    expect(M.cambiosDe('25000')).toEqual({ precio: 25000 });
    expect(M.cambiosDe('Remera negra 25 mil')).toEqual({ nombre: 'Remera negra', precio: 25000 });
    expect(M.cambiosDe('Remera talle 42')).toEqual({ nombre: 'Remera talle 42' });
    expect(M.cambiosDelPie('hola, estas son las remeras que vendo')).toEqual({});
    expect(M.cambiosDelPie('Buzo canguro $ 32.000')).toEqual({ nombre: 'Buzo canguro', precio: 32000 });
  });

  it('nombres repetidos, rubros y fotos del mensaje', () => {
    expect(M.nombreLibre('Remera', ['remera', 'Remera 2'])).toBe('Remera 3');
    expect(M.rubrosDeLaMuestra('Tienda de ropa')).toContain('indumentaria');
    expect(M.rubrosDeLaMuestra(null)).toEqual(['detodo']);
    expect(M.fotosDelMensaje({ text: '[Imagen]', attachments: [{ tipo: 'image', url: 'u' }] })).toEqual([{ url: 'u' }]);
    expect(M.fotosDelMensaje({ text: 'Gorra', attachments: [{ tipo: 'image', url: 'u' }] })).toEqual([{ url: 'u', dicho: 'Gorra' }]);
  });

  it('los textos con botones entran en WhatsApp (1024) y los títulos en 20', () => {
    const o = { negocio: 'N'.repeat(60), url: `https://${'m'.repeat(63)}.orbita.site`, dias: 25 };
    const lista = M.muestraLista({ ...o, productos: Array.from({ length: 12 }, () => ({ nombre: 'Producto de prueba', precio: 0 })), vence: new Date(), precio: 'desde $10.000 por mes' });
    for (const t of [lista[lista.length - 1], M.preguntarQueLesParecio(o), M.avisarQueVence(o), M.cambiada(o.url)]) {
      expect(t.length).toBeLessThanOrEqual(1024);
      expect(t.endsWith(M.PREGUNTA)).toBe(true);
    }
    for (const b of [...M.BOTONES_LISTA, ...M.BOTONES_OFERTA]) expect(b.titulo.length).toBeLessThanOrEqual(20);
  });
});
