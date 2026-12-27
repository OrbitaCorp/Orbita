import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ts from 'typescript';
import {
  claveDe, contratosSePisan, diaDelPanel, equiposLibres, ESTADOS, estadoValido, faltaUbicacion, fechasDeSerie, guiaParaElHuesped, MAXIMO_DATOS, normalizarDatos, SEMANAS_DE_SERIE, UNICO_POR,
  type TipoRegistro, type UsoDeEquipo, conHuecos, RUBROS_CON_HUECOS } from './registros';

// Un ejemplo completo de cada tipo: lo que manda el panel tiene que quedar guardado igual.
const EJEMPLOS: Record<TipoRegistro, Record<string, unknown>> = {
  serie: { clienteNombre: 'Los Nísperos', telefono: '', dia: 1, inicio: 1260, fin: 1320, desde: '2026-12-27', hasta: '2027-06-30', precio: 18000, turnos: [{ fecha: '2026-12-29', reservaId: 'r1' }, { fecha: '2027-01-05', motivo: 'Tomado.' }] },
  jugadores: { jugadores: [{ id: 'j0', nombre: 'Ana', monto: 2000, pagado: true, metodo: 'EFECTIVO' }, { id: 'j1', nombre: '', monto: 2000, pagado: false }] },
  producto: { nombre: 'Gaseosa', precio: 2500 },
  cargo: { concepto: 'Gaseosa', cantidad: 2, precio: 2500, pagado: true, metodo: 'MERCADOPAGO', productoId: 'p1' },
  equipo: { nombre: 'Paleta', cantidad: 4, precio: 1500 },
  uso: { equipoId: 'e1', cantidad: 2 },
  pack: { clienteNombre: 'Camila', telefono: '', nombre: '10 horas', horas: 10.5, precio: 60000, pagado: false, vence: '2027-01-10', usos: [{ id: 'h1', fecha: '2026-12-20', horas: 1.25, reservaId: 'r1' }] },
  hoja: { campos: { tipo: 'Producto', 'Qué festejan': '' }, tareas: [{ id: 't0', texto: 'Probar luces', hecha: true }] },
  presupuesto: { clienteNombre: 'Ana', telefono: '', empresa: 'SA', cuit: '30-0', evento: 'Cumple', invitados: 40, items: [{ id: 'p0', concepto: 'Salón', cantidad: 1, precio: 90000 }], vence: '2027-01-01', notas: 'Con DJ' },
  plan: { cuotas: [{ id: 'q1', vence: '2026-12-01', monto: 1000, pagada: true, metodo: 'EFECTIVO', pagadaEl: '2026-12-01' }, { id: 'q2', vence: '2027-01-01', monto: 1000, pagada: false }] },
  inventario: { items: [{ id: 'i0', nombre: 'Copas', cantidad: 12 }] },
  entrega: { deposito: 80000, metodo: 'EFECTIVO', recibidoEl: '2026-12-27', faltantes: [{ nombre: 'Copas', cantidad: 2 }], descuento: 5000, motivo: 'Rotas', devueltoEl: '2026-12-28' },
  entrada: { nombre: 'Benja', telefono: '3757', cantidad: 2, precio: 16000, pagado: true, metodo: 'EFECTIVO', ingreso: 600, duracionMin: 60, salida: 662, nota: 'Mamá: Carla' },
  limpieza: { quien: 'Rosa', telefono: '3757', hora: 660, nota: 'Toallas' },
  guia: { llegada: 'Portón verde', wifi: 'Huespedes', claveWifi: 'x', acceso: 'Código 4821', normas: '', contacto: '', recomendaciones: '' },
  huesped: { nombre: 'Ana', documento: '30', nacionalidad: 'Argentina', nacimiento: '1990-01-01', domicilio: 'Calle 1', vehiculo: 'AC 1' },
  gasto: { concepto: 'Gas', categoria: 'Servicios', monto: 5000, arregloId: 'arr-1' },
  contrato: { inquilino: 'Lucía', telefono: '', email: 'a@b.c', documento: '1', garante: 'Pedro', patente: 'AC1', inicio: '2026-08-01', fin: '2028-08-01', diaPago: 10, precios: [{ desde: '2026-08', monto: 480000 }], expensas: [{ desde: '2026-08', monto: 0 }, { desde: '2026-12', monto: 20000 }], cadaMeses: 4, indice: 'IPC', deposito: 480000, depositoDevueltoEl: '2028-08-02', terminadoEl: '2028-08-01', notas: 'x', pagos: [{ id: 'a', periodo: '2026-08', monto: 480000, metodo: 'EFECTIVO', fecha: '2026-08-05' }] },
  arreglo: { titulo: 'Calefón', detalle: 'Pierde', quien: 'Sosa', costo: 55000, resueltoEl: '2026-12-27' },
  premio: { clienteId: 'c1', clienteNombre: 'Ana', descuento: 80000, usos: [{ reservaId: 'r1', cantidad: 1 }, { reservaId: 'r2', cantidad: 4 }] },
  ficha: { clienteId: 'c1', clienteNombre: 'Ana', telefono: '3757', bloqueado: true, motivo: 'No vino', perdonadas: ['r1'], sinAvisos: true },
  espera: { inicio: 1200, fin: 1260, salida: '2026-12-29', nombre: 'Ana', telefono: '3757 55-0101' },
  oferta: { inicio: 1200, fin: 1260, salida: '2026-12-29', precio: 41400, antes: 51800, avisados: [{ clienteId: 'c1', clienteNombre: 'Ana', telefono: '3757', el: '2026-12-27' }] },
  llave: { entro: 910, salio: 600 },
};
const motivo = (tipo: TipoRegistro, datos: unknown) => { const r = normalizarDatos(tipo, datos); return r.ok ? null : r.motivo; };

