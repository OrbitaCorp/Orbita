// Un Payway de mentira para la caja del punto de venta: el permiso, los pagos y las devoluciones de "Pos Integrado ECR", como los
// describe su documentación. No mueve plata ni sale de esta máquina. Lo usa el e2e (test/pos-payway.e2e-spec.ts) y sirve para ver la
// caja andando sin claves ni terminal:
//   pnpm exec ts-node test/helpers/payway-simulado.ts      → http://localhost:3141, hace de terminal
//   PAYWAY_API_URL=http://localhost:3141 …            → la API local le habla a este (src/pos-cobros/payway.api.ts)
// La confirmación (`/confirmations`) es una suposición: el portal la nombra y no publica su dirección.
import { createServer, type Server } from 'http';
import { randomUUID } from 'crypto';
import type { AddressInfo } from 'net';

interface PagoSim { pedido: Record<string, any>; terminal: string; datos: Record<string, any> & { payment_id: string; payment_status: string }; anulaciones: (Record<string, any> & { reversal_status: string })[] }
type Respuesta = [status: number, cuerpo: unknown];
const error = (status: number, title: string): Respuesta => [status, { errors: [{ status: String(status), code: 'PAY-MT-001', title, message: '' }] }];
const PAGOS = '/v1/paystore_terminals/terminal_payments/payments';
const ANULACIONES = '/v1/paystore_terminals/terminal_reversals/reversals';
const CIERRES = '/v1/paystore_terminals/terminal_settlements/settlements';
type CierreSim = { settlement_id: string; terminal_id: string; settlement_status: string; settlement_request_date: string } & Record<string, unknown>;

export class PaywaySimulado {
  readonly pagos = new Map<string, PagoSim>();
  readonly cierres = new Map<string, CierreSim>();
  /** Cómo terminan los cierres de lote. */
  cierreSale = 'CONFIRMED';
  readonly terminales = new Set(['38010829', '38010830']);
  /** Apagada: el cobro le queda esperando. */
  terminalPrendida = true;
  /** Los permisos que dio y todavía valen. */
  readonly permisos = new Set<string>();
  /** Cuántas veces se pidió cada cosa. */
  readonly pedidos: string[] = [];
  /** Para probar un corte: lo próximo que se pida contesta con este estado. */
  proximoError = 0;
  /** Para probar un corte: hace lo próximo que se pida, pero la respuesta no llega. `que`: solo si la ruta termina así. */
  perderRespuesta: string | null = null;
  /** La documentación muestra las consultas de las dos formas. */
  enLista = false;
  /** Para probar a dos a la vez: lo que tarda en contestar. */
  demora = 0;
  private servidor?: Server;

