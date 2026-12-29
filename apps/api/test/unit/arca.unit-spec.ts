import * as forge from 'node-forge';
import { ArcaService, explicarError } from '../../src/arca/arca.service';
import { puntoVentaAsignado } from '../../src/arca/punto-venta';
import { leerCredenciales } from '../../src/arca/arca.config';
import { pdfDeFactura } from '../../src/arca/pdf';
import { ArcaTurnosController } from '../../src/arca/arca-turnos.controller';
import { calcularImportes, importeExento, itemsDelPedido, itemsDelTurno, tipoDeFactura, urlQr, validarReceptor } from '../../src/arca/reglas';
import { aXml, parser, Transporte } from '../../src/arca/soap';
import { armarTra, firmarCms } from '../../src/arca/wsaa';
import { cuerpoCae } from '../../src/arca/wsfe';

// Facturación electrónica ARCA: reglas fiscales, mensajes a ARCA y lo que más
// importa, no duplicar ni perder un comprobante cuando ARCA no contesta.

function certificado() {
  const claves = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = claves.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 1000);
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  const nombre = [{ name: 'commonName', value: 'prueba' }];
  cert.setSubject(nombre);
  cert.setIssuer(nombre);
  cert.sign(claves.privateKey, forge.md.sha256.create());
  return { cert: forge.pki.certificateToPem(cert), key: forge.pki.privateKeyToPem(claves.privateKey) };
}

describe('ARCA: reglas', () => {
  it('elige la letra según quién emite y quién compra', () => {
    expect(tipoDeFactura('MONOTRIBUTO', 1)).toBe(11);
    expect(tipoDeFactura('RESPONSABLE_INSCRIPTO', 1)).toBe(1);
    expect(tipoDeFactura('RESPONSABLE_INSCRIPTO', 6)).toBe(1);
    expect(tipoDeFactura('RESPONSABLE_INSCRIPTO', 5)).toBe(6);
    expect(tipoDeFactura('RESPONSABLE_INSCRIPTO', 4)).toBe(6);
  });

  it('la C no discrimina IVA; la A y la B lo sacan del total', () => {
    expect(calcularImportes(1210, 11, 21)).toEqual({ total: 1210, neto: 1210, iva: 0, alicuotaId: null });
    expect(calcularImportes(1210, 6, 21)).toEqual({ total: 1210, neto: 1000, iva: 210, alicuotaId: 5 });
    expect(calcularImportes(1105, 1, 10.5)).toEqual({ total: 1105, neto: 1000, iva: 105, alicuotaId: 4 });
    const raro = calcularImportes(999.99, 6, 21);
    expect(Math.round((raro.neto + raro.iva) * 100) / 100).toBe(999.99);
  });

  it('un servicio exento va entero como exento en A y B, y en la C no cambia nada', () => {
    const b = calcularImportes(8000, 6, 'EXENTO');
    expect(b).toEqual({ total: 8000, neto: 0, iva: 0, alicuotaId: null });
    expect(importeExento(b)).toBe(8000);
    expect(importeExento(calcularImportes(999.99, 6, 21))).toBe(0);
    expect(calcularImportes(8000, 11, 'EXENTO')).toEqual({ total: 8000, neto: 8000, iva: 0, alicuotaId: null });
    const xml = aXml(cuerpoCae({ puntoVenta: 2, numero: 1, concepto: 2, docTipo: 99, docNro: '0', fecha: '20261224', fechaServicio: '20261220', condicionReceptor: 5, tipo: 6, ...b }));
    expect(xml).toContain('<ImpNeto>0.00</ImpNeto><ImpOpEx>8000.00</ImpOpEx>');
    expect(xml).not.toContain('<AlicIva>');
    // El servicio se prestó antes; el pago no puede vencer antes que la factura.
    expect(xml).toContain('<FchServDesde>20261220</FchServDesde><FchServHasta>20261220</FchServHasta><FchVtoPago>20261224</FchVtoPago>');
  });

  it('el detalle de un turno es el servicio, y nunca queda sin nombre', () => {
    expect(itemsDelTurno({ id: 's1', nombre: 'Corte y barba', precio: 9000 }, 8000)).toEqual([{ descripcion: 'Corte y barba', cantidad: 1, precio: 8000, importe: 8000 }]);
    expect(itemsDelTurno(null, 10)[0].descripcion).toBe('Turno');
  });

  it('valida al comprador', () => {
    expect(validarReceptor('MONOTRIBUTO', {}, 5000, 10_000_000)).toEqual({ docTipo: 99, docNro: '0', condicion: 5, nombre: null });
    expect(() => validarReceptor('MONOTRIBUTO', {}, 10_000_000, 10_000_000)).toThrow(/identificar/);
    expect(() => validarReceptor('RESPONSABLE_INSCRIPTO', { condicion: 1 }, 100, 1e7)).toThrow(/CUIT/);
    expect(() => validarReceptor('MONOTRIBUTO', { docTipo: 80, docNro: '20111111111', nombre: 'x' }, 100, 1e7)).toThrow(/CUIT/);
    expect(validarReceptor('MONOTRIBUTO', { docTipo: 96, docNro: '30.111.222', nombre: ' Ana ' }, 100, 1e7).docNro).toBe('30111222');
  });

  it('el detalle siempre suma el total, con envío y descuento', () => {
    const items = itemsDelPedido({
      total: 2300,
      envio: 500,
      items: [{ productName: 'Remera', variantLabel: 'M', quantity: 2, unitPrice: 1000, editedPrice: null }],
    });
    expect(items.map((i) => i.descripcion)).toEqual(['Remera (M)', 'Envío', 'Descuentos']);
    expect(items.reduce((s, i) => s + i.importe, 0)).toBe(2300);
  });

  it('arma el QR de ARCA, sin documento para consumidor final sin identificar', () => {
    const url = urlQr({ fecha: '2026-12-14', cuit: '30000000007', puntoVenta: 10, tipo: 11, numero: 94, total: 12100, docTipo: 99, docNro: '0', cae: '70417054367476' });
    expect(url.startsWith('https://www.arca.gob.ar/fe/qr/?p=')).toBe(true);
    const datos = JSON.parse(Buffer.from(url.split('p=')[1], 'base64').toString('utf8'));
    expect(datos).toMatchObject({ ver: 1, cuit: 30000000007, tipoCmp: 11, nroCmp: 94, tipoCodAut: 'E', codAut: 70417054367476 });
    expect(datos.tipoDocRec).toBeUndefined();
  });
});

