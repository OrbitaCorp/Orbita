import ExcelJS from 'exceljs';
import type { LlmEvent } from '../../src/orbi/llm/llm-adapter.interface';
import { WhatsappDuenoImportacionService } from '../../src/whatsapp/whatsapp-dueno-importacion';
import { mapeoValido, pareceListaDeProductos, pedazos, productosValidos } from '../../src/whatsapp/whatsapp-dueno-lectura-ia';
import {
  armarPlantilla, esDeLaPlantilla, filasDesdeLeidos, precioConGanancia, productosDesdeTabla, tablaDeExcel, tablaDeTexto,
} from '../../src/products/importacion/tabla-libre';
import { armarProductos, leerExcel } from '../../src/products/importacion/excel-productos';

// La carga masiva por WhatsApp cuando NO viene en la plantilla: un Excel con otras columnas, una lista del bloc de notas o un
// texto largo. La IA solo dice qué es cada columna (o qué productos hay); el resto es código y la validación de siempre.

const BIZ = 'biz-1';
const uso: LlmEvent = { type: 'usage', usage: { model: 'openai/gpt-oss-120b', promptTokens: 900, completionTokens: 300, provider: 'groq' } };

function servicio(respuestas: Record<string, unknown>[] = []) {
  const prisma: any = {
    business: { findUnique: jest.fn().mockResolvedValue({ mode: 'ONLINE' }) },
    category: { findMany: jest.fn().mockResolvedValue([{ name: 'Ropa' }]) },
  };
  const cola = [...respuestas];
  const llm: any = {
    streamChat: jest.fn().mockImplementation(async function* ({ tools }: { tools: { name: string }[] }) {
      const args = cola.shift();
      if (args) yield { type: 'tool_call', call: { id: 'c1', name: tools[0].name, arguments: args } } as LlmEvent;
      yield uso;
      yield { type: 'done' } as LlmEvent;
    }),
  };
  const svc = new WhatsappDuenoImportacionService(prisma, {} as any, {} as any, llm, { get: () => undefined } as any);
  return { svc, llm, prisma };
}

