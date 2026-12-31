import type { Base, Producto } from '../tipos'

export const producto = (id: string, cambio: Partial<Producto> = {}): Producto => ({
  id, productoId: `p-${id}`, nombre: `Producto ${id}`, detalle: null, codigo: null, precio: 1000, costo: null, categoriaId: null, stock: null, stockMin: 0, ...cambio,
})
export const base = (cambio: Partial<Base> = {}): Base => ({
  servidor: '2026-12-28T12:00:00.000Z',
  negocio: { nombre: 'Kiosco', razonSocial: null, cuit: null, direccion: null, telefono: null, subrubros: ['kiosco'] },
  permisos: { gestiona: true }, config: { anchoTicket: 80, leyendaTicket: null },
  productos: [producto('gaseosa', { precio: 1500, stock: 10 }), producto('alfajor', { precio: 800.5 })],
  categorias: [], masVendidos: [], clientes: [{ id: 'cli-1', nombre: 'Marta', telefono: null, limite: 5000, saldo: 1000, ultimo: null }], caja: null, ...cambio,
})