  async prender(puerto = 0): Promise<string> {
    this.servidor = createServer((req, res) => {
      let cuerpo = '';
      req.on('data', (d) => { cuerpo += d; });
      req.on('end', () => setTimeout(() => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const tocar = /^\/(aprobar|rechazar|cancelar|deshacer|devolver|no-devolver)\/([\w-]+)(?:\/(\w+))?$/.exec(url.pathname);
        if (req.method === 'POST' && tocar) { this.tocar(tocar[1], tocar[2], tocar[3]); res.writeHead(303, { Location: '/' }).end(); return; }
        if (url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(this.pagina()); return; }
        const [status, r] = this.contestar(req.method ?? 'GET', url, cuerpo, req.headers.authorization ?? '');
        if (this.perderRespuesta !== null && url.pathname.endsWith(this.perderRespuesta)) { this.perderRespuesta = null; res.destroy(); return; }
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(r));
      }, this.demora));
    });
    await new Promise<void>((listo) => { this.servidor!.listen(puerto, 'localhost', listo); });
    return `http://localhost:${(this.servidor.address() as AddressInfo).port}`;
  }
  apagar() { return new Promise((listo) => { this.servidor ? this.servidor.close(listo) : listo(null); }); }

  deCobro(cobro: string) { return [...this.pagos.values()].filter((p) => p.pedido.ecr_transaction_id === cobro); }
  private tocar(que: string, id: string, con?: string) {
    if (que === 'aprobar') this.aprobar(id, con as 'debito' | 'credito');
    else if (que === 'rechazar') this.rechazar(id);
    else if (que === 'devolver') this.terminarDevolucion(id);
    else if (que === 'no-devolver') this.terminarDevolucion(id, 'REVERSAL_DECLINED');
    else this.deshacer(id);
  }
  /** El banco aprobó: ahora espera que la caja confirme. */
  aprobar(id: string, con: 'debito' | 'credito' | 'qr' = 'debito') {
    const p = this.vigente(id);
    if (!p || !['PAYMENT_REQUEST', 'PROCESSING_PAYMENT'].includes(p.datos.payment_status)) return;
    Object.assign(p.datos, { payment_status: 'WAITING_CONFIRMATION', card_type: con === 'qr' ? 'QR_CODE' : 'EMV_CONTACT', card_brand: 'VISA', card_brand_product: con === 'qr' ? 'PI' : 'VI', last_four_digits: '5799', batch_number: '055', transaction_receipt: '0342', authorization_code: '123456', acquirer_response_code: '00',
      client_receipt_detail: `COMPRA\nIntegracion ECR\nAIP: A0000000031010 VISA ${con === 'credito' ? 'CREDITO' : 'DEBITO'}\nNRO.LOTE: 055 CUPON: 0342` });
  }
  rechazar(id: string, codigo = '51') {
    const p = this.vigente(id);
    if (p && ['PAYMENT_REQUEST', 'PROCESSING_PAYMENT'].includes(p.datos.payment_status)) Object.assign(p.datos, { payment_status: 'DECLINED', acquirer_response_code: codigo });
  }
  /** Se canceló en el aparato, o pasó el tiempo sin que la caja confirmara. */
  deshacer(id: string) {
    const p = this.pagos.get(id);
    if (p && ['PAYMENT_REQUEST', 'PROCESSING_PAYMENT', 'WAITING_CONFIRMATION'].includes(p.datos.payment_status)) p.datos.payment_status = 'UNDONE';
  }
  /** Se pasó la tarjeta en la terminal para devolver. */
  terminarDevolucion(id: string, estado = 'REVERSED') {
    const a = this.pagos.get(id)?.anulaciones.at(-1);
    if (a && ['REVERSAL_REQUEST', 'PROCESSING_REVERSAL'].includes(a.reversal_status)) Object.assign(a, { reversal_status: estado, acquirer_response_code: estado === 'REVERSED' ? '00' : '05' });
  }

  private vigente(id: string) {
    const p = this.pagos.get(id);
    if (!p || !this.terminalPrendida) return p;
    const ocupada = [...this.pagos.values()].some((x) => x !== p && x.terminal === p.terminal && ['PROCESSING_PAYMENT', 'WAITING_CONFIRMATION'].includes(x.datos.payment_status));
    if (p.datos.payment_status === 'PAYMENT_REQUEST' && !ocupada) p.datos.payment_status = 'PROCESSING_PAYMENT';
    const a = p.anulaciones.at(-1);
    if (a?.reversal_status === 'REVERSAL_REQUEST') a.reversal_status = 'PROCESSING_REVERSAL';
    return p;
  }

  private contestar(metodo: string, url: URL, crudo: string, auth: string): Respuesta {
    const ruta = url.pathname;
    this.pedidos.push(`${metodo} ${ruta.replace(/[\w-]{36}/, ':id')}`);
    if (this.proximoError) { const s = this.proximoError; this.proximoError = 0; return error(s, 'simulado'); }
    if (ruta === '/v1/oauth/accesstoken') {
      const [publica, secreta] = Buffer.from(auth.replace(/^Basic /, ''), 'base64').toString().split(':');
      if (url.searchParams.get('grant_type') !== 'client_credentials' || !publica || !secreta || secreta === 'mala') return error(401, 'Unauthorized');
      const access_token = randomUUID().replace(/-/g, '');
      this.permisos.add(access_token);
      return [200, { access_token, expires_in: '3600', token_type: 'Bearer', scope: '' }];
    }
    if (!this.permisos.has(auth.replace(/^Bearer /, ''))) return error(401, 'Unauthorized');
    if (!/^\d{2}-\d{8}-\d$/.test(url.searchParams.get('cuit_cuil') ?? '')) return error(400, 'cuit_cuil');
    if (metodo !== 'POST' && url.searchParams.get('subnet_acquirer_id') !== '9') return error(400, 'subnet_acquirer_id');
    if (ruta.startsWith(CIERRES)) return this.cerrar(metodo, ruta, url.searchParams, crudo);
    return this.hacer(metodo, ruta, crudo ? JSON.parse(crudo) : {});
  }

  private hacer(metodo: string, ruta: string, c: Record<string, any>): Respuesta {
    const texto = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max;
    const terminalDe = (d: Record<string, any>) => (d.terminals_list?.length === 1 ? String(d.terminals_list[0].terminal_id) : '');
    if (metodo === 'POST' && ruta === PAGOS) {
      const d = c.payment_request_data ?? {};
      if (d.subnet_acquirer_id !== '9' || !/^[1-9]\d*$/.test(d.payment_amount) || typeof d.payment_amount !== 'string' || !texto(d.terminal_menu_text, 20) || !texto(d.ecr_provider, 40) || !texto(d.ecr_name, 20) || !texto(d.ecr_version, 20) || d.change_amount !== '0' || d.print_method !== 'MOBITEF_NON_FISCAL' || !['MERCHANT_ONLY', 'CUSTOMER_ONLY', 'BOTH', 'NONE'].includes(d.print_copies) || !['CARD', 'QR_CODE'].includes(d.terminal_operation_method) || !Number.isInteger(d.installments_number) || d.installments_number < 1) return error(400, 'Format validation error');
      if (!this.terminales.has(terminalDe(d))) return error(404, 'Terminal not found');
      const p: PagoSim = { pedido: d, terminal: terminalDe(d), anulaciones: [], datos: { payment_id: randomUUID(), payment_request_date: new Date().toISOString(), payment_status: 'PAYMENT_REQUEST', installments_number: d.installments_number } };
      this.pagos.set(p.datos.payment_id, p);
      return [200, this.comoPago(p)];
    }
    if (metodo === 'POST' && ruta === `${PAGOS}/searches`) {
      const dia = c.filters?.find((x: any) => x.field === 'payment_date'), f = c.filters?.find((x: any) => x.field !== 'payment_date');
      if (dia?.operation !== 'btw' || dia.values?.length !== 2 || Date.parse(dia.values[1]) - Date.parse(dia.values[0]) >= 86_400_000) return error(400, 'payment_date');
      if (f?.operation !== 'eq' || f.field !== 'ecr_transaction_id' || f.values?.length !== 1 || !c.paging || !c.sorting) return error(400, 'Format validation error');
      const encontrados = this.deCobro(f.values[0]).filter((p) => p.datos.payment_request_date >= dia.values[0] && p.datos.payment_request_date <= dia.values[1]).map((p) => this.comoPago(this.vigente(p.datos.payment_id)!));
      return [200, { current_page: 0, total_pages: 1, total_elements: encontrados.length, content_response: encontrados }];
    }
    if (metodo === 'POST' && ruta === ANULACIONES) {
      const d = c.reversal_request_data ?? {};
      const p = this.pagos.get(d.payment_id);
      if (d.subnet_acquirer_id !== '9' || !texto(d.terminal_menu_text, 20) || !texto(d.ecr_provider, 40) || !texto(d.ecr_name, 20) || !texto(d.ecr_version, 20) || !this.terminales.has(terminalDe(d))) return error(400, 'Format validation error');
      if (!p) return error(404, 'Payment not found');
      if (p.datos.payment_status !== 'CONFIRMED' || p.anulaciones.some((a) => ['REVERSAL_REQUEST', 'PROCESSING_REVERSAL', 'REVERSED'].includes(a.reversal_status))) return error(409, 'Conflict');
      p.anulaciones.push({ payment_id: d.payment_id, reversal_status: 'REVERSAL_REQUEST', reversal_type: 'VOID', reversal_request_date: new Date(Date.now() + p.anulaciones.length).toISOString() });
      return [200, { reversal_request_data: d, reversal_data: { ...p.anulaciones.at(-1) } }];
    }
    const m = /^(.*)\/([\w-]{36})(\/\w+)?$/.exec(ruta);
    const p = m && this.vigente(m[2]);
    if (!m || !p) return error(404, 'Not found');
    if (m[1] === ANULACIONES && metodo === 'GET') return p.anulaciones.length ? [200, { content_response: p.anulaciones.map((a) => ({ reversal_data: { ...a } })) }] : [400, { error: [{ status: '400', code: 'PAY-MT-400', title: 'Bad Request' }] }]; // Así contesta Payway (31/12/2026).
    if (m[1] !== PAGOS) return error(404, 'Not found');
    if (metodo === 'GET' && !m[3]) {
      const visto = this.comoPago(p);
      // Terminar de confirmar lleva un momento: se ve la próxima vez.
      if (p.datos.payment_status === 'CONFIRM_REQUEST') p.datos.payment_status = 'CONFIRMED';
      return [200, this.enLista ? { current_page: 0, total_pages: 1, total_elements: 1, content_response: [visto] } : visto];
    }
    if (metodo === 'PUT' && m[3] === '/cancellations') { if (p.datos.payment_status !== 'PAYMENT_REQUEST') return error(409, 'Conflict'); p.datos.payment_status = 'UNDONE'; return [200, this.comoPago(p)]; }
    if (metodo === 'PUT' && m[3] === '/confirmations') { if (p.datos.payment_status !== 'WAITING_CONFIRMATION') return error(409, 'Conflict'); p.datos.payment_status = 'CONFIRM_REQUEST'; return [200, this.comoPago(p)]; }
    return error(404, 'Not found');
  }
  /** Va todo en la dirección. Con la terminal apagada queda esperando. */
  private cerrar(metodo: string, ruta: string, q: URLSearchParams, crudo: string): Respuesta {
    const mostrar = (c: CierreSim) => {
      if (this.terminalPrendida) c.settlement_status = c.settlement_status === 'SETTLEMENT_REQUEST' ? 'PROCESSING_SETTLEMENT' : c.settlement_status === 'PROCESSING_SETTLEMENT' ? this.cierreSale : c.settlement_status;
      return { settlements_data: { ...c } };
    };
    if (metodo === 'POST' && ruta === `${CIERRES}/searches`) {
      const dia = JSON.parse(crudo).filters?.[0];
      if (dia?.field !== 'settlement_request_date' || dia.values?.length !== 2) return error(400, 'Format validation error');
      return [200, { content_response: [...this.cierres.values()].filter((c) => c.settlement_request_date >= dia.values[0] && c.settlement_request_date <= dia.values[1]).map(mostrar) }];
    }
    if (q.get('subnet_acquirer_id') !== '9') return error(400, 'subnet_acquirer_id');
    if (metodo === 'POST' && ruta === CIERRES) {
      const terminal = q.get('terminal_id') ?? '';
      if (crudo || q.get('print_receipt') !== 'true') return error(400, 'Format validation error');
      if (!this.terminales.has(terminal)) return error(404, 'Terminal not found');
      const c: CierreSim = { settlement_id: randomUUID(), terminal_id: terminal, settlement_status: 'SETTLEMENT_REQUEST', settlement_request_date: new Date().toISOString() };
      this.cierres.set(c.settlement_id, c);
      return [200, { settlements_data: { ...c } }];
    }
    const c = this.cierres.get(ruta.slice(CIERRES.length + 1));
    return metodo === 'GET' && c ? [200, mostrar(c)] : error(404, 'Not found');
  }
  private comoPago(p: PagoSim) { return { payment_request_data: p.pedido, payment_data: { ...p.datos } }; }

  private pagina(): string {
    const texto = (s: string) => s.replace(/[<>&"]/g, (x) => `&#${x.charCodeAt(0)};`);
    const nombres: Record<string, string> = { PAYMENT_REQUEST: 'Esperando que la terminal lo tome', PROCESSING_PAYMENT: 'En la terminal', WAITING_CONFIRMATION: 'Aprobado, espera a la caja', CONFIRM_REQUEST: 'Confirmando', CONFIRMED: 'Cobrado', DECLINED: 'Rechazado', UNDONE: 'Cancelado', REVERSAL_REQUEST: 'Por devolver', PROCESSING_REVERSAL: 'Devolución en la terminal', REVERSED: 'Devuelto', REVERSAL_DECLINED: 'No se devolvió' };
    const filas = [...this.pagos.keys()].reverse().slice(0, 20).map((id) => this.vigente(id)!).map((p) => {
      const id = p.datos.payment_id; const estado = p.anulaciones.at(-1)?.reversal_status ?? p.datos.payment_status;
      const botones = ['PAYMENT_REQUEST', 'PROCESSING_PAYMENT'].includes(estado) ? [['Débito', `aprobar/${id}/debito`], ['Crédito', `aprobar/${id}/credito`], ['Sin fondos', `rechazar/${id}`], ['Cancelar', `cancelar/${id}`]]
        : estado === 'PROCESSING_REVERSAL' ? [['Pasar la tarjeta y devolver', `devolver/${id}`], ['Rechazar', `no-devolver/${id}`]] : [];
      return `<li><b>$${(Number(p.pedido.payment_amount) / 100).toLocaleString('es-AR')}</b> ${texto(p.pedido.terminal_menu_text)} · terminal ${texto(p.terminal)} · ${nombres[estado] ?? estado}<br>${botones.map(([t, a]) => `<form method="post" action="/${a}"><button>${t}</button></form>`).join('')}</li>`;
    }).join('');
    return `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="2"><title>Payway simulado</title><style>body{font:16px system-ui;max-width:620px;margin:32px auto;padding:0 16px}li{padding:14px 0;border-bottom:1px solid #ddd;list-style:none;line-height:2}ul{padding:0}form{display:inline;margin-right:10px}button{font:inherit;padding:8px 16px}</style><h1>Terminal de Payway simulada</h1><p>No es Payway ni mueve plata. En Configuración sirve cualquier clave, y las terminales son ${[...this.terminales].join(' y ')}.</p><ul>${filas || '<li>Todavía no llegó ningún cobro.</li>'}</ul><h2>Cierres de lote</h2><ul>${[...this.cierres.values()].reverse().slice(0, 5).map((c) => `<li>Terminal ${texto(c.terminal_id)} · ${c.settlement_status}</li>`).join('') || '<li>Ninguno todavía.</li>'}</ul></html>`;
  }
}

if (require.main === module) void new PaywaySimulado().prender(3141).then((url) => console.log(`Payway simulado en ${url}`));
