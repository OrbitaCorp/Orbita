import { createHash } from 'crypto';
import { numeroWhatsApp } from '../whatsapp/plantillas';

// Piezas puras del píxel de Meta de las tiendas (sin base ni red), para probarlas solas. El armado del evento de compra
// sigue la API de Conversiones de Meta: los datos personales van normalizados y con SHA-256; la IP, el navegador y las
// cookies del píxel (_fbp, _fbc) van tal cual, como pide Meta.

/** El número del píxel (el "ID del conjunto de datos" del Administrador de eventos): solo dígitos. */
export function normalizarPixelId(crudo: string): string | null {
  const d = (crudo ?? '').trim();
  return /^\d{10,20}$/.test(d) ? d : null;
}

/** La clave de la API de Conversiones tal como la da Meta: un texto largo sin espacios. */
export function normalizarClave(crudo: string): string | null {
  const t = (crudo ?? '').trim();
  return /^[A-Za-z0-9_-]{40,1000}$/.test(t) ? t : null;
}

export const sha256 = (v: string): string => createHash('sha256').update(v).digest('hex');

/** Normalizado como pide Meta (minúsculas, sin espacios) y con SHA-256; vacío → nada. */
function hasheado(v: string | null | undefined): string[] | undefined {
  const t = (v ?? '').trim().toLowerCase();
  return t ? [sha256(t)] : undefined;
}

/** Teléfono con código de país, solo dígitos (549… para un celular argentino), con SHA-256. */
function telefonoHasheado(tel: string | null | undefined): string[] | undefined {
  const d = (tel ?? '').replace(/\D/g, '');
  if (d.length < 8) return undefined;
  return [sha256(numeroWhatsApp(tel) ?? d)];
}

/** "María José Pérez" → nombre "maría", apellido "pérez" (Meta compara primer nombre y apellido). */
function partirNombre(completo: string | null | undefined): { fn?: string; ln?: string } {
  const partes = (completo ?? '').trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return {};
  return { fn: partes[0], ln: partes.length > 1 ? partes[partes.length - 1] : undefined };
}

/** Mismo id en el navegador y en el servidor: Meta junta los dos avisos de la misma compra y la cuenta una sola vez. */
export const eventIdDeCompra = (orderId: string): string => `compra-${orderId}`;

export interface CompraParaMeta {
  orderId: string;
  orderNumber: number;
  total: number;
  /** Cuándo pasó a ser una venta (con Mercado Pago, al aprobarse el pago). */
  cuando: Date;
  origen: 'web' | 'chat';
  comprador: { nombre?: string | null; email?: string | null; telefono?: string | null; clienteId?: string | null };
  items: { productId: string | null; cantidad: number; precio: number }[];
  navegador?: { fbp?: string | null; fbc?: string | null; ip?: string | null; userAgent?: string | null; url?: string | null };
}

/** El evento Purchase para POST /{pixel}/events. `null` si no hay con qué reconocer al comprador (Meta lo rechazaría). */
export function eventoDeCompra(c: CompraParaMeta): Record<string, unknown> | null {
  const { fn, ln } = partirNombre(c.comprador.nombre);
  const nav = c.navegador ?? {};
  const userData: Record<string, unknown> = {
    em: hasheado(c.comprador.email),
    ph: telefonoHasheado(c.comprador.telefono),
    fn: hasheado(fn),
    ln: hasheado(ln),
    country: hasheado('ar'),
    external_id: hasheado(c.comprador.clienteId ?? c.comprador.email ?? null),
    client_ip_address: nav.ip || undefined,
    client_user_agent: nav.userAgent || undefined,
    fbp: nav.fbp || undefined,
    fbc: nav.fbc || undefined,
  };
  for (const k of Object.keys(userData)) if (userData[k] === undefined) delete userData[k];
  // Una compra en la web sin navegador no la acepta Meta; una por chat necesita al menos email o teléfono.
  if (c.origen === 'web' && !userData.client_user_agent) return null;
  if (!userData.em && !userData.ph && !userData.fbp && !userData.fbc) return null;

  const conProducto = c.items.filter((i): i is typeof i & { productId: string } => !!i.productId);
  return {
    event_name: 'Purchase',
    event_time: Math.floor(c.cuando.getTime() / 1000),
    event_id: eventIdDeCompra(c.orderId),
    action_source: c.origen === 'web' ? 'website' : 'chat',
    ...(c.origen === 'web' && nav.url ? { event_source_url: nav.url } : {}),
    user_data: userData,
    custom_data: {
      currency: 'ARS',
      value: Math.round(c.total * 100) / 100,
      order_id: String(c.orderNumber),
      content_type: 'product',
      content_ids: [...new Set(conProducto.map((i) => i.productId))],
      contents: conProducto.map((i) => ({ id: i.productId, quantity: i.cantidad, item_price: i.precio })),
      num_items: c.items.reduce((s, i) => s + i.cantidad, 0),
    },
  };
}

/** Lo que el checkout guarda del navegador, recortado y sin nada raro (viene del comprador, no se confía). */
export function atribucionLimpia(a: { fbp?: string; fbc?: string; url?: string } | undefined, ip?: string, userAgent?: string) {
  const corto = (v: string | undefined, max: number) => (v && v.length <= max ? v : null);
  const cookie = (v: string | undefined) => (v && /^fb\.\d\.\d+\.[A-Za-z0-9_.-]+$/.test(v) && v.length <= 400 ? v : null);
  const url = corto(a?.url, 1000);
  return {
    fbp: cookie(a?.fbp),
    fbc: cookie(a?.fbc),
    url: url && /^https?:\/\//.test(url) ? url : null,
    ip: corto(ip, 64),
    userAgent: corto(userAgent, 500),
  };
}
