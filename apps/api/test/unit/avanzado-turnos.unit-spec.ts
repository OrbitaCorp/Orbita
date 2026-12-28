import { ForbiddenException } from '@nestjs/common';
import { faltasPendientes, FIDELIDAD_DE_FABRICA, leerAvanzado, tarjetaDe, tiempoDicho, type ReservaDeCliente } from '../../src/reservas/dominio/avanzado-turnos';
import { ReservasAvanzadoService } from '../../src/reservas/reservas-avanzado.service';
import { WhatsappRecordatoriosService } from '../../src/whatsapp/whatsapp-recordatorios.service';

// El Avanzado de Turnos que aplica el motor: tarjeta de fidelidad, regla de faltas y "te toca volver".

const dia = (n: number) => new Date(Date.UTC(2026, 11, n, 13));
const r = (estado: ReservaDeCliente['estado'], n: number, extra: Partial<ReservaDeCliente> = {}): ReservaDeCliente => ({ estado, servicioId: 's1', inicio: dia(n), datos: null, ...extra });
const canje = { fidelidad: { canje: true } };
const datosCon = (avanzado: unknown) => ({ turnos: { avanzado } });

describe('leerAvanzado', () => {
  it('sin nada guardado, todo apagado y de fábrica', () => {
    const a = leerAvanzado(null);
    expect(a.fidelidad).toEqual({ activa: false, modo: 'sellos', cada: 7, premio: 100, servicios: null, puntos: { porTurno: 100, servicios: {}, bienvenida: 0, venceMeses: 12, premios: [] } });
    expect(a.ausencias).toEqual({ activa: false, senaPct: 50, bloquearTras: 3 });
    expect(a.mantenimiento).toEqual({ activa: false, dias: {} });
  });

  it('lo que no tiene forma vuelve a lo de fábrica, campo por campo', () => {
    const a = leerAvanzado(datosCon({ fidelidad: { activa: true, cada: 1, premio: 'mucho', servicios: [] }, mantenimiento: { activa: true, dias: { s1: 21, s2: 2, s3: 'x' } } }));
    expect(a.fidelidad).toEqual({ ...FIDELIDAD_DE_FABRICA, activa: true });
    expect(a.mantenimiento.dias).toEqual({ s1: 21 });
  });
});

describe('tarjetaDe', () => {
  const f = { ...FIDELIDAD_DE_FABRICA, activa: true };

  it('seis atendidos: el próximo es el de premio', () => {
    const t = tarjetaDe(f, [1, 2, 3, 4, 5, 6].map((n) => r('COMPLETADA', n)));
    expect(t).toEqual({ sellos: 6, meta: 6, premioListo: true });
  });

  it('un canje se lleva los sellos; cancelado, los devuelve', () => {
    const seis = [1, 2, 3, 4, 5, 6].map((n) => r('COMPLETADA', n));
    expect(tarjetaDe(f, [...seis, r('CONFIRMADA', 7, { datos: canje })])).toEqual({ sellos: 0, meta: 6, premioListo: false });
    expect(tarjetaDe(f, [...seis, r('CANCELADA', 7, { datos: canje })]).premioListo).toBe(true);
  });

  it('los ausentes y los servicios que no suman no dan sellos', () => {
    const solo = { ...f, servicios: ['s1'] };
    const t = tarjetaDe(solo, [r('COMPLETADA', 1), r('AUSENTE', 2), r('COMPLETADA', 3, { servicioId: 's2' })]);
    expect(t.sellos).toBe(1);
  });

  it('un turno que ya dio puntos no es además un sello', () => {
    expect(tarjetaDe(f, [r('COMPLETADA', 1, { datos: { fidelidad: { puntos: 100 } } }), r('COMPLETADA', 2)]).sellos).toBe(1);
  });
});

describe('faltasPendientes', () => {
  it('cuenta los ausentes desde la última vez que vino', () => {
    expect(faltasPendientes([r('AUSENTE', 1), r('COMPLETADA', 2), r('AUSENTE', 3), r('AUSENTE', 4)])).toBe(2);
    expect(faltasPendientes([r('AUSENTE', 1), r('COMPLETADA', 2)])).toBe(0);
  });
});

