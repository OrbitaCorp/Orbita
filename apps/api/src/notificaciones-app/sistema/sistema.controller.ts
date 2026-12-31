import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { InternalCronSecretGuard } from '../../internal-cron/internal-cron-secret.guard';
import { PrismaService } from '../../prisma/prisma.service';
import { datosDelEvento } from '../avisos-del-equipo';
import { NotificacionesEquipoService } from '../notificaciones-equipo.service';
import { AvisoDelVigiaDto, GastoDelMesDto } from './dto/sistema.dto';
import { avisoDeGasto } from './gasto';

// Lo que les contesta la API a las dos funciones que viven afuera de ella y le avisan al equipo:
//   - deploy/vigia (22): mira si Órbita responde. Con la API caída manda sola, así que se guarda la lista de teléfonos.
//   - deploy/budget-guard (26): frena el gasto, y antes pasa por acá.
// Se protegen como los cron: el mismo secreto, en el header x-cron-secret.
@Controller('sistema')
@Public()
@UseGuards(InternalCronSecretGuard)
export class SistemaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly equipo: NotificacionesEquipoService,
  ) {}

  /**
   * A qué teléfonos avisarles si se cae todo: los de Fallas y seguridad, con el mismo criterio que un aviso común
   * (NotificacionesEquipoService.aQuienes). Lee la base: si contesta, la API y la base andan, y por eso es también lo que
   * mira el vigía.
   */
  @Get('telefonos')
  async telefonos(): Promise<{ telefonos: { token: string; plataforma: string; rol: string }[] }> {
    const { roles, tipo } = datosDelEvento('orbita_caida');
    const ahora = new Date();
    const personas = await this.prisma.platformAdmin.findMany({
      where: { isActive: true, role: { in: [...roles] }, avisosApagados: { none: { tipo: tipo! } } },
      select: {
        role: true,
        dispositivos: { where: { refreshToken: { is: { expiresAt: { gt: ahora }, revokedAt: null } } }, select: { token: true, plataforma: true } },
      },
    });
    return { telefonos: personas.flatMap((p) => p.dispositivos.map((d) => ({ ...d, rol: p.role as string }))) };
  }

  /** `enviado`: false si no salió para nadie. Entonces el vigía lo manda por su cuenta. */
  @Post('aviso')
  @HttpCode(200)
  async aviso(@Body() dto: AvisoDelVigiaDto): Promise<{ enviado: boolean }> {
    await this.equipo.avisar({ evento: dto.evento, titulo: dto.titulo, cuerpo: dto.cuerpo, asunto: 'orbita', unaVez: dto.unaVez });
    // avisar() nunca tira: si salió, queda anotado.
    return { enviado: !!(await this.prisma.avisoEquipoEnviado.findUnique({ where: { asunto: dto.unaVez }, select: { asunto: true } })) };
  }

  @Post('gasto')
  @HttpCode(200)
  async gasto(@Body() dto: GastoDelMesDto): Promise<{ ok: true }> {
    await this.equipo.avisar(() => avisoDeGasto(this.prisma, dto));
    return { ok: true };
  }
}
