import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { TURISMO_HOME_TEMPLATES } from '../../businesses/dto/set-home-template.dto';

// Lo que el alta de Traslados (apps/web/src/modules/onboarding/alta/altaTraslados.ts) deja armado para que la página no
// nazca vacía: los destinos, la flota, el diseño y la foto de portada. Viaja dentro del wizard del checkout
// (PendingWizardDto.traslados); confirmAndCreate() sube las fotos y OnboardingService.sembrarTraslados() guarda el resto.

export const MAX_DESTINOS_ALTA = 12;
export const MAX_VEHICULOS_ALTA = 12;

/** Una foto ya achicada por el navegador. El endpoint es público: por eso el tope por foto, además de los 10 MB del body. */
const FOTO = /^data:image\/(jpeg|png|webp);base64,/;
const MAX_FOTO = 1_500_000;
const MENSAJE_FOTO = { message: 'La foto tiene que ser una imagen JPG, PNG o WebP' };

export class DestinoAltaDto {
  @IsString() @Matches(/\S/) @MaxLength(150) nombre!: string;
  /** 0 = «A consultar por WhatsApp». */
  @IsInt() @Min(0) @Max(100_000_000) precio!: number;
  @IsOptional() @IsString() @MaxLength(MAX_FOTO) @Matches(FOTO, MENSAJE_FOTO) foto?: string;
}

export class VehiculoAltaDto {
  @IsString() @Matches(/\S/) @MaxLength(80) nombre!: string;
  /** 0 = no lo dice: la página no muestra el dato. */
  @IsInt() @Min(0) @Max(99) pasajeros!: number;
  @IsInt() @Min(0) @Max(99) valijas!: number;
  @IsBoolean() aire!: boolean;
  @IsOptional() @IsString() @MaxLength(MAX_FOTO) @Matches(FOTO, MENSAJE_FOTO) foto?: string;
}

export class AltaTrasladosDto {
  @IsArray() @ArrayMaxSize(MAX_DESTINOS_ALTA) @ValidateNested({ each: true }) @Type(() => DestinoAltaDto) destinos!: DestinoAltaDto[];
  @IsArray() @ArrayMaxSize(MAX_VEHICULOS_ALTA) @ValidateNested({ each: true }) @Type(() => VehiculoAltaDto) vehiculos!: VehiculoAltaDto[];
  @IsOptional() @IsIn(TURISMO_HOME_TEMPLATES) plantilla?: (typeof TURISMO_HOME_TEMPLATES)[number];
  @IsOptional() @IsString() @MaxLength(MAX_FOTO) @Matches(FOTO, MENSAJE_FOTO) fotoPortada?: string;
}

/** Lo mismo con las fotos ya subidas (la dirección, no la imagen): es lo único que recibe sembrarTraslados(). */
export interface PaginaDeTraslados {
  destinos: { nombre: string; precio: number; fotoUrl?: string }[];
  vehiculos: { nombre: string; pasajeros: number; valijas: number; aire: boolean; fotoUrl?: string }[];
  plantilla?: string;
  portadaUrl?: string;
}
