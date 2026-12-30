import { ArrayMaxSize, IsArray, IsIn } from 'class-validator';
import { IDIOMAS, type Idioma } from '../idiomas-del-sitio';

export class ElegirIdiomasDto {
  @IsArray()
  @ArrayMaxSize(IDIOMAS.length)
  @IsIn(IDIOMAS, { each: true, message: 'Los idiomas disponibles son inglés y portugués' })
  idiomas!: Idioma[];
}