describe('normalizarDatos', () => {
  it.each(Object.entries(EJEMPLOS))('%s: lo completo queda igual', (tipo, datos) => {
    expect(normalizarDatos(tipo as TipoRegistro, datos)).toEqual({ ok: true, valor: datos });
  });

  it('un campo que no es del tipo no se guarda, tampoco adentro de una lista', () => {
    expect(normalizarDatos('producto', { nombre: ' Agua ', precio: 0, businessId: 'otro' })).toEqual({ ok: true, valor: { nombre: 'Agua', precio: 0 } });
    expect(normalizarDatos('inventario', { items: [{ id: 'a', nombre: 'Copa', cantidad: 1, x: 1 }] })).toEqual({ ok: true, valor: { items: [{ id: 'a', nombre: 'Copa', cantidad: 1 }] } });
  });

  it('null o vacío en lo opcional es no mandarlo', () => {
    expect(normalizarDatos('arreglo', { titulo: 'Luz', detalle: '', costo: null })).toEqual({ ok: true, valor: { titulo: 'Luz' } });
    const { expensas: _e, ...sinExpensas } = EJEMPLOS.contrato;
    expect(normalizarDatos('contrato', sinExpensas)).toEqual({ ok: true, valor: sinExpensas });
  });

  it('la plata va entera y sin signo menos', () => {
    for (const precio of [-1, 10.5, '100', NaN, 1e12]) expect(motivo('producto', { nombre: 'Agua', precio })).toMatch(/Revisá el precio/);
    expect(motivo('producto', { nombre: 'Agua' })).toBe('Falta el precio.');
  });

  it('las horas de un pack van de a cuartos', () => {
    for (const horas of [0, -1, 1.3, '2']) expect(motivo('pack', { ...EJEMPLOS.pack, horas })).toMatch(/cuartos de hora/);
  });

  it('fechas, meses, horas, días de pago y métodos que no existen', () => {
    expect(motivo('plan', { cuotas: [{ id: 'a', vence: '2026-02-31', monto: 1 }] })).toMatch(/no existe/);
    expect(motivo('contrato', { ...EJEMPLOS.contrato, precios: [{ desde: '2026-13', monto: 1 }] })).toMatch(/AAAA-MM/);
    expect(motivo('contrato', { ...EJEMPLOS.contrato, expensas: 5000 })).toMatch(/expensas/);
    expect(motivo('contrato', { ...EJEMPLOS.contrato, precios: [] })).toBe('Falta el precio por mes.');
    expect(motivo('contrato', { ...EJEMPLOS.contrato, diaPago: 29 })).toMatch(/de 1 a 28/);
    expect(motivo('contrato', { ...EJEMPLOS.contrato, fin: '2026-08-01' })).toMatch(/después de empezar/);
    expect(motivo('serie', { ...EJEMPLOS.serie, fin: 1260 })).toMatch(/después de la de inicio/);
    expect(motivo('cargo', { ...EJEMPLOS.cargo, metodo: 'TRUEQUE' })).toBe('Elegí cómo pagó.');
  });

  it('topes de largo, de cantidad y del total', () => {
    expect(motivo('producto', { nombre: 'a'.repeat(121), precio: 1 })).toMatch(/hasta 120/);
    expect(motivo('jugadores', { jugadores: Array.from({ length: 61 }, (_, i) => ({ id: `j${i}`, nombre: 'a', monto: 1 })) })).toMatch(/60/);
    const campos = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`c${i}`, 'x'.repeat(1_900)]));
    expect(JSON.stringify(campos).length).toBeGreaterThan(MAXIMO_DATOS);
    expect(motivo('hoja', { campos, tareas: [] })).toMatch(/demasiado/);
  });

  it('dos renglones con el mismo id, algo que no es un objeto y un nombre de campo peligroso', () => {
    expect(motivo('inventario', { items: [{ id: 'a', nombre: 'x', cantidad: 1 }, { id: 'a', nombre: 'y', cantidad: 1 }] })).toMatch(/repetidos/);
    for (const x of [null, [], 'hola', 3]) expect(motivo('gasto', x)).toBeTruthy();
    expect(motivo('hoja', { campos: JSON.parse('{"__proto__":"x"}'), tareas: [] })).toBeTruthy();
  });
});

