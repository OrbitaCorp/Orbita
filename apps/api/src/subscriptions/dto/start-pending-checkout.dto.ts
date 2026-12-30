import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { RegisterBusinessDto } from '../../onboarding/dto/register-business.dto';
import { AltaTurnosDto } from '../../onboarding/dto/alta-turnos.dto';
import { AltaTrasladosDto } from '../../onboarding/dto/alta-traslados.dto';
import { EsSubdominio } from '../../common/utils/subdominio';
import { senalesDelAlta, type SenalesDeOrigen } from '../../wizard-analytics/origen';

// Datos del wizard de onboarding (ver WizardData en apps/web/src/lib/api.ts),
// sin los campos de cuenta (esos van en `account`, reusando RegisterBusinessDto).
// Todo opcional: el wizard permite avanzar sin completar cada paso, igual que
// UpdateOnboardingBusinessDto/UpdateBusinessConfigDto/UpdateBranchDto de los
// que este DTO toma prestada la validación. Topes desde la auditoría interna
// del 10/09 (ítem api.subscriptions): es un endpoint público y todo esto se
// guarda tal cual en pending_signups hasta 48 h.
export class PendingWizardDto {
  @IsOptional() @IsString() @MaxLength(80) rubro?: string;
  // Mismo tope que UpdateOnboardingBusinessDto: por encima del catálogo.
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(80, { each: true }) subrubros?: string[];
  @IsOptional() @IsString() @MaxLength(2000) descripcion?: string;
  @IsOptional() @IsString() @MaxLength(40) telefono?: string;

  // '' = no eligió (se queda con el auto-generado). Si eligió, la regla única
  // de subdominio (auditoría interna 10/09, ítem `api.businesses`): se valida
  // acá, ANTES de cobrar, porque después del pago updateDraft() lo rechazaría
  // y el negocio se quedaría con el subdominio auto-generado sin avisar.
  @IsOptional()
  @IsString()
  @ValidateIf((o: PendingWizardDto) => !!o.subdominio)
  @EsSubdominio()
  subdominio?: string;

  @IsOptional() @IsIn(['ecommerce', 'vidriera', '']) modoVenta?: string;

  @IsOptional() @IsString() @MaxLength(300) direccion?: string;
  @IsOptional() @IsLatitude() latitude?: number;
  @IsOptional() @IsLongitude() longitude?: number;
  @IsOptional() @IsBoolean() operatesPhysical?: boolean;
  @IsOptional() @IsBoolean() operatesOnline?: boolean;

  // Las cuatro que entiende confirmAndCreate() al armar la configuración.
  @IsOptional() @IsArray() @ArrayMaxSize(4) @IsIn(['efectivo', 'transferencia', 'mercadopago', 'tarjeta'], { each: true }) pagos?: string[];
  @IsOptional() @IsString() @MaxLength(100) transferAlias?: string;

  @IsOptional() @IsIn(['solo', 'mini', 'medio', 'grande', '']) teamSize?: string;

  // data-URL completa (data:image/png;base64,...), la misma que ya arma el
  // wizard hoy para completeOnboarding()/uploadLogo(). Tiene que ser una
  // imagen: el mimetype de la cabecera es el que llega a Storage. El tamaño
  // lo acota el límite de 10 MB del body (main.ts).
  @IsOptional()
  @IsString()
  @Matches(/^data:image\/[a-z0-9.+-]{1,40};base64,/, { message: 'El logo tiene que ser una imagen' })
  logoDataUrl?: string;
  // Solo el alta de Turnos (rubro "turnos"): horario, seña, primera agenda y
  // servicios, que confirmAndCreate() siembra con OnboardingService.sembrarTurnos().
  @IsOptional() @ValidateNested() @Type(() => AltaTurnosDto) turnos?: AltaTurnosDto;
  // Solo el alta de Traslados (rubro "turismo"): destinos, flota, diseño y portada, con los que nace su página.
  @IsOptional() @ValidateNested() @Type(() => AltaTrasladosDto) traslados?: AltaTrasladosDto;

  // De dónde llegó (un anuncio, Instagram, Google…), si aceptó las estadísticas: solo para el aviso al equipo.
  @IsOptional() @IsObject() @Transform(({ value }) => senalesDelAlta(value)) origen?: SenalesDeOrigen;
}

export class StartPendingCheckoutDto {
  // @ValidateNested() por sí solo NO exige que la propiedad exista — si el
  // body no manda `account`/`wizard`, la cascada de validación se salta
  // entera y el service recibe `undefined`. @IsDefined() cierra ese hueco:
  // sin esto, un body vacío llegaba hasta el service y crasheaba con un 500
  // en vez de un 400 (confirmado contra producción al desplegar este cambio).
  @IsDefined()
  @ValidateNested()
  @Type(() => RegisterBusinessDto)
  account!: RegisterBusinessDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => PendingWizardDto)
  wizard!: PendingWizardDto;

  // Código (opcional): de descuento de plataforma, o el de una campaña
  // privada de precio congelado. Se valida en el service contra
  // price_campaigns y platform_discount_codes; si no existe o no está vigente,
  // el alta se rechaza en vez de cobrar el precio lleno sin avisar.
  @IsOptional() @IsString() @MaxLength(64) discountCode?: string;

  // Tarjeta elegida en el alta — determina el monto del primer mes que se
  // cobra ACÁ (ver primerCobroParaPlan en subscriptions.service.ts) y qué
  // plan se activa cuando termine. Acotado a
  // las 2 keys que se ofrecen en el checkout (RBT — rediseño "Base"/"Base +
  // Avanzado", 2026-09) — 'semestral'/'anual' siguen existiendo pero solo
  // como cambio de plan desde el panel, no en el alta (ver ChangePlanDto).
  @IsIn(['mensual', 'mensualAvanzado'])
  plan!: 'mensual' | 'mensualAvanzado';

  // Empezar con los días gratis (los mismos que el alta por WhatsApp), sin pagar ni dar una tarjeta. `plan` queda como el
  // plan que se le propone al terminar. Sin esto, el alta de siempre: se paga el primer mes.
  @IsOptional() @IsBoolean() prueba?: boolean;
}
