import { IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class LogoutDto {
  @IsOptional()
  @IsString()
  @Length(64, 64)
  refreshToken?: string;

  // El token de notificaciones del teléfono, cuando se cierra sesión adentro de
  // la app (ver AuthService.logout). Sin validar el formato a propósito: un
  // valor raro no puede impedir que la sesión se cierre; si no es un token de
  // Expo, NotificacionesAppService no encuentra nada que borrar.
  @IsOptional()
  @IsString()
  @MaxLength(256)
  dispositivo?: string;
}
