import {
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { nombreDelRol } from '../pos/dominio/permisos';
import { MailService } from '../mail/mail.service';
import { AuthContext } from '../common/types/auth-context.type';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyResetCodeDto } from './dto/verify-reset-code.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { DemoCustomerSessionResponse, DemoSessionResponse, LoginResponse, MemberAuthResponse, PlatformAdminAuthResponse, PlatformAdminMfaChallenge } from './auth.types';
import { errorDemo } from '../common/guards/demo.guard';
import { DemoFechasService } from '../demo/demo-fechas.service';
import { DEMO_SLUG_PANEL, DEMO_SLUGS, EMAIL_INVITADO_DEMO } from '../demo/demo.constants';
import { GoogleIdentity } from './google-auth.service';
import { Business, PasswordResetToken, Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import * as jwt from 'jsonwebtoken';
import { createHash, randomBytes, randomInt } from 'crypto';
import { contrasenaTemporalVencida } from '../common/utils/contrasena-temporal';
import { PlatformAdminLogService } from '../platform/platform-admin-log.service';
import { NotificacionesAppService } from '../notificaciones-app/notificaciones-app.service';
import { NotificacionesEquipoService } from '../notificaciones-app/notificaciones-equipo.service';

import { trasIntentoFallido } from './bloqueo-login';
import { aEspacio, ElegirEspacio, EspacioDeCuenta, huellaDeClave, mismaCuenta, TICKET_ESPACIOS_SEGUNDOS, TicketEspacios } from './espacios';
const MEMBER_REFRESH_DAYS = 7;
const CUSTOMER_REFRESH_DAYS = 30;
// La sesión del panel adentro de la app de celular (decisión de Ale, 07/12): la
// app se abre de a ratos y pedir la contraseña cada semana la vuelve inservible.
// Es una ventana sin uso: cada vez que se abre, la cuenta vuelve a empezar.
const APP_MEMBER_REFRESH_DAYS = 60;
// El equipo de Órbita (superadmin) adentro de la app, desde el 21/12 (pedido de Ale: que en el teléfono se entre con
// la huella, la cara o el patrón y no con el código que llega por mail). Hasta ese día el superadmin seguía con 7
// aunque entrara desde la app, y cada semana sin abrirla volvía a pedir email, contraseña y código. Ahora dura lo
// mismo que la de un negocio porque en el teléfono queda detrás del bloqueo de la app, que se pide cada vez que se
// abre (apps/mobile/src/bloqueo). En el navegador sigue en 7. Si se pierde el teléfono: cambiar la contraseña cierra
// todas las demás sesiones (revocarOtrasSesiones).
const APP_PLATFORM_ADMIN_REFRESH_DAYS = 60;
// Código de recuperación: 6 dígitos, 15 minutos, máximo 5 intentos fallidos
// antes de invalidarlo (espacio de 1.000.000 de valores — sin este límite es
// trivialmente adivinable por fuerza bruta en ese lapso).
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const MAX_RESET_CODE_ATTEMPTS = 5;
// Cuánto tiempo después de rotarse un refresh token se sigue aceptando, para
// tolerar pedidos concurrentes que salieron con la misma cookie (ver refresh()).
// Corto a propósito: cubre una carrera de milisegundos, no un token viejo.
const REFRESH_ROTATION_GRACE_MS = 30 * 1000;
// Segundo factor del login de platform admin (RBT-647): corto a propósito
// (10 min) — es un código que se usa en el momento, no un link de días.
const PLATFORM_ADMIN_CODE_TTL_MS = 10 * 60 * 1000;
const MAX_PLATFORM_ADMIN_CODE_ATTEMPTS = 5;

/** Registrarse con un email que ya está en la tienda. Igual para cualquier cuenta o ficha, para no contar cuál es. */
const emailEnUso = () =>
  new BadRequestException({
    error: 'EMAIL_EN_USO',
    message: 'Ese email ya está en uso en esta tienda. Ingresá con tu cuenta o, si es tuyo, creá una contraseña con el código que te mandamos desde “¿Olvidaste tu contraseña?”.',
  });

export interface JwtPayload {
  sub: string;
  type: 'member' | 'customer' | 'platform_admin';
  businessId?: string; // ausente para platform_admin (identidad cross-tenant)
  iat?: number;
  exp?: number;
}

// Metadata de dispositivo para "sesiones activas" (RBT-631). La arma el
// controller desde el request (user-agent + IP) y viaja hasta createRefreshToken.
export interface DeviceInfo {
  userAgent?: string;
  ip?: string;
  /** El pedido viene de la app de celular (header X-Orbita-App, lo pone el BFF). */
  app?: boolean;
}

// Lo que hace falta de un miembro para armarle la sesión del panel.
const MIEMBRO_CON_TODO = {
  business: true,
  role: { include: { rolePermissions: { include: { permission: true } } } },
} satisfies Prisma.MemberInclude;
type MiembroConTodo = Prisma.MemberGetPayload<{ include: typeof MIEMBRO_CON_TODO }>;

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private readonly jwtSecret: string;
  private readonly jwtExpiresIn: string;
  // Hash señuelo para igualar el tiempo de respuesta del login cuando el email
  // NO existe (auditoría interna 09/09, verificación 5 de `api.auth`).
  // Se calcula una sola vez, con los MISMOS parámetros por defecto de
  // argon2.hash que los hashes reales, así que verificar contra él cuesta lo
  // mismo que verificar contra el de una cuenta que sí existe.
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    // Registro en platform_admin_logs del login y el segundo factor del super
    // panel (hallazgo `auditoria-acciones-sin-registro`, parte 3). Último y
    // opcional solo para los tests que construyen el service con menos
    // argumentos; en runtime lo provee PlatformAdminLogModule. Sus métodos
    // nunca tiran: un insert fallido no deja a nadie afuera del panel.
    private readonly adminLog?: PlatformAdminLogService,
    // Fechas de la demo pública al día al abrir su panel (ver demoSession).
    // Opcional por la misma razón que adminLog.
    private readonly demoFechas?: DemoFechasService,
    // Los teléfonos con la app que reciben las notificaciones del negocio
    // siguen a la sesión del panel: pasan a la nueva cuando el refresh token
    // rota y se dan de baja al cerrar sesión (ver NotificacionesAppService).
    @Optional() private readonly telefonos?: NotificacionesAppService,
    // Lo mismo para los teléfonos del equipo de Órbita, que siguen a la sesión
    // del superadmin (ver NotificacionesEquipoService). La app es del equipo:
    // este es el que hoy registra teléfonos; el de arriba quedó sin ninguno.
    @Optional() private readonly telefonosDelEquipo?: NotificacionesEquipoService,
  ) {
    this.jwtSecret = this.config.getOrThrow<string>('JWT_SECRET');
    // Falla rápido ante un deploy mal configurado (ej. el placeholder de
    // .env.example pegado tal cual) en vez de firmar tokens en silencio con
    // un secreto adivinable (RBT-666).
    if (this.jwtSecret.length < 32) {
      throw new Error('JWT_SECRET débil: se requieren al menos 32 caracteres (ej. `openssl rand -hex 32`)');
    }
    this.jwtExpiresIn = this.config.get<string>('JWT_EXPIRES_IN') ?? '15m';
  }

  // Se precalcula al arrancar para que la primera request no pague el hash y
  // no quede, justamente, con un tiempo distinto al resto. Va en el hook de
  // Nest y no en el constructor para no dejar trabajo colgado cuando los
  // tests instancian el servicio a mano.
  onModuleInit(): void {
    void this.getDummyHash();
  }

  // ── Defensa contra enumeración por tiempo ─────────────────────────────────
  //
  // argon2 es caro a propósito (decenas o cientos de ms). Sin esto, un login
  // con un email inexistente cortaba antes de llegar a argon2.verify y
  // respondía en milisegundos, mientras que uno con email real tardaba lo que
  // tarda el hash: la diferencia alcanza para saber, desde afuera y sin
  // adivinar la contraseña, qué direcciones tienen cuenta.
  //
  // fakeVerify() hace el mismo trabajo contra un hash que no es de nadie, así
  // que los dos caminos cuestan igual. Nunca tira: su resultado se descarta.

  private getDummyHash(): Promise<string> {
    if (!this.dummyHash) {
      this.dummyHash = argon2.hash(randomBytes(32).toString('hex')).catch((e) => {
        // Si fallara, se reintenta en la próxima llamada en vez de dejar la
        // promesa rechazada cacheada para siempre.
        this.dummyHash = null;
        throw e;
      });
    }
    return this.dummyHash;
  }

  private async fakeVerify(password: string): Promise<void> {
    try {
      await argon2.verify(await this.getDummyHash(), password);
    } catch {
      // Esperado: la contraseña nunca coincide y no importa si falla.
    }
  }

  // Un member PENDING entra con la contraseña temporal que viaja en el mail de
  // invitación. El link de aceptar vence a las 24 h, pero esa contraseña no
  // vencía nunca: con la invitación vencida, la invitación entera tiene que
  // dejar de servir (auditoría interna 10/09, ítem `api.members`). Se chequea
  // DESPUÉS de verificar la contraseña, así que el mensaje específico no le
  // dice nada a quien no la tiene.
  private assertInvitacionVigente(member: { status: string; invitationTokenExpiresAt: Date | null }) {
    if (member.status !== 'PENDING') return;
    if (!member.invitationTokenExpiresAt || member.invitationTokenExpiresAt < new Date()) {
      throw new UnauthorizedException('Tu invitación venció. Pedile al dueño del negocio que te vuelva a invitar.');
    }
  }

  // Una contraseña temporal (reseteo desde Equipo) vencida no entra (hallazgo
  // MEDIA `contrasena-temporal-reseteo`, auditoría interna 09/09): quien la
  // generó la conoce, y sin vencimiento servía para entrar como esa persona
  // para siempre. Se chequea DESPUÉS de argon2.verify y con el MISMO mensaje
  // genérico que una contraseña incorrecta: ni el texto ni el tiempo de
  // respuesta dicen si la temporal existe o venció. El detalle queda en el
  // log, por id. Una temporal sin fecha (anterior a la columna) sigue
  // entrando — ver contrasenaTemporalVencida().
  private assertTemporalVigente(
    tipo: 'member' | 'platform_admin',
    cuenta: { id: string; hasTempPassword: boolean; tempPasswordExpiresAt: Date | null },
  ) {
    if (!contrasenaTemporalVencida(cuenta)) return;
    this.logger.warn(`Login rechazado: contraseña temporal vencida (${tipo} ${cuenta.id})`);
    throw new UnauthorizedException('Credenciales inválidas');
  }

  // ── Register (storefront) ─────────────────────────────────────────────────

  async register(dto: RegisterDto, businessSlug: string, deviceInfo?: DeviceInfo): Promise<LoginResponse> {
    if (!businessSlug) throw new BadRequestException('Header X-Business-Slug requerido');

    const business = await this.prisma.business.findUnique({
      where: { subdomain: businessSlug },
      include: { storefrontConfig: { select: { storeName: true } } },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    // La demo pública no acumula clientes de visitantes (ver DemoGuard).
    if (business.isDemo) throw errorDemo();

    // Segundo paso, con el código que pidió enviarCodigoDeRegistro().
    if (dto.code) return this.entrarConCodigoDeRegistro(dto, dto.code, business, deviceInfo);

    // Sin código, el registro solo CREA cuentas. Si el email ya está en la
    // tienda (con contraseña, con Google o como ficha del negocio), hace falta
    // el código por email. El mensaje es el mismo en los tres casos.
    const existente = await this.prisma.customer.findFirst({
      where: { businessId: business.id, email: dto.email, deletedAt: null },
      select: { id: true },
    });
    if (existente) throw emailEnUso();

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    let customerId: string;
    try {
      const creado = await this.prisma.customer.create({
        data: {
          businessId: business.id,
          firstName: dto.firstName,
          lastName: dto.lastName ?? null,
          email: dto.email,
          phone: dto.phone ?? null,
          passwordHash,
          emailVerified: false,
        },
      });
      customerId = creado.id;
    } catch (e) {
      // Dos registros a la vez con el mismo email: decide la unique de la base.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw emailEnUso();
      throw e;
    }

    const storeName = business.storefrontConfig?.storeName ?? business.name;
    // Quien recibe esto SIEMPRE tiene cuenta (se la acaba de crear) — a
    // diferencia de los mails de pedido, acá el link a "Mi cuenta" es
    // siempre seguro (RequireAuth ya tiene la sesión recién creada, o la
    // pide con returnTo si el click llega desde otro dispositivo).
    const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
    await this.mail.sendWelcome(
      dto.email,
      { storeName, profileUrl: `${frontend}/tienda/${business.subdomain}/perfil` },
      { businessId: business.id, customerId },
    );

    // Logueamos directo (mismo criterio que login()): no tiene sentido pedirle
    // al cliente que reingrese la contraseña que acaba de elegir hace 2 segundos.
    const { token, refreshToken } = await this.issueSession(customerId, 'customer', business.id, deviceInfo);
    return {
      type: 'customer',
      token,
      refreshToken,
      customer: {
        id: customerId, firstName: dto.firstName, lastName: dto.lastName ?? null, email: dto.email,
        avatarUrl: null,
      },
      business: { id: business.id, name: business.name, subdomain: business.subdomain, mode: business.mode },
    };
  }

  /**
   * Código para quien se registra con un email que ya está en la tienda.
   * Nunca dice si el email existe. Es siempre de la cuenta de CLIENTE de este
   * negocio: si esa persona también es del equipo, su acceso al panel no se
   * toca (forgotPassword() busca primero en el equipo, por eso no se usa acá).
   */
  async enviarCodigoDeRegistro(dto: ForgotPasswordDto, businessSlug: string): Promise<void> {
    if (!businessSlug) throw new BadRequestException('Header X-Business-Slug requerido');
    const business = await this.prisma.business.findUnique({
      where: { subdomain: businessSlug },
      include: { storefrontConfig: { select: { storeName: true } } },
    });
    if (!business || business.deletedAt || business.isDemo) return;

    const customer = await this.prisma.customer.findFirst({
      where: { businessId: business.id, email: dto.email, deletedAt: null },
      select: { id: true },
    });
    if (!customer) return;

    const storeName = business.storefrontConfig?.storeName ?? business.name;
    await this.issuePasswordResetToken(dto.email, 'CUSTOMER', business.id, { customerId: customer.id }, storeName, true);
  }

  /**
   * El email ya estaba en la tienda y quien se registra demostró con el código
   * que es suyo: la contraseña que eligió pasa a ser la de esa cuenta y entra.
   * La contraseña llega en el MISMO pedido que el código, nunca antes: así el
   * código que recibe una persona no puede confirmar la que escribió otra.
   * Los datos de la ficha (nombre, teléfono) no se tocan.
   */
  private async entrarConCodigoDeRegistro(
    dto: RegisterDto,
    code: string,
    business: Pick<Business, 'id' | 'name' | 'subdomain' | 'mode'>,
    deviceInfo?: DeviceInfo,
  ): Promise<LoginResponse> {
    const { stored, target } = await this.findValidResetCode(dto.email, code, { userType: 'CUSTOMER', businessId: business.id });
    if (target.kind !== 'CUSTOMER') throw new BadRequestException('Código inválido o expirado');

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    await this.gastarCodigo(stored);
    await this.ponerClaveComprobada(target, stored.email, passwordHash);

    const { customer } = target;
    const storeName = target.business.storefrontConfig?.storeName ?? target.business.name;
    const meta = { businessId: business.id, customerId: customer.id };
    try {
      // Si ya entraba de alguna forma, se le avisa que cambió la contraseña; si era solo una ficha, es una cuenta nueva.
      if (customer.passwordHash || customer.googleId) {
        await this.mail.sendPasswordChanged(stored.email, { storeName }, meta);
      } else {
        const frontend = process.env.FRONTEND_URL ?? 'http://localhost:3001';
        await this.mail.sendWelcome(stored.email, { storeName, profileUrl: `${frontend}/tienda/${business.subdomain}/perfil` }, meta);
      }
    } catch {
      // El aviso es informativo: la cuenta ya quedó lista.
    }

    const { token, refreshToken } = await this.issueSession(customer.id, 'customer', business.id, deviceInfo);
    return {
      type: 'customer',
      token,
      refreshToken,
      customer: { id: customer.id, firstName: customer.firstName, lastName: customer.lastName, email: customer.email, avatarUrl: customer.avatarUrl },
      business: { id: business.id, name: business.name, subdomain: business.subdomain, mode: business.mode },
    };
  }

  // ── Login ─────────────────────────────────────────────────────────────────

  async login(dto: LoginDto, businessSlug?: string, deviceInfo?: DeviceInfo): Promise<LoginResponse | PlatformAdminMfaChallenge | ElegirEspacio> {
    if (businessSlug) {
      const business = await this.prisma.business.findUnique({
        where: { subdomain: businessSlug },
      });
      // deletedAt no nulo = borrado definitivo simulado (RBT — ciclo de vida
      // de suscripciones, 2026-09): mismo mensaje genérico que "no existe" —
      // ni el dueño ni un cliente pueden loguear en una tienda eliminada.
      if (!business || business.deletedAt) throw new UnauthorizedException('Credenciales inválidas');

      // Buscar como member de ESTE negocio primero.
      const member = await this.prisma.member.findFirst({
        where: { email: dto.email, businessId: business.id },
        include: {
          role: { include: { rolePermissions: { include: { permission: true } } } },
        },
      });

      if (member) {
        await this.checkLockout(member.lockedUntil);
        if (!member.passwordHash) {
          await this.fakeVerify(dto.password);
          throw new UnauthorizedException('Credenciales inválidas');
        }

        const valid = await argon2.verify(member.passwordHash, dto.password);
        if (!valid) {
          await this.handleFailedLogin('member', member.id, member.failedLoginAttempts, member.lockedUntil);
          throw new UnauthorizedException('Credenciales inválidas');
        }
        this.assertInvitacionVigente(member);
        this.assertTemporalVigente('member', member);

        await this.prisma.member.update({
          where: { id: member.id },
          data: { failedLoginAttempts: 0, lockedUntil: null, lastAccessAt: new Date() },
        });

        // Alerta de dispositivo nuevo — hallazgo de la auditoría de mails,
        // pedido explícito de Ale. Es una alerta de SEGURIDAD, no una
        // preferencia: a diferencia del resto de los avisos nuevos de esta
        // tanda, NO pasa por NotificationConfig (no debería poder apagarse
        // desde un dispositivo que capaz es justo el atacante) — mismo
        // criterio que password-changed.hbs, que tampoco tiene toggle.
        // Heurística simple (sin comparar contra la SQL en Postgres para no
        // depender de filtros JSON del proveedor): compara ip/userAgent
        // contra las últimas sesiones del member en los últimos 90 días. Si
        // esta es la PRIMERA sesión que se le conoce, no hay nada contra qué
        // comparar — no es "nuevo", es el único, así que no alerta.
        let dispositivoNuevo = false;
        if (deviceInfo?.ip || deviceInfo?.userAgent) {
          const previos = await this.prisma.refreshToken.findMany({
            where: { userId: member.id, userType: 'MEMBER', createdAt: { gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } },
            select: { deviceInfo: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
          });
          const yaVisto = previos.some((r) => {
            const d = r.deviceInfo as { ip?: string | null; userAgent?: string | null } | null;
            return !!d && ((!!deviceInfo?.ip && d.ip === deviceInfo.ip) || (!!deviceInfo?.userAgent && d.userAgent === deviceInfo.userAgent));
          });
          dispositivoNuevo = previos.length > 0 && !yaVisto;
        }

        const token = this.signToken({ sub: member.id, type: 'member', businessId: business.id });
        const refreshToken = await this.createRefreshToken(member.id, 'MEMBER', business.id, deviceInfo);

        if (dispositivoNuevo) {
          this.mail
            .sendSuspiciousLogin(
              member.email,
              {
                memberName: member.name,
                storeName: business.name,
                when: new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'long', timeStyle: 'short' }),
                ip: deviceInfo?.ip ?? null,
              },
              { businessId: business.id },
            )
            .catch((e) => this.logger.warn(`No se pudo mandar la alerta de dispositivo nuevo para ${member.id}: ${e}`));
        }

        return {
          type: 'member',
          token,
          refreshToken,
          member: { id: member.id, name: member.name, email: member.email, status: member.status, hasTempPassword: member.hasTempPassword },
          role: member.role.name,
          permissions: member.role.rolePermissions.map((rp) => rp.permission.code),
          business: { id: business.id, name: business.name, subdomain: business.subdomain, mode: business.mode, industry: business.industry, subrubros: business.subrubros },
        };
      }

      // No es member → buscar como customer de ESTE negocio.
      const customer = await this.prisma.customer.findFirst({
        where: { email: dto.email, businessId: business.id, deletedAt: null },
      });

      if (!customer) {
        // Exactamente la misma respuesta que una contraseña incorrecta
        // (auditoría interna 09/09, verificación 5 de `api.auth`). Hasta acá
        // salía un 403 NO_ACCOUNT_IN_BUSINESS: como una contraseña mala
        // devuelve 401, la diferencia permitía averiguar, probando emails y
        // sin adivinar ninguna contraseña, quién es cliente de qué tienda.
        // Eso es la lista de compradores del negocio, no un dato nuestro.
        //
        // El empujón a registrarse no se pierde: el formulario del storefront
        // lo dice en el mismo mensaje del 401 (se muestra siempre, así que no
        // distingue ningún caso) y el link "Registrate gratis" está fijo
        // debajo. El fakeVerify de arriba iguala también el tiempo de
        // respuesta, que si no delataría lo mismo.
        await this.fakeVerify(dto.password);
        throw new UnauthorizedException('Credenciales inválidas');
      }

      await this.checkLockout(customer.lockedUntil);
      if (!customer.passwordHash) {
        await this.fakeVerify(dto.password);
        throw new UnauthorizedException('Credenciales inválidas');
      }

      const valid = await argon2.verify(customer.passwordHash, dto.password);
      if (!valid) {
        await this.handleFailedLogin('customer', customer.id, customer.failedLoginAttempts, customer.lockedUntil);
        throw new UnauthorizedException('Credenciales inválidas');
      }

      await this.prisma.customer.update({
        where: { id: customer.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });

      const token = this.signToken({ sub: customer.id, type: 'customer', businessId: business.id });
      const refreshToken = await this.createRefreshToken(customer.id, 'CUSTOMER', business.id, deviceInfo);

      return {
        type: 'customer',
        token,
        refreshToken,
        customer: { id: customer.id, firstName: customer.firstName, lastName: customer.lastName, email: customer.email, avatarUrl: customer.avatarUrl },
        business: { id: business.id, name: business.name, subdomain: business.subdomain, mode: business.mode },
      };
    }

    // Login sin slug (apex, orbita.site/login). Precedencia: PRIMERO super admin,
    // después member. El email de un super admin NO es necesariamente único
    // global — alguien del equipo de Órbita puede además ser dueño de su
    // propio negocio con el mismo mail (caso real: Milagros/TeFaltaCalle).
    // Por eso solo se corta acá cuando el admin tiene contraseña seteada de
    // verdad — si nunca la configuró (`passwordHash: null`, cuenta invitada
    // sin completar, o pensada para entrar solo con Google), no hay nada
    // contra qué comparar y cortar acá dejaba a esa persona sin poder
    // loguearse NUNCA como dueña desde el apex, sin importar qué contraseña
    // pusiera. Si el admin SÍ tiene contraseña, la precedencia se mantiene
    // sin cambios: una contraseña incorrecta sigue rechazando ahí mismo, no
    // cae a probar member (no le bajamos la guardia a una cuenta de plataforma
    // real solo porque el mail coincide con el de un negocio).
    const admin = await this.prisma.platformAdmin.findUnique({ where: { email: dto.email } });
    if (admin && admin.isActive && admin.passwordHash) {
      // Los rechazos del super panel quedan en platform_admin_logs (hallazgo
      // `auditoria-acciones-sin-registro`, parte 3): antes un intento contra
      // una cuenta de plataforma no dejaba más rastro que el contador de
      // failed_login_attempts. Se registra ANTES de tirar, con el motivo y el
      // origen, nunca con la contraseña.
      if (admin.lockedUntil && admin.lockedUntil > new Date()) {
        await this.adminLog?.loginFallido({ adminId: admin.id, email: dto.email, motivo: 'bloqueado', ...deviceInfo });
      }
      await this.checkLockout(admin.lockedUntil);

      const valid = await argon2.verify(admin.passwordHash, dto.password);
      if (!valid) {
        await this.handleFailedLogin('platform_admin', admin.id, admin.failedLoginAttempts, admin.lockedUntil);
        await this.adminLog?.loginFallido({ adminId: admin.id, email: dto.email, motivo: 'password', ...deviceInfo });
        throw new UnauthorizedException('Credenciales inválidas');
      }
      this.assertTemporalVigente('platform_admin', admin);

      await this.prisma.platformAdmin.update({
        where: { id: admin.id },
        data: { failedLoginAttempts: 0, lockedUntil: null, lastAccessAt: new Date() },
      });
      await this.adminLog?.loginOk({ adminId: admin.id, via: 'password', ...deviceInfo });

      // Contraseña correcta ≠ sesión todavía — falta el segundo factor
      // (RBT-647). El código viaja por mail; la sesión real la emite
      // verifyPlatformAdminLoginCode() recién cuando lo confirma.
      return this.segundoFactorOSesion(admin, deviceInfo);
    }

    // No es super admin → buscar member por email en cualquier negocio. El
    // mismo email puede ser member de VARIOS negocios a la vez (ej. dueño de
    // uno y vendedor de otro, cada uno con su propia contraseña — el
    // aislamiento entre negocios es a propósito, ver CLAUDE.md § Auth) y acá
    // no hay slug que diga en cuál está intentando entrar. `findFirst` se
    // quedaba con UNO cualquiera (orden no garantizado por Postgres sin
    // `orderBy`) y probaba la contraseña solo contra ESE — con dos negocios,
    // la contraseña correcta del OTRO tiraba "Credenciales inválidas" según
    // qué fila devolviera la base ese día (bug real, encontrado 17/09
    // probando exactamente este escenario). Ahora se prueba contra CADA
    // membresía de ese email.
    const candidatos = await this.prisma.member.findMany({
      where: { email: dto.email },
      include: {
        business: true,
        role: { include: { rolePermissions: { include: { permission: true } } } },
      },
    });
    const conPassword = candidatos.filter((c) => c.passwordHash);

    if (conPassword.length === 0) {
      await this.fakeVerify(dto.password);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // Contra TODAS, no hasta la primera: si la contraseña sirve en más de un
    // espacio, la persona elige a cuál entrar (ver espacios.ts). Los de una
    // misma cuenta comparten el hash, así que se verifica una vez por hash.
    const porHash = new Map<string, boolean>();
    for (const { passwordHash } of conPassword) {
      if (!porHash.has(passwordHash!)) porHash.set(passwordHash!, await argon2.verify(passwordHash!, dto.password));
    }
    const coinciden = conPassword.filter((c) => porHash.get(c.passwordHash!));
    const disponibles = coinciden.filter((c) => this.puedeEntrar(c));
    if (disponibles.length > 1) return this.elegirEntre(await this.vincularEspacios(disponibles));
    // Con uno solo se entra directo. Si ninguno está disponible, los chequeos
    // de abajo dicen por qué (bloqueo, invitación vencida…).
    const member = disponibles[0] ?? coinciden[0];

    if (!member) {
      // Un intento fallido cuenta contra CADA negocio de ese email — no hay
      // forma de saber cuál de los dos quiso, así que los dos acumulan.
      await Promise.all(
        conPassword.map((c) => this.handleFailedLogin('member', c.id, c.failedLoginAttempts, c.lockedUntil)),
      );
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // Recién acá, sobre la membresía que sí coincidió: si ese negocio puntual
    // está bloqueado, gana el bloqueo aunque la contraseña haya sido correcta
    // (mismo criterio que el flujo con slug — ver más arriba).
    await this.checkLockout(member.lockedUntil);
    this.assertInvitacionVigente(member);
    this.assertTemporalVigente('member', member);

    return this.entrarComoMiembro(member, deviceInfo);
  }

  // ── Varios espacios con la misma cuenta (ver espacios.ts) ─────────────────

  /** Un espacio al que se puede entrar ahora mismo: mismos motivos por los que el login rechaza. */
  private puedeEntrar(m: {
    status: string; invitationTokenExpiresAt: Date | null; lockedUntil: Date | null; readOnly?: boolean;
    hasTempPassword: boolean; tempPasswordExpiresAt: Date | null; business: { deletedAt?: Date | null };
  }): boolean {
    if (m.readOnly || m.business.deletedAt) return false;
    if (m.lockedUntil && m.lockedUntil > new Date()) return false;
    return !this.invitacionVencida(m) && !contrasenaTemporalVencida(m);
  }

  /** La sesión de un miembro que ya se identificó, con todo lo que el panel necesita para arrancar. */
  private async entrarComoMiembro(member: MiembroConTodo, deviceInfo?: DeviceInfo): Promise<MemberAuthResponse> {
    await this.prisma.member.update({
      where: { id: member.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastAccessAt: new Date() },
    });
    const { business } = member;
    return {
      type: 'member',
      token: this.signToken({ sub: member.id, type: 'member', businessId: member.businessId }),
      refreshToken: await this.createRefreshToken(member.id, 'MEMBER', member.businessId, deviceInfo),
      member: { id: member.id, name: member.name, email: member.email, status: member.status, hasTempPassword: member.hasTempPassword },
      role: member.role.name,
      permissions: member.role.rolePermissions.map((rp) => rp.permission.code),
      business: {
        id: business.id, name: business.name, subdomain: business.subdomain, mode: business.mode,
        industry: business.industry, subrubros: business.subrubros,
      },
    };
  }

  /** Los espacios para elegir, con el comprobante de que quien pregunta ya se identificó. Sin sesión todavía. */
  private elegirEntre(miembros: MiembroConTodo[], googleId?: string): ElegirEspacio {
    const datos: TicketEspacios = {
      type: 'elegir_espacio',
      m: miembros.map((m) => ({ id: m.id, h: huellaDeClave(m.passwordHash) })),
      ...(googleId ? { g: googleId } : {}),
    };
    return {
      type: 'elegir_espacio',
      ticket: jwt.sign(datos, this.jwtSecret, { expiresIn: TICKET_ESPACIOS_SEGUNDOS }),
      espacios: miembros.map((m) => aEspacio(m.business)),
    };
  }

  /**
   * La misma contraseña sirvió en todos: la persona sabe la de cada uno, así
   * que quedan como una sola cuenta (mismo hash) y puede pasar de uno a otro.
   * Una temporal o una invitación sin aceptar no se tocan: las puso otro.
   */
  private async vincularEspacios<M extends MiembroConTodo>(miembros: M[]): Promise<M[]> {
    const propios = miembros.filter((m) => m.status === 'ACTIVE' && !m.hasTempPassword);
    const hash = propios[0]?.passwordHash;
    if (!hash) return miembros;
    for (const m of propios) {
      if (m.passwordHash === hash) continue;
      // El hash viejo va en el where: si la cambió en este instante, gana el cambio.
      const { count } = await this.prisma.member.updateMany({ where: { id: m.id, passwordHash: m.passwordHash }, data: { passwordHash: hash } });
      if (count === 1) m.passwordHash = hash;
    }
    return miembros;
  }

  /** Segundo paso del login cuando había más de un espacio: entra al que la persona eligió. */
  async elegirEspacio(ticket: string, businessId: string, deviceInfo?: DeviceInfo): Promise<MemberAuthResponse> {
    const vencido = () => new UnauthorizedException('Pasó mucho tiempo. Volvé a iniciar sesión.');
    let datos: TicketEspacios;
    try {
      datos = jwt.verify(ticket, this.jwtSecret) as unknown as TicketEspacios;
    } catch {
      throw vencido();
    }
    if (datos?.type !== 'elegir_espacio' || !Array.isArray(datos.m)) throw vencido();

    const member = await this.prisma.member.findFirst({
      where: { id: { in: datos.m.map((m) => m.id) }, businessId },
      include: MIEMBRO_CON_TODO,
    });
    // Se vuelve a mirar todo: entre la contraseña y la elección pudo cambiar.
    const firmado = datos.m.find((m) => m.id === member?.id);
    if (!member || firmado?.h !== huellaDeClave(member.passwordHash) || !this.puedeEntrar(member)) throw vencido();
    if (datos.g && !member.googleId) await this.prisma.member.update({ where: { id: member.id }, data: { googleId: datos.g } });
    return this.entrarComoMiembro(member, deviceInfo);
  }

  /** Los espacios de la cuenta con la que se está en el panel; siempre incluye el actual, primero. */
  async misEspacios(memberId: string): Promise<{ actual: string; espacios: EspacioDeCuenta[] }> {
    const yo = await this.prisma.member.findUnique({ where: { id: memberId }, include: { business: true } });
    if (!yo) throw new UnauthorizedException('Miembro no encontrado');
    const otros = yo.passwordHash && !yo.hasTempPassword && !yo.readOnly && yo.status === 'ACTIVE'
      ? await this.prisma.member.findMany({
          where: { ...mismaCuenta(yo.email, yo.passwordHash), id: { not: yo.id } },
          include: { business: true },
          orderBy: { createdAt: 'asc' },
          take: 30,
        })
      : [];
    return { actual: yo.businessId, espacios: [aEspacio(yo.business), ...otros.map((m) => aEspacio(m.business))] };
  }

  /** Pasar a otro espacio de la misma cuenta sin volver a poner la contraseña. */
  async cambiarEspacio(memberId: string, businessId: string, deviceInfo?: DeviceInfo): Promise<MemberAuthResponse> {
    const yo = await this.prisma.member.findUnique({
      where: { id: memberId },
      select: { email: true, passwordHash: true, hasTempPassword: true, status: true, readOnly: true },
    });
    const destino = yo?.passwordHash && !yo.hasTempPassword && !yo.readOnly && yo.status === 'ACTIVE'
      ? await this.prisma.member.findFirst({ where: { ...mismaCuenta(yo.email, yo.passwordHash), businessId }, include: MIEMBRO_CON_TODO })
      : null;
    if (!destino) throw new ForbiddenException('Ese espacio no es de esta cuenta.');
    return this.entrarComoMiembro(destino, deviceInfo);
  }

  /**
   * Quien crea otro espacio con un email que ya tiene cuenta pone su
   * contraseña de siempre. Devuelve el miembro del que sale la cuenta, o null
   * si no es correcta. Los fallos cuentan para el bloqueo igual que en el
   * login: si no, esto serviría para probar contraseñas sin límite.
   */
  async verificarCuentaExistente(email: string, password: string): Promise<{ id: string; name: string; passwordHash: string } | null> {
    const cuentas = await this.prisma.member.findMany({
      where: { email, passwordHash: { not: null }, hasTempPassword: false, status: 'ACTIVE', readOnly: false, business: { deletedAt: null } },
      select: { id: true, name: true, passwordHash: true, failedLoginAttempts: true, lockedUntil: true },
      orderBy: { createdAt: 'asc' },
    });
    if (cuentas.length === 0) {
      await this.fakeVerify(password);
      return null;
    }
    const abiertas = cuentas.filter((c) => !c.lockedUntil || c.lockedUntil <= new Date());
    if (abiertas.length === 0) await this.checkLockout(cuentas[0].lockedUntil);

    const porHash = new Map<string, boolean>();
    for (const c of abiertas) {
      const hash = c.passwordHash!;
      if (!porHash.has(hash)) porHash.set(hash, await argon2.verify(hash, password));
      if (porHash.get(hash)) return { id: c.id, name: c.name, passwordHash: hash };
    }
    await Promise.all(abiertas.map((c) => this.handleFailedLogin('member', c.id, c.failedLoginAttempts, c.lockedUntil)));
    return null;
  }

  /**
   * La persona cambió su contraseña en un espacio: vale para todos los de su
   * cuenta, y las sesiones abiertas de los otros se cierran. NO se llama
   * cuando la contraseña la pone otra persona (reseteo o temporal desde
   * Equipo): ahí el espacio queda separado a propósito (ver espacios.ts).
   */
  async propagarClave(origen: { id: string; email: string; hashAnterior: string | null }, passwordHash: string): Promise<void> {
    if (!origen.hashAnterior) return;
    const otros = await this.prisma.member.findMany({
      where: { ...mismaCuenta(origen.email, origen.hashAnterior), id: { not: origen.id } },
      select: { id: true },
    });
    for (const { id } of otros) {
      await this.prisma.member.update({ where: { id }, data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null } });
      await this.revocarOtrasSesiones({ id, userType: 'MEMBER' });
    }
  }

  // ── Refresh token ─────────────────────────────────────────────────────────

  async refresh(
    currentRefreshToken: string,
    deviceInfo?: DeviceInfo,
    businessSlug?: string,
  ): Promise<{ token: string; refreshToken: string }> {
    const tokenHash = this.hashToken(currentRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }

    // Aislamiento cross-tenant (RBT-660): la cookie de refresh vive en
    // `.orbita.site`/`.orbita.local` — el browser la manda a CUALQUIER
    // subdominio de la plataforma, no solo al del negocio dueño del token.
    // `businessSlug` acá viene del Host real del pedido al BFF (no de algo
    // que el cliente pueda mentir libremente — ver refresh.ts), así que si
    // viene y no matchea el negocio del token, cortamos ACÁ, antes de tocar
    // el token. platform_admin (businessId null, identidad cross-tenant)
    // nunca entra acá, igual que en AuthGuard.
    //
    // A propósito 403, no 401: el BFF (refresh.ts) borra la cookie de refresh
    // ante un 401 (asume token inválido/expirado). Acá el token sigue siendo
    // perfectamente válido para SU negocio — lo que falla es el contexto del
    // pedido — así que no corresponde matar la sesión, solo esta llamada.
    if (businessSlug && stored.businessId) {
      const business = await this.prisma.business.findUnique({
        where: { id: stored.businessId },
        select: { subdomain: true },
      });
      if (!business || business.subdomain !== businessSlug) {
        throw new ForbiddenException('Token no válido para este negocio');
      }
    }

    if (stored.revokedAt) {
      // Ventana de gracia SOLO para tokens revocados por rotación: dos pedidos
      // de refresh concurrentes con la misma cookie (p. ej. dos pestañas del
      // panel recargando a la vez) hacen que el segundo encuentre el token ya
      // consumido por el primero. Eso no es un token robado — quien lo
      // presenta demostró tener uno válido hace segundos — así que se le emite
      // un par nuevo en vez de matarle la sesión.
      //
      // Un token revocado por LOGOUT no tiene `replacedAt`, así que nunca
      // entra acá: cerrar sesión sigue siendo inmediato y definitivo.
      const rotadoReciMs = stored.replacedAt ? Date.now() - stored.replacedAt.getTime() : Infinity;
      if (rotadoReciMs > REFRESH_ROTATION_GRACE_MS) {
        // Reuso: un token ya ROTADO que vuelve pasada la gracia. El dueño
        // legítimo tiene el token nuevo, así que quien presenta el viejo es
        // probablemente otro (cookie robada). Se revocan todas las sesiones
        // vivas de ese usuario en ese negocio: el ladrón pierde la suya y el
        // dueño vuelve a loguearse (hallazgo auth-refresh-reuso, auditoría
        // interna 10/09). Un token revocado por logout no es reuso: solo 401.
        if (stored.replacedAt) {
          const { count } = await this.prisma.refreshToken.updateMany({
            where: { userId: stored.userId, userType: stored.userType, businessId: stored.businessId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          this.logger.warn(`Reuso de refresh token rotado (usuario ${stored.userId}): ${count} sesiones revocadas`);
        }
        throw new UnauthorizedException('Refresh token inválido o expirado');
      }
    }

    // Rotación: revocar el actual y emitir uno nuevo. `replacedAt` marca que
    // fue por rotación (no por logout) — ver la ventana de gracia de arriba.
    const ahora = new Date();
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: stored.revokedAt ?? ahora, replacedAt: ahora },
    });

    if (stored.userType === 'MEMBER' && this.prisma.member?.update) {
      await this.prisma.member.update({
        where: { id: stored.userId },
        data: { lastAccessAt: ahora },
      }).catch((e) => this.logger.warn(`No se pudo actualizar lastAccessAt en refresh para member ${stored.userId}: ${e}`));
    }

    const jwtType =
      stored.userType === 'MEMBER' ? 'member' : stored.userType === 'CUSTOMER' ? 'customer' : 'platform_admin';
    const token = this.signToken({ sub: stored.userId, type: jwtType, businessId: stored.businessId ?? undefined });
    const nuevo = await this.crearRefreshToken(stored.userId, stored.userType, stored.businessId, deviceInfo);
    if (stored.userType === 'MEMBER' && stored.businessId && nuevo.id) await this.telefonos?.seguirSesion(stored.businessId, stored.id, nuevo.id);
    if (stored.userType === 'PLATFORM_ADMIN' && nuevo.id) await this.telefonosDelEquipo?.seguirSesion(stored.id, nuevo.id);

    return { token, refreshToken: nuevo.token };
  }

  // (2026-08-18) Versión de sola-lectura de refresh(): NO rota el token ni
  // toca la base — solo dice si el refresh token de panel presentado sigue
  // vivo Y pertenece al negocio de `businessSlug`. La usa
  // /api/auth/has-session (BFF) para decidir si mostrar el atajo "Panel de
  // administrador" en el storefront.
  //
  // Por qué hacía falta: la cookie de refresh de panel vive en dominio ancho
  // (`.orbita.site`, ver bff.ts) — el browser la manda a CUALQUIER
  // subdominio de la plataforma. Antes, has-session solo miraba "¿existe la
  // cookie?", sin chequear de qué negocio era esa sesión — así que un
  // cliente sin ninguna cuenta de dueño, que en algún momento (en ESE mismo
  // navegador) se había logueado como member de OTRO negocio cualquiera,
  // veía el atajo de panel en la tienda de un negocio con el que no tiene
  // ninguna relación. No exponía datos (el refresh real al aterrizar en
  // /panel ya cortaba con 403 por el mismo chequeo de businessSlug que este
  // método reutiliza, ver refresh() arriba, RBT-660) pero mostraba un botón
  // engañoso a quien no correspondía. Mismo criterio de aislamiento
  // cross-tenant que refresh(), sin el efecto secundario de rotar nada.
  async peekPanelSession(refreshToken: string, businessSlug?: string): Promise<boolean> {
    const tokenHash = this.hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!stored || stored.expiresAt < new Date()) return false;
    // Mismo criterio que refresh() (ver la ventana de gracia ahí arriba): un
    // token revocado por ROTACIÓN hace menos de REFRESH_ROTATION_GRACE_MS
    // sigue contando como vivo — sin esto, entrar al panel y a los pocos
    // segundos mirar el storefront (rotación recién disparada, cookie
    // todavía con el token viejo en tránsito) hacía desaparecer el atajo
    // "Panel de administrador" aunque la sesión de panel siguiera perfecta.
    // Un token revocado por LOGOUT no tiene replacedAt, así que nunca entra acá.
    if (stored.revokedAt) {
      const rotadoReciMs = stored.replacedAt ? Date.now() - stored.replacedAt.getTime() : Infinity;
      if (rotadoReciMs > REFRESH_ROTATION_GRACE_MS) return false;
    }
    // Esto es específicamente para el atajo de PANEL — una sesión de
    // customer nunca cuenta acá (aunque comparta el mismo mecanismo de
    // refresh token, no es lo que has-session?channel=panel pregunta).
    if (stored.userType === 'CUSTOMER') return false;
    // platform_admin es cross-tenant a propósito (businessId null) — mismo
    // criterio que refresh(): no se le exige matchear ningún slug.
    if (businessSlug && stored.businessId) {
      const business = await this.prisma.business.findUnique({
        where: { id: stored.businessId },
        select: { subdomain: true },
      });
      if (!business || business.subdomain !== businessSlug) return false;
    }
    return true;
  }

  // ── Logout ────────────────────────────────────────────────────────────────

  // `dispositivo`: el token de notificaciones del teléfono, si se cierra sesión
  // adentro de la app. Ese teléfono deja de recibir los avisos aunque haya
  // quedado atado a otra sesión de la misma persona (dos renovaciones a la vez).
  async logout(refreshToken?: string, dispositivo?: string): Promise<void> {
    if (!refreshToken) return;
    const tokenHash = this.hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (stored && !stored.revokedAt) {
      await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    }
    if (stored && stored.userType === 'MEMBER' && stored.businessId) {
      await this.telefonos?.olvidarSesion({ id: stored.id, memberId: stored.userId, businessId: stored.businessId }, dispositivo);
    }
    if (stored && stored.userType === 'PLATFORM_ADMIN') {
      await this.telefonosDelEquipo?.olvidarSesion({ id: stored.id, adminId: stored.userId }, dispositivo);
    }
  }

  // ── Forgot password ───────────────────────────────────────────────────────
  //
  // Una sola pantalla y un solo código por email sirven a los tres tipos de
  // cuenta. Qué cuenta se restablece lo decide el TOKEN (userType + businessId),
  // no el email: por eso puede haber varios códigos vivos para el mismo email
  // (uno por negocio, o uno de tienda y otro de panel) y cada uno restablece
  // solo lo suyo.
  //
  // Regla general (auditoría de recuperación de contraseña, 09/2026): restablecer
  // NUNCA reactiva ni habilita nada. No emite código —ni lo acepta después—
  // para una cuenta que el login rechazaría por estar inactiva: negocio
  // eliminado, cliente borrado, super admin desactivado, invitación vencida.

  async forgotPassword(dto: ForgotPasswordDto, businessSlug?: string): Promise<void> {
    if (businessSlug) {
      const business = await this.prisma.business.findUnique({ where: { subdomain: businessSlug } });
      if (!business || business.deletedAt) return; // no revelar si el negocio existe

      // Buscar como member, luego como customer de ESE negocio.
      const member = await this.prisma.member.findFirst({ where: { email: dto.email, businessId: business.id } });
      const customer = !member
        ? await this.prisma.customer.findFirst({ where: { email: dto.email, businessId: business.id, deletedAt: null } })
        : null;

      if (!member && !customer) return; // no revelar si el email existe
      if (member && this.invitacionVencida(member)) return; // hay que reinvitar, no restablecer

      const userType = member ? 'MEMBER' : 'CUSTOMER';
      await this.issuePasswordResetToken(dto.email, userType, business.id, {
        memberId: member?.id,
        customerId: customer?.id,
      });
      return;
    }

    // Sin slug (orbita.site/login) — mismo criterio y misma precedencia que
    // login(): PRIMERO el super admin activo con contraseña, después los member.
    // Nunca se busca customer sin slug: un customer siempre pertenece a un
    // negocio específico (no existe "cuenta de plataforma" para clientes del
    // storefront), a diferencia de un dueño que puede no recordar el subdominio
    // de su propia tienda.
    const admin = await this.prisma.platformAdmin.findUnique({ where: { email: dto.email } });
    if (admin && admin.isActive && admin.passwordHash) {
      await this.issuePasswordResetToken(dto.email, 'PLATFORM_ADMIN', null, {});
      return;
    }

    // El mismo email puede ser member de VARIOS negocios (cada uno con su propia
    // contraseña): se emite un código por membresía y cada mail dice de qué
    // tienda es, para que quien lo pide elija cuál restablece. Antes se tomaba
    // una cualquiera (findFirst sin orden) y las demás quedaban sin salida.
    const membresias = await this.prisma.member.findMany({
      where: { email: dto.email },
      include: { business: { include: { storefrontConfig: { select: { storeName: true } } } } },
      take: 10,
    });
    // Los espacios de una misma cuenta comparten la contraseña: un solo código
    // los restablece a todos (ver propagarClave).
    const yaCubiertas = new Set<string>();
    for (const m of membresias) {
      if (m.business.deletedAt || this.invitacionVencida(m)) continue;
      if (m.passwordHash && yaCubiertas.has(m.passwordHash)) continue;
      if (m.passwordHash) yaCubiertas.add(m.passwordHash);
      await this.issuePasswordResetToken(
        dto.email,
        'MEMBER',
        m.businessId,
        { memberId: m.id },
        // Con una sola contraseña para todos no hay nada que distinguir.
        membresias.some((otro) => otro.id !== m.id && !(otro.passwordHash && otro.passwordHash === m.passwordHash)) ? (m.business.storefrontConfig?.storeName ?? m.business.name) : undefined,
      );
    }
  }

  // PENDING con la invitación vencida: el dueño tiene que reinvitar; recuperar
  // la contraseña no puede saltear ese vencimiento (mismo criterio que
  // assertInvitacionVigente() en el login).
  private invitacionVencida(member: { status: string; invitationTokenExpiresAt: Date | null }): boolean {
    return member.status === 'PENDING' && (!member.invitationTokenExpiresAt || member.invitationTokenExpiresAt < new Date());
  }

  /**
   * El primer ingreso de un dueño que creó su tienda por WhatsApp (marketing/whatsapp-ventas/alta): un código de
   * restablecer contraseña que viaja en un link por WhatsApp en vez de por mail, y que dura `horas` en vez de 15
   * minutos (decisión D4). Sigue valiendo el tope de intentos de siempre (MAX_RESET_CODE_ATTEMPTS), así que adivinarlo
   * no es práctico aunque dure más. Pedir uno nuevo anula los anteriores de WhatsApp de esa cuenta. Usarlo NO marca el
   * email como verificado (ver resetPassword).
   */
  async crearAccesoPorWhatsapp(memberId: string, businessId: string, horas = 72): Promise<{ email: string; code: string }> {
    const member = await this.prisma.member.findFirst({ where: { id: memberId, businessId }, select: { email: true } });
    if (!member) throw new BadRequestException('No se encontró la cuenta');
    await this.prisma.passwordResetToken.updateMany({
      where: { email: member.email, businessId, porWhatsapp: true, usedAt: null },
      data: { usedAt: new Date() },
    });
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.passwordResetToken.create({
      data: {
        codeHash: this.hashToken(code),
        email: member.email,
        userType: 'MEMBER',
        businessId,
        porWhatsapp: true,
        expiresAt: new Date(Date.now() + horas * 60 * 60 * 1000),
      },
    });
    return { email: member.email, code };
  }

  private async issuePasswordResetToken(
    email: string,
    userType: 'MEMBER' | 'CUSTOMER' | 'PLATFORM_ADMIN',
    businessId: string | null,
    destinatario: { memberId?: string; customerId?: string },
    storeName?: string,
    enRegistro = false,
  ): Promise<void> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const codeHash = this.hashToken(code);

    await this.prisma.passwordResetToken.create({
      data: {
        codeHash,
        email,
        userType,
        businessId,
        expiresAt: new Date(Date.now() + RESET_CODE_TTL_MS),
      },
    });

    // Sin await a propósito (auditoría interna 09/09, verificación 5): esperar
    // al SMTP hacía que "olvidé mi contraseña" tardara segundos con un email
    // real y milisegundos con uno inexistente, revelando cuáles existen aunque
    // los dos devuelvan la misma respuesta. Además, un fallo del proveedor
    // terminaba en un 500 que también los distinguía. El código ya quedó
    // guardado antes de esta línea, así que reintentar desde el front funciona.
    void this.mail
      .sendPasswordReset(
        email,
        { code, expiresIn: '15 minutos', ...(storeName ? { storeName } : {}), ...(enRegistro ? { enRegistro } : {}) },
        { ...(businessId ? { businessId } : {}), ...destinatario },
      )
      .catch((e: unknown) => {
        this.logger.error(`No se pudo enviar el código de recuperación (${userType}${businessId ? `, negocio ${businessId}` : ''}): ${e instanceof Error ? e.message : e}`);
      });
  }

  // ── Verificar código (sin consumirlo) ───────────────────────────────────────
  // Le permite al frontend confirmar el código ANTES de pedir la contraseña
  // nueva, sin gastarlo — el consumo real (usedAt) pasa recién en resetPassword().

  async verifyResetCode(dto: VerifyResetCodeDto): Promise<void> {
    await this.findValidResetCode(dto.email, dto.code);
  }

  /**
   * Busca, entre los códigos vigentes de `email` (no usados, no vencidos, con
   * intentos disponibles), el que coincide con `code`, y verifica que la
   * cuenta a la que apunta siga vigente. Se comparan TODOS los vivos y no solo
   * el más reciente: con un solo email pueden coexistir códigos de distintos
   * negocios, y pedir uno nuevo (o que alguien lo pida por vos) no tiene que
   * invalidar el anterior.
   *
   * Si ninguno coincide, suma un intento a cada uno de los comparados (no se
   * puede buscar directo por hash: el código no es @unique, ver el schema) y,
   * superado el límite, quedan invalidados. No marca `usedAt` — eso es
   * responsabilidad de quien lo usa (ver gastarCodigo()).
   *
   * Con `soloDe`, valen únicamente los códigos de ese tipo de cuenta y negocio.
   */
  private async findValidResetCode(email: string, code: string, soloDe?: { userType: 'CUSTOMER'; businessId: string }) {
    const vivos = await this.prisma.passwordResetToken.findMany({
      where: { email, ...soloDe, usedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: MAX_RESET_CODE_ATTEMPTS } },
      orderBy: { createdAt: 'desc' },
    });
    if (vivos.length === 0) throw new BadRequestException('Código inválido o expirado');

    const hash = this.hashToken(code);
    const stored = vivos.find((t) => t.codeHash === hash);
    if (!stored) {
      await this.prisma.passwordResetToken.updateMany({
        where: { id: { in: vivos.map((t) => t.id) } },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Código inválido o expirado');
    }

    const target = await this.resolverCuentaAReestablecer(stored);
    if (!target) throw new BadRequestException('Código inválido o expirado');
    return { stored, target };
  }

  // La cuenta que ese código restablece, o null si ya no corresponde: negocio
  // eliminado, miembro/cliente borrado, invitación vencida, super admin
  // desactivado. Mismas condiciones que login(), para que un reset nunca deje
  // entrar a quien el login rechazaría (ni por eso mismo lo "reactive").
  private async resolverCuentaAReestablecer(stored: { email: string; userType: string; businessId: string | null }) {
    if (stored.userType === 'PLATFORM_ADMIN') {
      const admin = await this.prisma.platformAdmin.findUnique({ where: { email: stored.email } });
      return admin && admin.isActive ? ({ kind: 'PLATFORM_ADMIN', admin } as const) : null;
    }
    if (!stored.businessId) return null;
    const business = await this.prisma.business.findUnique({
      where: { id: stored.businessId },
      include: { storefrontConfig: { select: { storeName: true } } },
    });
    if (!business || business.deletedAt) return null;

    if (stored.userType === 'MEMBER') {
      const member = await this.prisma.member.findFirst({ where: { email: stored.email, businessId: business.id } });
      return member && !this.invitacionVencida(member) ? ({ kind: 'MEMBER', member, business } as const) : null;
    }
    if (stored.userType === 'CUSTOMER') {
      const customer = await this.prisma.customer.findFirst({ where: { email: stored.email, businessId: business.id, deletedAt: null } });
      return customer ? ({ kind: 'CUSTOMER', customer, business } as const) : null;
    }
    return null;
  }

  // ── Reset password ────────────────────────────────────────────────────────

  async resetPassword(dto: ResetPasswordDto): Promise<{ userType: 'MEMBER' | 'CUSTOMER' | 'PLATFORM_ADMIN' }> {
    const { stored, target } = await this.findValidResetCode(dto.email, dto.code);

    const passwordHash = await argon2.hash(dto.newPassword, { type: argon2.argon2id });
    await this.gastarCodigo(stored);

    // Después de restablecer se cierran TODAS las sesiones de la cuenta, sin
    // preservar ninguna: quien restablece por el link no tiene sesión (o la
    // tiene alguien más, que es justamente el caso que se quiere cortar).
    // Hallazgo `cambio-clave-sin-cerrar-sesiones` (auditoría interna 09/09).
    // Haber recibido el código en el mail prueba que controla el email, así que
    // se lo marca verificado (igual que hace aceptar la invitación).
    let cambiado: { memberId?: string; customerId?: string } = {};
    if (target.kind === 'MEMBER') {
      const { member } = target;
      // hasTempPassword se apaga (y su vencimiento con él): crear la definitiva
      // por este camino ES el cambio que la marca pedía. Un miembro que todavía
      // estaba PENDING (invitación vigente) queda activo: sin esto quedaba en un
      // limbo, porque aceptar la invitación exige la contraseña temporal.
      await this.prisma.member.update({
        where: { id: member.id },
        data: {
          passwordHash, hasTempPassword: false, tempPasswordExpiresAt: null, failedLoginAttempts: 0, lockedUntil: null,
          // Un código que llegó por WhatsApp (alta por WhatsApp) prueba que tiene el teléfono, no el email.
          ...(stored.porWhatsapp ? {} : { emailVerified: true, emailVerifyDueAt: null }),
          ...(member.status === 'PENDING' ? { status: 'ACTIVE' as const, invitationToken: null, invitationTokenExpiresAt: null } : {}),
        },
      });
      await this.revocarOtrasSesiones({ id: member.id, userType: 'MEMBER' });
      // Una temporal no vincula nada; con la propia, el cambio vale para todos sus espacios.
      if (!member.hasTempPassword) await this.propagarClave({ id: member.id, email: member.email, hashAnterior: member.passwordHash }, passwordHash);
      cambiado = { memberId: member.id };
    } else if (target.kind === 'CUSTOMER') {
      await this.ponerClaveComprobada(target, stored.email, passwordHash);
      cambiado = { customerId: target.customer.id };
    } else {
      const { admin } = target;
      await this.prisma.platformAdmin.update({
        where: { id: admin.id },
        data: { passwordHash, hasTempPassword: false, tempPasswordExpiresAt: null, failedLoginAttempts: 0, lockedUntil: null, emailVerified: true },
      });
      await this.revocarOtrasSesiones({ id: admin.id, userType: 'PLATFORM_ADMIN' });
      await this.adminLog?.contrasenaRestablecida({ adminId: admin.id });
    }

    // Aviso de seguridad al dueño de la cuenta. Best-effort: si el mail falla,
    // la contraseña ya se cambió y el flujo no se rompe.
    try {
      if (target.kind === 'PLATFORM_ADMIN') {
        await this.mail.sendPasswordChanged(stored.email, { storeName: 'Órbita' });
      } else {
        const { business } = target;
        const storeName = business.storefrontConfig?.storeName ?? business.name;
        await this.mail.sendPasswordChanged(stored.email, { storeName }, { businessId: business.id, ...cambiado });
      }
    } catch {
      // nada — el aviso es informativo, no puede voltear el reset
    }

    return { userType: stored.userType as 'MEMBER' | 'CUSTOMER' | 'PLATFORM_ADMIN' };
  }

  /**
   * El código se gasta de forma atómica ANTES de tocar la cuenta: dos pedidos
   * simultáneos con el mismo código pasaban los dos por findValidResetCode y
   * los dos cambiaban la contraseña. Con el updateMany condicionado, solo uno
   * ve count 1. Y al gastarlo se invalidan también los otros códigos vivos de
   * ESA misma cuenta.
   */
  private async gastarCodigo(stored: Pick<PasswordResetToken, 'id' | 'email' | 'userType' | 'businessId'>): Promise<void> {
    const { count } = await this.prisma.passwordResetToken.updateMany({
      where: { id: stored.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (count === 0) throw new BadRequestException('Código inválido o expirado');
    await this.prisma.passwordResetToken.updateMany({
      where: { email: stored.email, userType: stored.userType, businessId: stored.businessId, usedAt: null },
      data: { usedAt: new Date() },
    });
  }

  /**
   * La contraseña nueva de un cliente que comprobó su email con un código ya
   * gastado. Cierra todas sus sesiones. Si nadie había comprobado este email,
   * los accesos que ya tenía la cuenta no siguen: tampoco el de Google, que se
   * vuelve a vincular al entrar. El email va en el where: si cambió mientras
   * tanto, el código era de otro.
   */
  private async ponerClaveComprobada(
    target: { customer: { id: string; emailProvenAt: Date | null }; business: { id: string } },
    email: string,
    passwordHash: string,
  ): Promise<void> {
    const { count } = await this.prisma.customer.updateMany({
      where: { id: target.customer.id, businessId: target.business.id, email, deletedAt: null },
      data: {
        passwordHash, failedLoginAttempts: 0, lockedUntil: null, emailVerified: true, emailProvenAt: new Date(),
        ...(target.customer.emailProvenAt ? {} : { googleId: null }),
      },
    });
    if (count === 0) throw new BadRequestException('Código inválido o expirado');
    await this.revocarOtrasSesiones({ id: target.customer.id, userType: 'CUSTOMER' });
  }

  // ── Google OAuth ──────────────────────────────────────────────────────────
  // Mismo criterio de aislamiento que login()/register() con password: el
  // storefront resuelve SIEMPRE contra customer de ESE businessId; el apex
  // resuelve SIEMPRE contra member global, y nunca crea negocio ni member.

  async googleLoginStorefront(identity: GoogleIdentity, businessSlug: string): Promise<LoginResponse> {
    const business = await this.prisma.business.findUnique({ where: { subdomain: businessSlug } });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if (business.isDemo) throw errorDemo();

    let customer = await this.prisma.customer.findFirst({
      where: { businessId: business.id, googleId: identity.googleId, deletedAt: null },
    });
    if (!customer) {
      customer = await this.prisma.customer.findFirst({
        where: { businessId: business.id, email: identity.email, deletedAt: null },
      });
    }

    if (customer) {
      // Vincula, nunca duplica.
      await this.asegurarCuentaConGoogle(business.id, customer, identity);
    } else {
      customer = await this.prisma.customer.create({
        data: {
          businessId: business.id,
          firstName: identity.firstName,
          lastName: identity.lastName,
          email: identity.email,
          googleId: identity.googleId,
          emailVerified: true,
          emailProvenAt: new Date(),
        },
      });
    }

    const { token, refreshToken } = await this.issueSession(customer.id, 'customer', business.id);
    return {
      type: 'customer',
      token,
      refreshToken,
      customer: { id: customer.id, firstName: customer.firstName, lastName: customer.lastName, email: customer.email, avatarUrl: customer.avatarUrl },
      business: { id: business.id, name: business.name, subdomain: business.subdomain, mode: business.mode },
    };
  }

  // Devuelve null si no existe member (nunca crea negocio ni member acá — el
  // controller traduce eso en el mensaje "no tenés negocio, hacé onboarding").
  /**
   * Google comprueba el email de quien entra. Si es el de la cuenta, queda
   * vinculada y comprobada. La primera vez que se comprueba (o si la cuenta
   * estaba vinculada a otra cuenta de Google), los demás accesos dejan de
   * valer: se borra la contraseña y se cierran las sesiones. Quien quiera
   * volver a tener contraseña la crea con el código por email.
   */
  private async asegurarCuentaConGoogle(
    businessId: string,
    customer: { id: string; email: string | null; googleId: string | null; passwordHash: string | null; emailProvenAt: Date | null },
    identity: GoogleIdentity,
  ): Promise<void> {
    // Entró por su vínculo, pero la cuenta usa otro email: de ese, Google no dice nada.
    if (customer.email !== identity.email) return;
    const mismaIdentidad = customer.googleId === identity.googleId;
    if (mismaIdentidad && customer.emailProvenAt) return;

    const otraIdentidad = !!customer.googleId && !mismaIdentidad;
    const soloDesdeAhora = otraIdentidad || !customer.emailProvenAt;
    // El email va en el where: si cambió mientras tanto, lo que comprobó Google ya no es de esta cuenta.
    const { count } = await this.prisma.customer.updateMany({
      where: { id: customer.id, businessId, email: identity.email, deletedAt: null },
      data: {
        googleId: identity.googleId, emailVerified: true, emailProvenAt: new Date(),
        ...(soloDesdeAhora ? { passwordHash: null, failedLoginAttempts: 0, lockedUntil: null } : {}),
      },
    });
    if (count === 0) throw new ConflictException('Tu cuenta cambió mientras ingresabas. Probá de nuevo.');
    // Sin otra forma de entrar no había sesiones de nadie más.
    if (soloDesdeAhora && (otraIdentidad || customer.passwordHash)) {
      await this.revocarOtrasSesiones({ id: customer.id, userType: 'CUSTOMER' });
    }
  }

  async googleLoginApex(identity: GoogleIdentity): Promise<LoginResponse | PlatformAdminMfaChallenge | ElegirEspacio | null> {
    // Precedencia (igual que login por password): PRIMERO super admin.
    let admin = await this.prisma.platformAdmin.findUnique({ where: { googleId: identity.googleId } });
    if (!admin) {
      admin = await this.prisma.platformAdmin.findUnique({ where: { email: identity.email } });
    }
    if (admin && admin.isActive) {
      // Vincula el googleId en el primer login con Google; nunca pisa uno existente.
      await this.prisma.platformAdmin.update({
        where: { id: admin.id },
        data: {
          ...(admin.googleId ? {} : { googleId: identity.googleId, emailVerified: true }),
          lastAccessAt: new Date(),
        },
      });
      // Sin IP ni user-agent: el callback de Google no arma DeviceInfo (la
      // sesión real, con su origen, la emite el segundo factor).
      await this.adminLog?.loginOk({ adminId: admin.id, via: 'google' });
      // Mismo segundo factor que el login por password (RBT-647) — si no,
      // Google sería una forma de esquivar el 2FA.
      return this.segundoFactorOSesion(admin);
    }

    // Todos los espacios de esa cuenta de Google o de ese email (Google ya
    // comprobó que es suyo): con más de uno, elige a cuál entrar.
    const miembros = await this.prisma.member.findMany({
      where: { OR: [{ googleId: identity.googleId }, { email: identity.email }] },
      include: MIEMBRO_CON_TODO,
      orderBy: { createdAt: 'asc' },
    });
    if (miembros.length === 0) return null;
    // El bloqueo es por intentos de contraseña: con Google no cuenta.
    const disponibles = miembros.filter((m) => this.puedeEntrar({ ...m, lockedUntil: null }));
    if (disponibles.length > 1) return this.elegirEntre(disponibles, identity.googleId);

    // Sin ninguno disponible se entra como hasta ahora: primero el vinculado a Google.
    const member = disponibles[0] ?? miembros.find((m) => m.googleId === identity.googleId) ?? miembros[0];
    if (!member.googleId) await this.prisma.member.update({ where: { id: member.id }, data: { googleId: identity.googleId } });
    return this.entrarComoMiembro(member);
  }

  // ── Demo pública (demo.orbita.site) ──────────────────────────────────────
  // Sesión anónima del panel de la demo: un access token del miembro
  // `readOnly` del negocio demo, SIN refresh token. No pasa por la cookie de
  // refresh del panel (vive en todo .orbita.site): si un dueño real prueba la
  // demo, su propia sesión queda intacta. Cuando el token vence, el frontend
  // vuelve a pedir uno acá. Todo lo que no sea lectura lo corta DemoGuard.
  //
  // La demo tiene varias tiendas (DEMO_SLUGS): el Invitado es el de la tienda
  // que pide (`slug`); sin slug o con uno que no es de la demo, el de
  // DEMO_SLUG_PANEL (lo que mandaba el frontend antes de que hubiera dos). El
  // panel es siempre el de DEMO_SLUG_PANEL.
  async demoSession(canal: 'panel' | 'customer' = 'panel', slug?: string): Promise<DemoSessionResponse | DemoCustomerSessionResponse> {
    if (canal === 'customer') {
      return this.demoSessionCliente((DEMO_SLUGS as readonly string[]).includes(slug ?? '') ? slug! : DEMO_SLUG_PANEL);
    }
    const member = await this.prisma.member.findFirst({
      where: { readOnly: true, business: { isDemo: true, deletedAt: null, subdomain: DEMO_SLUG_PANEL } },
      include: {
        role: { include: { rolePermissions: { include: { permission: true } } } },
        business: { select: { id: true, name: true, subdomain: true, mode: true } },
      },
    });
    if (!member) throw new NotFoundException('La demo no está disponible');

    // Respaldo de la tarea nocturna: si las fechas quedaron atrasadas (más de
    // media hora), se ponen al día antes de que el visitante vea el dashboard.
    // Un fallo acá no puede dejar a nadie afuera de la demo.
    await this.demoFechas?.ponerAlDia().catch((e) => this.logger.warn(`No se pudieron poner al día las fechas de la demo: ${e}`));

    return {
      type: 'member',
      demo: true,
      token: this.signToken({ sub: member.id, type: 'member', businessId: member.businessId }),
      member: { id: member.id, name: member.name, email: member.email, status: member.status, hasTempPassword: false },
      role: member.role.name,
      permissions: member.role.rolePermissions.map((rp) => rp.permission.code),
      business: member.business,
    };
  }

  // Tienda demo: el visitante entra ya "logueado" como el cliente Invitado
  // (sembrado, con pedidos), sin contraseña ni refresh token. Solo lectura:
  // AuthGuard marca readOnly a todo cliente de un negocio demo y DemoGuard le
  // corta las escrituras; lo que "compra" vive en su navegador.
  private async demoSessionCliente(slug: string): Promise<DemoCustomerSessionResponse> {
    const customer = await this.prisma.customer.findFirst({
      where: { email: EMAIL_INVITADO_DEMO, deletedAt: null, business: { isDemo: true, deletedAt: null, subdomain: slug } },
      include: { business: { select: { id: true, name: true, subdomain: true, mode: true } } },
    });
    if (!customer) throw new NotFoundException('La demo no está disponible');
    return {
      type: 'customer',
      demo: true,
      token: this.signToken({ sub: customer.id, type: 'customer', businessId: customer.businessId }),
      customer: { id: customer.id, firstName: customer.firstName, lastName: customer.lastName, email: customer.email, avatarUrl: customer.avatarUrl ?? null },
      business: customer.business,
    };
  }

  async issueSession(
    userId: string,
    type: 'member' | 'customer',
    businessId: string,
    deviceInfo?: DeviceInfo,
  ): Promise<{ token: string; refreshToken: string }> {
    if (type === 'member' && this.prisma.member?.update) {
      await this.prisma.member.update({
        where: { id: userId },
        data: { lastAccessAt: new Date() },
      }).catch((e) => this.logger.warn(`No se pudo actualizar lastAccessAt en issueSession para member ${userId}: ${e}`));
    }
    const token = this.signToken({ sub: userId, type, businessId });
    const refreshToken = await this.createRefreshToken(userId, type === 'member' ? 'MEMBER' : 'CUSTOMER', businessId, deviceInfo);
    return { token, refreshToken };
  }

  // Arma la sesión + respuesta de un super admin (password o Google). Sin
  // `business`: no pertenece a ningún negocio; el refresh token va con
  // businessId null (ver createRefreshToken).
  private async buildPlatformAdminResponse(admin: {
    id: string;
    name: string;
    email: string;
    role: string;
    hasTempPassword?: boolean;
    permisos?: string[] | null;
  }, deviceInfo?: DeviceInfo): Promise<PlatformAdminAuthResponse> {
    const token = this.signToken({ sub: admin.id, type: 'platform_admin' });
    const refreshToken = await this.createRefreshToken(admin.id, 'PLATFORM_ADMIN', null, deviceInfo);
    return {
      type: 'platform_admin',
      token,
      refreshToken,
      admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role, hasTempPassword: admin.hasTempPassword ?? false, permisos: admin.permisos ?? [] },
    };
  }

  // ── Segundo factor del login de platform admin (RBT-647) ───────────────────

  /**
   * Comodidad SOLO de desarrollo: que el super panel no pida el código de mail en la máquina de
   * quien desarrolla. Doble candado: NUNCA en producción (se corta antes de mirar la variable) y
   * solo con PLATFORM_ADMIN_SIN_CODIGO=true, que no está en deploy/env-vars.yaml ni en
   * .env.example: se escribe a mano en el .env local.
   */
  private get omitirSegundoFactorEnDesarrollo(): boolean {
    if (this.config.get<string>('NODE_ENV') === 'production') return false;
    return this.config.get<string>('PLATFORM_ADMIN_SIN_CODIGO') === 'true';
  }

  /**
   * Lo que sigue a una contraseña (o Google) correcta de un platform admin: el desafío del código de
   * mail, o la sesión directa si el atajo de desarrollo está activo.
   */
  private async segundoFactorOSesion(
    admin: { id: string; name: string; email: string; role: string; personalEmail?: string | null; hasTempPassword?: boolean; permisos?: string[] | null },
    deviceInfo?: DeviceInfo,
  ): Promise<PlatformAdminMfaChallenge | PlatformAdminAuthResponse> {
    if (this.omitirSegundoFactorEnDesarrollo) {
      this.logger.warn(`PLATFORM_ADMIN_SIN_CODIGO activo: ${admin.email} entra al super panel sin código (solo desarrollo)`);
      return this.buildPlatformAdminResponse(admin, deviceInfo);
    }
    // La cuenta de demostración (rol REVISOR) entra sin el código: quien revisa la app en App Store o Google Play
    // no tiene ese correo. No le baja la guardia a nadie más: es el único rol que pasa por acá, y con su sesión
    // la API no le deja leer ni tocar nada real (AuthGuard, @AbiertoAlRevisor).
    if (admin.role === 'REVISOR') {
      return this.buildPlatformAdminResponse(admin, deviceInfo);
    }
    await this.issuePlatformAdminLoginCode(admin.id, admin.email, deviceInfo, admin.personalEmail);
    return { type: 'platform_admin_mfa_required', email: admin.email };
  }

  private async issuePlatformAdminLoginCode(adminId: string, email: string, deviceInfo?: DeviceInfo, personalEmail?: string | null): Promise<void> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const codeHash = this.hashToken(code);
    const creado = await this.prisma.platformAdminLoginCode.create({
      data: { adminId, codeHash, expiresAt: new Date(Date.now() + PLATFORM_ADMIN_CODE_TTL_MS) },
    });
    await this.mail.sendPlatformAdminLoginCode(email, { code, expiresIn: '10 minutos' });
    // Si la cuenta tiene un correo personal, el mismo código viaja también ahí (quien no tiene a mano el correo
    // de la cuenta puede entrar igual). Best-effort: el envío principal ya salió y no se repite por esto.
    if (personalEmail && personalEmail.toLowerCase() !== email.toLowerCase()) {
      try {
        await this.mail.sendPlatformAdminLoginCode(personalEmail, { code, expiresIn: '10 minutos' });
      } catch (e) {
        this.logger.warn(`No se pudo mandar el código de acceso al correo personal del admin ${adminId}: ${e}`);
      }
    }
    // Recién después del mail: si Resend tira, el código no llegó a nadie y
    // no hay "enviado" que registrar. Va el id de la fila, nunca el código.
    await this.adminLog?.segundoFactor({ adminId, resultado: 'enviado', codeId: creado.id, ...deviceInfo });
  }

  // Confirma el código y recién acá emite la sesión real. `email` (no un id)
  // porque el cliente solo tiene el email en este punto — el challenge de
  // login() nunca reveló el id del admin.
  //
  // Cada rechazo queda en platform_admin_logs con su motivo (hallazgo
  // `auditoria-acciones-sin-registro`, parte 3) — al cliente le llega siempre
  // el mismo 401 genérico, el detalle es solo para el panel de logs.
  async verifyPlatformAdminLoginCode(email: string, code: string, deviceInfo?: DeviceInfo): Promise<PlatformAdminAuthResponse> {
    const admin = await this.prisma.platformAdmin.findUnique({ where: { email } });
    if (!admin || !admin.isActive) {
      await this.adminLog?.segundoFactor({ adminId: admin?.id, email, resultado: 'fallido', motivo: admin ? 'admin_inactivo' : 'sin_codigo', ...deviceInfo });
      throw new UnauthorizedException('Código inválido o expirado');
    }

    const stored = await this.prisma.platformAdminLoginCode.findFirst({
      where: { adminId: admin.id, usedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!stored) {
      await this.adminLog?.segundoFactor({ adminId: admin.id, resultado: 'fallido', motivo: 'sin_codigo', ...deviceInfo });
      throw new UnauthorizedException('Código inválido o expirado');
    }
    if (stored.attempts >= MAX_PLATFORM_ADMIN_CODE_ATTEMPTS) {
      await this.adminLog?.segundoFactor({ adminId: admin.id, resultado: 'bloqueado', codeId: stored.id, ...deviceInfo });
      throw new UnauthorizedException('Código inválido o expirado');
    }
    if (stored.expiresAt < new Date()) {
      await this.adminLog?.segundoFactor({ adminId: admin.id, resultado: 'fallido', motivo: 'vencido', codeId: stored.id, ...deviceInfo });
      throw new UnauthorizedException('Código inválido o expirado');
    }

    if (stored.codeHash !== this.hashToken(code)) {
      await this.prisma.platformAdminLoginCode.update({
        where: { id: stored.id },
        data: { attempts: { increment: 1 } },
      });
      // El intento que agota el cupo se registra como bloqueo, no como un
      // fallo más: es el momento en que el código dejó de servir.
      const agotado = stored.attempts + 1 >= MAX_PLATFORM_ADMIN_CODE_ATTEMPTS;
      await this.adminLog?.segundoFactor(
        agotado
          ? { adminId: admin.id, resultado: 'bloqueado', codeId: stored.id, ...deviceInfo }
          : { adminId: admin.id, resultado: 'fallido', motivo: 'incorrecto', codeId: stored.id, ...deviceInfo },
      );
      throw new UnauthorizedException('Código inválido o expirado');
    }

    await this.prisma.platformAdminLoginCode.update({ where: { id: stored.id }, data: { usedAt: new Date() } });
    await this.adminLog?.segundoFactor({ adminId: admin.id, resultado: 'verificado', codeId: stored.id, ...deviceInfo });
    return this.buildPlatformAdminResponse(admin, deviceInfo);
  }

  // ── Accept invitation ─────────────────────────────────────────────────────

  // Datos públicos de una invitación PENDIENTE, para que la pantalla de
  // aceptar salude con nombre (tienda, rol, invitado) antes de pedir la
  // contraseña. Solo responde con token válido y vigente: con un token
  // inválido no se filtra nada de nada.
  async invitationInfo(token: string): Promise<{ storeName: string; roleName: string; memberName: string; email: string; expiresAt: string }> {
    const member = await this.prisma.member.findUnique({
      where: { invitationToken: token },
      include: {
        business: { select: { name: true, storefrontConfig: { select: { storeName: true } }, posConfig: { select: { businessId: true } } } },
        role: { select: { name: true } },
      },
    });
    if (!member || member.status !== 'PENDING' || !member.hasTempPassword) {
      throw new BadRequestException('Invitación inválida o ya aceptada');
    }
    if (!member.invitationTokenExpiresAt || member.invitationTokenExpiresAt < new Date()) {
      throw new BadRequestException('La invitación expiró, pedí que te reinviten');
    }
    return {
      storeName: member.business.storefrontConfig?.storeName ?? member.business.name,
      roleName: member.business.posConfig ? nombreDelRol(member.role.name) : member.role.name,
      memberName: member.name,
      email: member.email,
      expiresAt: member.invitationTokenExpiresAt.toISOString(),
    };
  }

  async acceptInvitation(dto: AcceptInvitationDto): Promise<{ token: string; refreshToken: string; member: object; business: object }> {
    const member = await this.prisma.member.findUnique({
      where: { invitationToken: dto.token },
      include: { business: { select: { id: true, name: true, subdomain: true } } },
    });

    if (!member || member.status !== 'PENDING' || !member.hasTempPassword) {
      throw new BadRequestException('Invitación inválida o ya aceptada');
    }
    if (!member.invitationTokenExpiresAt || member.invitationTokenExpiresAt < new Date()) {
      throw new BadRequestException('La invitación expiró, pedí que te reinviten');
    }

    const passwordHash = await argon2.hash(dto.newPassword, { type: argon2.argon2id });

    const activatedMember = await this.prisma.member.update({
      where: { id: member.id },
      data: {
        passwordHash,
        status: 'ACTIVE',
        hasTempPassword: false,
        tempPasswordExpiresAt: null,
        invitationToken: null,
        invitationTokenExpiresAt: null,
        emailVerified: true,
      },
    });

    const token = this.signToken({ sub: member.id, type: 'member', businessId: member.businessId });
    const refreshToken = await this.createRefreshToken(member.id, 'MEMBER', member.businessId);

    return {
      token,
      refreshToken,
      member: { id: activatedMember.id, name: activatedMember.name, email: activatedMember.email, status: activatedMember.status },
      // El subdominio va para que la pantalla de aceptar redirija directo al
      // panel del negocio (la cookie de refresh ya quedó compartida en
      // .orbita.site, así que el panel rearma la sesión solo al aterrizar).
      business: { name: member.business.name, subdomain: member.business.subdomain },
    };
  }

  // ── /me ───────────────────────────────────────────────────────────────────

  // getMe() solo se llama desde GET /auth/me (auth.controller.ts), que no tiene
  // @Public() — pasa siempre por AuthGuard, que ya validó JWT + businessId (ver
  // auth.guard.ts) antes de poblar `ctx`. Por eso buscar por id acá es seguro:
  // memberId/customerId y businessId ya son un par verificado, no datos crudos
  // del cliente.
  async getMe(ctx: AuthContext): Promise<object> {
    if (ctx.type === 'member') {
      const member = await this.prisma.member.findUnique({
        where: { id: ctx.memberId },
        include: {
          business: true,
          role: { include: { rolePermissions: { include: { permission: true } } } },
        },
      });
      if (!member) throw new UnauthorizedException('Miembro no encontrado');

      return {
        type: 'member',
        // hasTempPassword también acá: /me rearma la sesión del panel en cada
        // carga, y el guard del panel lo necesita para obligar a cambiarla.
        member: { id: member.id, name: member.name, email: member.email, hasTempPassword: member.hasTempPassword },
        role: member.role.name,
        permissions: member.role.rolePermissions.map((rp) => rp.permission.code),
        // `industry` (el rubro del onboarding) viaja solo acá — /me es lo que
        // rearma la sesión del panel en cada carga, y el rubro se usa para
        // adaptar la UI (ej: los motivos de devolución según qué se vende).
        // `subrubros`: con el rubro principal, dice a qué panel va /panel (Turnos: industry
        // "turnos" y su rubro, barberia…, en subrubros; ver lib/reservas/destinoPanel.ts).
        business: { id: member.business.id, name: member.business.name, subdomain: member.business.subdomain, mode: member.business.mode, industry: member.business.industry, subrubros: member.business.subrubros },
      };
    }

    if (ctx.type === 'platform_admin') {
      const admin = await this.prisma.platformAdmin.findUnique({ where: { id: ctx.adminId } });
      if (!admin || !admin.isActive) throw new UnauthorizedException('Admin no encontrado');

      return {
        type: 'platform_admin',
        admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role, hasTempPassword: admin.hasTempPassword, permisos: admin.permisos ?? [] },
      };
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: ctx.customerId },
      include: { business: true },
    });
    if (!customer) throw new UnauthorizedException('Cliente no encontrado');

    return {
      type: 'customer',
      customer: { id: customer.id, firstName: customer.firstName, lastName: customer.lastName, email: customer.email, avatarUrl: customer.avatarUrl },
      business: { id: customer.business.id, name: customer.business.name, subdomain: customer.business.subdomain, mode: customer.business.mode },
    };
  }

  // ── Helpers privados ──────────────────────────────────────────────────────

  signToken(payload: JwtPayload): string {
    const { sub, type, businessId } = payload;
    // businessId solo viaja para member/customer; en platform_admin es undefined
    // y JSON.stringify (dentro de jwt.sign) lo omite.
    const claims: Record<string, unknown> = { sub, type };
    if (businessId) claims.businessId = businessId;
    return jwt.sign(claims, this.jwtSecret, { expiresIn: this.jwtExpiresIn as jwt.SignOptions['expiresIn'] });
  }

  verifyToken(token: string): JwtPayload {
    return jwt.verify(token, this.jwtSecret) as JwtPayload;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async createRefreshToken(
    userId: string,
    userType: 'MEMBER' | 'CUSTOMER' | 'PLATFORM_ADMIN',
    businessId: string | null,
    deviceInfo?: DeviceInfo,
  ): Promise<string> {
    return (await this.crearRefreshToken(userId, userType, businessId, deviceInfo)).token;
  }

  // Lo mismo, con el id de la fila nueva: refresh() lo usa para que los
  // teléfonos que reciben notificaciones sigan a la sesión cuando rota
  // (ver NotificacionesAppService).
  private async crearRefreshToken(
    userId: string,
    userType: 'MEMBER' | 'CUSTOMER' | 'PLATFORM_ADMIN',
    businessId: string | null,
    deviceInfo?: DeviceInfo,
  ): Promise<{ token: string; id: string | null }> {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const days =
      userType === 'CUSTOMER' ? CUSTOMER_REFRESH_DAYS
        : !deviceInfo?.app ? MEMBER_REFRESH_DAYS
          : userType === 'MEMBER' ? APP_MEMBER_REFRESH_DAYS : APP_PLATFORM_ADMIN_REFRESH_DAYS;
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    const fila = await this.prisma.refreshToken.create({
      data: {
        tokenHash, userId, userType, businessId, expiresAt,
        // deviceInfo (user-agent + IP) lo pasa el controller desde el request en
        // login/refresh, para la pantalla "sesiones activas" (RBT-631). Es
        // opcional: los flujos que no lo pasan (Google, invitación) guardan null.
        deviceInfo: deviceInfo
          ? { userAgent: deviceInfo.userAgent ?? null, ip: deviceInfo.ip ?? null, ...(deviceInfo.app ? { app: true } : {}) }
          : undefined,
      },
    });

    // `fila?`: los tests que arman el service con un prisma de mentira no devuelven la fila.
    return { token: rawToken, id: fila?.id ?? null };
  }

  // ── Sesiones activas (RBT-631) ─────────────────────────────────────────────
  // Una "sesión activa" = un refresh token vivo (no revocado, no expirado). Como
  // refresh() revoca el token viejo al rotar, cada dispositivo real tiene a lo
  // sumo una fila viva a la vez, así que listar las vivas ≈ listar dispositivos.
  async listSessions(userId: string, userType: 'MEMBER' | 'CUSTOMER', currentRefreshToken?: string) {
    const currentHash = currentRefreshToken ? this.hashToken(currentRefreshToken) : null;
    const rows = await this.prisma.refreshToken.findMany({
      where: { userId, userType, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      deviceInfo: r.deviceInfo,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      isCurrent: currentHash != null && r.tokenHash === currentHash,
    }));
  }

  // Revoca UNA sesión, verificando que sea del usuario (no revela existencia ajena).
  async revokeSession(userId: string, userType: 'MEMBER' | 'CUSTOMER', sessionId: string): Promise<void> {
    const sesion = await this.prisma.refreshToken.findFirst({
      where: { id: sessionId, userId, userType },
      select: { id: true, revokedAt: true },
    });
    if (!sesion) throw new NotFoundException('Sesión no encontrada');
    if (!sesion.revokedAt) {
      await this.prisma.refreshToken.update({ where: { id: sesion.id }, data: { revokedAt: new Date() } });
    }
  }

  // Revoca TODAS las sesiones vivas del usuario. Si se pasa el refresh token
  // actual, esa sesión se preserva ("cerrar en los demás dispositivos").
  async revokeAllSessions(userId: string, userType: 'MEMBER' | 'CUSTOMER', exceptRefreshToken?: string): Promise<void> {
    await this.revocarOtrasSesiones({ id: userId, userType }, exceptRefreshToken);
  }

  // Cierra las demás sesiones de una cuenta cuando cambia su contraseña
  // (hallazgo `cambio-clave-sin-cerrar-sesiones`, auditoría interna 09/09):
  // si se cambió porque alguien más la sabía, la sesión de ese alguien no
  // puede seguir andando. Mismo mecanismo que la revocación por reuso de
  // refresh token (refresh()): se marca revokedAt en cada fila viva. Se
  // preserva `sesionActual` (el refresh token en crudo de la sesión desde la
  // que se hizo el cambio) si el que llama lo tiene; sin él, se cierran todas.
  // Lo llaman member-profile y me (cambio con contraseña actual) y el reset
  // por link (resetPassword(), sin sesión que preservar).
  async revocarOtrasSesiones(
    usuario: { id: string; userType: 'MEMBER' | 'CUSTOMER' | 'PLATFORM_ADMIN' },
    sesionActual?: string,
  ): Promise<number> {
    const hashActual = sesionActual ? this.hashToken(sesionActual) : null;
    const { count } = await this.prisma.refreshToken.updateMany({
      where: {
        userId: usuario.id, userType: usuario.userType, revokedAt: null,
        ...(hashActual ? { tokenHash: { not: hashActual } } : {}),
      },
      data: { revokedAt: new Date() },
    });
    if (count > 0) {
      this.logger.log(`Sesiones cerradas (${usuario.userType} ${usuario.id}): ${count}`);
    }
    return count;
  }

  private async checkLockout(lockedUntil: Date | null): Promise<void> {
    if (lockedUntil && lockedUntil > new Date()) {
      const minutesLeft = Math.ceil((lockedUntil.getTime() - Date.now()) / 60000);
      throw new ForbiddenException(`Cuenta bloqueada. Intentá de nuevo en ${minutesLeft} minuto(s).`);
    }
  }

  private async handleFailedLogin(
    type: 'member' | 'customer' | 'platform_admin',
    id: string,
    currentAttempts: number,
    lockedUntil: Date | null,
  ): Promise<void> {
    // Si el bloqueo anterior ya venció, el contador arranca de nuevo (ver bloqueo-login.ts).
    const data = trasIntentoFallido(currentAttempts, lockedUntil);

    if (type === 'member') {
      await this.prisma.member.update({ where: { id }, data });
    } else if (type === 'customer') {
      await this.prisma.customer.update({ where: { id }, data });
    } else {
      await this.prisma.platformAdmin.update({ where: { id }, data });
    }
  }
}