it('tiempoDicho: semanas si da justo, si no días', () => {
  expect(tiempoDicho(21)).toBe('3 semanas');
  expect(tiempoDicho(7)).toBe('1 semana');
  expect(tiempoDicho(10)).toBe('10 días');
  expect(tiempoDicho(90)).toBe('3 meses');
});

/** Un negocio de Turnos que paga Independiente, con o sin el Avanzado. */
const conPlan = (contratado: boolean) => ({
  business: { findUnique: jest.fn().mockResolvedValue({ industry: 'turnos' }) },
  subscription: { findUnique: jest.fn().mockResolvedValue({ origin: 'PAID', turnosPlan: 'independiente', turnosAvanzado: contratado }) },
});

describe('ReservasAvanzadoService.ajustar', () => {
  const svc = (reservas: ReservaDeCliente[], contratado = true) =>
    new ReservasAvanzadoService({ ...conPlan(contratado), reserva: { findMany: jest.fn().mockResolvedValue(reservas) } } as never);
  const base = { clienteId: 'c1', servicioId: 's1', precio: 10000, sena: 3000, origen: 'TIENDA' as const };

  it('con todo apagado no cambia nada (ni consulta)', async () => {
    const s = svc([]);
    expect(await s.ajustar('b1', null, base)).toEqual({ precio: 10000, sena: 3000, pendiente: false, datos: null, nota: null });
  });

  it('el turno de premio sale gratis y queda marcado como canje', async () => {
    const s = svc([1, 2, 3, 4, 5, 6].map((n) => r('COMPLETADA', n)));
    const a = await s.ajustar('b1', datosCon({ fidelidad: { activa: true } }), base);
    expect(a).toMatchObject({ precio: 0, sena: 0, pendiente: false, datos: { fidelidad: { canje: true, premio: 100, precioLista: 10000 } } });
  });

  it('con descuento, la seña baja en proporción', async () => {
    const s = svc([1, 2, 3].map((n) => r('COMPLETADA', n)));
    const a = await s.ajustar('b1', datosCon({ fidelidad: { activa: true, cada: 4, premio: 50 } }), base);
    expect(a).toMatchObject({ precio: 5000, sena: 1500 });
  });

  it('desde el panel con precio a mano no canjea', async () => {
    const s = svc([1, 2, 3, 4, 5, 6].map((n) => r('COMPLETADA', n)));
    const a = await s.ajustar('b1', datosCon({ fidelidad: { activa: true } }), { ...base, origen: 'PANEL', precioManual: true });
    expect(a.precio).toBe(10000);
  });

  it('quien faltó: a confirmar y con la seña de la regla', async () => {
    const s = svc([r('COMPLETADA', 1), r('AUSENTE', 2)]);
    const a = await s.ajustar('b1', datosCon({ ausencias: { activa: true, senaPct: 50, bloquearTras: 3 } }), { ...base, sena: 0 });
    expect(a).toMatchObject({ pendiente: true, sena: 5000 });
    expect(a.nota).toContain('Faltó sin avisar una vez');
  });

  it('con las faltas del tope ya no reserva sola; desde el panel sí', async () => {
    const faltas = [r('AUSENTE', 1), r('AUSENTE', 2)];
    const cfg = datosCon({ ausencias: { activa: true, bloquearTras: 2 } });
    await expect(svc(faltas).ajustar('b1', cfg, base)).rejects.toBeInstanceOf(ForbiddenException);
    expect((await svc(faltas).ajustar('b1', cfg, { ...base, origen: 'PANEL' })).pendiente).toBe(false);
  });

  it('sin el Avanzado no hay premio aunque la tarjeta haya quedado prendida; la regla de faltas sigue', async () => {
    const atendidos = Array.from({ length: 6 }, (_, i) => r('COMPLETADA', i + 1));
    const tarjeta = datosCon({ fidelidad: { activa: true, cada: 7, premio: 100 } });
    expect((await svc(atendidos).ajustar('b1', tarjeta, base)).precio).toBe(0);
    expect((await svc(atendidos, false).ajustar('b1', tarjeta, base)).precio).toBe(base.precio);
    const falta = [r('AUSENTE', 1)];
    expect((await svc(falta, false).ajustar('b1', datosCon({ ausencias: { activa: true, senaPct: 50, bloquearTras: 3 } }), base)).pendiente).toBe(true);
  });
});

