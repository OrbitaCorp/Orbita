import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { MENSAJE_FECHA, RE_FECHA, recortarObligatorio } from '../../reservas/dto/comunes.dto';

/** «Avisame si se libera», desde el sitio: un horario (inicio y fin) o unas noches (fecha y salida). */
export class PedirAvisoDto {
  @IsUUID('4', { message: 'Elegí qué querés reservar.' })
  recursoId!: string;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha!: string;

  @IsOptional() @IsInt() @Min(0) @Max(1440)
  inicio?: number;

  @IsOptional() @IsInt() @Min(1) @Max(1440)
  fin?: number;

  @IsOptional() @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  salida?: string;

  @Transform(recortarObligatorio) @IsString() @MinLength(2, { message: 'Decinos tu nombre.' }) @MaxLength(120)
  nombre!: string;

  @Transform(recortarObligatorio) @IsString()
  @Matches(/^(?=(?:\D*\d){8,15}\D*$)[\d\s()+-]{8,30}$/, { message: 'Escribí un celular con código de área.' })
  telefono!: string;
}
