import { IsString, MaxLength } from 'class-validator';

export class GuardarPixelDto {
  @IsString() @MaxLength(40) pixelId!: string;
}

export class GuardarClaveMetaDto {
  @IsString() @MaxLength(1000) clave!: string;
}
