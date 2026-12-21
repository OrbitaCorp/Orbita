import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { PLANES_TURNOS, type PlanTurnos } from '../planes-turnos';

// Cambio de plan de un negocio de Turnos desde su panel (SubscriptionsService.cambiarPlanDeTurnos).
export class CambiarPlanTurnosDto {
  @IsIn(PLANES_TURNOS)
  plan!: PlanTurnos;

  /** Sumar (true) o sacar (false) el Avanzado. Sin mandarlo queda como estaba. */
  @IsOptional()
  @IsBoolean()
  avanzado?: boolean;
}
