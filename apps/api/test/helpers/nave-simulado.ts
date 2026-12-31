// Un Nave de mentira para la caja del punto de venta: el permiso, las intenciones de pago, los pagos, las devoluciones y los avisos de
// Nave Point, como los describe su documentación. No mueve plata ni sale de esta máquina. Lo usa el e2e (test/pos-nave.e2e-spec.ts) y
// sirve para ver la caja andando sin cuenta ni aparato:
//   NAVE_AVISOS=http://localhost:3000/api/v1/pos/cobros/avisos/nave pnpm exec ts-node test/helpers/nave-simulado.ts   → http://localhost:3142
//   NAVE_API_URL=http://localhost:3142 …            → la API local le habla a este (src/pos-cobros/nave.api.ts)
import { createServer, type Server } from 'http';
import { randomUUID } from 'crypto';
import type { AddressInfo } from 'net';

interface Pago { id: string; intencion: string; estado: string; codigo: string; tipo: string; tarjeta: string | null }
interface Intencion { id: string; externo: string; punto: string; monto: string; segundos: number; estado: string; pagos: Pago[] }
type Respuesta = [status: number, cuerpo: unknown];
type Con = 'debito' | 'credito' | 'qr';
const no = (status: number, code: string): Respuesta => [status, { code, message: code }];
const COBROS = '/integrations/payment_requests';

export class NaveSimulado {
  readonly intenciones = new Map<string, Intencion>();
  readonly pagos = new Map<string, Pago>();
  readonly puntos = new Set(['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']);
  /** Los permisos que dio y todavía valen. */
  readonly permisos = new Set<string>();
  /** Cuántas veces se pidió cada cosa. */
  readonly pedidos: string[] = [];
  /** A dónde avisa cuando pasa algo. Vacío: no avisa. */
  avisos = '';
  /** Lo que contestó la API a cada aviso. */
  readonly contestados: number[] = [];
  /** Para probar un corte: lo próximo que se pida (cuya ruta termine así) contesta con este estado, sin hacer nada. */
  proximoError: { status: number; en: string } | null = null;
  /** Para probar un corte: hace lo próximo que se pida, pero la respuesta no llega. Solo si la ruta termina así. */
  perderRespuesta: string | null = null;
  /** No acepta la credencial de Órbita. */
  credencialMala = false;
  /** La cuenta no deja devolver desde un sistema. */
  sinDevoluciones = false;
  /** La devolución queda en proceso hasta la próxima consulta. */
  devolucionLenta = false;
  /** Para probar a dos a la vez: lo que tarda en contestar. */
  demora = 0;
  private servidor?: Server;

