import { BadRequestException } from '@nestjs/common';
import { WhatsappService, type WaWebhookBody } from '../../src/whatsapp/whatsapp.service';
import { codigoDeVinculo, MAX_INTENTOS_DEL_CODIGO, MAX_NUMEROS_DEL_DUENO, pareceIntentoDeVinculo, VIGENCIA_DEL_CODIGO_MS, WhatsappDuenosService, type MensajeDelDueno } from '../../src/whatsapp/whatsapp-duenos';

// Los números del dueño: los OTROS números de WhatsApp desde los que se le escribe al del negocio para cargar productos. Se vinculan
// con un código de un solo uso que se genera en el panel. Lo que escribe uno de esos números no es un cliente.

const BIZ = 'biz-1';
const OTRO = 'biz-2';
const PERSONAL = '5491155556666';

// Una base en memoria con lo justo de las dos tablas.
function memoria() {
  const numeros: any[] = [];
  const codigos: any[] = [];
  const coincide = (fila: any, where: any) =>
    Object.entries(where ?? {}).every(([k, v]: [string, any]) => {
      if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('in' in v) return v.in.includes(fila[k]);
        if ('gt' in v) return fila[k] > v.gt;
        if ('lt' in v) return fila[k] < v.lt;
        return true;
      }
      return fila[k] === v;
    });
  const prisma: any = {
    whatsappOwnerNumber: {
      findMany: async ({ where }: any) => numeros.filter((n) => coincide(n, where)),
      findFirst: async ({ where }: any) => numeros.find((n) => coincide(n, where)) ?? null,
      count: async ({ where }: any) => numeros.filter((n) => coincide(n, where)).length,
      findUnique: async ({ where }: any) => numeros.find((n) => n.businessId === where.businessId_waId.businessId && n.waId === where.businessId_waId.waId) ?? null,
      create: async ({ data }: any) => {
        const n = { id: `n${numeros.length + 1}`, nombre: null, lastInboundAt: null, lastReplyAt: null, createdAt: new Date(), ...data };
        numeros.push(n);
        return n;
      },
      updateMany: async ({ where, data }: any) => {
        const f = numeros.filter((n) => coincide(n, where));
        f.forEach((n) => Object.assign(n, data));
        return { count: f.length };
      },
      deleteMany: async ({ where }: any) => {
        const f = numeros.filter((n) => coincide(n, where));
        f.forEach((n) => numeros.splice(numeros.indexOf(n), 1));
        return { count: f.length };
      },
    },
    // Sin celular cargado: quitar un número nunca lo anota como "quitado" (eso se prueba en whatsapp-dueno-por-celular).
    businessConfig: { findUnique: async () => null, update: async () => ({}) },
    whatsappOwnerCode: {
      count: async ({ where }: any) => codigos.filter((c) => coincide(c, where)).length,
      findMany: async ({ where }: any) => codigos.filter((c) => coincide(c, where)),
      findFirst: async ({ where }: any) => codigos.filter((c) => coincide(c, where)).at(-1) ?? null,
      create: async ({ data }: any) => {
        const c = { id: `c${codigos.length + 1}`, intentos: 0, usedAt: null, createdAt: new Date(), ...data };
        codigos.push(c);
        return c;
      },
      updateMany: async ({ where, data }: any) => {
        const f = codigos.filter((c) => coincide(c, where));
        for (const c of f) for (const [k, v] of Object.entries<any>(data)) c[k] = v && typeof v === 'object' && 'increment' in v ? c[k] + v.increment : v;
        return { count: f.length };
      },
    },
  };
  return { prisma, numeros, codigos };
}

describe('el texto del vínculo', () => {
  it('entiende "VINCULAR 483920" con espacio, guion, mayúsculas y punto final', () => {
    for (const t of ['VINCULAR 483920', 'vincular 483 920', '  Vincular 483-920.  ', 'vincular   483920!']) expect(codigoDeVinculo(t)).toBe('483920');
  });
  it('no confunde otros mensajes', () => {
    for (const t of ['hola', 'quiero vincular mi cuenta', 'vincular 1234', 'vincular 4839201', 'mi código es 483920', undefined, null, '']) expect(codigoDeVinculo(t as never)).toBeNull();
  });
  it('un mensaje que parece un código (aunque esté mal) se contesta; una charla normal no', () => {
    expect(pareceIntentoDeVinculo('vincular 12')).toBe(true);
    expect(pareceIntentoDeVinculo('vincular 4839201')).toBe(true);
    expect(pareceIntentoDeVinculo('quiero vincular mi cuenta')).toBe(false);
    expect(pareceIntentoDeVinculo('hola')).toBe(false);
  });
});

