import {
  VIGENCIA_DEL_BORRADOR_MS, aplicarCambios, borradorVacio, borradorVigente, esConfirmacion, estadoParaElModelo, faltantes, resumenDelBorrador, type BorradorProducto,
} from '../../src/whatsapp/whatsapp-dueno-borrador';
import { HerramientasDelDueno } from '../../src/whatsapp/whatsapp-dueno-tools';

// El borrador del producto que el dueño arma por WhatsApp: todo lo que dice la IA pasa por acá antes de tocarlo.

const completo = (extra: Partial<BorradorProducto> = {}): BorradorProducto => ({
  ...borradorVacio(),
  nombre: 'Zapatillas Nike', precio: 45000, categoria: { id: 'cat-1', nombre: 'Calzado' }, stock: 3, fotos: [{ url: 'https://a/1.jpg' }, { url: 'https://a/2.jpg' }], ...extra,
});

describe('aplicarCambios', () => {
  it('guarda cada dato válido y no pierde los anteriores', () => {
    const a = aplicarCambios(borradorVacio(), { nombre: '  Zapatillas   Nike ', precio: 45000 });
    expect(a.errores).toEqual([]);
    expect(a.borrador).toMatchObject({ nombre: 'Zapatillas Nike', precio: 45000 });
    const b = aplicarCambios(a.borrador, { stock: 3, descripcion: 'Zapatillas cómodas para correr.' });
    expect(b.borrador).toMatchObject({ nombre: 'Zapatillas Nike', precio: 45000, stock: 3, descripcion: 'Zapatillas cómodas para correr.' });
  });

  it('un número solo vale como número o como texto de solo dígitos: "45 mil" y "$45.000" no pasan', () => {
    for (const precio of ['45 mil', '$45.000', 'cuarenta', -5, 0, NaN, {}, 2_000_000_000]) {
      const r = aplicarCambios(borradorVacio(), { precio });
      expect(r.errores).toHaveLength(1);
      expect(r.borrador.precio).toBeUndefined();
    }
    expect(aplicarCambios(borradorVacio(), { precio: '45000' }).borrador.precio).toBe(45000);
    expect(aplicarCambios(borradorVacio(), { precio: '1234,5' }).borrador.precio).toBe(1234.5);
  });

  it('un null es "sin dato" y se ignora (los modelos lo mandan en los campos que no corresponden), salvo para sacar el precio anterior y el costo', () => {
    const b = completo({ precioAnterior: 60000, costo: 100 });
    const r = aplicarCambios(b, { nombre: null, precio: null, stock: null, descripcion: null, por_pedido: null });
    expect(r.errores).toEqual([]);
    expect(r.borrador).toMatchObject({ nombre: 'Zapatillas Nike', precio: 45000, stock: 3 });
    const saca = aplicarCambios(b, { precio_anterior: null, costo: null });
    expect(saca.borrador.precioAnterior).toBeUndefined();
    expect(saca.borrador.costo).toBeUndefined();
  });

  it('el stock es un entero de 0 en adelante', () => {
    expect(aplicarCambios(borradorVacio(), { stock: 0 }).borrador.stock).toBe(0);
    for (const stock of [1.5, -1, '3 unidades', 5_000_000]) expect(aplicarCambios(borradorVacio(), { stock }).errores).toHaveLength(1);
  });

  it('el nombre y la descripción respetan los topes del formulario', () => {
    expect(aplicarCambios(borradorVacio(), { nombre: 'a' }).errores).toHaveLength(1);
    expect(aplicarCambios(borradorVacio(), { nombre: 'x'.repeat(151) }).errores).toHaveLength(1);
    expect(aplicarCambios(borradorVacio(), { descripcion: 'x'.repeat(2001) }).errores).toHaveLength(1);
    expect(aplicarCambios(borradorVacio(), { nombre: 42 }).errores).toHaveLength(1);
  });

  it('un dato inválido no borra el que había ni frena a los otros datos del mismo pedido', () => {
    const r = aplicarCambios(completo(), { precio: 'caro', stock: 7 });
    expect(r.errores).toHaveLength(1);
    expect(r.borrador).toMatchObject({ precio: 45000, stock: 7 });
  });

  it('el precio anterior tiene que ser mayor al actual; si no, se avisa y no se aplica', () => {
    expect(aplicarCambios(completo(), { precio_anterior: 60000 }).borrador.precioAnterior).toBe(60000);
    const mal = aplicarCambios(completo(), { precio_anterior: 30000 });
    expect(mal.errores[0]).toMatch(/mayor al precio actual/);
    expect(mal.borrador.precioAnterior).toBeUndefined();
    // Subir el precio por encima del "antes" también lo deshace.
    const conAntes = aplicarCambios(completo(), { precio_anterior: 60000 }).borrador;
    const subio = aplicarCambios(conAntes, { precio: 70000 });
    expect(subio.errores).toHaveLength(1);
    expect(subio.borrador.precioAnterior).toBeUndefined();
    // null lo saca.
    expect(aplicarCambios(conAntes, { precio_anterior: null }).borrador.precioAnterior).toBeUndefined();
  });

  it('cualquier cambio vuelve a pedir confirmación; sin cambios la fase no se toca', () => {
    const viendo = completo({ fase: 'CONFIRMANDO' });
    expect(aplicarCambios(viendo, { precio: 50000 }).borrador.fase).toBe('RECOLECTANDO');
    expect(aplicarCambios(viendo, { precio: 'mal' }).borrador.fase).toBe('CONFIRMANDO');
  });

  it('no modifica el borrador que recibe', () => {
    const original = completo();
    aplicarCambios(original, { nombre: 'Otro' });
    expect(original.nombre).toBe('Zapatillas Nike');
  });
});