describe('ARCA: mensajes', () => {
  it('firma el pedido de ticket como CMS', () => {
    const { cert, key } = certificado();
    const tra = armarTra(new Date('2026-12-14T12:00:00Z'));
    expect(tra).toContain('<service>wsfe</service>');
    const der = forge.util.decode64(firmarCms(tra, cert, key));
    expect(forge.asn1.fromDer(der)).toBeTruthy();
  });

  it('el pedido de CAE manda la condición del receptor y el IVA solo en A y B', () => {
    const base = { puntoVenta: 2, numero: 7, concepto: 1, docTipo: 99, docNro: '0', fecha: '20261214', total: 1210, condicionReceptor: 5 };
    const c = aXml(cuerpoCae({ ...base, tipo: 11, neto: 1210, iva: 0, alicuotaId: null }));
    expect(c).toContain('<CondicionIVAReceptorId>5</CondicionIVAReceptorId>');
    expect(c).not.toContain('<AlicIva>');
    expect(c).not.toContain('FchServDesde');
    const b = aXml(cuerpoCae({ ...base, tipo: 6, neto: 1000, iva: 210, alicuotaId: 5, concepto: 2 }));
    expect(b).toContain('<AlicIva><Id>5</Id><BaseImp>1000.00</BaseImp><Importe>210.00</Importe></AlicIva>');
    expect(b).toContain('<FchServDesde>20261214</FchServDesde>');
  });

  it('un CAE de 14 dígitos no se convierte en número', () => {
    expect(parser.parse('<a><CAE>76500000000001</CAE></a>').a.CAE).toBe('76500000000001');
  });

  it('traduce la falta de delegación', () => {
    expect(explicarError('600', 'ValidacionDeToken: No aparecio CUIT en lista de relaciones')).toContain('delegación');
  });

  it('sin certificado queda apagada', () => {
    expect(leerCredenciales({} as NodeJS.ProcessEnv)).toBeNull();
    const pem = '-----BEGIN X-----\nabc\n-----END X-----';
    const env = { ARCA_CUIT_REPRESENTANTE: '30-71234567-1', ARCA_CERT: Buffer.from(pem).toString('base64'), ARCA_KEY: pem };
    expect(leerCredenciales(env as unknown as NodeJS.ProcessEnv)).toMatchObject({ entorno: 'homologacion', cert: pem });
  });

  it('genera el PDF', async () => {
    const pdf = await pdfDeFactura({
      entorno: 'homologacion', cuit: '30712345671', puntoVenta: 2, tipo: 6, numero: 1, fecha: '2026-12-14', docTipo: 99, docNro: '0',
      condicionReceptor: 5, receptorNombre: null, total: 1210, neto: 1000, iva: 210, cae: '76500000000001', caeVencimiento: '2026-12-24',
      emisor: { razonSocial: 'Comercio', domicilio: 'Calle 1', condicionIva: 'RESPONSABLE_INSCRIPTO', ingresosBrutos: null, inicioActividades: null },
      items: [{ descripcion: 'Remera', cantidad: 1, precio: 1210, importe: 1210 }],
    });
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });
});

