import { readFileSync } from 'fs';
import { join } from 'path';
import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { asuntoDominioPorVencer, TEMPLATE_DOMINIO_POR_VENCER } from '../domains/dominio-por-vencer';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import * as Handlebars from 'handlebars';
import { EmailSendStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsageMeteringService } from '../platform/costs/usage-metering.service';
import { escaparHtml } from '../common/utils/html';
import { RUBRO_TRASLADOS } from '../onboarding/modulos-alta';
import { FIXTURE_BUSINESS_BRANDING, MAIL_PREVIEW_FIXTURES } from './mail-preview.fixtures';
import { cuerpoAHtml, extraerDestinatarios, firmaAHtml, MAX_DESTINATARIOS_DIRECTO, remitenteParaFrom, type FirmaCorreo } from './correo-directo';

// Referencias opcionales para el registro de envíos: a qué negocio pertenece
// el mail y a qué cliente/miembro le llegó. Todo opcional para que los flujos
// que no tienen el dato a mano (o donde no aplica, como los avisos de
// plataforma) puedan mandar igual — el envío nunca se bloquea por metadata.
export type MailMeta = {
  businessId?: string;
  customerId?: string;
  memberId?: string;
};

// Cómo se le dice a lo que el dueño tiene en Órbita: en Traslados es una página y en el punto de venta, una caja. Todas
// femeninas a propósito: «tu {{sitio}}», «la {{sitio}}» y «Reactivar mi {{sitio}}» se leen bien con cualquiera. Turnos dice «tienda»
// como hasta ahora.
type Sitio = 'tienda' | 'página' | 'caja';
type NegocioDelEnvio = { esDemo: boolean; esTraslados: boolean; esPos: boolean };
const SIN_NEGOCIO: NegocioDelEnvio = { esDemo: false, esTraslados: false, esPos: false };
const sitioDe = (n: NegocioDelEnvio): Sitio => (n.esTraslados ? 'página' : n.esPos ? 'caja' : 'tienda');
/** Los negocios que no reciben pedidos por internet: el pie no dice «o un pedido». */
const sinPedidos = (n: NegocioDelEnvio): boolean => n.esTraslados || n.esPos;

// Asunto de una sola línea: sin saltos ni caracteres de control (el asunto
// arma el encabezado Subject; un salto de línea ahí es la puerta para colar
// encabezados) y con tope de largo. Varios asuntos llevan texto que escribe
// otra persona: el del formulario de soporte, el del mail a clientes, el
// nombre de la tienda (auditoría interna 10/09, ítem api.mail).
export function limpiarAsunto(asunto: string): string {
  const sinControl = Array.from(asunto, (c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c)).join('');
  return sinControl.replace(/\s{2,}/g, ' ').trim().slice(0, 200);
}

