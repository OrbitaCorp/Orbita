// Las llamadas a Payway para cobrar en sus terminales: "Pos Integrado ECR" (API Paystore Terminals), por internet y sin cables.
// Documentación: docs.payway.com.ar/docs/terminal-integrada-api (portal nuevo, 31/12/2026). Nunca se probó contra Payway de verdad: lo que ahí no
// está claro va marcado con OJO, para revisarlo cuando haya claves.
import { createHash } from 'crypto';
import { formatearCuit } from '../common/utils/cuit';

const ESPERA_MS = 10_000;
const AMBIENTES = {
  homologacion: { base: 'https://api-homo.payway.com.ar', subred: '9' },
  produccion: { base: 'https://api.payway.com.ar', subred: '2' },
};

/** Contra qué Payway se habla. null: no está prendido en este servidor. El simulador vale solo en esta máquina. */
export function ambientePayway(cual = process.env.PAYWAY_AMBIENTE, simulador = process.env.PAYWAY_API_URL): { base: string; subred: string } | null {
  if (simulador) {
    try { if (['localhost', '127.0.0.1'].includes(new URL(simulador).hostname)) return { base: simulador.replace(/\/$/, ''), subred: '9' }; } catch { /* no es una dirección: como si no estuviera */ }
  }
  return AMBIENTES[cual as keyof typeof AMBIENTES] ?? null;
}

/** `status` 0: no contestó. */
export class PaywayError extends Error {
  constructor(readonly status: number, readonly codigo: string, mensaje: string) { super(mensaje); }
}
export interface ClavesPayway { cuit: string; publica: string; secreta: string }

export type EstadoPayway = 'PAYMENT_REQUEST' | 'PROCESSING_PAYMENT' | 'WAITING_CONFIRMATION' | 'CONFIRM_REQUEST' | 'PROCESSING_CONFIRMATION' | 'UNDO_REQUEST' | 'PROCESSING_UNDO' | 'CONFIRMED' | 'DECLINED' | 'UNDONE' | 'ERROR';
export interface PagoPayway {
  payment_id: string; payment_status: EstadoPayway; payment_request_date?: string; installments_number?: number | null;
  card_brand?: string | null; card_brand_product?: string | null; card_type?: string | null; client_receipt_detail?: string | null; acquirer_response_code?: string | null;
}
export interface AnulacionPayway { reversal_status: string; reversal_request_date?: string; acquirer_response_code?: string | null }

const tokens = new Map<string, { token: string; hasta: number }>();
const claveDe = (base: string, c: ClavesPayway) => createHash('sha256').update(`${base}|${c.publica}|${c.secreta}`).digest('hex');

