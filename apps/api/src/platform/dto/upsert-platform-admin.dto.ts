import { IsString, IsOptional, IsNumber, IsInt, IsBoolean, IsUUID, IsEmail, IsArray, IsIn, IsObject, ValidateNested, ValidateIf, MaxLength, Min, ArrayUnique } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { NormalizedEmail, normalizeEmail } from '../../common/decorators/normalized-email.decorator';
import { PERMISOS_DE_PLATAFORMA } from '../../common/decorators/platform-role.decorator';

export class UpsertPlatformAdminDto {
  @IsString() @MaxLength(80) name!: string;
  @NormalizedEmail() email!: string;
  // REVISOR: la cuenta de demostración para quienes revisan la app en las tiendas (ver AbiertoAlRevisor).
  @IsIn(['SUPERADMIN', 'OPERATOR', 'MARKETING', 'REVISOR']) role!: 'SUPERADMIN' | 'OPERATOR' | 'MARKETING' | 'REVISOR';
  // Cargo con el que firma en Soporte ("CEO", "CTO"). Vacío = sin cargo.
  @IsOptional() @IsString() @MaxLength(40) jobTitle?: string;
  // Correo personal (Gmail, etc.): a donde viaja la contraseña temporal y, además del correo de la
  // cuenta, el código del segundo factor. Vacío = sin correo personal; ausente = no se toca.
  @ValidateIf((_o, v) => typeof v === 'string' && v.trim() !== '')
  @Transform(({ value }) => normalizeEmail(value))
  @IsEmail() @MaxLength(120)
  personalEmail?: string;
  // Permisos que se le habilitan a quien no es superadmin (ver PERMISOS_DE_PLATAFORMA). Ausente = no se tocan.
  // A un SUPERADMIN no se le guardan: ya puede todo.
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(PERMISOS_DE_PLATAFORMA, { each: true })
  permisos?: string[];
}
