import { esPedidoDelLink, mensajeDelLink } from './whatsapp-dueno-link';
import { linksDeLaTienda } from '../common/utils/links-de-la-tienda';
import { linksParaElPrompt } from '../orbi/whatsapp/orbi-para-el-dueno.service';

describe('esPedidoDelLink', () => {
  it.each([
    'Me pasas el link del catálogo', // el mensaje real del 18/12
    'me pasás el link de mi tienda?',
    'pasame el link de la tienda',
    'cual es el link de mi pagina',
    '¿Me mandás la URL del catálogo?',
    'necesito el enlace de mi tienda para compartirlo',
    'cuál es la dirección web de mi tienda',
    'link del catalogo',
    'Mandame el link de la tienda así lo pongo en Instagram',
  ])('"%s" pide el link de la tienda', (t) => expect(esPedidoDelLink(t)).toBe(true));

  it.each([
    'mandame el link de pago de Mercado Pago de la tienda',
    'pasame el link del panel de la tienda',
    'quiero cambiar el link de mi tienda',
    'el link del dominio de la tienda',
    'mandame la plantilla',
    'pasame el link del instagram de la tienda',
    'pasame el link para que opinen de la tienda',
    'cuánto vendí hoy en la tienda',
    'cambiale el precio a la remera',
    'link',
    `pasame el link de la tienda ${'x'.repeat(200)}`,
  ])('"%s" no', (t) => expect(esPedidoDelLink(t)).toBe(false));
});

describe('linksDeLaTienda', () => {
  it('sin dominio propio, el subdominio de orbita.site', () => {
    expect(linksDeLaTienda({ subdomain: 'rama' })).toEqual({ portada: 'https://rama.orbita.site', catalogo: 'https://rama.orbita.site/catalogo' });
  });
  it('con dominio propio activo, ese', () => {
    expect(linksDeLaTienda({ subdomain: 'rama', customDomains: [{ domain: 'RamaIndumentaria.com.ar' }] })).toEqual({
      portada: 'https://ramaindumentaria.com.ar',
      catalogo: 'https://ramaindumentaria.com.ar/catalogo',
    });
  });
  it('un dominio guardado con protocolo o barra no rompe el link', () => {
    expect(linksDeLaTienda({ subdomain: 'rama', customDomains: [{ domain: 'https://rama.com/' }] }).catalogo).toBe('https://rama.com/catalogo');
  });
});

describe('mensajeDelLink', () => {
  const links = linksDeLaTienda({ subdomain: 'rama' });
  it('una tienda publicada: el catálogo primero y la portada', () => {
    const m = mensajeDelLink({ links, esTurismo: false, publicada: true, pausada: false });
    expect(m).toContain('https://rama.orbita.site/catalogo');
    expect(m).toContain('https://rama.orbita.site');
    expect(m.indexOf('/catalogo')).toBeLessThan(m.indexOf('portada'));
    expect(m).not.toContain('Ojo');
    expect(m).not.toContain('Ir a la tienda');
  });
  it('sin publicar o pausada, lo avisa', () => {
    expect(mensajeDelLink({ links, esTurismo: false, publicada: false, pausada: false })).toContain('Publicar tienda');
    expect(mensajeDelLink({ links, esTurismo: false, publicada: true, pausada: true })).toContain('pausada');
  });
  it('Turismo: la página, sin catálogo', () => {
    const m = mensajeDelLink({ links, esTurismo: true, publicada: true, pausada: false });
    expect(m).toContain('https://rama.orbita.site');
    expect(m).not.toContain('/catalogo');
  });
});

describe('linksParaElPrompt', () => {
  it('le da a Orbi las dos direcciones reales', () => {
    const l = linksParaElPrompt(linksDeLaTienda({ subdomain: 'rama', customDomains: [{ domain: 'rama.com' }] }));
    expect(l).toContain('https://rama.com/catalogo');
    expect(l).toContain('https://rama.com');
    expect(l).not.toContain('orbita.site');
  });
});