describe('ReservasAvanzadoService.paraVolver', () => {
  const ahora = new Date(Date.UTC(2026, 11, 30, 15));
  const completada = { id: 'r1', clienteId: 'c1', clienteNombre: 'Ana Pérez', clienteTelefono: '3757 123456', servicio: { nombre: 'Service' }, inicio: new Date(Date.UTC(2026, 11, 5, 15)), fecha: '2026-12-05', datos: null };
  const armar = (despues: unknown[], datos: unknown = datosCon({ mantenimiento: { activa: true, dias: { s1: 21 } } }), contratado = true) =>
    new ReservasAvanzadoService({
      ...conPlan(contratado),
      reservaConfig: { findUnique: jest.fn().mockResolvedValue({ datos }), findMany: jest.fn().mockResolvedValue([{ businessId: 'b1', datos }]) },
      reserva: { findMany: jest.fn().mockResolvedValueOnce([completada]).mockResolvedValueOnce(despues) },
    } as never);

  it('le toca a quien no volvió', async () => {
    const l = await armar([]).paraVolver('b1', ahora);
    expect(l).toEqual([expect.objectContaining({ reservaId: 'r1', clienteId: 'c1', servicioNombre: 'Service', dias: 21, avisadoEn: null })]);
  });

  it('no le toca a quien ya tiene otro turno', async () => {
    expect(await armar([{ id: 'r2', clienteId: 'c1', inicio: new Date(Date.UTC(2026, 11, 31, 15)) }]).paraVolver('b1', ahora)).toEqual([]);
  });

  it('sin el Avanzado, nadie (y el disparo de cada 5 minutos lo saltea)', async () => {
    expect(await armar([], undefined, false).paraVolver('b1', ahora)).toEqual([]);
    expect(await armar([], undefined, false).negociosConVolver()).toEqual([]);
    expect(await armar([]).negociosConVolver()).toEqual(['b1']);
  });

  it('dice en qué rubros no se nombra el servicio', async () => {
    const con = (subrubros: string[]) => new ReservasAvanzadoService({ business: { findUnique: jest.fn().mockResolvedValue({ name: 'N', subdomain: 'n', subrubros }) } } as never).negocio('b1');
    expect((await con(['psico']))?.servicioReservado).toBe(true);
    expect((await con(['barberia']))?.servicioReservado).toBe(false);
  });

  it('apagado, nadie', async () => {
    expect(await armar([], datosCon({ mantenimiento: { activa: false, dias: { s1: 21 } } })).paraVolver('b1', ahora)).toEqual([]);
  });
});