async function pedir(url: string, o: RequestInit): Promise<{ status: number; json: unknown }> {
  try {
    const res = await fetch(url, { ...o, signal: AbortSignal.timeout(ESPERA_MS) });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch { throw new PaywayError(0, 'sin_respuesta', 'Payway no contestó'); }
}
function fallar(status: number, json: unknown): never {
  const e = (json as { errors?: Record<string, unknown>[] } | null)?.errors?.[0] ?? {};
  throw new PaywayError(status, String(e.code ?? '').trim(), `${String(e.title ?? e.Title ?? '').trim()} ${String(e.message ?? '').trim()}`.trim());
}

function donde() {
  const a = ambientePayway();
  if (!a) throw new PaywayError(503, 'apagado', 'Payway no está prendido en este servidor');
  return a;
}
/** OJO: el texto dice POST y el ejemplo, GET. Se usa el del ejemplo. */
async function token(c: ClavesPayway, nuevo = false): Promise<string> {
  const { base } = donde();
  const clave = claveDe(base, c);
  const guardado = tokens.get(clave);
  if (!nuevo && guardado && guardado.hasta > Date.now()) return guardado.token;
  const { status, json } = await pedir(`${base}/v1/oauth/accesstoken?grant_type=client_credentials`, { headers: { Accept: 'application/json', Authorization: `Basic ${Buffer.from(`${c.publica}:${c.secreta}`).toString('base64')}` } });
  const r = json as { access_token?: string; expires_in?: string | number } | null;
  if (status >= 300) fallar(status, json);
  if (!r?.access_token) throw new PaywayError(502, 'incompleta', 'Payway no devolvió el permiso');
  // Un minuto antes de que venza, para no llegar justo.
  tokens.set(clave, { token: r.access_token, hasta: Date.now() + Math.max(0, (Number(r.expires_in) || 0) - 60) * 1000 });
  return r.access_token;
}

async function llamar(c: ClavesPayway, metodo: 'GET' | 'POST' | 'PUT', ruta: string, cuerpo?: object): Promise<unknown> {
  const { base, subred } = donde();
  const q = new URLSearchParams({ cuit_cuil: formatearCuit(c.cuit), ...(metodo !== 'POST' && { subnet_acquirer_id: subred }) });
  for (let renovado = false; ; renovado = true) {
    const acceso = await token(c, renovado);
    const { status, json } = await pedir(`${base}/v1/paystore_terminals/${ruta}?${q}`, {
      method: metodo, body: cuerpo && JSON.stringify(cuerpo),
      headers: { Accept: 'application/json', Authorization: `Bearer ${acceso}`, ...(cuerpo && { 'Content-Type': 'application/json' }) },
    });
    if (status < 300) return json;
    // El permiso pudo vencer antes de lo que decía: con uno nuevo, una sola vez. No llegó a hacerse nada.
    if (status !== 401 || renovado) fallar(status, json);
  }
}

/** OJO: la tabla dice que las consultas vienen en una lista (`content_response`) y el ejemplo, sueltas. Se aceptan las dos. */
function filas(json: unknown): Record<string, unknown>[] {
  const r = json as { content_response?: unknown } | null;
  return r?.content_response === undefined ? (r ? [r as Record<string, unknown>] : []) : [r.content_response].flat().filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
}
const pagos = (json: unknown) => filas(json).map((x) => x.payment_data as PagoPayway | undefined).filter((x): x is PagoPayway => !!x?.payment_id);
function unPago(json: unknown): PagoPayway {
  const p = pagos(json)[0];
  if (!p) throw new PaywayError(502, 'incompleta', 'Payway no devolvió el pago');
  return p;
}

const PAGOS = 'terminal_payments/payments';
const PROGRAMA = { ecr_provider: 'Orbita', ecr_name: 'Orbita POS', ecr_version: '1.0' };
/** Las búsquedas exigen fecha y no pasan de un día. OJO: no dice en qué hora está; se miran los días en que cae por UTC y por hora argentina. */
export function diasDe(pedido: Date): string[] {
  return [...new Set([-180, 0, 10].map((min) => new Date(pedido.getTime() + min * 60_000).toISOString().slice(0, 10)))];
}
export const payway = {
  probar: async (c: ClavesPayway) => { await token(c, true); },
  /** El texto de la terminal entra en 20 letras. Los importes van en centavos. OJO: el portal nuevo da las cuotas por obligatorias; sin ellas las elige la terminal. */
  crear: async (c: ClavesPayway, d: { id: string; terminal: string; centavos: number; texto: string; cuotas: number | null }) => unPago(await llamar(c, 'POST', PAGOS, { payment_request_data: {
    subnet_acquirer_id: donde().subred, payment_amount: String(d.centavos), terminal_menu_text: d.texto.slice(0, 20), ecr_transaction_id: d.id,
    ...PROGRAMA, change_amount: '0', installments_number: d.cuotas,
    print_method: 'MOBITEF_NON_FISCAL', print_copies: 'BOTH', terminals_list: [{ terminal_id: d.terminal }], terminal_operation_method: 'CARD',
  } })),
  ver: async (c: ClavesPayway, pago: string) => unPago(await llamar(c, 'GET', `${PAGOS}/${encodeURIComponent(pago)}`)),
  /** Los que se pidieron con el id de un cobro nuestro. No tiene clave de idempotencia: así se sabe si uno llegó. */
  buscar: async (c: ClavesPayway, id: string, pedido: Date) => (await Promise.all(diasDe(pedido).map(async (dia) => pagos(await llamar(c, 'POST', `${PAGOS}/searches`, {
    filters: [{ operation: 'btw', field: 'payment_date', values: [`${dia}T00:00:00.000Z`, `${dia}T23:59:59.999Z`] }, { operation: 'eq', field: 'ecr_transaction_id', values: [id] }], paging: { page_size: '10', page_number: '0' }, sorting: { sort_order: 'DESC', sort_by: 'payment_date' },
  }))))).flat(),
  cancelar: (c: ClavesPayway, pago: string) => llamar(c, 'PUT', `${PAGOS}/${encodeURIComponent(pago)}/cancellations`),
  /** OJO: el portal nuevo ya no la nombra (de aprobado pasa solo a CONFIRMED). Queda por si alguna terminal la espera; la dirección es una suposición. */
  confirmar: (c: ClavesPayway, pago: string) => llamar(c, 'PUT', `${PAGOS}/${encodeURIComponent(pago)}/confirmations`),
  /** Anula (mismo lote) o devuelve (lote cerrado): lo decide Payway. Siempre entero. Le aparece a la terminal como otro pedido. */
  anular: (c: ClavesPayway, d: { pago: string; id: string; terminal: string; texto: string }) => llamar(c, 'POST', 'terminal_reversals/reversals', { reversal_request_data: {
    subnet_acquirer_id: donde().subred, payment_id: d.pago, ecr_transaction_id: d.id, terminal_menu_text: d.texto.slice(0, 20), ...PROGRAMA, change_amount: '0', print_copies: 'BOTH', terminals_list: [{ terminal_id: d.terminal }],
  } }),
  /** La última que se pidió por ese pago, o null. */
  verAnulacion: async (c: ClavesPayway, pago: string): Promise<AnulacionPayway | null> => {
    let json: unknown;
    try { json = await llamar(c, 'GET', `terminal_reversals/reversals/${encodeURIComponent(pago)}`); } catch (e) { if (e instanceof PaywayError && e.status === 404) return null; throw e; }
    return filas(json).map((x) => x.reversal_data as AnulacionPayway | undefined).filter((x): x is AnulacionPayway => !!x?.reversal_status)
      .sort((a, b) => (b.reversal_request_date ?? '').localeCompare(a.reversal_request_date ?? ''))[0] ?? null;
  },
};
