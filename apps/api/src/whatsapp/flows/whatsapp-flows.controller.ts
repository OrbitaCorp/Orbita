import { Body, Controller, ForbiddenException, Headers, Post, Req, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { WhatsappService } from '../whatsapp.service';
import { esPedidoCifrado } from './cifrado';
import { WhatsappFlowsService } from './whatsapp-flows.service';

// El endpoint de los formularios de WhatsApp (WhatsApp Flows): cada pantalla del formulario de turnos le pide acá sus
// datos y al confirmar se saca el turno (whatsapp-flows.service.ts). Público, como el webhook: lo llama WhatsApp, firmado
// con el secreto de la app (X-Hub-Signature-256 sobre el body crudo, que main.ts conserva para /webhooks/whatsapp*) y
// cifrado con nuestra clave pública. La respuesta va cifrada, como texto, y con el código que pide Meta (421: no se
// pudo descifrar; 427: el formulario venció o ya no se puede usar).
// SkipThrottle: todos los pedidos llegan desde los servidores de Meta.
@Controller('webhooks/whatsapp/flows')
@SkipThrottle()
export class WhatsappFlowsController {
  constructor(
    private readonly whatsapp: WhatsappService,
    private readonly flows: WhatsappFlowsService,
  ) {}

  @Post()
  @Public()
  async recibir(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-hub-signature-256') firma: string | undefined,
    @Body() body: unknown,
    @Res() res: Response,
  ): Promise<void> {
    if (!this.whatsapp.firmaValida(req.rawBody, firma)) throw new ForbiddenException();
    if (!esPedidoCifrado(body)) {
      res.status(421).type('text/plain').send('');
      return;
    }
    const r = await this.flows.atender(body);
    res.status(r.estado).type('text/plain').send(r.cuerpo);
  }
}