async function excel(filas: (string | number)[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const hoja = wb.addWorksheet('Hoja1');
  filas.forEach((f) => hoja.addRow(f));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('¿es una lista de productos?', () => {
  it('tres renglones con precio, sí', () => {
    expect(pareceListaDeProductos('Remera lisa 15000\nBuzo 28 mil\nGorra $9.000')).toBe(true);
  });
  it('una orden suelta o una pregunta, no', () => {
    expect(pareceListaDeProductos('subí 10% los precios de las remeras')).toBe(false);
    expect(pareceListaDeProductos('cuánto vendí este mes?')).toBe(false);
    expect(pareceListaDeProductos('cambiale el precio a la remera a 15000')).toBe(false);
  });
  it('con un producto a medio armar, un mensaje largo de ese producto no es una lista', () => {
    const largo = `${'Remera de algodón peinado, muy suave, '.repeat(8)} sale $15000, antes $18000, me costó $7000. Cargar el stock de talles.`;
    expect(pareceListaDeProductos(largo)).toBe(true);
    expect(pareceListaDeProductos(largo, { estricto: true })).toBe(false);
  });
});

describe('planillas con otro formato', () => {
  it('la plantilla se reconoce por sus títulos', () => {
    expect(esDeLaPlantilla(tablaDeTexto('Nombre *;Categoría *;Precio *;Stock\nRemera;Ropa;15000;3'))).toBe(true);
    expect(esDeLaPlantilla(tablaDeTexto('Producto;Rubro;P. Venta\nRemera;Ropa;15000'))).toBe(false);
  });

  it('una fila por talle se junta en un producto con el stock de cada talle', () => {
    const tabla = tablaDeTexto('Producto;Talle;Precio;Cant.\nRemera;S;15000;2\nRemera;M;15000;5\nGorra;;9000;3');
    const leidos = productosDesdeTabla(tabla, {
      filaDeTitulos: 1,
      columnas: [{ columna: 1, campo: 'nombre' }, { columna: 2, campo: 'valor_variante1' }, { columna: 3, campo: 'precio' }, { columna: 4, campo: 'stock' }],
      nombreVariante1: 'Talle',
    });
    expect(leidos).toHaveLength(2);
    expect(leidos[0]).toMatchObject({ nombre: 'Remera', precio: 15000, opciones: [{ nombre: 'Talle', valores: ['S', 'M'] }], stockPorVariante: [{ valores: ['S'], stock: 2 }, { valores: ['M'], stock: 5 }] });
  });

  it('la ganancia sobre el costo da el precio, redondeado a la centena, y lo sin categoría va a General', () => {
    expect(precioConGanancia(10100, 40)).toBe(14100);
    const a = filasDesdeLeidos([{ fila: 1, nombre: 'Taza', costo: 3333, opciones: [], stock: 4 }], { gananciaParaTodos: 50 });
    expect(a.filas[0]).toMatchObject({ precio: 5000, costo: 3333, categoria: 'General' });
    expect(a.avisos.join(' ')).toContain('General');
    expect(a.avisos.join(' ')).toContain('ganancia');
  });

  it('lo que dice la IA se filtra: columnas que no existen, campos inventados o sin nombre no pasan', () => {
    expect(mapeoValido({ columnas: [{ columna: 2, campo: 'precio' }] }, 3)).toBeNull();
    const m = mapeoValido({ fila_de_titulos: 1, columnas: [{ columna: 1, campo: 'nombre' }, { columna: 9, campo: 'precio' }, { columna: 2, campo: 'inventado' }, { columna: 3, campo: 'nombre' }] }, 3);
    expect(m?.columnas).toEqual([{ columna: 1, campo: 'nombre' }]);
  });

  it('un Excel cualquiera: la IA dice las columnas, se arma con la validación de siempre y se ofrece "Ver en Excel"', async () => {
    const t = servicio([{ fila_de_titulos: 1, columnas: [{ columna: 1, campo: 'nombre' }, { columna: 2, campo: 'valor_variante1' }, { columna: 3, campo: 'costo' }, { columna: 4, campo: 'stock' }], nombre_variante1: 'Talle', ganancia_para_todos: 40 }]);
    const archivo = await excel([['Producto', 'Talle', 'Costo', 'Cant.'], ['Remera', 'S', 10000, 2], ['Remera', 'M', 10000, 5]]);
    const r = await t.svc.leer(BIZ, { archivo, nombre: 'stock.xlsx', pistas: 'ponele 40% de ganancia, van en Ropa' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(t.llm.streamChat.mock.calls[0][0].messages[1].content).toContain('ponele 40% de ganancia');
    expect(r.pendiente.acomodado).toBe(true);
    const [remera] = r.pendiente.productos;
    expect(remera.input.basePrice).toBe(14000);
    expect(remera.input.variants.map((v) => [v.optionValues[0], v.initialStock])).toEqual([['S', 2], ['M', 5]]);
    expect(r.resumen).toContain('Ver en Excel');
    expect(r.usos).toHaveLength(1);
  });

  it('el Excel de la plantilla se lee sin IA', async () => {
    const t = servicio();
    const archivo = await excel([['Nombre *', 'Categoría *', 'Precio *', 'Stock'], ['Remera', 'Ropa', 15000, 3]]);
    const r = await t.svc.leer(BIZ, { archivo, nombre: 'plantilla.xlsx' });
    expect(r.ok).toBe(true);
    expect(t.llm.streamChat).not.toHaveBeenCalled();
    if (r.ok) expect(r.pendiente.acomodado).toBeUndefined();
  });

  it('si la IA no entiende las columnas, lo dice y ofrece la plantilla', async () => {
    const t = servicio([{ columnas: [] }]);
    const r = await t.svc.leer(BIZ, { archivo: await excel([['A', 'B'], ['x', 'y']]), nombre: 'raro.xlsx' });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('plantilla') });
  });
});

describe('listas escritas y textos largos', () => {
  it('los productos de un texto: con variantes, stock por talle y la categoría para todos', async () => {
    const t = servicio([{
      productos: [
        { nombre: 'Remera lisa', precio: 15000, variantes: [{ nombre: 'Talle', valores: ['S', 'M'] }], stock_por_variante: [{ valores: ['S'], stock: 1 }, { valores: ['M'], stock: 4 }] },
        { nombre: 'Gorra', precio: '9000', stock: 3 },
        { precio: 100 }, // sin nombre: no cuenta
      ],
      categoria_para_todos: 'Ropa',
    }]);
    const r = await t.svc.leer(BIZ, { texto: 'Remera lisa S y M 15 mil (1 S, 4 M)\nGorra 9000 x3' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pendiente.productos.map((p) => [p.nombre, p.categoria])).toEqual([['Remera lisa', 'Ropa'], ['Gorra', 'Ropa']]);
    expect(r.pendiente.productos[0].input.variants.map((v) => v.initialStock)).toEqual([1, 4]);
    expect(r.pendiente.productos[1].input.basePrice).toBe(9000);
  });

  it('un texto largo se lee de a pedazos, cortados en un renglón', () => {
    const texto = Array.from({ length: 200 }, (_, i) => `Producto número ${i} a $${1000 + i}`).join('\n');
    const partes = pedazos(texto, 500);
    expect(partes.length).toBeGreaterThan(5);
    expect(partes.join('\n')).toBe(texto);
    expect(partes.every((p) => p.length <= 500)).toBe(true);
  });

  it('números escritos como texto se limpian y lo negativo no pasa', () => {
    const [p] = productosValidos({ productos: [{ nombre: 'Taza', precio: '$ 4500', stock: -2 }] });
    expect(p).toMatchObject({ nombre: 'Taza', precio: 4500, stock: undefined });
  });

  it('si no encuentra productos, pide la lista con nombre y precio', async () => {
    const t = servicio([{ productos: [] }]);
    const r = await t.svc.leer(BIZ, { texto: 'hola, quería saber cómo cargo mis cosas, tengo muchas remeras y buzos de $15000 y $20000 y $25000 para cargar' });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('uno por renglón') });
  });
});

describe('la plantilla como archivo', () => {
  it('trae las categorías de la tienda en la lista y la importación la lee (sin las filas de ejemplo)', async () => {
    const vacia = await armarPlantilla(['Ropa', 'Calzado']);
    const tabla = await tablaDeExcel(vacia);
    expect(esDeLaPlantilla(tabla)).toBe(true);
    await expect(leerExcel(vacia)).rejects.toThrow('no tiene productos tuyos');
  });

  it('con filas, es lo que se importaría', async () => {
    const buffer = await armarPlantilla(['Ropa'], [{ fila: { fila: 1, nombre: 'Buzo', categoria: 'Ropa', precio: 28000, stock: 2, variante1: 'Color', valores1: 'Negro, Gris', estado: 'Borrador' } }]);
    const lectura = armarProductos(await leerExcel(buffer));
    expect(lectura.errores).toEqual([]);
    expect(lectura.productos[0]).toMatchObject({ nombre: 'Buzo', cantVariantes: 2, stockTotal: 4 });
  });
});
