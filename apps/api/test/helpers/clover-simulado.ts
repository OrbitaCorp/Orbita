// Un Clover de mentira para la caja del punto de venta: el permiso (OAuth v2), los aparatos, y cobrar, cancelar y devolver con REST Pay
// Display, como los describe su documentación. No mueve plata ni sale de esta máquina. Lo usa el e2e (test/pos-clover.e2e-spec.ts) y
// sirve para ver la caja andando sin cuenta ni aparato:
//   pnpm exec ts-node test/helpers/clover-simulado.ts   → http://localhost:3143
//   CLOVER_API_URL=http://localhost:3143 CLOVER_VUELTA=http://localhost:3000/api/v1/pos/clover/vuelta …   → la API local le habla a este
//   http://localhost:3143/aparato/C030UQ71040001   → la pantalla de un aparato, para abrirla en un celular o en el emulador de Android
import { createServer, type Server, type ServerResponse } from 'http';
import { randomBytes, randomUUID } from 'crypto';
import type { AddressInfo } from 'net';

interface Pago { id: string; externo: string; amount: number; result: string; tender: string; entrada: string; devuelto: boolean }
interface EnCurso { externo: string; serie: string; monto: number; cuerpo: Record<string, any>; res: ServerResponse; pos: string }
type Respuesta = [status: number, cuerpo: unknown];
type Con = 'debito' | 'credito' | 'qr';
const no = (status: number, code: string, message = code): Respuesta => [status, { type: 'error', code, message }];
const SIN_CONEXION = 'The system could not establish a connection to the device.';

export class CloverSimulado {
  comercio = 'COMERCIO00001';
  readonly aparatos = new Map([['C030UQ71040001', 'CLOVER_FLEX_3'], ['C045UQ71040002', 'CLOVER_MINI_3']]);
  readonly pagos: Pago[] = [];
  /** Lo que cada aparato tiene en la pantalla. */
  readonly enCurso = new Map<string, EnCurso>();
  /** Los que están apagados o sin la app abierta. */
  readonly apagados = new Set<string>();
  readonly pedidos: string[] = [];
  /** Cuánto dura cada permiso. */
  duraSegundos = 1800;
  /** Lo último que pasó en cada aparato, para mostrarlo unos segundos. */
  private ultimo = new Map<string, { que: 'aprobado' | 'rechazado' | 'cancelado' | 'devuelto'; monto: number; cuando: number }>();
  private codigos = new Set<string>();
  private accesos = new Set<string>();
  /** El que vale, y el anterior, con el que se recupera. */
  renovacion: string | null = null;
  private anterior: string | null = null;
  /** Para probar un corte: lo próximo que se pida (cuya ruta termine así) contesta con este estado, sin hacer nada. */
  proximoError: { status: number; en: string } | null = null;
  /** Para probar un corte: hace lo próximo que se pida, pero la respuesta no llega. Solo si la ruta termina así. */
  perderRespuesta: string | null = null;
  private servidor?: Server;

