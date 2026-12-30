import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const CANALES = ['llamar', 'whatsapp'] as const;

export class RegistrarContactoDto {
  @IsIn(CANALES)
  canal!: (typeof CANALES)[number];

  /** «inicio», «blog» o el id del destino. */
  @IsString()
  @MaxLength(40)
  lugar!: string;

  @IsOptional()
  @IsBoolean()
  deAnuncio?: boolean;
}

export class GuardarConversionDto {
  @IsString()
  @MaxLength(5000)
  codigo!: string;
}
