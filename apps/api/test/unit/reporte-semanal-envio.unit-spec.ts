import { WeeklyReportsService, resumenCorto } from '../../src/weekly-reports/weekly-reports.service';
import { NOMBRE_REPORTE_SEMANAL, NOMBRE_REPORTE_SEMANAL_TRASLADOS, plantillaPruebaVencida, plantillaReporteSemanal } from '../../src/whatsapp/plantillas';
import type { ReporteSemanalData } from '../../src/weekly-reports/reporte-semanal.types';

function datos(ventas: { total: number; pedidos: number }, visitas: number): ReporteSemanalData {
  return {
    version: 1,
    negocio: { nombre: 'Tienda', logoUrl: null, colorPrimario: null, urlTienda: 'https://tienda.orbita.site' },
    semana: { desde: '2026-11-30', hasta: '2026-12-06' },
    ventas: { ...ventas, ticketPromedio: null, anterior: { total: 0, pedidos: 0 } },
    visitas: { total: visitas, anterior: 0 },
    vistasProductos: { total: 0, anterior: 0 },
    clientesNuevos: 0,
    conversion: null,
    mejorDia: null,
    masVistos: [],
    masVendidos: [],
    miranNoCompran: [],
    sinStockConVistas: [],
    consejos: [],
  };
}

describe('resumenCorto', () => {
  it('arma la frase del medio del mensaje', () => {
    expect(resumenCorto(datos({ total: 120000, pedidos: 6 }, 340))).toBe('vendiste $120.000 en 6 pedidos y entraron 340 personas a tu tienda');
    expect(resumenCorto(datos({ total: 15000, pedidos: 1 }, 1))).toBe('vendiste $15.000 en 1 pedido y entró 1 persona a tu tienda');
    expect(resumenCorto(datos({ total: 0, pedidos: 0 }, 0))).toBe('esta semana no hubo ventas y no entró nadie a tu tienda');
  });
});

describe('plantillaReporteSemanal', () => {
  const p = plantillaReporteSemanal('https://orbita.site');
  const cuerpo = p.components[0] as { text: string; example: { body_text: string[][] } };
  const boton = (p.components[1] as { buttons: { url: string; example: string[] }[] }).buttons[0];

  it('cumple las reglas de Meta: variables con ejemplo y ni al principio ni al final', () => {
    expect(p.name).toBe(NOMBRE_REPORTE_SEMANAL);
    expect(p.category).toBe('UTILITY');
    expect(cuerpo.text.match(/\{\{\d\}\}/g)).toEqual(['{{1}}', '{{2}}']);
    expect(cuerpo.example.body_text[0]).toHaveLength(2);
    expect(cuerpo.text.startsWith('{{')).toBe(false);
    expect(cuerpo.text.trimEnd().endsWith('}}')).toBe(false);
  });

  it('el botón lleva a la página del reporte con el token como variable', () => {
    expect(boton.url).toBe('https://orbita.site/reporte/{{1}}');
    expect(boton.example[0].startsWith('https://orbita.site/reporte/')).toBe(true);
  });
});

describe('las plantillas de Traslados', () => {
  it('no hablan de tienda ni de ventas y cumplen las reglas de Meta', () => {
    for (const p of [plantillaReporteSemanal('https://orbita.site', true), plantillaPruebaVencida(['Quiero pagar', 'No quiero pagar'], true)]) {
      const { text, example } = p.components[0] as { text: string; example: { body_text: string[][] } };
      expect(p.name).toMatch(/^[a-z_]+_traslados$/);
      expect(text).not.toMatch(/tienda|vend|producto|^\{\{|\}\}$/i);
      expect(text.match(/\{\{\d\}\}/g)).toEqual(['{{1}}', '{{2}}']);
      expect(example.body_text[0]).toHaveLength(2);
    }
  });
});

