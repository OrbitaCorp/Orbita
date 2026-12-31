import { decidirFilas, type Existente } from './importar';

const hay: Existente[] = [
  { id: 'coca', producto: 'Coca Cola 1,5 L', detalle: null, codigo: '7790895000997' },
  { id: 'pan', producto: 'Pan', detalle: null, codigo: null },
  { id: 'asado', producto: 'Asado', detalle: null, codigo: '0012' },
  { id: 'remera-s', producto: 'Remera', detalle: 'S / Negro', codigo: null }, { id: 'remera-m', producto: 'Remera', detalle: 'M / Negro', codigo: null },
  { id: 'yerba-1', producto: 'Yerba', detalle: null, codigo: null }, { id: 'yerba-2', producto: 'Yerba', detalle: null, codigo: null },
];
const que = (filas: Parameters<typeof decidirFilas>[0]) => decidirFilas(filas, hay).map((d) => (d.que === 'cambiar' ? d.id : d.que));

describe('importar productos de una planilla', () => {
  it('encuentra por código, aunque cambie el nombre, y por nombre exacto', () => {
    expect(que([{ nombre: 'Coca 1.5', codigo: '7790895 000997' }, { nombre: '  pan ' }, { nombre: 'Asado', codigo: '12' }])).toEqual(['coca', 'pan', 'asado']);
  });

  it('lo que no está se crea, si tiene precio', () => {
    expect(que([{ nombre: 'Fernet', precio: 9000 }, { nombre: 'Vino' }, { nombre: 'Regalo', precio: 0 }])).toEqual(['crear', 'error', 'crear']);
  });

  it('con el mismo nombre y otro código es otro producto', () => {
    expect(que([{ nombre: 'Coca Cola 1,5 L', codigo: '111111111', precio: 10 }])).toEqual(['crear']);
    expect(que([{ nombre: 'Pan', codigo: '222222222' }])).toEqual(['pan']); // el suyo no tenía código: se lo pone
  });

  it('lo dudoso no se toca', () => {
    expect(que([{ nombre: 'Yerba', precio: 1 }, { nombre: 'Remera', precio: 1 }, { nombre: 'remera M / negro' }])).toEqual(['error', 'error', 'remera-m']);
    expect(que([{ nombre: 'Mate', precio: 1 }, { nombre: 'mate', precio: 2 }])).toEqual(['crear', 'error']);
    expect(que([{ nombre: 'A', codigo: '7', precio: 1 }, { nombre: 'B', codigo: '007', precio: 2 }])).toEqual(['crear', 'error']);
    expect(que([{ nombre: 'Pan' }, { nombre: 'Pan', codigo: '333333333', precio: 1 }])).toEqual(['pan', 'error']);
    expect(que([{ nombre: 'Coca', codigo: '7790895000997' }, { nombre: 'Coca Cola 1,5 L' }])).toEqual(['coca', 'error']);
  });
});
