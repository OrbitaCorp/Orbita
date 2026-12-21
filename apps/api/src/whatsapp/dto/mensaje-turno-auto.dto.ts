import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AUTOMATICOS, type Automatico } from '../mensajes-turnos';

/** Un mensaje de después del turno que sale solo: mandarlo a revisión de Meta (texto) o prenderlo/apagarlo (activo). */
export class MensajeTurnoAutoDto {
  @IsIn(AUTOMATICOS as unknown as string[], { message: 'El mensaje es completado, ausente o cancelado.' })
  id!: Automatico;

  @IsOptional()
  @IsString()
  @MaxLength(600, { message: 'El mensaje puede tener hasta 600 caracteres.' })
  texto?: string;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