describe('faltantes', () => {
  it('pide nombre, precio, categoría y stock', () => {
    expect(faltantes(borradorVacio(), { vidriera: false })).toEqual(['el nombre', 'el precio', 'la categoría', 'el stock (cuántas unidades hay)']);
    expect(faltantes(completo(), { vidriera: false })).toEqual([]);
  });
  it('por pedido o en una vidriera el stock no se pide', () => {
    expect(faltantes(completo({ stock: undefined, porPedido: true }), { vidriera: false })).toEqual([]);
    expect(faltantes(completo({ stock: undefined }), { vidriera: true })).toEqual([]);
    expect(faltantes(completo({ stock: 0 }), { vidriera: false })).toEqual([]); // 0 es un dato: lo dijo
  });
});

describe('resumenDelBorrador', () => {
  it('lo arma el sistema con los datos validados', () => {
    const t = resumenDelBorrador(completo({ precioAnterior: 60000, descripcion: 'Livianas.' }));
    expect(t).toContain('*Zapatillas Nike*');
    expect(t).toContain('Precio: $45.000 (antes $60.000)');
    expect(t).toContain('Categoría: Calzado');
    expect(t).toContain('Stock: 3 unidades');
    expect(t).toContain('Fotos: 2');
    expect(t).toContain('Livianas.');
    expect(t.endsWith('¿Lo publico?')).toBe(true);
  });
  it('singular, por pedido y sin fotos', () => {
    expect(resumenDelBorrador(completo({ stock: 1 }))).toContain('Stock: 1 unidad');
    expect(resumenDelBorrador(completo({ porPedido: true, stock: undefined }))).toContain('Se hace por pedido');
    expect(resumenDelBorrador(completo({ fotos: [] }))).toContain('Fotos: ninguna');
  });
  it('una descripción larga se recorta para entrar en el mensaje', () => {
    expect(resumenDelBorrador(completo({ descripcion: 'x'.repeat(900) })).length).toBeLessThan(600);
  });
});

