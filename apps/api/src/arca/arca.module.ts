import { Module } from '@nestjs/common';
import { ArcaPlataformaController } from './arca-plataforma.controller';
import { ArcaController } from './arca.controller';
import { ArcaService } from './arca.service';

// Facturación electrónica ARCA (WSAA + WSFEv1) de las ventas de cada negocio.
// Ver README.md. Prisma y Audit son globales.
@Module({
  controllers: [ArcaController, ArcaPlataformaController],
  providers: [ArcaService],
})
export class ArcaModule {}