// ── La emisión, contra un ARCA y una base de mentira ────────────────────

/** ARCA de mentira: numera como el real y puede "no contestar" después de autorizar. */
function arcaFalso() {
  const emitidos = new Map<string, { total: string; docTipo: string; docNro: string }>();
  const estado = { cortarRespuesta: false, caido: false };
  const sobre = (m: string, r: string) => ({ status: 200, body: `<Envelope><Body><${m}Response><${m}Result>${r}</${m}Result></${m}Response></Body></Envelope>` });
  const campo = (xml: string, c: string) => new RegExp(`<${c}>([^<]*)</${c}>`).exec(xml)?.[1] ?? '';
  const transporte: Transporte = async (_url, accion, xml) => {
    const { ArcaNoResponde } = await import('../../src/arca/soap');
    if (estado.caido) throw new ArcaNoResponde('timeout');
    const metodo = accion.split('/').pop()!;
    const tipo = campo(xml, 'CbteTipo');
    if (metodo === 'FEParamGetPtosVenta') return sobre(metodo, '<Errors><Err><Code>602</Code><Msg>Sin Resultados</Msg></Err></Errors>');
    if (metodo === 'FECompUltimoAutorizado') {
      const n = [...emitidos.keys()].filter((k) => k.startsWith(`${tipo}:`)).length;
      return sobre(metodo, `<CbteNro>${n}</CbteNro>`);
    }
    if (metodo === 'FECAESolicitar') {
      emitidos.set(`${tipo}:${campo(xml, 'CbteDesde')}`, { total: campo(xml, 'ImpTotal'), docTipo: campo(xml, 'DocTipo'), docNro: campo(xml, 'DocNro') });
      if (estado.cortarRespuesta) {
        estado.cortarRespuesta = false;
        throw new ArcaNoResponde('timeout');
      }
      return sobre(metodo, '<FeDetResp><FECAEDetResponse><Resultado>A</Resultado><CAE>76500000000001</CAE><CAEFchVto>20261224</CAEFchVto></FECAEDetResponse></FeDetResp>');
    }
    const c = emitidos.get(`${tipo}:${campo(xml, 'CbteNro')}`);
    if (!c) return sobre(metodo, '<Errors><Err><Code>602</Code><Msg>No existen datos</Msg></Err></Errors>');
    return sobre(metodo, `<ResultGet><ImpTotal>${c.total}</ImpTotal><DocTipo>${c.docTipo}</DocTipo><DocNro>${c.docNro}</DocNro><CodAutorizacion>76500000000009</CodAutorizacion><FchVto>20261224</FchVto><CbteFch>20261214</CbteFch></ResultGet>`);
  };
  return { transporte, emitidos, estado };
}

const turnos: Record<string, { estado: string; precio: number }> = {
  atendido: { estado: 'COMPLETADA', precio: 8000 },
  confirmado: { estado: 'CONFIRMADA', precio: 8000 },
  cancelado: { estado: 'CANCELADA', precio: 8000 },
  ausente: { estado: 'AUSENTE', precio: 8000 },
  gratis: { estado: 'COMPLETADA', precio: 0 },
};

