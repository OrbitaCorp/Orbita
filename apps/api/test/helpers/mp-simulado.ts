// Un Mercado Pago de mentira para la caja del punto de venta: sucursales, cajas, posnet y órdenes, como los describe su
// documentación. No mueve plata ni sale de esta máquina. Lo usan los e2e (test/pos-cobros.e2e-spec.ts) y sirve para ver la caja
// andando sin una cuenta de prueba:
//   pnpm exec ts-node test/helpers/mp-simulado.ts          → http://localhost:3140, hace de celular y de posnet
//   MERCADOPAGO_API_URL=http://localhost:3140 …       → la API local le habla a este (src/pos-cobros/mercadopago.api.ts)
import { createServer, type Server } from 'http';
import type { AddressInfo } from 'net';

interface OrdenSim {
  id: string; status: string; external_reference: string; total_amount: string; description: string; vence: number; posnet?: string; cancelando?: boolean;
  type_response?: { qr_data: string }; transactions: { payments: { status_detail: string; payment_method?: { type: string } }[] };
}
const ESPERA = ['created', 'at_terminal'];
type Respuesta = [status: number, cuerpo: unknown];
const error = (status: number, code: string, message = code): Respuesta => [status, { errors: [{ code, message }] }];

export class MpSimulado {
  readonly sucursales: { id: string; name: string; external_id: string; location: Record<string, unknown> }[] = [];
  readonly cajas: { external_id: string; store_id: string; name: string }[] = [];
  readonly ordenes = new Map<string, OrdenSim>();
  readonly posnets = ['NEWLAND_N950__SBX0000001', 'NEWLAND_N950__SBX0000002'].map((id, i) => ({ id, pos_id: i ? null : 501, store_id: i ? null : '900', operating_mode: 'STANDALONE' }));
  /** Apagado: el cobro le queda esperando. */
  posnetPrendido = true;
  private readonly claves = new Map<string, { cuerpo: string; respuesta: Respuesta }>();
  /** Para probar un corte: lo próximo que se pida contesta con este estado. */
  proximoError = 0;
  /** Para probar un corte: hace lo próximo que se pida, pero la respuesta no llega. */
  perderRespuesta = false;
  /** Como algunas tarjetas: no deja devolver por la API. */
  soloEnElPosnet = false;
  private servidor?: Server;
  private cuenta = 0;

