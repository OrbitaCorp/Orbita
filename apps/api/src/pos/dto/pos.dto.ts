import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { APAGABLES, CLAVES_AVISOS, type AvisoPos } from '../dominio/avisos';
import { METODOS, type Metodo } from '../dominio/operaciones';
import { UNIDADES, type Unidad } from '../dominio/medida';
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

/** Lo propio del mostrador de un producto. Se manda entero; null o vacío lo saca. */
export class ExtraProductoDto {
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(PRECIO_MAX) mayor?: number | null;
  /** Lo que valen doce juntas. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(PRECIO_MAX) docena?: number | null;
  @IsOptional() @IsInt() @Min(2, { message: 'Un bulto trae al menos dos.' }) @Max(9_999) bultoUnidades?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(PRECIO_MAX) bultoPrecio?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(PRECIO_MAX) envase?: number | null;
  @IsOptional() @IsBoolean() pideSerie?: boolean;
  @IsOptional() @IsString() @MaxLength(60) sueltoId?: string | null;
  /** Cuánto trae la bolsa, en la unidad del producto suelto. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(9_999) sueltoTrae?: number | null;
}

/** Un talle y color de un producto. */
export class VarianteDto {
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(30) talle?: string | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(30) color?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(999_999) stock?: number | null;
}
export class AgregarVariantesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200, { message: 'Son demasiadas combinaciones.' }) @ValidateNested({ each: true }) @Type(() => VarianteDto) variantes!: VarianteDto[];
}

export class GuardarProductoDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí el nombre.' }) @MaxLength(120) nombre!: string;
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Escribí el precio.' }) @Min(0) @Max(PRECIO_MAX) precio!: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) costo?: number | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(60) codigo?: string | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(60) categoria?: string | null;
  /** Sin mandarla (una caja con la versión anterior) queda como estaba. */
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(60) marca?: string | null;
  /** null: por unidad. Sin mandarla (una caja con la versión anterior) queda como estaba. */
  @IsOptional() @IsIn(UNIDADES) unidad?: Unidad | null;
  /** Solo al crear. null: no se le lleva el stock. Va en kilos o metros si se vende así; si no, entero. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) @Max(999_999) stock?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) @Max(999_999) stockMin?: number;
  /** Sin mandarlo queda como estaba. */
  @IsOptional() @ValidateNested() @Type(() => ExtraProductoDto) extra?: ExtraProductoDto;
  /** Solo al crear: sus talles y colores. */
  @IsOptional() @IsArray() @ArrayMaxSize(200, { message: 'Son demasiadas combinaciones.' }) @ValidateNested({ each: true }) @Type(() => VarianteDto) variantes?: VarianteDto[];
  /** Al cambiar uno con talles: el precio y el costo van a todos. */
  @IsOptional() @IsBoolean() todos?: boolean;
}

export class PrecioDto {
  @IsString() @MaxLength(60) id!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) precio!: number;
  /** Si no viene, el costo queda como estaba. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) costo?: number;
}
export class CambiarPreciosDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(2_000) @ArrayUnique((p: PrecioDto) => p?.id) @ValidateNested({ each: true }) @Type(() => PrecioDto) precios!: PrecioDto[];
}

/** Una fila de la planilla. Lo que no viene, en uno que ya está queda como estaba. */
export class FilaProductoDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Falta el nombre.' }) @MaxLength(120) nombre!: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) precio?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) costo?: number | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(60) codigo?: string | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(60) categoria?: string | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(60) marca?: string | null;
  /** Solo para los nuevos. */
  @IsOptional() @IsIn(UNIDADES) unidad?: Unidad | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) @Max(999_999) stock?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) @Max(999_999) stockMin?: number | null;
}
export class ImportarProductosDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500, { message: 'Son demasiados juntos: probá con menos.' }) @ValidateNested({ each: true }) @Type(() => FilaProductoDto) filas!: FilaProductoDto[];
}

export class PonerCodigosDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500, { message: 'Son demasiados juntos: probá con menos.' }) @ArrayUnique() @IsString({ each: true }) ids!: string[];
}

