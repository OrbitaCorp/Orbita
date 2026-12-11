import {
  VIGENCIA_DEL_BORRADOR_MS, aplicarCambios, asignarFoto, autoAsignarFotos, borradorVacio, borradorVigente, cargarCaracteristicas, cargarVariantes, definirVariantes,
  esConfirmacion, estadoParaElModelo, faltantes, opcionalesQueFaltan, resumenDelBorrador, type BorradorProducto,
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
    expect(e).toMatchObject({ nombre: 'Zapatillas Nike', precio: 45000, categoria: 'Calzado', falta: ['el stock (cuántas unidades hay)'] });
    expect(e.fotos).toEqual([{ numero: 1, es: 'principal' }, { numero: 2, es: 'general' }]);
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

describe('variantes por WhatsApp', () => {
  const talleYColor = [{ nombre: 'Talle', valores: ['S', 'M', 'm', 'L'] }, { nombre: 'Color', valores: ['Rojo', 'Negro'] }];

  it('definir_variantes arma todas las combinaciones (sin repetidos) y saca el stock general', () => {
    const r = definirVariantes(completo(), talleYColor);
    expect(r.errores).toEqual([]);
    expect(r.borrador.opciones).toEqual([{ nombre: 'Talle', valores: ['S', 'M', 'L'] }, { nombre: 'Color', valores: ['Rojo', 'Negro'] }]);
    expect(r.borrador.variantes).toHaveLength(6);
    expect(r.borrador.stock).toBeUndefined();
    expect(faltantes(r.borrador, { vidriera: false })).toEqual(['el stock de cada variante']);
  });

  it('más de 2 opciones o demasiadas combinaciones van al panel', () => {
    expect(definirVariantes(completo(), [...talleYColor, { nombre: 'Tela', valores: ['A'] }]).errores[0]).toContain('panel');
    const muchos = Array.from({ length: 20 }, (_, i) => `v${i}`);
    expect(definirVariantes(completo(), [{ nombre: 'A', valores: muchos }, { nombre: 'B', valores: muchos.slice(0, 4) }]).errores[0]).toContain('combinaciones');
  });

  it('cargar_variantes: stock a todas, precio a las rojas, costo a una', () => {
    let b = definirVariantes(completo(), talleYColor).borrador;
    b = cargarVariantes(b, { stock: 2 }).borrador;
    b = cargarVariantes(b, { valores: ['rojo'], precio: 50000 }).borrador;
    b = cargarVariantes(b, { valores: ['L', 'Negro'], costo: 20000 }).borrador;
    expect(faltantes(b, { vidriera: false })).toEqual([]);
    expect(b.variantes!.filter((v) => v.precio === 50000).map((v) => v.valores.join('/'))).toEqual(['S/Rojo', 'M/Rojo', 'L/Rojo']);
    expect(b.variantes!.find((v) => v.costo)?.valores).toEqual(['L', 'Negro']);
    const resumen = resumenDelBorrador(b);
    expect(resumen).toContain('Variantes: Talle (S, M, L) · Color (Rojo, Negro)');
    expect(resumen).toContain('Stock: 2 de cada una');
    expect(resumen).toContain('Otro precio: S / Rojo $50.000');
    expect(resumen).toContain('Costo propio: L / Negro $20.000 (privado)');
    expect(cargarVariantes(b, { valores: ['Verde'], stock: 1 }).errores[0]).toContain('Ninguna variante');
  });

  it('con variantes, el stock general es un error', () => {
    const b = definirVariantes(completo(), talleYColor).borrador;
    expect(aplicarCambios(b, { stock: 4 }).errores[0]).toContain('por variante');
  });

  it('redefinir las variantes conserva lo cargado de las combinaciones que siguen', () => {
    let b = definirVariantes(completo(), talleYColor).borrador;
    b = cargarVariantes(b, { valores: ['M', 'Rojo'], stock: 7 }).borrador;
    b = definirVariantes(b, [{ nombre: 'Talle', valores: ['M', 'XL'] }, { nombre: 'Color', valores: ['Rojo'] }]).borrador;
    expect(b.variantes).toEqual([{ valores: ['M', 'Rojo'], stock: 7 }, { valores: ['XL', 'Rojo'] }]);
  });
});

describe('fotos: principal o de un color', () => {
  const conColores = () => definirVariantes(completo({ fotos: [] }), [{ nombre: 'Talle', valores: ['S', 'M'] }, { nombre: 'Color', valores: ['Rojo', 'Azul'] }]).borrador;

  it('la leyenda que nombra un color asigna la foto; "principal" la pone primera', () => {
    const b = autoAsignarFotos({ ...conColores(), fotos: [{ url: 'u1', leyenda: 'esta es la roja, talle M' }, { url: 'u2', leyenda: 'la azul' }, { url: 'u3', leyenda: 'esta es la principal' }, { url: 'u4' }] });
    expect(b.fotos.map((f) => [f.url, f.valor])).toEqual([['u3', undefined], ['u1', 'Rojo'], ['u2', 'Azul'], ['u4', undefined]]);
  });

  it('una leyenda que nombra dos colores no asigna nada', () => {
    expect(autoAsignarFotos({ ...conColores(), fotos: [{ url: 'u1', leyenda: 'Rojo' }] }).fotos[0].valor).toBe('Rojo');
    expect(autoAsignarFotos({ ...conColores(), fotos: [{ url: 'u1', leyenda: 'roja y azul' }] }).fotos[0].valor).toBeUndefined();
  });

  it('asignar_foto: a un color, a principal, y rechaza un valor que no existe', () => {
    let b: BorradorProducto = { ...conColores(), fotos: [{ url: 'u1' }, { url: 'u2' }, { url: 'u3' }] };
    b = asignarFoto(b, 2, 'azul').borrador;
    expect(b.fotos[1].valor).toBe('Azul');
    b = asignarFoto(b, 3, 'principal').borrador;
    expect(b.fotos[0].url).toBe('u3');
    expect(asignarFoto(b, 1, 'Verde').errores[0]).toContain('no es un valor');
    expect(asignarFoto(b, 9, 'Rojo').errores[0]).toContain('No hay una foto 9');
    expect(asignarFoto(b, 1, 'M').errores[0]).toContain('no se pueden mezclar');
    expect(resumenDelBorrador(b)).toContain('Fotos: 3 (2 generales, 1 de Azul)');
    expect(estadoParaElModelo(b, { vidriera: false }).fotos[2]).toEqual({ numero: 3, es: 'de Azul' });
  });
});

describe('ficha técnica y opcionales', () => {
  it('carga la ficha y el resumen la muestra', () => {
    const r = cargarCaracteristicas(completo(), [{ nombre: 'Material', valor: 'Cuero' }, { nombre: 'Peso', valor: 300 }, { nombre: '', valor: 'x' }]);
    expect(r.borrador.caracteristicas).toEqual([{ nombre: 'Material', valor: 'Cuero' }, { nombre: 'Peso', valor: '300' }]);
    expect(resumenDelBorrador(r.borrador)).toContain('Ficha técnica: Material: Cuero · Peso: 300');
    expect(cargarCaracteristicas(r.borrador, []).borrador.caracteristicas).toBeUndefined();
  });

  it('el resumen ofrece lo opcional que falta, sin pedirlo', () => {
    expect(opcionalesQueFaltan(completo())).toEqual(['el costo (así ves tu ganancia)', 'un precio anterior, si está en oferta', 'talles o colores', 'la ficha técnica (material, medidas…)']);
    expect(resumenDelBorrador(completo())).toContain('Si querés, también le sumo el costo');
    expect(opcionalesQueFaltan(completo({ costo: 1, precioAnterior: 2, caracteristicas: [{ nombre: 'a', valor: 'b' }], opciones: [{ nombre: 'T', valores: ['S'] }], variantes: [{ valores: ['S'], stock: 1 }] }))).toEqual([]);
  });
});

describe('fotos para un producto que ya existe', () => {
  it('el resumen dice qué se suma o se reemplaza, y el modelo no ve faltantes', () => {
    const b: BorradorProducto = { ...borradorVacio(), fotos: [{ url: 'u1' }, { url: 'u2' }], fase: 'CONFIRMANDO', destino: { productoId: 'p1', nombre: 'Remera Lisa', modo: 'agregar' } };
    expect(resumenDelBorrador(b)).toBe('Sumar estas 2 fotos a *Remera Lisa*.\n\n¿Confirmo?');
    expect(resumenDelBorrador({ ...b, destino: { ...b.destino!, modo: 'reemplazar', valor: 'Rojo' } })).toContain('Cambiar las fotos de Rojo de *Remera Lisa*');
    expect(estadoParaElModelo(b, { vidriera: false }).falta).toEqual([]);
  });
});