function baseFalsa() {
  const comprobantes: any[] = [];
  const coincide = (fila: any, where: any) =>
    Object.entries(where).every(([k, v]: [string, any]) => (v && typeof v === 'object' && 'not' in v ? fila[k] !== v.not : fila[k] === v));
  const prisma = {
    arcaConfig: {
      findUnique: async () => ({
        businessId: 'b1', cuit: '30712345671', condicionIva: 'MONOTRIBUTO', puntoVenta: 2, razonSocial: 'Comercio', domicilio: 'Calle 1',
        ingresosBrutos: null, inicioActividades: null, concepto: 1, habilitadaAt: new Date(),
      }),
    },
    order: {
      findFirst: async ({ where }: any) => ({ id: where.id, status: 'CONFIRMED', total: 1500, ivaRatePercent: null, items: [], onlineOrderDetails: null, customer: null }),
      update: async () => ({}),
    },
    businessConfig: { findUnique: async () => null },
    reserva: { findFirst: async ({ where }: any) => (turnos[where.id] && where.businessId === 'b1' && where.modulo === 'TURNOS' ? { id: where.id, clienteNombre: 'Ana', fecha: '2026-12-20', servicio: { nombre: 'Corte' }, ...turnos[where.id] } : null) },
    arcaTicket: { findUnique: async () => ({ token: 't', sign: 's', venceAt: new Date(Date.now() + 3_600_000) }) },
    arcaSecuencia: { createMany: async () => ({}), updateMany: async () => ({ count: 1 }), update: async () => ({}) },
    arcaComprobante: {
      create: async ({ data }: any) => {
        const fila = { id: `c${comprobantes.length + 1}`, numero: null, estado: 'PENDIENTE', anulada: false, asociadoId: null, cae: null, caeVencimiento: null, mensaje: null, ...data };
        comprobantes.push(fila);
        return { ...fila };
      },
      findFirst: async ({ where }: any) => {
        const f = comprobantes.find((c) => coincide(c, where));
        return f ? { ...f } : null;
      },
      findMany: async ({ where }: any) => comprobantes.filter((c) => coincide(c, where)).map((c) => ({ ...c })),
      update: async ({ where, data }: any) => {
        const f = comprobantes.find((c) => c.id === where.id);
        Object.assign(f, data);
        return { ...f };
      },
    },
  };
  return { prisma, comprobantes };
}

function armar() {
  const arca = arcaFalso();
  const base = baseFalsa();
  const correos: { to: string; asunto: string; html: string }[] = [];
  const mail = { sendCustomEmail: async (to: string, asunto: string, html: string) => !!correos.push({ to, asunto, html }) };
  const service = new ArcaService(base.prisma as any, { registrar: async () => {} } as any, mail as any);
  service.transporte = arca.transporte;
  service.leerCredenciales = () => ({ entorno: 'homologacion', cuitRepresentante: '20000000001', cert: '', key: '' });
  return { service, arca, correos, ...base };
}

