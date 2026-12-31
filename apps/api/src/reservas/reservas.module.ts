import { Module } from '@nestjs/common';
import { StorefrontModule } from '../storefront/storefront.module';
import { MercadopagoModule } from '../mercadopago/mercadopago.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReservasPanelController } from './reservas-panel.controller';
import { ReservasPublicoController } from './reservas-publico.controller';
import { ReservasCatalogoService } from './reservas-catalogo.service';
import { DisponibilidadService } from './disponibilidad.service';
import { ReservasService } from './reservas.service';
import { ReservasAvisosService } from './reservas-avisos.service';
import { ReservasMantenimientoService } from './reservas-mantenimiento.service';
import { ReservasRecordatoriosService } from './reservas-recordatorios.service';
import { ReservasCalendariosService } from './calendarios/reservas-calendarios.service';
import { ReservasAlcanceService } from './reservas-alcance.service';
import { ReservasSenaService } from './reservas-sena.service';
import { ReservasAvanzadoService } from './reservas-avanzado.service';
import { ReservasPuntosService } from './reservas-puntos.service';
import { ReservasTurnosPanelService } from './reservas-turnos-panel.service';
import { ReservasMembresiasService } from './reservas-membresias.service';
import { TurnosMostradorService } from './turnos-mostrador.service';
import { TurnosMostradorPublicoController } from './turnos-mostrador-publico.controller';
import { TurnosPanelController } from './turnos-panel.controller';
import { TurnosComentariosController } from './turnos-comentarios.controller';
import { ReservasFaltasService } from './reservas-faltas.service';
import { ReservasMovimientosService } from './reservas-movimientos.service';
import { TurnosAvisosService } from './turnos-avisos.service';
import { TurnosPendientesService } from './turnos-pendientes.service';
import { RetencionesPorIp } from './retenciones-por-ip';

// El backend compartido de Turnos, Alquileres y Gimnasio (ver README.md).
// Importa StorefrontModule por resolveBusinessId (el slug del sitio público);
// Prisma, Mail y Audit son globales. Exporta el motor, el catálogo y la
// disponibilidad para los módulos que guardan lo suyo al lado (GimnasioModule:
// planes, alumnos y la grilla de su sitio): los usan como están, por sus
// métodos, sin tocar sus tablas de reglas. MercadopagoModule: la seña online
// (reservas-sena.service.ts), con la cuenta de MP que el negocio ya conectó.
@Module({
  // NotificationsModule: el aviso al negocio de lo que se reserva desde el sitio (ReservasAvisosService.alNegocio).
  imports: [StorefrontModule, MercadopagoModule, NotificationsModule],
  controllers: [ReservasPanelController, ReservasPublicoController, TurnosPanelController, TurnosComentariosController, TurnosMostradorPublicoController],
  providers: [ReservasTurnosPanelService, ReservasMembresiasService, TurnosMostradorService, ReservasFaltasService, TurnosAvisosService, TurnosPendientesService, ReservasMovimientosService, ReservasCatalogoService, DisponibilidadService, ReservasService, ReservasAvisosService, ReservasAvanzadoService, ReservasPuntosService, ReservasMantenimientoService, ReservasRecordatoriosService, ReservasCalendariosService, ReservasSenaService, ReservasAlcanceService, RetencionesPorIp],
  // El mantenimiento y los calendarios los usa el job de cada 5 minutos (internal-cron).
  exports: [ReservasMembresiasService, TurnosMostradorService, TurnosAvisosService, TurnosPendientesService, ReservasMovimientosService, ReservasMantenimientoService, ReservasRecordatoriosService, ReservasAvisosService, ReservasAvanzadoService, ReservasPuntosService, ReservasCalendariosService, ReservasService, ReservasCatalogoService, DisponibilidadService,
    // La seña: Orbi en WhatsApp manda el mismo link de Mercado Pago que el sitio al sacar un turno (orbi/atencion/turnos.ts).
    ReservasSenaService,
    // Facturar un turno mira lo mismo que la agenda: qué alcanza la cuenta que pide (arca/arca-turnos.controller.ts).
    ReservasAlcanceService],
})
export class ReservasModule {}