describe('WhatsappDuenosService', () => {
  const armar = () => {
    const m = memoria();
    return { ...m, svc: new WhatsappDuenosService(m.prisma) };
  };

  it('genera un código de 6 dígitos que se guarda hasheado (nunca en claro) y vence a los 15 minutos', async () => {
    const { svc, codigos } = armar();
    const antes = Date.now();
    const r = await svc.generarCodigo(BIZ, 'mem-1');
    expect(r.codigo).toMatch(/^\d{6}$/);
    expect(JSON.stringify(codigos)).not.toContain(r.codigo);
    expect(codigos[0].codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(codigos[0]).toMatchObject({ businessId: BIZ, createdBy: 'mem-1' });
    expect(new Date(r.expiraAt).getTime() - antes).toBeGreaterThanOrEqual(VIGENCIA_DEL_CODIGO_MS - 1000);
  });

  it('un código nuevo anula el anterior', async () => {
    const { svc } = armar();
    const viejo = await svc.generarCodigo(BIZ, null);
    const nuevo = await svc.generarCodigo(BIZ, null);
    expect((await svc.vincular(BIZ, PERSONAL, viejo.codigo)).ok).toBe(false);
    expect((await svc.vincular(BIZ, PERSONAL, nuevo.codigo)).ok).toBe(true);
  });

  it('vincula el número, y el mismo código no se puede usar dos veces', async () => {
    const { svc, numeros } = armar();
    const { codigo } = await svc.generarCodigo(BIZ, null);
    const r = await svc.vincular(BIZ, PERSONAL, codigo, '  Lucía  ');
    expect(r).toMatchObject({ ok: true, yaEstaba: false, numero: { waId: PERSONAL, nombre: 'Lucía' } });
    expect(numeros).toHaveLength(1);
    expect(await svc.vincular(BIZ, '5491100000000', codigo)).toEqual({ ok: false, motivo: 'codigo' });
    expect(numeros).toHaveLength(1);
  });

  it('un código de un negocio no sirve en otro', async () => {
    const { svc, numeros } = armar();
    const { codigo } = await svc.generarCodigo(BIZ, null);
    expect(await svc.vincular(OTRO, PERSONAL, codigo)).toEqual({ ok: false, motivo: 'codigo' });
    expect(numeros).toHaveLength(0);
  });

  it('un código vencido no sirve', async () => {
    const { svc, codigos } = armar();
    const { codigo } = await svc.generarCodigo(BIZ, null);
    codigos[0].expiresAt = new Date(Date.now() - 1000);
    expect(await svc.vincular(BIZ, PERSONAL, codigo)).toEqual({ ok: false, motivo: 'codigo' });
  });

  it('tras 5 intentos fallidos el código se anula, aunque después llegue el bueno', async () => {
    const { svc } = armar();
    const { codigo } = await svc.generarCodigo(BIZ, null);
    const malo = codigo === '000000' ? '111111' : '000000';
    for (let i = 0; i < MAX_INTENTOS_DEL_CODIGO; i++) expect(await svc.vincular(BIZ, PERSONAL, malo)).toEqual({ ok: false, motivo: 'codigo' });
    expect(await svc.vincular(BIZ, PERSONAL, codigo)).toEqual({ ok: false, motivo: 'codigo' });
  });

  it('no se pasan los 5 números, ni al generar ni al canjear', async () => {
    const { svc, numeros } = armar();
    for (let i = 0; i < MAX_NUMEROS_DEL_DUENO; i++) {
      const { codigo } = await svc.generarCodigo(BIZ, null);
      expect((await svc.vincular(BIZ, `54911000000${i}`, codigo)).ok).toBe(true);
    }
    expect(numeros).toHaveLength(MAX_NUMEROS_DEL_DUENO);
    await expect(svc.generarCodigo(BIZ, null)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('un número ya vinculado que vuelve a canjear sigue siendo uno solo', async () => {
    const { svc, numeros } = armar();
    await svc.vincular(BIZ, PERSONAL, (await svc.generarCodigo(BIZ, null)).codigo);
    const otra = await svc.vincular(BIZ, PERSONAL, (await svc.generarCodigo(BIZ, null)).codigo);
    expect(otra).toMatchObject({ ok: true, yaEstaba: true });
    expect(numeros).toHaveLength(1);
  });

  it('no se generan más de 6 códigos por hora', async () => {
    const { svc } = armar();
    for (let i = 0; i < 6; i++) await svc.generarCodigo(BIZ, null);
    await expect(svc.generarCodigo(BIZ, null)).rejects.toThrow(/muchos códigos/);
  });

  it('reconoce el número del dueño solo dentro de su negocio, y se puede quitar', async () => {
    const { svc } = armar();
    await svc.vincular(BIZ, PERSONAL, (await svc.generarCodigo(BIZ, null)).codigo);
    expect(await svc.deNumero(BIZ, PERSONAL)).toMatchObject({ waId: PERSONAL });
    expect(await svc.deNumero(OTRO, PERSONAL)).toBeNull();
    const { numeros } = await svc.estado(BIZ);
    await expect(svc.quitar(OTRO, numeros[0].id)).rejects.toBeInstanceOf(BadRequestException); // de otro negocio no se puede
    await svc.quitar(BIZ, numeros[0].id);
    expect(await svc.deNumero(BIZ, PERSONAL)).toBeNull();
  });

  it('el estado muestra los números y si hay un código vigente, sin el código', async () => {
    const { svc } = armar();
    expect((await svc.estado(BIZ)).codigoVigenteHasta).toBeNull();
    const { codigo } = await svc.generarCodigo(BIZ, null);
    const e = await svc.estado(BIZ);
    expect(e.codigoVigenteHasta).toEqual(expect.any(String));
    expect(JSON.stringify(e)).not.toContain(codigo);
    expect(e.limite).toBe(MAX_NUMEROS_DEL_DUENO);
  });
});

// ─── El webhook ──────────────────────────────────────────────────────────────

const PHONE = '555666777';
const mensaje = (de: string, texto: string, id = `wamid.${Math.random()}`): WaWebhookBody => ({
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: PHONE }, contacts: [{ wa_id: de, profile: { name: 'Lucía P.' } }], messages: [{ id, from: de, timestamp: '1790000000', type: 'text', text: { body: texto } }] } as any }] }],
});

