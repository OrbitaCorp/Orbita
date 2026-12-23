/**
 * La muestra con las fotos del comercio (src/marketing/whatsapp-ventas/muestra), contra Postgres: de las fotos al link, los
 * cambios, los seguimientos, el vencimiento y el alta con los productos pasados a la tienda nueva. WhatsApp y la IA van
 * simulados; la base y el almacenamiento son los de dev.
 */
import { PrismaClient } from '@prisma/client';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import sharp from 'sharp';
import { createTestApp, closeTestApp } from './helpers/test-app';
import { MuestraWhatsappService } from '../src/marketing/whatsapp-ventas/muestra/muestra-whatsapp.service';
import { BOTON_MUESTRA, PREGUNTA } from '../src/marketing/whatsapp-ventas/muestra/muestra';
import { PIDE_LA_DUDA } from '../src/marketing/whatsapp-ventas/seguimiento';
import { AltaWhatsappService, BOTON, type CanalDeAlta } from '../src/marketing/whatsapp-ventas/alta/alta-whatsapp.service';
import { WhatsappMediosService } from '../src/whatsapp/whatsapp-medios.service';
import { ProductAiService } from '../src/products/product-ai.service';
import { MailService } from '../src/mail/mail.service';
import type { MensajeEntrante } from '../src/orbi/atencion/estado';

process.env.MUESTRA_ESPERA_MS = '0';
const HORA = 3_600_000;

