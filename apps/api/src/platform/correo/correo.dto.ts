import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsEmail, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { MAX_NEGOCIOS_POR_PEDIDO } from './a-negocios';

export class UpsertCasillaDto {
  @IsEmail({}, { message: 'El email de la casilla no es válido' })
  email!: string;

  @IsString()
  @Length(2, 60, { message: 'El nombre tiene que tener entre 2 y 60 caracteres' })
  name!: string;

  @IsOptional()
  @IsString()
  @Length(0, 60)
  jobTitle?: string | null;

  @IsOptional()
  @IsString()
  @Length(0, 40)
  phone?: string | null;

  // Se guarda solo con dígitos; el servicio rechaza uno sin código de país. Era el del botón de los
  // correos de seguimiento, que desde el 30/12/2026 salen por WhatsApp: el panel ya no lo pide.
  @IsOptional()
  @IsString()
  @Matches(/^[\d\s+().-]{0,25}$/, { message: 'El WhatsApp tiene que ser un número, con código de país (ej. +54 9 3757 123456)' })
  whatsapp?: string | null;

  // La URL que devolvió POST /platform/correo/firma-imagen. Solo https: termina
  // como <img> en un correo que lee un tercero.
  @IsOptional()
  @IsString()
  @Length(0, 500)
  @Matches(/^(https:\/\/\S+)?$/i, { message: 'La imagen de la firma tiene que ser un link https' })
  signatureImageUrl?: string | null;

  // La imagen es la firma completa (una tarjeta) y reemplaza a la de texto.
  @IsOptional()
  @IsBoolean()
  signatureBanner?: boolean;
}

export class VistaPreviaCorreoDto {
  @IsUUID()
  senderId!: string;

  @IsString()
  @Length(0, 20000)
  body!: string;
}

export class EnviarCorreoDto {
  @IsUUID()
  senderId!: string;

  @IsString()
  @Length(3, 2000, { message: 'Escribí al menos un email de destino' })
  to!: string;

  @IsString()
  @Length(3, 200, { message: 'El asunto tiene que tener entre 3 y 200 caracteres' })
  subject!: string;

  @IsString()
  @Length(10, 20000, { message: 'El mensaje tiene que tener entre 10 y 20.000 caracteres' })
  body!: string;
}

// Escribirle a los negocios de la cartera (ver a-negocios.ts). Viajan ids de negocios, nunca direcciones: a quién se
// le escribe lo resuelve el servidor.
export class VistaPreviaANegocioDto {
  @IsUUID()
  senderId!: string;

  @IsUUID()
  businessId!: string;

  @IsString()
  @Length(0, 200)
  subject!: string;

  @IsString()
  @Length(0, 20000)
  body!: string;
}

export class EnviarANegociosDto {
  @IsUUID()
  senderId!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Elegí al menos un negocio' })
  @ArrayMaxSize(MAX_NEGOCIOS_POR_PEDIDO, { message: `Van hasta ${MAX_NEGOCIOS_POR_PEDIDO} negocios por pedido` })
  @ArrayUnique()
  @IsUUID('all', { each: true })
  businessIds!: string[];

  @IsString()
  @Length(3, 200, { message: 'El asunto tiene que tener entre 3 y 200 caracteres' })
  subject!: string;

  @IsString()
  @Length(10, 20000, { message: 'El mensaje tiene que tener entre 10 y 20.000 caracteres' })
  body!: string;
}
