import { IsIn, IsNumber, IsPositive, IsString, Matches, MaxLength, Min } from 'class-validator';
import type { GastoDelMes } from '../gasto';

/** Lo que manda el vigía (deploy/vigia) cuando la API está bien: que se cayó la web, o que algo volvió. */
export class AvisoDelVigiaDto {
  @IsIn(['orbita_caida', 'orbita_volvio'])
  evento!: 'orbita_caida' | 'orbita_volvio';

  @IsString()
  @MaxLength(100)
  titulo!: string;

  @IsString()
  @MaxLength(240)
  cuerpo!: string;

  /** Una por caída: si el pedido se repite, no sale dos veces. */
  @Matches(/^vigia:[a-z0-9:_-]{1,80}$/)
  unaVez!: string;
}

/** Lo que manda la función que frena el gasto (deploy/budget-guard). */
export class GastoDelMesDto implements GastoDelMes {
  @IsNumber()
  @Min(0)
  costo!: number;

  @IsNumber()
  @IsPositive()
  presupuesto!: number;

  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  mes!: string;
}
