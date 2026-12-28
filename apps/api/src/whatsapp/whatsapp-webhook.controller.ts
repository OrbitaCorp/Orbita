import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, Optional, Post, Query, Req } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { WhatsappService, WaWebhookBody } from './whatsapp.service';
import { WhatsappBotService } from './whatsapp-bot.service';
import { WhatsappRuteoService } from './whatsapp-ruteo.service';
import type { MensajeDelDueno } from './whatsapp-duenos';
import { WhatsappAsistenteDelDuenoService } from './whatsapp-dueno-asistente';

// Webhook ÚNICO de WhatsApp para toda la plataforma (Meta lo registra una sola
// vez en la app). Es público — Meta no tiene sesión —, así que la autenticidad
// sale de la firma X-Hub-Signature-256 sobre el body crudo (ver main.ts, que lo
// conserva en `rawBody`).
//
// SkipThrottle: el límite global es por IP y todos los avisos vienen de los
// servidores de Meta; con varios negocios activos se pasarían de largo del tope
// y Meta empezaría a recibir 429 (y a reintentar).
@Controller('webhooks/whatsapp')
@SkipThrottle()
export class WhatsappWebhookController {
  constructor(
    private readonly whatsapp: WhatsappService,
    private readonly bot: WhatsappBotService,
    private readonly ruteo: WhatsappRuteoService,
    @Optional() private readonly asistenteDelDueno?: WhatsappAsistenteDelDuenoService,
  ) {}

  // Verificación al registrar el webhook: Meta llama con hub.* y espera el
  // challenge tal cual, como texto.
  @Get()
  @Public()
  verificar(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') token?: string,
    @Query('hub.challenge') challenge?: string,
  ): string {
    const respuesta = this.whatsapp.verificarSuscripcion(mode, token, challenge);
    if (respuesta === null) throw new ForbiddenException();
    return respuesta;
  }

  @Post()
  @Public()
  @HttpCode(200)
  async recibir(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-hub-signature-256') firma: string | undefined,
    @Body() body: WaWebhookBody,
  ) {
    if (!this.whatsapp.firmaValida(req.rawBody, firma)) throw new ForbiddenException();
    // Siempre 200 rápido: Meta reintenta durante días si no lo recibe. Los
    // errores por mensaje se registran adentro sin cortar el resto.
    const delDueno: MensajeDelDueno[] = [];
    const nuevos = await this.whatsapp.procesarWebhook(body, delDueno);
    // Orbi atiende los chats donde corresponde. Va dentro del pedido (Cloud Run no le da CPU a lo que corre después de
    // contestar) y no puede tirar: el webhook siempre responde 200.
    // El número de la empresa lo atiende Orbi de la empresa (marketing/whatsapp-ventas): vende Órbita a los clientes y
    // les contesta a los socios con datos internos. El resto, Orbi de cada tienda.
    const deOrbi: typeof nuevos = [];
    const deLaEmpresa: typeof nuevos = [];
    for (const m of nuevos) {
      // Un botón de Turnos (del recordatorio o de la reserva con botones) se contesta ya, sin IA (whatsapp-bot.service.ts).
      if (await this.bot.atenderOpcionDeTurnos(m)) continue;
      (await this.ruteo.atiende(m) ? deLaEmpresa : deOrbi).push(m);
    }
    if (deOrbi.length > 0) await this.bot.atender(deOrbi);
    if (deLaEmpresa.length > 0) await this.ruteo.atender(deLaEmpresa);
    // Lo que escribió el dueño desde un número vinculado (no es un cliente): lo atiende el asistente del dueño.
    if (delDueno.length > 0 && this.asistenteDelDueno) await this.asistenteDelDueno.atender(delDueno);
    // Al teléfono del equipo de Órbita, si escribieron a su número. Van todos los nuevos: con Orbi de la empresa apagado,
    // ese número cae del lado de las tiendas, y es justo cuando lo tiene que ver una persona. Al final, porque el aviso
    // dice si Orbi contestó y no tiene que demorar la respuesta de nadie.
    await this.ruteo.avisarQueEscribieron(nuevos);
    return { received: true };
  }
}
