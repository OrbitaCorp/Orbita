import { IsBoolean } from 'class-validator';

// PUT /platform/marketing/whatsapp/bandeja/:waId/bot: pausar o volver a activar la IA en una charla puntual.
export class CambiarBotCharlaDto {
  @IsBoolean()
  activo!: boolean;
}
