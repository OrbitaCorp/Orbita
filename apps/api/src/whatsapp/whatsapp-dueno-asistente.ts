import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { describeError } from '../common/utils/describe-error.util';
import { WhatsappDuenosService, type MensajeDelDueno } from './whatsapp-duenos';
import { WhatsappService } from './whatsapp.service';

// Lo que Orbi hace cuando le escribe el dueño (un número vinculado, ver whatsapp-duenos.ts). Es otra conversación que la de los
// clientes: no se guarda en la bandeja de Mensajes ni la atiende el Orbi de atención al público.
//
// Por ahora solo confirma que el número está vinculado; la carga de productos se suma sobre este mismo punto de entrada.

const SIN_REPETIR_MS = 3600_000;

@Injectable()
export class WhatsappAsistenteDelDuenoService {
  private readonly logger = new Logger(WhatsappAsistenteDelDuenoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
    private readonly duenos: WhatsappDuenosService,
  ) {}

  async atender(mensajes: MensajeDelDueno[]): Promise<void> {
    for (const m of mensajes) {
      try {
        await this.responder(m);
      } catch (e) {
        // Que un mensaje falle no tumba el resto ni hace que Meta reintente todo el lote.
        this.logger.warn(`No se pudo contestar al dueño (${m.businessId}): ${describeError(e)}`);
      }
    }
  }

  private async responder(m: MensajeDelDueno): Promise<void> {
    const { numero, businessId } = m;
    if (numero.lastReplyAt && Date.now() - numero.lastReplyAt.getTime() < SIN_REPETIR_MS) return;
    const negocio = await this.prisma.business.findFirst({ where: { id: businessId }, select: { name: true } });
    const saludo = numero.nombre ? `Hola, ${numero.nombre}.` : 'Hola.';
    await this.whatsapp.responderAlNumero(
      businessId,
      numero.waId,
      `${saludo} Este número está vinculado a ${negocio?.name ?? 'tu negocio'} ✅. Muy pronto vas a poder cargar productos desde acá mandando fotos y un mensaje.`,
      new Date(),
    );
    await this.duenos.registrarRespuesta(businessId, numero.id);
  }
}
