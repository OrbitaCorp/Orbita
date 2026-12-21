// El recordatorio de reservas por WhatsApp: la plantilla en la cuenta del negocio, su revisión en Meta, el envío y el
// email de respaldo.
import { BadRequestException } from '@nestjs/common';
import { WhatsappService } from '../../src/whatsapp/whatsapp.service';
import { WhatsappRecordatoriosService } from '../../src/whatsapp/whatsapp-recordatorios.service';
import { ReservasRecordatoriosService } from '../../src/reservas/reservas-recordatorios.service';
import { ReservasCatalogoService } from '../../src/reservas/reservas-catalogo.service';
import {
  componentesRecordatorio, componentesRecordatorioConBotones, limpiarParametro, nombreRecordatorio, numeroWhatsApp, plantillaRecordatorio, plantillaRecordatorioConBotones,
} from '../../src/whatsapp/plantillas';

describe('la plantilla de recordatorio', () => {
  it('una por módulo, en minúsculas, de categoría utilidad y en español de Argentina', () => {
    expect(['TURNOS', 'ALQUILERES', 'GIMNASIO'].map((m) => nombreRecordatorio(m as never))).toEqual(['orbita_recordatorio_turno', 'orbita_recordatorio_reserva', 'orbita_recordatorio_clase']);
    const p = plantillaRecordatorio('TURNOS', 'norte');
    expect(p).toMatchObject({ name: 'orbita_recordatorio_turno', language: 'es_AR', category: 'UTILITY' });
  });

  it('cumple las reglas de Meta: variables con ejemplo, ni al principio ni al final; el botón va al enlace del turno', () => {
    const [body, botones] = plantillaRecordatorio('TURNOS', 'norte').components as unknown as [{ text: string; example: { body_text: string[][] } }, { buttons: { type: string; url: string; example: string[] }[] }];
    expect(body.text.match(/\{\{\d\}\}/g)).toEqual(['{{1}}', '{{2}}', '{{3}}']);
    expect(body.text.startsWith('{{')).toBe(false);
    expect(body.text.trim().endsWith('}}')).toBe(false);
    expect(body.example.body_text[0]).toHaveLength(3);
    expect(botones.buttons[0]).toMatchObject({ type: 'URL', url: 'https://norte.orbita.site/mi-turno/{{1}}' });
    expect(botones.buttons[0].example[0]).toMatch(/^https:\/\/norte\.orbita\.site\/mi-turno\/\w+$/);
    expect((plantillaRecordatorio('ALQUILERES', 'canchas').components[1] as { buttons: { url: string }[] }).buttons[0].url).toBe('https://canchas.orbita.site/mi-reserva/{{1}}');
  });

  it('los valores van sin saltos de línea ni espacios de más, y nunca vacíos', () => {
    expect(limpiarParametro('Corte\ncon   Martín\t')).toBe('Corte con Martín');
    expect(limpiarParametro('   ')).toBe('-');
    expect(componentesRecordatorio({ nombre: 'Ana', negocio: 'Norte', queYCuando: 'Corte, mañana', token: 'tok' })).toEqual([
      { type: 'body', parameters: [{ type: 'text', text: 'Ana' }, { type: 'text', text: 'Norte' }, { type: 'text', text: 'Corte, mañana' }] },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: 'tok' }] },
    ]);
  });

  it('Turnos tiene además la de botones: Confirmo, Cambiar horario y Cancelar turno, cada uno con la reserva en su payload', () => {
    const p = plantillaRecordatorioConBotones('TURNOS');
    expect(p).toMatchObject({ name: 'orbita_recordatorio_turno_botones', language: 'es_AR', category: 'UTILITY' });
    const [body, botones] = p.components as unknown as [{ text: string; example: { body_text: string[][] } }, { buttons: { type: string; text: string }[] }];
    expect(body.text.match(/\{\{\d\}\}/g)).toEqual(['{{1}}', '{{2}}', '{{3}}']);
    expect(body.text.startsWith('{{')).toBe(false);
    expect(body.text.trim().endsWith('}}')).toBe(false);
    expect(botones.buttons).toEqual([{ type: 'QUICK_REPLY', text: 'Confirmo' }, { type: 'QUICK_REPLY', text: 'Cambiar horario' }, { type: 'QUICK_REPLY', text: 'Cancelar turno' }]);
    expect(botones.buttons.every((b) => b.text.length <= 25)).toBe(true);
    expect(componentesRecordatorioConBotones({ nombre: 'Ana', negocio: 'Norte', queYCuando: 'Corte, mañana', reservaId: 'r1' }).slice(1)).toEqual([
      { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: 't:a:r1' }] },
      { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: 't:r:r1' }] },
      { type: 'button', sub_type: 'quick_reply', index: '2', parameters: [{ type: 'payload', payload: 't:c:r1' }] },
    ]);
  });

  it('el número se lee como en el panel; si no se puede, null', () => {
    expect(['11 5555-0101', '+54 9 11 5555 0101', '54 11 5555 0101', '0376 442-1234'].map(numeroWhatsApp)).toEqual(['5491155550101', '5491155550101', '5491155550101', '5493764421234']);
    expect(['5555-0101', '011 15 5555 0101', '+1 415 555 0101', null].map(numeroWhatsApp)).toEqual([null, null, null, null]);
  });
});