  async prender(puerto = 0): Promise<string> {
    this.servidor = createServer((req, res) => {
      let cuerpo = '';
      req.on('data', (d) => { cuerpo += d; });
      req.on('end', () => setTimeout(() => {
        const ruta = new URL(req.url ?? '/', 'http://localhost').pathname;
        const tocar = /^\/(tomar|aprobar|rechazar|cancelar)\/([\w-]+)(?:\/(\w+))?$/.exec(ruta);
        if (req.method === 'POST' && tocar) { void this.tocar(tocar[1], tocar[2], tocar[3]).then(() => res.writeHead(303, { Location: '/' }).end()); return; }
        if (ruta === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(this.pagina()); return; }
        const [status, r] = this.contestar(req.method ?? 'GET', ruta, cuerpo ? JSON.parse(cuerpo) : {}, req.headers);
        if (this.perderRespuesta !== null && ruta.endsWith(this.perderRespuesta)) { this.perderRespuesta = null; res.destroy(); return; }
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(r));
      }, this.demora));
    });
    await new Promise<void>((listo) => { this.servidor!.listen(puerto, 'localhost', listo); });
    return `http://localhost:${(this.servidor.address() as AddressInfo).port}`;
  }
  apagar() { return new Promise((listo) => { this.servidor ? this.servidor.close(listo) : listo(null); }); }

  deCobro(cobro: string) { return [...this.intenciones.values()].filter((i) => i.externo === cobro); }
  private async tocar(que: string, id: string, con?: string) {
    if (que === 'tomar') this.tomar(id);
    else if (que === 'aprobar') await this.aprobar(id, con as Con);
    else if (que === 'rechazar') await this.rechazar(id);
    else await this.baja(id);
  }

  private abierta(id: string) { const i = this.intenciones.get(id); return i && ['PENDING', 'PROCESSED', 'FAILURE_PROCESSED'].includes(i.estado) ? i : null; }
  /** Se apoyó la tarjeta y todavía no hay resultado. */
  tomar(id: string) { const i = this.abierta(id); if (i) i.estado = 'PROCESSED'; }
  async aprobar(id: string, con: Con = 'debito') { await this.pagar(id, 'APPROVED', 'transaction_successful', con); }
  /** En el aparato se puede probar de nuevo con otra tarjeta. */
  async rechazar(id: string, codigo = 'no_amount_available') { await this.pagar(id, 'REJECTED', codigo, 'credito'); }
  private async pagar(id: string, estado: string, codigo: string, con: Con) {
    const i = this.abierta(id);
    if (!i) return;
    const p: Pago = { id: randomUUID(), intencion: id, estado, codigo, tipo: con === 'qr' ? 'account_money' : 'card_payment', tarjeta: con === 'qr' ? null : con === 'debito' ? 'DEBIT' : 'CREDIT' };
    this.pagos.set(p.id, p);
    i.pagos.push(p);
    i.estado = estado === 'APPROVED' ? 'SUCCESS_PROCESSED' : 'FAILURE_PROCESSED';
    await this.avisar({ payment_id: p.id, payment_check_url: 'https://otra.direccion/que-no-se-usa', external_payment_id: i.externo });
  }
  /** Se canceló en el aparato. */
  async baja(id: string) {
    const i = this.abierta(id);
    if (!i) return;
    i.estado = 'DISABLED';
    await this.avisar({ payment_request_id: id, status: 'DISABLED', disabled_reason: 'manual_disabled_by_user', external_payment_id: i.externo });
  }
  async avisar(cuerpo: object) {
    if (!this.avisos) return;
    this.contestados.push(await fetch(this.avisos, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }).then((r) => r.status, () => 0));
  }

  private contestar(metodo: string, ruta: string, c: Record<string, any>, h: Record<string, unknown>): Respuesta {
    this.pedidos.push(`${metodo} ${ruta.replace(/[\w-]{36}/, ':id')}`);
    if (this.proximoError && ruta.endsWith(this.proximoError.en)) { const { status } = this.proximoError; this.proximoError = null; return no(status, 'simulado'); }
    if (!h['user-agent'] || h['user-agent'] === 'node') return no(403, 'sin_user_agent');
    if (metodo === 'POST' && ruta === '/security-ms/api/security/auth0/b2b/m2msPrivate') {
      if (!c.client_id || !c.client_secret || !c.audience || this.credencialMala) return no(401, 'access_denied');
      const access_token = randomUUID();
      this.permisos.add(access_token);
      return [200, { access_token, scope: 'read write', expires_in: '86400', token_type: 'Bearer' }];
    }
    if (!this.permisos.has(String(h.authorization ?? '').replace(/^Bearer /, ''))) return no(401, 'Unauthorized');
    if (metodo === 'POST' && ruta === `${COBROS}/smart_pos`) return this.crear(c);
    const m = /^\/integrations\/(payment_requests|payments)\/([\w-]{36})(\/refunds)?$/.exec(ruta);
    if (m?.[1] === 'payment_requests' && !m[3]) {
      const i = this.intenciones.get(m[2]);
      if (!i) return no(404, 'not_found');
      if (metodo === 'GET') return [200, this.comoIntencion(i)];
      if (metodo !== 'DELETE') return no(405, 'method');
      if (i.estado === 'DISABLED') return no(400, 'payment_request_is_disabled');
      if (!['PENDING', 'FAILURE_PROCESSED'].includes(i.estado)) return no(400, 'payment_request_delete_failed');
      i.estado = 'DISABLED';
      return [200, { message: 'Payment request deleted' }];
    }
    const p = m?.[1] === 'payments' && this.pagos.get(m[2]);
    if (!m || !p) return no(404, 'not_found');
    if (metodo === 'GET' && !m[3]) {
      const visto = this.comoPago(p);
      if (p.estado === 'DEVOLVIENDO') p.estado = 'REFUNDED';
      return [200, visto];
    }
    if (metodo !== 'POST' || !m[3]) return no(405, 'method');
    if (this.sinDevoluciones) return [422, { message: 'REFUND_NOT_ENABLED', detail: 'El perfil no tiene habilitados los refunds' }];
    if (p.estado !== 'APPROVED') return [422, { message: 'INVALID_PAYMENT_STATUS', detail: 'El pago no está en un estado que permita realizar el refund' }];
    p.estado = this.devolucionLenta ? 'DEVOLVIENDO' : 'CANCELLED';
    return [200, this.comoPago(p)];
  }

  private crear(c: Record<string, any>): Respuesta {
    const importe = (x: any) => x?.currency === 'ARS' && /^\d+\.\d{2}$/.test(x.value);
    const [t] = c.transactions ?? [];
    const [pr] = t?.products ?? [];
    if (typeof c.external_payment_id !== 'string' || c.external_payment_id.length > 36 || c.transactions?.length !== 1 || !importe(t.amount) || !pr?.name || !pr.description || pr.quantity !== 1 || !importe(pr.unit_price) || typeof c.duration_time !== 'number') return no(400, 'INVALID_SCHEMA');
    if (!this.puntos.has(c.seller?.pos_id)) return no(404, 'pos_not_found');
    const i: Intencion = { id: randomUUID(), externo: c.external_payment_id, punto: c.seller.pos_id, monto: t.amount.value, segundos: c.duration_time, estado: 'PENDING', pagos: [] };
    this.intenciones.set(i.id, i);
    return [201, { id: i.id, external_payment_id: i.externo }];
  }
  private comoIntencion(i: Intencion) { return { id: i.id, payment_type: 'smart_pos', status: { name: i.estado }, external_payment_id: i.externo, transactions: [{ amount: { currency: 'ARS', value: i.monto } }], seller: { pos_id: i.punto }, payment_attempts: { attempts: i.pagos.length, payments: i.pagos.map((p) => ({ payment_id: p.id, status: p.estado })) } }; }
  private comoPago(p: Pago) { return { id: p.id, external_payment_id: this.intenciones.get(p.intencion)!.externo, payment_type: 'smart_pos', status: { name: p.estado === 'DEVOLVIENDO' ? 'APPROVED' : p.estado, reason_code: p.codigo }, payment_method: { type: p.tipo, ...(p.tarjeta && { card_type: p.tarjeta, card_brand: 'VISA', installment_plan: { installments: 1 } }) } }; }

  private pagina(): string {
    const texto = (s: string) => s.replace(/[<>&"]/g, (x) => `&#${x.charCodeAt(0)};`);
    const nombres: Record<string, string> = { PENDING: 'Esperando la tarjeta', PROCESSED: 'Pagando', SUCCESS_PROCESSED: 'Cobrado', FAILURE_PROCESSED: 'Rechazado, se puede probar con otra', DISABLED: 'Cancelado', EXPIRED: 'Venció' };
    const filas = [...this.intenciones.values()].reverse().slice(0, 20).map((i) => {
      const devuelto = i.pagos.some((p) => p.estado === 'CANCELLED' || p.estado === 'REFUNDED');
      const botones = !this.abierta(i.id) ? [] : [['Débito', `aprobar/${i.id}/debito`], ['Crédito', `aprobar/${i.id}/credito`], ['QR', `aprobar/${i.id}/qr`], ['Sin fondos', `rechazar/${i.id}`], ['Cancelar', `cancelar/${i.id}`]];
      return `<li><b>$${Number(i.monto).toLocaleString('es-AR')}</b> · aparato ${texto(i.punto.slice(0, 8))} · ${devuelto ? 'Devuelto' : nombres[i.estado] ?? i.estado}<br>${botones.map(([t, a]) => `<form method="post" action="/${a}"><button>${t}</button></form>`).join('')}</li>`;
    }).join('');
    return `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="2"><title>Nave simulado</title><style>body{font:16px system-ui;max-width:620px;margin:32px auto;padding:0 16px}li{padding:14px 0;border-bottom:1px solid #ddd;list-style:none;line-height:2}ul{padding:0}form{display:inline;margin-right:10px}button{font:inherit;padding:8px 16px}</style><h1>Nave Point simulado</h1><p>No es Nave ni mueve plata. Para Configuración, el ID del punto de venta es:<br>${[...this.puntos].join('<br>')}</p><ul>${filas || '<li>Todavía no llegó ningún cobro.</li>'}</ul></html>`;
  }
}

if (require.main === module) {
  const n = new NaveSimulado();
  n.avisos = process.env.NAVE_AVISOS ?? '';
  void n.prender(3142).then((url) => console.log(`Nave simulado en ${url}`));
}
