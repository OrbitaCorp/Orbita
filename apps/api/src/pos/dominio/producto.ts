import type { Escala } from './promos';

/** Los precios por cantidad de un producto, como los ve la cuenta de promociones. La misma en la caja (datos/producto.ts). */
export function escalasDe(p: { id: string; nombre: string; docena?: number | null; bulto?: { unidades: number; precio: number } | null }): Escala[] {
  return [
    ...(p.docena ? [{ varianteId: p.id, nombre: `Docena de ${p.nombre}`.slice(0, 60), unidades: 12, precio: p.docena }] : []),
    ...(p.bulto ? [{ varianteId: p.id, nombre: `Bulto x${p.bulto.unidades} de ${p.nombre}`.slice(0, 60), unidades: p.bulto.unidades, precio: p.bulto.precio }] : []),
  ];
}

/** Un EAN-13 propio, para lo que no trae código de fábrica: 04 (reservado para uso interno), el número y el control. */
export function codigoPropio(numero: number): string {
  const doce = `04${String(numero).padStart(10, '0')}`;
  return `${doce}${(10 - ([...doce].reduce((t, c, i) => t + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) % 10}`;
}
/** El número de un código propio; 0 si no es de los nuestros. */
export const numeroPropio = (codigo: string): number => (/^04\d{11}$/.test(codigo) ? Number(codigo.slice(2, 12)) : 0);