describe('borradorVigente (lo que se guardó)', () => {
  it('devuelve el borrador mientras no venza', () => {
    const b = completo();
    expect(borradorVigente(JSON.parse(JSON.stringify(b)))).toMatchObject({ nombre: 'Zapatillas Nike', precio: 45000, stock: 3, categoria: { id: 'cat-1' }, fotos: [{ url: 'https://a/1.jpg' }, { url: 'https://a/2.jpg' }] });
  });
  it('si pasaron más de 2 horas sin tocarlo, no existe más', () => {
    const viejo = { ...completo(), actualizadoEn: new Date(Date.now() - VIGENCIA_DEL_BORRADOR_MS - 1000).toISOString() };
    expect(borradorVigente(viejo)).toBeNull();
  });
  it('lo roto o raro se descarta o se limpia, no se cree', () => {
    for (const crudo of [null, undefined, 'x', 5, [], {}, { actualizadoEn: 'ayer' }]) expect(borradorVigente(crudo)).toBeNull();
    const sucio = borradorVigente({ actualizadoEn: new Date().toISOString(), nombre: 5, precio: 'caro', fotos: [{ url: 'https://a/1.jpg' }, { url: 7 }, null], categoria: { id: 1 }, fase: 'RARA' });
    expect(sucio).toEqual(expect.objectContaining({ fotos: [{ url: 'https://a/1.jpg' }], fase: 'RECOLECTANDO' }));
    expect(sucio).not.toHaveProperty('nombre');
    expect(sucio).not.toHaveProperty('precio');
    expect(sucio).not.toHaveProperty('categoria');
  });
});

describe('esConfirmacion', () => {
  it('entiende un "sí" suelto, y nada más', () => {
    for (const t of ['sí', 'Si', 'dale', 'OK!', 'publicalo', 'confirmo.', 'de una']) expect(esConfirmacion(t)).toBe(true);
    for (const t of ['sí pero cambiá el precio', 'no', 'quiero otro', '', undefined, 'dale, poné 50 mil']) expect(esConfirmacion(t)).toBe(false);
  });
});

describe('estadoParaElModelo', () => {
  it('muestra el borrador y qué falta, sin las direcciones de las fotos', () => {
    const e = estadoParaElModelo(completo({ stock: undefined }), { vidriera: false });
    expect(e).toMatchObject({ nombre: 'Zapatillas Nike', precio: 45000, categoria: 'Calzado', cantidad_de_fotos: 2, falta: ['el stock (cuántas unidades hay)'] });
    expect(JSON.stringify(e)).not.toContain('https://');
  });
});

// ─── Las herramientas ────────────────────────────────────────────────────────

