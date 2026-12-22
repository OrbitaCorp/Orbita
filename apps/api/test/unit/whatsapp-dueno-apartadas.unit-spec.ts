import {
  avisoDeApartadas, borradorDelSiguiente, datosDelSiguiente, diceQueSonDelMismo, juntarApartadas, nombreEnLaLeyenda, otroProductoEnLaLeyenda, repartirFotos, separarFotos,
} from '../../src/whatsapp/whatsapp-dueno-apartadas';
import { borradorVacio, borradorVigente, type BorradorProducto } from '../../src/whatsapp/whatsapp-dueno-borrador';

// Fotos de otro producto mientras hay uno a medio cargar. El caso real: Te Falta Calle, 22/12/2026.

const gris = (extra: Partial<BorradorProducto> = {}): BorradorProducto => ({ ...borradorVacio(), nombre: 'Musculosa over gris', precio: 40000, fotos: [{ url: 'g1' }, { url: 'g2' }, { url: 'g3' }], ...extra });
const m = (id: string, texto = '', fotos = [`f-${id}`]) => ({ id, texto, fotos });

describe('el nombre que trae la leyenda', () => {
  it.each([
    ['Portada: musculosa over crudo', 'Musculosa over crudo'],
    ['Portada: nombre remera Myd negro', 'Remera Myd negro'],
    ['Musculosa over negro', 'Musculosa over negro'],
    ['Remera Zylo blanca talle M precio y costo como las anteriores', 'Remera Zylo blanca'],
    ['Pantalon sastrero Rdv precio 65mil', 'Pantalon sastrero Rdv'],
    ['Remera de algodon blanca', 'Remera de algodon blanca'],
    ['Cargador Samsung', 'Cargador Samsung'],
  ])('%s', (leyenda, nombre) => expect(nombreEnLaLeyenda(leyenda)).toBe(nombre));

  it.each(['', 'Portada', 'la roja', 'negra', 'negro y gris', 'vista de atrás', 'detalle de la espalda', 'así queda puesta', 'tabla de talles', 'algodón peinado', 'talle M', '45 mil', 'te mando esta foto', 'cargala con descuento', 'color negro'])(
    '"%s" no es el nombre de un producto', (t) => expect(nombreEnLaLeyenda(t)).toBeUndefined());
});

describe('¿es de otro producto?', () => {
  it('sí: dice algo distinto y no dice algo del actual', () => {
    expect(otroProductoEnLaLeyenda(gris(), 'Musculosa over negro')).toBe('Musculosa over negro');
    expect(otroProductoEnLaLeyenda(gris(), 'Pantalon sastrero Rdv precio 65mil')).toBe('Pantalon sastrero Rdv');
  });
  it('no: es el mismo, más corto, más largo o mal escrito', () => {
    for (const t of ['Musculosa over gris', 'musculosas over grises', 'musculosa over', 'Musculosa over gris oversize', 'musculsa over gris']) expect(otroProductoEnLaLeyenda(gris(), t)).toBeUndefined();
  });
  it('no: es un color del producto, que ya se carga por color', () => {
    const b = gris({ opciones: [{ nombre: 'Color', valores: ['Gris'] }], variantes: [{ valores: ['Gris'] }] });
    expect(otroProductoEnLaLeyenda(b, 'Musculosa over negro')).toBeUndefined();
    expect(otroProductoEnLaLeyenda(b, 'Remera Cody negro')).toBe('Remera Cody negro');
  });
  it('no: el nombre lo había propuesto Orbi con la foto y el dueño está diciendo el de verdad', () => {
    const b = gris({ nombre: 'Remera Oversize Blanca con Estampa', nombrePropuesto: true, precio: undefined });
    expect(otroProductoEnLaLeyenda(b, 'Remera Cody crudo')).toBeUndefined();
    expect(otroProductoEnLaLeyenda({ ...b, precio: 45000 }, 'Remera Cody crudo')).toBe('Remera Cody crudo');
  });
  it('no: todavía no hay un producto con nombre', () => expect(otroProductoEnLaLeyenda(borradorVacio(), 'Musculosa over negro')).toBeUndefined());
});

