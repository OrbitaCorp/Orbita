import { baseMp, provinciaMp } from './mercadopago.api';
import { estadoDe, medioDe } from './mercadopago.procesador';
import { ambienteClover, CloverError, externo, nombreAparato } from './clover.api';
import { estadoPagoClover, finDe, medioClover } from './clover.procesador';
import { ambienteNave, leerAvisoNave } from './nave.api';
import { estadoPagoNave, medioNave, pasoNave } from './nave.procesador';
import { ambientePayway, diasDe } from './payway.api';
import { pasoDeCierre, tocaReintentar } from './payway.lotes';
import { medioPayway, pasoDe } from './payway.procesador';

describe('Mercado Pago en la caja', () => {
  it('el simulador vale solo en esta máquina: a otro lado no se le manda el token', () => {
    expect(baseMp('http://localhost:3140/')).toBe('http://localhost:3140');
    for (const otra of ['https://malo.com', 'http://localhost.malo.com', 'no es una dirección', '', undefined]) expect(baseMp(otra)).toBe('https://api.mercadopago.com');
  });
  it('las dos provincias que se llaman distinto', () => {
    expect(['Ciudad Autónoma de Buenos Aires', 'Tierra del Fuego', 'Misiones'].map(provinciaMp)).toEqual(['Capital Federal', 'Tierra del Fuego', 'Misiones']);
  });
  it('anota la tarjeta que se usó, no la que se había elegido', () => {
    expect(['credit_card', 'debit_card', 'prepaid_card', 'qr', 'account_money', 'otra', undefined].map((t) => medioDe(t, 'DEBIT_CARD'))).toEqual(['CREDIT_CARD', 'DEBIT_CARD', 'DEBIT_CARD', 'QR', 'QR', 'DEBIT_CARD', 'DEBIT_CARD']);
  });
  it('lo que no se conoce sigue esperando: nunca se da por pago', () => {
    expect(['processed', 'canceled', 'expired', 'refunded', 'created', 'action_required', 'otra'].map(estadoDe)).toEqual(['PAGADO', 'CANCELADO', 'VENCIDO', 'DEVUELTO', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE']);
  });
});

describe('Payway en la caja', () => {
  it('apagado si nadie dijo contra cuál va, y el simulador vale solo en esta máquina', () => {
    expect(ambientePayway(undefined, undefined)).toBeNull();
    expect(ambientePayway('otra', 'https://malo.com')).toBeNull();
    expect(ambientePayway('produccion', 'http://localhost.malo.com')).toEqual({ base: 'https://api.payway.com.ar', subred: '2', recurso: 'paystore_terminals' });
    expect(ambientePayway('homologacion', '')).toEqual({ base: 'https://api-homo.payway.com.ar', subred: '9', recurso: 'paystore_terminals_mock' });
    expect(ambientePayway('produccion', 'http://localhost:3141/')?.base).toBe('http://localhost:3141');
  });
  it('busca un pago en el día en que se pidió, por UTC y por hora argentina', () => {
    expect(diasDe(new Date('2027-01-10T15:00:00Z'))).toEqual(['2027-01-10']);
    expect(diasDe(new Date('2027-01-11T01:00:00Z'))).toEqual(['2027-01-10', '2027-01-11']);
    expect(diasDe(new Date('2027-01-10T23:55:00Z'))).toEqual(['2027-01-10', '2027-01-11']);
  });
  it('aprobado por el banco no es pagado hasta que queda confirmado, y lo que no se conoce sigue esperando', () => {
    expect(['CONFIRMED', 'DECLINED', 'UNDONE', 'ERROR', 'PAYMENT_REQUEST', 'WAITING_CONFIRMATION', 'PROCESSING_CONFIRMATION', 'otro'].map((s) => pasoDe(s).estado)).toEqual(['PAGADO', 'CANCELADO', 'CANCELADO', 'CANCELADO', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE']);
  });
  it('un cierre de lote vale solo si Payway lo confirma, y el que falla se repite sin insistir de más', () => {
    expect(['CONFIRMED', 'DECLINED', 'ERROR', 'SETTLEMENT_REQUEST', 'PROCESSING_SETTLEMENT', 'otro'].map(pasoDeCierre)).toEqual(['CERRADO', 'FALLO', 'FALLO', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE']);
    const ahora = new Date('2027-01-10T23:00:00Z');
    const hace = (min: number) => new Date(ahora.getTime() - min * 60_000);
    expect([tocaReintentar(hace(59), 1, ahora), tocaReintentar(hace(60), 1, ahora), tocaReintentar(hace(60), 5, ahora)]).toEqual([false, true, false]);
  });
  it('saca con qué tarjeta se pagó de lo que dice Payway, y si no alcanza queda la elegida', () => {
    const medio = (d: object) => medioPayway({ payment_id: 'x', payment_status: 'CONFIRMED', ...d }, 'DEBIT_CARD');
    expect(medio({ card_type: 'QR_CODE' })).toBe('QR');
    expect(medio({ card_brand: 'VISA', client_receipt_detail: 'COMPRA\nAIP: A0000000031010 VISA DEBITO\nNRO. COM: 1' })).toBe('DEBIT_CARD');
    expect(medio({ card_brand: 'VISA', client_receipt_detail: 'COMPRA\nAIP: A0000000031010 VISA CRÉDITO' })).toBe('CREDIT_CARD');
    expect(medio({ card_brand: 'VISA', installments_number: 3 })).toBe('CREDIT_CARD');
    expect(medio({ card_brand: 'VISA' })).toBe('DEBIT_CARD');
  });
});

describe('Nave en la caja', () => {
  it('apagado si nadie dijo contra cuál va, y el simulador vale solo en esta máquina', () => {
    const claves = { NAVE_CLIENT_ID: 'a', NAVE_CLIENT_SECRET: 'b', NAVE_AUDIENCE: 'c' };
    expect(ambienteNave({})).toBeNull();
    expect(ambienteNave({ ...claves, NAVE_AMBIENTE: 'otra', NAVE_API_URL: 'https://malo.com' })).toBeNull();
    expect(ambienteNave({ ...claves, NAVE_AMBIENTE: 'produccion', NAVE_CLIENT_SECRET: '' })).toBeNull();
    expect(ambienteNave({ ...claves, NAVE_AMBIENTE: 'produccion', NAVE_API_URL: 'http://localhost.malo.com' })?.api).toBe('https://api.ranty.io');
    expect(ambienteNave({ ...claves, NAVE_AMBIENTE: 'sandbox' })).toEqual({ permiso: 'https://homoservices.apinaranja.com', api: 'https://e3-api.ranty.io', claves: { clientId: 'a', clientSecret: 'b', audiencia: 'c' } });
    // Al simulador no le llega la credencial.
    expect(ambienteNave({ ...claves, NAVE_AMBIENTE: 'produccion', NAVE_API_URL: 'http://localhost:3142/' })).toEqual({ permiso: 'http://localhost:3142', api: 'http://localhost:3142', claves: { clientId: 'simulado', clientSecret: 'simulado', audiencia: 'simulado' } });
  });
  it('un rechazo no lo cierra, y lo que no se conoce sigue esperando: nunca se da por pago', () => {
    expect(['SUCCESS_PROCESSED', 'DISABLED', 'BLOCKED', 'EXPIRED', 'PENDING', 'PROCESSED', 'FAILURE_PROCESSED', 'otro', undefined].map((s) => pasoNave(s).estado)).toEqual(['PAGADO', 'CANCELADO', 'CANCELADO', 'VENCIDO', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE']);
    expect(['APPROVED', 'CHARGEBACK_REVIEW', 'CANCELLED', 'REFUNDED', 'REJECTED', 'PENDING', 'otro'].map((name) => estadoPagoNave({ id: 'x', status: { name } }))).toEqual(['PAGADO', 'PAGADO', 'DEVUELTO', 'DEVUELTO', 'CANCELADO', 'PENDIENTE', 'PENDIENTE']);
  });
  it('anota con qué se pagó de verdad', () => {
    const medio = (payment_method?: object) => medioNave({ id: 'x', payment_method }, 'DEBIT_CARD');
    expect([{ type: 'card_payment', card_type: 'CREDIT' }, { type: 'card_payment', card_type: 'PREPAID' }, { type: 'account_money' }, { type: 'card_payment' }, undefined].map(medio)).toEqual(['CREDIT_CARD', 'DEBIT_CARD', 'QR', 'DEBIT_CARD', 'DEBIT_CARD']);
  });
  it('de un aviso solo toma los ids', () => {
    const a = '11111111-1111-4111-8111-111111111111';
    expect(leerAvisoNave({ external_payment_id: a, payment_id: a, payment_check_url: 'https://malo.com' })).toEqual({ cobro: a, pago: a, orden: undefined });
    expect(leerAvisoNave({ external_payment_id: a, payment_id: '../otra', payment_request_id: { a: 1 } })).toEqual({ cobro: a, pago: undefined, orden: undefined });
    for (const malo of [null, undefined, {}, { external_payment_id: 'pedido-1' }, { external_payment_id: [a] }]) expect(leerAvisoNave(malo as never)).toBeNull();
  });
});

describe('Clover en la caja', () => {
  it('se prende solo con todo cargado, y el simulador vale solo en esta máquina', () => {
    const e = { CLOVER_AMBIENTE: 'produccion', CLOVER_APP_ID: 'a', CLOVER_RAID: 'd.a', CLOVER_APP_SECRET: 'b', CLOVER_VUELTA: 'https://api.orbita.site/api/v1/pos/clover/vuelta/' };
    expect(ambienteClover({})).toBeNull();
    for (const falta of ['CLOVER_APP_ID', 'CLOVER_RAID', 'CLOVER_APP_SECRET', 'CLOVER_VUELTA', 'CLOVER_AMBIENTE']) expect(ambienteClover({ ...e, [falta]: '' })).toBeNull();
    expect(ambienteClover({ ...e, CLOVER_API_URL: 'http://localhost.malo.com' })).toEqual({ entrar: 'https://www.la.clover.com', api: 'https://api.la.clover.com', id: 'a', raid: 'd.a', secreto: 'b', vuelta: 'https://api.orbita.site/api/v1/pos/clover/vuelta' });
    expect(ambienteClover({ ...e, CLOVER_API_URL: 'http://localhost:3143/' })).toMatchObject({ api: 'http://localhost:3143', secreto: 'simulado' });
  });
  it('solo es pago lo que Clover dice que se cobró', () => {
    expect(['SUCCESS', 'AUTH', 'VOIDED', 'FAIL', 'INITIATED', 'OFFLINE_RETRYING', 'otro', undefined].map((result) => estadoPagoClover({ id: 'x', result, amount: 5 }))).toEqual(['PAGADO', 'PAGADO', 'DEVUELTO', 'RECHAZADO', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE']);
    const con = (amount: number) => estadoPagoClover({ id: 'x', result: 'SUCCESS', amount: 500, refunds: { elements: [{ amount }] } });
    expect([con(500), con(100)]).toEqual(['DEVUELTO', 'PAGADO']);
  });
  it('un error que no se conoce no lo da por terminado', () => {
    const fin = (status: number, m = '') => finDe(new CloverError(status, '', m));
    expect([fin(209), fin(400, 'The payment request was canceled.'), fin(504, 'could not establish a connection'), fin(501), fin(400, 'Declined')]).toEqual(['CANCELADO', 'CANCELADO', 'SIN_APARATO', 'SIN_APARATO', 'RECHAZADO']);
    expect([fin(0), fin(500), fin(503, 'busy'), fin(504), finDe(new Error('x'))]).toEqual([null, null, null, null, null]);
  });
  it('con qué se pagó, el id y el nombre del aparato', () => {
    const medio = (labelKey?: string, entryType?: string) => medioClover({ id: 'x', tender: { labelKey }, cardTransaction: { entryType } }, 'DEBIT_CARD');
    expect([medio('com.clover.tender.credit_card'), medio('com.clover.tender.debit_card'), medio('com.clover.tender.debit_card', 'QR_CODE'), medio()]).toEqual(['CREDIT_CARD', 'DEBIT_CARD', 'QR', 'DEBIT_CARD']);
    expect(externo('11111111-1111-4111-8111-111111111111')).toHaveLength(32);
    expect([nombreAparato('CLOVER_FLEX_3'), nombreAparato('Clover_C405'), nombreAparato(undefined)]).toEqual(['Clover Flex 3', 'Clover C405', 'Clover']);
  });
});
