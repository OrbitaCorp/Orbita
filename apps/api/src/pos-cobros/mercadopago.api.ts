// Las llamadas a Mercado Pago para cobrar en un local (Orders API): el QR con importe y el posnet Point. Van a mano y no con el
// SDK porque la versión que usamos (3.2.0) no trae las sucursales, las cajas ni las órdenes de un local.
// Documentación: mercadopago.com.ar/developers → Código QR y Mercado Pago Point.

const MP = 'https://api.mercadopago.com';
const ESPERA_MS = 10_000;

/** `status` 0: no contestó. */
export class MpError extends Error {
  constructor(readonly status: number, readonly codigo: string, mensaje: string) { super(mensaje); }
}

/** Para probar sin Mercado Pago se puede apuntar a un simulador, pero solo en esta máquina: nunca a otro host. */
export function baseMp(otra = process.env.MERCADOPAGO_API_URL): string {
  if (!otra) return MP;
  try { return ['localhost', '127.0.0.1'].includes(new URL(otra).hostname) ? otra.replace(/\/$/, '') : MP; } catch { return MP; }
}

async function llamar<T>(token: string, metodo: 'GET' | 'POST' | 'PATCH', ruta: string, cuerpo?: object, clave?: string, extra?: Record<string, string>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseMp()}${ruta}`, {
      method: metodo, signal: AbortSignal.timeout(ESPERA_MS), body: cuerpo && JSON.stringify(cuerpo),
      headers: { Authorization: `Bearer ${token}`, ...(cuerpo && { 'Content-Type': 'application/json' }), ...(clave && { 'X-Idempotency-Key': clave }), ...extra },
    });
  } catch { throw new MpError(0, 'sin_respuesta', 'Mercado Pago no contestó'); }
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.ok) return json as T;
  // Según el servicio, el error viene suelto o adentro de `errors`.
  const e = ((json?.errors as Record<string, unknown>[] | undefined)?.[0] ?? json ?? {}) as Record<string, unknown>;
  throw new MpError(res.status, String(e.code ?? e.error ?? ''), String(e.message ?? res.statusText));
}

export interface Sucursal { id: string | number; name?: string; external_id?: string; location?: { address_line?: string } }
export interface Lugar { street_name: string; street_number: string; city_name: string; state_name: string; latitude: number; longitude: number }
export interface Orden {
  id: string; status: string; external_reference?: string; type_response?: { qr_data?: string };
  transactions?: { payments?: { status_detail?: string; payment_method?: { type?: string } }[] };
}
export interface Posnet { id: string; operating_mode?: string; store_id?: string | number | null; pos_id?: string | number | null }

/** Sin esto no deja cancelar un cobro que el posnet ya tiene en pantalla. En un QR no cambia nada. */
const CANCELAR_EN_POSNET = { 'x-allow-cancelable-status': 'at_terminal' };

export const mpLocal = {
  sucursales: async (token: string, usuario: string): Promise<Sucursal[]> =>
    (await llamar<{ results?: Sucursal[] }>(token, 'GET', `/users/${encodeURIComponent(usuario)}/stores/search?limit=50`))?.results ?? [],
  crearSucursal: (token: string, usuario: string, d: { name: string; external_id: string; location: Lugar }) =>
    llamar<Sucursal>(token, 'POST', `/users/${encodeURIComponent(usuario)}/stores`, d),
  crearCaja: (token: string, d: { nombre: string; sucursal: string; externalId: string }) =>
    llamar<unknown>(token, 'POST', '/v2/pos', { name: d.nombre, store_id: d.sucursal, external_id: d.externalId, config: { qr: { operating_mode: 'pdv' } } }, d.externalId),
  crearOrden: (token: string, d: { id: string; caja: string; monto: string; detalle: string; minutos: number }) =>
    llamar<Orden>(token, 'POST', '/v1/orders', {
      type: 'qr', total_amount: d.monto, description: d.detalle, external_reference: d.id, expiration_time: `PT${d.minutos}M`,
      config: { qr: { external_pos_id: d.caja, mode: 'dynamic' } }, transactions: { payments: [{ amount: d.monto }] },
      items: [{ title: d.detalle, unit_price: d.monto, quantity: 1, unit_measure: 'unit' }],
    }, d.id),
  posnets: async (token: string): Promise<Posnet[]> =>
    (await llamar<{ data?: { terminals?: Posnet[] } }>(token, 'GET', '/terminals/v1/list?limit=50'))?.data?.terminals ?? [],
  /** PDV: recibe los cobros de la caja. STANDALONE: el comerciante teclea el importe en el aparato, como viene de fábrica. */
  modoPosnet: (token: string, id: string, modo: 'PDV' | 'STANDALONE') =>
    llamar<unknown>(token, 'PATCH', '/terminals/v1/setup', { terminals: [{ id, operating_mode: modo }] }),
  mandarAlPosnet: (token: string, d: { id: string; posnet: string; tarjeta: 'debit_card' | 'credit_card'; monto: string; detalle: string; minutos: number }) =>
    llamar<Orden>(token, 'POST', '/v1/orders', {
      type: 'point', description: d.detalle, external_reference: d.id, expiration_time: `PT${d.minutos}M`,
      config: { point: { terminal_id: d.posnet }, payment_method: { default_type: d.tarjeta } }, transactions: { payments: [{ amount: d.monto }] },
    }, d.id),
  verOrden: (token: string, orden: string) => llamar<Orden>(token, 'GET', `/v1/orders/${encodeURIComponent(orden)}`),
  cancelarOrden: (token: string, orden: string, clave: string) => llamar<Orden>(token, 'POST', `/v1/orders/${encodeURIComponent(orden)}/cancel`, undefined, clave, CANCELAR_EN_POSNET),
  devolverOrden: (token: string, orden: string, clave: string) => llamar<Orden>(token, 'POST', `/v1/orders/${encodeURIComponent(orden)}/refund`, undefined, clave),
};

// ─── Dónde queda el local ───
// Mercado Pago pide las coordenadas de la sucursal. Salen de Georef, el servicio público de direcciones del Estado.

const GEOREF = 'https://apis.datos.gob.ar/georef/api';
const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
/** Los nombres oficiales de estas dos provincias no son los que usa Mercado Pago. */
export const provinciaMp = (p: string): string => (sinTildes(p).startsWith('ciudad autonoma') ? 'Capital Federal' : sinTildes(p).startsWith('tierra del fuego') ? 'Tierra del Fuego' : p);

/** La esquina exacta si la encuentra; si no, el centro de la ciudad. null: ni la ciudad. */
export async function ubicar(d: { calle: string; numero: string; ciudad: string; provincia: string }): Promise<{ latitude: number; longitude: number } | null> {
  const traer = async (ruta: string, q: Record<string, string>) => {
    const res = await fetch(`${GEOREF}/${ruta}?${new URLSearchParams({ ...q, max: '1' })}`, { signal: AbortSignal.timeout(8_000) }).catch(() => null);
    return res?.ok ? ((await res.json().catch(() => null)) as Record<string, Record<string, { lat: number | null; lon: number | null }>[]> | null) : null;
  };
  const punto = (p?: { lat: number | null; lon: number | null }) => (p?.lat != null && p.lon != null ? { latitude: p.lat, longitude: p.lon } : null);
  const exacta = await traer('direcciones', { direccion: `${d.calle} ${d.numero}`, localidad: d.ciudad, provincia: d.provincia });
  return punto(exacta?.direcciones?.[0]?.ubicacion) ?? punto((await traer('localidades', { nombre: d.ciudad, provincia: d.provincia }))?.localidades?.[0]?.centroide);
}
