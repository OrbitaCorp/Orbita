import { Transform } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';

export class CancelBusinessDto {
  // Por qué se va, si lo quiso contar. Nunca frena la baja: uno largo se corta y uno que no es texto se ignora.
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.slice(0, 300) : undefined))
  motivo?: string;
}
