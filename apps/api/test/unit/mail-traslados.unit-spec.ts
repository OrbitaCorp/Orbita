import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { MailService } from '../../src/mail/mail.service';
import { MAIL_PREVIEW_FIXTURES } from '../../src/mail/mail-preview.fixtures';
import { consejosPara, resumenCorto } from '../../src/weekly-reports/weekly-reports.service';
import { mejorasPara, mensajeDeMejoras } from '../../src/weekly-reports/mejoras-de-la-tienda';
import { ETAPAS } from '../../src/platform/seguimiento/etapas';
import { MENSAJES_SEGUIMIENTO, mensajeSeguimiento, respuestaDelSeguimiento } from '../../src/whatsapp/plantillas-seguimiento';
import { NotificationsService } from '../../src/notifications/notifications.service';
import type { ReporteSemanalData } from '../../src/weekly-reports/reporte-semanal.types';

// A un negocio de Traslados los correos automáticos le hablan de su «página», no de una «tienda». A una tienda, igual que siempre.

function armar(industry: string) {
  const config = { get: (k: string) => (k === 'RESEND_API_KEY' ? 're_prueba' : undefined) } as any;
  const prisma = {
    business: { findUnique: jest.fn().mockResolvedValue({ isDemo: false, industry, name: 'Iguazú' }) },
    storefrontConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    businessConfig: { findUnique: jest.fn().mockResolvedValue(null) },
    emailLog: { create: jest.fn().mockResolvedValue({}) },
  } as any;
  const svc = new MailService(config, prisma);
  const send = jest.fn().mockResolvedValue({ error: null });
  (svc as any)._resend = { emails: { send } };
  (svc as any).logger = { warn: jest.fn(), error: jest.fn(), log: jest.fn() };
  return { svc, send };
}

const meta = { businessId: 'n1' };
const visible = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// Los correos que le llegan al dueño o a su equipo en cualquier rubro (los de pedidos y juegos son solo de Tienda).
const plantillas = readdirSync(join(__dirname, '../../src/mail/templates'))
  .map((f) => f.replace(/\.hbs$/, ''))
  .filter((f) => /^(business|domain|google-ads|member|subscription)-|^(password-changed|suspicious-login)$/.test(f));
const datosDe = (plantilla: string) => MAIL_PREVIEW_FIXTURES.find((f) => f.template === plantilla)?.data;

async function mandar(industry: string, plantilla: string) {
  const { svc, send } = armar(industry);
  const datos = JSON.parse(JSON.stringify(datosDe(plantilla)).replace(/[Tt]ienda/g, 'Iguazu'));
  await (svc as any).sendOrLog('dueno@gmail.com', 'Asunto', plantilla, datos, meta);
  return visible(send.mock.calls[0][0].html);
}

describe('Correos automáticos en Traslados', () => {
  it('cada plantilla revisada tiene sus datos de prueba', () => {
    expect(plantillas.length).toBeGreaterThan(15);
    expect(plantillas.filter((p) => !datosDe(p))).toEqual([]);
  });

  it.each(plantillas)('%s no dice «tienda» ni habla de vender', async (plantilla) => {
    const texto = await mandar('turismo', plantilla);
    expect(texto).not.toMatch(/tienda|vender|tus productos|un pedido en/i);
  });

  // Google Ads es solo de Tienda, Turnos y Traslados.
  it.each(plantillas.filter((p) => !p.startsWith('google-ads')))('%s en el punto de venta no dice «tienda» ni habla de pedidos o de vender por internet', async (plantilla) => {
    expect(await mandar('pos', plantilla)).not.toMatch(/tienda|vender online|pedido|página|destinos/i);
  });

  it.each(plantillas.filter((p) => /sitio|esTraslados/.test(readFileSync(join(__dirname, `../../src/mail/templates/${p}.hbs`), 'utf8'))))(
    '%s en una tienda no habla de «página» ni de destinos',
    async (plantilla) => {
      const texto = await mandar('tienda', plantilla);
      expect(texto).toMatch(/tienda|vender online/i);
      expect(texto).not.toMatch(/página|destinos/i);
    },
  );

  it('los asuntos también cambian', async () => {
    const asunto = async (industry: string) => {
      const { svc, send } = armar(industry);
      await svc.sendSubscriptionSuspended('dueno@gmail.com', { businessName: 'Iguazú', reactivateUrl: 'https://x' }, meta);
      await svc.sendSubscriptionReactivated('dueno@gmail.com', { businessName: 'Iguazú', storeUrl: 'https://x' }, meta);
      return send.mock.calls.map(([m]) => m.subject);
    };
    expect(await asunto('turismo')).toEqual(['Tu página en Orbita fue suspendida', '¡Tu página en Orbita está activa de nuevo!']);
    expect(await asunto('pos')).toEqual(['Tu caja en Orbita fue suspendida', '¡Tu caja en Orbita está activa de nuevo!']);
    expect(await asunto('tienda')).toEqual(['Tu tienda en Orbita fue suspendida', '¡Tu tienda en Orbita está activa de nuevo!']);
  });
});

