import { Module } from '@nestjs/common';
import { ArcaPlataformaController } from './arca-plataforma.controller';
import { ArcaController } from './arca.controller';
import { ArcaService } from './arca.service';
import { ArcaTurnosController } from './arca-turnos.controller';
import { ReservasModule } from '../reservas/reservas.module';

// Facturación electrónica ARCA (WSAA + WSFEv1) de las ventas y los turnos de cada negocio.
// Ver README.md. Prisma y Audit son globales. ReservasModule: qué turnos alcanza cada cuenta.
@Module({
  imports: [ReservasModule],
  controllers: [ArcaController, ArcaTurnosController, ArcaPlataformaController],
  providers: [ArcaService],
})
export class ArcaModule {}
