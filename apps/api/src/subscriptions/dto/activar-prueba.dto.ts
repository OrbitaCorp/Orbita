import { IsIn } from 'class-validator';

// Plan que elige el dueño en /activar/{token} (alta por WhatsApp): solo mensual, Base o Base + Avanzado.
export class ActivarPruebaDto {
  @IsIn(['base', 'avanzado'])
  plan!: 'base' | 'avanzado';
}
