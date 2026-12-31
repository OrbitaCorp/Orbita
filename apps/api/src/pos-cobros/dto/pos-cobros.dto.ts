import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';

const recortar = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** QR: en la pantalla de la caja. Las tarjetas: en un posnet de esa caja. */
export const MEDIOS_COBRO = ['QR', 'DEBIT_CARD', 'CREDIT_CARD'] as const;
export type MedioCobro = (typeof MEDIOS_COBRO)[number];
export const PROVEEDORES = ['MERCADOPAGO', 'PAYWAY', 'NAVE', 'CLOVER'] as const;

export class CrearCobroDto {
  /** Lo pone la caja: pedirlo dos veces no crea dos cobros. */
  @IsUUID() id!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01, { message: 'Poné un importe.' }) @Max(999_999_999) monto!: number;
  @IsOptional() @IsIn(MEDIOS_COBRO) medio?: MedioCobro;
  @IsOptional() @IsIn(PROVEEDORES) proveedor?: (typeof PROVEEDORES)[number];
  /** Solo las usa Payway, que las pide siempre: en los demás se eligen en el posnet. */
  @IsOptional() @IsInt() @Min(1) @Max(24) cuotas?: number;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(50) puesto?: string;
}
export class LotePaywayDto {
  /** Ya lo cerró a mano en el aparato. */
  @IsOptional() @IsBoolean() aMano?: boolean;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(50) puesto?: string;
}
export class PuestoDto {
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(50) puesto?: string;
}

/** Un posnet de los que da el proveedor. */
export class ElegirPosnetDto extends PuestoDto {
  /** null: esta caja deja de usar posnet. */
  @ValidateIf((d: ElegirPosnetDto) => d.posnet !== null) @IsString() @IsNotEmpty() @MaxLength(80) posnet!: string | null;
}

// ─── Mercado Pago ───
export class ElegirSucursalDto {
  @IsString() @IsNotEmpty() @MaxLength(40) id!: string;
}
export class CrearSucursalDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí la calle.' }) @MaxLength(100) calle!: string;
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí el número.' }) @MaxLength(10) numero!: string;
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí la ciudad.' }) @MaxLength(80) ciudad!: string;
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Elegí la provincia.' }) @MaxLength(80) provincia!: string;
}

// ─── Payway ───
export class ConectarPaywayDto {
  @Transform(recortar) @IsString() @MaxLength(20) cuit!: string;
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Pegá la clave pública.' }) @MaxLength(200) clavePublica!: string;
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Pegá la clave secreta.' }) @MaxLength(200) claveSecreta!: string;
}
export class ElegirTerminalDto extends PuestoDto {
  /** null: esta caja deja de usarla. */
  @Transform(recortar) @ValidateIf((d: ElegirTerminalDto) => d.terminal !== null)
  @Matches(/^\d{4,8}$/, { message: 'El número de terminal tiene hasta 8 números, sin espacios.' }) terminal!: string | null;
}

// ─── Nave ───
export class ElegirPuntoDto extends PuestoDto {
  /** null: esta caja deja de usarlo. */
  @Transform(recortar) @ValidateIf((d: ElegirPuntoDto) => d.punto !== null)
  @IsUUID(undefined, { message: 'Ese ID no está completo. Copialo entero del archivo de Nave.' }) punto!: string | null;
}

// ─── Clover ───
export class VincularCloverDto {
  /** Lo que se firmó al empezar. */
  @IsString() @IsNotEmpty() @MaxLength(600) vinculo!: string;
  @Matches(/^[\w-]{1,40}$/) comercio!: string;
  @IsString() @IsNotEmpty() @MaxLength(400) code!: string;
}
