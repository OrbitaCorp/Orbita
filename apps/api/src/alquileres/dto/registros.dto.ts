import { IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';
import { MENSAJE_FECHA, RE_FECHA, recortar, recortarObligatorio } from '../../reservas/dto/comunes.dto';
import { TIPOS, type TipoRegistro } from '../dominio/registros';

// La forma del sobre. Lo de adentro (`datos`) depende del tipo y lo mira dominio/registros.ts.

export class CrearRegistroDto {
  @IsIn(TIPOS, { message: 'Ese tipo de anotación no existe.' })
  tipo!: TipoRegistro;

  @IsOptional() @IsString() @MaxLength(20)
  estado?: string;

  @IsOptional() @IsUUID('4', { message: 'Elegí una unidad.' })
  recursoId?: string | null;

  @IsOptional() @IsUUID('4', { message: 'Elegí una reserva.' })
  reservaId?: string | null;

  @IsOptional() @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha?: string | null;

  @IsObject({ message: 'Faltan los datos.' })
  datos!: Record<string, unknown>;
}

export class CambiarRegistroDto {
  @IsInt({ message: 'Falta la versión. Recargá la página.' }) @Min(1)
  version!: number;

  @IsOptional() @IsString() @MaxLength(20)
  estado?: string;

  /** `null` le saca la fecha; sin mandarla, queda la que tenía. */
  @ValidateIf((d: CambiarRegistroDto) => d.fecha !== undefined && d.fecha !== null)
  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  fecha?: string | null;

  @IsOptional() @IsObject({ message: 'Faltan los datos.' })
  datos?: Record<string, unknown>;
}

export class CrearSerieDto {
  @IsUUID('4', { message: 'Elegí la cancha.' })
  recursoId!: string;

  @Transform(recortarObligatorio)
  @IsString() @MinLength(2, { message: 'Decí de quién es el turno.' }) @MaxLength(120)
  clienteNombre!: string;

  // El mismo formato que pide una reserva: con él se busca la ficha del cliente.
  @Transform(recortar)
  @IsOptional() @IsString() @Matches(/^[\d\s()+-]{6,30}$/, { message: 'El teléfono tiene que tener solo números (podés usar espacios, + y guiones).' })
  telefono?: string;

  /** 0 = lunes … 6 = domingo. */
  @IsInt({ message: 'Elegí el día de la semana.' }) @Min(0) @Max(6)
  dia!: number;

  @IsInt({ message: 'Elegí la hora de inicio.' }) @Min(0) @Max(1440)
  inicio!: number;

  @IsInt({ message: 'Elegí la hora de fin.' }) @Min(0) @Max(1440)
  fin!: number;

  @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  desde!: string;

  @IsOptional() @Matches(RE_FECHA, { message: MENSAJE_FECHA })
  hasta?: string | null;

  @IsOptional() @IsInt({ message: 'El precio va sin centavos.' }) @Min(0) @Max(1_000_000_000)
  precio?: number | null;
}
