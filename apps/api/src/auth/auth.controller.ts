import { Body, Controller, Get, Headers, HttpCode, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { AbiertoAlRevisor } from '../common/decorators/platform-role.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { AuthThrottlerGuard } from '../common/guards/auth-throttler.guard';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyResetCodeDto } from './dto/verify-reset-code.dto';
import { VerifyPlatformAdminCodeDto } from './dto/verify-platform-admin-code.dto';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { InvitationInfoDto } from './dto/invitation-info.dto';
import { RefreshDto } from './dto/refresh.dto';
import { LogoutDto } from './dto/logout.dto';
import { CambiarEspacioDto, ElegirEspacioDto } from './dto/espacios.dto';
import { AllowWhenPaused } from '../common/decorators/allow-when-paused.decorator';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { DeviceInfo } from './auth.service';
import { ipDelCliente } from '../common/utils/proxy';

// user-agent + IP del request, para la metadata de "sesiones activas" (RBT-631).
// La IP es la real del cliente, no la de Vercel: login/refresh/registro pasan
// por el BFF, que la reenvía con un secreto compartido (hallazgo
// rate-limit-ip-proxy, ver common/utils/proxy.ts).
//
// `app`: el pedido viene de la app de celular de Órbita. El BFF lo avisa con
// X-Orbita-App (apps/web, lib/auth/bff.ts#headersDeLaApp) y la sesión del panel
// dura 60 días en vez de 7 (ver createRefreshToken).
function deviceInfoFrom(req: Request): DeviceInfo {
  const app = req.headers['x-orbita-app'];
  return { userAgent: req.headers['user-agent'], ip: ipDelCliente(req), app: typeof app === 'string' && app.trim().length > 0 };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 900000 } }) // 20 intentos / 15 min
  @UseGuards(AuthThrottlerGuard) // + balde por email, además del de IP (RBT-662)
  register(@Body() dto: RegisterDto, @Req() req: Request, @Headers('x-business-slug') businessSlug: string) {
    return this.authService.register(dto, businessSlug, deviceInfoFrom(req));
  }

  // El código para registrarse con un email que ya está en la tienda; después
  // va en POST /auth/register. Responde igual exista o no. Mismos límites que
  // forgot-password, que también manda un email.
  @Post('register/code')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 900000 } }) // 5 intentos / 15 min
  @UseGuards(AuthThrottlerGuard) // + balde por email, además del de IP (RBT-662)
  registerCode(@Body() dto: ForgotPasswordDto, @Headers('x-business-slug') businessSlug: string) {
    return this.authService.enviarCodigoDeRegistro(dto, businessSlug);
  }

  @Post('login')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @UseGuards(AuthThrottlerGuard) // + balde por email, además del de IP (RBT-662)
  login(@Body() dto: LoginDto, @Req() req: Request, @Headers('x-business-slug') businessSlug?: string) {
    return this.authService.login(dto, businessSlug, deviceInfoFrom(req));
  }

  // ── Varios espacios con la misma cuenta (ver espacios.ts) ────────────────

  // El login sirvió en más de un espacio: entra al que eligió, con el ticket que devolvió /login (o Google).
  @Post('elegir-espacio')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  elegirEspacio(@Body() dto: ElegirEspacioDto, @Req() req: Request) {
    return this.authService.elegirEspacio(dto.ticket, dto.businessId, deviceInfoFrom(req));
  }

  // Antes de crear otro espacio con un email que ya tiene cuenta: ¿es la contraseña de siempre? Los fallos cuentan
  // para el bloqueo, igual que en el login. El pago (POST /subscription/checkout) lo vuelve a comprobar.
  @Post('cuenta-existente')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 900000 } }) // 20 intentos / 15 min
  @UseGuards(AuthThrottlerGuard) // + balde por email, además del de IP (RBT-662)
  async cuentaExistente(@Body() dto: LoginDto) {
    return { valida: !!(await this.authService.verificarCuentaExistente(dto.email, dto.password)) };
  }

  @Get('espacios')
  misEspacios(@CurrentUser() user: AuthContext) {
    return this.authService.misEspacios(assertMemberContext(user).memberId);
  }

  // También con la tienda pausada por falta de pago: se sale a otro espacio, no se cambia nada de este.
  @Post('cambiar-espacio')
  @AllowWhenPaused()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  cambiarEspacio(@CurrentUser() user: AuthContext, @Body() dto: CambiarEspacioDto, @Req() req: Request) {
    return this.authService.cambiarEspacio(assertMemberContext(user).memberId, dto.businessId, deviceInfoFrom(req));
  }

  // Sesión anónima de la demo pública (ver AuthService.demoSession): la del
  // panel (visitante de solo lectura) o, con channel 'customer', la del
  // cliente Invitado de la tienda. Throttle generoso: cada visitante pide una
  // cada 15 minutos de uso. `slug`: de qué tienda de la demo es el Invitado.
  @Post('demo-session')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  demoSession(@Body('channel') channel?: string, @Body('slug') slug?: unknown) {
    return this.authService.demoSession(channel === 'customer' ? 'customer' : 'panel', typeof slug === 'string' ? slug : undefined);
  }

  @Post('refresh')
  @Public()
  refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Headers('x-business-slug') businessSlug?: string,
  ) {
    return this.authService.refresh(dto.refreshToken, deviceInfoFrom(req), businessSlug);
  }

  @Post('logout')
  @Public()
  logout(@Body() dto: LogoutDto) {
    return this.authService.logout(dto.refreshToken, dto.dispositivo);
  }

  // Sola-lectura: no rota nada, solo dice si ese refresh token de panel
  // sigue vivo y es de ESTE negocio (ver AuthService.peekPanelSession) — lo
  // usa /api/auth/has-session (BFF) para decidir si mostrar el atajo "Panel
  // de administrador" en el storefront, sin arriesgar una colisión de
  // rotación con un refresh real en otra pestaña.
  @Post('session/peek')
  @Public()
  async peekSession(@Body() dto: RefreshDto, @Headers('x-business-slug') businessSlug?: string) {
    const exists = await this.authService.peekPanelSession(dto.refreshToken, businessSlug);
    return { exists };
  }

  @Post('forgot-password')
  @Public()
  // Por IP, mismo patrón que login (ThrottlerGuard global no tiene tracker
  // combinado IP+email en este proyecto — ver PENDIENTES.md).
  @Throttle({ default: { limit: 5, ttl: 900000 } }) // 5 intentos / 15 min
  @UseGuards(AuthThrottlerGuard) // + balde por email, además del de IP (RBT-662)
  forgotPassword(@Body() dto: ForgotPasswordDto, @Headers('x-business-slug') businessSlug?: string) {
    return this.authService.forgotPassword(dto, businessSlug);
  }

  @Post('verify-reset-code')
  @Public()
  // Por IP: el límite real (5 intentos por código) vive en el servicio, esto
  // es una segunda capa contra alguien probando muchos emails/códigos distintos.
  @Throttle({ default: { limit: 10, ttl: 900000 } }) // 10 intentos / 15 min
  @UseGuards(AuthThrottlerGuard) // + balde por email, además del de IP (RBT-662)
  verifyResetCode(@Body() dto: VerifyResetCodeDto) {
    return this.authService.verifyResetCode(dto);
  }

  @Post('reset-password')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @UseGuards(AuthThrottlerGuard) // + balde por email, además del de IP (RBT-662)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  // Datos públicos de una invitación vigente (tienda, rol, invitado) para que
  // la pantalla /aceptar-invitacion salude con nombre. Con throttle: es un
  // endpoint público que se consulta por token.
  @Get('invitation-info')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  invitationInfo(@Query('token') token?: string) {
    return this.authService.invitationInfo(token ?? '');
  }

  // La misma consulta por POST: el token va en el body y no queda en el log de
  // pedidos de Cloud Run, que guarda la URL completa (auditoría interna 10/09,
  // ítem trans.logging). El GET de arriba queda solo hasta que el BFF nuevo
  // (pages/api/auth/invitation-info.ts) esté en producción; después se borra.
  @Post('invitation-info')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  invitationInfoPost(@Body() dto: InvitationInfoDto) {
    return this.authService.invitationInfo(dto.token);
  }

  @Post('accept-invitation')
  @Public()
  acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.authService.acceptInvitation(dto);
  }

  // Segundo factor del login de platform admin (RBT-647). Mismo criterio de
  // throttle que verify-reset-code: el límite real (5 intentos por código)
  // vive en el servicio, esto es una segunda capa contra fuerza bruta por IP.
  @Post('platform/verify-code')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @UseGuards(AuthThrottlerGuard) // + balde por email, además del de IP (RBT-662)
  verifyPlatformAdminCode(@Body() dto: VerifyPlatformAdminCodeDto, @Req() req: Request) {
    return this.authService.verifyPlatformAdminLoginCode(dto.email, dto.code, deviceInfoFrom(req));
  }

  // La cuenta de demostración también: es con lo que la web rearma su sesión.
  @Get('me')
  @AbiertoAlRevisor()
  getMe(@CurrentUser() user: AuthContext) {
    return this.authService.getMe(user);
  }
}