describe('ARCA: avisos por correo', () => {
  const datos = { cuit: '30712345671', condicionIva: 'MONOTRIBUTO' as const, puntoVenta: 2, razonSocial: 'Comercio <b>', domicilio: 'Calle 1' };

  function conConfig(previa: any) {
    const t = armar();
    const prisma = t.prisma as any;
    prisma.arcaConfig.findUnique = async () => previa;
    prisma.arcaConfig.upsert = async ({ create }: any) => create;
    prisma.arcaConfig.update = async () => ({});
    prisma.business = { findUnique: async () => ({ name: 'Mi tienda' }) };
    prisma.member = { findFirst: async () => ({ email: 'dueno@ejemplo.com' }) };
    prisma.platformAdminLog = { create: async () => ({}) };
    return t;
  }

  it('avisa a Órbita cuando aparece un CUIT nuevo, con lo que escribió el comercio escapado', async () => {
    const { service, correos } = conConfig(null);
    await service.guardarConfig('b1', 'm1', datos);
    expect(correos).toHaveLength(1);
    expect(correos[0].asunto).toBe('Mi tienda quiere facturar con ARCA');
    expect(correos[0].html).toContain('Comercio &lt;b&gt;');
  });

  it('no repite el aviso si el CUIT es el mismo', async () => {
    const { service, correos } = conConfig({ cuit: '30712345671', habilitadaAt: null });
    await service.guardarConfig('b1', 'm1', datos);
    expect(correos).toHaveLength(0);
  });

  it('no habilita si ARCA todavía no tiene la delegación', async () => {
    const t = conConfig({ cuit: '30712345671', puntoVenta: 2, habilitadaAt: null });
    let guardado = false;
    (t.prisma as any).arcaConfig.update = async () => (guardado = true);
    (t.prisma as any).arcaTicket.upsert = async () => ({});
    t.service.transporte = async () => ({
      status: 200,
      body: '<Envelope><Body><FEParamGetPtosVentaResponse><FEParamGetPtosVentaResult><Errors><Err><Code>600</Code><Msg>ValidacionDeToken: No aparecio CUIT en lista de relaciones</Msg></Err></Errors></FEParamGetPtosVentaResult></FEParamGetPtosVentaResponse></Body></Envelope>',
    });
    await expect(t.service.habilitar('a1', 'b1', true)).rejects.toThrow(/todavía no deja facturar/);
    expect(guardado).toBe(false);
    expect(t.correos).toHaveLength(0);
  });

  it('habilita aunque falte el punto de venta, y lo avisa', async () => {
    const t = conConfig({ cuit: '30712345671', puntoVenta: 2, habilitadaAt: null });
    t.service.transporte = async () => ({
      status: 200,
      body: '<Envelope><Body><FEParamGetPtosVentaResponse><FEParamGetPtosVentaResult><ResultGet><PtoVenta><Nro>5</Nro><Bloqueado>N</Bloqueado><FchBaja>NULL</FchBaja></PtoVenta></ResultGet></FEParamGetPtosVentaResult></FEParamGetPtosVentaResponse></Body></Envelope>',
    });
    expect((await t.service.habilitar('a1', 'b1', true)).aviso).toContain('punto de venta 2');
    expect(t.correos[0].html).toContain('falta el punto de venta');
  });

  it('avisa al dueño solo la vez que se lo habilita', async () => {
    const nuevo = conConfig({ cuit: '30712345671', habilitadaAt: null });
    await nuevo.service.habilitar('a1', 'b1', true);
    expect(nuevo.correos.map((c) => c.to)).toEqual(['dueno@ejemplo.com']);
    const yaEstaba = conConfig({ cuit: '30712345671', habilitadaAt: new Date() });
    await yaEstaba.service.habilitar('a1', 'b1', true);
    expect(yaEstaba.correos).toHaveLength(0);
  });
});