describe('WhatsappRecordatoriosService.avisarParaVolver', () => {
  const persona = { reservaId: 'r1', businessId: 'b1', clienteId: 'c1', clienteNombre: 'Ana Pérez', clienteTelefono: '3757 123456', clienteEmail: 'ana@ejemplo.invalid', servicioId: 's1', servicioNombre: 'Service de extensiones', fecha: '2026-12-05', dias: 21, avisadoEn: null };
  const armar = (estado: string | null = 'APPROVED', connected = true) => {
    const avanzado = {
      negociosConVolver: jest.fn().mockResolvedValue(['b1']),
      negocio: jest.fn().mockResolvedValue({ nombre: 'Estudio', subdominio: 'estudio' }),
      paraVolver: jest.fn().mockResolvedValue([persona]),
      marcarAvisado: jest.fn().mockResolvedValue(undefined),
    };
    const whatsapp = { estadoPlantilla: jest.fn().mockResolvedValue(estado && { estado, motivo: null }), enviarPlantilla: jest.fn().mockResolvedValue('wamid'), asegurarPlantilla: jest.fn().mockResolvedValue({ estado: 'PENDING', motivo: null }), estado: jest.fn().mockResolvedValue({ connected }) };
    const avisos = { tocaVolver: jest.fn().mockResolvedValue(true) };
    return { svc: new WhatsappRecordatoriosService({} as never, avisos as never, whatsapp as never, avanzado as never), avanzado, whatsapp, avisos };
  };

  it('a la tarde sale con la plantilla y queda anotado', async () => {
    const { svc, whatsapp, avanzado } = armar();
    expect(await svc.avisarParaVolver(new Date(Date.UTC(2026, 11, 30, 15)))).toEqual({ enviados: 1, fallidos: 0 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('b1', '5493757123456', 'orbita_volver_visita', [
      { type: 'body', parameters: ['Ana', '3 semanas', 'service de extensiones', 'Estudio'].map((text) => ({ type: 'text', text })) },
    ]);
    expect(avanzado.marcarAvisado).toHaveBeenCalledWith('b1', 'r1', true, expect.any(Date));
  });

  it('con la plantilla anterior aprobada sale con esa, y pide la nueva a Meta', async () => {
    const { svc, whatsapp } = armar();
    whatsapp.estadoPlantilla.mockImplementation((_b: string, nombre: string) => Promise.resolve(nombre === 'orbita_volver_turno' ? { estado: 'APPROVED', motivo: null } : null));
    expect(await svc.avisarParaVolver(new Date(Date.UTC(2026, 11, 30, 15)))).toEqual({ enviados: 1, fallidos: 0 });
    expect(whatsapp.asegurarPlantilla).toHaveBeenCalledWith('b1', expect.objectContaining({ name: 'orbita_volver_visita' }));
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('b1', '5493757123456', 'orbita_volver_turno', expect.anything());
  });

  it('en psicología no nombra el servicio', async () => {
    const { svc, whatsapp, avanzado } = armar();
    avanzado.negocio.mockResolvedValue({ nombre: 'Consultorio', subdominio: 'consultorio', servicioReservado: true });
    await svc.avisarParaVolver(new Date(Date.UTC(2026, 11, 30, 15)));
    expect(whatsapp.enviarPlantilla.mock.calls[0][3][0].parameters.map((p: { text: string }) => p.text)).toEqual(['Ana', '3 semanas', 'sesión', 'Consultorio']);
  });

  it('de noche no sale nada', async () => {
    const { svc, whatsapp } = armar();
    expect(await svc.avisarParaVolver(new Date(Date.UTC(2026, 11, 31, 2)))).toEqual({ enviados: 0, fallidos: 0 });
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
  });

  it('sin WhatsApp conectado sale por correo', async () => {
    const { svc, avanzado, whatsapp, avisos } = armar(null, false);
    expect(await svc.avisarParaVolver(new Date(Date.UTC(2026, 11, 30, 15)))).toEqual({ enviados: 1, fallidos: 0 });
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    expect(avisos.tocaVolver).toHaveBeenCalledWith(expect.objectContaining({ clienteEmail: 'ana@ejemplo.invalid' }), '3 semanas');
    expect(avanzado.marcarAvisado).toHaveBeenCalledWith('b1', 'r1', true, expect.any(Date));
  });

  it('por WhatsApp no sale además por correo', async () => {
    const { svc, avisos } = armar();
    await svc.avisarParaVolver(new Date(Date.UTC(2026, 11, 30, 15)));
    expect(avisos.tocaVolver).not.toHaveBeenCalled();
  });

  it('sin la plantilla aprobada no sale ni se anota', async () => {
    const { svc, avanzado } = armar('PENDING');
    await svc.avisarParaVolver(new Date(Date.UTC(2026, 11, 30, 15)));
    expect(avanzado.marcarAvisado).not.toHaveBeenCalled();
  });
});
