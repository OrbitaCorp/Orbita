import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describeError } from '../../common/utils/describe-error.util';
import { avisoDeCalidad } from '../../marketing/captacion/avisos-de-captacion';
import { PrismaService } from '../../prisma/prisma.service';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { NotificacionesEquipoService } from '../notificaciones-equipo.service';
import { avisoDeConexionCortada, negocioDeLaEmpresa, type Cuenta } from './conexiones';

/** El error de Meta que dice que el permiso venció o se revocó. */
const PERMISO_VENCIDO = 190;
const DIA_MS = 24 * 60 * 60_000;

/**
 * 25. Mira si siguen andando las conexiones de Órbita: su WhatsApp, su Instagram y Mercado Pago (las suscripciones y los
 * dominios). Lo llama el disparo de cada 5 minutos (InternalCronController) y no quien está mandando un mensaje o un cobro:
 * así el aviso no demora la respuesta a Meta ni a Mercado Pago, y el corte se nota aunque en ese rato no escriba nadie.
 *
 * Avisa solo si el servicio contesta que el permiso no vale. Un error de red, o uno de ellos, no cuenta. Las consultas son
 * de lectura: cómo califica Meta al número y quién es la cuenta de Mercado Pago.
 */
@Injectable()
export class ConexionesService {
  private readonly logger = new Logger(ConexionesService.name);
  /** Cuánto se espera para volver a preguntar cuando la respuesta es que no. */
  esperaMs = 3_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly whatsapp: WhatsappService,
    private readonly equipo: NotificacionesEquipoService,
  ) {}

  /** Nunca tira. */
  async revisar(ahora = new Date()): Promise<void> {
    const revisiones: Record<Cuenta, () => Promise<void>> = {
      WhatsApp: () => this.revisarWhatsapp(ahora),
      Instagram: () => this.revisarInstagram(ahora),
      'Mercado Pago': () => this.revisarMercadoPago(ahora),
    };
    await Promise.all(
      Object.entries(revisiones).map(([cual, revisar]) =>
        revisar().catch((e: unknown) => this.logger.warn(`No se pudo ver si sigue conectado nuestro ${cual}: ${describeError(e)}`)),
      ),
    );
  }

  private async revisarWhatsapp(ahora: Date): Promise<void> {
    const empresa = await negocioDeLaEmpresa(this.prisma, this.config);
    const conexion = empresa && (await this.prisma.whatsappConnection.findUnique({ where: { businessId: empresa }, select: { status: true, updatedAt: true } }));
    if (!empresa || !conexion || conexion.status !== 'ACTIVE') return;
    let calidad: string | null = null;
    const rechazado = await this.confirmado(async () => {
      try {
        calidad = await this.whatsapp.calidadDelNumero(empresa);
        return false;
      } catch (e) {
        if ((e as { code?: unknown }).code === PERMISO_VENCIDO) return true;
        throw e;
      }
    });
    if (rechazado) await this.equipo.avisar(avisoDeConexionCortada('WhatsApp', conexion.updatedAt, ahora));
    // 21. La captación mira la calidad antes de cada envío; con ella apagada o frenada no la mira nadie más.
    else await this.equipo.avisar(() => avisoDeCalidad(this.prisma, calidad, { frenada: false }));
  }

  /** InstagramService la da de baja sola en cuanto Instagram rechaza el permiso, así que alcanza con ver si eso pasó hoy. */
  private async revisarInstagram(ahora: Date): Promise<void> {
    const empresa = await negocioDeLaEmpresa(this.prisma, this.config);
    const conexion = empresa && (await this.prisma.instagramConnection.findUnique({ where: { businessId: empresa }, select: { status: true, updatedAt: true } }));
    if (!conexion || conexion.status !== 'DISCONNECTED' || ahora.getTime() - conexion.updatedAt.getTime() > DIA_MS) return;
    await this.equipo.avisar(avisoDeConexionCortada('Instagram', conexion.updatedAt, conexion.updatedAt));
  }

  private async revisarMercadoPago(ahora: Date): Promise<void> {
    const permiso = this.config.get<string>('MP_ACCESS_TOKEN')?.trim();
    if (!permiso) return;
    const rechazado = await this.confirmado(async () => {
      const res = await fetch('https://api.mercadopago.com/users/me', {
        headers: { Authorization: `Bearer ${permiso}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok && res.status !== 401) throw new Error(`Mercado Pago contestó ${res.status}`);
      return res.status === 401;
    });
    if (rechazado) await this.equipo.avisar(avisoDeConexionCortada('Mercado Pago', permiso, ahora));
  }

  /** Un «no» se vuelve a preguntar a los pocos segundos: el aviso es urgente, y sale una sola vez. */
  private async confirmado(loRechaza: () => Promise<boolean>): Promise<boolean> {
    if (!(await loRechaza())) return false;
    await new Promise((listo) => setTimeout(listo, this.esperaMs));
    return loRechaza();
  }
}
