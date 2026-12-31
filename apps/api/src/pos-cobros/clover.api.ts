// Las llamadas a Clover: vincular la cuenta del comercio (OAuth v2) y cobrar con sus aparatos por internet (REST Pay Display, con la app
// Cloud Pay Display abierta en el aparato). Documentación: docs.clover.com/dev → Semi-integrate with REST Pay, y Regional payment flows:
// Argentina. Vincular y mandar el cobro se probó contra el sandbox de Clover (31/12/2026); aprobarlo y devolverlo, no: hace falta un aparato con lector. Lo que no está claro va marcado con OJO.
const ESPERA_MS = 10_000;
const AMBIENTES = {
  sandbox: { entrar: 'https://sandbox.dev.clover.com', api: 'https://apisandbox.dev.clover.com' },
  produccion: { entrar: 'https://www.la.clover.com', api: 'https://api.la.clover.com' },
};

/**
 * Contra qué Clover se habla y con qué aplicación: es una sola, la de Órbita, y cada negocio la autoriza en su cuenta. `vuelta`: la Site URL
 * que tiene cargada. null: no está prendido en este servidor. El simulador vale solo en esta máquina, y no recibe el secreto.
 */
export function ambienteClover(e: Record<string, string | undefined> = process.env): { entrar: string; api: string; id: string; raid: string; secreto: string; vuelta: string } | null {
  const vuelta = e.CLOVER_VUELTA?.replace(/\/$/, '') ?? '';
  if (e.CLOVER_API_URL) {
    const base = e.CLOVER_API_URL.replace(/\/$/, '');
    try { if (['localhost', '127.0.0.1'].includes(new URL(base).hostname)) return { entrar: base, api: base, id: 'simulada', raid: 'ORBITA.simulada', secreto: 'simulado', vuelta }; } catch { /* no es una dirección: como si no estuviera */ }
  }
  const donde = AMBIENTES[e.CLOVER_AMBIENTE as keyof typeof AMBIENTES];
  return donde && e.CLOVER_APP_ID && e.CLOVER_RAID && e.CLOVER_APP_SECRET && vuelta ? { ...donde, id: e.CLOVER_APP_ID, raid: e.CLOVER_RAID, secreto: e.CLOVER_APP_SECRET, vuelta } : null;
}

/** `status` 0: no contestó, así que no se sabe si llegó. */
export class CloverError extends Error {
  constructor(readonly status: number, readonly codigo: string, mensaje: string) { super(mensaje); }
}
export interface PermisoClover { acceso: string; vence: Date; renovacion: string; renovacionVence: Date | null }
/** Con qué se le habla a la cuenta de un negocio. */
export interface AccesoClover { token: string; comercio: string }
export interface AparatoClover { serie: string; nombre: string }
export interface PagoClover {
  id: string; amount?: number; result?: string; externalPaymentId?: string;
  tender?: { labelKey?: string } | null; cardTransaction?: { entryType?: string } | null;
  refunds?: { elements?: { amount?: number }[] } | { amount?: number }[] | null;
}

function donde() {
  const a = ambienteClover();
  if (!a) throw new CloverError(503, 'apagado', 'Clover no está prendido en este servidor');
  return a;
}
async function pedir(metodo: 'GET' | 'POST', ruta: string, o: { token?: string; cuerpo?: object; espera?: number; cabeceras?: Record<string, string> } = {}): Promise<{ status: number; json: any }> {
  let status: number, json: any;
  try {
    const res = await fetch(donde().api + ruta, {
      method: metodo, body: o.cuerpo && JSON.stringify(o.cuerpo), signal: AbortSignal.timeout(o.espera ?? ESPERA_MS),
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Orbita-POS/1.0', ...(o.token && { Authorization: `Bearer ${o.token}` }), ...o.cabeceras },
    });
    status = res.status;
    json = await res.json().catch(() => null);
  } catch (e) { if (e instanceof CloverError) throw e; throw new CloverError(0, 'sin_respuesta', 'Clover no contestó'); }
  // 209: se canceló en el aparato. No es un cobro.
  if (status >= 300 || status === 209) throw new CloverError(status, String(json?.code ?? json?.type ?? '').slice(0, 80), String(json?.message ?? '').slice(0, 200));
  return { status, json };
}

function permiso(json: any): PermisoClover {
  if (!json?.access_token || !json.refresh_token) throw new CloverError(502, 'incompleta', 'Clover no devolvió el permiso');
  const fecha = (s: unknown) => (Number(s) > 0 ? new Date(Number(s) * 1000) : null);
  return { acceso: json.access_token, vence: fecha(json.access_token_expiration) ?? new Date(Date.now() + 5 * 60_000), renovacion: json.refresh_token, renovacionVence: fecha(json.refresh_token_expiration) };
}
/** Lo que se le manda al aparato: cuál, y qué aplicación le habla (`X-POS-Id` lleva el Remote App ID, no el nombre de la caja). */
const alAparato = (serie: string, mas: Record<string, string> = {}) => ({ 'X-Clover-Device-Id': serie, 'X-POS-Id': ambienteClover()?.raid ?? '', ...mas });
const enMerchant = (a: AccesoClover, ruta: string) => `/v3/merchants/${encodeURIComponent(a.comercio)}${ruta}`;
/** El id con el que Clover conoce el cobro: admite 32 letras, justo un uuid sin guiones. */
export const externo = (cobro: string) => cobro.replace(/-/g, '');