describe('Mensajes de seguimiento y avisos en Traslados', () => {
  const datos = { businessId: 'n1', nombre: 'Ana', negocio: 'Iguazú', direccion: 'https://iguazu.orbita.site', vence: '3 de enero', link: 'https://x/activar/t', esTienda: true, conOrbi: true };
  const DE_UNA_TIENDA = /tienda|vend|venta|producto|stock|pedido/i;

  it.each([...ETAPAS])('el de la etapa %s no habla de una tienda', (etapa) => {
    expect(mensajeSeguimiento(etapa, datos).texto).not.toMatch(DE_UNA_TIENDA);
    for (const [boton, accion] of MENSAJES_SEGUIMIENTO[etapa].botones) {
      expect(boton).not.toMatch(DE_UNA_TIENDA);
      // Sin los links ni el botón del panel, que se llama así en todos los rubros.
      expect(respuestaDelSeguimiento(accion, 'iguazu', true).replace(/https?:\S+/g, '').replace('*Publicar tienda*', '')).not.toMatch(DE_UNA_TIENDA);
    }
  });

  it.each([['turismo', 'página'], ['tienda', 'tienda']])('el dominio comprado, en %s, se vincula a tu %s', async (industry, sitio) => {
    const svc = Object.create(NotificationsService.prototype);
    svc.prisma = { business: { findUnique: jest.fn().mockResolvedValue({ industry }) } };
    svc.dispatch = jest.fn();
    await svc.onDominioComprado({ businessId: 'n1', domain: 'x.com', domainId: 'd1' });
    expect(svc.dispatch.mock.calls[0][2].body).toContain(`a tu ${sitio},`);
  });
});

describe('Resumen semanal en Traslados', () => {
  const reporte = (contactos: number, visitas: number, masVistos: ReporteSemanalData['masVistos'] = []): ReporteSemanalData => ({
    version: 1,
    negocio: { nombre: 'Iguazú', logoUrl: null, colorPrimario: null, urlTienda: 'https://iguazu.orbita.site' },
    semana: { desde: '2026-12-21', hasta: '2026-12-27' },
    ventas: { total: 0, pedidos: 0, ticketPromedio: null, anterior: { total: 0, pedidos: 0 } },
    visitas: { total: visitas, anterior: 0 },
    vistasProductos: { total: 0, anterior: 0 },
    clientesNuevos: 0, conversion: null, mejorDia: null,
    masVistos, masVendidos: [], miranNoCompran: [], sinStockConVistas: [], consejos: [],
    traslados: { contactos, anterior: 0 },
  });

  it('cuenta visitas y contactos, no ventas', () => {
    expect(resumenCorto(reporte(7, 80))).toBe('entraron 80 personas a tu página y tocaron Llamar o WhatsApp 7 veces');
    expect(resumenCorto(reporte(1, 1))).toBe('entró 1 persona a tu página y tocaron Llamar o WhatsApp 1 vez');
    expect(resumenCorto(reporte(0, 5))).toBe('entraron 5 personas a tu página y nadie tocó Llamar ni WhatsApp');
    expect(resumenCorto(reporte(0, 0))).toBe('esta semana no entró nadie a tu página');
  });

  it('los consejos son de su rubro y nunca faltan', () => {
    const cataratas = { id: 'c', nombre: 'Cataratas', foto: null, precio: 0, vistas: 9, vendidos: 0 };
    for (const r of [reporte(3, 90), reporte(0, 90), reporte(0, 2), reporte(3, 90, [cataratas])]) {
      const consejos = consejosPara(r);
      expect(consejos.length).toBeGreaterThan(0);
      expect(consejos.join(' ')).not.toMatch(/tienda|vend|stock|producto/i);
    }
  });

  it('las mejoras tampoco hablan de una tienda', () => {
    const base = { tieneLogo: false, bannerConFoto: false, categorias: 0, promosActivas: 0, tieneInstagram: false, esTurismo: true };
    const destinos = ['A', 'B', 'C'].map((nombre) => ({ nombre, fotos: 1, descripcion: null, categoriaId: null }));
    const todo = [
      ...mejorasPara({ ...base, productos: [] }, 10),
      ...mejorasPara({ ...base, productos: destinos }, 10),
      ...mejorasPara({ ...base, productos: [{ ...destinos[0], fotos: 0 }] }, 10),
      mensajeDeMejoras([], true),
      mensajeDeMejoras(['x'], true),
    ].join(' ');
    expect(todo).not.toMatch(/tienda|compra|talles|producto/i);
  });
});
