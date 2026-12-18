import {
  DISENOS_TIENDA,
  DISENOS_TURISMO,
  ID_DISENOS_APLICAR,
  ID_DISENOS_PAGINA,
  disenosEnElTexto,
  disenosParaTienda,
  eleccionDeDiseno,
  esPedidoDeDisenos,
  esVerMasDisenos,
  paginaDeDisenos,
} from '../../src/whatsapp/whatsapp-dueno-disenos';
import { HOME_TEMPLATES_DISPONIBLES, TURISMO_HOME_TEMPLATES } from '../../src/businesses/dto/set-home-template.dto';

const PORTADA = 'https://mitienda.orbita.site';

describe('Diseños por WhatsApp (whatsapp-dueno-disenos)', () => {
  it('el catálogo tiene todas las plantillas que acepta la API, sin repetidas', () => {
    const tienda = DISENOS_TIENDA.map((d) => d.id);
    const turismo = DISENOS_TURISMO.map((d) => d.id);
    expect(new Set(tienda).size).toBe(tienda.length);
    expect([...tienda, ...turismo].sort()).toEqual([...HOME_TEMPLATES_DISPONIBLES].sort());
    expect(turismo).toEqual([...TURISMO_HOME_TEMPLATES]);
    for (const d of [...DISENOS_TIENDA, ...DISENOS_TURISMO]) expect(d.nombre.length).toBeLessThanOrEqual(24);
  });

  it('recomienda primero las del rubro, después las de cualquier rubro', () => {
    const joyeria = disenosParaTienda(['joyeria']).map((d) => d.id);
    expect(joyeria.slice(0, 3)).toEqual(['premium', 'vera', 'sello']);
    expect(joyeria.slice(3, 6)).toEqual(['base', 'carbon', 'bloque']);
    expect(joyeria).toHaveLength(DISENOS_TIENDA.length);
    // Sin rubro: las del plan Base adelante.
    expect(disenosParaTienda([]).slice(0, 3).map((d) => d.id)).toEqual(['base', 'carbon', 'bloque']);
  });

  it('manda de a 5 con su link de vista previa y "ver más" solo si quedan', () => {
    const p1 = paginaDeDisenos({ disenos: DISENOS_TURISMO, pagina: 0, portada: PORTADA, turismo: true, conAvanzado: true });
    expect(disenosEnElTexto(p1.texto)).toEqual(DISENOS_TURISMO.slice(0, 5).map((d) => d.id));
    expect(p1.texto).toContain(`${PORTADA}/?plantilla=turismo-selva`);
    expect(p1.texto).toContain('Así se puede ver tu página si aplicás');
    expect(p1.hayMas).toBe(true);
    expect(p1.filas.at(-1)).toEqual(expect.objectContaining({ id: `${ID_DISENOS_PAGINA}1`, titulo: 'Ver más diseños' }));

    const p2 = paginaDeDisenos({ disenos: DISENOS_TURISMO, pagina: 1, portada: PORTADA, turismo: true, conAvanzado: true });
    expect(disenosEnElTexto(p2.texto)).toEqual(DISENOS_TURISMO.slice(5).map((d) => d.id));
    expect(p2.texto).toContain('6. *Aventura & Río*');
    expect(p2.hayMas).toBe(false);
    expect(p2.filas.every((f) => f.id.startsWith(ID_DISENOS_APLICAR))).toBe(true);
    expect(p2.pregunta).toContain('todos los diseños que tenemos');
    expect(p2.enTexto).not.toContain('ver más');
  });

  it('sin el paquete Avanzado marca las que no son del plan Base', () => {
    const p = paginaDeDisenos({ disenos: disenosParaTienda([]), pagina: 0, portada: PORTADA, turismo: false, conAvanzado: false });
    expect(p.texto).toMatch(/\*Base\*, para cualquier rubro:/);
    expect(p.texto).toMatch(/\*Sobrio\*, para cualquier rubro \(plan Avanzado\)/);
  });

  it('respeta los límites de las listas de WhatsApp', () => {
    for (let pagina = 0; pagina < 7; pagina++) {
      const p = paginaDeDisenos({ disenos: disenosParaTienda(['indumentaria']), pagina, portada: PORTADA, turismo: false, conAvanzado: true });
      expect(p.filas.length).toBeLessThanOrEqual(10);
      for (const f of p.filas) {
        expect(f.titulo.length).toBeLessThanOrEqual(24);
        expect(f.descripcion.length).toBeLessThanOrEqual(72);
        expect(f.id.length).toBeLessThanOrEqual(200);
      }
    }
  });

  it('reconoce el pedido de diseños y no lo confunde con la planilla de productos', () => {
    for (const t of ['ver diseños', 'Quiero ver los diseños', '¿qué plantillas tienen?', 'quiero cambiar el diseño de mi tienda', 'mandame las plantillas', 'diseños', '¿cómo queda mi tienda?']) {
      expect([t, esPedidoDeDisenos(t)]).toEqual([t, true]);
    }
    for (const t of ['mandame la plantilla del excel', 'pasame la planilla para cargar productos', 'hola', 'el diseño del producto 2 tiene otro precio $5000']) {
      expect([t, esPedidoDeDisenos(t)]).toEqual([t, false]);
    }
  });

  it('reconoce "ver más" y la elección escrita', () => {
    expect(esVerMasDisenos('Ver más')).toBe(true);
    expect(esVerMasDisenos('mostrame otros')).toBe(true);
    expect(esVerMasDisenos('no me convence ninguno')).toBe(true);
    expect(esVerMasDisenos('más tarde lo veo con mi socio')).toBe(false);

    const mostrados = DISENOS_TURISMO.slice(5).map((d) => d.id);
    expect(eleccionDeDiseno('quiero el 7', mostrados, DISENOS_TURISMO)?.id).toBe('turismo-iguazu');
    expect(eleccionDeDiseno('la 2', mostrados, DISENOS_TURISMO)?.id).toBe('turismo-iguazu');
    expect(eleccionDeDiseno('Ruinas Jesuíticas', mostrados, DISENOS_TURISMO)?.id).toBe('turismo-ruinas');
    expect(eleccionDeDiseno('la de las ruinas', mostrados, DISENOS_TURISMO)?.id).toBe('turismo-ruinas');
    expect(eleccionDeDiseno('me gusta Selva Editorial', mostrados, DISENOS_TURISMO)?.id).toBe('turismo-selva');
    // "Selva" sola es ambigua (Selva Editorial y Selva & Fauna): no se elige ninguna.
    expect(eleccionDeDiseno('me gusta la selva', mostrados, DISENOS_TURISMO)).toBeNull();
    expect(eleccionDeDiseno('Ruta y Combi', mostrados, DISENOS_TURISMO)?.id).toBe('turismo-ruta');

    const tienda = disenosParaTienda([]);
    const deTienda = tienda.slice(0, 5).map((d) => d.id);
    expect(eleccionDeDiseno('Carbón', deTienda, tienda)?.id).toBe('carbon');
    // Palabras comunes sueltas en una frase no son una elección.
    expect(eleccionDeDiseno('no tengo base de clientes todavía', deTienda, tienda)).toBeNull();
    expect(eleccionDeDiseno('horno', deTienda, tienda)).toBeNull();
    expect(eleccionDeDiseno('gracias', deTienda, tienda)).toBeNull();
  });
});
