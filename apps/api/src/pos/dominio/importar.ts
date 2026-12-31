// A qué producto corresponde cada fila de una planilla. Primero por el código, que es único; si no tiene, por el nombre
// exacto, con su talle y su color ("Remera M / Negro"). Lo que no se puede decidir solo no se toca: se dice cuál fila y por qué.

export interface FilaImportada { nombre: string; codigo?: string | null; precio?: number | null }
export interface Existente { id: string; producto: string; /** El talle y el color. null: el producto no tiene. */ detalle: string | null; codigo: string | null }
export type Destino = { fila: number; que: 'crear' } | { fila: number; que: 'cambiar'; id: string } | { fila: number; que: 'error'; motivo: string };

/** "012" y "12" son el mismo: así los lee la balanza. */
const claveDeCodigo = (c: string): string => { const limpio = c.replace(/\s+/g, ''); return /^\d{1,6}$/.test(limpio) ? limpio.replace(/^0+(?=\d)/, '') : limpio; };
const claveDeNombre = (n: string): string => n.trim().replace(/\s+/g, ' ').toLowerCase();

export function decidirFilas(filas: FilaImportada[], hay: Existente[]): Destino[] {
  const porCodigo = new Map(hay.flatMap((h) => (h.codigo ? [[claveDeCodigo(h.codigo), h] as const] : [])));
  const porNombre = new Map<string, Existente[]>();
  const conTalles = new Set<string>();
  for (const h of hay) {
    const clave = claveDeNombre([h.producto, h.detalle].filter(Boolean).join(' '));
    porNombre.set(clave, [...(porNombre.get(clave) ?? []), h]);
    if (h.detalle) conTalles.add(claveDeNombre(h.producto));
  }
  const vistos = new Map<string, number>();

  return filas.map((f, fila): Destino => {
    const codigo = f.codigo ? claveDeCodigo(f.codigo) : null;
    const nombre = claveDeNombre(f.nombre);
    const clave = codigo ? `c:${codigo}` : `n:${nombre}`;
    const antes = vistos.get(clave);
    if (antes !== undefined) return { fila, que: 'error', motivo: codigo ? 'Ese código está repetido en la planilla.' : 'Ese nombre está repetido en la planilla. Ponele un código a cada uno.' };
    vistos.set(clave, fila);

    const cambiar = (id: string): Destino => {
      if (vistos.has(`id:${id}`)) return { fila, que: 'error', motivo: 'Ese producto está repetido en la planilla.' };
      vistos.set(`id:${id}`, fila);
      return { fila, que: 'cambiar', id };
    };
    const suyo = codigo ? porCodigo.get(codigo) : undefined;
    if (suyo) return cambiar(suyo.id);
    // Uno con el mismo nombre pero otro código es otro producto (la misma gaseosa, de otro tamaño).
    const iguales = (porNombre.get(nombre) ?? []).filter((h) => !codigo || !h.codigo);
    if (iguales.length > 1) return { fila, que: 'error', motivo: 'Hay más de un producto con ese nombre. Poné el código del que querés cambiar.' };
    if (!iguales.length && !codigo && conTalles.has(nombre)) return { fila, que: 'error', motivo: 'Ese producto tiene talles o colores. Poné el código, o el nombre con su talle.' };
    if (iguales.length) return cambiar(iguales[0].id);
    if (f.precio === null || f.precio === undefined) return { fila, que: 'error', motivo: 'Es un producto nuevo y le falta el precio.' };
    return { fila, que: 'crear' };
  });
}