describe('estados, ubicación y clave', () => {
  it('cada tipo tiene los suyos', () => {
    expect(estadoValido('uso', 'roto')).toBe(true);
    expect(estadoValido('cargo', 'roto')).toBe(false);
  });

  it('dice qué falta', () => {
    const nada = { reservaId: null, recursoId: null, fecha: null };
    expect(faltaUbicacion('hoja', nada)).toBe('Elegí la reserva.');
    expect(faltaUbicacion('guia', nada)).toBe('Elegí la unidad.');
    expect(faltaUbicacion('limpieza', { ...nada, recursoId: 'c1' })).toBe('Elegí la fecha.');
    expect(faltaUbicacion('producto', nada)).toBeNull();
    expect(faltaUbicacion('cargo', nada)).toBeNull();
    expect(faltaUbicacion('producto', { ...nada, fecha: '2026-02-30' })).toBe('Esa fecha no existe.');
  });

  it('la clave sale de lo que no se puede repetir', () => {
    const u = { reservaId: 'r1', recursoId: 'c1', fecha: '2026-12-27' };
    expect(claveDe('hoja', u)).toBe('r1');
    expect(claveDe('guia', u)).toBe('c1');
    expect(claveDe('limpieza', u)).toBe('c1:2026-12-27');
    expect(claveDe('cargo', u)).toBeNull();
    expect(claveDe('premio', u)).toBe('r1');
    expect(claveDe('ficha', u, { clienteId: 'k1' })).toBe('k1');
  });

  it('un premio sin visitas o una lista de perdonadas que no es lista se rechazan', () => {
    expect(normalizarDatos('premio', { clienteId: 'c1', descuento: 1, usos: [] }).ok).toBe(false);
    expect(normalizarDatos('ficha', { clienteId: 'c1', perdonadas: 'r1' }).ok).toBe(false);
    expect(normalizarDatos('ficha', { clienteId: 'c1' })).toEqual({ ok: true, valor: { clienteId: 'c1', clienteNombre: '', telefono: '', bloqueado: false, perdonadas: [] } });
  });
});