export class MermaDto {
  @IsString() @MaxLength(60) varianteId!: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(999_999) cantidad!: number;
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Poné qué pasó.' }) @MaxLength(60) motivo!: string;
}
export class LoteDto {
  @IsString() @MaxLength(60) varianteId!: string;
  @Matches(DIA, { message: 'Esa fecha no es válida.' }) vence!: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(999_999) cantidad!: number;
}
export class RenglonCompraDto {
  @IsString() @MaxLength(60) varianteId!: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(999_999) cantidad!: number;
  /** Lo que costó cada uno (o el kilo, o el metro). */
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) costo!: number;
  /** El precio de venta nuevo, si cambia. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) precio?: number | null;
  @IsOptional() @Matches(DIA, { message: 'Esa fecha no es válida.' }) vence?: string | null;
}
export class CompraDto {
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(80) proveedor?: string | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(40) comprobante?: string | null;
  @Matches(DIA, { message: 'Esa fecha no es válida.' }) fecha!: string;
  @IsArray() @ArrayMinSize(1, { message: 'Agregá al menos un producto.' }) @ArrayMaxSize(300) @ArrayUnique((r: RenglonCompraDto) => r?.varianteId) @ValidateNested({ each: true }) @Type(() => RenglonCompraDto) renglones!: RenglonCompraDto[];
  /** true: ya se pagó entera. */
  @IsBoolean() pagada!: boolean;
}
export class CorteDto {
  @IsString() @MaxLength(60) varianteId!: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(9_999) cantidad!: number;
}
export class DesposteDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Poné qué despostaste.' }) @MaxLength(120) nombre!: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(9_999) kilos!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) costo!: number;
  @Matches(DIA, { message: 'Esa fecha no es válida.' }) fecha!: string;
  @IsArray() @ArrayMinSize(1, { message: 'Agregá al menos un corte.' }) @ArrayMaxSize(100) @ArrayUnique((c: CorteDto) => c?.varianteId) @ValidateNested({ each: true }) @Type(() => CorteDto) cortes!: CorteDto[];
}
export class RenglonAlProveedorDto {
  @IsString() @MaxLength(60) varianteId!: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(999_999) cantidad!: number;
}
export class DevolverCompraDto {
  @IsArray() @ArrayMinSize(1, { message: 'Elegí qué se devuelve.' }) @ArrayMaxSize(300) @ArrayUnique((r: RenglonAlProveedorDto) => r?.varianteId) @ValidateNested({ each: true }) @Type(() => RenglonAlProveedorDto) renglones!: RenglonAlProveedorDto[];
  /** true: devolvió la plata de lo que ya estaba pago. false: queda a favor. */
  @IsBoolean() reembolso!: boolean;
}
export class PagarCompraDto { @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(PRECIO_MAX) monto!: number }
export class GuardarProveedorDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí el nombre.' }) @MaxLength(80) nombre!: string;
  /** Con quién se habla ahí. */
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(80) contacto?: string | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(30) telefono?: string | null;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(120) email?: string | null;
}
export class GuardarGastoDto {
  @Matches(DIA, { message: 'Esa fecha no es válida.' }) fecha!: string;
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Poné en qué se gastó.' }) @MaxLength(40) categoria!: string;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(120) detalle?: string | null;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01, { message: 'Poné cuánto fue.' }) @Max(PRECIO_MAX) monto!: number;
}
export class AbrirBolsaDto { @IsInt() @Min(1) @Max(99) cantidad!: number }
export class GuardarSucursalDto {
  @Transform(recortar) @IsString() @IsNotEmpty({ message: 'Escribí el nombre.' }) @MaxLength(60) nombre!: string;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(200) direccion?: string | null;
  /** Guarda mercadería, no vende. */
  @IsBoolean() deposito!: boolean;
}
export class PaseDto {
  @IsUUID() desde!: string;
  @IsUUID() hasta!: string;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(160) nota?: string | null;
  @IsArray() @ArrayMinSize(1, { message: 'Agregá al menos un producto.' }) @ArrayMaxSize(300) @ArrayUnique((r: RenglonAlProveedorDto) => r?.varianteId) @ValidateNested({ each: true }) @Type(() => RenglonAlProveedorDto) renglones!: RenglonAlProveedorDto[];
}
export class RenglonADevolverDto {
  @IsUUID() itemId!: string;
  @IsInt() @Min(1) @Max(99_999) cantidad!: number;
}
/** Parte de una venta que vuelve. El id lo pone la caja: repetir el pedido no devuelve dos veces. */
export class DevolverVentaDto {
  @IsUUID() id!: string;
  @IsArray() @ArrayMinSize(1, { message: 'Elegí qué se devuelve.' }) @ArrayMaxSize(300) @ArrayUnique((r: RenglonADevolverDto) => r?.itemId) @ValidateNested({ each: true }) @Type(() => RenglonADevolverDto) renglones!: RenglonADevolverDto[];
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) monto!: number;
  @IsIn(METODOS) metodo!: Metodo;
  /** false: volvió roto o vencido, no se puede vender de nuevo. */
  @IsBoolean() repone!: boolean;
  @IsOptional() @IsString() @MaxLength(30) puesto?: string;
}
export class GuardarCuponDto {
  @Transform(recortar) @IsString() @Matches(/^[\p{L}\p{N} _-]{2,30}$/u, { message: 'El código lleva letras y números, entre 2 y 30.' }) codigo!: string;
  @IsOptional() @IsInt() @Min(1, { message: 'El descuento va de 1 a 100.' }) @Max(100, { message: 'El descuento va de 1 a 100.' }) porcentaje?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(PRECIO_MAX) monto?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(PRECIO_MAX) minimo?: number | null;
  @IsOptional() @Matches(DIA, { message: 'Esa fecha no es válida.' }) desde?: string | null;
  @IsOptional() @Matches(DIA, { message: 'Esa fecha no es válida.' }) hasta?: string | null;
  @IsOptional() @IsInt() @Min(1) @Max(999_999) usosMax?: number | null;
  @IsBoolean() activo!: boolean;
}
export class PuestoDto { @IsOptional() @IsString() @MaxLength(30) puesto?: string }
export class ReporteDto {
  @Matches(DIA, { message: 'Esa fecha no es válida.' }) desde!: string;
  @Matches(DIA, { message: 'Esa fecha no es válida.' }) hasta!: string;
  /** Sin ella, todas. */
  @IsOptional() @IsUUID() sucursal?: string;
}

