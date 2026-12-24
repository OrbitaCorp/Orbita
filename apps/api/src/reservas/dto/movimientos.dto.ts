import { ReservaMovimientoTipo } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { MENSAJE_FECHA, ModuloQueryDto, RE_FECHA, recortar, recortarObligatorio } from './comunes.dto';

export class ListarMovimientosQueryDto extends ModuloQueryDto {
  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  desde!: string;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  hasta!: string;
}

export class CrearMovimientoDto extends ModuloQueryDto {
  @IsEnum(ReservaMovimientoTipo, { message: 'Tiene que ser un gasto del negocio, un gasto propio o un adelanto.' })
  tipo!: ReservaMovimientoTipo;

  /** A quién se le dio el adelanto. En un gasto propio no hace falta: es de quien lo anota. */
  @Transform(recortar) @IsOptional() @IsString() @MaxLength(60)
  personaId?: string;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha!: string;

  @Transform(recortarObligatorio) @IsString() @MinLength(2, { message: 'Contá en qué se fue: por ejemplo, "Navajas".' }) @MaxLength(120)
  concepto!: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El monto tiene que ser un número.' }) @Min(1, { message: 'El monto tiene que ser mayor que cero.' }) @Max(100_000_000)
  monto!: number;
}
