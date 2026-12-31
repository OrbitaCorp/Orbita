import { MpSimulado } from './mp-simulado';
import { NegocioPos, uuid } from './negocio-pos';

type Medio = 'QR' | 'DEBIT_CARD' | 'CREDIT_CARD';

/** Un negocio de prueba con su caja abierta y un Mercado Pago simulado al que le habla la API. */
export class CajaConMp {
  readonly n = new NegocioPos();
  readonly mp = new MpSimulado();
  private readonly antes = process.env.MERCADOPAGO_API_URL;
  private readonly real = global.fetch;

  async prender() {
    process.env.MERCADOPAGO_API_URL = await this.mp.prender();
    // Las direcciones salen de un servicio público: acá contesta fijo.
    global.fetch = (async (url: string | URL | Request, o?: RequestInit) => {
      if (!String(url).startsWith('https://apis.datos.gob.ar/')) return this.real(url, o);
      const hay = !String(url).includes('Ninguna');
      return new Response(JSON.stringify(String(url).includes('/localidades') ? { localidades: hay ? [{ centroide: { lat: -25.6, lon: -54.57 } }] : [] } : { direcciones: [] }));
    }) as typeof fetch;
    await this.n.crear();
    await this.n.cargar('Lata', { precio: 1000, stock: 100 });
    await this.n.mandar([{ tipo: 'abrir_caja', id: this.n.caja, montoInicial: 0 }]);
  }
  async apagar() {
    global.fetch = this.real;
    if (this.antes === undefined) delete process.env.MERCADOPAGO_API_URL; else process.env.MERCADOPAGO_API_URL = this.antes;
    await this.mp.apagar();
    if (this.n.businessId) await this.n.prisma.mpCredentials.deleteMany({ where: { businessId: this.n.businessId } });
    await this.n.borrar();
  }

  async conectarCuenta() {
    const clave = process.env.MERCADOPAGO_TOKEN_KEY!;
    await this.n.prisma.$executeRaw`
      INSERT INTO mp_credentials (id, business_id, mp_user_id, mp_user_name, access_token, refresh_token, token_expires_at, scopes, is_active, created_at, updated_at)
      VALUES (${uuid()}, ${this.n.businessId}, '777', 'Cuenta e2e', encode(pgp_sym_encrypt('simulado', ${clave}), 'base64'),
        encode(pgp_sym_encrypt('simulado', ${clave}), 'base64'), now() + interval '100 days', ARRAY['read','write'], true, now(), now())`;
  }

  pedir(metodo: 'get' | 'post' | 'put', ruta: string, cuerpo?: object, token = this.n.cajero) { return this.n.pedir(metodo, ruta, cuerpo, token); }
  async cobrar(monto: number, { medio = 'QR' as Medio, puesto }: { medio?: Medio; puesto?: string } = {}) {
    const id = uuid();
    const r = await this.pedir('post', '/cobros', { id, monto, medio, puesto });
    expect(r).toMatchObject({ status: 200, body: { id, monto, medio, estado: 'PENDIENTE' } });
    return { id, orden: this.mp.deCobro(id)!.id, imagen: r.body.imagen as string | null };
  }
  async vender(monto: number, cobros: string[], metodo: Medio = 'QR') {
    const { n } = this;
    return (await n.mandar([{ tipo: 'venta', id: uuid(), cajaId: n.caja, renglones: [n.renglon('Lata', 1, monto)], pagos: [{ metodo, monto }], cobros }]))[0];
  }
}
