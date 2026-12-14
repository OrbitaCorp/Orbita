import { Agent, request } from 'node:https';
import { XMLParser } from 'fast-xml-parser';

// Los servidores de ARCA negocian TLS con claves Diffie-Hellman cortas que
// OpenSSL 3 rechaza por defecto ("dh key too small"). Se baja el nivel SOLO en
// las conexiones de este agente, no en el resto de la API.
const agente = new Agent({ keepAlive: true, ciphers: 'DEFAULT@SECLEVEL=1' });

/** ARCA no contestó (red, timeout o 5xx sin mensaje): no se sabe si procesó el pedido. */
export class ArcaNoResponde extends Error {}

/** ARCA contestó que no, con código. */
export class ArcaError extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export type Transporte = (url: string, accion: string, xml: string) => Promise<{ status: number; body: string }>;

export const transporteHttps: Transporte = (url, accion, xml) =>
  new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'POST',
        agent: agente,
        timeout: 20_000,
        headers: {
          'Content-Type': 'text/xml; charset=utf-8',
          'Content-Length': Buffer.byteLength(xml),
          SOAPAction: `"${accion}"`,
        },
      },
      (res) => {
        const partes: Buffer[] = [];
        res.on('data', (d: Buffer) => partes.push(d));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(partes).toString('utf8') }));
        res.on('error', (e) => reject(new ArcaNoResponde(e.message)));
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => reject(new ArcaNoResponde(e.message)));
    req.end(xml);
  });

// Todo como texto (parseTagValue: false): un CAE o un DocNro de 14 dígitos no
// puede pasar por number.
export const parser = new XMLParser({ removeNSPrefix: true, parseTagValue: false, ignoreAttributes: true });

export function escaparXml(v: string | number): string {
  return String(v).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c] as string);
}

/** Objeto → XML en el orden de las claves. Los arrays repiten la etiqueta; null/undefined se omiten. */
export function aXml(valor: Record<string, unknown>): string {
  return Object.entries(valor)
    .flatMap(([k, v]) =>
      (Array.isArray(v) ? v : [v])
        .filter((x) => x !== undefined && x !== null)
        .map((x) => `<${k}>${typeof x === 'object' ? aXml(x as Record<string, unknown>) : escaparXml(x as string)}</${k}>`),
    )
    .join('');
}

export async function llamar(transporte: Transporte, url: string, accion: string, cuerpo: string): Promise<any> {
  const xml =
    '<?xml version="1.0" encoding="utf-8"?>' +
    `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${cuerpo}</soap:Body></soap:Envelope>`;
  const res = await transporte(url, accion, xml);
  let doc: any;
  try {
    doc = parser.parse(res.body);
  } catch {
    throw new ArcaNoResponde(`Respuesta ilegible (${res.status})`);
  }
  const body = doc?.Envelope?.Body;
  const fault = body?.Fault;
  if (fault) throw new ArcaError(String(fault.faultcode ?? 'fault'), String(fault.faultstring ?? 'Error de ARCA'));
  if (res.status < 200 || res.status >= 300 || !body) throw new ArcaNoResponde(`ARCA respondió ${res.status}`);
  return body;
}