  async prender(puerto = 0): Promise<string> {
    this.servidor = createServer((req, res) => {
      let cuerpo = '';
      req.on('data', (d) => { cuerpo += d; });
      req.on('end', () => {
        const ruta = (req.url ?? '').split('?')[0];
        const tocar = /^\/(pagar|rechazar|soltar)\/(\w+)(?:\/(\w+))?$/.exec(ruta);
        if (req.method === 'POST' && tocar) { if (tocar[1] === 'pagar') this.pagar(tocar[2], tocar[3]); else this.rechazar(tocar[2], tocar[1] === 'soltar' ? 'canceled_on_terminal' : 'insufficient_amount'); res.writeHead(303, { Location: '/' }).end(); return; }
        if (ruta === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(this.pagina()); return; }
        const [status, r] = this.contestar(req.method ?? 'GET', ruta, cuerpo, String(req.headers['x-idempotency-key'] ?? ''), req.headers.authorization ?? '', req.headers['x-allow-cancelable-status'] === 'at_terminal');
        if (this.perderRespuesta) { this.perderRespuesta = false; res.destroy(); return; }
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(r));
      });
    });
    await new Promise<void>((listo) => { this.servidor!.listen(puerto, 'localhost', listo); });
    return `http://localhost:${(this.servidor.address() as AddressInfo).port}`;
  }
  apagar() { return new Promise((listo) => { this.servidor ? this.servidor.close(listo) : listo(null); }); }

  pagar(id: string, tipo = 'debit_card') {
    const o = this.vigente(id);
    if (o && ESPERA.includes(o.status)) { o.status = 'processed'; o.transactions.payments[0] = { status_detail: 'accredited', payment_method: { type: o.posnet ? tipo : 'account_money' } }; }
  }
  rechazar(id: string, motivo: string) {
    const o = this.vigente(id);
    if (o && ESPERA.includes(o.status)) { o.status = motivo === 'canceled_on_terminal' ? 'canceled' : 'failed'; o.transactions.payments[0].status_detail = motivo; }
  }
  vencer(id: string) { this.ordenes.get(id)!.vence = 0; }
  deCobro(cobro: string) { return [...this.ordenes.values()].find((o) => o.external_reference === cobro); }
  private vigente(id: string) {
    const o = this.ordenes.get(id);
    if (!o) return o;
    if (ESPERA.includes(o.status) && o.vence < Date.now()) o.status = 'expired';
    if (o.status === 'at_terminal' && o.cancelando) this.soltar(o);
    if (o.status === 'created' && o.posnet && this.posnetPrendido) o.status = 'at_terminal';
    return o;
  }

  private contestar(metodo: string, ruta: string, crudo: string, clave: string, auth: string, cancelarEnPosnet: boolean): Respuesta {
    if (this.proximoError) { const s = this.proximoError; this.proximoError = 0; return error(s, 'simulado'); }
    if (!auth.startsWith('Bearer ')) return error(401, 'unauthorized');
    const cuerpo = crudo ? JSON.parse(crudo) : {};
    if (metodo === 'POST' && ruta.startsWith('/v')) {
      if (!clave) return error(400, 'empty_required_header', 'X-Idempotency-Key');
      const previa = this.claves.get(clave);
      if (previa) return previa.cuerpo === crudo ? previa.respuesta : error(409, 'idempotency_key_already_used');
    }
    const r = this.hacer(metodo, ruta, cuerpo, cancelarEnPosnet);
    if (metodo === 'POST' && r[0] < 300) this.claves.set(clave, { cuerpo: crudo, respuesta: r });
    return r;
  }

  private hacer(metodo: string, ruta: string, c: Record<string, any>, cancelarEnPosnet: boolean): Respuesta {
    const alfanumerico = (v: unknown, max: number) => typeof v === 'string' && v.length <= max && /^[A-Za-z0-9]+$/.test(v);
    if (metodo === 'GET' && /^\/users\/\w+\/stores\/search$/.test(ruta)) return [200, { results: this.sucursales }];
    if (metodo === 'POST' && /^\/users\/\w+\/stores$/.test(ruta)) {
      const l = c.location ?? {};
      if (!c.name || !alfanumerico(c.external_id, 60) || !['street_name', 'street_number', 'city_name', 'state_name'].every((k) => typeof l[k] === 'string' && l[k]) || typeof l.latitude !== 'number' || typeof l.longitude !== 'number') return error(400, 'bad_request');
      if (l.city_name === 'Rechazada') return error(400, 'invalid_city');
      const s = { id: String(1000 + ++this.cuenta), name: c.name, external_id: c.external_id, location: { ...l, address_line: `${l.street_name} ${l.street_number}, ${l.city_name}, ${l.state_name}` } };
      this.sucursales.push(s);
      return [201, s];
    }
    if (metodo === 'POST' && ruta === '/v2/pos') {
      if (!alfanumerico(c.external_id, 40) || (c.name && !/^[A-Za-z0-9 -]{1,45}$/.test(c.name))) return error(400, 'bad_request');
      if (!this.sucursales.some((s) => s.id === c.store_id)) return error(404, 'store_not_found');
      if (this.cajas.some((x) => x.external_id === c.external_id)) return error(409, 'pos_already_exists');
      this.cajas.push({ external_id: c.external_id, store_id: c.store_id, name: c.name });
      return [201, { id: ++this.cuenta }];
    }
    if (metodo === 'GET' && ruta === '/terminals/v1/list') return [200, { data: { terminals: this.posnets } }];
    if (metodo === 'PATCH' && ruta === '/terminals/v1/setup') {
      const p = this.posnets.find((x) => x.id === c.terminals?.[0]?.id);
      if (!p) return error(404, 'not_found');
      if (!p.pos_id) return error(403, 'store_pos_not_found');
      p.operating_mode = c.terminals[0].operating_mode;
      return [200, { terminals: [{ id: p.id, operating_mode: p.operating_mode }] }];
    }
    if (metodo === 'POST' && ruta === '/v1/orders' && c.type === 'point') {
      const p = this.posnets.find((x) => x.id === c.config?.point?.terminal_id);
      const monto = c.transactions?.payments?.[0]?.amount;
      if (!/^\d+\.\d{2}$/.test(monto) || c.transactions.payments.length !== 1 || !/^[A-Za-z0-9_-]{1,64}$/.test(c.external_reference) || !['debit_card', 'credit_card'].includes(c.config.payment_method?.default_type) || c.total_amount || c.items) return error(400, 'property_value');
      if (!p) return error(403, 'forbidden_checking_terminal_owner');
      if ([...this.ordenes.keys()].some((k) => { const o = this.vigente(k)!; return o.posnet === p.id && ESPERA.includes(o.status); })) return error(409, 'already_queued_order_on_terminal');
      const o = this.nueva(c, monto, { posnet: p.id });
      return [201, { ...o }];
    }
    if (metodo === 'POST' && ruta === '/v1/orders') {
      const monto = /^\d+\.\d{2}$/;
      if (c.type !== 'qr' || !monto.test(c.total_amount) || c.transactions?.payments?.length !== 1 || c.transactions.payments[0].amount !== c.total_amount || !/^[A-Za-z0-9_-]{1,64}$/.test(c.external_reference) || c.description?.length > 150 || !c.items?.length) return error(400, 'bad_request');
      if (!this.cajas.some((x) => x.external_id === c.config?.qr?.external_pos_id)) return error(404, 'pos_not_found');
      const o = this.nueva(c, c.total_amount);
      o.type_response = { qr_data: `simulado:${o.id}` };
      return [201, { ...o }];
    }
    const m = /^\/v1\/orders\/(\w+)(\/cancel|\/refund)?$/.exec(ruta);
    const o = m && this.vigente(m[1]);
    if (!m || !o) return error(404, 'order_not_found');
    if (metodo === 'GET' && !m[2]) return [200, { ...o }];
    if (m[2] === '/cancel') { if (o.status === 'at_terminal' && cancelarEnPosnet) { o.cancelando = true; return [202, { ...o }]; } if (o.status !== 'created') return error(409, 'cannot_cancel_order'); o.status = 'canceled'; return [200, { ...o }]; }
    if (m[2] === '/refund') { if (this.soloEnElPosnet && o.posnet) return error(422, 'amount_not_refundable'); if (o.status !== 'processed') return error(409, 'cannot_refund_order'); o.status = 'refunded'; return [201, { ...o }]; }
    return error(405, 'method_not_allowed');
  }

  private soltar(o: OrdenSim) { o.status = 'canceled'; o.transactions.payments[0].status_detail = 'canceled_by_api'; }
  private nueva(c: Record<string, any>, monto: string, mas: Partial<OrdenSim> = {}): OrdenSim {
    const id = `ORD${String(++this.cuenta).padStart(23, '0')}`;
    const minutos = Number(/^PT(\d+)M$/.exec(c.expiration_time)?.[1] ?? 15);
    const o: OrdenSim = { id, status: 'created', external_reference: c.external_reference, total_amount: monto, description: c.description, vence: Date.now() + minutos * 60_000, transactions: { payments: [{ status_detail: 'created' }] }, ...mas };
    this.ordenes.set(id, o);
    return o;
  }

  private pagina(): string {
    const texto = (s: string) => s.replace(/[<>&"]/g, (x) => `&#${x.charCodeAt(0)};`);
    const nombres: Record<string, string> = { created: 'Esperando el pago', at_terminal: 'En el posnet', failed: 'Rechazado', processed: 'Pagado', canceled: 'Cancelado', expired: 'Vencido', refunded: 'Devuelto' };
    const filas = [...this.ordenes.keys()].reverse().slice(0, 20).map((id) => this.vigente(id)!).map((o) => `<li><b>$${texto(o.total_amount)}</b> ${texto(o.description)} · ${nombres[o.status]}${ESPERA.includes(o.status) ? (o.posnet ? [['Débito', `pagar/${o.id}/debit_card`], ['Crédito', `pagar/${o.id}/credit_card`], ['Sin fondos', `rechazar/${o.id}`], ['Cancelar', `soltar/${o.id}`]] : [['Pagar', `pagar/${o.id}`]]).map(([t, a]) => `<form method="post" action="/${a}"><button>${t}</button></form>`).join('') : ''}</li>`).join('');
    return `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="2"><title>Mercado Pago simulado</title><style>body{font:16px system-ui;max-width:560px;margin:32px auto;padding:0 16px}li{padding:14px 0;border-bottom:1px solid #ddd;list-style:none}ul{padding:0}form{display:inline;margin-left:12px}button{font:inherit;padding:8px 18px}</style><h1>Mercado Pago simulado</h1><p>No es Mercado Pago ni mueve plata. Hace de celular del cliente y de posnet.</p><ul>${filas || '<li>Todavía no se pidió ningún cobro.</li>'}</ul></html>`;
  }
}

if (require.main === module) void new MpSimulado().prender(3140).then((url) => console.log(`Mercado Pago simulado en ${url}`));
