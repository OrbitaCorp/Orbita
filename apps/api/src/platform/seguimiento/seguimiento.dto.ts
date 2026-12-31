import { IsIn, IsUUID } from 'class-validator';
import { ETAPAS, type Etapa } from './etapas';

// El texto no viaja: es el que aprobó Meta para esa etapa.
export class SeguimientoDto {
  @IsUUID()
  businessId!: string;

  @IsIn(ETAPAS as unknown as string[], { message: 'Esa etapa de seguimiento no existe' })
  etapa!: Etapa;
}
