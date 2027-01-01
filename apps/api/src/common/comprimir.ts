import compression from 'compression';
import type { Request, RequestHandler } from 'express';

/**
 * Comprime lo que lee el panel de reservas: la agenda de una barbería con 900 turnos pesa casi 1 MB
 * y viajaba entera (31/12). Solo las lecturas de /reservas: el resto responde poco, y el chat de
 * Orbi va de a pedazos y no se puede juntar.
 */
export const seComprime = (req: Pick<Request, 'method' | 'path'>): boolean =>
  req.method === 'GET' && /^\/api\/v1\/reservas(\/|$)/.test(req.path);

export function comprimirReservas(): RequestHandler {
  const comprimir = compression();
  return (req, res, next) => (seComprime(req) ? comprimir(req, res, next) : next());
}
