import { IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { TOKEN_DE_EXPO } from '../avisos';

// Lo manda el BFF de la web (apps/web/src/pages/api/app/dispositivo.ts): el
// refresh token sale de la cookie httpOnly del panel, nunca del navegador.

export class RegistrarDispositivoDto {
  @IsString()
  @Length(64, 64)
  refreshToken!: string;

  @IsString()
  @Matches(TOKEN_DE_EXPO, { message: 'El token de notificaciones no es válido' })
  token!: string;

  @IsIn(['ios', 'android'])
  plataforma!: 'ios' | 'android';

  @IsOptional()
  @IsString()
  @MaxLength(32)
  version?: string;
}

export class ProbarDispositivoDto {
  @IsString()
  @Length(64, 64)
  refreshToken!: string;

  @IsString()
  @Matches(TOKEN_DE_EXPO, { message: 'El token de notificaciones no es válido' })
  token!: string;
}
