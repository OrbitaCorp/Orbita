import { IsString, IsUUID, MaxLength } from 'class-validator';

/** Elegir a qué espacio entrar después de un login que sirvió en más de uno. */
export class ElegirEspacioDto {
  // El comprobante nombra cada espacio de la cuenta, a unos 100 caracteres cada uno: con 4000 no entraba nadie que tuviera más de 37.
  @IsString()
  @MaxLength(30_000)
  ticket!: string;

  @IsUUID()
  businessId!: string;
}

/** Pasar a otro espacio de la misma cuenta desde el panel. */
export class CambiarEspacioDto {
  @IsUUID()
  businessId!: string;
}
