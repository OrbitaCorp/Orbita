import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { recortar } from './comunes.dto';

export class NotaPilotoDto {
  /** En qué pantalla del panel estaba. */
  @Transform(recortar) @IsString() @MinLength(1) @MaxLength(80)
  pantalla!: string;

  @Transform(recortar) @IsString() @MinLength(1, { message: 'Hay una nota vacía.' }) @MaxLength(2000, { message: 'Cada nota puede tener hasta 2000 caracteres.' })
  texto!: string;
}

export class ComentariosPilotoDto {
  /** Quién escribe: en un piloto pueden entrar varias personas con la misma cuenta. */
  @Transform(recortar) @IsOptional() @IsString() @MaxLength(80)
  quien?: string;

  @IsArray() @ArrayMinSize(1, { message: 'Escribí al menos una nota.' }) @ArrayMaxSize(50, { message: 'Se pueden enviar hasta 50 notas por vez.' })
  @ValidateNested({ each: true }) @Type(() => NotaPilotoDto)
  notas!: NotaPilotoDto[];
}