describe('WeeklyReportsService.enviarSemana', () => {
  const EMPRESA = 'empresa-1';
  const negocios = [
    { id: 'n1', name: 'Nébula Moda', businessConfig: { whatsapp: '3757 123456' }, notificationConfig: null },
    { id: 'n2', name: 'Sin WhatsApp', businessConfig: { whatsapp: '15-1234' }, notificationConfig: null },
    { id: 'n3', name: 'Lo apagó', businessConfig: { whatsapp: '3757 654321' }, notificationConfig: { matrix: { reporte_semanal: { panel: true, email: false, whatsapp: false } } } },
    { id: 'n4', name: 'Ya recibe el mail', businessConfig: { whatsapp: null }, notificationConfig: { matrix: { reporte_semanal: { panel: true, email: true } } } },
  ];

  function armar(estadoPlantilla: string | null, conectados: string[] = []) {
    const prisma = {
      business: {
        findFirst: jest.fn().mockResolvedValue({ id: EMPRESA }),
        findMany: jest.fn().mockResolvedValue(negocios),
      },
      member: { findMany: jest.fn().mockResolvedValue([{ email: 'duena@tienda.com' }]) },
      whatsappConnection: { findMany: jest.fn().mockResolvedValue(conectados.map((displayPhone) => ({ displayPhone }))) },
    };
    const whatsapp = {
      estadoPlantilla: jest.fn().mockResolvedValue(estadoPlantilla ? { estado: estadoPlantilla, motivo: null } : null),
      asegurarPlantilla: jest.fn().mockResolvedValue({ estado: 'PENDING', motivo: null }),
      enviarPlantilla: jest.fn().mockResolvedValue('wamid.1'),
    };
    const mail = { sendCustomEmail: jest.fn().mockResolvedValue(true) };
    const servicio = new WeeklyReportsService(prisma as never, whatsapp as never, mail as never);
    jest.spyOn(servicio, 'generar').mockImplementation(async (businessId: string) => ({
      token: `tok-${businessId}`,
      data: datos({ total: 120000, pedidos: 6 }, 340),
    }));
    return { servicio, prisma, whatsapp, mail };
  }

  it('a Traslados le sale la suya solo si está aprobada; si no, la de siempre. Si no se pidió nunca, la pide', async () => {
    for (const [suya, nombre] of [['APPROVED', NOMBRE_REPORTE_SEMANAL_TRASLADOS], ['PENDING', NOMBRE_REPORTE_SEMANAL], [null, NOMBRE_REPORTE_SEMANAL]] as const) {
      const { servicio, prisma, whatsapp } = armar('APPROVED');
      prisma.business.findMany.mockResolvedValue([negocios[0], { ...negocios[0], id: 'n9', industry: 'turismo' }]);
      whatsapp.estadoPlantilla.mockImplementation(async (_e: string, n: string) => (n === NOMBRE_REPORTE_SEMANAL_TRASLADOS ? (suya ? { estado: suya, motivo: null } : null) : { estado: 'APPROVED', motivo: null }));
      await servicio.enviarSemana(new Date('2026-12-07T12:00:00Z'));
      expect(whatsapp.enviarPlantilla.mock.calls.map((c) => c[2])).toEqual([NOMBRE_REPORTE_SEMANAL, nombre]);
      expect(whatsapp.asegurarPlantilla.mock.calls.map((c) => c[1].name)).toEqual(suya ? [] : [NOMBRE_REPORTE_SEMANAL_TRASLADOS]);
    }
  });

  it('con la plantilla aprobada manda por WhatsApp desde la empresa, y el resto por email salvo quien lo apagó o ya recibe el aviso', async () => {
    const { servicio, prisma, whatsapp, mail } = armar('APPROVED');
    const r = await servicio.enviarSemana(new Date('2026-12-07T12:00:00Z'));

    // La empresa no se manda a sí misma ni entra la demo.
    expect(prisma.business.findMany.mock.calls[0][0].where).toMatchObject({ isDemo: false, reservasConfig: { none: {} }, id: { not: EMPRESA } });
    expect(r.reportes).toBe(4);
    expect(Object.keys(r.enlaces)).toEqual(['n1', 'n2', 'n3', 'n4']);
    expect(r.enlaces.n1).toMatch(/\/reporte\/tok-n1$/);

    expect(whatsapp.enviarPlantilla).toHaveBeenCalledTimes(1);
    const [desde, numero, nombre, componentes] = whatsapp.enviarPlantilla.mock.calls[0];
    expect(desde).toBe(EMPRESA);
    expect(numero).toBe('5493757123456');
    expect(nombre).toBe(NOMBRE_REPORTE_SEMANAL);
    expect(JSON.stringify(componentes)).toContain('tok-n1');
    expect(JSON.stringify(componentes)).toContain('Nébula Moda');

    // n2: celular que no se entiende → email. n3: lo apagó → nada. n4: ya le llega el aviso por email → nada.
    expect(mail.sendCustomEmail).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ porWhatsapp: 1, porEmail: 1, sinCanal: 0, plantilla: 'APPROVED' });
    // La semana que terminó: del lunes 30/11.
    expect(servicio.generar).toHaveBeenCalledWith('n1', '2026-11-30');
  });

  it('sin plantilla todavía la crea, y esa semana sale todo por email', async () => {
    const { servicio, whatsapp, mail } = armar(null);
    const r = await servicio.enviarSemana(new Date('2026-12-07T12:00:00Z'));

    expect(whatsapp.asegurarPlantilla).toHaveBeenCalledWith(EMPRESA, expect.objectContaining({ name: NOMBRE_REPORTE_SEMANAL }));
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    expect(r.plantilla).toBe('PENDING');
    expect(mail.sendCustomEmail).toHaveBeenCalledTimes(2); // n1 y n2
    expect(mail.sendCustomEmail.mock.calls[0][2]).toContain('/reporte/tok-n1');
  });

  it('no le escribe por WhatsApp a un número que una tienda tiene conectado a Orbi (se contestarían los bots)', async () => {
    const { servicio, whatsapp } = armar('APPROVED', ['+54 9 3757 12-3456']);
    const r = await servicio.enviarSemana(new Date('2026-12-07T12:00:00Z'));
    expect(whatsapp.enviarPlantilla).not.toHaveBeenCalled();
    expect(r.porEmail).toBe(2);
  });

  it('prepararPlantilla pide a Meta la de siempre y la de Traslados una sola vez, aunque después la rechacen', async () => {
    const nueva = armar(null);
    expect(await nueva.servicio.prepararPlantilla()).toBe('PENDING');
    expect(nueva.whatsapp.asegurarPlantilla.mock.calls.map((c) => c[1].name).sort()).toEqual([NOMBRE_REPORTE_SEMANAL, NOMBRE_REPORTE_SEMANAL_TRASLADOS]);
    const rechazada = armar('REJECTED');
    expect(await rechazada.servicio.prepararPlantilla()).toBe('REJECTED');
    expect(rechazada.whatsapp.asegurarPlantilla).not.toHaveBeenCalled();
  });

  it('si Meta rechaza el envío, cae al email', async () => {
    const { servicio, whatsapp, mail } = armar('APPROVED');
    whatsapp.enviarPlantilla.mockRejectedValueOnce(new Error('(#131026) Message undeliverable'));
    const r = await servicio.enviarSemana(new Date('2026-12-07T12:00:00Z'));
    expect(r.porWhatsapp).toBe(0);
    expect(r.porEmail).toBe(2);
    expect(mail.sendCustomEmail).toHaveBeenCalledTimes(2);
  });
});
