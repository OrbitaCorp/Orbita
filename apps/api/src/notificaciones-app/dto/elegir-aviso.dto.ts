import { IsBoolean, IsIn } from 'class-validator';
import { TIPOS_DE_AVISO, type TipoDeAviso } from '../avisos-del-equipo';
import { DETALLE } from '../notificaciones-equipo.service';

/** «Notificaciones» del superadmin: prender o apagar un tipo de aviso, o los montos y mensajes a la vista. */
export class ElegirAvisoDto {
  @IsIn([...Object.keys(TIPOS_DE_AVISO), DETALLE])
  tipo!: TipoDeAviso | typeof DETALLE;

  @IsBoolean()
  recibe!: boolean;
}
