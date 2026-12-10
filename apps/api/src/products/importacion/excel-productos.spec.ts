import { ArchivoInvalido, leerFilasDeTexto, pareceTablaPegada } from './excel-productos';

describe('filas pegadas de una planilla', () => {
  it('reconoce celdas copiadas (tabulaciones y varias filas), no un mensaje común', () => {
    expect(pareceTablaPegada('Remera\tRopa\t5000\nBuzo\tRopa\t9000')).toBe(true);
    expect(pareceTablaPegada('subí la remera a 5000')).toBe(false);
    expect(pareceTablaPegada('Remera\tRopa\t5000')).toBe(false); // una sola fila
  });

  it('sin títulos toma el orden de la plantilla (Nombre, Categoría, Precio…)', () => {
    const filas = leerFilasDeTexto('Remera\tRopa\t5000\nBuzo\tRopa\t9000');
    expect(filas).toHaveLength(2);
    expect(filas[0]).toMatchObject({ fila: 1, nombre: 'Remera', categoria: 'Ropa', precio: '5000' });
  });

  it('con la fila de títulos ubica cada columna por su nombre', () => {
    const filas = leerFilasDeTexto('Precio\tNombre\tCategoría\n5000\tRemera\tRopa');
    expect(filas).toEqual([expect.objectContaining({ fila: 2, nombre: 'Remera', categoria: 'Ropa', precio: '5000' })]);
  });

  it('lee un csv con ; y comillas', () => {
    const filas = leerFilasDeTexto('"Remera, lisa";Ropa;5000\nBuzo;Ropa;9000');
    expect(filas[0]).toMatchObject({ nombre: 'Remera, lisa', precio: '5000' });
  });

  it('sin productos explica por qué', () => {
    expect(() => leerFilasDeTexto('\n\n')).toThrow(ArchivoInvalido);
  });
});
