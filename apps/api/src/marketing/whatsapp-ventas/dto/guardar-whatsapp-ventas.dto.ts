import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsEmail, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';

export class SocioDto {
  @IsString() @MaxLength(60)
  nombre!: string;

  // Con o sin +, espacios o guiones: se guardan solo los dígitos.
  @IsString() @MaxLength(30) @Matches(/^[\d\s()+-]{8,30}$/, { message: 'Uno de los números de socio no es válido' })
  numero!: string;
}

// PUT /platform/marketing/whatsapp/bot: Orbi en el WhatsApp de la empresa (clientes y socios).
export class GuardarWhatsappVentasDto {
  @IsBoolean() activo!: boolean;
  @IsBoolean() usarIa!: boolean;
  /** Crear tiendas por WhatsApp (alta/alta-whatsapp.service.ts). Opcional para no romper a quien no lo manda. */
  @IsOptional() @IsBoolean() altaActiva?: boolean;
  /** Los dueños manejan su tienda escribiéndole a este número (whatsapp/whatsapp-dueno-asistente.ts). Opcional, como altaActiva. */
  @IsOptional() @IsBoolean() duenosActivo?: boolean;

  @IsArray() @ArrayMaxSize(10) @IsEmail({}, { each: true, message: 'Uno de los correos no es válido' })
  correosAviso!: string[];

  @IsBoolean() sociosActivo!: boolean;

  @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => SocioDto)
  socios!: SocioDto[];

  /**
   * Números de gente de turismo o traslados que todavía no creó su página: cuando escriben, Orbi les habla de eso desde
   * el primer mensaje (alta/alta-whatsapp.service.ts). Mismo formato que los socios. Opcional: si no viene, no se toca.
   */
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => SocioDto)
  numerosTurismo?: SocioDto[];
}
