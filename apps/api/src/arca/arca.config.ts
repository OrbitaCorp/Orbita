// Configuración de Órbita frente a ARCA: UN certificado, el del CUIT
// representante, para todos los negocios. Es configuración y no constante: si
// Órbita pasa a otra persona jurídica cambia el CUIT y cada negocio vuelve a
// delegar. Sin estas variables la facturación queda apagada en todo el panel.
//
//   ARCA_ENTORNO              "homologacion" (default) | "produccion"
//   ARCA_CUIT_REPRESENTANTE   11 dígitos
//   ARCA_CERT / ARCA_KEY      PEM, tal cual o en base64 (cómodo para un secret)
//   ARCA_TOPE_CONSUMIDOR_FINAL  opcional, ver TOPE_CONSUMIDOR_FINAL

import { cuitValido, limpiarCuit } from '../common/utils/cuit';

export type EntornoArca = 'homologacion' | 'produccion';

export interface CredencialesArca {
  entorno: EntornoArca;
  cuitRepresentante: string;
  cert: string;
  key: string;
}

export const URLS_ARCA: Record<EntornoArca, { wsaa: string; wsfe: string }> = {
  homologacion: {
    wsaa: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms',
    wsfe: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx',
  },
  produccion: {
    wsaa: 'https://wsaa.afip.gov.ar/ws/services/LoginCms',
    wsfe: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx',
  },
};

// Desde este total hay que identificar al consumidor final (RG 5700/2025: ya
// no se actualiza sola). Si ARCA lo cambia, se pisa por variable de entorno.
export const TOPE_CONSUMIDOR_FINAL = 10_000_000;

export function topeConsumidorFinal(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.ARCA_TOPE_CONSUMIDOR_FINAL);
  return Number.isFinite(n) && n > 0 ? n : TOPE_CONSUMIDOR_FINAL;
}

function pem(valor: string | undefined): string {
  const v = (valor ?? '').trim();
  if (!v) return '';
  if (v.startsWith('-----BEGIN')) return v.replace(/\\n/g, '\n');
  const texto = Buffer.from(v, 'base64').toString('utf8').trim();
  return texto.startsWith('-----BEGIN') ? texto : '';
}

export function leerCredenciales(env: NodeJS.ProcessEnv = process.env): CredencialesArca | null {
  const cuit = limpiarCuit(env.ARCA_CUIT_REPRESENTANTE ?? '');
  const cert = pem(env.ARCA_CERT);
  const key = pem(env.ARCA_KEY);
  if (!cuitValido(cuit) || !cert || !key) return null;
  const entorno: EntornoArca = env.ARCA_ENTORNO === 'produccion' ? 'produccion' : 'homologacion';
  return { entorno, cuitRepresentante: cuit, cert, key };
}