function armarWebhook() {
  const m = memoria();
  const guardados: any[] = [];
  const prisma: any = {
    ...m.prisma,
    whatsappConnection: { findUnique: jest.fn().mockResolvedValue({ businessId: BIZ, status: 'ACTIVE' }) },
    message: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(async ({ data }: any) => { guardados.push(data); return { id: 'm-1', ...data }; }),
    },
    customer: { findUnique: jest.fn().mockResolvedValue({ id: 'cli-1', deletedAt: null }), create: jest.fn().mockResolvedValue({ id: 'cli-n' }), update: jest.fn().mockResolvedValue({}) },
    conversation: { findFirst: jest.fn().mockResolvedValue({ id: 'cv-1' }), create: jest.fn().mockResolvedValue({ id: 'cv-n' }), update: jest.fn().mockReturnValue('u') },
    business: { findFirst: jest.fn().mockResolvedValue({ name: 'Rama' }), findUnique: jest.fn().mockResolvedValue({ industry: 'Indumentaria' }) },
    $transaction: jest.fn().mockImplementation(async (ops: any[]) => Promise.all(ops)),
  };
  const config: any = { get: (k: string) => ({ WHATSAPP_APP_ID: 'app-1', WHATSAPP_APP_SECRET: 'secreto', WHATSAPP_TOKEN_KEY: 'clave' } as Record<string, string>)[k] };
  const duenos = new WhatsappDuenosService(prisma);
  const svc = new WhatsappService(prisma, config, undefined, undefined, duenos);
  const respuestas: { waId: string; texto: string }[] = [];
  jest.spyOn(svc, 'responderAlNumero').mockImplementation(async (_b, waId, texto) => { respuestas.push({ waId, texto }); return 'wamid.R'; });
  return { svc, duenos, prisma, guardados, respuestas, numeros: m.numeros, codigos: m.codigos };
}