describe('WhatsappService: la plantilla en la cuenta del negocio', () => {
  const CRED = [{ phone_number_id: 'ph1', waba_id: 'waba1', access_token: 'tok' }];
  function armar(o: { fila?: object | null; meta?: (url: string, init?: RequestInit) => object | Promise<object>; pendientes?: object[]; cred?: object[] } = {}) {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue(o.cred ?? CRED),
      business: { findUnique: jest.fn().mockResolvedValue({ subdomain: 'norte' }) },
      whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ wabaId: 'waba1', status: 'ACTIVE' }) },
      whatsappPlantilla: {
        findUnique: jest.fn().mockResolvedValue(o.fila === undefined ? null : o.fila),
        upsert: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue(o.pendientes ?? []),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const llamadas: { url: string; init?: RequestInit }[] = [];
    jest.spyOn(global, 'fetch').mockImplementation((async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init });
      const r = await (o.meta ?? (() => ({ id: 'tpl1', status: 'PENDING' })))(url, init);
      const error = (r as { error?: unknown }).error;
      return { ok: !error, status: error ? 400 : 200, json: async () => r } as Response;
    }) as never);
    const svc = new WhatsappService(prisma as never, { get: (k: string) => ({ WHATSAPP_TOKEN_KEY: 'k' } as Record<string, string>)[k] } as never);
    return { svc, prisma, llamadas };
  }
  afterEach(() => jest.restoreAllMocks());

  it('la crea en la cuenta conectada con el subdominio del negocio y guarda cómo va', async () => {
    const { svc, prisma, llamadas } = armar();
    await expect(svc.asegurarPlantillaRecordatorio('b1', 'ALQUILERES')).resolves.toEqual({ estado: 'PENDING', motivo: null });
    expect(llamadas[0].url).toMatch(/\/waba1\/message_templates$/);
    expect(JSON.parse(String(llamadas[0].init?.body))).toMatchObject({ name: 'orbita_recordatorio_reserva', category: 'UTILITY' });
    expect(prisma.whatsappPlantilla.upsert.mock.calls[0][0]).toMatchObject({
      where: { businessId_wabaId_nombre: { businessId: 'b1', wabaId: 'waba1', nombre: 'orbita_recordatorio_reserva' } },
      create: { businessId: 'b1', wabaId: 'waba1', metaId: 'tpl1', estado: 'PENDING', idioma: 'es_AR' },
    });
  });

  it('en Turnos pide la de botones; mientras Meta la revisa, el estado es el de la de antes si estaba aprobada', async () => {
    const { svc, prisma, llamadas } = armar();
    const filas: Record<string, object | null> = { orbita_recordatorio_turno: { estado: 'APPROVED', motivo: null }, orbita_recordatorio_turno_botones: null };
    prisma.whatsappPlantilla.findUnique.mockImplementation((async (q: { where: { businessId_wabaId_nombre: { nombre: string } } }) => filas[q.where.businessId_wabaId_nombre.nombre] ?? null) as never);
    prisma.whatsappPlantilla.upsert.mockImplementation((async () => { filas.orbita_recordatorio_turno_botones = { estado: 'PENDING', motivo: null }; return {}; }) as never);
    await expect(svc.asegurarPlantillaRecordatorio('b1', 'TURNOS')).resolves.toEqual({ estado: 'APPROVED', motivo: null });
    expect(JSON.parse(String(llamadas[0].init?.body))).toMatchObject({ name: 'orbita_recordatorio_turno_botones' });
    filas.orbita_recordatorio_turno_botones = { estado: 'APPROVED', motivo: null };
    filas.orbita_recordatorio_turno = null;
    await expect(svc.estadoPlantillaRecordatorio('b1', 'TURNOS')).resolves.toEqual({ estado: 'APPROVED', motivo: null });
    filas.orbita_recordatorio_turno_botones = { estado: 'REJECTED', motivo: 'X' };
    await expect(svc.estadoPlantillaRecordatorio('b1', 'TURNOS')).resolves.toEqual({ estado: 'REJECTED', motivo: 'X' });
  });

  it('si ya está (y no fue rechazada) no la vuelve a crear; una rechazada se vuelve a pedir', async () => {
    const ya = armar({ fila: { estado: 'APPROVED', motivo: null } });
    await expect(ya.svc.asegurarPlantillaRecordatorio('b1', 'TURNOS')).resolves.toEqual({ estado: 'APPROVED', motivo: null });
    expect(ya.llamadas).toHaveLength(0);
    const rechazada = armar({ fila: { estado: 'REJECTED', motivo: 'INVALID_FORMAT' } });
    await rechazada.svc.asegurarPlantillaRecordatorio('b1', 'ALQUILERES');
    expect(rechazada.llamadas).toHaveLength(1);
  });

  it('si Meta ya la tenía en la cuenta, toma esa', async () => {
    const { svc, prisma } = armar({ meta: (url, init) => (init?.method === 'POST' ? { error: { message: 'ya existe', code: 100 } } : { data: [{ id: 'tpl9', name: 'orbita_recordatorio_reserva', status: 'APPROVED', language: 'es_AR' }] }) });
    await expect(svc.asegurarPlantillaRecordatorio('b1', 'ALQUILERES')).resolves.toEqual({ estado: 'APPROVED', motivo: null });
    expect(prisma.whatsappPlantilla.upsert.mock.calls[0][0].create).toMatchObject({ metaId: 'tpl9', estado: 'APPROVED' });
  });

  it('sin WhatsApp conectado no se puede crear, sin descifrar nada', async () => {
    const { svc } = armar({ cred: [] });
    await expect(svc.asegurarPlantillaRecordatorio('b1', 'TURNOS')).rejects.toBeInstanceOf(BadRequestException);
    const sinConexion = armar();
    sinConexion.prisma.whatsappConnection.findUnique.mockResolvedValue(null as never);
    await expect(sinConexion.svc.asegurarPlantillaRecordatorio('b1', 'TURNOS')).rejects.toBeInstanceOf(BadRequestException);
    expect(sinConexion.prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('pregunta a Meta por las que están en revisión y guarda el estado y el motivo; una de otra cuenta no se toca', async () => {
    const { svc, prisma } = armar({
      pendientes: [{ id: 'p1', businessId: 'b1', wabaId: 'waba1', nombre: 'orbita_recordatorio_turno', metaId: 'tpl1', estado: 'PENDING' }, { id: 'p2', businessId: 'b1', wabaId: 'vieja', nombre: 'orbita_recordatorio_turno', metaId: 'tplX', estado: 'PENDING' }],
      meta: () => ({ status: 'REJECTED', rejected_reason: 'INVALID_FORMAT' }),
    });
    await expect(svc.revisarPlantillasPendientes(new Date('2026-12-03T12:00:00Z'))).resolves.toEqual({ revisadas: 2, cambiaron: 1 });
    expect(prisma.whatsappPlantilla.update).toHaveBeenCalledTimes(1);
    expect(prisma.whatsappPlantilla.update.mock.calls[0][0]).toMatchObject({ where: { id: 'p1' }, data: { estado: 'REJECTED', motivo: 'INVALID_FORMAT' } });
  });

  it('«ver si ya la aprobó» le pregunta a Meta en el momento y guarda la respuesta', async () => {
    const { svc, prisma, llamadas } = armar({
      fila: { id: 'p1', businessId: 'b1', wabaId: 'waba1', nombre: 'orbita_aviso', metaId: 'tpl1', estado: 'PENDING', motivo: null },
      meta: () => ({ status: 'APPROVED' }),
    });
    await expect(svc.revisarPlantillaAhora('b1', 'orbita_aviso')).resolves.toEqual({ estado: 'APPROVED', motivo: null });
    expect(llamadas[0].url).toMatch(/\/tpl1\?fields=status,rejected_reason/);
    expect(prisma.whatsappPlantilla.update.mock.calls[0][0]).toMatchObject({ where: { id: 'p1' }, data: { estado: 'APPROVED' } });
  });

  it('«ver si ya la aprobó» no le pregunta a Meta si ya está decidida', async () => {
    const { svc, llamadas } = armar({ fila: { id: 'p1', businessId: 'b1', wabaId: 'waba1', nombre: 'orbita_aviso', metaId: 'tpl1', estado: 'APPROVED', motivo: null } });
    await expect(svc.revisarPlantillaAhora('b1', 'orbita_aviso')).resolves.toEqual({ estado: 'APPROVED', motivo: null });
    expect(llamadas).toHaveLength(0);
  });

  it('manda la plantilla al número, sin mirar la ventana de 24 h', async () => {
    const { svc, llamadas } = armar({ meta: () => ({ messages: [{ id: 'wamid.1' }] }) });
    await expect(svc.enviarPlantilla('b1', '5491155550101', 'orbita_recordatorio_turno', [{ type: 'body', parameters: [] }])).resolves.toBe('wamid.1');
    expect(llamadas[0].url).toMatch(/\/ph1\/messages$/);
    expect(JSON.parse(String(llamadas[0].init?.body))).toMatchObject({ to: '5491155550101', type: 'template', template: { name: 'orbita_recordatorio_turno', language: { code: 'es_AR' } } });
  });
});

describe('WhatsappRecordatoriosService', () => {
  const AHORA = new Date('2026-12-03T15:00:00Z');
  const hs = (n: number) => new Date(AHORA.getTime() + n * 3_600_000);
  const reserva = (id: string, extra: object = {}) => ({
    id, businessId: 'b1', inicio: hs(20), createdAt: hs(-72), clienteNombre: 'Ana', clienteTelefono: '11 5555-0101', clienteEmail: 'ana@example.com', tokenAcceso: `tok-${id}`, recurso: { nombre: 'Martín' }, ...extra,
  });
  function armar(o: { estado?: string | null; botones?: string | null; reservas?: object[]; enviar?: jest.Mock } = {}) {
    const recordatorios = {
      configsCon: jest.fn().mockResolvedValue([{ businessId: 'b1', modulo: 'TURNOS', recordatorioHoras: 24 }]),
      pendientesDe: jest.fn().mockResolvedValue(o.reservas ?? [reserva('r1')]),
      reclamar: jest.fn().mockResolvedValue(true),
    };
    const avisos = { datosDelRecordatorio: jest.fn().mockResolvedValue({ negocio: 'Norte', subdomain: 'norte', queYCuando: 'Corte con Martín, viernes' }), recordatorio: jest.fn().mockResolvedValue(undefined) };
    const whatsapp = {
      estadoPlantilla: jest.fn().mockImplementation(async (_b: string, nombre: string) => {
        const estado = nombre.endsWith('_botones') ? (o.botones ?? null) : o.estado === null ? null : (o.estado ?? 'APPROVED');
        return estado ? { estado, motivo: null } : null;
      }),
      asegurarPlantilla: jest.fn().mockResolvedValue({ estado: 'PENDING', motivo: null }),
      enviarPlantilla: o.enviar ?? jest.fn().mockResolvedValue('wamid'),
    };
    return { svc: new WhatsappRecordatoriosService(recordatorios as never, avisos as never, whatsapp as never), recordatorios, avisos, whatsapp };
  }

  it('con la plantilla aprobada y un celular que se lee, sale por WhatsApp con los datos de la reserva', async () => {
    const { svc, whatsapp, avisos } = armar();
    await expect(svc.enviarPendientes(AHORA)).resolves.toEqual({ porWhatsapp: 1, porEmail: 0, sinCanal: 0, salteados: 0 });
    expect(whatsapp.enviarPlantilla).toHaveBeenCalledWith('b1', '5491155550101', 'orbita_recordatorio_turno', [
      { type: 'body', parameters: [{ type: 'text', text: 'Ana' }, { type: 'text', text: 'Norte' }, { type: 'text', text: 'Corte con Martín, viernes' }] },
      { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: 'tok-r1' }] },
    ]);
    expect(avisos.recordatorio).not.toHaveBeenCalled();
    // Ya tenía la de antes: la de botones se pide sola, una vez.
    expect(whatsapp.asegurarPlantilla).toHaveBeenCalledTimes(1);
    expect(whatsapp.asegurarPlantilla.mock.calls[0][1]).toMatchObject({ name: 'orbita_recordatorio_turno_botones' });
  });

  it('con la de botones aprobada sale esa, con la reserva en cada botón; en revisión sigue la de antes', async () => {
    const conBotones = armar({ botones: 'APPROVED' });
    await expect(conBotones.svc.enviarPendientes(AHORA)).resolves.toMatchObject({ porWhatsapp: 1 });
    expect(conBotones.whatsapp.enviarPlantilla).toHaveBeenCalledWith('b1', '5491155550101', 'orbita_recordatorio_turno_botones', componentesRecordatorioConBotones({ nombre: 'Ana', negocio: 'Norte', queYCuando: 'Corte con Martín, viernes', reservaId: 'r1' }));
    expect(conBotones.whatsapp.asegurarPlantilla).not.toHaveBeenCalled();
    const enRevision = armar({ botones: 'PENDING' });
    await enRevision.svc.enviarPendientes(AHORA);
    expect((enRevision.whatsapp.enviarPlantilla as jest.Mock).mock.calls[0][2]).toBe('orbita_recordatorio_turno');
    expect(enRevision.whatsapp.asegurarPlantilla).not.toHaveBeenCalled();
  });

  it('con la plantilla en revisión, rechazada o sin crear, sale por email', async () => {
    for (const estado of ['PENDING', 'REJECTED', null]) {
      const { svc, whatsapp, avisos } = armar({ estado });
      await expect(svc.enviarPendientes(AHORA)).resolves.toMatchObject({ porWhatsapp: 0, porEmail: 1 });
      expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
      expect(avisos.recordatorio).toHaveBeenCalledTimes(1);
    }
  });

  it('un teléfono que no se lee va por email; sin email tampoco, no sale', async () => {
    const { svc } = armar({ reservas: [reserva('r1', { clienteTelefono: '5555-0101' }), reserva('r2', { clienteTelefono: null, clienteEmail: null })] });
    await expect(svc.enviarPendientes(AHORA)).resolves.toEqual({ porWhatsapp: 0, porEmail: 1, sinCanal: 1, salteados: 0 });
  });

  it('si Meta rechaza el envío, sale por email', async () => {
    const { svc, avisos } = armar({ enviar: jest.fn().mockRejectedValue(new Error('131026')) });
    await expect(svc.enviarPendientes(AHORA)).resolves.toMatchObject({ porWhatsapp: 0, porEmail: 1 });
    expect(avisos.recordatorio).toHaveBeenCalledTimes(1);
  });

  it('una ya reclamada por otra corrida no sale; la reservada sobre la hora se saltea', async () => {
    const otra = armar();
    otra.recordatorios.reclamar.mockResolvedValue(false);
    await expect(otra.svc.enviarPendientes(AHORA)).resolves.toEqual({ porWhatsapp: 0, porEmail: 0, sinCanal: 0, salteados: 0 });
    const sobreLaHora = armar({ reservas: [reserva('r1', { inicio: hs(3), createdAt: hs(-1) })] });
    await expect(sobreLaHora.svc.enviarPendientes(AHORA)).resolves.toEqual({ porWhatsapp: 0, porEmail: 0, sinCanal: 0, salteados: 1 });
  });

  it('busca por WhatsApp las que tienen teléfono o email', async () => {
    const prisma = { reserva: { findMany: jest.fn().mockResolvedValue([]) } };
    await new ReservasRecordatoriosService(prisma as never, {} as never).pendientesDe({ businessId: 'b1', modulo: 'TURNOS', recordatorioHoras: 24 }, 'WHATSAPP', AHORA);
    expect(prisma.reserva.findMany.mock.calls[0][0].where).toMatchObject({ OR: [{ clienteTelefono: { not: null } }, { clienteEmail: { not: null } }] });
  });
});

describe('elegir el recordatorio por WhatsApp', () => {
  const guardar = (status: string | null) => {
    const prisma = {
      whatsappConnection: { findUnique: jest.fn().mockResolvedValue(status ? { status } : null) },
      reservaConfig: { findUnique: jest.fn().mockResolvedValue({ id: 'c1' }), update: jest.fn().mockResolvedValue({ id: 'c1' }), create: jest.fn() },
    };
    return new ReservasCatalogoService(prisma as never).guardarConfig('b1', 'm1', { modulo: 'TURNOS', recordatorioCanal: 'WHATSAPP' } as never);
  };
  it('pide la cuenta de WhatsApp conectada', async () => {
    await expect(guardar(null)).rejects.toBeInstanceOf(BadRequestException);
    await expect(guardar('DISCONNECTED')).rejects.toBeInstanceOf(BadRequestException);
    await expect(guardar('ACTIVE')).resolves.toEqual({ id: 'c1' });
  });
});
