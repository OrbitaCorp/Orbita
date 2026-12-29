import { Module } from '@nestjs/common';
import { ArcaPlataformaController } from './arca-plataforma.controller';
import { ArcaController } from './arca.controller';
import { ArcaPosController } from './arca-pos.controller';
import { ArcaService } from './arca.service';
import { ArcaTurnosController } from './arca-turnos.controller';
import { ReservasModule } from '../reservas/reservas.module';

// Facturación electrónica ARCA (WSAA + WSFEv1) de las ventas (online y de mostrador) y los turnos de cada negocio.
// Ver README.md. Prisma y Audit son globales. ReservasModule: qué turnos alcanza cada cuenta.
@Module({
  imports: [ReservasModule],
  controllers: [ArcaController, ArcaTurnosController, ArcaPosController, ArcaPlataformaController],
  providers: [ArcaService],
  // El cron de cada 5 minutos habilita a los que estaban esperando (internal-cron).
  exports: [ArcaService],
})
export class ArcaModule {}