describe('contratosSePisan', () => {
  it('el día en que termina uno puede empezar el otro; sin fin, sigue para siempre; terminado antes, hasta ahí', () => {
    const a = { inicio: '2026-01-01', fin: '2027-01-01' };
    expect(contratosSePisan(a, { inicio: '2027-01-01' })).toBe(false);
    expect(contratosSePisan(a, { inicio: '2026-12-31' })).toBe(true);
    expect(contratosSePisan({ inicio: '2026-01-01' }, { inicio: '2030-01-01', fin: '2031-01-01' })).toBe(true);
    expect(contratosSePisan({ ...a, terminadoEl: '2026-06-01' }, { inicio: '2026-06-01' })).toBe(false);
  });
});

describe('fechasDeSerie', () => {
  it('0 es lunes: el 27/12/2026 es domingo', () => {
    expect(diaDelPanel('2026-12-27')).toBe(6);
    expect(diaDelPanel('2026-12-28')).toBe(0);
  });

  it('ocho semanas desde hoy, desde que empieza si es después, y hasta que termina', () => {
    const f = fechasDeSerie({ dia: 1, desde: '2026-01-01' }, '2026-12-27');
    expect(f).toHaveLength(8);
    expect([f[0], f[7]]).toEqual(['2026-12-29', '2027-02-16']);
    expect(fechasDeSerie({ dia: 6, desde: '2026-12-27' }, '2026-12-27')[0]).toBe('2026-12-27');
    expect(fechasDeSerie({ dia: 0, desde: '2027-03-01' }, '2026-12-27')[0]).toBe('2027-03-01');
    expect(fechasDeSerie({ dia: 1, desde: '2026-12-27', hasta: '2027-01-05' }, '2026-12-27')).toEqual(['2026-12-29', '2027-01-05']);
  });
});

describe('equiposLibres', () => {
  const h = (n: number) => new Date(Date.UTC(2026, 11, 27, n));
  const r = { id: 'r1', inicio: h(20), fin: h(21) };
  const uso = (id: string, cantidad: number, reserva: Partial<UsoDeEquipo['reserva']> = {}, estado = 'pedido'): UsoDeEquipo => ({ id, estado, cantidad, reserva: { id: 'r2', estado: 'CONFIRMADA', inicio: h(20), fin: h(22), ...reserva } });

  it('descuenta las que se pisan, no las que se tocan, ni las canceladas, ni lo devuelto', () => {
    expect(equiposLibres(4, [uso('a', 1)], r)).toBe(3);
    expect(equiposLibres(4, [uso('a', 1, { inicio: h(21), fin: h(22) })], r)).toBe(4);
    expect(equiposLibres(4, [uso('a', 1, { estado: 'CANCELADA' }), uso('b', 1, {}, 'devuelto')], r)).toBe(4);
  });

  it('uno roto falta siempre, aunque sea de otro día o de una cancelada', () => {
    expect(equiposLibres(4, [uso('a', 1, { inicio: h(1), fin: h(2), estado: 'CANCELADA' }, 'roto')], r)).toBe(3);
  });

  it('cuenta lo ya pedido por la misma reserva, menos el renglón que se guarda, y nunca da menos de cero', () => {
    expect(equiposLibres(4, [uso('a', 3, { id: 'r1' })], r)).toBe(1);
    expect(equiposLibres(4, [uso('a', 3, { id: 'r1' })], r, 'a')).toBe(4);
    expect(equiposLibres(1, [uso('a', 3)], r)).toBe(0);
  });
});

