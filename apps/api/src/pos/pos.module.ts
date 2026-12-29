import { Module } from '@nestjs/common';
import { PosController } from './pos.controller';
import { PosService } from './pos.service';
import { PosOperacionesService } from './pos-operaciones.service';
import { PosProductosService } from './pos-productos.service';
import { PosPromosService } from './pos-promos.service';

// Punto de venta (28/12/2026). Arranca por kiosco y almacén. Ver README.md. Prisma y Audit son globales.
@Module({
  controllers: [PosController],
  providers: [PosService, PosOperacionesService, PosProductosService, PosPromosService],
})
export class PosModule {}