describe('repartir las fotos', () => {
  it('el caso real: las tres van aparte, también la que dice "Portada" (que queda primera) y la que no dice nada', () => {
    const r = repartirFotos(gris(), [m('1', 'Musculosa over negro'), m('2', 'Portada'), m('3')], { completo: false });
    expect(r.borrador.fotos).toHaveLength(3);
    expect(r.nuevas).toEqual([{ nombre: 'Musculosa over negro', fotos: 3 }]);
    expect([...r.apartados]).toEqual(['1', '2', '3']);
    expect(borradorDelSiguiente(r.borrador.siguientes!).fotos.map((f) => f.url)).toEqual(['f-2', 'f-1', 'f-3']);
  });
  it('un álbum con las dos cosas: cada foto a su producto', () => {
    const r = repartirFotos(gris(), [m('1', 'musculosa over gris'), m('2'), m('3', 'Musculosa over negro'), m('4')], { completo: false });
    expect([...r.apartados]).toEqual(['3', '4']);
  });
  it('dos productos nuevos distintos esperan por separado', () => {
    const r = repartirFotos(gris(), [m('1', 'Musculosa over negro'), m('2', 'Musculosa over crudo')], { completo: false });
    expect(r.borrador.siguientes!.map((p) => p.nombre)).toEqual(['Musculosa over negro', 'Musculosa over crudo']);
  });
  it('lo escrito después es del actual si le falta algo, y del otro si ya estaba completo', () => {
    const suelto = [m('t', '45 mil, tengo 2', [])];
    expect(repartirFotos(gris(), [m('1', 'Musculosa over negro')], { completo: false, suelto }).apartados.has('t')).toBe(false);
    const r = repartirFotos(gris(), [m('1', 'Musculosa over negro')], { completo: true, suelto });
    expect(r.apartados.has('t')).toBe(true);
    expect(datosDelSiguiente(r.borrador.siguientes![0])).toContain('45 mil');
  });
  it('el resto del álbum que llega enseguida sin texto va con las apartadas; pasado un rato, con el actual', () => {
    const { borrador } = repartirFotos(gris(), [m('1', 'Musculosa over negro')], { completo: false });
    expect(repartirFotos(borrador, [m('2')], { completo: false }).apartados.has('2')).toBe(true);
    expect(repartirFotos(borrador, [m('2')], { completo: false, ahora: new Date(Date.now() + 5 * 60_000) }).apartados.size).toBe(0);
  });
  it('sin nombre de otro producto no toca nada', () => {
    const b = gris();
    expect(repartirFotos(b, [m('1', 'detalle de la espalda'), m('2')], { completo: false }).borrador).toBe(b);
  });
  it('sobrevive a guardarse y leerse', () => {
    const { borrador } = repartirFotos(gris({ nombrePropuesto: true }), [m('1', 'Musculosa over negro')], { completo: false });
    expect(borradorVigente(JSON.parse(JSON.stringify(borrador)))).toEqual(borrador);
  });
});

describe('juntar y separar', () => {
  it('"Son del mismo" las devuelve; un botón viejo no junta las de otro', () => {
    const { borrador } = repartirFotos(gris(), [m('1', 'Musculosa over negro'), m('2')], { completo: false });
    const r = juntarApartadas(borrador, Date.parse(borrador.siguientes![0].cuando));
    expect(r.fotos).toBe(2);
    expect(r.borrador.fotos).toHaveLength(5);
    expect(r.borrador.siguientes).toBeUndefined();
    expect(juntarApartadas(borrador, 123).fotos).toBe(0);
    expect(juntarApartadas(gris()).fotos).toBe(0);
  });
  it('lo entiende escrito, sin confundirlo con "mismo precio"', () => {
    for (const t of ['son del mismo', 'No, son del mismo producto', 'Son todas del mismo.']) expect(diceQueSonDelMismo(t)).toBe(true);
    for (const t of ['mismo precio y costo que las anteriores', 'son del mismo precio']) expect(diceQueSonDelMismo(t)).toBe(false);
  });
  it('separar por número, con sus errores', () => {
    const r = separarFotos(gris(), [2, 3], 'Musculosa over negro');
    expect(r.borrador.fotos.map((f) => f.url)).toEqual(['g1']);
    expect(r.borrador.siguientes![0]).toMatchObject({ nombre: 'Musculosa over negro', fotos: [{ url: 'g2' }, { url: 'g3' }] });
    // El borrador había quedado con el nombre del otro: se corrige en el mismo paso.
    expect(separarFotos(gris({ nombre: 'Musculosa over negro' }), [3], 'Musculosa over negro', 'Musculosa over gris').borrador).toMatchObject({ nombre: 'Musculosa over gris', siguientes: [{ nombre: 'Musculosa over negro' }] });
    expect(separarFotos(gris(), [9], 'Otra cosa').error).toBeDefined();
    expect(separarFotos(gris(), [1], 'musculosa over gris').error).toBeDefined();
    expect(separarFotos(gris(), [1], '').error).toBeDefined();
  });
});

it('el aviso, en singular y en plural', () => {
  expect(avisoDeApartadas('A', [{ nombre: 'B', fotos: 1 }])).toBe('Esa foto parece de otro producto (*B*), así que la guardé aparte. Primero terminamos *A* y después seguimos con ese.');
  expect(avisoDeApartadas('A', [{ nombre: 'B', fotos: 2 }, { nombre: 'C', fotos: 1 }])).toContain('Esas 3 fotos parecen de otros productos (*B*, *C*), así que las guardé aparte.');
});