  async prender(puerto = 0): Promise<string> {
    this.servidor = createServer((req, res) => {
      let texto = '';
      req.on('data', (d) => { texto += d; });
      req.on('end', () => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const ruta = url.pathname;
        const tocar = /^\/(aprobar|rechazar|cancelar|apagar)\/(\w+)(?:\/(\w+))?$/.exec(ruta);
        if (req.method === 'POST' && tocar) { this.tocar(tocar[1], tocar[2], tocar[3] as Con); res.writeHead(303, { Location: '/' }).end(); return; }
        const aparato = /^\/aparato\/(\w+)(\/estado)?$/.exec(ruta);
        if (aparato && this.aparatos.has(aparato[1])) {
          if (aparato[2]) res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(this.estado(aparato[1])));
          else res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(this.pantalla(aparato[1]));
          return;
        }
        if (ruta === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(this.pagina()); return; }
        this.pedidos.push(`${req.method} ${ruta}`);
        if (ruta === '/oauth/v2/authorize') {
          const vuelta = url.searchParams.get('redirect_uri') ?? '';
          const code = randomUUID();
          this.codigos.add(code);
          res.writeHead(302, { Location: `${vuelta}?${new URLSearchParams({ merchant_id: this.comercio, client_id: url.searchParams.get('client_id') ?? '', code })}` }).end();
          return;
        }
        const r = this.contestar(req.method ?? 'GET', url, texto ? JSON.parse(texto) : {}, req.headers, res);
        if (r) this.responder(res, r, ruta);
      });
    });
    // 127.0.0.1 y no «localhost»: en Windows ese abre solo IPv6, y el emulador de Android entra por IPv4 (adb reverse tcp:3143 tcp:3143).
    await new Promise<void>((listo) => { this.servidor!.listen(puerto, '127.0.0.1', listo); });
    return `http://localhost:${(this.servidor.address() as AddressInfo).port}`;
  }
  apagar() { return new Promise((listo) => { this.servidor ? (this.servidor.close(listo), this.servidor.closeAllConnections()) : listo(null); }); }
  private responder(res: ServerResponse, [status, cuerpo]: Respuesta, ruta: string) {
    if (this.perderRespuesta !== null && ruta.endsWith(this.perderRespuesta)) { this.perderRespuesta = null; res.destroy(); return; }
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(cuerpo));
  }

  // ─── Lo que hace quien está frente al aparato ───

  private tocar(que: string, serie: string, con?: Con) {
    if (que === 'aprobar') this.aprobar(serie, con);
    else if (que === 'rechazar') this.rechazar(serie);
    else if (que === 'cancelar') this.cancelarAhi(serie);
    else if (!this.apagados.delete(serie)) this.apagados.add(serie);
  }
  aprobar(serie: string, con: Con = 'debito', monto?: number) {
    const e = this.sacar(serie);
    if (!e) return;
    const p: Pago = { id: randomBytes(7).toString('hex').slice(0, 13).toUpperCase(), externo: e.externo, amount: monto ?? e.monto, result: 'SUCCESS', devuelto: false, entrada: con === 'qr' ? 'QR_CODE' : 'EMV_CONTACTLESS', tender: con === 'credito' ? 'com.clover.tender.credit_card' : 'com.clover.tender.debit_card' };
    this.pagos.push(p);
    this.mostrar(serie, 'aprobado', p.amount);
    this.responder(e.res, [200, { payment: this.comoPago(p) }], '/connect/v1/payments');
  }
  rechazar(serie: string) {
    const e = this.sacar(serie);
    if (!e) return;
    this.pagos.push({ id: randomBytes(7).toString('hex').slice(0, 13).toUpperCase(), externo: e.externo, amount: e.monto, result: 'FAIL', devuelto: false, entrada: 'EMV_CONTACT', tender: 'com.clover.tender.credit_card' });
    this.mostrar(serie, 'rechazado', e.monto);
    this.responder(e.res, no(400, 'processing_error', 'The payment was declined.'), '/connect/v1/payments');
  }
  cancelarAhi(serie: string) {
    const e = this.sacar(serie);
    if (!e) return;
    this.mostrar(serie, 'cancelado', e.monto);
    this.responder(e.res, no(209, 'processing_error', 'The payment request was canceled.'), '/connect/v1/payments');
  }
  private mostrar(serie: string, que: 'aprobado' | 'rechazado' | 'cancelado' | 'devuelto', monto: number) { this.ultimo.set(serie, { que, monto, cuando: Date.now() }); }
  private estado(serie: string) {
    const e = this.enCurso.get(serie), u = this.ultimo.get(serie);
    if (this.apagados.has(serie)) return { que: 'apagado' };
    if (e) return { que: 'cobrar', monto: e.monto };
    return u && Date.now() - u.cuando < 6000 ? { que: u.que, monto: u.monto } : { que: 'libre' };
  }
  private sacar(serie: string) { const e = this.enCurso.get(serie); this.enCurso.delete(serie); return e; }
  /** Dejan de valer los permisos de acceso; el de renovación sigue. */
  vencer() { this.accesos.clear(); }
  /** El comercio desinstaló la app. */
  desinstalar() { this.accesos.clear(); this.renovacion = null; this.anterior = null; }

  // ─── La API ───

  private darPermiso(): Respuesta {
    const access_token = randomUUID(), refresh_token = randomUUID();
    this.anterior = this.renovacion;
    this.renovacion = refresh_token;
    this.accesos.add(access_token);
    const ahora = Math.floor(Date.now() / 1000);
    return [200, { access_token, access_token_expiration: ahora + this.duraSegundos, refresh_token, refresh_token_expiration: ahora + 86400 * 365 }];
  }
  private contestar(metodo: string, url: URL, c: Record<string, any>, h: Record<string, unknown>, res: ServerResponse): Respuesta | null {
    const ruta = url.pathname;
    if (this.proximoError && ruta.endsWith(this.proximoError.en)) { const { status } = this.proximoError; this.proximoError = null; return no(status, 'simulado'); }
    if (metodo === 'POST' && ruta === '/oauth/v2/token') return c.client_id && c.client_secret && this.codigos.delete(c.code) ? this.darPermiso() : no(400, 'invalid_code');
    if (metodo === 'POST' && ruta === '/oauth/v2/refresh') return c.client_id && c.refresh_token && c.refresh_token === this.renovacion ? this.darPermiso() : no(401, 'invalid_refresh');
    if (metodo === 'POST' && ruta === '/oauth/v2/recovery') {
      if (!c.client_secret || !c.recovery_token || c.recovery_token !== this.anterior) return no(401, 'invalid_recovery');
      this.renovacion = this.anterior;
      return this.darPermiso();
    }
    if (!this.accesos.has(String(h.authorization ?? '').replace(/^Bearer /, ''))) return no(401, 'unauthorized');
    if (ruta.startsWith('/v3/merchants/')) {
      const [, , , mid, que] = ruta.split('/');
      if (mid !== this.comercio) return no(401, 'unauthorized');
      if (!que) return [200, { id: mid, name: 'Comercio de prueba' }];
      if (que === 'devices') return [200, { elements: [...this.aparatos].map(([serial, model]) => ({ id: randomUUID(), serial, model })) }];
      const [campo, valor] = (url.searchParams.get('filter') ?? '').split('=');
      return que === 'payments' && campo === 'externalPaymentId' ? [200, { elements: this.pagos.filter((p) => p.externo === valor).map((p) => this.comoPago(p)) }] : no(404, 'not_found');
    }
    const serie = String(h['x-clover-device-id'] ?? '');
    if (!serie || !h['x-pos-id'] || !h['user-agent'] || h['user-agent'] === 'node') return no(400, 'falta_cabecera');
    if (!this.aparatos.has(serie) || this.apagados.has(serie)) return no(504, 'gateway_timeout', SIN_CONEXION);
    if (metodo !== 'POST') return no(404, 'not_found');
    if (ruta === '/connect/v1/device/cancel') { this.cancelarAhi(serie); return [200, {}]; }
    if (ruta === '/connect/v1/device/welcome') return [200, {}];
    const clave = h['idempotency-key'];
    if (!clave) return no(400, 'falta_cabecera');
    if (this.enCurso.has(serie)) return no(503, 'RESOURCE_CONFLICT', 'The device is busy.');
    if (ruta === '/connect/v1/payments') {
      if (!Number.isInteger(c.amount) || c.amount < 1 || !/^\w{1,32}$/.test(c.externalPaymentId ?? '') || c.regionalExtras?.currency !== 'ARS') return no(400, 'invalid_request');
      const hecho = this.pagos.find((p) => p.externo === c.externalPaymentId && p.result === 'SUCCESS');
      if (hecho) return [200, { payment: this.comoPago(hecho) }];
      this.enCurso.set(serie, { externo: c.externalPaymentId, serie, monto: c.amount, cuerpo: c, res, pos: String(h['x-pos-id']) });
      return null;
    }
    const m = /^\/connect\/v1\/payments\/(\w+)\/refunds$/.exec(ruta);
    const p = m && this.pagos.find((x) => x.id === m[1]);
    if (!p) return no(404, 'not_found');
    if (p.devuelto || p.result !== 'SUCCESS' || c.fullRefund !== true) return no(400, 'invalid_request');
    p.devuelto = true;
    this.mostrar(serie, 'devuelto', p.amount);
    return [200, { refund: { id: randomUUID(), amount: p.amount } }];
  }
  private comoPago(p: Pago) { return { id: p.id, amount: p.amount, result: p.result, externalPaymentId: p.externo, tender: { labelKey: p.tender }, cardTransaction: { entryType: p.entrada }, ...(p.devuelto && { refunds: { elements: [{ amount: p.amount }] } }) }; }

  /** La pantalla de un aparato. Anda en el navegador viejo de un Android 10, y siempre dice que es una simulación. */
  private pantalla(serie: string): string {
    return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,user-scalable=no"><title>Posnet simulado</title><style>
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}html,body{height:100%}body{font:18px/1.4 Roboto,system-ui,sans-serif;color:#0f172a;background:#fff;display:flex;flex-direction:column;user-select:none}
header{padding:10px 20px;background:#fef3c7;color:#78350f;font-size:14px;font-weight:500;text-align:center}
main{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px}
.monto{font-size:46px;font-weight:700;letter-spacing:-1px;margin:6px 0 20px}.chico{color:#475569}h1{font-size:26px;font-weight:600;margin-top:18px}
svg{width:84px;height:84px;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;stroke:#475569}.aprobado svg,.devuelto svg{stroke:#15803d}.rechazado svg{stroke:#b91c1c}
footer{padding:0 20px 24px;display:grid;grid-template-columns:1fr 1fr;gap:12px}button{font:inherit;font-weight:500;min-height:56px;border-radius:12px;border:1px solid #cbd5e1;background:#fff;color:#0f172a}
button:active{background:#e2e8f0}.si{background:#0f172a;border-color:#0f172a;color:#fff;grid-column:1/-1}.si:active{background:#334155}.no{color:#b91c1c}</style>
<body><header>Aparato simulado · no mueve plata</header><main id="m"></main><footer id="f"></footer><script>
var serie=${JSON.stringify(serie)},antes='';
var dibujo={libre:'<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M9 6h6v4H9zM9.5 14h.01M12 14h.01M14.5 14h.01M9.5 17.5h.01M12 17.5h.01M14.5 17.5h.01"/>',cobrar:'<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20M6 15h4"/>',aprobado:'<circle cx="12" cy="12" r="10"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',rechazado:'<circle cx="12" cy="12" r="10"/><path d="M9 9l6 6M15 9l-6 6"/>',devuelto:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'};
dibujo.cancelado=dibujo.rechazado;dibujo.apagado=dibujo.libre;
var texto={libre:'Listo para cobrar',cobrar:'Acercá, insertá o deslizá la tarjeta',aprobado:'Pago aprobado',rechazado:'Pago rechazado',cancelado:'Cobro cancelado',devuelto:'Devolución hecha',apagado:'Aparato apagado'};
function plata(c){return '$ '+(c/100).toFixed(2).replace('.',',').replace(/\\B(?=(\\d{3})+(?!\\d))/g,'.')}
function tocar(a){document.getElementById('f').innerHTML='';fetch('/'+a.replace('*',serie),{method:'POST',redirect:'manual'}).then(ver,ver)}
function boton(t,a,c){return '<button class="'+c+'" onclick="tocar(\\''+a+'\\')">'+t+'</button>'}
function ver(){fetch('/aparato/'+serie+'/estado').then(function(r){return r.json()}).then(function(e){var k=JSON.stringify(e);if(k===antes)return;antes=k;var m=document.getElementById('m');m.className=e.que;
m.innerHTML=(e.monto?'<p class="chico">'+(e.que==='cobrar'?'Total a pagar':'Importe')+'</p><p class="monto">'+plata(e.monto)+'</p>':'')+'<svg viewBox="0 0 24 24">'+dibujo[e.que]+'</svg><h1>'+texto[e.que]+'</h1>';
document.getElementById('f').innerHTML=e.que==='cobrar'?boton('Pasar tarjeta de débito','aprobar/*/debito','si')+boton('Crédito','aprobar/*/credito','')+boton('QR','aprobar/*/qr','')+boton('Sin fondos','rechazar/*','no')+boton('Cancelar','cancelar/*',''):''},function(){antes='';document.getElementById('m').innerHTML='<h1>Sin conexión</h1>'})}
document.addEventListener('click',function(){var d=document,e=d.documentElement;if(!d.fullscreenElement&&!d.webkitFullscreenElement)(e.requestFullscreen||e.webkitRequestFullscreen).call(e)});
ver();setInterval(ver,600)</script></body></html>`;
  }

  private pagina(): string {
    const plata = (c: number) => `$${(c / 100).toLocaleString('es-AR')}`;
    const boton = (t: string, a: string) => `<form method="post" action="/${a}"><button>${t}</button></form>`;
    const aparatos = [...this.aparatos.keys()].map((s) => {
      const e = this.enCurso.get(s), apagado = this.apagados.has(s);
      return `<li><b>Clover terminado en ${s.slice(-4)}</b> · ${apagado ? 'Apagado' : e ? `Cobrar ${plata(e.monto)}` : 'Libre'}<br>${e ? boton('Débito', `aprobar/${s}/debito`) + boton('Crédito', `aprobar/${s}/credito`) + boton('QR', `aprobar/${s}/qr`) + boton('Sin fondos', `rechazar/${s}`) + boton('Cancelar', `cancelar/${s}`) : boton(apagado ? 'Prender' : 'Apagar', `apagar/${s}`)}</li>`;
    }).join('');
    const pagos = [...this.pagos].reverse().slice(0, 15).map((p) => `<li>${plata(p.amount)} · ${p.devuelto ? 'Devuelto' : p.result === 'SUCCESS' ? 'Cobrado' : 'Rechazado'}</li>`).join('');
    return `<!doctype html><html lang="es"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="2"><title>Clover simulado</title><style>body{font:16px system-ui;max-width:620px;margin:32px auto;padding:0 16px}li{padding:14px 0;border-bottom:1px solid #ddd;list-style:none;line-height:2}ul{padding:0}form{display:inline;margin-right:10px}button{font:inherit;padding:8px 16px}</style><h1>Clover simulado</h1><p>No es Clover ni mueve plata.</p><ul>${aparatos}</ul><h2>Pagos</h2><ul>${pagos || '<li>Todavía no hay ninguno.</li>'}</ul></html>`;
  }
}

if (require.main === module) void new CloverSimulado().prender(3143).then((url) => console.log(`Clover simulado en ${url}`));
