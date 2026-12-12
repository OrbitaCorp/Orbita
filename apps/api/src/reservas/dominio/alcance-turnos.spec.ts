import { alcanceDe, CambioSinPermiso, clavesTapadas, claveDeCliente, permisosDeRol, recortarDatos, recortarReserva, taparClave, unirDatos, veTurnos, type Alcance, type PermisosTurnos } from './alcance-turnos';

const NEG = 'negocio-1';
const permisos = (p: Partial<PermisosTurnos>) => p as Record<string, Alcance>;
const TODO = Object.fromEntries(['agenda.ver', 'agenda.editar', 'clientes.ver', 'clientes.contacto', 'caja.cobrar', 'ganancias.ver', 'ganancias.liquidar', 'reportes.ver', 'servicios.editar', 'equipo.editar', 'config.editar'].map((k) => [k, 'todo'])) as PermisosTurnos;
const pago = (comision: number) => ({ forma: 'comision', comision, sueldo: 0, alquiler: 0, cada: 'semana' });

const datos = () => ({
  publico: { simple: true },
  turnos: {
    grilla: 15,
    equipo: {
      roles: [
        { id: 'dueno', nombre: 'Dueño/a', fijo: true, permisos: TODO },
        { id: 'encargado', nombre: 'Encargado/a', permisos: { ...TODO, 'config.editar': 'no' }, cuentaRolId: 'rol-enc' },
        { id: 'equipista', nombre: 'Equipista', permisos: permisos({ 'agenda.ver': 'propio', 'equipo.editar': 'todo' }) },
        { id: 'profesional', nombre: 'Barbero', permisos: permisos({ 'agenda.ver': 'propio', 'agenda.editar': 'propio', 'clientes.ver': 'propio', 'ganancias.ver': 'propio' }) },
      ],
      personas: [
        { id: 'p0', nombre: 'Dueña', rolId: 'dueno', email: 'duena@example.com', telefono: '', recursoId: 'r0', pago: null },
        { id: 'p1', nombre: 'Julián', rolId: 'profesional', email: 'julian@example.com', telefono: '1150000001', recursoId: 'r1', pago: pago(50), memberId: 'm1' },
        { id: 'p2', nombre: 'Sofía', rolId: 'profesional', email: 'sofia@example.com', telefono: '1150000002', recursoId: 'r2', pago: pago(60) },
        { id: 'p3', nombre: 'Eva', rolId: 'encargado', email: 'eva@example.com', telefono: '', pago: pago(10), memberId: 'm3' },
        { id: 'p4', nombre: 'Equi', rolId: 'equipista', email: '', telefono: '', pago: pago(20), memberId: 'm4' },
      ],
    },
    pagosEquipo: [{ id: 'g1', personaId: 'p1', monto: 100, hasta: '2026-12-01' }, { id: 'g2', personaId: 'p2', monto: 200, hasta: '2026-12-01' }],
    unidos: { 'tel:1155550001': { a: 'ficha-1', nombre: 'Ana', telefono: '1155550001' } },
  },
});
const julian = () => alcanceDe(datos(), { memberId: 'm1' });
const eva = () => alcanceDe(datos(), { memberId: 'm3' });
const equipista = () => alcanceDe(datos(), { memberId: 'm4' });
const personas = (d: unknown) => (d as ReturnType<typeof datos>).turnos.equipo.personas;

describe('de quién es la cuenta', () => {
  it('la reconoce por su id, con su agenda y su rol', () => {
    expect(julian()).toMatchObject({ personaId: 'p1', recursoId: 'r1' });
    expect(julian().permisos['agenda.ver']).toBe('propio');
  });
  it('por el email, solo una ficha que no es de otra cuenta', () => {
    expect(alcanceDe(datos(), { memberId: 'otra', email: ' Sofia@Example.com ' }).personaId).toBe('p2');
    expect(alcanceDe(datos(), { memberId: 'otra', email: 'julian@example.com' }).personaId).toBeNull();
  });
  it('sin ficha, sin rol o sin datos no alcanza nada', () => {
    for (const a of [alcanceDe(datos(), { memberId: 'nadie' }), alcanceDe(null, { memberId: 'm1' }), alcanceDe({ turnos: { equipo: { personas: [{ id: 'x', memberId: 'm1', rolId: 'no-esta' }], roles: [] } } }, { memberId: 'm1' })]) {
      expect(veTurnos(a)).toBe('no');
      expect(Object.values(a.permisos).every((v) => v === 'no')).toBe(true);
    }
  });
  it('un permiso que no se entiende es "no", y lo que depende de otro no lo pasa', () => {
    const p = permisosDeRol({ permisos: { 'agenda.ver': 'propio', 'agenda.editar': 'todo', 'clientes.contacto': 'todo', 'ganancias.ver': 'propio', 'ganancias.liquidar': 'todo', 'config.editar': 'quizás' } });
    expect(p).toMatchObject({ 'agenda.editar': 'propio', 'clientes.contacto': 'no', 'ganancias.liquidar': 'no', 'config.editar': 'no' });
  });
});

