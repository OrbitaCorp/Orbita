import { Transform } from 'class-transformer';
import { IsInt, IsString, IsUUID, Max, MaxLength, Min, MinLength, NotEquals } from 'class-validator';
import { LIMITES_PUNTOS } from '../dominio/puntos-turnos';
import { recortarObligatorio } from './comunes.dto';

/** De quién: la clave de su ficha en Clientes. */
export class PuntosQueryDto {
  @IsString() @MinLength(1) @MaxLength(260)
  clave!: string;
}

export class CanjearPuntosDto extends PuntosQueryDto {
  @IsString() @MinLength(1) @MaxLength(60)
  premioId!: string;

  /** Lo que el panel mostraba que costaba: si el negocio cambió el precio mientras tanto, no se cobra otra cosa. */
  @IsInt() @Min(1) @Max(LIMITES_PUNTOS.premio[1])
  puntos!: number;

  /** Una por intento: dos clics son un solo canje. */
  @IsUUID('4')
  intento!: string;
}

export class AjustarPuntosDto extends PuntosQueryDto {
  /** Con signo: positivo suma, negativo resta. */
  @IsInt({ message: 'Los puntos van en números enteros.' })
  @NotEquals(0, { message: 'Escribí cuántos puntos sumar o restar.' })
  @Min(-LIMITES_PUNTOS.ajuste[1], { message: 'Son demasiados puntos.' }) @Max(LIMITES_PUNTOS.ajuste[1], { message: 'Son demasiados puntos.' })
  puntos!: number;

  @Transform(recortarObligatorio) @IsString() @MinLength(3, { message: 'Contá por qué: queda en su historial.' }) @MaxLength(120)
  motivo!: string;

  @IsUUID('4')
  intento!: string;
}
