import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { tieneAvanzado } from '../idiomas/idiomas-del-sitio';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { ErrorDeGoogleAds, PIDE_RECONECTAR, explicarError } from './errores';
import { GoogleAdsClient, PERMISO } from './google-ads.client';

const VIGENCIA_STATE_MS = 10 * 60 * 1000;
const MARGEN_TOKEN_MS = 5 * 60 * 1000;
const GUIA_DE_GOOGLE = 'https://support.google.com/adspolicy/answer/9457109?hl=es-419';

interface State { businessId: string; memberId: string; nonce: string; exp: number }
export interface Cuenta { customerId: string; nombre: string; moneda: string; dePrueba: boolean }
export interface CuentaElegida { customerId: string; nombre: string | null; moneda: string }

/**
 * La cuenta de Google Ads del dueño: él la conecta, paga los anuncios con su tarjeta en Google y puede cortar el permiso
 * cuando quiera. Órbita no paga ni factura pauta. De Google se guarda un solo secreto, el refresh_token, cifrado por Postgres
 * como los de Mercado Pago e Instagram.
 */
@Injectable()
export class ConexionGoogleAdsService {
  private readonly logger = new Logger(ConexionGoogleAdsService.name);
  private readonly vigentes = new Map<string, { token: string; hasta: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly google: GoogleAdsClient,
    private readonly audit: AuditService,
    // Opcional solo para las pruebas que arman el servicio a mano.
    private readonly mail?: MailService,
  ) {}

