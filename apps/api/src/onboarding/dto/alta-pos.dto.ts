import { ArrayMinSize, ArrayUnique, IsArray, IsIn } from 'class-validator';
import { CLAVES_SUBRUBROS } from '../../pos/dominio/subrubros';

/** El atajo de desarrollo del alta: el camino de verdad valida lo mismo en startCheckoutPending. */
export class AltaPosDto {
  @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsIn(CLAVES_SUBRUBROS, { each: true }) subrubros!: string[];
}
