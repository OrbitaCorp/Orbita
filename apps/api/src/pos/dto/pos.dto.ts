import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { CLAVES_SUBRUBROS, MODULOS_POS, type ModuloPos, type SubrubroPos } from '../dominio/subrubros';

const recortar = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const PRECIO_MAX = 999_999_999;
const DIA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** El contenido de cada operación lo lee dominio/operaciones.ts, de a una: ver ahí por qué. */
export class SincronizarDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  operaciones!: unknown[];
}

export class GuardarProductoDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí el nombre.' }) @MaxLength(120) nombre!: string;
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Escribí el precio.' }) @Min(0) @Max(PRECIO_MAX) precio!: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) costo?: number | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(60) codigo?: string | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(60) categoria?: string | null;
  /** Solo al crear. null: no se le lleva el stock. */
  @IsOptional() @IsInt() @Min(0) @Max(999_999) stock?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(999_999) stockMin?: number;
}

export class AjustarStockDto {
  @IsIn(['sumar', 'contar', 'dejar']) accion!: 'sumar' | 'contar' | 'dejar';
  @IsOptional() @IsInt() @Min(-999_999) @Max(999_999) cantidad?: number;
}

export class CambiarClienteDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí el nombre.' }) @MaxLength(80) nombre!: string;
  @IsOptional() @IsString() @MaxLength(30) telefono?: string | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) limite?: number | null;
}

/** Lo que sale arriba del ticket. */
export class GuardarNegocioDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí el nombre.' }) @MaxLength(60) nombre!: string;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(200) direccion?: string | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(30) telefono?: string | null;
}

/** Una promoción por cantidad. Se manda entera, también para pausarla. */
export class GuardarPromoDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí el nombre.' }) @MaxLength(60) nombre!: string;
  @IsInt() @Min(2, { message: 'Tiene que llevar al menos dos.' }) @Max(50) lleva!: number;
  @IsInt() @Min(1, { message: 'Tiene que pagar al menos una.' }) @Max(49) paga!: number;
  @IsInt() @Min(1, { message: 'El descuento va de 1 a 100.' }) @Max(100, { message: 'El descuento va de 1 a 100.' }) descuento!: number;
  @IsBoolean() combina!: boolean;
  @IsArray() @ArrayMaxSize(300, { message: 'Son demasiados productos: elegí una categoría entera.' }) @ArrayUnique() @IsString({ each: true }) variantes!: string[];
  @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsString({ each: true }) categorias!: string[];
  @IsOptional() @Matches(DIA, { message: 'Esa fecha no es válida.' }) desde?: string | null;
  @IsOptional() @Matches(DIA, { message: 'Esa fecha no es válida.' }) hasta?: string | null;
  @IsArray() @ArrayUnique() @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true }) dias!: number[];
  @IsBoolean() activa!: boolean;
}

export class GuardarConfigDto {
  @IsIn([58, 80]) anchoTicket!: 58 | 80;
  @IsOptional() @IsString() @MaxLength(160) leyendaTicket?: string | null;
  /** Sin mandarlos (una caja que quedó abierta con la versión anterior) no se tocan. */
  @IsOptional() @IsArray() @ArrayMinSize(1, { message: 'Elegí al menos un rubro.' }) @ArrayUnique() @IsIn(CLAVES_SUBRUBROS, { each: true }) subrubros?: SubrubroPos[];
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(MODULOS_POS, { each: true }) modulos?: ModuloPos[];
  @IsOptional() @IsIn(['lista', 'botones']) vista?: 'lista' | 'botones' | null;
}

export class VerVentasDto {
  @IsOptional() @Matches(DIA) fecha?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) pagina?: number;
}