  async exigirTraslados(businessId: string): Promise<void> {
    const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { industry: true } });
    if ((negocio?.industry ?? '').toLowerCase() !== 'turismo') throw new ForbiddenException('Esto es solo para negocios del rubro Traslados');
  }

  /** Para lo que suma gasto. Ver, pausar y desconectar se puede siempre: es plata del dueño. */
  async exigirAvanzado(businessId: string): Promise<void> {
    if (!(await tieneAvanzado(this.prisma, businessId))) throw new ForbiddenException('Los anuncios de Google vienen con el plan Avanzado.');
  }

  async estado(businessId: string) {
    await this.exigirTraslados(businessId);
    const [disponible, fila] = await Promise.all([
      tieneAvanzado(this.prisma, businessId),
      this.prisma.googleAdsConnection.findUnique({ where: { businessId }, select: { customerId: true, customerName: true, currency: true } }),
    ]);
    return {
      disponible,
      configurado: this.google.configurado,
      conectado: !!fila,
      cuenta: fila?.customerId ? { customerId: fila.customerId, nombre: fila.customerName, moneda: fila.currency ?? 'ARS' } : null,
    };
  }

  // ── Conectar ─────────────────────────────────────────────────────────────

  private firma(cuerpo: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET')).update(`google-ads:${cuerpo}`).digest();
  }

  async conectar(businessId: string, memberId: string): Promise<{ authUrl: string }> {
    await this.exigirTraslados(businessId);
    await this.exigirAvanzado(businessId);
    if (!this.google.configurado) throw new ServiceUnavailableException('Todavía no se puede conectar Google Ads.');
    const state: State = { businessId, memberId, nonce: randomBytes(16).toString('hex'), exp: Date.now() + VIGENCIA_STATE_MS };
    const cuerpo = Buffer.from(JSON.stringify(state)).toString('base64url');
    return { authUrl: this.google.urlDePermiso(`${cuerpo}.${this.firma(cuerpo).toString('base64url')}`) };
  }

  private leerState(state: string | undefined): State | null {
    const [cuerpo, firma] = (state ?? '').split('.');
    if (!cuerpo || !firma) return null;
    const esperada = this.firma(cuerpo), recibida = Buffer.from(firma, 'base64url');
    if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
    const s = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')) as State;
    return s.exp > Date.now() ? s : null;
  }

  /** A qué panel volver desde Google. */
  async panelDelState(state: string | undefined): Promise<string | null> {
    const s = this.leerState(state);
    return s && ((await this.prisma.business.findUnique({ where: { id: s.businessId }, select: { subdomain: true } }))?.subdomain ?? null);
  }

  /**
   * Lo termina el panel, con la sesión del dueño, y no la vuelta de Google, que es pública: si no, alguien podría mandarle a
   * otra persona su propio enlace de conexión y quedarse con el manejo de la cuenta de esa persona.
   */
  async terminar(businessId: string, memberId: string, code: string, state: string) {
    const s = this.leerState(state);
    if (!s || s.businessId !== businessId || s.memberId !== memberId) throw new BadRequestException('La conexión venció. Empezá de nuevo desde acá.');
    await this.exigirAvanzado(businessId);
    const t = await this.conMensaje(() => this.google.canjear(code));
    if (!t.refreshToken || !t.permisos.includes(PERMISO)) {
      throw new BadRequestException('Falta el permiso para manejar tus anuncios. Conectá de nuevo y dejá marcada la casilla de Google Ads.');
    }
    const reconexion = !!(await this.prisma.googleAdsConnection.findUnique({ where: { businessId }, select: { businessId: true } }));
    await this.guardarToken(businessId, t.refreshToken);
    this.vigentes.set(businessId, { token: t.accessToken, hasta: Date.now() + t.duraS * 1000 });
    await this.audit.registrar({ businessId, memberId, entityType: 'google_ads', entityId: businessId, action: 'ACTIVATE', changes: [] });
    if (!reconexion) void this.mandarGuia(businessId, memberId);
    // Con una sola cuenta no hay nada que elegir.
    const cuentas = await this.cuentas(businessId).catch(() => []);
    if (cuentas.length === 1) await this.elegir(businessId, cuentas[0].customerId, cuentas);
    return this.estado(businessId);
  }

  /** Google exige que cada anunciante reciba su guía sobre trabajar con otra empresa. Que falle no traba la conexión. */
  private async mandarGuia(businessId: string, memberId: string): Promise<void> {
    try {
      const persona = await this.prisma.member.findFirst({ where: { id: memberId, businessId }, select: { name: true, email: true, business: { select: { name: true, subdomain: true } } } });
      if (!persona) return;
      await this.mail?.sendGoogleAdsConectado(persona.email, {
        memberName: persona.name,
        businessName: persona.business.name,
        guiaUrl: GUIA_DE_GOOGLE,
        panelUrl: `${this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001'}/admin/${persona.business.subdomain}/ventas/google-ads`,
        privacidadUrl: 'https://www.orbita.site/privacidad#google-ads',
      }, { businessId });
    } catch (e) {
      this.logger.warn(`${businessId}: no se pudo mandar la guía de Google Ads: ${e}`);
    }
  }

  private get clave() {
    return this.config.getOrThrow<string>('GOOGLE_ADS_TOKEN_KEY');
  }

  /** Reconectar con otra persona puede traer otras cuentas: se vuelve a elegir. Los anuncios quedan anotados con la suya. */
  private async guardarToken(businessId: string, token: string): Promise<void> {
    await this.prisma.$executeRaw`
      INSERT INTO google_ads_connections (business_id, refresh_token, created_at, updated_at)
      VALUES (${businessId}, encode(pgp_sym_encrypt(${token}, ${this.clave}), 'base64'), now(), now())
      ON CONFLICT (business_id) DO UPDATE SET refresh_token = EXCLUDED.refresh_token, customer_id = NULL, customer_name = NULL, currency = NULL, updated_at = now()`;
  }

  private async refreshToken(businessId: string): Promise<string | null> {
    const filas = await this.prisma.$queryRaw<{ token: string }[]>`
      SELECT pgp_sym_decrypt(decode(refresh_token, 'base64'), ${this.clave}) AS token FROM google_ads_connections WHERE business_id = ${businessId}`;
    return filas[0]?.token ?? null;
  }

  async token(businessId: string): Promise<string> {
    const vigente = this.vigentes.get(businessId);
    if (vigente && vigente.hasta - MARGEN_TOKEN_MS > Date.now()) return vigente.token;
    const refresh = this.google.configurado ? await this.refreshToken(businessId) : null;
    if (!refresh) throw new ConflictException('Conectá primero tu cuenta de Google Ads.');
    const t = await this.google.renovar(refresh);
    this.vigentes.set(businessId, { token: t.accessToken, hasta: Date.now() + t.duraS * 1000 });
    return t.accessToken;
  }

  /** Lo que falle en Google sale con un mensaje que el dueño entiende; el detalle queda en el log. */
  async conMensaje<T>(que: () => Promise<T>, businessId?: string): Promise<T> {
    try {
      return await que();
    } catch (e) {
      if (!(e instanceof ErrorDeGoogleAds)) throw e;
      this.logger.warn(`${businessId ?? 'sin negocio'}: ${e.message}`);
      if (businessId && e.tiene(...PIDE_RECONECTAR)) this.vigentes.delete(businessId);
      throw new HttpException({ statusCode: e.dudoso ? 503 : 422, message: explicarError(e) }, e.dudoso ? 503 : 422);
    }
  }

  // ── Elegir la cuenta ─────────────────────────────────────────────────────

  /** Las que se pueden usar. Una administradora no tiene anuncios propios, y una cerrada no deja crear. */
  async cuentas(businessId: string): Promise<Cuenta[]> {
    await this.exigirTraslados(businessId);
    return this.conMensaje(async () => {
      const token = await this.token(businessId);
      const ids = (await this.google.cuentas(token)).slice(0, 20);
      const datos = await Promise.all(ids.map(async (id) => {
        try {
          const [f] = await this.google.consultar(token, id, 'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager, customer.test_account, customer.status FROM customer LIMIT 1');
          return f?.customer ?? null;
        } catch (e) {
          // Una cuenta sin terminar de configurar no contesta: se saltea, sin tapar las otras. Si Google no anda, sí se avisa.
          if (e instanceof ErrorDeGoogleAds && !e.dudoso && !e.tiene('CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION')) return null;
          throw e;
        }
      }));
      return datos.flatMap((c) => (c && !c.manager && c.status === 'ENABLED'
        ? [{ customerId: String(c.id), nombre: String(c.descriptiveName || `Cuenta ${c.id}`), moneda: String(c.currencyCode ?? 'ARS'), dePrueba: c.testAccount === true }]
        : []));
    }, businessId);
  }

  async elegir(businessId: string, customerId: string, conocidas?: Cuenta[]) {
    const c = (conocidas ?? (await this.cuentas(businessId))).find((x) => x.customerId === customerId);
    if (!c) throw new BadRequestException('Esa cuenta no está entre las tuyas.');
    await this.prisma.googleAdsConnection.update({ where: { businessId }, data: { customerId: c.customerId, customerName: c.nombre, currency: c.moneda } });
    return this.estado(businessId);
  }

  async cuentaElegida(businessId: string): Promise<CuentaElegida> {
    await this.exigirTraslados(businessId);
    const f = await this.prisma.googleAdsConnection.findUnique({ where: { businessId }, select: { customerId: true, customerName: true, currency: true } });
    if (!f?.customerId) throw new ConflictException('Elegí primero con qué cuenta de Google Ads vas a anunciar.');
    return { customerId: f.customerId, nombre: f.customerName, moneda: f.currency ?? 'ARS' };
  }

  // ── Desconectar ──────────────────────────────────────────────────────────

  async borrar(businessId: string, memberId: string): Promise<void> {
    const refresh = await this.refreshToken(businessId).catch(() => null);
    if (refresh) await this.google.revocar(refresh).catch(() => this.logger.warn(`${businessId}: Google no confirmó que cortó el permiso`));
    await this.prisma.googleAdsConnection.deleteMany({ where: { businessId } });
    this.vigentes.delete(businessId);
    await this.audit.registrar({ businessId, memberId, entityType: 'google_ads', entityId: businessId, action: 'DEACTIVATE', changes: [] });
  }
}
