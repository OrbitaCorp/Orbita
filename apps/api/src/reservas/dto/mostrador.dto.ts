import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { LIMITES_MEMBRESIAS } from '../dominio/membresias-turnos';
import { MEDIOS, type Medio } from '../reservas-membresias.service';
import { MENSAJE_FECHA, RE_FECHA, recortar, recortarObligatorio } from './comunes.dto';

// ─── El sitio ────────────────────────────────────────────────────────────────

/** Con sesión no hace falta decir quién es; sin sesión, nombre y teléfono (el servicio lo pide). */
export class QuienDto {
  @IsOptional() @IsString() @MaxLength(200)
  sesion?: string;

  @Transform(recortar) @IsOptional() @IsString() @MinLength(2, { message: 'Decinos tu nombre.' }) @MaxLength(120)
  nombre?: string;

  @Transform(recortar) @IsOptional() @IsString()
  @Matches(/^(?=(?:\D*\d){7})[\d\s()+-]{6,30}$/, { message: 'Revisá el teléfono: va con característica y sin letras.' })
  telefono?: string;

  @Transform(recortar) @IsOptional() @IsString() @MaxLength(200)
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: 'Revisá el email: no parece una dirección válida.' })
  email?: string;
}

export class SesionDto {
  @IsString() @MinLength(20) @MaxLength(200)
  sesion!: string;
}

export class CodigoDto {
  @Transform(recortarObligatorio) @Matches(/^\d{6}$/, { message: 'El código son 6 números.' })
  codigo!: string;
}

export class PedirPremioDto extends SesionDto {
  @IsString() @MinLength(1) @MaxLength(60)
  premioId!: string;
}

export class LlegueDto extends QuienDto {
  @IsOptional() @IsUUID('4')
  servicioId?: string;
}

export class PedirMembresiaDto extends QuienDto {
  @IsString() @MinLength(1) @MaxLength(60)
  planId!: string;
}

export class PagoDto {
  @Matches(/^\d{1,30}$/, { message: 'Ese pago no existe.' })
  pago!: string;
}

// ─── El panel ────────────────────────────────────────────────────────────────

export class ClaveQueryDto {
  @IsString() @MinLength(1) @MaxLength(260)
  clave!: string;
}

export class EntreFechasDto {
  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  desde!: string;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  hasta!: string;
}

export class PagarMembresiaDto {
  /** De quién: la clave de su ficha en Clientes. Sin esto, la de quien la pidió (`pedidoId`). */
  @IsOptional() @IsString() @MinLength(1) @MaxLength(260)
  clave?: string;

  /** El pedido del sitio o del mostrador que se resuelve con este pago. */
  @IsOptional() @IsUUID('4')
  pedidoId?: string;

  @IsString() @MinLength(1) @MaxLength(60)
  planId!: string;

  @IsInt() @Min(LIMITES_MEMBRESIAS.meses[0]) @Max(LIMITES_MEMBRESIAS.meses[1], { message: 'Se pueden anotar hasta 12 meses juntos.' })
  meses!: number;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Revisá cuánto pagó.' }) @Min(0, { message: 'Revisá cuánto pagó.' }) @Max(100_000_000)
  monto!: number;

  @IsIn(MEDIOS, { message: 'Elegí cómo pagó.' })
  medio!: Medio;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha!: string;

  @Transform(recortar) @IsOptional() @IsString() @MaxLength(200)
  nota?: string;

  /** Una por intento: dos clics son un solo pago. */
  @IsUUID('4')
  intento!: string;
}

export class AltaMembresiaDto extends ClaveQueryDto {
  @IsString() @MinLength(1) @MaxLength(60)
  planId!: string;
}

export class AtendidoDto {
  @IsUUID('4', { message: 'Elegí quién lo atendió.' })
  recursoId!: string;

  @IsUUID('4', { message: 'Elegí qué se hizo.' })
  servicioId!: string;
}
