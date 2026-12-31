import { Body, Controller, Get, NotFoundException, Optional, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { NotificacionesEquipoService } from '../notificaciones-app/notificaciones-equipo.service';
import { avisoDeAltaDirecta } from '../subscriptions/avisos-al-telefono';
import { OnboardingService } from './onboarding.service';
import { RegisterBusinessDto } from './dto/register-business.dto';
import { UpdateOnboardingBusinessDto } from './dto/update-onboarding-business.dto';
import { AltaTurnosDto } from './dto/alta-turnos.dto';
import { AltaPosDto } from './dto/alta-pos.dto';
import { AltaTrasladosDto } from './dto/alta-traslados.dto';

// El alta de verdad pasa por el pago: POST /subscription/checkout guarda los
// datos y SubscriptionsService.confirmAndCreate crea la cuenta recién cuando
// Mercado Pago confirma. POST /onboarding/register-business crea cuenta y
// negocio SIN pago (y con el email marcado como verificado): hoy solo lo usa
// el atajo de desarrollo del wizard (NEXT_PUBLIC_ALLOW_SKIP_PAYMENT) y los
// e2e. Abierto en producción, cualquiera podía crear negocios sin pagar y
// "ocupar" el email de otra persona, que después no podía darse de alta
// (auditoría interna 10/09, ítem api.onboarding). En producción queda
// apagado salvo que se habilite a propósito con PERMITIR_REGISTRO_DIRECTO.
export function registroDirectoHabilitado(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== 'production' || env.PERMITIR_REGISTRO_DIRECTO === 'true';
}

@Controller('onboarding')
export class OnboardingController {
  constructor(
    private readonly onboardingService: OnboardingService,
    // El teléfono del equipo de Órbita. Opcional para los tests que arman el controller a mano.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
  ) {}

  @Get('rubros')
  @Public()
  getRubros() {
    return this.onboardingService.getRubros();
  }

  // Público: qué módulos se pueden crear desde el alta (los prende el superadmin).
  @Get('modulos')
  @Public()
  getModulos() {
    return this.onboardingService.modulosAlta();
  }

  // Público: se usa DURANTE el wizard, antes de que exista una cuenta/token
  // (ver PENDIENTES.md — el registro se corrió al final del onboarding).
  // Con tope propio: el wizard lo consulta mientras se escribe.
  @Get('check-subdomain')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  checkSubdomain(@Query('subdomain') subdomain: string) {
    return this.onboardingService.checkSubdomain(subdomain);
  }

  // Dice si un email ya es miembro de algún negocio: sin tope servía para
  // barrer listas de emails (auditoría interna 10/09, ítem api.onboarding).
  @Get('check-email')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  checkEmail(@Query('email') email: string) {
    return this.onboardingService.checkEmail(email);
  }

  @Post('register-business')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 600000 } })
  async register(@Body() dto: RegisterBusinessDto) {
    if (!registroDirectoHabilitado()) throw new NotFoundException();
    const alta = await this.onboardingService.registerBusiness(dto);
    // Las otras altas avisan en SubscriptionsService, que sabe cómo entraron y de dónde vinieron. Nunca tira.
    await this.equipo?.avisar(() => avisoDeAltaDirecta(alta.business, 'Se creó con el registro directo, sin pasar por el pago.'));
    return alta;
  }

  // Es la ficha del negocio (nombre, rubro, ubicación) que quedó a medias en
  // el alta: mismo gate que PUT /business, donde se termina de editar después
  // (auditoría interna 09/09, ítem `api.common`, verificación 2 — antes
  // alcanzaba con ser miembro).
  @Put('business')
  @Roles('owner', 'admin')
  updateDraft(@CurrentBusiness() ctx: AuthContext, @Body() dto: UpdateOnboardingBusinessDto) {
    const member = assertMemberContext(ctx);
    return this.onboardingService.updateDraft(member.businessId, dto);
  }

  // La agenda inicial de un negocio de Turnos, para el atajo de desarrollo del
  // alta (completeOnboarding en el frontend, el mismo que usa register-business):
  // el alta de verdad la siembra confirmAndCreate() con el wizard del checkout.
  // Solo el dueño, y una sola vez por negocio (sembrarTurnos no pisa nada).
  @Post('turnos')
  @Roles('owner')
  sembrarTurnos(@CurrentBusiness() ctx: AuthContext, @Body() dto: AltaTurnosDto) {
    if (!registroDirectoHabilitado()) throw new NotFoundException();
    const member = assertMemberContext(ctx);
    return this.onboardingService.sembrarTurnos(member.businessId, member.memberId, dto);
  }

  /** Lo mismo para el punto de venta: el atajo de desarrollo del alta. */
  @Post('pos')
  @Roles('owner')
  sembrarPos(@CurrentBusiness() ctx: AuthContext, @Body() dto: AltaPosDto) {
    if (!registroDirectoHabilitado()) throw new NotFoundException();
    return this.onboardingService.sembrarPos(assertMemberContext(ctx).businessId, dto.subrubros);
  }

  // Lo mismo para la página de Traslados. El atajo de desarrollo no sube fotos: los destinos y los vehículos nacen sin ellas.
  @Post('traslados')
  @Roles('owner')
  sembrarTraslados(@CurrentBusiness() ctx: AuthContext, @Body() dto: AltaTrasladosDto) {
    if (!registroDirectoHabilitado()) throw new NotFoundException();
    return this.onboardingService.sembrarTraslados(assertMemberContext(ctx).businessId, {
      plantilla: dto.plantilla,
      destinos: dto.destinos.map(({ nombre, precio }) => ({ nombre, precio })),
      vehiculos: dto.vehiculos.map(({ nombre, pasajeros, valijas, aire }) => ({ nombre, pasajeros, valijas, aire })),
    });
  }
}