export class AjustarStockDto {
  @IsIn(['sumar', 'contar', 'dejar']) accion!: 'sumar' | 'contar' | 'dejar';
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(-999_999) @Max(999_999) cantidad?: number;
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

/** Cómo es una etiqueta de balanza: dos cifras fijas, el número del producto y el peso o el importe. */
export class FormatoBalanzaDto {
  @Matches(/^2\d$/, { message: 'La etiqueta tiene que empezar con 2.' }) prefijo!: string;
  @IsIn([4, 5, 6]) codigo!: 4 | 5 | 6;
  @IsIn(['peso', 'importe']) dato!: 'peso' | 'importe';
  @IsInt() @Min(0) @Max(4) decimales!: number;
}

export class GuardarConfigDto {
  @IsIn([58, 80]) anchoTicket!: 58 | 80;
  @IsOptional() @IsString() @MaxLength(160) leyendaTicket?: string | null;
  /** Sin mandarlos (una caja que quedó abierta con la versión anterior) no se tocan. */
  @IsOptional() @IsArray() @ArrayMinSize(1, { message: 'Elegí al menos un rubro.' }) @ArrayUnique() @IsIn(CLAVES_SUBRUBROS, { each: true }) subrubros?: SubrubroPos[];
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(MODULOS_POS, { each: true }) modulos?: ModuloPos[];
  @IsOptional() @IsIn(['lista', 'botones']) vista?: 'lista' | 'botones' | null;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ArrayUnique((b: FormatoBalanzaDto) => b?.prefijo) @ValidateNested({ each: true }) @Type(() => FormatoBalanzaDto) balanza?: FormatoBalanzaDto[];
  /** Las cajas además de la principal. */
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ArrayUnique() @IsString({ each: true }) @MaxLength(30, { each: true }) puestos?: string[];
  /** Los avisos que el dueño apagó para todos. */
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(APAGABLES, { each: true }) avisosApagados?: string[];
}

export class ElegirAvisosDto {
  @IsArray() @ArrayUnique() @IsIn(CLAVES_AVISOS, { each: true }) apagados!: AvisoPos[];
}

export class VerVentasDto {
  @IsOptional() @Matches(DIA) fecha?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) pagina?: number;
  @IsOptional() @Transform(recortar) @IsString() @MaxLength(60) buscar?: string;
}
