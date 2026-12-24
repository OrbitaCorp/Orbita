import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { IVA_SERVICIOS, type IvaServicios } from '../reglas';

export class GuardarConfigArcaDto {
  @IsString() @MaxLength(15) cuit!: string;
  @IsIn(['MONOTRIBUTO', 'RESPONSABLE_INSCRIPTO']) condicionIva!: 'MONOTRIBUTO' | 'RESPONSABLE_INSCRIPTO';
  @Type(() => Number) @IsInt() @Min(1) @Max(99998) puntoVenta!: number;
  @IsString() @MinLength(2) @MaxLength(120) razonSocial!: string;
  @IsString() @MinLength(4) @MaxLength(160) domicilio!: string;
  @IsOptional() @IsString() @MaxLength(30) ingresosBrutos?: string;
  @IsOptional() @Matches(/^(\d{4}-\d{2}-\d{2})?$/) inicioActividades?: string;
  @IsOptional() @IsIn([1, 2, 3]) concepto?: number;
  @IsOptional() @IsIn([...IVA_SERVICIOS]) ivaServicios?: IvaServicios;
}

export class EmitirFacturaDto {
  @IsOptional() @IsIn([80, 96, 99]) docTipo?: number;
  @IsOptional() @IsString() @MaxLength(15) docNro?: string;
  @IsOptional() @IsIn([1, 4, 5, 6]) condicion?: number;
  @IsOptional() @IsString() @MaxLength(120) nombre?: string;
}

export class HabilitarArcaDto {
  @IsBoolean() habilitar!: boolean;
}
