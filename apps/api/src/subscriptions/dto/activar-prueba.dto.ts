import { IsBoolean, IsIn, IsOptional } from 'class-validator';

// Plan que elige el dueño en /activar/{token}: en una tienda, mensual Base o Base + Avanzado; en un negocio de Turnos,
// uno de sus tres planes (planes-turnos.ts).
export class ActivarPruebaDto {
  @IsIn(['base', 'avanzado', 'independiente', 'equipo', 'centro'])
  plan!: 'base' | 'avanzado' | 'independiente' | 'equipo' | 'centro';

  /** Solo Turnos: si además se queda con el Avanzado. Sin mandarlo queda como estaba. */
  @IsOptional()
  @IsBoolean()
  conAvanzado?: boolean;
}
