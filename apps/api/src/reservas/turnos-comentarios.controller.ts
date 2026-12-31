import { Body, Controller, ForbiddenException, Get, Logger, Post, ServiceUnavailableException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import type { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { ComentariosPilotoDto } from './dto/comentarios-piloto.dto';

/** A quién le llegan. Fijo: el panel nunca elige el destinatario. */
export const DESTINO_COMENTARIOS = 'ceo@orbita.site';

/**
 * En qué negocios aparece el cuadro de comentarios: los subdominios de TURNOS_COMENTARIOS_NEGOCIOS, separados por coma
 * (deploy/env-vars.yaml). Sin la variable, en ninguno.
 */
export function juntaComentarios(subdominio: string, lista = process.env.TURNOS_COMENTARIOS_NEGOCIOS): boolean {
  return (lista ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(subdominio.toLowerCase());
}

/** Los comentarios de quienes prueban un negocio piloto: se anotan en el panel y llegan juntos en un correo. */
@Controller('turnos/comentarios')
export class TurnosComentariosController {
  private readonly logger = new Logger(TurnosComentariosController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  private negocio(businessId: string) {
    return this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true } });
  }

  @Get()
  async estado(@CurrentBusiness() ctx: AuthContext) {
    const negocio = await this.negocio(assertMemberContext(ctx).businessId);
    return { activo: !!negocio && juntaComentarios(negocio.subdomain) };
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 600_000 } })
  async enviar(@CurrentBusiness() ctx: AuthContext, @Body() dto: ComentariosPilotoDto) {
    const m = assertMemberContext(ctx);
    const negocio = await this.negocio(m.businessId);
    if (!negocio || !juntaComentarios(negocio.subdomain)) throw new ForbiddenException('Los comentarios no están activos en este negocio.');
    const cuenta = await this.prisma.member.findFirst({ where: { id: m.memberId, businessId: m.businessId }, select: { name: true, email: true } });
    // No se guardan en la base: si el correo no salió hay que decirlo, y el panel conserva las notas.
    const salio = await this.mail
      .sendPilotComments(DESTINO_COMENTARIOS, {
        businessName: negocio.name,
        businessSlug: negocio.subdomain,
        quien: dto.quien || cuenta?.name || 'Alguien del equipo',
        email: cuenta?.email,
        notas: dto.notas.map((n) => ({ pantalla: n.pantalla, texto: n.texto })),
      }, { businessId: m.businessId })
      .catch((e: unknown) => { this.logger.warn(`Los comentarios del piloto no salieron: ${String(e)}`); return false; });
    if (!salio) throw new ServiceUnavailableException('No se pudo enviar. Tus notas siguen acá: probá de nuevo en un rato.');
    return { ok: true };
  }
}