describe('guiaParaElHuesped', () => {
  // Entra el 10/1 a las 14 y sale el 12/1 (hora de Argentina).
  const r = { inicio: new Date('2027-01-10T17:00:00Z'), pagado: 1000, precio: 1000, diaSalida: '2027-01-12' };
  const ver = (ahora: string, dia: string, x = {}, guia: unknown = EJEMPLOS.guia) => guiaParaElHuesped(guia, { ...r, ...x }, new Date(ahora), dia);

  it('con todo pago y desde 48 horas antes, se ve todo', () => {
    expect(ver('2027-01-08T17:00:00Z', '2027-01-08')).toMatchObject({ wifi: 'Huespedes', claveWifi: 'x', acceso: 'Código 4821', faltaPara: null });
    expect(ver('2027-01-13T02:59:00Z', '2027-01-12').faltaPara).toBeNull();
  });

  it('antes, después de la salida o sin terminar de pagar: sin la llave y diciendo por qué', () => {
    const tapado = { llegada: 'Portón verde', wifi: null, claveWifi: null, acceso: null };
    expect(ver('2027-01-08T16:59:59Z', '2027-01-08')).toMatchObject({ ...tapado, faltaPara: 'fecha' });
    expect(ver('2027-01-13T03:00:00Z', '2027-01-13')).toMatchObject({ ...tapado, faltaPara: 'fecha' });
    expect(ver('2027-01-10T17:00:00Z', '2027-01-10', { pagado: 999 })).toMatchObject({ ...tapado, faltaPara: 'pago' });
    // Si faltan las dos cosas, la que depende del huésped.
    expect(ver('2026-12-27T17:00:00Z', '2026-12-27', { pagado: 0 }).faltaPara).toBe('pago');
  });

  it('sin wifi ni acceso cargados no promete nada', () => {
    expect(ver('2026-12-27T17:00:00Z', '2026-12-27', { pagado: 0 }, { ...EJEMPLOS.guia, wifi: '', claveWifi: '', acceso: '' }).faltaPara).toBeNull();
  });
});

// El panel tiene su copia de estas reglas (la demo no usa la API): se comparan de verdad, no de palabra.
describe('dice lo mismo que el panel', () => {
  const WEB = join(__dirname, '..', '..', '..', '..', 'web', 'src');
  const cargar = (archivo: string, dependencias: Record<string, unknown> = {}): Record<string, never> => {
    const { outputText } = ts.transpileModule(readFileSync(join(WEB, archivo), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
    const exports = {};
    new Function('exports', 'require', outputText)(exports, (n: string) => dependencias[n] ?? {});
    return exports;
  };
  const panel = cargar('modules/alquileres/datos/registros.ts', { '@/lib/reservas/fechas': cargar('lib/reservas/fechas.ts') });

  it('los tipos, sus estados y cuáles son únicos', () => {
    expect(panel.ESTADOS).toEqual(ESTADOS);
    expect(panel.UNICO_POR).toEqual(UNICO_POR);
    expect(panel.SEMANAS_DE_SERIE).toBe(SEMANAS_DE_SERIE);
  });

  it('en qué rubros viene prendido Llenar huecos', () => {
    const modulos = cargar('modules/alquileres/datos/modulos.ts') as unknown as { deFabrica: (r: string, m: string) => boolean };
    const rubros = ['canchas', 'salas-ensayo', 'boxes', 'estudio', 'cowork', 'sala-reuniones', 'casa', 'depto', 'cabana', 'quinta', 'hostel', 'camping'];
    expect(rubros.filter((r) => modulos.deFabrica(r, 'huecos'))).toEqual(RUBROS_CON_HUECOS);
    expect(conHuecos(null, ['canchas'])).toBe(true);
    expect(conHuecos({ alquileres: { modulos: { huecos: false } } }, ['canchas'])).toBe(false);
    expect(conHuecos({ alquileres: { modulos: { huecos: true } } }, ['cabana'])).toBe(true);
    expect(conHuecos({ alquileres: {} }, ['cabana'])).toBe(false);
  });

  it('las fechas de una serie, para todos los días de la semana', () => {
    const delPanel = panel.fechasDeSerie as unknown as typeof fechasDeSerie;
    for (let dia = 0; dia < 7; dia++) {
      for (const hoy of ['2026-12-27', '2026-12-31', '2027-02-26']) {
        const s = { dia, desde: '2026-12-29', hasta: '2027-02-10' };
        expect(fechasDeSerie(s, hoy)).toEqual(delPanel(s, hoy));
      }
    }
  });
});
