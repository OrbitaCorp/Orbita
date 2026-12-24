import { PANTALLAS_CON_LINK, corregirLinksDelPanel, linksDelPanelParaElPrompt } from '../../src/orbi/whatsapp/links-del-panel';
import { SECCIONES_DEL_PANEL, VISTAS_DE_CONFIGURACION } from '../../src/orbi/navegacion/secciones';
import { disenoAplicado } from '../../src/whatsapp/whatsapp-dueno-disenos';

describe('los links directos del panel que manda Orbi por WhatsApp', () => {
  it('todas las pantallas de la lista existen', () => {
    for (const ruta of [...Object.keys(PANTALLAS_CON_LINK.tienda), ...Object.keys(PANTALLAS_CON_LINK.turismo)]) {
      const [seccion, vista] = ruta.split('?vista=');
      expect(SECCIONES_DEL_PANEL).toContain(seccion);
      if (vista) expect(VISTAS_DE_CONFIGURACION).toContain(vista);
    }
    expect(linksDelPanelParaElPrompt('rama', false)).toContain('https://rama.orbita.site/admin/ventas/');
  });

  it('completa las rutas sueltas y corrige la tienda y las que no existen', () => {
    const c = (t: string) => corregirLinksDelPanel(t, 'rama');
    expect(c('Entrá a /admin/ventas/pedidos.')).toBe('Entrá a https://rama.orbita.site/admin/ventas/pedidos.');
    expect(c('https://www.orbita.site/admin/ventas/configuracion?vista=envios')).toBe('https://rama.orbita.site/admin/ventas/configuracion?vista=envios');
    expect(c('https://rama.orbita.site/admin/ventas/configuracion?vista=apariencia')).toBe('https://rama.orbita.site/admin/ventas/configuracion?vista=apariencia');
    expect(c('https://rama.orbita.site/admin/ventas/contabilidad')).toBe('https://rama.orbita.site/panel');
    expect(c('https://rama.orbita.site/admin/ventas/configuracion?vista=magia')).toBe('https://rama.orbita.site/panel');
    expect(c('Tu tienda: https://rama.orbita.site/catalogo')).toBe('Tu tienda: https://rama.orbita.site/catalogo');
  });

  it('al aplicar un diseño ofrece personalizarlo con el link de Apariencia', () => {
    const t = disenoAplicado({ nombre: 'Mosaico', portada: 'https://rama.orbita.site', turismo: false, apariencia: 'https://rama.orbita.site/admin/ventas/configuracion?vista=apariencia' });
    expect(t).toContain('algo más personalizado');
    expect(t).toContain('?vista=apariencia');
  });
});