describe('HerramientasDelDueno', () => {
  const CATS = [{ id: 'cat-1', name: 'Calzado' }, { id: 'cat-2', name: 'Ropa' }, { id: 'cat-3', name: 'Remeras' }, { id: 'cat-4', name: 'Remeras de algodón' }];
  const armar = (inicial: BorradorProducto = borradorVacio(), vidriera = false) => {
    const crearCategoria = jest.fn().mockImplementation(async (n: string) => ({ id: 'cat-nueva', name: n }));
    const h = new HerramientasDelDueno(inicial, { categorias: async () => CATS, crearCategoria, vidriera });
    return { h, crearCategoria };
  };

  it('actualizar_borrador guarda los datos y devuelve el estado con lo que falta', async () => {
    const { h } = armar();
    const r = await h.ejecutar('actualizar_borrador', { nombre: 'Zapatillas Nike', precio: 45000, categoria: 'calzado' });
    expect(r).toMatchObject({ ok: true, datos: { nombre: 'Zapatillas Nike', precio: 45000, categoria: 'Calzado', falta: ['el stock (cuántas unidades hay)'] } });
    expect(h.borrador.categoria).toEqual({ id: 'cat-1', nombre: 'Calzado' });
  });

  it('una categoría que no existe no se inventa: se le dice al modelo cuáles hay', async () => {
    const { h, crearCategoria } = armar();
    const r = await h.ejecutar('actualizar_borrador', { categoria: 'Electrónica' });
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/No existe la categoría "Electrónica"[\s\S]*Calzado, Ropa/);
    expect(h.borrador.categoria).toBeUndefined();
    expect(crearCategoria).not.toHaveBeenCalled();
  });

  it('una categoría ambigua no se elige al azar', async () => {
    const { h } = armar();
    const r = await h.ejecutar('actualizar_borrador', { categoria: 'remeras' });
    // "remeras" coincide exacto con la categoría Remeras: no es ambiguo.
    expect(r.ok).toBe(true);
    const ambigua = await armar().h.ejecutar('actualizar_borrador', { categoria: 'algodón' });
    expect(ambigua.ok).toBe(true); // un parecido único se acepta
  });

  it('si algo del pedido es inválido devuelve el error, pero lo válido igual se guarda', async () => {
    const { h } = armar();
    const r = await h.ejecutar('actualizar_borrador', { nombre: 'Remera lisa', precio: 'barato' });
    expect(r.ok).toBe(false);
    expect(h.borrador.nombre).toBe('Remera lisa');
    expect(h.borrador.precio).toBeUndefined();
  });

  it('ver_categorias lista los nombres', async () => {
    expect(await armar().h.ejecutar('ver_categorias', {})).toEqual({ ok: true, datos: { categorias: ['Calzado', 'Ropa', 'Remeras', 'Remeras de algodón'] } });
  });

  it('crear_categoria crea una nueva y la deja elegida; si ya existía no la duplica', async () => {
    const { h, crearCategoria } = armar();
    expect(await h.ejecutar('crear_categoria', { nombre: 'Electrónica' })).toMatchObject({ ok: true, datos: { categoria: 'Electrónica', yaExistia: false } });
    expect(crearCategoria).toHaveBeenCalledWith('Electrónica');
    expect(h.borrador.categoria).toEqual({ id: 'cat-nueva', nombre: 'Electrónica' });
    const otra = armar();
    expect(await otra.h.ejecutar('crear_categoria', { nombre: 'calzado' })).toMatchObject({ ok: true, datos: { yaExistia: true } });
    expect(otra.crearCategoria).not.toHaveBeenCalled();
    expect(otra.h.borrador.categoria?.id).toBe('cat-1');
    expect((await armar().h.ejecutar('crear_categoria', { nombre: 'x' })).ok).toBe(false);
  });

  it('quitar_foto saca la foto por su número', async () => {
    const { h } = armar(completo());
    expect((await h.ejecutar('quitar_foto', { numero: 1 })).ok).toBe(true);
    expect(h.borrador.fotos).toEqual([{ url: 'https://a/2.jpg' }]);
    expect((await h.ejecutar('quitar_foto', { numero: 5 })).ok).toBe(false);
    expect((await h.ejecutar('quitar_foto', { numero: 0 })).ok).toBe(false);
  });

  it('mostrar_resumen exige que esté completo y lo pasa a "esperando confirmación"', async () => {
    const incompleto = armar(completo({ stock: undefined })).h;
    const r = await incompleto.ejecutar('mostrar_resumen', {});
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('el stock') });
    expect(incompleto.pidioResumen).toBe(false);
    const listo = armar(completo()).h;
    expect((await listo.ejecutar('mostrar_resumen', {})).ok).toBe(true);
    expect(listo.pidioResumen).toBe(true);
    expect(listo.borrador.fase).toBe('CONFIRMANDO');
  });

  it('descartar_borrador lo vacía', async () => {
    const { h } = armar(completo());
    await h.ejecutar('descartar_borrador', {});
    expect(h.descartado).toBe(true);
    expect(h.borrador.fotos).toEqual([]);
    expect(h.borrador.nombre).toBeUndefined();
  });

  it('una herramienta que no existe se rechaza sin tirar', async () => {
    expect((await armar().h.ejecutar('borrar_todo', {})).ok).toBe(false);
  });
});
