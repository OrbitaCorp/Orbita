import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { DESCRIPCIONES, PALABRAS, TITULOS } from '../anuncio';

const MAX_PRESUPUESTO = 100_000_000;

export class ConectarDto {
  @IsString() @MaxLength(2000) code!: string;
  @IsString() @MaxLength(2000) state!: string;
}

export class ElegirCuentaDto {
  @Matches(/^\d{1,20}$/) customerId!: string;
}

export class BorradorDeAnuncioDto {
  @IsUUID() productId!: string;
}

export class CrearAnuncioDto {
  /** La pone el panel al abrir el formulario: repetir el pedido no crea otro anuncio. */
  @IsUUID() id!: string;
  @IsUUID() productId!: string;
  @IsArray() @ArrayMaxSize(TITULOS.max) @IsString({ each: true }) @MaxLength(200, { each: true }) titulos!: string[];
  @IsArray() @ArrayMaxSize(DESCRIPCIONES.max) @IsString({ each: true }) @MaxLength(300, { each: true }) descripciones!: string[];
  @IsArray() @ArrayMaxSize(PALABRAS.max) @IsString({ each: true }) @MaxLength(200, { each: true }) palabras!: string[];
  @IsArray() @ArrayMinSize(1, { message: 'Elegí al menos un lugar' }) @ArrayMaxSize(10) @Matches(/^\d{1,12}$/, { each: true }) lugares!: string[];
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Escribí cuánto querés gastar por día' }) @Min(1) @Max(MAX_PRESUPUESTO) presupuestoDiario!: number;
}

export class CambiarAnuncioDto {
  @IsOptional() @IsIn(['prendido', 'pausado']) estado?: 'prendido' | 'pausado';
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(MAX_PRESUPUESTO) presupuestoDiario?: number;
}