// Un solo destinatario por envío: sin comas, punto y coma, espacios ni el
// formato "Nombre <casilla>". Resend acepta listas, y un email cargado a mano
// como "a@x.com, b@y.com" (el comprador de un pedido, por ejemplo) no puede
// terminar siendo un mail a dos personas.
const DESTINATARIO_UNICO = /^[^\s@,;<>"()]+@[^\s@,;<>"()]+\.[^\s@,;<>"()]+$/;
export function esDestinatarioUnico(to: string): boolean {
  return to.length <= 254 && DESTINATARIO_UNICO.test(to);
}

// Los links de redes del footer los carga el negocio como texto libre: se
// descartan los esquemas que no son http(s) (javascript:, data:...). Lo que
// no trae esquema se deja como está, igual que antes.
function linkDeRed(url: string | null | undefined): string | null {
  if (!url) return null;
  const limpio = url.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(limpio) && !/^https?:\/\//i.test(limpio)) return null;
  return limpio || null;
}

type Branding = {
  storeName: string;
  logoUrl: string | null;
  colorPrimary: string;
  colorBackground: string;
  // Redes del NEGOCIO (BusinessConfig) — solo se muestran en el footer de
  // plantillas negocio→cliente (nunca en las de plataforma, ver isPlatform
  // en email-layout.hbs). null cuando el negocio no cargó esa red o cuando
  // no aplica (avisos de plataforma, sin businessId).
  instagram: string | null;
  facebook: string | null;
  tiktok: string | null;
  // Email de contacto del NEGOCIO (BusinessConfig.email): va como Reply-To de
  // los mails al cliente y se muestra en el footer — si el cliente responde,
  // le responde AL DUEÑO, no a la casilla no-reply de Órbita.
  contactEmail: string | null;
};

// Partial de Handlebars para el botón de acción — mismo look (píldora con
// sombra en el color de marca) en todas las plantillas que lo usan. Se
// registra una sola vez, en el constructor. Espera `url` y `label` (pasados
// por hash) más `colorPrimary`/`colorPrimaryGlow` heredados del contexto de
// quien lo invoca — por eso SIEMPRE se usa como
// `{{> cta-button this url=... label="..."}}`, nunca sin el `this` inicial
// (sin eso, el partial pierde el contexto de la plantilla y esas dos
// variables quedarían undefined).
// Estilo "Transaccional sobrio" (elección del equipo 19/08): botón chico,
// esquinas apenas redondeadas, sin glow, alineado a la IZQUIERDA como todo
// el mail — el color del negocio vive acá y en su nombre del header.
const CTA_BUTTON_PARTIAL = `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;">
  <tr><td align="left">
    <table role="presentation" cellpadding="0" cellspacing="0">
      <tr><td style="background:{{colorPrimary}}; border-radius:6px;">
        <a href="{{url}}" style="display:inline-block; padding:10px 20px; color:#ffffff; font-size:13px; font-weight:600; text-decoration:none;">{{label}}</a>
      </td></tr>
    </table>
  </td></tr>
</table>`;

// Tabla de detalle de un pedido (producto × cantidad, importe por unidad, total).
// La comparten el mail al comprador (order-received / order-confirmation) y el
// aviso al equipo del negocio (new-order-team): así los dos se ven igual y un
// cambio de diseño se hace en un solo lugar. Se invoca como
// `{{> order-items-table this}}` y espera `items` ({name, quantity, price}) y
// `total` ya formateados. Si el total no es la suma de los renglones llegan
// además `subtotal`, `discounts` ({label, amount}) y `shipping` (ver
// orders/order-mail-breakdown.ts) y se listan antes del total: sin eso el mail
// mostraba un total menor que los productos sin decir por qué.
const ORDER_ITEMS_TABLE_PARTIAL = `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;">
  <tr>
    <td style="font-size:11px; color:#8792a2; text-transform:uppercase; letter-spacing:0.05em; padding-bottom:8px;">Producto</td>
    <td style="font-size:11px; color:#8792a2; text-transform:uppercase; letter-spacing:0.05em; padding-bottom:8px; text-align:right;">Importe</td>
  </tr>
  {{#each items}}
  <tr>
    <td style="padding:10px 0; border-top:1px solid #e3e8ee; font-size:13.5px; color:#1a1f36;">{{this.name}} <span style="color:#8792a2;">× {{this.quantity}}</span></td>
    <td style="padding:10px 0; border-top:1px solid #e3e8ee; font-size:13.5px; color:#1a1f36; text-align:right; white-space:nowrap;">{{this.price}}</td>
  </tr>
  {{/each}}
  {{#if subtotal}}
  <tr>
    <td style="padding:10px 0 0; border-top:1px solid #e3e8ee; font-size:13px; color:#4f566b;">Subtotal</td>
    <td style="padding:10px 0 0; border-top:1px solid #e3e8ee; font-size:13px; color:#4f566b; text-align:right; white-space:nowrap;">{{subtotal}}</td>
  </tr>
  {{#each discounts}}
  <tr>
    <td style="padding:6px 0 0; font-size:13px; color:#0e7a4b;">Descuento: {{this.label}}</td>
    <td style="padding:6px 0 0; font-size:13px; color:#0e7a4b; text-align:right; white-space:nowrap;">−{{this.amount}}</td>
  </tr>
  {{/each}}
  {{#if shipping}}
  <tr>
    <td style="padding:6px 0 0; font-size:13px; color:#4f566b;">Envío</td>
    <td style="padding:6px 0 0; font-size:13px; color:#4f566b; text-align:right; white-space:nowrap;">{{shipping}}</td>
  </tr>
  {{/if}}
  <tr><td colspan="2" style="height:10px; line-height:10px; font-size:0;">&nbsp;</td></tr>
  {{/if}}
  <tr>
    <td style="padding:12px 0 0; border-top:2px solid #1a1f36; font-size:14px; font-weight:700; color:#1a1f36;">Total</td>
    <td style="padding:12px 0 0; border-top:2px solid #1a1f36; font-size:14px; font-weight:700; color:#1a1f36; text-align:right;">{{total}} <span style="font-weight:400; color:#8792a2; font-size:12px;">ARS</span></td>
  </tr>
</table>`;

// Isotipo de Órbita: el logo del home (OrbitaLogo.tsx en apps/web), quieto
// — firma de plataforma en el footer de cada email. Colores fijos de marca
// (no varían con el negocio): es la identidad de Órbita, no la del negocio.
const ORBITA_ISOTIPO_PARTIAL = `<svg width="14" height="14" viewBox="0 0 100 100" fill="none"><circle cx="50" cy="50" r="46.5" stroke="#b1cdfb" stroke-width="7"/><circle cx="50" cy="50" r="17" fill="#3b82f6"/><circle cx="79.9" cy="14.4" r="9.6" fill="#93c5fd"/></svg>`;

// Íconos de red social del footer (negocio→cliente). Trazo fino en
// currentColor, mismo lenguaje visual que TEMPLATE_ICON — el color real lo
// fija el `color:` del <a> que los envuelve en email-layout.hbs.
const ICON_INSTAGRAM_PARTIAL = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="0.6" fill="currentColor" stroke="none"/></svg>`;
const ICON_FACEBOOK_PARTIAL = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 8h2V4h-2a4 4 0 0 0-4 4v2H9v4h2v6h3v-6h2.5l.5-4H14V8a1 1 0 0 1 1-1Z"/></svg>`;
const ICON_TIKTOK_PARTIAL = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M16 7a4 4 0 0 0 4 4"/></svg>`;

// Envío por Resend (API, no SMTP). Las plantillas siguen siendo los mismos
// .hbs de antes — nest-cli.json las copia a dist/mail/templates en el build
// (ver "assets" en ese archivo) — pero ahora se compilan a mano con
// `handlebars` en vez de depender del adapter de @nestjs-modules/mailer, que
// se sacó junto con nodemailer al migrar de SMTP a Resend.
//
// Cada envío queda registrado en email_logs (SENT / FAILED / SIMULATED) para
// trazabilidad propia y la pestaña Actividad del cliente. El registro es
// best-effort: si falla el INSERT, el mail ya salió y no se rompe nada.
//
// Diseño de marca (Fase 3, tarjeta 1 — pedido de Ale, 30/07): cada plantilla
// (welcome.hbs, order-confirmation.hbs, etc.) ahora es solo el CONTENIDO — un
// fragmento sin <html>/<body> propio. sendOrLog/sendCustomEmail lo envuelven
// en `email-layout.hbs`, un layout compartido con estilo de email real
// (header con el logo o el nombre de la tienda sobre color de marca, tarjeta
// blanca de contenido, footer). Los colores/logo salen de
// `StorefrontConfig` (Apariencia) del negocio — así cada negocio ve SU propio
// color, no uno fijo de Orbita. Los avisos de plataforma (suscripción
// vencida/suspendida, que Orbita le manda al dueño sobre SU pago a Orbita,
// no sobre su tienda) usan a propósito el branding default de Orbita en vez
// del branding del negocio — no tendría sentido que un aviso de "se suspendió
// tu tienda" viniera con los colores de esa misma tienda.
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly isConfigured: boolean;
  private readonly from: string;
  private _resend: Resend | undefined;
  // Cachea cada plantilla compilada: se lee y compila una sola vez, no en
  // cada envío.
  private readonly templates = new Map<string, HandlebarsTemplateDelegate>();

  // Branding de Orbita como plataforma — se usa cuando no hay businessId, o
  // cuando el negocio todavía no cargó nada en Apariencia (fallback), o para
  // los avisos de plataforma (ver PLATFORM_BRANDED_TEMPLATES).
  private readonly DEFAULT_BRANDING: Branding = {
    storeName: 'Órbita',
    logoUrl: null,
    colorPrimary: '#2563eb',
    // Celeste tenue real de orbita.site (antes #f1f5f9, un gris plano sin
    // relación con la marca) — Fase de rediseño visual, referencia Headspace
    // (pedido de Ale, 16/08).
    colorBackground: '#eef4ff',
    instagram: null,
    facebook: null,
    tiktok: null,
    contactEmail: null,
  };

  // Plantillas que hablan de la relación negocio→Orbita (no negocio→cliente):
  // siempre con el branding de Orbita, nunca con el del propio negocio.
  private readonly PLATFORM_BRANDED_TEMPLATES = new Set([
    'subscription-payment-failed',
    'subscription-suspended',
    // Ciclo de vida de suscripciones (RBT, 2026-09) — todos hablan de la
    // relación negocio→Órbita, mismo criterio que las dos de arriba.
    'subscription-ending-soon',
    'subscription-period-ended',
    'subscription-grace-reminder',
    'subscription-reactivated',
    'subscription-frozen-price-ended',
    'business-cancellation-confirmed',
    'business-deletion-warning',
    'business-deleted',
    'business-cancellation-undone',
    // Dominio comprado por vencer: lo avisa Órbita, que es quien lo gestiona.
    'domain-expiring-soon',
    // La cuenta se la conectó a Órbita, no a su negocio.
    'google-ads-conectado',
    'platform-admin-login-code',
    // Contraseña temporal de un admin de plataforma (la genera el superadmin desde Admins).
    'platform-admin-temp-password',
    // Aviso a los admins de plataforma: Orbi pasó a mantenimiento.
    'orbi-mantenimiento',
    // Lo manda Orbita, no el negocio: va con el branding de plataforma.
    'platform-discount-offer',
    // Formulario de Soporte (Configuración → Soporte) — lo manda un negocio
    // HACIA Órbita, no tiene sentido que vaya con el branding de ESE
    // negocio (nadie del negocio lo va a leer, lo lee el equipo de Órbita).
    'support-request',
    'public-support-request',
    // Comentarios de un negocio piloto: los lee el equipo de Órbita.
    'pilot-comments',
    // La respuesta va al revés (Órbita → negocio), pero la firma Órbita como
    // plataforma, no la tienda: el que la recibe es el dueño de esa tienda.
    'support-reply',
  ]);

  // Envuelve el contenido de un ícono (paths/circles) en el <svg> común a
  // todos — mismo look "línea" que ya usa el resto del panel (lucide-react):
  // trazo fino, sin relleno, puntas y uniones redondeadas. `stroke="currentColor"`
  // en vez de un color fijo: quien lo use en HTML fija el color real con la
  // propiedad CSS `color` en un elemento contenedor (ver `color:{{colorPrimary}}`
  // en la insignia de email-layout.hbs) — así cada negocio ve el ícono en SU
  // propio color de marca sin que este archivo tenga que saber de colores.
  private svgIcon(inner: string): string {
    return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block; margin:0 auto;">${inner}</svg>`;
  }

  // Ícono chico que va en la insignia circular del header de cada mail —
  // puramente decorativo, uno por tipo de plantilla para que cada email se
  // distinga de un vistazo (Fase 3, rediseño "cálido" — pedido de Ale,
  // 31/07). Empezó siendo emoji; a pedido de Ale (31/07, "no parezca IA,
  // quiero algo profesional") se pasó a íconos de línea SVG en el color de
  // marca, estilo lucide — igual que el resto del panel. Ojo, trade-off real
  // conocido y aceptado por Ale: Outlook de escritorio (no Outlook.com) tiene
  // soporte pobre de SVG en emails — ahí puede no verse el ícono (queda el
  // círculo blanco vacío, no roto). En Gmail/Apple Mail/Outlook nuevo se ve
  // perfecto.
  //
  // No todos los envíos tienen uno: si el tipo no está en el mapa (hoy es el
  // caso del email masivo/individual custom, que no tiene un "tipo" — es
  // texto libre) no se fuerza ningún ícono de relleno; el layout directamente
  // no muestra la insignia (ver `icon` en `envolverEnLayout` y el
  // `{{#if icon}}` de `email-layout.hbs`).
  private readonly TEMPLATE_ICON: Record<string, string> = {
    // Sparkles — bienvenida.
    welcome: this.svgIcon(
      '<path d="M12 3l1.6 4.8L18 9l-4.4 1.2L12 15l-1.6-4.8L6 9l4.4-1.2L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/><path d="M5 15l.6 1.6L7 17l-1.4.4L5 19l-.6-1.6L3 17l1.4-.4L5 15z"/>',
    ),
    // Key — resetear/recordar acceso.
    'reset-password': this.svgIcon(
      '<circle cx="7.5" cy="15.5" r="5.5"/><path d="M11.5 11.5 21 2"/><path d="M15.5 7.5 18 10"/><path d="M18.5 4.5 21 7"/>',
    ),
    // ShieldCheck — segundo factor del login de platform admin.
    'platform-admin-login-code': this.svgIcon(
      '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    ),
    // AlertTriangle — Orbi pasó a mantenimiento (aviso a admins).
    'orbi-mantenimiento': this.svgIcon(
      '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    ),
    // Lock — la contraseña ya se cambió (seguridad).
    'password-changed': this.svgIcon(
      '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    ),
    // Users — te sumaron al equipo.
    'member-invitation': this.svgIcon(
      '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    ),
    // Key — mismo ícono que reset-password: mismo lenguaje "acceso".
    'member-access-reminder': this.svgIcon(
      '<circle cx="7.5" cy="15.5" r="5.5"/><path d="M11.5 11.5 21 2"/><path d="M15.5 7.5 18 10"/><path d="M18.5 4.5 21 7"/>',
    ),
    // Mail — recordatorio de verificación de correo.
    'member-email-verification-reminder': this.svgIcon(
      '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    ),
    // Misma llave: el reset pedido por el admin es el mismo lenguaje "acceso".
    'member-password-reset': this.svgIcon(
      '<circle cx="7.5" cy="15.5" r="5.5"/><path d="M11.5 11.5 21 2"/><path d="M15.5 7.5 18 10"/><path d="M18.5 4.5 21 7"/>',
    ),
    // CircleCheck — pedido confirmado.
    'order-confirmation': this.svgIcon('<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/>'),
    // ClipboardList — pedido recibido (cargado desde el panel, todavía pendiente).
    'order-received': this.svgIcon(
      '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
    ),
    // ClipboardList — mismo ícono que el "Recibimos tu pedido" del comprador: el
    // aviso al equipo es el mismo mail visto del otro lado.
    'new-order-team': this.svgIcon(
      '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
    ),
    // Package — pedido despachado.
    'order-shipped': this.svgIcon(
      '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.73Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    ),
    // MapPin — listo para retirar en el local.
    'order-ready-pickup': this.svgIcon(
      '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    ),
    // PackageCheck — entregado.
    'order-delivered': this.svgIcon(
      '<path d="M16.5 9.4 7.5 4.2"/><path d="M21 8v8a2 2 0 0 1-1 1.73l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 16V8a2 2 0 0 1 1-1.73l7-4a2 2 0 0 1 2 0l7 4A2 2 0 0 1 21 8z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/><path d="m17 13.5 1.8 1.8L22.5 12"/>',
    ),
    // HeartHandshake — gracias por confiar en la tienda.
    'thanks-for-purchase': this.svgIcon(
      '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/><path d="M12 5 9 8a2.2 2.2 0 0 0 0 3 2.1 2.1 0 0 0 3 .1l2-1.9a2.8 2.8 0 0 1 3.8 0L20.8 12"/>',
    ),
    // Star — pedido de reseña.
    'review-request': this.svgIcon(
      '<path d="M11.53 2.42a.5.5 0 0 1 .94 0l2.62 6.15a.5.5 0 0 0 .42.3l6.6.55a.5.5 0 0 1 .28.88l-5.02 4.36a.5.5 0 0 0-.16.5l1.53 6.48a.5.5 0 0 1-.74.55l-5.64-3.46a.5.5 0 0 0-.52 0l-5.64 3.46a.5.5 0 0 1-.74-.55l1.53-6.48a.5.5 0 0 0-.16-.5L1.86 10.3a.5.5 0 0 1 .28-.88l6.6-.55a.5.5 0 0 0 .42-.3Z"/>',
    ),
    // Undo2 — devolución aprobada.
    'return-approved': this.svgIcon('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5A5.5 5.5 0 0 1 20 14.5v0A5.5 5.5 0 0 1 14.5 20H11"/>'),
    // TriangleAlert — no se pudo cobrar la suscripción (urgente).
    'subscription-payment-failed': this.svgIcon('<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
    // Pause — tienda suspendida.
    'subscription-suspended': this.svgIcon('<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>'),
    // CalendarClock — aviso previo a que termine bienvenida/cortesía.
    'subscription-ending-soon': this.svgIcon(
      '<path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><circle cx="18" cy="18" r="4"/><path d="M18 16.5V18l1 1"/>',
    ),
    // Globe — dominio comprado por vencer.
    'domain-expiring-soon': this.svgIcon(
      '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    ),
    // Hourglass — terminó el período, arrancó la gracia.
    'subscription-period-ended': this.svgIcon(
      '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
    ),
    // BellRing — recordatorio a mitad de la gracia (mismo ícono que
    // reset-password sería confuso; usamos una campana).
    'subscription-grace-reminder': this.svgIcon(
      '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    ),
    // CircleCheck — se resolvió el pago, tienda activa de nuevo (mismo look
    // que order-confirmation: "todo bien").
    'subscription-reactivated': this.svgIcon('<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/>'),
    // Tag — terminó el precio congelado de una campaña, pasa al de lista.
    'subscription-frozen-price-ended': this.svgIcon('<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5"/>'),
    // Archive — baja voluntaria, datos guardados.
    'business-cancellation-confirmed': this.svgIcon(
      '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/>',
    ),
    // TriangleAlert — mismo look urgente que payment-failed: quedan 7 días.
    'business-deletion-warning': this.svgIcon('<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
    // Trash2 — borrado definitivo.
    'business-deleted': this.svgIcon(
      '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    ),
    // PartyPopper — volvió de la cancelación.
    'business-cancellation-undone': this.svgIcon(
      '<path d="M5.8 11.3 2 22l10.7-3.79"/><path d="M4 3h.01"/><path d="M22 8h.01"/><path d="M15 2h.01"/><path d="M22 20h.01"/><path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10"/><path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17"/><path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.91 9 5.52 9 6.23V7"/>',
    ),
    // Gift — premio de un juego (paquete Avanzado).
    'game-prize': this.svgIcon(
      '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8"/><path d="M16.5 8a2.5 2.5 0 0 0 0-5C13 3 12 8 12 8"/>',
    ),
    // LifeBuoy — formulario de Soporte (panel y landing).
    'public-support-request': this.svgIcon(
      '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m4.93 19.07 4.24-4.24"/>',
    ),
    'support-request': this.svgIcon(
      '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m4.93 19.07 4.24-4.24"/>',
    ),
    // MessageCircle — comentarios de un negocio piloto.
    'pilot-comments': this.svgIcon(
      '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    ),
    // MessageCircle — Órbita respondió una consulta de soporte.
    'support-reply': this.svgIcon(
      '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    ),
  };

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    @Optional() private readonly usageMetering?: UsageMeteringService,
  ) {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    this.isConfigured = !!apiKey;
    // En producción, sin API key el servicio "simula" envíos y todo figura
    // como enviado sin que salga un solo mail — mejor negarse a arrancar y
    // que el deploy avise, antes que un éxito silencioso.
    if (!apiKey && process.env.NODE_ENV === 'production') {
      throw new Error('RESEND_API_KEY no está configurada: en producción los emails son obligatorios (configurala en el host o quitá NODE_ENV=production).');
    }
    this.from = this.config.get<string>('MAIL_FROM') ?? '"Órbita" <no-reply@orbita-corp.com>';
    if (apiKey) this._resend = new Resend(apiKey);
    // Para armar el texto de un botón con la palabra que toca: label=(concat "Ver mi " sitio).
    Handlebars.registerHelper('concat', (...partes: unknown[]) => partes.slice(0, -1).join(''));
    Handlebars.registerPartial('cta-button', CTA_BUTTON_PARTIAL);
    Handlebars.registerPartial('order-items-table', ORDER_ITEMS_TABLE_PARTIAL);
    Handlebars.registerPartial('orbita-isotipo', ORBITA_ISOTIPO_PARTIAL);
    Handlebars.registerPartial('icon-instagram', ICON_INSTAGRAM_PARTIAL);
    Handlebars.registerPartial('icon-facebook', ICON_FACEBOOK_PARTIAL);
    Handlebars.registerPartial('icon-tiktok', ICON_TIKTOK_PARTIAL);
  }

  private get resend(): Resend {
    // this.isConfigured ya garantiza que _resend existe en los call sites que
    // lo usan (sendOrLog/sendCustomEmail cortan antes si no está configurado).
    return this._resend!;
  }

  private compile(templateName: string): HandlebarsTemplateDelegate {
    const cached = this.templates.get(templateName);
    if (cached) return cached;
    const path = join(__dirname, 'templates', `${templateName}.hbs`);
    const source = readFileSync(path, 'utf8');
    const compiled = Handlebars.compile(source, { strict: true });
    this.templates.set(templateName, compiled);
    return compiled;
  }

  // Oscurece un color hex para el segundo color del degradé del header
  // (Fase 3, rediseño "cálido"). El color siempre sale de un <input
  // type="color"> de Apariencia, así que en la práctica siempre matchea el
  // regex — pero si algún día no matchea, devuelve el color sin oscurecer
  // en vez de romper el envío.
  private darken(hex: string, factor = 0.72): string {
    const m = /^#?([0-9a-fA-F]{6})$/.exec(hex);
    if (!m) return hex;
    const num = parseInt(m[1], 16);
    const r = Math.round(((num >> 16) & 0xff) * factor);
    const g = Math.round(((num >> 8) & 0xff) * factor);
    const b = Math.round((num & 0xff) * factor);
    return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  }

  // Misma idea, pero para un rgba() semitransparente — la sombra del botón
  // y el fondo tenue de las "tarjetas" de cada plantilla, siempre en el
  // tono de marca del negocio (o de Orbita, en los avisos de plataforma).
  private toRgba(hex: string, alpha: number): string {
    const m = /^#?([0-9a-fA-F]{6})$/.exec(hex);
    if (!m) return `rgba(37,99,235,${alpha})`;
    const num = parseInt(m[1], 16);
    const r = (num >> 16) & 0xff;
    const g = (num >> 8) & 0xff;
    const b = num & 0xff;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // Busca el logo/colores/nombre que el negocio cargó en Apariencia
  // (StorefrontConfig). Si no hay businessId, si el negocio no cargó nada
  // todavía, o si algo falla en la consulta, cae en el branding default de
  // Orbita — un mail nunca se bloquea ni se rompe por esto.
  private async obtenerBranding(businessId?: string): Promise<Branding> {
    if (!businessId) return this.DEFAULT_BRANDING;
    try {
      const [config, negocioConfig] = await Promise.all([
        this.prisma.storefrontConfig.findUnique({
          where: { businessId },
          select: { storeName: true, logoUrl: true, colorPrimary: true, colorBackground: true },
        }),
        // Redes sociales del negocio (footer) — tabla aparte (BusinessConfig,
        // no StorefrontConfig). Si falla o no existe, el footer simplemente
        // no muestra íconos: no vale la pena bloquear/reintentar por esto.
        this.prisma.businessConfig.findUnique({
          where: { businessId },
          select: { instagram: true, facebook: true, tiktok: true, email: true },
        }),
      ]);
      let storeName = config?.storeName ?? null;
      if (!storeName) {
        const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true } });
        storeName = business?.name ?? null;
      }
      return {
        storeName: storeName ?? this.DEFAULT_BRANDING.storeName,
        logoUrl: config?.logoUrl ?? null,
        colorPrimary: config?.colorPrimary ?? this.DEFAULT_BRANDING.colorPrimary,
        colorBackground: config?.colorBackground ?? this.DEFAULT_BRANDING.colorBackground,
        instagram: linkDeRed(negocioConfig?.instagram),
        facebook: linkDeRed(negocioConfig?.facebook),
        tiktok: linkDeRed(negocioConfig?.tiktok),
        contactEmail: negocioConfig?.email ?? null,
      };
    } catch (e) {
      this.logger.warn(`No se pudo resolver el branding del negocio ${businessId} para el email, uso el de Orbita: ${e}`);
      return this.DEFAULT_BRANDING;
    }
  }

  // Envuelve el HTML de una plantilla (o el texto libre del email masivo) en
  // el layout de marca compartido. `icon` puede venir vacío ('') cuando el
  // envío no tiene un tipo con ícono propio (el masivo/custom) — en ese caso
  // el layout no muestra la insignia circular, y acá le damos un poco más de
  // aire arriba del contenido para que no se sienta apretado contra el
  // header sin esa insignia de por medio.
  private envolverEnLayout(contentHtml: string, branding: Branding, isPlatform: boolean, icon: string, isDirect = false, sinPedidos = false): string {
    return this.compile('email-layout')({
      isDirect,
      sinPedidos,
      ...branding,
      colorPrimaryDark: this.darken(branding.colorPrimary),
      // Fondo de la insignia circular del ícono — más saturado que el tint
      // de las "tarjetas" de datos (0.08) porque acá es el único color en
      // una superficie chica, necesita leerse como color de marca a simple
      // vista (referencia Headspace: insignia grande con fondo de color).
      colorPrimaryTint: this.toRgba(branding.colorPrimary, 0.14),
      isPlatform,
      hasSocial: !!(branding.instagram || branding.facebook || branding.tiktok),
      icon,
      contentTopPad: icon ? 16 : 30,
      contentHtml,
    });
  }

  // Deja constancia del envío en email_logs. Nunca tira: un fallo acá no
  // puede voltear un mail que ya salió (ni el flujo que lo disparó).
  private async registrar(
    to: string,
    subject: string,
    template: string | null,
    status: EmailSendStatus,
    meta?: MailMeta,
    error?: string,
  ) {
    try {
      await this.prisma.emailLog.create({
        data: {
          businessId: meta?.businessId ?? null,
          customerId: meta?.customerId ?? null,
          memberId: meta?.memberId ?? null,
          to,
          subject,
          template,
          status,
          error: error ?? null,
        },
      });
    } catch (e) {
      this.logger.warn(`No se pudo registrar el envío a ${to} en email_logs: ${e}`);
    }
  }

  // Devuelve si el envío salió (true) o el proveedor lo rechazó (false). En
  // local sin API key cuenta como enviado (simulado). Relanza solo ante fallo
  // de transporte / armado del HTML. Antes era void: un rechazo de Resend
  // quedaba solo en email_logs y el caller lo daba por enviado — por eso el
  // comprobante (receipt) decía "enviado" aunque en fase de prueba no salía.
  // (Fase 4 — Ale, auditoría) Reintenta el envío ante fallos TRANSITORIOS de
  // transporte (Resend caído, timeout, red) con backoff exponencial. NO
  // reintenta los rechazos que Resend devuelve en `error` (destinatario
  // inválido, dominio sin verificar, modo prueba): esos son permanentes y
  // reintentarlos solo gasta tiempo. Devuelve el mismo shape { error } que la
  // llamada original para que sendOrLog lo maneje igual.
  private async enviarConReintento(
    payload: { from: string; to: string | string[]; subject: string; html: string; replyTo?: string },
  ): Promise<{ error: { message: string } | null }> {
    const MAX_INTENTOS = 3;
    let ultimoError: unknown;
    for (let intento = 1; intento <= MAX_INTENTOS; intento++) {
      try {
        const { error } = await this.resend.emails.send(payload);
        // Rechazo del proveedor (permanente): no se reintenta.
        return { error: error ? { message: error.message } : null };
      } catch (e) {
        // Excepción de transporte (transitoria): se reintenta con backoff.
        ultimoError = e;
        if (intento < MAX_INTENTOS) {
          const espera = 300 * 2 ** (intento - 1); // 300ms, 600ms
          this.logger.warn(`Reintento ${intento}/${MAX_INTENTOS - 1} del envío a ${payload.to} tras fallo de transporte: ${e}`);
          await new Promise((r) => setTimeout(r, espera));
        }
      }
    }
    // Agotados los reintentos, se relanza para que el catch de sendOrLog lo
    // registre como FAILED (y el caller decida si corta el flujo).
    throw ultimoError;
  }

  // Un destinatario que no es una sola casilla no sale (ni simulado): queda
  // FAILED en email_logs y el que llamó recibe false, igual que un rechazo
  // del proveedor.
  private async rechazarDestinatario(to: string, subject: string, template: string | null, meta?: MailMeta): Promise<false> {
    this.logger.warn(`Envío descartado: "${to.slice(0, 80)}" no es un destinatario único válido (${template ?? 'custom'})`);
    await this.registrar(to.slice(0, 254), subject, template, EmailSendStatus.FAILED, meta, 'Destinatario inválido');
    return false;
  }

  // Qué muestra el log del modo STUB (sin RESEND_API_KEY). En desarrollo, todo
  // el contexto: es la forma de ver un código de acceso sin mandar el mail. En
  // producción, solo las claves: si el secreto de Resend faltara, los códigos
  // de acceso y de recuperación terminaban en los logs de Cloud Run
  // (auditoría interna 10/09, ítem trans.logging).
  static datosDelStub(context: Record<string, unknown>, env: NodeJS.ProcessEnv = process.env): string {
    return env.NODE_ENV === 'production' ? `claves: ${Object.keys(context).join(', ')}` : JSON.stringify(context);
  }

  // La demo pública (Business.isDemo, demo.orbita.site) no manda ningún mail:
  // ni avisos al dueño, ni resúmenes, ni nada a sus clientes sembrados. Se
  // corta acá, en el envío, en vez de en cada llamador. Tampoco sale nada a
  // un dominio .invalid (RFC 2606): son las cuentas inventadas de la demo.
  // Se responde "enviado" para que ningún flujo lo trate como un error.
  private readonly negocioCache = new Map<string, NegocioDelEnvio & { hasta: number }>();

  private async esDeLaDemo(to: string, meta?: MailMeta): Promise<boolean> {
    if (/\.invalid$/i.test(to.trim())) return true;
    return (await this.negocioDelEnvio(meta)).esDemo;
  }

  // Lo que hay que saber del negocio para mandarle un mail: si es la demo y si es de Traslados o del punto de venta (cambian las palabras).
  // Una sola consulta por negocio cada 5 minutos. Ante un error, como una tienda común: un mail nunca se frena por esto.
  private async negocioDelEnvio(meta?: MailMeta): Promise<NegocioDelEnvio> {
    const businessId = meta?.businessId;
    if (!businessId) return SIN_NEGOCIO;
    const ahora = Date.now();
    const cacheado = this.negocioCache.get(businessId);
    if (cacheado && cacheado.hasta > ahora) return cacheado;
    const negocio = await this.prisma.business
      .findUnique({ where: { id: businessId }, select: { isDemo: true, industry: true, posConfig: { select: { businessId: true } } } })
      .catch(() => null);
    const datos = { esDemo: negocio?.isDemo ?? false, esTraslados: negocio?.industry === RUBRO_TRASLADOS, esPos: negocio?.industry === 'pos' || !!negocio?.posConfig };
    this.negocioCache.set(businessId, { ...datos, hasta: ahora + 5 * 60 * 1000 });
    return datos;
  }

  private async sendOrLog(
    to: string,
    asunto: string | ((sitio: Sitio) => string),
    template: string,
    context: Record<string, any>,
    meta?: MailMeta,
    // Pisa el Reply-To normal (contacto del negocio, o ninguno en avisos de
    // plataforma) — hoy solo lo usa sendSupportRequest(): quien recibe el
    // formulario de soporte (soporte@orbita.site) tiene que poder
    // responderle DIRECTO a quien escribió, sin copiar/pegar su email a mano.
    replyToOverride?: string,
  ): Promise<boolean> {
    const asuntoPara = (sitio: Sitio) => limpiarAsunto(typeof asunto === 'function' ? asunto(sitio) : asunto);
    if (!esDestinatarioUnico(to)) return this.rechazarDestinatario(to, asuntoPara('tienda'), template, meta);
    if (await this.esDeLaDemo(to, meta)) return true;
    const negocio = await this.negocioDelEnvio(meta);
    const sitio = sitioDe(negocio);
    const subject = asuntoPara(sitio);
    if (!this.isConfigured) {
      this.logger.log(`[MAIL STUB] To: ${to} | Subject: ${subject} | Template: ${template} | Data: ${MailService.datosDelStub(context)}`);
      await this.registrar(to, subject, template, EmailSendStatus.SIMULATED, meta);
      return true;
    }
    try {
      // Armar el HTML (branding + compilar la plantilla + envolver en el
      // layout) va DENTRO del try — antes estaba afuera y un fallo acá (por
      // ejemplo, un .hbs recién agregado que todavía no se copió a dist/
      // porque el server no se reinició) se escapaba sin pasar por el catch:
      // no quedaba registrado en email_logs y, si quien lo llamaba lo
      // atajaba en silencio (como el envío masivo), el resultado terminaba
      // siendo un misterioso "0 enviados" sin ningún rastro del error real.
      const isPlatform = this.PLATFORM_BRANDED_TEMPLATES.has(template);
      const branding = isPlatform ? this.DEFAULT_BRANDING : await this.obtenerBranding(meta?.businessId);
      // colorPrimaryDark/Glow/Tint son derivados del color de marca — cada
      // plantilla los puede usar para su botón (cta-button) o su "tarjeta"
      // de datos destacados (ver .hbs de cada una), sin tener que calcular
      // nada de color a mano.
      const contentHtml = this.compile(template)({
        ...context,
        sitio,
        esTraslados: negocio.esTraslados,
        esPos: negocio.esPos,
        colorPrimary: branding.colorPrimary,
        colorPrimaryDark: this.darken(branding.colorPrimary),
        colorPrimaryGlow: this.toRgba(branding.colorPrimary, 0.35),
        colorPrimaryTint: this.toRgba(branding.colorPrimary, 0.08),
      });
      const icon = this.TEMPLATE_ICON[template] ?? '';
      const html = this.envolverEnLayout(contentHtml, branding, isPlatform, icon, false, sinPedidos(negocio));
      // Reply-To al contacto del negocio: si el cliente responde el mail, le
      // responde al dueño de la tienda, no a la casilla no-reply de Órbita.
      const { error } = await this.enviarConReintento({
        from: this.from, to, subject, html,
        ...(replyToOverride ? { replyTo: replyToOverride } : !isPlatform && branding.contactEmail ? { replyTo: branding.contactEmail } : {}),
      });
      if (error) {
        this.logger.error(`Resend rechazó el envío a ${to} (${template}): ${error.message}`);
        await this.registrar(to, subject, template, EmailSendStatus.FAILED, meta, error.message);
        return false;
      }
      await this.registrar(to, subject, template, EmailSendStatus.SENT, meta);
      this.usageMetering?.track({
        providerSlug: 'resend',
        businessId: meta?.businessId,
        category: 'email_sent',
        quantity: 1,
        unit: 'emails',
      });
      return true;
    } catch (e) {
      // Cubre errores de red/transporte (Resend caído, timeout) Y errores al
      // armar el HTML — antes solo cubría el primer caso.
      this.logger.error(`No se pudo armar/enviar el email a ${to} (${template}): ${e}`);
      await this.registrar(to, subject, template, EmailSendStatus.FAILED, meta, String(e));
      throw e;
    }
  }

  // ── Custom (free-form, used by POST /customers/email) ─

  // Devuelve si el envío salió (o quedó simulado en local). Antes era void y
  // un rechazo de Resend quedaba solo en email_logs: el que llamaba lo contaba
  // como enviado igual, y el panel te decía "enviado" aunque no salió nada.
  async sendCustomEmail(to: string, subject: string, htmlBody: string, meta?: MailMeta): Promise<boolean> {
    subject = limpiarAsunto(subject);
    if (!esDestinatarioUnico(to)) return this.rechazarDestinatario(to, subject, null, meta);
    if (await this.esDeLaDemo(to, meta)) return true;
    if (!this.isConfigured) {
      this.logger.log(`[MAIL STUB] To: ${to} | Subject: ${subject} | Body: ${htmlBody.substring(0, 200)}`);
      await this.registrar(to, subject, null, EmailSendStatus.SIMULATED, meta);
      return true;
    }
    try {
      // Mismo motivo que en sendOrLog: armar el branding/HTML va adentro del
      // try para que un fallo acá quede registrado como FAILED en vez de
      // escaparse sin dejar rastro.
      const branding = await this.obtenerBranding(meta?.businessId);
      // El mail escrito a mano desde el panel también sale VESTIDO: el asunto
      // como título adentro de la tarjeta (como hace Stripe) y el texto con la
      // tipografía del sistema — antes era una línea pelada y se veía seco.
      const contentHtml =
        // El asunto lo escribe el dueño (con variables del cliente): escapado
        // acá, que es donde entra al HTML (auditoría interna 10/09).
        `<h2 style="margin:0; font-size:20px; font-weight:700; color:#1a1f36; line-height:1.35; letter-spacing:-0.01em;">${escaparHtml(subject)}</h2>` +
        `<div style="margin-top:12px; color:#4f566b; font-size:13.5px; line-height:1.7;">${htmlBody}</div>`;
      const html = this.envolverEnLayout(contentHtml, branding, false, '', false, sinPedidos(await this.negocioDelEnvio(meta)));
      const { error } = await this.resend.emails.send({
        from: this.from, to, subject, html,
        ...(branding.contactEmail ? { replyTo: branding.contactEmail } : {}),
      });
      if (error) {
        this.logger.error(`Resend rechazó el envío custom a ${to}: ${error.message}`);
        await this.registrar(to, subject, null, EmailSendStatus.FAILED, meta, error.message);
        return false;
      }
      await this.registrar(to, subject, null, EmailSendStatus.SENT, meta);
      this.usageMetering?.track({
        providerSlug: 'resend',
        businessId: meta?.businessId,
        category: 'email_sent',
        quantity: 1,
        unit: 'emails',
      });
      return true;
    } catch (e) {
      this.logger.error(`No se pudo armar/enviar el email custom a ${to}: ${e}`);
      await this.registrar(to, subject, null, EmailSendStatus.FAILED, meta, String(e));
      throw e;
    }
  }

  // ── Auth ──────────────────────────────────────────────

  async sendWelcome(to: string, data: { storeName: string; profileUrl?: string }, meta?: MailMeta) {
    await this.sendOrLog(to, `Bienvenido a ${data.storeName}`, 'welcome', data, meta);
  }

  // Distinto de sendWelcome: ese es para un CLIENTE creando cuenta en una
  // tienda ajena. Este es para el DUEÑO al terminar el onboarding — no
  // existía ningún aviso en ese momento (hallazgo de la auditoría de mails).
  async sendBusinessWelcome(
    to: string,
    data: { ownerName: string; businessName: string; subdomain: string; panelUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `¡Bienvenido a Órbita, ${data.ownerName}!`, 'business-welcome', data, meta);
  }

  // Al invitado que compró sin cuenta — se manda UNA vez, apenas se crea el
  // pedido (ver orders.service.ts), gateado por el toggle
  // invitacion_cuenta_invitado (a diferencia del resto de sendOrLog, este NO
  // pasa por dispatch()/NotificationsService: el destinatario es el cliente,
  // no el equipo del negocio — hallazgo de la auditoría de mails, 25/09).
  async sendGuestAccountInvite(
    to: string,
    data: { storeName: string; orderNumber: number; registerUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `Guardá tu pedido #${data.orderNumber} creando una cuenta`, 'guest-account-invite', data, meta);
  }

  // Alerta de seguridad (dispositivo/IP nunca visto antes para ese member,
  // ver auth.service.ts) — sin toggle a propósito, mismo criterio que
  // sendPasswordChanged: no debería poder apagarse desde un dispositivo que
  // capaz es justo el que está atacando la cuenta.
  async sendSuspiciousLogin(to: string, data: { memberName: string; storeName: string; when: string; ip: string | null }, meta?: MailMeta) {
    await this.sendOrLog(to, 'Nuevo inicio de sesión en tu cuenta', 'suspicious-login', data, meta);
  }

  // `storeName` solo viaja cuando el mismo email tiene cuenta en varios negocios:
  // cada mail dice de cuál es el código.
  // `enRegistro`: el código se pidió al registrarse con un email que ya está en la tienda, no por olvidar la contraseña.
  async sendPasswordReset(to: string, data: { code: string; expiresIn: string; storeName?: string; enRegistro?: boolean }, meta?: MailMeta) {
    await this.sendOrLog(to, data.enRegistro ? 'Confirmá tu email' : 'Recuperá tu contraseña', 'reset-password', data, meta);
  }

  // Aviso de seguridad: la contraseña ya se cambió (post reset o cambio
  // manual). No lleva links de acción — es solo para que el dueño real de la
  // cuenta se entere si no fue él.
  async sendPasswordChanged(to: string, data: { storeName: string }, meta?: MailMeta) {
    await this.sendOrLog(to, 'Tu contraseña fue actualizada', 'password-changed', data, meta);
  }

  // ── Members ───────────────────────────────────────────

  // Código de 6 dígitos para confirmar el email desde "Mi perfil" del panel
  // (hallazgo `alta-sin-verificar-email`). No lleva link de acción a
  // propósito: el member ya está adentro del panel, y un link es una
  // superficie de phishing que acá no hace falta.
  async sendMemberEmailVerification(
    to: string,
    data: { code: string; nombre: string; storeName: string; expiresIn: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, 'Confirmá tu email', 'member-email-verification', data, meta);
  }

  async sendMemberEmailVerificationReminder(
    to: string,
    data: { nombre: string; storeName: string; email: string; diasRestantes: number | string | null; perfilUrl: string },
    meta?: MailMeta,
  ) {
    const formattedDias = typeof data.diasRestantes === 'number'
      ? `${data.diasRestantes} ${data.diasRestantes === 1 ? 'día' : 'días'}`
      : data.diasRestantes;
    await this.sendOrLog(to, 'Recordatorio: confirmá tu email en Órbita', 'member-email-verification-reminder', { ...data, diasRestantes: formattedDias }, meta);
  }

  async sendMemberInvitation(
    to: string,
    data: {
      storeName: string;
      roleName: string;
      panelUrl: string;
      tempPassword: string;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    const { esPos } = await this.negocioDelEnvio(meta);
    return this.sendOrLog(to, `Te invitaron a ${esPos ? 'trabajar en' : 'gestionar'} ${data.storeName}`, 'member-invitation', data, meta);
  }

  // El admin le reseteó la contraseña a un miembro: link a la pantalla de
  // restablecer (crea la definitiva ahí, como en la invitación) + la temporal
  // como plan B para entrar por el login. El link vale 1 hora, un solo uso;
  // la temporal vence a las `tempPasswordHoras` (TEMP_PASSWORD_HORAS, hallazgo
  // contrasena-temporal-reseteo).
  async sendMemberPasswordReset(
    to: string,
    data: {
      storeName: string;
      resetUrl: string;
      tempPassword: string;
      tempPasswordHoras: number;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    return this.sendOrLog(to, `Restablecé tu contraseña de ${data.storeName}`, 'member-password-reset', data, meta);
  }

  // ── Punto de venta (src/pos/pos-avisos.service.ts y members.service.ts) ──

  /** Lo que hay para mirar hoy, a cada persona lo suyo. */
  async sendPosManana(
    to: string,
    { asunto, ...data }: {
      asunto: string;
      negocio: string;
      partes: { titulo: string; filas: { nombre: string; dato: string }[]; mas: number; boton: string; url: string }[];
      cuentaUrl: string;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    return this.sendOrLog(to, asunto, 'pos-manana', data, meta);
  }

  async sendPosCierreConDiferencia(
    to: string,
    data: {
      negocio: string; falta: boolean; monto: string; caja: string; cerro: string | null; cuando: string;
      esperado: string; contado: string; nota: string | null; url: string; cuentaUrl: string;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    return this.sendOrLog(to, `${data.negocio}: ${data.falta ? 'faltan' : 'sobran'} ${data.monto} en la caja`, 'pos-cierre-diferencia', data, meta);
  }

  async sendMemberRoleChanged(
    to: string,
    data: { nombre: string; storeName: string; roleName: string; queHace: string | null; panelUrl: string },
    meta?: MailMeta,
  ): Promise<boolean> {
    return this.sendOrLog(to, `Cambió lo que podés hacer en ${data.storeName}`, 'pos-cambio-de-rol', data, meta);
  }

  async sendMemberRemoved(to: string, data: { nombre: string; storeName: string }, meta?: MailMeta): Promise<boolean> {
    return this.sendOrLog(to, `Ya no tenés acceso a ${data.storeName}`, 'pos-fuera-del-equipo', data, meta);
  }

  // Recordatorio de acceso para un miembro que ya existe: adónde entrar y,
  // si el admin le generó una contraseña temporal nueva, cuál es.
  async sendMemberAccessReminder(
    to: string,
    data: {
      storeName: string;
      panelUrl: string;
      tempPassword?: string;
    },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `Tu acceso al panel de ${data.storeName}`, 'member-access-reminder', data, meta);
  }

  // ── Orders ────────────────────────────────────────────

  async sendOrderConfirmation(
    to: string,
    data: {
      storeName: string;
      orderNumber: number;
      // El template los imprime tal cual: llegan ya formateados ("$12.500").
      total: string;
      items: Array<{ name: string; quantity: number; price: string }>;
      subtotal?: string;
      discounts?: Array<{ label: string; amount: string }>;
      shipping?: string;
      // "Ver mi pedido" — undefined para un comprador invitado (sin cuenta):
      // esa página exige sesión de cliente, y un invitado no tiene con qué
      // loguearse ahí. Quien llama decide (ver orders.service.ts) según si
      // el pedido tiene customerId.
      orderUrl?: string;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    return this.sendOrLog(to, `Pedido #${data.orderNumber} confirmado`, 'order-confirmation', data, meta);
  }

  // "Recibimos tu pedido": el negocio lo cargó desde el panel como pedido
  // online (nace pendiente), o es un checkout real del storefront. Lleva el
  // detalle igual que la confirmación, pero no dice "confirmado": eso llega
  // cuando el pedido avance.
  async sendOrderReceived(
    to: string,
    data: {
      storeName: string;
      orderNumber: number;
      total: string;
      items: Array<{ name: string; quantity: number; price: string }>;
      subtotal?: string;
      discounts?: Array<{ label: string; amount: string }>;
      shipping?: string;
      orderUrl?: string;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    return this.sendOrLog(to, `Recibimos tu pedido #${data.orderNumber}`, 'order-received', data, meta);
  }

  // Aviso al EQUIPO del negocio de que entró un pedido (lo dispara
  // NotificationsService.onNuevoPedido). Mismo diseño que "Recibimos tu pedido"
  // del comprador — misma tabla con el precio por unidad y el mismo botón —,
  // con el texto pensado para quien atiende la tienda.
  async sendNewOrderToTeam(
    to: string,
    data: {
      storeName: string;
      customerName: string;
      orderNumber: number;
      total: string;
      items: Array<{ name: string; quantity: number; price: string }>;
      subtotal?: string;
      discounts?: Array<{ label: string; amount: string }>;
      shipping?: string;
      // Link al pedido en el panel.
      orderUrl: string;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    return this.sendOrLog(to, `Nuevo pedido #${data.orderNumber}`, 'new-order-team', data, meta);
  }

  async sendOrderReadyForPickup(
    to: string,
    data: {
      storeName: string;
      orderNumber: number;
      pickupAddress?: string;
    },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `Tu pedido #${data.orderNumber} está listo para retirar`, 'order-ready-pickup', data, meta);
  }

  // Nombre y buscador oficial de cada transportista — el MISMO criterio que
  // la pantalla pública de seguimiento (Seguimiento.tsx): link al buscador
  // oficial + código para copiar, sin scraping. VIA_CARGO agregado 19/08.
  private readonly CARRIER_MAIL: Record<string, { label: string; url: string }> = {
    CORREO_ARGENTINO: { label: 'Correo Argentino', url: 'https://www.correoargentino.com.ar/formularios/e-commerce' },
    OCA: { label: 'OCA', url: 'https://www.oca.com.ar/Seguimiento/Paquetes/aca' },
    ANDREANI: { label: 'Andreani', url: 'https://www.andreani.com/?tab=seguir-envio' },
    VIA_CARGO: { label: 'Via Cargo', url: 'https://www.viacargo.com.ar/' },
    DELIVERY_APP: { label: 'delivery local', url: '' },
    OTRO: { label: 'el transportista', url: '' },
  };

  async sendOrderShipped(
    to: string,
    data: {
      storeName: string;
      orderNumber: number;
      tracking?: string;
      carrier?: string;
      // El link al pedido en Órbita (cuenta), además del link al buscador
      // del transportista (siempre externo, sin cuenta) de abajo.
      orderUrl?: string;
    },
    meta?: MailMeta,
  ) {
    // El template recibe el nombre del transportista y el link a su buscador
    // oficial, para que el cliente siga el envío con un click + copiar código.
    const c = data.carrier ? this.CARRIER_MAIL[data.carrier] : undefined;
    await this.sendOrLog(to, `Tu pedido #${data.orderNumber} está en camino`, 'order-shipped', {
      ...data,
      carrierLabel: c?.label,
      trackingUrl: c?.url || undefined,
    }, meta);
  }

  async sendOrderDelivered(
    to: string,
    data: {
      storeName: string;
      orderNumber: number;
      orderUrl?: string;
      // Retiro en el local: el pedido no "llegó a destino", el cliente lo
      // pasó a buscar — el mail lo dice así.
      retiro?: boolean;
    },
    meta?: MailMeta,
  ) {
    const verbo = data.retiro ? 'retirado' : 'entregado';
    await this.sendOrLog(to, `Tu pedido #${data.orderNumber} fue ${verbo}`, 'order-delivered', data, meta);
  }

  async sendOrderCancelled(
    to: string,
    data: {
      storeName: string;
      orderNumber: number;
      orderUrl?: string;
    },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `Tu pedido #${data.orderNumber} fue cancelado`, 'order-cancelled', data, meta);
  }

  async sendThanksForPurchase(
    to: string,
    data: {
      storeName: string;
      orderNumber: number;
      customerName?: string;
    },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `¡Gracias por tu compra en ${data.storeName}!`, 'thanks-for-purchase', data, meta);
  }

  // ── Reviews ───────────────────────────────────────────

  async sendReviewRequest(
    to: string,
    data: {
      storeName: string;
      productName: string;
      reviewUrl: string;
    },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `¿Qué te pareció tu compra en ${data.storeName}?`, 'review-request', data, meta);
  }

  // ── Returns ───────────────────────────────────────────

  async sendReturnApproved(
    to: string,
    data: {
      storeName: string;
      orderNumber: number;
      refundMethod: string;
      amount: number;
      orderUrl?: string;
    },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `Tu devolución fue aprobada`, 'return-approved', data, meta);
  }

  // ── Games (paquete Avanzado) ──────────────────────────

  // Pedido explícito del dueño: si el cliente cierra el modal sin copiar el
  // código, no tiene ninguna otra forma de recuperarlo por su cuenta — se
  // manda apenas se crea el Discount de verdad (GamesPlayService#claimInternal),
  // una sola vez por reclamo real (nunca en el re-reclamo idempotente).
  async sendGamePrize(
    to: string,
    data: {
      storeName: string;
      discountPercent: number;
      code: string;
      shopUrl: string;
      // Fecha de vencimiento del cupón (Discount.endDate — ver
      // GamesPlayService#claimInternal: dura lo mismo que la vigencia del
      // juego). undefined = sin vencimiento, la plantilla omite la línea.
      expiresAt?: Date;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    const { expiresAt, ...resto } = data;
    const expiresText = expiresAt
      ? expiresAt.toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' })
      : undefined;
    return this.sendOrLog(to, `¡Ganaste ${data.discountPercent}% de descuento en ${data.storeName}!`, 'game-prize', { ...resto, expiresText }, meta);
  }

  // ── Soporte (negocio → Órbita) ──────────────────────────

  // Configuración → Soporte: formulario genérico (no solo dominios, culquier
  // consulta) que un miembro manda al equipo de Órbita. `to` es siempre
  // soporte@orbita.site (fijo, no lo elige el frontend) — ver
  // SupportService#send(). Reply-To al EMAIL DE QUIEN ESCRIBIÓ (no al
  // contacto del negocio, ni sin Reply-To como el resto de avisos de
  // plataforma): así quien lo lee en Órbita puede tocar "Responder" y le
  // llega directo a esa persona, sin tener que copiar su email a mano.
  //
  // Desde el 21/09 la consulta se guarda en la base (SupportRequest) y este
  // mail es un aviso: lleva el número correlativo para que el equipo la ubique
  // en el superadmin, los adjuntos como links y, si `isReply`, el asunto
  // arranca con "Re:" porque es el negocio volviendo a escribir en un hilo
  // que ya existía.
  async sendSupportRequest(
    to: string,
    data: {
      number: number;
      businessName: string;
      businessSlug: string;
      memberName: string;
      memberEmail: string;
      category: string;
      subject: string;
      message: string;
      contactPhone?: string;
      attachments?: { url: string; name: string }[];
      isReply?: boolean;
      // Link al hilo en el superadmin, para responder desde ahí y no por mail.
      adminUrl?: string;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    const asunto = `[Soporte] ${data.isReply ? 'Re: ' : ''}#${data.number} ${data.category} — ${data.businessName}: ${data.subject}`;
    return this.sendOrLog(to, asunto, 'support-request', { ...data, hasAttachments: (data.attachments?.length ?? 0) > 0 }, meta, data.memberEmail);
  }

  // Contacto desde la landing (sin auth). Reply-To al email de quien escribió.
  async sendPublicSupportRequest(
    to: string,
    data: {
      number: number;
      name: string;
      email: string;
      category: string;
      subject: string;
      message: string;
      // Si el email coincide con un miembro de algún negocio, y cuál.
      hasAccount: boolean;
      businessName?: string;
      // Link al hilo en el superadmin, para responder desde ahí y no por mail.
      adminUrl?: string;
    },
  ): Promise<boolean> {
    const asunto = `[Contacto landing] #${data.number} ${data.category} — ${data.name}: ${data.subject}`;
    return this.sendOrLog(to, asunto, 'public-support-request', data, undefined, data.email);
  }

  // Lo que anotó quien prueba un negocio piloto de Turnos (reservas/turnos-comentarios.controller.ts). Reply-To a la
  // cuenta con la que entró.
  async sendPilotComments(
    to: string,
    data: { businessName: string; businessSlug: string; quien: string; email?: string; notas: { pantalla: string; texto: string }[] },
    meta?: MailMeta,
  ): Promise<boolean> {
    const n = data.notas.length;
    const asunto = `[Piloto] ${data.quien}: ${n} ${n === 1 ? 'comentario' : 'comentarios'} sobre ${data.businessName}`;
    return this.sendOrLog(to, asunto, 'pilot-comments', data, meta, data.email);
  }

  // Órbita le respondió al negocio desde el superadmin (SupportService#reply).
  // Va al email del miembro que abrió la consulta. Reply-To al buzón de
  // soporte: si contesta el mail en vez de entrar al panel, le llega al equipo
  // igual (la respuesta por mail no queda en el hilo — de ahí el botón).
  async sendSupportReply(
    to: string,
    data: {
      number: number;
      subject: string;
      memberName: string;
      adminName: string;
      // Cargo con el que firma ("CEO"); null = "del equipo de Órbita".
      adminTitle: string | null;
      message: string;
      // Null cuando la consulta entró por la landing: no hay panel al que
      // volver, la persona sigue la conversación contestando el mail.
      panelUrl: string | null;
      supportEmail: string;
    },
    meta?: MailMeta,
  ): Promise<boolean> {
    return this.sendOrLog(to, `Respuesta a tu consulta #${data.number}: ${data.subject}`, 'support-reply', data, meta, data.supportEmail);
  }

  // ── Subscriptions (negocio → Orbita) ──────────────────

  async sendSubscriptionPaymentFailed(
    to: string,
    data: {
      businessName: string;
      amount: number;
      retryDate: string;
      graceDaysLeft: number;
      manageUrl: string;
    },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `No pudimos cobrar tu suscripción de Orbita`, 'subscription-payment-failed', data, meta);
  }

  async sendSubscriptionSuspended(
    to: string,
    data: {
      businessName: string;
      reactivateUrl: string;
    },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, (sitio) => `Tu ${sitio} en Orbita fue suspendida`, 'subscription-suspended', data, meta);
  }

  // ── Ciclo de vida de suscripciones (RBT, 2026-09) ─────

  // El último día de una cortesía o prueba, cuando ya se puede pagar (PRE_AVISO, uno solo desde el 14/12/2026).
  // `motivo` ya viene armado en texto por el llamador ("Tu período de
  // bienvenida" / "Tu período de cortesía") para no tener que decidir
  // gramática dentro de la plantilla.
  async sendSubscriptionEndingSoon(
    to: string,
    data: { businessName: string; motivo: string; endDate: string; manageUrl: string; daysLeftText?: string },
    meta?: MailMeta,
  ) {
    const subject = data.daysLeftText
      ? `${data.motivo} termina en ${data.daysLeftText}`
      : `${data.motivo} termina pronto`;
    const daysLeftText = data.daysLeftText ?? '';
    await this.sendOrLog(to, subject, 'subscription-ending-soon', { ...data, daysLeftText }, meta);
  }

  // Dominio comprado desde el panel por vencer (auditoría interna, hallazgo
  // `dominios-comprados-sin-renovacion`): lo manda DomainExpiryService a los
  // 30 y a los 7 días. El asunto sale de domains/dominio-por-vencer.ts porque
  // lleva la marca que ese barrido busca en email_logs (junto con status SENT y
  // el destinatario). Devuelve si salió: un rechazo se reintenta otra noche.
  async sendDomainExpiringSoon(
    to: string,
    data: { businessName: string; domain: string; expiresAt: string; daysLeft: number; manageUrl: string },
    meta?: MailMeta,
  ): Promise<boolean> {
    return this.sendOrLog(to, asuntoDominioPorVencer(data.domain, data.daysLeft), TEMPLATE_DOMINIO_POR_VENCER, data, meta);
  }

  // Día 0: terminó la bienvenida o una cortesía (no un cobro rechazado — para
  // eso está sendSubscriptionPaymentFailed, que ya existía). Arranca la
  // gracia de gracePeriodDays.
  async sendSubscriptionPeriodEnded(
    to: string,
    data: { businessName: string; motivo: string; graceDaysLeft: number; manageUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `${data.motivo} terminó hoy`, 'subscription-period-ended', data, meta);
  }

  // Mitad de la gracia (GRACIA_MEDIO) — genérico para cualquiera de los tres
  // motivos (bienvenida/cortesía/cobro rechazado), ya está en gracia así que
  // el texto no necesita distinguir el origen.
  async sendSubscriptionGraceReminder(
    to: string,
    data: { businessName: string; graceDaysLeft: number; manageUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `Te quedan ${data.graceDaysLeft} días para regularizar tu suscripción`, 'subscription-grace-reminder', data, meta);
  }

  // Se resuelve el pago (cobro aprobado o plan activado) — cierra el círculo
  // de cualquiera de los avisos de arriba, incluso si nunca se pausó de
  // verdad (ej. pagó dentro de la gracia).
  async sendSubscriptionReactivated(
    to: string,
    data: { businessName: string; storeUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, (sitio) => `¡Tu ${sitio} en Orbita está activa de nuevo!`, 'subscription-reactivated', data, meta);
  }

  /** Al conectar Google Ads (Traslados): lleva la guía para anunciantes que Google exige mandar. */
  async sendGoogleAdsConectado(
    to: string,
    data: { memberName: string; businessName: string; guiaUrl: string; panelUrl: string; privacidadUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, 'Conectaste tu cuenta de Google Ads', 'google-ads-conectado', data, meta);
  }

  // Se cobró el último mes a precio congelado (campañas de precio, 2026-10):
  // avisa que el próximo débito ya sale al precio de lista, para que la suba
  // no sea una sorpresa en el resumen de la tarjeta. Los montos llegan ya
  // formateados ("$10.000"). nextChargeDate puede faltar si no se conoce.
  async sendFrozenPriceEnded(
    to: string,
    data: { businessName: string; frozenAmount: string; listAmount: string; nextChargeDate?: string; manageUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `Tu precio congelado terminó: tu plan pasa a ${data.listAmount} por mes`, 'subscription-frozen-price-ended', data, meta);
  }

  // ── Cancelación voluntaria + ventana de 60 días (RBT, 2026-09) ────────

  async sendBusinessCancellationConfirmed(
    to: string,
    data: { businessName: string; deletionDate: string; undoUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `Confirmamos la baja de ${data.businessName}`, 'business-cancellation-confirmed', data, meta);
  }

  async sendBusinessDeletionWarning(
    to: string,
    data: { businessName: string; deletionDate: string; undoUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `Quedan 7 días antes de eliminar ${data.businessName}`, 'business-deletion-warning', data, meta);
  }

  async sendBusinessDeleted(to: string, data: { businessName: string }, meta?: MailMeta) {
    await this.sendOrLog(to, `${data.businessName} fue eliminada`, 'business-deleted', data, meta);
  }

  async sendBusinessCancellationUndone(
    to: string,
    data: { businessName: string; storeUrl: string },
    meta?: MailMeta,
  ) {
    await this.sendOrLog(to, `¡Reactivamos ${data.businessName}!`, 'business-cancellation-undone', data, meta);
  }

  // ── Oferta de codigo de descuento (superadmin -> dueño potencial) ─────

  // La manda un admin de plataforma desde el panel de Descuentos para ofrecerle
  // el codigo a alguien. `saludo` es opcional: sin nombre el texto arranca
  // igual, sin un "Hola :" colgado.
  async sendPlatformDiscountOffer(
    to: string,
    data: {
      saludo?: string;
      code: string;
      percentOff: number;
      gratis: boolean;
      priceBefore: string;
      priceAfter: string;
      vence?: string;
      signupUrl: string;
    },
  ): Promise<boolean> {
    return this.sendOrLog(to, 'Te guardamos un descuento en Órbita', 'platform-discount-offer', data);
  }

  // ── Correo directo (super panel → Correo) ─────────────────────────────

  // Lo que el equipo escribe a mano a alguien de afuera (un proveedor, un
  // hotel, un posible cliente): la plantilla de Órbita, el cuerpo tal cual se
  // escribió y la firma de la casilla. Sin título adentro de la tarjeta: es
  // una carta, no un aviso.
  directoHtml(cuerpo: string, firma: FirmaCorreo): string {
    return this.envolverEnLayout(cuerpoAHtml(cuerpo) + firmaAHtml(firma), this.DEFAULT_BRANDING, true, '', true);
  }

  // Sale DESDE la casilla elegida (no desde no-reply) y con Reply-To a ella:
  // la respuesta le llega a esa persona. El dominio de la casilla tiene que
  // estar verificado en Resend; si no, Resend lo rechaza y el motivo vuelve en
  // `error` para mostrarlo en el panel.
  async sendDirecto(e: { to: string | string[]; subject: string; cuerpo: string; firma: FirmaCorreo }): Promise<{ status: EmailSendStatus; error?: string }> {
    const subject = limpiarAsunto(e.subject);
    const template = 'platform-direct';
    const destinatarios = Array.isArray(e.to) ? e.to : extraerDestinatarios(e.to);
    const paraRegistro = destinatarios.join(', ') || (Array.isArray(e.to) ? '' : e.to);
    if (destinatarios.length === 0 || destinatarios.length > MAX_DESTINATARIOS_DIRECTO || destinatarios.some((d) => !esDestinatarioUnico(d))) {
      await this.rechazarDestinatario(paraRegistro, subject, template);
      return { status: EmailSendStatus.FAILED, error: 'El destinatario no es un email válido' };
    }
    if (!this.isConfigured) {
      this.logger.log(`[MAIL STUB] Correo directo → From: ${e.firma.email} | To: ${paraRegistro} | Subject: ${subject}`);
      await this.registrar(paraRegistro, subject, template, EmailSendStatus.SIMULATED);
      return { status: EmailSendStatus.SIMULATED };
    }
    try {
      const { error } = await this.enviarConReintento({
        from: remitenteParaFrom(e.firma.name, e.firma.email),
        to: destinatarios.length === 1 ? destinatarios[0] : destinatarios,
        subject,
        html: this.directoHtml(e.cuerpo, e.firma),
        replyTo: e.firma.email,
      });
      if (error) {
        this.logger.error(`Resend rechazó el correo directo a ${paraRegistro} desde ${e.firma.email}: ${error.message}`);
        await this.registrar(paraRegistro, subject, template, EmailSendStatus.FAILED, undefined, error.message);
        // El rechazo más común, dicho en castellano y con qué hacer: Resend
        // solo deja enviar desde dominios verificados en su cuenta.
        const sinVerificar = /not verified/i.test(error.message);
        const dominio = e.firma.email.split('@')[1] ?? '';
        return {
          status: EmailSendStatus.FAILED,
          error: sinVerificar
            ? `El dominio ${dominio} no está verificado en Resend. Hay que agregarlo en resend.com/domains y cargar sus registros DNS antes de enviar desde esta casilla.`
            : error.message,
        };
      }
      await this.registrar(paraRegistro, subject, template, EmailSendStatus.SENT);
      this.usageMetering?.track({ providerSlug: 'resend', category: 'email_sent', quantity: 1, unit: 'emails' });
      return { status: EmailSendStatus.SENT };
    } catch (err) {
      this.logger.error(`No se pudo enviar el correo directo a ${paraRegistro}: ${err}`);
      await this.registrar(paraRegistro, subject, template, EmailSendStatus.FAILED, undefined, String(err));
      return { status: EmailSendStatus.FAILED, error: 'No se pudo conectar con el proveedor de correo' };
    }
  }

  // Dominios de la cuenta de Resend y si están verificados, para avisar en el
  // panel ANTES de enviar desde una casilla que Resend va a rechazar. null si
  // no se pudo saber (sin API key, o una key que solo tiene permiso de envío).
  async dominiosDeEnvio(): Promise<Map<string, boolean> | null> {
    if (!this.isConfigured) return null;
    try {
      const res = (await this.resend.domains.list()) as unknown as {
        data?: { data?: Array<{ name: string; status: string }> } | Array<{ name: string; status: string }> | null;
        error?: unknown;
      };
      if (res.error || !res.data) return null;
      const lista = Array.isArray(res.data) ? res.data : res.data.data;
      if (!Array.isArray(lista)) return null;
      return new Map(lista.map((d) => [d.name.toLowerCase(), d.status === 'verified']));
    } catch {
      return null;
    }
  }

  // ── Platform admin (segundo factor del login, RBT-647) ────────────────

  /** Aviso a un admin de plataforma: Orbi (IA) pasó a mantenimiento, o sigue ahí (recordatorio cada 24 h). */
  async sendOrbiMantenimiento(
    to: string,
    data: { motivo: string; detalle: string; desde: string; recordatorio: boolean; panelUrl: string },
  ): Promise<boolean> {
    const asunto = data.recordatorio ? 'Recordatorio: Orbi sigue en mantenimiento' : 'Orbi pasó a mantenimiento';
    return this.sendOrLog(to, asunto, 'orbi-mantenimiento', data);
  }

  async sendPlatformAdminLoginCode(to: string, data: { code: string; expiresIn: string }) {
    await this.sendOrLog(to, 'Tu código de acceso a Órbita', 'platform-admin-login-code', data);
  }

  // Contraseña temporal de un admin de plataforma: viaja a su correo personal junto con el correo de la
  // cuenta (con el que inicia sesión). Vence a las `tempPasswordHoras` y al entrar el panel le pide elegir una propia.
  async sendPlatformAdminTempPassword(
    to: string,
    data: { name: string; email: string; tempPassword: string; tempPasswordHoras: number; loginUrl: string },
  ): Promise<boolean> {
    return this.sendOrLog(to, 'Tu acceso al panel de plataforma de Órbita', 'platform-admin-temp-password', data);
  }

  // ── Testeo (panel de plataforma → Testeo, RBT-607) ────────────────────

  listPreviewables() {
    return MAIL_PREVIEW_FIXTURES.map(({ id, label, group, subject }) => ({ id, label, group, subject }));
  }

  private fixture(id: string) {
    const fixture = MAIL_PREVIEW_FIXTURES.find((f) => f.id === id);
    if (!fixture) throw new NotFoundException(`No existe la plantilla de prueba "${id}"`);
    return fixture;
  }

  // Arma el HTML igual que un envío real, pero sin mandar nada. Usa el mismo
  // branding fijo (Órbita o el negocio ficticio de FIXTURE_BUSINESS_BRANDING,
  // según isPlatform) que sendPreview, para que lo que se ve acá sea
  // exactamente lo que llega si después se manda la prueba.
  previewTemplate(id: string): { subject: string; html: string } {
    const fixture = this.fixture(id);
    const branding = fixture.isPlatform ? this.DEFAULT_BRANDING : FIXTURE_BUSINESS_BRANDING;
    const negocio = { ...SIN_NEGOCIO, esPos: !!fixture.esPos };
    const contentHtml = this.compile(fixture.template)({
      ...fixture.data,
      sitio: sitioDe(negocio),
      esTraslados: false,
      esPos: negocio.esPos,
      colorPrimary: branding.colorPrimary,
      colorPrimaryDark: this.darken(branding.colorPrimary),
      colorPrimaryGlow: this.toRgba(branding.colorPrimary, 0.35),
      colorPrimaryTint: this.toRgba(branding.colorPrimary, 0.08),
    });
    const icon = fixture.isPlatform ? '' : (this.TEMPLATE_ICON[fixture.template] ?? '');
    const html = this.envolverEnLayout(contentHtml, branding, fixture.isPlatform, icon, false, sinPedidos(negocio));
    return { subject: fixture.subject, html };
  }

  // Manda el preview tal cual a una casilla real — mismo pipeline de envío
  // (reintentos + registro en email_logs) que un envío de producción, para
  // poder chequear el render real en Gmail/Outlook/etc., no solo en el iframe
  // del panel. No usa sendOrLog porque ese resuelve el branding por
  // businessId real; acá el negocio es ficticio, así que el HTML sale de
  // previewTemplate() y se manda con la misma lógica de reintento/registro.
  async sendPreview(id: string, to: string): Promise<boolean> {
    const { subject, html } = this.previewTemplate(id);
    const asunto = `[Prueba] ${subject}`;
    if (!this.isConfigured) {
      this.logger.log(`[MAIL STUB] Testeo → To: ${to} | Subject: ${asunto} | Template: ${id}`);
      await this.registrar(to, asunto, id, EmailSendStatus.SIMULATED);
      return true;
    }
    try {
      const { error } = await this.enviarConReintento({ from: this.from, to, subject: asunto, html });
      if (error) {
        this.logger.error(`Resend rechazó el envío de prueba a ${to} (${id}): ${error.message}`);
        await this.registrar(to, asunto, id, EmailSendStatus.FAILED, undefined, error.message);
        return false;
      }
      await this.registrar(to, asunto, id, EmailSendStatus.SENT);
      return true;
    } catch (e) {
      this.logger.error(`No se pudo enviar el email de prueba a ${to} (${id}): ${e}`);
      await this.registrar(to, asunto, id, EmailSendStatus.FAILED, undefined, String(e));
      throw e;
    }
  }
}