export const clover = {
  /** A dónde va el propietario para autorizar a Órbita. */
  entrar: () => { const a = donde(); return `${a.entrar}/oauth/v2/authorize?${new URLSearchParams({ client_id: a.id, redirect_uri: a.vuelta })}`; },
  permiso: async (code: string) => { const { id, secreto } = donde(); return permiso((await pedir('POST', '/oauth/v2/token', { cuerpo: { client_id: id, client_secret: secreto, code } })).json); },
  /** Cada permiso de renovación sirve una sola vez. Si ya se usó y se perdió la respuesta, `recuperar` con ese mismo da otro. */
  renovar: async (renovacion: string) => permiso((await pedir('POST', '/oauth/v2/refresh', { cuerpo: { client_id: donde().id, refresh_token: renovacion } })).json),
  recuperar: async (renovacion: string) => { const { id, secreto } = donde(); return permiso((await pedir('POST', '/oauth/v2/recovery', { cuerpo: { client_id: id, client_secret: secreto, recovery_token: renovacion } })).json); },

  nombre: async (a: AccesoClover): Promise<string> => String((await pedir('GET', enMerchant(a, ''), { token: a.token })).json?.name ?? '').slice(0, 120),
  aparatos: async (a: AccesoClover): Promise<AparatoClover[]> => {
    const { json } = await pedir('GET', enMerchant(a, '/devices'), { token: a.token });
    return (json?.elements ?? []).filter((d: any) => typeof d?.serial === 'string' && d.serial).map((d: any) => ({ serie: d.serial, nombre: `${nombreAparato(d.productName ?? d.model)} terminado en ${d.serial.slice(-4)}` }));
  },
  /** Los pagos de un cobro. Se puede preguntar sin molestar al aparato, pero lo que se está pagando recién aparece al terminar. */
  pagos: async (a: AccesoClover, cobro: string): Promise<PagoClover[]> => {
    const { json } = await pedir('GET', `${enMerchant(a, '/payments')}?${new URLSearchParams({ filter: `externalPaymentId=${externo(cobro)}`, expand: 'tender,cardTransaction,refunds' })}`, { token: a.token });
    // Por si el filtro no se respeta: solo los de este cobro.
    return (json?.elements ?? []).filter((p: any) => p?.id && p.externalPaymentId === externo(cobro));
  },
  /**
   * Manda el importe y **espera a que se pague**: contesta recién ahí, o cuando se cancela o vence. Repetirlo con el mismo cobro no lo cobra
   * dos veces. OJO: `regionalExtras` no figura en la referencia de esta llamada, sí en la página de Argentina ("only to REST integrations").
   */
  cobrar: async (a: AccesoClover, d: { cobro: string; serie: string; centavos: number; debito: boolean; segundos: number }): Promise<PagoClover | null> => (await pedir('POST', '/connect/v1/payments', {
    token: a.token, espera: (d.segundos + 20) * 1000,
    cabeceras: alAparato(d.serie, { 'Idempotency-Key': externo(d.cobro), 'X-Clover-Timeout': String(d.segundos) }),
    cuerpo: {
      amount: d.centavos, externalPaymentId: externo(d.cobro), final: true,
      // Sin internet el aparato no puede avisar que cobró, y con extracción se cobraría otro importe.
      deviceOptions: { disableCashback: true, offlineOptions: { allowOfflinePayment: false } },
      // Sin la pantalla del número de factura. Las cuotas: con débito no hay, con crédito se eligen en el aparato.
      regionalExtras: { currency: 'ARS', argentina: { skipInvoiceDisplay: true, ...(d.debito && { numInstallments: 1 }) } },
    },
  })).json?.payment ?? null,
  /** Corta lo que el aparato esté haciendo. Que conteste bien no dice que lo cortó: lo dice la respuesta del cobro. */
  cancelar: (a: AccesoClover, serie: string) => pedir('POST', '/connect/v1/device/cancel', { token: a.token, cuerpo: {}, cabeceras: alAparato(serie) }),
  /** Vuelve a la pantalla de inicio: si no, queda en la del último pago. */
  inicio: (a: AccesoClover, serie: string) => pedir('POST', '/connect/v1/device/welcome', { token: a.token, cuerpo: {}, cabeceras: alAparato(serie) }),
  /** Siempre entero. Lo hace el aparato: tiene que estar prendido. */
  devolver: async (a: AccesoClover, d: { cobro: string; pago: string; serie: string }): Promise<boolean> => {
    const { json } = await pedir('POST', `/connect/v1/payments/${encodeURIComponent(d.pago)}/refunds`, { token: a.token, espera: 40_000, cabeceras: alAparato(d.serie, { 'Idempotency-Key': `${externo(d.cobro)}dev` }), cuerpo: { fullRefund: true } });
    return !!json?.refund?.id;
  },
};
/** "CLOVER_FLEX_3" o "Clover_C405" → "Clover Flex 3", "Clover C405". */
export const nombreAparato = (s: unknown) => (typeof s === 'string' && s ? s : 'Clover').split(/[_\s]+/).map((p) => (/\d/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())).join(' ');
