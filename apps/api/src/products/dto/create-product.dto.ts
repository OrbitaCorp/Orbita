import { IsString, IsOptional, IsNumber, IsInt, IsBoolean, IsUUID, IsArray, IsIn, ValidateNested, Validate, ValidatorConstraint, ValidatorConstraintInterface, ValidationArguments, Min, Max, MaxLength, ArrayMaxSize, IsNotEmpty, Matches } from 'class-validator';
import { Type } from 'class-transformer';

// Mismo criterio y mismo regex que StorefrontConfig.videoUrl (ver
// update-storefront-config.dto.ts) — un link https (YouTube, Vimeo, o el
// archivo subido) o vacío.
const URL_VIDEO = /^(https:\/\/\S*)?$/;
const URL_VIDEO_MENSAJE = 'El video tiene que ser un link https (YouTube, Vimeo, o el archivo del video)';

// Topes (auditoría interna 10/09, ítem `api.products`): antes nada tenía
// largo ni cantidad, y un solo POST con miles de variantes armaba una
// transacción de miles de round-trips contra la base. Holgados contra lo que
// hay en producción al 10/09 (el producto más grande: 12 variantes, 2
// opciones, 7 valores por opción, 13 especificaciones, nombre de 44).
const MAX_PRECIO = 1_000_000_000;
const MAX_STOCK = 1_000_000;

@ValidatorConstraint({ name: 'minBasePrice', async: false })
class MinBasePriceConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    const obj = args.object as { byOrder?: boolean } | undefined;
    const min = obj?.byOrder ? 0 : 0.01;
    return typeof value === 'number' && !Number.isNaN(value) && value >= min;
  }
  defaultMessage(args: ValidationArguments): string {
    const obj = args.object as { byOrder?: boolean } | undefined;
    return obj?.byOrder ? 'El precio no puede ser negativo' : 'El precio debe ser mayor a $0';
  }
}

@ValidatorConstraint({ name: 'variantsMinPrice', async: false })
class VariantsMinPriceConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    if (!Array.isArray(value)) return true;
    const obj = args.object as { byOrder?: boolean } | undefined;
    if (obj?.byOrder) return true;
    return value.every((v) => typeof (v as { price?: unknown })?.price !== 'number' || (v as { price: number }).price >= 0.01);
  }
  defaultMessage(): string {
    return 'El precio de la variante debe ser mayor a $0';
  }
}

class ProductVariantInput {
  // Presente en PUT para reconciliar contra una variante existente del producto;
  // ausente (o no matcheado) → se crea como variante nueva.
  @IsOptional() @IsUUID() id?: string;
  @IsOptional() @IsString() @MaxLength(64) sku?: string;
  @IsNumber() @Min(0, { message: 'El precio de la variante no puede ser negativo' }) @Max(MAX_PRECIO) price!: number;
  @IsOptional() @IsNumber() @Min(0.01, { message: 'El precio de comparación de la variante debe ser mayor a $0' }) @Max(MAX_PRECIO) comparePrice?: number;
  // Costo propio de esta variante (un talle que se repuso a otro precio). Ausente o null = usa el costo del producto.
  @IsOptional() @IsNumber() @Min(0, { message: 'El costo de la variante no puede ser negativo' }) @Max(MAX_PRECIO) cost?: number | null;
  @IsArray() @ArrayMaxSize(5) @IsString({ each: true }) @MaxLength(60, { each: true }) optionValues!: string[];
  // En POST es el stock con el que nace la variante. En PUT, para una variante
  // que ya existe, es el stock al que debe QUEDAR: el service calcula el delta
  // y registra un movimiento de ajuste (ver products.service.ts).
  @IsOptional() @IsInt() @Min(0, { message: 'El stock inicial no puede ser negativo' }) @Max(MAX_STOCK) initialStock?: number;
  @IsOptional() @IsInt() @Min(0, { message: 'El stock mínimo no puede ser negativo' }) @Max(MAX_STOCK) stockMin?: number;
  // false = esta combinación no se ofrece (ej. "Azul" no viene en "XL"). La
  // fila se crea/conserva igual — nunca se borra por esto. Default true si se
  // omite, para no romper otros callers que todavía no manden el campo.
  @IsOptional() @IsBoolean() isActive?: boolean;
  // Solo en una VIDRERIA (modo SHOWCASE): false = el negocio dejó el stock en blanco y la tienda no muestra unidades,
  // "Sin stock" ni "Últimas unidades" de esta variante. En una tienda con checkout se ignora: el stock es obligatorio.
  @IsOptional() @IsBoolean() showStock?: boolean;
}
class ProductOptionInput {
  @IsString() @IsNotEmpty() @MaxLength(40) name!: string;
  @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(60, { each: true }) values!: string[];
  // A lo sumo una opción del producto puede ser la "visual" (la única con
  // fotos por valor, ej. Color) — el service rechaza si llega más de una en true.
  @IsOptional() @IsBoolean() isVisual?: boolean;
}
class ProductSpecInput {
  @IsString() @MaxLength(60) label!: string;
  @IsString() @MaxLength(300) value!: string;
}
export class CreateProductDto {
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  // Obligatoria: sin categoría el producto no aparece agrupado en ningún
  // lado del catálogo del cliente. El frontend ya bloquea el paso 1 si no
  // hay ninguna categoría creada — esto es el resguardo del lado del server.
  @IsUUID(undefined, { message: 'Debés seleccionar una categoría' }) categoryId!: string;
  @IsNumber() @Validate(MinBasePriceConstraint) @Max(MAX_PRECIO) basePrice!: number;
  @IsOptional() @IsNumber() @Min(0.01, { message: 'El precio de comparación debe ser mayor a $0' }) @Max(MAX_PRECIO) comparePrice?: number;
  @IsOptional() @IsNumber() @Min(0, { message: 'El costo no puede ser negativo' }) @Max(MAX_PRECIO) cost?: number;
  @IsOptional() @IsIn(['PUBLISHED', 'DRAFT']) status?: 'PUBLISHED' | 'DRAFT';
  // "Fondo con IA" (modo premium): flat (plano, la mayoría) o volume (con
  // volumen) — decide si esa función usa Gemini o Workers AI, ver
  // ImageStudioService.generatePremiumBackground(). El panel sugiere un
  // default según la categoría; el vendedor lo puede cambiar. Default 'flat'
  // si se omite (mismo default que Product.photoType en el schema).
  @IsOptional() @IsIn(['flat', 'volume']) photoType?: 'flat' | 'volume';
  // "Se hace por pedido": sin stock, solo se consulta por WhatsApp (ver Product.byOrder). Omitido en un PUT = no cambia.
  @IsOptional() @IsBoolean() byOrder?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsUUID('4', { each: true }) tagIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => ProductOptionInput) options?: ProductOptionInput[];
  @IsArray() @ArrayMaxSize(200) @Validate(VariantsMinPriceConstraint) @ValidateNested({ each: true }) @Type(() => ProductVariantInput) variants!: ProductVariantInput[];
  // Especificaciones técnicas opcionales — igual que el resto del DTO, el
  // wizard manda la lista completa cada vez (se pisa entera, no es un patch
  // parcial); ausente/vacía = el producto no tiene, el storefront no
  // muestra la tabla de "Características". Tope 30 (la IA sugiere hasta 20).
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => ProductSpecInput) specs?: ProductSpecInput[];
  @IsOptional() @IsString() @MaxLength(500) @Matches(URL_VIDEO, { message: URL_VIDEO_MENSAJE }) videoUrl?: string;
}
