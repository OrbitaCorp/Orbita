import { ReservaModulo } from '@prisma/client';
import { IsEnum } from 'class-validator';

/** De qué módulo es el recordatorio (cada uno tiene su plantilla, con su ruta de "mi reserva"). */
export class PlantillaRecordatorioDto {
  @IsEnum(ReservaModulo, { message: 'El módulo es TURNOS, ALQUILERES o GIMNASIO.' })
  modulo!: ReservaModulo;
}