describe('La muestra con las fotos del comercio (e2e)', () => {
  const prisma = new PrismaClient();
  const marca = Date.now();
  const waId = `549375${String(marca).slice(-7)}`;
  const enviados: string[] = [];
  const tiendas: string[] = [];
  let app: INestApplication;
  let muestras: MuestraWhatsappService;
  let alta: AltaWhatsappService;
  let empresa: string;
  let charla: string;
  let cliente: string;
  let lead: string;
  let nFoto = 0;

  const canal: CanalDeAlta = {
    escribiendo: async () => undefined,
    texto: async (_m, t) => decir(t),
    botones: async (_m, t) => decir(t),
    lista: async (_m, t) => decir(t),
    derivar: async (_m, motivo) => decir(`DERIVADO: ${motivo}`),
    avisarAlEquipo: async () => undefined,
    otroRubro: async () => undefined,
    demoPara: async () => 'https://demo-moda.orbita.site',
  };
  const decir = async (text: string) => {
    enviados.push(text);
    await prisma.message.create({ data: { conversationId: charla, sender: 'STORE', text, channel: 'WHATSAPP', viaOrbi: true } });
  };
  const entra = async (o: { texto?: string; opcionId?: string; foto?: boolean }): Promise<MensajeEntrante> => {
    const fotos = o.foto ? [`https://fotos.test/${marca}-${++nFoto}.jpg`] : undefined;
    const texto = o.texto ?? (o.foto ? '[Imagen]' : '');
    const x = await prisma.message.create({
      data: { conversationId: charla, sender: 'CUSTOMER', text: texto, channel: 'WHATSAPP', ...(fotos ? { attachments: fotos.map((url) => ({ tipo: 'image', url })) } : {}) },
    });
    return { businessId: empresa, conversationId: charla, customerId: cliente, messageId: x.id, waId, esTexto: !o.foto, texto, ...(o.opcionId ? { opcionId: o.opcionId } : {}), ...(fotos ? { fotos } : {}) };
  };
  const atender = async (o: Parameters<typeof entra>[0]) => {
    enviados.length = 0;
    const m = await entra(o);
    return (await muestras.atender(m, canal, { captada: true, altaActiva: true })) || (await alta.atender(m, canal));
  };
  const fila = () => prisma.muestraWhatsapp.findUniqueOrThrow({ where: { businessId_waId: { businessId: empresa, waId } } });
  const productos = (businessId: string) => prisma.product.findMany({ where: { businessId, deletedAt: null }, orderBy: { createdAt: 'asc' }, include: { images: true, variants: { include: { stock: true } } } });
  const tiendaPublica = async (id: string) => {
    const { subdomain } = await prisma.business.findUniqueOrThrow({ where: { id }, select: { subdomain: true } });
    return request(app.getHttpServer()).get(`/api/v1/storefront/${subdomain}`);
  };

  beforeAll(async () => {
    app = await createTestApp();
    muestras = app.get(MuestraWhatsappService);
    alta = app.get(AltaWhatsappService);
    const foto = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#7799cc' } }).jpeg().toBuffer();
    jest.spyOn(app.get(WhatsappMediosService), 'leerFotoPropia').mockResolvedValue(foto);
    jest.spyOn(app.get(ProductAiService), 'scanProductImage').mockResolvedValue({ name: 'Remera lisa', description: 'Remera de algodón.' } as never);
    const mail = app.get(MailService);
    for (const k of Object.getOwnPropertyNames(MailService.prototype)) {
      if (/^(send|enviar)/.test(k)) jest.spyOn(mail, k as never).mockResolvedValue(undefined as never);
    }
    empresa = (await prisma.business.create({ data: { name: 'Empresa e2e', industry: 'tienda', subdomain: `e2e-muestra-${marca}`, isTest: true } })).id;
    cliente = (await prisma.customer.create({ data: { businessId: empresa, firstName: 'Lucía', lastName: '', whatsappId: waId } as never })).id;
    charla = (await prisma.conversation.create({ data: { businessId: empresa, customerId: cliente } })).id;
    lead = (await prisma.marketingLead.create({
      data: { negocio: 'Ropa Lucía - Puerto Iguazú', localidad: 'Puerto Iguazú', zona: 'Iguazú', departamento: 'Iguazú', rubro: 'TIENDA', subrubro: 'Tienda de ropa', waId, envioAt: new Date(), clave: `e2e-${marca}` } as never,
    })).id;
    await decir('Hola! Quieren ver cómo quedaría? La muestra es gratis y sin compromiso.');
  }, 90_000);

  afterAll(async () => {
    const m = await prisma.muestraWhatsapp.findFirst({ where: { businessId: empresa } });
    await prisma.muestraWhatsapp.deleteMany({ where: { businessId: empresa } });
    await prisma.altaWhatsapp.deleteMany({ where: { businessId: empresa } });
    await prisma.marketingLead.deleteMany({ where: { id: lead } });
    await prisma.business.updateMany({ where: { id: { in: [empresa, m?.tiendaId, ...tiendas].filter(Boolean) as string[] } }, data: { deletedAt: new Date(), isActive: false } });
    await prisma.$disconnect();
    await closeTestApp();
  });

  it('toca «Tengo una duda» en la plantilla: le pide que la escriba, sin empezar la muestra', async () => {
    expect(await atender({ texto: 'Tengo una duda' })).toBe(true);
    expect(enviados).toEqual([PIDE_LA_DUDA]);
    expect(await prisma.muestraWhatsapp.count({ where: { businessId: empresa, waId } })).toBe(0);
  });

  it('dice que sí: le pide las fotos, ya con el nombre del lead', async () => {
    expect(await atender({ texto: 'Sí, quiero verla' })).toBe(true);
    expect(enviados[0]).toContain('5 fotos');
    expect(await fila()).toMatchObject({ estado: 'ESPERANDO_FOTOS', negocio: 'Ropa Lucía' });
  });

  it('con dos fotos avisa que falta una; con la tercera la arma y manda el link', async () => {
    await atender({ foto: true });
    await atender({ foto: true, texto: 'Buzo canguro 32 mil' });
    expect(enviados.join()).toContain('una más');
    await atender({ foto: true });
    const m = await fila();
    expect(m.estado).toBe('LISTA');
    expect(m.fotos).toHaveLength(3);
    expect(enviados.join('\n')).toMatch(/https:\/\/muestra-ropa-?lucia-/);
    expect(enviados.at(-1)!.endsWith(PREGUNTA)).toBe(true);
    const ps = await productos(m.tiendaId!);
    expect(ps.map((p) => [p.name, Number(p.basePrice)])).toEqual([['Remera lisa', 0], ['Buzo canguro', 32000], ['Remera lisa 2', 0]]);
    expect(ps.every((p) => p.images.length === 1 && p.variants.length === 1 && p.variants[0].stock.length === 1)).toBe(true);
    const t = await prisma.business.findUniqueOrThrow({ where: { id: m.tiendaId! }, include: { subscription: true } as never });
    expect(t).toMatchObject({ isTest: true, hiddenFromSearch: true, isActive: true, mode: 'SHOWCASE', subscription: null });
    expect((await tiendaPublica(m.tiendaId!)).status).toBe(200);
  }, 60_000);

  it('con la muestra lista, «Tengo una duda» desde la plantilla no toca los productos', async () => {
    const antes = (await productos((await fila()).tiendaId!)).map((p) => p.name);
    expect(await atender({ texto: 'Tengo una duda' })).toBe(true);
    expect(enviados).toEqual([PIDE_LA_DUDA]);
    expect((await productos((await fila()).tiendaId!)).map((p) => p.name)).toEqual(antes);
  });

  it('dos fotos a la vez se suman una sola vez cada una', async () => {
    enviados.length = 0;
    const [a, b] = [await entra({ foto: true }), await entra({ foto: true })];
    await Promise.all([a, b].map((m) => muestras.atender(m, canal, { captada: true, altaActiva: true })));
    expect(await productos((await fila()).tiendaId!)).toHaveLength(5);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toContain('2 productos');
  }, 60_000);

  it('cambia precios y nombres por número, y saca uno', async () => {
    await atender({ texto: '1: 25000\n3: Remera azul 27 mil\n5: sacala' });
    const ps = await productos((await fila()).tiendaId!);
    expect(ps.map((p) => [p.name, Number(p.basePrice), Number(p.variants[0].price)])).toEqual([
      ['Remera lisa', 25000, 25000], ['Buzo canguro', 32000, 32000], ['Remera azul', 27000, 27000], ['Remera lisa 3', 0, 0],
    ]);
    expect(await atender({ texto: '¿cuánto sale por mes?' })).toBe(false);
  });

  it('el número del comercio no pasa a ser dueño de la muestra', async () => {
    const { WhatsappDuenosService } = await import('../src/whatsapp/whatsapp-duenos');
    expect(await app.get(WhatsappDuenosService).vincularPorCelular(waId)).toEqual([]);
  });

  it('pregunta una sola vez qué les pareció, avisa el día antes y la apaga al vencer', async () => {
    const m = await fila();
    // Un día fijo a media mañana, contado desde la última charla.
    const base = new Date(`${new Date().toISOString().slice(0, 10)}T15:00:00-03:00`);
    await prisma.message.updateMany({ where: { conversationId: charla }, data: { createdAt: new Date(base.getTime() - 2 * HORA) } });
    enviados.length = 0;
    await muestras.seguir(empresa, canal, base);
    await muestras.seguir(empresa, canal, base);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toContain('pudieron ver');

    await prisma.muestraWhatsapp.update({ where: { id: m.id }, data: { venceAt: new Date(base.getTime() + 26 * HORA) } });
    enviados.length = 0;
    await muestras.seguir(empresa, canal, new Date(base.getTime() + 3 * HORA));
    await muestras.seguir(empresa, canal, new Date(base.getTime() + 3 * HORA));
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toContain('mañana vence');

    await muestras.seguir(empresa, canal, new Date(base.getTime() + 27 * HORA));
    expect((await fila()).estado).toBe('VENCIDA');
    // La API sigue contestando, con la tienda cerrada: la web muestra «no disponible» (lib/storefront/forceSSR.ts).
    expect((await tiendaPublica(m.tiendaId!)).body.business.isActive).toBe(false);
  }, 60_000);

  it('vuelve después de vencida: es la misma, y al aceptar hace el alta corta y se lleva los productos', async () => {
    await prisma.message.updateMany({ where: { conversationId: charla }, data: { createdAt: new Date(Date.now() - 60_000) } });
    expect(await atender({ texto: 'Dejarla funcionando' })).toBe(true);
    expect((await fila()).estado).toBe('ACEPTADA');
    expect(enviados.join('\n')).toContain('Tus productos ya están');

    await atender({ opcionId: BOTON.LINK_SI, texto: 'Sí, ese' });
    expect(enviados.join('\n').toLowerCase()).toContain('email'); // ni rubro ni carrito
    await atender({ texto: `muestra-${marca}@test.com` });
    await atender({ opcionId: BOTON.ACEPTO, texto: 'Acepto' });

    const creada = await prisma.altaWhatsapp.findFirstOrThrow({ where: { businessId: empresa, estado: 'CREADA' } });
    tiendas.push(creada.tiendaId!);
    const m = await fila();
    expect(m.estado).toBe('TIENDA');
    expect(enviados.join('\n')).toContain('4 productos');
    const ps = await productos(creada.tiendaId!);
    expect(ps.map((p) => p.name)).toEqual(['Remera lisa', 'Buzo canguro', 'Remera azul', 'Remera lisa 3']);
    const sucursal = await prisma.branch.findFirstOrThrow({ where: { businessId: creada.tiendaId!, isDefault: true } });
    expect(ps.every((p) => p.variants[0].stock[0].branchId === sucursal.id && p.images.length === 1)).toBe(true);
    const categorias = await prisma.category.findMany({ where: { businessId: creada.tiendaId! } });
    expect(ps.every((p) => categorias.some((c) => c.id === p.categoryId))).toBe(true);
    expect(await productos(m.tiendaId!)).toHaveLength(0);
    expect((await tiendaPublica(creada.tiendaId!)).status).toBe(200);
    expect(BOTON_MUESTRA.DEJARLA).toBeTruthy();
  }, 90_000);
});
