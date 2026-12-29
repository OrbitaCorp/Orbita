import { AvisoPagoWhatsappService } from '../../src/marketing/whatsapp-ventas/aviso-pago.service';
import { SubscriptionsService } from '../../src/subscriptions/subscriptions.service';
import { mensajePagarPlan, plantillaPagarPlan } from '../../src/whatsapp/plantillas';

const EMPRESA = 'empresa';
const TIENDA = 'tienda-1';
const VENCE = new Date('2027-01-02T23:00:00Z');
const DE_DIA = new Date('2027-01-02T15:00:00Z'); // 12:00 en Argentina
const LINK = 'https://orbita.site/activar/dGllbmRh.firma_123-x';

function armar(o: {
  estado?: string | null; duenosActivo?: boolean; alta?: string; vinculados?: string[]; deAtencion?: string | null; conectados?: string[];
  pago?: Record<string, unknown> | null; intentos?: { ok: boolean | null }[]; tomado?: boolean; viejo?: boolean; tienda?: string;
} = {}) {
  const prisma = {
    cronRun: {
      findMany: jest.fn().mockResolvedValue(o.intentos ?? []),
      createMany: jest.fn().mockResolvedValue({ count: o.tomado ? 0 : 1 }),
      update: jest.fn().mockResolvedValue({}),
    },
    altaWhatsapp: { findFirst: jest.fn().mockResolvedValue(o.alta ? { waId: o.alta } : null) },
    whatsappPlantillaEnviada: { findFirst: jest.fn().mockResolvedValue(o.viejo ? { id: 'x' } : null) },
    whatsappOwnerNumber: { findMany: jest.fn().mockResolvedValue((o.vinculados ?? []).map((waId) => ({ waId }))) },
    whatsappConnection: { findMany: jest.fn().mockResolvedValue((o.conectados ?? []).map((displayPhone) => ({ displayPhone }))) },
  };
  const whatsapp = {
    estadoPlantilla: jest.fn().mockResolvedValue(o.estado === null ? null : { estado: o.estado ?? 'APPROVED', motivo: null }),
    asegurarPlantilla: jest.fn().mockResolvedValue({ estado: 'PENDING', motivo: null }),
    enviarPlantilla: jest.fn().mockResolvedValue('wamid.1'),
  };
  const suscripciones = {
    porPagarAMano: jest.fn().mockResolvedValue([{ businessId: o.tienda ?? TIENDA, vence: VENCE, whatsapp: o.deAtencion === undefined ? '3757 123456' : o.deAtencion }]),
    rescatarActivacionesPendientes: jest.fn().mockResolvedValue(0),
    comoPagar: jest.fn().mockResolvedValue(o.pago === null ? null : { nombre: 'Nébula Moda', esPrueba: false, alDia: false, pausada: false, vence: VENCE, hasta: new Date('2027-01-09T23:00:00Z'), link: LINK, turnos: false, ...o.pago }),
  };
  const ventas = { negocioId: jest.fn().mockResolvedValue(EMPRESA), duenosPorEsteNumero: jest.fn().mockResolvedValue(o.duenosActivo ?? true) };
  return { svc: new AvisoPagoWhatsappService(prisma as never, whatsapp as never, suscripciones as never, ventas as never), prisma, whatsapp, suscripciones };
}

describe('la plantilla "Pagar ahora"', () => {
  it('cumple las reglas de Meta: no empieza ni termina con un dato, y el ejemplo trae todos', () => {
    const [cuerpo, botones] = plantillaPagarPlan('https://orbita.site').components as unknown as [{ text: string; example: { body_text: string[][] } }, { buttons: { url: string; example: string[] }[] }];
    expect(cuerpo.text).not.toMatch(/^\{\{|\}\}\.?$/);
    expect(cuerpo.text.match(/\{\{\d\}\}/g)).toEqual(['{{1}}', '{{2}}', '{{3}}']);
    expect(cuerpo.example.body_text[0]).toHaveLength(3);
    expect(botones.buttons[0].url).toBe('https://orbita.site/activar/{{1}}');
    expect(botones.buttons[0].example[0]).toMatch(/^https:\/\/orbita\.site\/activar\/.+/);
  });

  it('en el botón va solo el final del link, y no dice "tienda"', () => {
    const m = mensajePagarPlan({ negocio: 'Barbería Sur', vence: '2 de enero', hasta: '9 de enero', link: LINK });
    expect(m.componentes[1].parameters[0].text).toBe('dGllbmRh.firma_123-x');
    expect(m.texto).toContain('Barbería Sur, con vencimiento el 2 de enero');
    expect(m.texto).not.toMatch(/tienda/i);
  });
});

