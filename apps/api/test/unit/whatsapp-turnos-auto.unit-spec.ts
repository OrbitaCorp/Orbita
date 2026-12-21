import { componentesDeTurno, convertir, cuandoRelativo, leerAutomaticos, nombreDe, plantillaDeTurno } from '../../src/whatsapp/mensajes-turnos';
import { WhatsappTurnosAutoService } from '../../src/whatsapp/whatsapp-turnos-auto.service';

// Los mensajes de después del turno que salen solos por el WhatsApp Business del negocio.

describe('convertir (texto del dueño → plantilla de Meta)', () => {
  it('numera los datos en el orden en que aparecen, uno por aparición', () => {
    expect(convertir('¡Hola {nombre}! Gracias por venir a {negocio}, {nombre}.')).toEqual({
      cuerpo: '¡Hola {{1}}! Gracias por venir a {{2}}, {{3}}.', variables: ['nombre', 'negocio', 'nombre'],
    });
  });

  it('Meta no acepta un dato al principio ni al final: se le pone "Hola " o un punto', () => {
    expect(convertir('{nombre}, te esperamos').cuerpo).toBe('Hola {{1}}, te esperamos');
    expect(convertir('Reservá acá: {link}').cuerpo).toBe('Reservá acá: {{1}}.');
  });

  it('separa dos datos pegados', () => {
    expect(convertir('Hola {servicio}{cuando} listo').cuerpo).toBe('Hola {{1}} {{2}} listo');
  });

  it('un dato que no existe, vacío o llaves dobles: error para el dueño', () => {
    expect(() => convertir('Hola {precio}')).toThrow('{precio} no es un dato');
    expect(() => convertir('   ')).toThrow('vacío');
    expect(() => convertir('Hola {{1}}')).toThrow();
  });

  it('el mismo texto da el mismo nombre; otro texto, otro', () => {
    const a = convertir('Hola {nombre}, gracias.').cuerpo;
    expect(nombreDe('completado', a)).toBe(nombreDe('completado', a));
    expect(nombreDe('completado', a)).not.toBe(nombreDe('completado', 'Otro {{1}} texto.'));
    expect(nombreDe('completado', a)).toMatch(/^orbita_turno_completado_[0-9a-f]{10}$/);
  });

  it('la plantilla lleva ejemplos de cada dato y es de UTILITY', () => {
    const p = plantillaDeTurno('cancelado', convertir('Hola {nombre}, reservá en {link}'), { nombre: 'Barbería Sur', subdominio: 'sur' });
    expect(p.category).toBe('UTILITY');
    expect(p.components[0]).toEqual({ type: 'BODY', text: 'Hola {{1}}, reservá en {{2}}.', example: { body_text: [['Ana', 'https://sur.orbita.site/reserva']] } });
  });

  it('componentes: los valores en el orden de la plantilla', () => {
    const v = { nombre: 'Ana', servicio: 'corte', cuando: 'hoy a las 10:00', negocio: 'Sur', link: 'https://x' };
    expect(componentesDeTurno(['negocio', 'nombre'], v)).toEqual([{ type: 'body', parameters: [{ type: 'text', text: 'Sur' }, { type: 'text', text: 'Ana' }] }]);
    expect(componentesDeTurno([], v)).toEqual([]);
  });
});

it('cuandoRelativo: hoy, ayer, mañana o la fecha (hora de Argentina)', () => {
  const ahora = new Date('2026-12-18T15:00:00Z');
  expect(cuandoRelativo(new Date('2026-12-18T13:30:00Z'), ahora)).toBe('hoy a las 10:30');
  expect(cuandoRelativo(new Date('2026-12-17T13:30:00Z'), ahora)).toBe('ayer a las 10:30');
  expect(cuandoRelativo(new Date('2026-12-22T13:30:00Z'), ahora)).toMatch(/^el martes 22 de diciembre a las 10:30$/);
});

it('leerAutomaticos: lo que no tiene forma queda apagado', () => {
  const w = leerAutomaticos({ turnos: { whatsappAuto: { completado: { activo: true, actual: { nombre: 'n', texto: 't', variables: ['nombre'] } }, ausente: { activo: 'si' } } } });
  expect(w.completado).toEqual({ activo: true, actual: { nombre: 'n', texto: 't', variables: ['nombre'] }, anterior: null });
  expect(w.ausente.activo).toBe(false);
  expect(w.cancelado).toEqual({ activo: false, actual: null, anterior: null });
});

