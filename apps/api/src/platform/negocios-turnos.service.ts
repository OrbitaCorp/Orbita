import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { altaTurnosDe, HORARIO_SUGERIDO, serviciosDelRubro } from '../marketing/whatsapp-ventas/alta/turnos';
import { NotificacionesEquipoService } from '../notificaciones-app/notificaciones-equipo.service';
import { sembrarAgendaDeTurnos } from '../onboarding/onboarding.service';
import { rubroTurnos } from '../onboarding/rubros-turnos';
import { PrismaService } from '../prisma/prisma.service';
import { avisoDeAltaDirecta } from '../subscriptions/avisos-al-telefono';
import { crearBaseDelNegocio, prepararAltaDirecta } from './alta-directa';
import { CrearNegocioTurnosDto } from './dto/crear-negocio-turnos.dto';

/** Una cortesía más larga que esto es casi siempre un año mal escrito. */
const TOPE_CORTESIA_DIAS = 731;

const enArgentina = (d: Date) => d.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Crear un negocio de Turnos desde Superadmin, con una cortesía hasta la fecha que se elija.
 *
 * Es la puerta de los pilotos: no mira si Turnos está abierto en el alta (Superadmin → Wizard), que es para el público.
 * El negocio nace listo para tomar turnos, igual que desde el alta: su primera agenda, el horario y los servicios
 * sugeridos del rubro, que el dueño cambia en el panel. No queda oculto de Google: es un negocio de verdad.
 *
 * Con la cortesía rige Centro con el Avanzado (limites-turnos.ts). Al terminar, el dueño paga el plan del tamaño elegido
 * acá, a los precios vigentes de Turnos, o elige otro (activatePlan).
 */
@Injectable()
export class NegociosTurnosService {
  constructor(
    private readonly prisma: PrismaService,
    // El teléfono del equipo de Órbita. Opcional para los tests que arman el service a mano.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
  ) {}

  async crear(adminId: string, dto: CrearNegocioTurnosDto) {
    const rubro = rubroTurnos(dto.rubro);
    if (!rubro) throw new BadRequestException('Elegí un rubro de Turnos de la lista.');

    const ahora = new Date();
    const hasta = new Date(dto.cortesiaHasta);
    if (Number.isNaN(hasta.getTime())) throw new BadRequestException('La fecha de la cortesía no es válida.');
    if (hasta <= ahora) throw new BadRequestException('La cortesía tiene que terminar después de hoy.');
    if (hasta.getTime() - ahora.getTime() > TOPE_CORTESIA_DIAS * 86_400_000) throw new BadRequestException('La cortesía puede durar hasta dos años. Después se puede extender.');

    const alta = await prepararAltaDirecta(this.prisma, dto);
    const agenda = altaTurnosDe(rubro, {
      horario: HORARIO_SUGERIDO, servicios: serviciosDelRubro(rubro), sena: rubro.sena, nombreDueno: alta.duenoNombre, plan: dto.plan,
    });

    const { business, member } = await this.prisma.$transaction(
      async (tx) => {
        const base = await crearBaseDelNegocio(tx, alta, { industry: 'turnos', subrubros: [rubro.key], operatesPhysical: true, operatesOnline: false });
        const businessId = base.business.id;
        await sembrarAgendaDeTurnos(tx, businessId, base.member.id, agenda);
        await tx.subscription.create({
          data: {
            businessId, origin: 'COMP', status: 'ACTIVE', plan: 'standard', turnosPlan: dto.plan, amount: new Prisma.Decimal(0),
            currentPeriodStart: ahora, currentPeriodEnd: hasta, grantedBy: adminId, grantReason: dto.motivo.trim(),
          },
        });
        await tx.platformAdminLog.create({
          data: {
            adminId, action: 'create_turnos_business', targetType: 'business', targetId: businessId,
            details: { subdomain: alta.subdomain, rubro: rubro.key, plan: dto.plan, ownerEmail: alta.email, cortesiaHasta: hasta.toISOString(), motivo: dto.motivo.trim() },
          },
        });
        return base;
      },
      { timeout: 15000 },
    );

    // Al resto del equipo: quien lo creó ya lo sabe. Nunca tira.
    await this.equipo?.avisar(async () => {
      const admin = await this.prisma.platformAdmin.findUnique({ where: { id: adminId }, select: { name: true } });
      const como = `Turnos (${rubro.label}), con cortesía hasta el ${enArgentina(hasta)}. Lo creó ${admin?.name ?? 'alguien del equipo'} desde el superadmin.`;
      return { ...avisoDeAltaDirecta({ id: business.id, name: alta.nombre }, como), salvo: adminId };
    });

    return {
      business: { id: business.id, name: business.name, subdomain: business.subdomain },
      owner: { email: member.email, cuentaExistente: alta.cuentaExistente },
      cortesiaHasta: hasta,
    };
  }
}