describe('AvisoPagoWhatsappService', () => {
  it('le manda al dueño su link, con cuándo vence y hasta cuándo queda online, y lo deja anotado', async () => {
    const t = armar();
    expect(await t.svc.avisar(DE_DIA)).toEqual({ enviados: 1, plantilla: 'APPROVED' });
    const [negocio, numero, nombre, componentes] = t.whatsapp.enviarPlantilla.mock.calls[0];
    expect([negocio, numero, nombre]).toEqual([EMPRESA, '5493757123456', 'orbita_pagar_plan']);
    expect(componentes[0].parameters.map((p: { text: string }) => p.text)).toEqual(['Nébula Moda', '2 de enero', '9 de enero']);
    expect(t.prisma.cronRun.createMany.mock.calls[0][0].data[0]).toEqual({ job: 'aviso-pago', runKey: `${TIENDA}:${VENCE.toISOString()}:1` });
    expect(t.prisma.cronRun.update.mock.calls[0][0].data).toMatchObject({ ok: true });
  });

  it('prefiere el celular del dueño (con el que creó la tienda, o el vinculado) al de atención', async () => {
    const casos: [Parameters<typeof armar>[0], string][] = [
      [{ alta: '595981111222', vinculados: ['5493757999888'] }, '595981111222'],
      [{ vinculados: ['5493757999888'] }, '5493757999888'],
      [{ alta: '5493757000111', conectados: ['+54 9 3757 00-0111'] }, '5493757123456'],
    ];
    for (const [o, numero] of casos) {
      const t = armar(o);
      await t.svc.avisar(DE_DIA);
      expect(t.whatsapp.enviarPlantilla.mock.calls[0][1]).toBe(numero);
    }
  });

  it('la primera vez pide la plantilla y no manda nada hasta que Meta la aprueba', async () => {
    const t = armar({ estado: null });
    expect(await t.svc.avisar(DE_DIA)).toEqual({ enviados: 0, plantilla: 'PENDING' });
    expect(t.whatsapp.asegurarPlantilla.mock.calls[0][1].name).toBe('orbita_pagar_plan');
    expect(t.suscripciones.porPagarAMano).not.toHaveBeenCalled();
  });

  it('no escribe a quien ya pagó, está pausado, cambió de fecha o no tiene número; ni de noche, ni a la empresa', async () => {
    const casos: [ReturnType<typeof armar>, Date][] = [
      [armar({ pago: { alDia: true } }), DE_DIA],
      [armar({ pago: { pausada: true } }), DE_DIA],
      [armar({ pago: { vence: new Date('2027-02-02T23:00:00Z') } }), DE_DIA],
      [armar({ pago: null }), DE_DIA],
      [armar({ deAtencion: null }), DE_DIA],
      [armar({ conectados: ['3757 123456'] }), DE_DIA],
      [armar({ duenosActivo: false }), DE_DIA],
      [armar({ tienda: EMPRESA }), DE_DIA],
      [armar({ viejo: true }), DE_DIA],
      [armar(), new Date('2027-01-02T11:59:00Z')],
      [armar(), new Date('2027-01-03T00:00:00Z')],
    ];
    for (const [t, cuando] of casos) {
      expect((await t.svc.avisar(cuando)).enviados).toBe(0);
      expect(t.whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    }
  });

  it('uno solo por vencimiento: ni si ya salió, ni si quedó a medias, ni si lo tomó otra corrida', async () => {
    for (const o of [{ intentos: [{ ok: true }] }, { intentos: [{ ok: null }] }, { tomado: true }]) {
      const t = armar(o);
      expect((await t.svc.avisar(DE_DIA)).enviados).toBe(0);
      expect(t.whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    }
  });

  it('si Meta falla lo anota y lo reintenta, hasta tres veces', async () => {
    const t = armar();
    t.whatsapp.enviarPlantilla.mockRejectedValue(new Error('Meta caído'));
    expect((await t.svc.avisar(DE_DIA)).enviados).toBe(0);
    expect(t.prisma.cronRun.update.mock.calls[0][0].data).toMatchObject({ ok: false });
    const segundo = armar({ intentos: [{ ok: false }] });
    expect((await segundo.svc.avisar(DE_DIA)).enviados).toBe(1);
    expect(segundo.prisma.cronRun.createMany.mock.calls[0][0].data[0].runKey).toMatch(/:2$/);
    expect((await armar({ intentos: [{ ok: false }, { ok: false }, { ok: false }] }).svc.avisar(DE_DIA)).enviados).toBe(0);
  });
});

describe('a quién le toca pagar a mano', () => {
  it('la cortesía desde el día antes, la suscripción sin débito recién vencida, y nadie con débito automático', async () => {
    const findMany = jest.fn().mockResolvedValue([{ businessId: TIENDA, currentPeriodEnd: VENCE, business: { businessConfig: null } }]);
    const lista = await SubscriptionsService.prototype.porPagarAMano.call({ prisma: { subscription: { findMany } } } as never, DE_DIA);
    expect(lista).toEqual([{ businessId: TIENDA, vence: VENCE, whatsapp: null }]);
    const { where } = findMany.mock.calls[0][0];
    expect(where.mpPreapprovalId).toBeNull();
    expect(where.business).toEqual({ deletedAt: null, cancelledAt: null, isDemo: false, isTest: false });
    const hasta = (origin: string) => where.OR.find((x: { origin: string }) => x.origin === origin).currentPeriodEnd.lte.getTime();
    expect(hasta('COMP') - DE_DIA.getTime()).toBe(86_400_000);
    expect(hasta('PAID')).toBe(DE_DIA.getTime());
  });
});
