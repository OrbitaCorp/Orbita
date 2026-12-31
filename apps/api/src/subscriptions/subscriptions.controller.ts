import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { AllowWhenPaused } from '../common/decorators/allow-when-paused.decorator';
import { SubscriptionsService, esPlanKey } from './subscriptions.service';
import { ConfirmSubscriptionDto } from './dto/confirm-subscription.dto';
import { CambiarPlanTurnosDto } from './dto/cambiar-plan-turnos.dto';
import { StartPendingCheckoutDto } from './dto/start-pending-checkout.dto';
import { ChangePlanDto } from './dto/change-plan.dto';
import { CancelBusinessDto } from './dto/cancel-business.dto';
import { ActivatePlanDto } from './dto/activate-plan.dto';
import { ActivarPruebaDto } from './dto/activar-prueba.dto';
import { ConfirmPlanActivationDto } from './dto/confirm-plan-activation.dto';

// Entero positivo acotado para la paginación: `?limit=1e9` o `?page=abc`
// llegaban tal cual a Prisma (auditoría interna 10/09, ítem api.subscriptions).
function entero(v: string | undefined, def: number, max: number): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : def;
}

// Todo el controller queda afuera del modo "solo lectura" de una tienda
// suspendida (ver SubscriptionActiveGuard) — es literalmente el módulo que
// el dueño necesita poder seguir usando SUSPENDIDO: activar/cambiar de plan
// para volver a estar al día. Bloquearlo dejaría a alguien suspendido sin
// forma de salir de esa situación desde el panel.
@Controller('subscription')
@AllowWhenPaused()
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  @Roles('owner', 'admin')
  get(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.subscriptionsService.getForBusiness(member.businessId);
  }

  @Get('payments')
  @Roles('owner', 'admin')
  payments(
    @CurrentBusiness() ctx: AuthContext,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const member = assertMemberContext(ctx);
    return this.subscriptionsService.getPayments(member.businessId, entero(page, 1, 10_000), entero(limit, 20, 100));
  }

  // Público: todavía no existe ningún negocio/cuenta en este punto del wizard
  // — los datos quedan en PendingSignup hasta que MP confirme el pago (ver
  // SubscriptionsService.confirmAndCreate). Seguro de exponer público por el
  // mismo motivo que el webhook: nunca crea nada a partir del body en sí,
  // solo arma el link de pago de MP.
  //
  // Los cuatro endpoints públicos tienen throttle propio desde la auditoría
  // interna del 10/09: cada llamada habla con MP con el token de Órbita, y
  // /discount/:code dejaba probar códigos de plataforma sin límite (hubo
  // códigos del 100% de 3 y 4 letras: adivinarlos es una cuenta gratis).
  @Post('checkout')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  checkout(@Body() dto: StartPendingCheckoutDto) {
    return this.subscriptionsService.startCheckoutPending(dto);
  }

  // Lo llama el frontend (vía BFF) cuando MP devuelve al usuario a la app.
  // Público por el mismo motivo que /checkout: no confía en el body, siempre
  // vuelve a preguntarle a MP el estado real antes de crear nada.
  @Post('confirm')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  confirm(@Body() dto: ConfirmSubscriptionDto) {
    return this.subscriptionsService.confirmAndCreate(dto.preapprovalId);
  }

  // Precios de lista y, si hay una campaña pública de precio congelado
  // vigente, su precio y los lugares que quedan. Lo leen la landing y el
  // wizard del alta para tachar el precio y mostrar el contador sin que haya
  // que desplegar nada cuando la campaña se prende, se edita o se agota.
  // Público: es lo mismo que se ve en la página de precios.
  @Get('offer')
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  offer() {
    return this.subscriptionsService.ofertaPublica();
  }

  // Previsualiza un código de descuento ANTES de mandar al usuario a pagar,
  // para poder mostrarle cuánto va a pagar en vez de que se entere en MP.
  // Público porque en este punto del wizard todavía no hay cuenta creada; no
  // revela nada más que el porcentaje y el precio resultante.
  //
  // `plan` (RBT — rediseño "Base"/"Base + Avanzado", 2026-09): cada tarjeta
  // de alta tiene su propio monto, así que el código se
  // previsualiza contra la que esté eligiendo el usuario. Default 'mensual'
  // (tier base, la más barata) si viene ausente/inválido — mantiene el
  // endpoint retrocompatible con cualquier llamado viejo sin este query param.
  @Get('discount/:code')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  previewDiscount(@Param('code') code: string, @Query('plan') plan?: string) {
    return this.subscriptionsService.previewDiscount(code.slice(0, 64), esPlanKey(plan) ? plan : 'mensual');
  }

  // Arma el link de MP para activar el plan elegido (mensual/semestral/anual)
  // — se habilita recién cuando terminó el período actual (el beneficio de
  // bienvenida, o el plan anterior si es un cambio). El frontend redirige al
  // dueño a `initPoint` para que autorice.
  @Post('activate-plan')
  @Roles('owner', 'admin')
  activatePlan(@CurrentBusiness() ctx: AuthContext, @Body() dto?: ActivatePlanDto) {
    const member = assertMemberContext(ctx);
    return this.subscriptionsService.activatePlan(member.businessId, member.memberId, dto?.discountCode);
  }

  // Página /activar/{token} de una prueba gratis (alta por WhatsApp): sin sesión, porque ese dueño quizás nunca eligió
  // su contraseña. El token es el id del negocio firmado (ver SubscriptionsService.linkDeActivacion) y solo deja
  // elegir Base o Avanzado y pedir el link de MP de ese negocio. Throttle como /checkout: cada POST habla con MP.
  @Get('activar/:token')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  activacionDePrueba(@Param('token') token: string) {
    return this.subscriptionsService.activacionDePrueba(token);
  }

  @Post('activar/:token')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  activarPrueba(@Param('token') token: string, @Body() dto: ActivarPruebaDto) {
    return this.subscriptionsService.activarPrueba(token, dto.plan, dto.conAvanzado);
  }

  // Previsualiza un código de descuento ANTES de mandar al dueño a Mercado
  // Pago a activar su plan, contra el precio de lista del plan que le toca (el
  // del alta usa el monto de bienvenida). Vale solo para el primer cobro — ver
  // SubscriptionsService.activatePlan. Con sesión (a diferencia de /discount):
  // el negocio ya existe, y el throttle frena el adivinar códigos.
  @Get('activation-discount/:code')
  @Roles('owner', 'admin')
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  previewActivationDiscount(@CurrentBusiness() ctx: AuthContext, @Param('code') code: string) {
    const member = assertMemberContext(ctx);
    return this.subscriptionsService.previewActivationDiscount(member.businessId, code.slice(0, 64));
  }

  // Cambia el plan elegido. Si todavía se está cursando el beneficio de
  // bienvenida se aplica directo (todavía no hay nada que cobrar); si ya hay
  // un plan activo, queda anotado para la próxima renovación — ver
  // SubscriptionsService.changePlan.
  @Patch('plan')
  @Roles('owner', 'admin')
  changePlan(@CurrentBusiness() ctx: AuthContext, @Body() dto: ChangePlanDto) {
    const member = assertMemberContext(ctx);
    return this.subscriptionsService.changePlan(member.businessId, dto.plan, member.memberId);
  }

  // Lo mismo para un negocio de Turnos: Independiente, Equipo o Centro, y sumar o sacar el Avanzado. Con el débito ya autorizado, el monto nuevo
  // rige desde el próximo cobro (ver SubscriptionsService.cambiarPlanDeTurnos).
  @Patch('turnos-plan')
  @Roles('owner', 'admin')
  cambiarPlanDeTurnos(@CurrentBusiness() ctx: AuthContext, @Body() dto: CambiarPlanTurnosDto) {
    const member = assertMemberContext(ctx);
    return this.subscriptionsService.cambiarPlanDeTurnos(member.businessId, dto.plan, member.memberId, dto.avanzado);
  }

  // Lo que hizo el Avanzado de Turnos en este período (mensajes que contestó Orbi, turnos que sacó, avisos de "te toca
  // volver"): para que el dueño decida con eso si se lo queda. Aparte de GET /subscription, que se pide en cada pantalla.
  @Get('turnos-resultados')
  @Roles('owner', 'admin')
  resultadosDelAvanzado(@CurrentBusiness() ctx: AuthContext) {
    return this.subscriptionsService.resultadosDelAvanzado(assertMemberContext(ctx).businessId);
  }

  // Cancelación voluntaria (RBT — ciclo de vida de suscripciones, 2026-09):
  // la tienda queda guardada 60 días (reactivable en cualquier momento de
  // esa ventana) antes del borrado definitivo simulado — ver
  // SubscriptionsService.cancelBusiness. Solo el owner, no admin: es la
  // acción más grande que existe sobre un negocio, mismo criterio que
  // POST /business/pause.
  @Post('cancel')
  @Roles('owner')
  cancel(@CurrentBusiness() ctx: AuthContext, @Body() dto: CancelBusinessDto) {
    const member = assertMemberContext(ctx);
    return this.subscriptionsService.cancelBusiness(member.businessId, { porElDueno: true, motivo: dto?.motivo });
  }

  @Post('reactivate-from-cancellation')
  @Roles('owner')
  reactivateFromCancellation(@CurrentBusiness() ctx: AuthContext) {
    const member = assertMemberContext(ctx);
    return this.subscriptionsService.reactivateFromCancellation(member.businessId);
  }

  // Lo llama el frontend cuando MP devuelve al dueño después de autorizar la
  // preapproval de su plan (back_url de activatePlan). Público por el mismo
  // motivo que /confirm: nunca confía en el body, siempre vuelve a
  // preguntarle a MP el estado real — y a diferencia de /confirm, acá el
  // negocio YA existe (se identifica por el link de plan del que salió la
  // suscripción, o por external_reference en las de antes del 26/11), no hace
  // falta sesión para esto.
  @Post('confirm-plan-activation')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  confirmPlanActivation(@Body() dto: ConfirmPlanActivationDto) {
    return this.subscriptionsService.confirmPlanActivation(dto.mpPreapprovalId);
  }
}