describe('ARCA: habilitación automática', () => {
  const PV = puntoVentaAsignado('b1');
  const datos = { cuit: '30712345671', condicionIva: 'MONOTRIBUTO' as const, puntoVenta: PV, razonSocial: 'Comercio', domicilio: 'Calle 1' };
  const puntos = (...ns: number[]) =>
    `<Envelope><Body><FEParamGetPtosVentaResponse><FEParamGetPtosVentaResult><ResultGet>${ns.map((n) => `<PtoVenta><Nro>${n}</Nro><Bloqueado>N</Bloqueado><FchBaja>NULL</FchBaja></PtoVenta>`).join('')}</ResultGet></FEParamGetPtosVentaResult></FEParamGetPtosVentaResponse></Body></Envelope>`;
  const sinDelegacion =
    '<Envelope><Body><FEParamGetPtosVentaResponse><FEParamGetPtosVentaResult><Errors><Err><Code>600</Code><Msg>ValidacionDeToken: No aparecio CUIT en lista de relaciones</Msg></Err></Errors></FEParamGetPtosVentaResult></FEParamGetPtosVentaResponse></Body></Envelope>';

  function preparar(respuesta: string, { otros = [] as any[], habilitadaAt = null as Date | null } = {}) {
    const t = armar();
    const prisma = t.prisma as any;
    const fila = { businessId: 'b1', ...datos, habilitadaAt };
    const habilitados: any[] = [];
    let previa: any = null;
    prisma.arcaConfig.findUnique = async () => previa;
    prisma.arcaConfig.upsert = async () => (previa = { ...fila });
    prisma.arcaConfig.findMany = async ({ where }: any) => (where.cuit ? otros : [fila]);
    prisma.arcaConfig.updateMany = async ({ data }: any) => {
      habilitados.push(data);
      return { count: 1 };
    };
    prisma.arcaTicket.upsert = async () => ({});
    prisma.business = { findUnique: async () => ({ name: 'Mi tienda' }) };
    prisma.member = { findFirst: async () => ({ email: 'dueno@ejemplo.com' }) };
    t.service.leerCredenciales = () => ({ entorno: 'produccion', cuitRepresentante: '20000000001', cert: '', key: '' });
    t.service.transporte = async () => ({ status: 200, body: respuesta });
    return { ...t, habilitados };
  }

  it('cada negocio tiene su número, siempre el mismo y de cuatro cifras', () => {
    expect(puntoVentaAsignado('b1')).toBe(PV);
    expect(puntoVentaAsignado('b2')).not.toBe(PV);
    expect(PV).toBeGreaterThanOrEqual(1000);
    expect(PV).toBeLessThanOrEqual(9999);
  });

  it('con la delegación y su punto de venta, se habilita al guardar y avisa al dueño', async () => {
    const t = preparar(puntos(1, PV));
    const config = await t.service.guardarConfig('b1', 'm1', datos);
    expect(config.habilitadaAt).toBeInstanceOf(Date);
    expect(t.habilitados).toHaveLength(1);
    expect(t.correos.map((c) => c.to)).toContain('dueno@ejemplo.com');
  });

  it('sin SU punto de venta no se habilita, aunque ARCA acepte la delegación (CUIT ajeno)', async () => {
    const t = preparar(puntos(1, 2, puntoVentaAsignado('b2')));
    const config = await t.service.guardarConfig('b1', 'm1', datos);
    expect(config.habilitadaAt).toBeNull();
    expect(t.habilitados).toHaveLength(0);
    expect(t.correos.map((c) => c.to)).not.toContain('dueno@ejemplo.com');
  });

  it('si ese número ya lo usa otro negocio con el mismo CUIT, queda para mirarlo a mano', async () => {
    const t = preparar(puntos(PV), { otros: [{ businessId: 'b2', puntoVenta: PV }] });
    expect((await t.service.habilitarPendientes()).habilitados).toBe(0);
    expect(t.habilitados).toHaveLength(0);
  });

  it('el cron habilita al que esperaba cuando se acepta la delegación', async () => {
    const sin = preparar(sinDelegacion);
    expect(await sin.service.habilitarPendientes()).toEqual({ probados: 1, habilitados: 0 });
    const con = preparar(puntos(PV));
    expect(await con.service.habilitarPendientes()).toEqual({ probados: 1, habilitados: 1 });
    expect(con.correos.map((c) => c.to)).toEqual(['dueno@ejemplo.com']);
  });
});

describe('ARCA: emisión', () => {
  it('emite y numera correlativo', async () => {
    const { service } = armar();
    const uno = await service.emitir('b1', 'm1', 'o1', {});
    const dos = await service.emitir('b1', 'm1', 'o2', {});
    expect(uno).toMatchObject({ estado: 'AUTORIZADA', numero: '00002-00000001', letra: 'C', dePrueba: true });
    expect(dos.numero).toBe('00002-00000002');
  });

  it('si ARCA autoriza pero la respuesta se pierde, recupera ese CAE sin pedir otro', async () => {
    const { service, arca } = armar();
    arca.estado.cortarRespuesta = true;
    const r = await service.emitir('b1', 'm1', 'o1', {});
    expect(r).toMatchObject({ estado: 'AUTORIZADA', numero: '00002-00000001', cae: '76500000000009' });
    expect(arca.emitidos.size).toBe(1);
  });

  it('con ARCA caído queda pendiente, y al reintentar sale una sola vez', async () => {
    const { service, arca } = armar();
    arca.estado.caido = true;
    const r = await service.emitir('b1', 'm1', 'o1', {});
    expect(r).toMatchObject({ estado: 'PENDIENTE', numero: null });
    expect(r.mensaje).toContain('Reintentar');
    arca.estado.caido = false;
    expect(await service.reintentar('b1', r.id)).toMatchObject({ estado: 'AUTORIZADA', numero: '00002-00000001' });
    expect(arca.emitidos.size).toBe(1);
  });

  it('anula con nota de crédito y marca la factura', async () => {
    const { service, comprobantes } = armar();
    const f = await service.emitir('b1', 'm1', 'o1', {});
    const nc = await service.anular('b1', 'm1', f.id);
    expect(nc).toMatchObject({ estado: 'AUTORIZADA', esNotaDeCredito: true, tipo: 13 });
    expect(comprobantes[0].anulada).toBe(true);
    await expect(service.anular('b1', 'm1', f.id)).rejects.toThrow(/anular/);
  });
});