describe('una reserva', () => {
  const r = { id: 'x', recursoId: 'r1', clienteId: null, clienteNombre: 'Ana', clienteTelefono: '11 5555-0001', clienteEmail: 'ana@example.com', notas: 'alergia', notaInterna: null };
  it('sin permiso de contacto va sin teléfono ni email, pero con una clave que junta sus turnos', () => {
    const v = recortarReserva(NEG, r, julian());
    expect(v).toMatchObject({ clienteNombre: 'Ana', clienteTelefono: '•• ••••-••01', clienteEmail: '•••', notas: 'alergia' });
    expect(v.clienteClave).toBe(taparClave(NEG, claveDeCliente(r)));
    expect(JSON.stringify(v)).not.toMatch(/5555|ana@/);
  });
  it('quien la recibe solo por los números no sabe de quién es', () => {
    const a = { personaId: 'p', recursoId: null, permisos: permisosDeRol({ permisos: { 'reportes.ver': 'todo' } }) };
    expect(veTurnos(a)).toBe('todo');
    expect(recortarReserva(NEG, r, a)).toMatchObject({ clienteNombre: 'Cliente', clienteTelefono: null, clienteEmail: null, notas: null, clienteClave: 'reserva:x' });
  });
  it('quien ve todos los contactos la recibe entera', () => {
    expect(clavesTapadas(eva())).toBe(false);
    expect(recortarReserva(NEG, r, eva())).toEqual(r);
  });
});

describe('leer la config', () => {
  it('quien atiende ve lo suyo: ni cuánto cobra el resto, ni sus contactos, ni los teléfonos de las fichas unidas', () => {
    const d = recortarDatos(NEG, datos(), julian());
    const [, suya, otra] = personas(d);
    expect(suya).toMatchObject({ email: 'julian@example.com', pago: pago(50), memberId: 'm1' });
    expect(otra).toMatchObject({ nombre: 'Sofía', email: '', telefono: '', pago: null });
    expect((d as ReturnType<typeof datos>).turnos.pagosEquipo.map((p) => p.id)).toEqual(['g1']);
    expect(JSON.stringify(d)).not.toMatch(/1155550001|sofia@/);
  });
  it('quien maneja todo menos la configuración la ve entera', () => {
    expect(recortarDatos(NEG, datos(), eva())).toEqual(datos());
  });
});

describe('guardar la config', () => {
  it('lo que llegó tapado no borra lo guardado', () => {
    const a = equipista();
    const visto = recortarDatos(NEG, datos(), a);
    personas(visto)[2].nombre = 'Sofía López';
    const queda = unirDatos(datos(), visto, a) as ReturnType<typeof datos>;
    expect(personas(queda)[2]).toEqual({ ...personas(datos())[2], nombre: 'Sofía López' });
    expect(queda.turnos.pagosEquipo).toEqual(datos().turnos.pagosEquipo);
    expect(queda.turnos.unidos).toEqual(datos().turnos.unidos);
  });
  it('sin permisos de escritura queda todo como estaba', () => {
    const nuevo = datos();
    nuevo.publico.simple = false;
    nuevo.turnos.grilla = 60;
    nuevo.turnos.pagosEquipo = [];
    personas(nuevo)[1].rolId = 'dueno';
    expect(unirDatos(datos(), nuevo, julian())).toEqual(datos());
  });
  it('la encargada liquida y cambia el equipo, pero no las reglas', () => {
    const nuevo = datos();
    nuevo.turnos.grilla = 60;
    nuevo.turnos.pagosEquipo.push({ id: 'g3', personaId: 'p1', monto: 1, hasta: '2026-12-08' });
    personas(nuevo)[1].pago = pago(55);
    const queda = unirDatos(datos(), nuevo, eva()) as ReturnType<typeof datos>;
    expect(queda.turnos.grilla).toBe(15);
    expect(queda.turnos.pagosEquipo).toHaveLength(3);
    expect(personas(queda)[1].pago).toEqual(pago(55));
  });
  it('nadie da ni se da permisos que no tiene', () => {
    const conRol = datos();
    personas(conRol)[4].rolId = 'encargado';
    expect(() => unirDatos(datos(), conRol, equipista())).toThrow(CambioSinPermiso);
    const masPermisos = datos();
    (masPermisos.turnos.equipo.roles[2].permisos as PermisosTurnos)['ganancias.ver'] = 'todo';
    expect(() => unirDatos(datos(), masPermisos, equipista())).toThrow(CambioSinPermiso);
    const otroDueno = datos();
    otroDueno.turnos.equipo.roles.push({ id: 'trampa', nombre: 'Trampa', fijo: true, permisos: {} as PermisosTurnos });
    expect(() => unirDatos(datos(), otroDueno, eva())).toThrow(CambioSinPermiso);
  });
  it('a quien puede más no le cambia el rol ni el mail', () => {
    for (const cambio of [{ rolId: 'equipista' }, { email: 'otra@example.com' }]) {
      const nuevo = datos();
      Object.assign(personas(nuevo)[3], cambio);
      expect(() => unirDatos(datos(), nuevo, equipista())).toThrow(CambioSinPermiso);
    }
  });
  it('a quien puede más no lo saca, y los vínculos de las cuentas no se cambian', () => {
    const nuevo = datos();
    nuevo.turnos.equipo.personas = personas(nuevo).filter((p) => p.id !== 'p0' && p.id !== 'p3');
    personas(nuevo).forEach((p) => { if (p.id === 'p2') p.memberId = 'm3'; });
    nuevo.turnos.equipo.roles = nuevo.turnos.equipo.roles.filter((r) => r.id !== 'encargado');
    const queda = unirDatos(datos(), nuevo, equipista()) as ReturnType<typeof datos>;
    expect(personas(queda).map((p) => p.id).sort()).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
    expect(personas(queda).find((p) => p.id === 'p2')?.memberId).toBeUndefined();
    expect(queda.turnos.equipo.roles.find((r) => r.id === 'encargado')).toEqual(datos().turnos.equipo.roles[1]);
  });
});
