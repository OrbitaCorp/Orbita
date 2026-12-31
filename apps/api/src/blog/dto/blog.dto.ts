import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUrl, IsUUID, MaxLength, MinLength, ValidateIf, ValidateNested } from 'class-validator';

export const MAX_PARTES = 12;

/** Una parte de la nota: un subtítulo opcional y su texto. Todo texto plano, nunca HTML. */
export class ParteDto {
  @IsString()
  @MaxLength(120)
  titulo!: string;

  @IsString()
  @MaxLength(4000)
  texto!: string;
}

export class GuardarNotaDto {
  @IsString()
  @MinLength(3, { message: 'Escribí el título de la nota' })
  @MaxLength(120)
  title!: string;

  @IsString()
  @MaxLength(300)
  excerpt!: string;

  @IsArray()
  @ArrayMaxSize(MAX_PARTES)
  @ValidateNested({ each: true })
  @Type(() => ParteDto)
  sections!: ParteDto[];

  @ValidateIf((o: GuardarNotaDto) => o.imageUrl !== null)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  imageUrl!: string | null;

  /** El destino del que habla: la nota lo enlaza y su página enlaza la nota. */
  @ValidateIf((o: GuardarNotaDto) => o.productId !== null)
  @IsUUID()
  productId!: string | null;

  @IsIn(['DRAFT', 'PUBLISHED'])
  status!: 'DRAFT' | 'PUBLISHED';
}

export class BorradorDto {
  @IsString()
  @MinLength(5, { message: 'Contanos de qué querés que trate la nota' })
  @MaxLength(300)
  tema!: string;

  @IsOptional()
  @IsUUID()
  productId?: string;
}