describe('ARCA: turnos', () => {
  it('factura un turno atendido como servicio, con el día en que se atendió, sin tocar pedidos', async () => {
    const { service, comprobantes, prisma } = armar();
    prisma.order.update = async () => { throw new Error('un turno no toca pedidos'); };
    const f = await service.emitirTurno('b1', 'm1', 'atendido', {});
    expect(f).toMatchObject({ estado: 'AUTORIZADA', letra: 'C', total: 8000, reservaId: 'atendido' });
    expect(comprobantes[0]).toMatchObject({ concepto: 2, fechaServicio: '2026-12-20', items: [{ descripcion: 'Corte', importe: 8000 }] });
    expect(comprobantes[0].orderId).toBeUndefined();
    await service.anular('b1', 'm1', f.id);
    expect(comprobantes[1]).toMatchObject({ reservaId: 'atendido', fechaServicio: '2026-12-20', tipo: 13 });
    expect(comprobantes[0].anulada).toBe(true);
  });

  it.each([['confirmado', /atendido/], ['cancelado', /cancelado/], ['ausente', /no vino/], ['gratis', /precio/]])('no factura uno %s', async (id, motivo) => {
    const { service, arca } = armar();
    await expect(service.emitirTurno('b1', 'm1', id, {})).rejects.toThrow(motivo);
    expect(arca.emitidos.size).toBe(0);
  });

  it('la ficha del turno trae el total, a nombre de quién y lo ya emitido', async () => {
    const { service } = armar();
    await service.emitirTurno('b1', 'm1', 'atendido', {});
    expect(await service.delTurno('b1', 'atendido')).toMatchObject({ activa: true, habilitada: true, total: 8000, nombreSugerido: 'Ana', comprobantes: [{ letra: 'C', reservaId: 'atendido' }] });
  });

  it('el turno de otro negocio no existe', async () => {
    await expect(armar().service.emitirTurno('b2', 'm1', 'atendido', {})).rejects.toThrow('no existe');
  });

  it('un responsable inscripto separa el IVA que eligió para sus servicios', async () => {
    for (const [ivaServicios, neto, iva] of [['21', 6611.57, 1388.43], ['10.5', 7239.82, 760.18], ['EXENTO', 0, 0]] as const) {
      const t = armar();
      const config = await t.prisma.arcaConfig.findUnique();
      t.prisma.arcaConfig.findUnique = async () => ({ ...config, condicionIva: 'RESPONSABLE_INSCRIPTO', ivaServicios });
      await t.service.emitirTurno('b1', 'm1', 'atendido', {});
      expect(t.comprobantes[0]).toMatchObject({ tipo: 6, neto, iva, total: 8000 });
    }
  });

  it('cada ruta mira el alcance antes de llegar a la factura', async () => {
    const llamadas: string[] = [];
    const alcance = {
      de: async () => ({}),
      exige: (_a: unknown, permiso: string) => { llamadas.push(permiso); throw new Error('sin permiso'); },
      enReserva: async (_m: unknown, id: string, permiso: string) => { llamadas.push(`${id}:${permiso}`); throw new Error('sin permiso'); },
    };
    // Lo único que se le puede pedir al servicio antes de mirar el alcance es de qué turno es el comprobante.
    const arca = { turnoDe: async () => 't9' };
    const c = new ArcaTurnosController(arca as any, alcance as any);
    const ctx = { type: 'member', businessId: 'b1', memberId: 'm1', roleName: 'empleado', permissions: [] } as any;
    const rutas = [
      () => c.estado(ctx), () => c.guardar(ctx, {} as any), () => c.verificar(ctx), () => c.listar(ctx),
      () => c.delTurno(ctx, 't1'), () => c.emitir(ctx, 't1', {}), () => c.reintentar(ctx, 'c1'), () => c.anular(ctx, 'c1'), () => c.pdf(ctx, 'c1'),
    ];
    for (const r of rutas) await expect(r()).rejects.toThrow('sin permiso');
    expect(llamadas).toEqual([...Array(4).fill('config.editar'), 't1:caja.cobrar', 't1:caja.cobrar', ...Array(3).fill('t9:caja.cobrar')]);
  });
});
