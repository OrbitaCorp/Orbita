import { IsString, IsUUID, MaxLength } from 'class-validator';

/** Elegir a qué espacio entrar después de un login que sirvió en más de uno. */
export class ElegirEspacioDto {
  @IsString()
  @MaxLength(4000)
  ticket!: string;

  @IsUUID()
  businessId!: string;
}

/** Pasar a otro espacio de la misma cuenta desde el panel. */
export class CambiarEspacioDto {
  @IsUUID()
  businessId!: string;
}