describe('el webhook y los números del dueño', () => {
  it('un mensaje de un número vinculado no es un cliente: no se guarda en la bandeja y va al asistente del dueño', async () => {
    const t = armarWebhook();
    await t.duenos.vincular(BIZ, PERSONAL, (await t.duenos.generarCodigo(BIZ, null)).codigo);
    const delDueno: MensajeDelDueno[] = [];
    const clientes = await t.svc.procesarWebhook(mensaje(PERSONAL, 'zapatillas nike 45 mil'), delDueno);
    expect(clientes).toEqual([]);
    expect(t.guardados).toHaveLength(0);
    expect(t.prisma.customer.create).not.toHaveBeenCalled();
    expect(delDueno).toHaveLength(1);
    expect(delDueno[0]).toMatchObject({ businessId: BIZ, texto: 'zapatillas nike 45 mil', tipo: 'text', numero: { waId: PERSONAL } });
  });

  it('en Turnos el dueño le escribe al número de SU negocio como un cliente: lo maneja por el de Órbita', async () => {
    const t = armarWebhook();
    t.prisma.business.findUnique.mockResolvedValue({ industry: 'turnos' });
    await t.duenos.vincular(BIZ, PERSONAL, (await t.duenos.generarCodigo(BIZ, null)).codigo);
    const delDueno: MensajeDelDueno[] = [];
    const clientes = await t.svc.procesarWebhook(mensaje(PERSONAL, 'quiero un turno'), delDueno);
    expect(delDueno).toHaveLength(0);
    expect(clientes).toHaveLength(1);
  });

  it('del dueño llega también el pie de la foto, el id de la foto y el botón que tocó', async () => {
    const t = armarWebhook();
    await t.duenos.vincular(BIZ, PERSONAL, (await t.duenos.generarCodigo(BIZ, null)).codigo);
    const delDueno: MensajeDelDueno[] = [];
    const foto = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: PHONE }, messages: [{ id: 'wamid.F', from: PERSONAL, timestamp: '1790000000', type: 'image', image: { id: 'media-1', caption: 'zapatillas 45 mil' } }] } as any }] }] } as WaWebhookBody;
    const boton = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: PHONE }, messages: [{ id: 'wamid.B', from: PERSONAL, timestamp: '1790000001', type: 'interactive', interactive: { button_reply: { id: 'prod-publicar', title: 'Publicar' } } }] } as any }] }] } as WaWebhookBody;
    await t.svc.procesarWebhook(foto, delDueno);
    await t.svc.procesarWebhook(boton, delDueno);
    expect(delDueno[0]).toMatchObject({ tipo: 'image', mediaId: 'media-1', texto: 'zapatillas 45 mil' });
    expect(delDueno[1]).toMatchObject({ tipo: 'interactive', opcionId: 'prod-publicar', texto: 'Publicar' });
    expect(t.guardados).toHaveLength(0);
  });

  it('el mismo número escribiendo a OTRO negocio sí es un cliente (ser dueño es por negocio)', async () => {
    const t = armarWebhook();
    await t.duenos.vincular(OTRO, PERSONAL, (await t.duenos.generarCodigo(OTRO, null)).codigo);
    const delDueno: MensajeDelDueno[] = [];
    const clientes = await t.svc.procesarWebhook(mensaje(PERSONAL, 'hola, ¿tienen talle M?'), delDueno);
    expect(delDueno).toHaveLength(0);
    expect(clientes).toHaveLength(1);
  });

  it('quien manda el código correcto queda vinculado, recibe la confirmación y no se guarda como cliente', async () => {
    const t = armarWebhook();
    const { codigo } = await t.duenos.generarCodigo(BIZ, null);
    const delDueno: MensajeDelDueno[] = [];
    const clientes = await t.svc.procesarWebhook(mensaje(PERSONAL, `VINCULAR ${codigo.slice(0, 3)} ${codigo.slice(3)}`), delDueno);
    expect(clientes).toEqual([]);
    expect(delDueno).toHaveLength(0);
    expect(t.guardados).toHaveLength(0);
    expect(await t.duenos.deNumero(BIZ, PERSONAL)).toMatchObject({ nombre: 'Lucía P.' });
    expect(t.respuestas).toEqual([{ waId: PERSONAL, texto: expect.stringContaining('quedó vinculado') }]);
  });

  it('un código equivocado recibe un aviso que no revela nada y tampoco se guarda como cliente', async () => {
    const t = armarWebhook();
    await t.duenos.generarCodigo(BIZ, null);
    const clientes = await t.svc.procesarWebhook(mensaje(PERSONAL, 'vincular 000 000'));
    expect(clientes).toEqual([]);
    expect(t.guardados).toHaveLength(0);
    expect(await t.duenos.deNumero(BIZ, PERSONAL)).toBeNull();
    expect(t.respuestas[0].texto).toMatch(/no es válido o ya venció/);
  });

  it('quien ya está vinculado y manda un código recibe "ya está vinculado", sin pasarlo al asistente', async () => {
    const t = armarWebhook();
    await t.duenos.vincular(BIZ, PERSONAL, (await t.duenos.generarCodigo(BIZ, null)).codigo);
    const delDueno: MensajeDelDueno[] = [];
    await t.svc.procesarWebhook(mensaje(PERSONAL, 'vincular 123456'), delDueno);
    expect(delDueno).toHaveLength(0);
    expect(t.respuestas[0].texto).toMatch(/ya está vinculado/);
  });

  it('un cliente común sigue siendo un cliente: se guarda y no recibe ningún aviso de vínculo', async () => {
    const t = armarWebhook();
    const clientes = await t.svc.procesarWebhook(mensaje('5491100001111', 'quiero vincular mi cuenta de Mercado Pago, ¿se puede?'));
    expect(clientes).toHaveLength(1);
    expect(t.guardados).toHaveLength(1);
    expect(t.respuestas).toHaveLength(0);
  });

  it('sin el servicio de números del dueño, todo mensaje es de un cliente (como antes)', async () => {
    const t = armarWebhook();
    const sin = new WhatsappService(t.prisma, { get: () => undefined } as any);
    const clientes = await sin.procesarWebhook(mensaje(PERSONAL, 'vincular 123456'));
    expect(clientes).toHaveLength(1);
  });
});
