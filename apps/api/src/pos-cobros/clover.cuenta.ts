import { BadRequestException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MemberContext } from '../common/types/auth-context.type';
import { ambienteClover, clover, CloverError, type AccesoClover, type AparatoClover, type PermisoClover } from './clover.api';
import { noContesta, porPuesto } from './cobro';
import type { VincularCloverDto } from './dto/pos-cobros.dto';

const PARA_VINCULAR_MS = 15 * 60_000;
/** Se renueva un poco antes de que venza, para que alcance a terminar el cobro que se está pidiendo. */
const ANTES_MS = 2 * 60_000;
const CAIDA = 'La cuenta de Clover se desvinculó. Volvé a conectarla en Configuración.';
interface Vinculo { para: 'clover'; businessId: string; memberId: string; hasta: number; n: string }
interface Guardado { comercio: string; acceso: string; renovacion: string; vence: Date; caida: boolean }

/**
 * La cuenta de Clover de cada negocio: el propietario entra a Clover y autoriza a Órbita, y de ahí en más los permisos se renuevan solos.
 * Se guardan cifrados con la misma llave que los de Mercado Pago, y nunca llegan a la caja.
 */
@Injectable()
export class CloverCuenta {
  private readonly logger = new Logger(CloverCuenta.name);

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly config: ConfigService) {}

  async estado(businessId: string) {
    const f = await this.prisma.posClover.findUnique({ where: { businessId }, select: { nombre: true, posnets: true, caida: true } });
    return { disponible: !!ambienteClover(), conectada: !!f && !f.caida, cuenta: f?.nombre || null, posnets: porPuesto(f?.posnets) };
  }

  // ─── Vincular ─────────────────────────────────────────────────────────────

  /** Pasa primero por acá para dejar en ese navegador qué negocio está vinculando: Clover no devuelve nada nuestro, y si tiene que instalar la app vuelve por otro lado. */
  async empezar(m: MemberContext) {
    const a = ambienteClover();
    if (!a) throw new UnprocessableEntityException('Clover todavía no está disponible.');
    if (!(await this.prisma.posConfig.count({ where: { businessId: m.businessId } }))) throw new NotFoundException('Este negocio no tiene el punto de venta.');
    return { ir: `${a.vuelta}/ir/${this.firmar({ para: 'clover', businessId: m.businessId, memberId: m.memberId, hasta: Date.now() + PARA_VINCULAR_MS, n: randomBytes(8).toString('hex') })}` };
  }

  /**
   * Volvió de Clover habiendo autorizado: a qué panel mandarlo, con lo que hace falta para terminar. No se vincula acá porque esto no tiene
   * sesión: alguien podría mandarle el enlace a otro comercio y quedarse con su cuenta. Va después del #, que no se manda a ningún servidor.
   */
  async volver(vinculo: string | undefined, comercio: string | undefined, code: string | undefined): Promise<string> {
    const base = new URL(this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001');
    if (!vinculo || !comercio || !code || !this.vale(vinculo)) return `${base.origin}/panel`;
    const negocio = await this.prisma.business.findUnique({ where: { id: this.leer(vinculo).businessId }, select: { subdomain: true } });
    const local = base.hostname === 'localhost' || /^[\d.]+$/.test(base.hostname);
    if (negocio && !local) base.hostname = `${negocio.subdomain}.${base.hostname.replace(/^www\./, '')}`;
    return `${base.origin}/panel/pos?vista=configuracion&en=cobros#${new URLSearchParams({ clover: vinculo, comercio, code })}`;
  }

  /** Termina de vincular, ya con la sesión de quien empezó. */
  async terminar(m: MemberContext, { vinculo, comercio, code }: VincularCloverDto) {
    const { businessId } = m;
    const v = this.leer(vinculo);
    if (v.businessId !== businessId || v.memberId !== m.memberId) throw new BadRequestException('Empezá de nuevo: esa conexión es de otra sesión.');
    let p: PermisoClover, nombre: string;
    try {
      p = await clover.permiso(code);
      // El comercio viene en la dirección, que cualquiera puede cambiar: el permiso tiene que ser de ese.
      nombre = await clover.nombre({ token: p.acceso, comercio });
    } catch (e) {
      if (!(e instanceof CloverError)) throw e;
      this.logger.warn(`Clover, negocio ${businessId}: ${e.status} ${e.codigo} ${e.message} al vincular`);
      throw e.status >= 400 && e.status < 500 ? new UnprocessableEntityException('Clover no terminó de conectar tu cuenta. Probá de nuevo.') : noContesta('Clover');
    }
    const antes = await this.prisma.posClover.findUnique({ where: { businessId }, select: { comercio: true } });
    // Con otra cuenta los aparatos son otros.
    await this.prisma.$executeRaw`
      INSERT INTO pos_clover (business_id, comercio, nombre, acceso, renovacion, vence)
      VALUES (${businessId}, ${comercio}, ${nombre}, encode(pgp_sym_encrypt(${p.acceso}, ${this.llave}), 'base64'), encode(pgp_sym_encrypt(${p.renovacion}, ${this.llave}), 'base64'), ${p.vence})
      ON CONFLICT (business_id) DO UPDATE SET comercio = EXCLUDED.comercio, nombre = EXCLUDED.nombre, acceso = EXCLUDED.acceso, renovacion = EXCLUDED.renovacion, vence = EXCLUDED.vence, caida = false,
        posnets = CASE WHEN pos_clover.comercio = EXCLUDED.comercio THEN pos_clover.posnets ELSE '{}'::jsonb END, updated_at = now()`;
    await this.anotar(m, 'clover', antes?.comercio ?? null, comercio);
    return this.estado(businessId);
  }

  /** ¿Lo que trae este navegador sirve para vincular? */
  vale(vinculo: string | undefined) { try { this.leer(vinculo); return true; } catch { return false; } }

  /** Sin la cuenta no se puede saber de los cobros que quedaron: se borra acá, y en Clover la app se desinstala desde su panel. */
  async desconectar(m: MemberContext) {
    const { count } = await this.prisma.posClover.deleteMany({ where: { businessId: m.businessId } });
    if (count) await this.anotar(m, 'clover', 'conectada', null);
    return this.estado(m.businessId);
  }

  // ─── Los aparatos ─────────────────────────────────────────────────────────

  async aparatos(businessId: string): Promise<(AparatoClover & { puestos: string[] })[]> {
    const lista = await this.con(businessId, (a) => clover.aparatos(a));
    const f = await this.prisma.posClover.findUnique({ where: { businessId }, select: { posnets: true } });
    return lista.map((d) => ({ ...d, puestos: Object.entries(porPuesto(f?.posnets)).filter(([, serie]) => serie === d.serie).map(([p]) => p) }));
  }

  /** Un aparato atiende a una sola caja: cancelar corta lo que esté haciendo, sea de quien sea. Elegirlo en otra lo saca de la anterior. */
  async elegir(m: MemberContext, puesto: string, serie: string | null) {
    const { businessId } = m;
    if (serie && !(await this.con(businessId, (a) => clover.aparatos(a))).some((d) => d.serie === serie)) throw new UnprocessableEntityException('Ese aparato no está en tu cuenta de Clover. Buscá de nuevo.');
    const f = await this.prisma.posClover.findUnique({ where: { businessId }, select: { posnets: true } });
    const antes = porPuesto(f?.posnets);
    const posnets = Object.fromEntries(Object.entries(antes).filter(([p, s]) => p !== puesto && s !== serie));
    if (serie) posnets[puesto] = serie;
    if (f) await this.prisma.posClover.update({ where: { businessId }, data: { posnets }, select: { businessId: true } });
    await this.anotar(m, `posnet clover ${puesto}`.trim(), antes[puesto] ?? null, serie);
    return this.estado(businessId);
  }
  async deLaCaja(businessId: string, puesto: string): Promise<string | undefined> {
    const f = await this.prisma.posClover.findUnique({ where: { businessId }, select: { posnets: true } });
    return porPuesto(f?.posnets)[puesto];
  }

  // ─── El permiso ───────────────────────────────────────────────────────────

  /** El permiso vigente de ese negocio. Lo renueva si hace falta, de a uno: dos renovaciones a la vez dejarían afuera a las dos. */
  async acceso(businessId: string): Promise<AccesoClover> {
    const f = await this.leida(this.prisma, businessId);
    if (!f) throw new UnprocessableEntityException('Falta conectar tu cuenta de Clover, en Configuración.');
    if (f.caida) throw new UnprocessableEntityException(CAIDA);
    if (this.alcanza(f)) return { token: f.acceso, comercio: f.comercio };
    const nuevo = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT business_id FROM pos_clover WHERE business_id = ${businessId} FOR UPDATE`;
      const g = await this.leida(tx, businessId);
      if (!g || g.caida) return null;
      if (this.alcanza(g)) return { token: g.acceso, comercio: g.comercio };
      const p = await this.renovado(businessId, g.renovacion);
      if (!p) { await tx.$executeRaw`UPDATE pos_clover SET caida = true, updated_at = now() WHERE business_id = ${businessId}`; return null; }
      await tx.$executeRaw`
        UPDATE pos_clover SET acceso = encode(pgp_sym_encrypt(${p.acceso}, ${this.llave}), 'base64'), renovacion = encode(pgp_sym_encrypt(${p.renovacion}, ${this.llave}), 'base64'), vence = ${p.vence}, updated_at = now()
        WHERE business_id = ${businessId}`;
      return { token: p.acceso, comercio: g.comercio };
    }, { timeout: 30_000, maxWait: 10_000 });
    if (!nuevo) throw new UnprocessableEntityException(CAIDA);
    return nuevo;
  }
  /** null: Clover ya no lo acepta y hay que volver a vincular. Si no contesta es otra cosa: se tira el error y se prueba después. */
  private async renovado(businessId: string, renovacion: string): Promise<PermisoClover | null> {
    const dijoQueNo = (e: unknown) => e instanceof CloverError && [400, 401, 403].includes(e.status);
    try { return await clover.renovar(renovacion); } catch (e) { if (!dijoQueNo(e)) throw e; }
    // Pudo haberse renovado y perderse la respuesta: con el anterior se recupera.
    try { return await clover.recuperar(renovacion); } catch (e) { if (!dijoQueNo(e)) throw e; }
    this.logger.warn(`Clover, negocio ${businessId}: ya no acepta el permiso`);
    return null;
  }
  private alcanza(f: Guardado) { return f.vence.getTime() - Date.now() > ANTES_MS; }
  private async leida(db: Pick<PrismaService, '$queryRaw'>, businessId: string): Promise<Guardado | undefined> {
    const [f] = await db.$queryRaw<Guardado[]>`
      SELECT comercio, pgp_sym_decrypt(decode(acceso, 'base64'), ${this.llave}) AS acceso, pgp_sym_decrypt(decode(renovacion, 'base64'), ${this.llave}) AS renovacion, vence, caida FROM pos_clover WHERE business_id = ${businessId}`;
    return f;
  }
  private async con<T>(businessId: string, f: (a: AccesoClover) => Promise<T>): Promise<T> {
    try { return await f(await this.acceso(businessId)); } catch (e) { throw this.explicar(e, businessId) ?? noContesta('Clover'); }
  }
  /** Lo que vale para cualquier llamada: que no conteste o que no acepte el permiso. null: es algo de esa llamada. */
  explicar(e: unknown, businessId: string): unknown {
    if (!(e instanceof CloverError)) return e;
    this.logger.warn(`Clover, negocio ${businessId}: ${e.status} ${e.codigo} ${e.message}`);
    if (e.status === 401 || e.status === 403) return new UnprocessableEntityException('Clover no aceptó tu cuenta. Fijate que la app de Órbita siga instalada ahí, y volvé a conectarla en Configuración.');
    return e.status === 0 || e.status === 429 || e.codigo === 'apagado' ? noContesta('Clover') : null;
  }

  private anotar(m: MemberContext, field: string, before: string | null, after: string | null) {
    return this.audit.registrar({ businessId: m.businessId, memberId: m.memberId, entityType: 'pos_config', entityId: m.businessId, action: 'UPDATE', changes: [{ field, before, after }] });
  }
  private get llave(): string { return this.config.getOrThrow<string>('MERCADOPAGO_TOKEN_KEY'); }
  private sello(cuerpo: string) { return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET')).update(`clover.${cuerpo}`).digest(); }
  private firmar(v: Vinculo): string {
    const cuerpo = Buffer.from(JSON.stringify(v)).toString('base64url');
    return `${cuerpo}.${this.sello(cuerpo).toString('base64url')}`;
  }
  private leer(firmado: string | undefined): Vinculo {
    const [cuerpo = '', sello = ''] = (firmado ?? '').split('.');
    const dado = Buffer.from(sello, 'base64url'), bien = this.sello(cuerpo);
    if (dado.length !== bien.length || !timingSafeEqual(dado, bien)) throw new BadRequestException('Empezá de nuevo: esa conexión no sirve.');
    const v = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')) as Vinculo;
    if (v.para !== 'clover' || v.hasta < Date.now()) throw new BadRequestException('Pasó mucho tiempo. Empezá de nuevo.');
    return v;
  }
}
