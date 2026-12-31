import { IsEmail, IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { PLANES_TURNOS, type PlanTurnos } from '../../subscriptions/planes-turnos';

// Crear un negocio de Turnos desde Superadmin. El rubro, el subdominio y la fecha se validan en el servicio, que devuelve
// el motivo en castellano.
export class CrearNegocioTurnosDto {
  @IsString() @MinLength(3) @MaxLength(80) nombre!: string;
  @IsString() @MinLength(3) @MaxLength(63) subdominio!: string;
  @IsString() @MaxLength(40) rubro!: string;
  /** El tamaño: es el plan que se le ofrece cuando termina la cortesía. */
  @IsIn(PLANES_TURNOS) plan!: PlanTurnos;
  @IsString() @MinLength(2) @MaxLength(80) duenoNombre!: string;
  @IsEmail() @MaxLength(160) duenoEmail!: string;
  // La elige el superadmin y se la pasa al dueño. 72 es el tope que se le pide a cualquier contraseña.
  @IsString() @MinLength(10) @MaxLength(72) contrasena!: string;
  /** Hasta cuándo no paga (ISO 8601). */
  @IsString() @MaxLength(40) cortesiaHasta!: string;
  @IsString() @MinLength(3) @MaxLength(300) motivo!: string;
}
