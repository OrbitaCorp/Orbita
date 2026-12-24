import { CredencialesArca, URLS_ARCA } from './arca.config';
import { importeExento } from './reglas';
import { ArcaError, ArcaNoResponde, Transporte, aXml, llamar } from './soap';
import { Ticket } from './wsaa';

const NS = 'http://ar.gov.afip.dif.FEV1/';

export interface AuthWsfe {
  Token: string;
  Sign: string;
  /** CUIT del negocio que emite (el representado), no el de Órbita. */
  Cuit: string;
}

export const authDe = (t: Ticket, cuit: string): AuthWsfe => ({ Token: t.token, Sign: t.sign, Cuit: cuit });

export interface PedidoCae {
  puntoVenta: number;
  tipo: number;
  numero: number;
  concepto: number;
  docTipo: number;
  docNro: string;
  fecha: string; // AAAAMMDD
  /** Cuándo se prestó el servicio (AAAAMMDD). Sin esto, el día de la factura. */
  fechaServicio?: string;
  total: number;
  neto: number;
  iva: number;
  alicuotaId: number | null;
  condicionReceptor: number;
  asociado?: { tipo: number; puntoVenta: number; numero: number; cuit: string; fecha: string };
}

export interface RespuestaCae {
  aprobado: boolean;
  cae: string | null;
  caeVencimiento: string | null; // AAAAMMDD
  mensajes: { codigo: string; texto: string }[];
}

export interface ComprobanteEnArca {
  total: number;
  docTipo: number;
  docNro: string;
  cae: string;
  caeVencimiento: string;
  fecha: string;
}

const lista = (v: unknown): any[] => (v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]);
const errores = (r: any) => lista(r?.Errors?.Err).map((e) => ({ codigo: String(e.Code), texto: String(e.Msg) }));
const importe = (n: number) => n.toFixed(2);

/** El cuerpo de FECAESolicitar, en el orden del WSDL. */
export function cuerpoCae(p: PedidoCae): Record<string, unknown> {
  const esC = p.tipo === 11 || p.tipo === 13;
  const esServicio = p.concepto !== 1;
  const servicio = p.fechaServicio ?? p.fecha;
  return {
    FeCabReq: { CantReg: 1, PtoVta: p.puntoVenta, CbteTipo: p.tipo },
    FeDetReq: {
      FECAEDetRequest: {
        Concepto: p.concepto,
        DocTipo: p.docTipo,
        DocNro: p.docNro,
        CbteDesde: p.numero,
        CbteHasta: p.numero,
        CbteFch: p.fecha,
        ImpTotal: importe(p.total),
        ImpTotConc: '0.00',
        ImpNeto: importe(p.neto),
        ImpOpEx: importe(esC ? 0 : importeExento(p)),
        ImpTrib: '0.00',
        ImpIVA: importe(p.iva),
        FchServDesde: esServicio ? servicio : undefined,
        FchServHasta: esServicio ? servicio : undefined,
        FchVtoPago: esServicio ? p.fecha : undefined,
        MonId: 'PES',
        MonCotiz: 1,
        CondicionIVAReceptorId: p.condicionReceptor,
        CbtesAsoc: p.asociado
          ? {
              CbteAsoc: {
                Tipo: p.asociado.tipo,
                PtoVta: p.asociado.puntoVenta,
                Nro: p.asociado.numero,
                Cuit: p.asociado.cuit,
                CbteFch: p.asociado.fecha,
              },
            }
          : undefined,
        Iva: !esC && p.alicuotaId !== null ? { AlicIva: { Id: p.alicuotaId, BaseImp: importe(p.neto), Importe: importe(p.iva) } } : undefined,
      },
    },
  };
}

export class Wsfe {
  constructor(
    private readonly cred: CredencialesArca,
    private readonly transporte: Transporte,
  ) {}

  private async llamar(metodo: string, params: Record<string, unknown>): Promise<any> {
    const body = await llamar(
      this.transporte,
      URLS_ARCA[this.cred.entorno].wsfe,
      NS + metodo,
      `<${metodo} xmlns="${NS}">${aXml(params)}</${metodo}>`,
    );
    const r = body?.[`${metodo}Response`]?.[`${metodo}Result`];
    if (!r) throw new ArcaNoResponde(`${metodo} no devolvió resultado`);
    return r;
  }

  private fallarSiHayErrores(r: any): void {
    const [e] = errores(r);
    if (e) throw new ArcaError(e.codigo, e.texto);
  }

  async dummy(): Promise<boolean> {
    const r = await this.llamar('FEDummy', {});
    return [r.AppServer, r.DbServer, r.AuthServer].every((v) => v === 'OK');
  }

  async ultimoAutorizado(auth: AuthWsfe, puntoVenta: number, tipo: number): Promise<number> {
    const r = await this.llamar('FECompUltimoAutorizado', { Auth: auth, PtoVta: puntoVenta, CbteTipo: tipo });
    this.fallarSiHayErrores(r);
    return Number(r.CbteNro ?? 0);
  }

  /** null = ARCA no tiene ese número (error 602). */
  async consultar(auth: AuthWsfe, puntoVenta: number, tipo: number, numero: number): Promise<ComprobanteEnArca | null> {
    const r = await this.llamar('FECompConsultar', {
      Auth: auth,
      FeCompConsReq: { CbteTipo: tipo, CbteNro: numero, PtoVta: puntoVenta },
    });
    if (errores(r).some((e) => e.codigo === '602')) return null;
    this.fallarSiHayErrores(r);
    const g = r.ResultGet;
    if (!g?.CodAutorizacion) return null;
    return {
      total: Number(g.ImpTotal),
      docTipo: Number(g.DocTipo),
      docNro: String(g.DocNro),
      cae: String(g.CodAutorizacion),
      caeVencimiento: String(g.FchVto),
      fecha: String(g.CbteFch),
    };
  }

  async solicitarCae(auth: AuthWsfe, pedido: PedidoCae): Promise<RespuestaCae> {
    const r = await this.llamar('FECAESolicitar', { Auth: auth, FeCAEReq: cuerpoCae(pedido) });
    const det = lista(r.FeDetResp?.FECAEDetResponse)[0];
    const mensajes = [
      ...errores(r),
      ...lista(det?.Observaciones?.Obs).map((o) => ({ codigo: String(o.Code), texto: String(o.Msg) })),
    ];
    // Sin detalle: ARCA rechazó el pedido entero (token, delegación, formato).
    if (!det) {
      if (mensajes.length) throw new ArcaError(mensajes[0].codigo, mensajes[0].texto);
      throw new ArcaNoResponde('FECAESolicitar sin detalle');
    }
    const aprobado = det.Resultado === 'A' && Boolean(det.CAE);
    return {
      aprobado,
      cae: aprobado ? String(det.CAE) : null,
      caeVencimiento: aprobado ? String(det.CAEFchVto) : null,
      mensajes,
    };
  }

  /** Puntos de venta de web services que ARCA conoce para ese CUIT (en homologación suele venir vacío). */
  async puntosDeVenta(auth: AuthWsfe): Promise<number[]> {
    const r = await this.llamar('FEParamGetPtosVenta', { Auth: auth });
    if (errores(r).some((e) => e.codigo === '602')) return [];
    this.fallarSiHayErrores(r);
    return lista(r.ResultGet?.PtoVenta)
      .filter((p) => p.Bloqueado !== 'S' && (!p.FchBaja || p.FchBaja === 'NULL'))
      .map((p) => Number(p.Nro));
  }
}