describe('WhatsappTurnosAutoService', () => {
  const actual = { nombre: 'orbita_turno_completado_aaa', texto: 'Hola {nombre}, gracias.', variables: ['nombre'] };
  const anterior = { nombre: 'orbita_turno_completado_bbb', texto: 'Gracias {nombre}.', variables: ['nombre'] };
  const config = (w: unknown) => ({ id: 'cfg', businessId: 'b1', datos: { turnos: { whatsappAuto: w }, publico: { x: 1 } } });

  function armar(o: { w: unknown; estados?: Record<string, string>; cambios?: unknown[] }) {
    const prisma = {
      reservaConfig: {
        findUnique: jest.fn().mockResolvedValue(config(o.w)),
        findMany: jest.fn().mockResolvedValue([config(o.w)]),
        update: jest.fn().mockResolvedValue({}),
      },
      whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }) },
      business: { findUnique: jest.fn().mockResolvedValue({ name: 'Barbería Sur', subdomain: 'sur' }) },
      reservaHistorial: { findMany: jest.fn().mockResolvedValue(o.cambios ?? []) },
      reserva: { update: jest.fn().mockResolvedValue({}) },
    };
    const whatsapp = {
      estadoPlantilla: jest.fn(async (_b: string, nombre: string) => (o.estados?.[nombre] ? { estado: o.estados[nombre], motivo: null } : null)),
      asegurarPlantilla: jest.fn().mockResolvedValue({ estado: 'PENDING', motivo: null }),
      enviarPlantilla: jest.fn().mockResolvedValue('wamid'),
    };
    return { svc: new WhatsappTurnosAutoService(prisma as never, whatsapp as never), prisma, whatsapp };
  }

  it('mandar a revisión: la aprobada queda como anterior y no se pisa el resto de datos', async () => {
    const { svc, prisma, whatsapp } = armar({ w: { completado: { activo: true, actual } }, estados: { [actual.nombre]: 'APPROVED' } });
    await svc.enviarARevision('b1', 'completado', '¡Hola {nombre}! Volvé pronto a {negocio}.');
    expect(whatsapp.asegurarPlantilla).toHaveBeenCalledWith('b1', expect.objectContaining({ category: 'UTILITY' }));
    const datos = prisma.reservaConfig.update.mock.calls[0][0].data.datos;
    expect(datos.publico).toEqual({ x: 1 });
    expect(datos.turnos.whatsappAuto.completado.anterior).toEqual(actual);
    expect(datos.turnos.whatsappAuto.completado.actual.texto).toBe('¡Hola {nombre}! Volvé pronto a {negocio}.');
  });

  it('un texto inválido no llega a Meta', async () => {
    const { svc, whatsapp } = armar({ w: {} });
    await expect(svc.enviarARevision('b1', 'ausente', 'Hola {precio}')).rejects.toThrow('{precio}');
    expect(whatsapp.asegurarPlantilla).not.toHaveBeenCalled();
  });

  it('no se prende sin haberlo mandado a revisión', async () => {
    const { svc } = armar({ w: {} });
    await expect(svc.activar('b1', 'cancelado', true)).rejects.toThrow('revisión');
  });

  const cambio = (datos: unknown = null) => ({ reserva: { id: 'r1', clienteNombre: 'Ana Pérez', clienteTelefono: '3757 123456', servicio: { nombre: 'Corte' }, inicio: new Date('2026-12-18T13:30:00Z'), datos } });
  const tarde = new Date('2026-12-18T18:00:00Z');

  it('mientras Meta revisa la nueva, sale la anterior aprobada, y queda anotado', async () => {
    const { svc, whatsapp, prisma } = armar({ w: { completado: { activo: true, actual, anterior } }, estados: { [actual.nombre]: 'PENDING', [anterior.nombre]: 'APPROVED' }, cambios: [cambio()] });
    expect(await svc.avisarCambios(tarde)).toEqual({ enviados: 1, fallidos: 0 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('b1', '5493757123456', anterior.nombre, [{ type: 'body', parameters: [{ type: 'text', text: 'Ana' }] }]);
    expect(prisma.reserva.update.mock.calls[0][0].data.datos.whatsappAuto.completado.ok).toBe(true);
  });

  it('no repite, no sale de noche, ni apagado, ni sin plantilla aprobada', async () => {
    const yaAvisado = armar({ w: { completado: { activo: true, actual } }, estados: { [actual.nombre]: 'APPROVED' }, cambios: [cambio({ whatsappAuto: { completado: { en: 'x' } } })] });
    expect((await yaAvisado.svc.avisarCambios(tarde)).enviados).toBe(0);
    const deNoche = armar({ w: { completado: { activo: true, actual } }, estados: { [actual.nombre]: 'APPROVED' }, cambios: [cambio()] });
    expect((await deNoche.svc.avisarCambios(new Date('2026-12-19T02:00:00Z'))).enviados).toBe(0);
    const apagado = armar({ w: { completado: { activo: false, actual } }, estados: { [actual.nombre]: 'APPROVED' }, cambios: [cambio()] });
    expect((await apagado.svc.avisarCambios(tarde)).enviados).toBe(0);
    const enRevision = armar({ w: { completado: { activo: true, actual } }, estados: { [actual.nombre]: 'PENDING' }, cambios: [cambio()] });
    expect((await enRevision.svc.avisarCambios(tarde)).enviados).toBe(0);
    expect(enRevision.whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });
});
