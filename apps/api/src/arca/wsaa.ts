import * as forge from 'node-forge';
import { CredencialesArca, URLS_ARCA } from './arca.config';
import { ArcaNoResponde, Transporte, escaparXml, llamar, parser } from './soap';

export interface Ticket {
  token: string;
  sign: string;
  venceAt: Date;
}

/** loginTicketRequest: pide acceso al servicio `wsfe` por 10 minutos de margen a cada lado. */
export function armarTra(ahora: Date = new Date(), servicio = 'wsfe'): string {
  const margen = 10 * 60 * 1000;
  return (
    '<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header>' +
    `<uniqueId>${Math.floor(ahora.getTime() / 1000)}</uniqueId>` +
    `<generationTime>${new Date(ahora.getTime() - margen).toISOString()}</generationTime>` +
    `<expirationTime>${new Date(ahora.getTime() + margen).toISOString()}</expirationTime>` +
    `</header><service>${servicio}</service></loginTicketRequest>`
  );
}

/** CMS / PKCS#7 firmado con el certificado de Órbita, en base64. */
export function firmarCms(tra: string, certPem: string, keyPem: string): string {
  const cert = forge.pki.certificateFromPem(certPem);
  const key = forge.pki.privateKeyFromPem(keyPem);
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(tra, 'utf8');
  p7.addCertificate(cert);
  p7.addSigner({
    key: key as forge.pki.rsa.PrivateKey,
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      // forge acepta un Date acá aunque sus tipos digan string.
      { type: forge.pki.oids.signingTime, value: new Date() as unknown as string },
    ],
  });
  p7.sign();
  return forge.util.encode64(forge.asn1.toDer(p7.toAsn1()).getBytes());
}

export async function pedirTicket(cred: CredencialesArca, transporte: Transporte): Promise<Ticket> {
  const cms = firmarCms(armarTra(), cred.cert, cred.key);
  const body = await llamar(
    transporte,
    URLS_ARCA[cred.entorno].wsaa,
    '',
    `<loginCms xmlns="http://wsaa.view.sua.dvadac.desein.afip.gov"><in0>${escaparXml(cms)}</in0></loginCms>`,
  );
  const interno = body?.loginCmsResponse?.loginCmsReturn;
  const ticket = interno ? parser.parse(String(interno))?.loginTicketResponse : null;
  const token = ticket?.credentials?.token;
  const sign = ticket?.credentials?.sign;
  const vence = new Date(String(ticket?.header?.expirationTime ?? ''));
  if (!token || !sign || Number.isNaN(vence.getTime())) throw new ArcaNoResponde('WSAA no devolvió un ticket');
  return { token: String(token), sign: String(sign), venceAt: vence };
}
