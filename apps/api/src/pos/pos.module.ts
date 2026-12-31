import { Module } from '@nestjs/common';
import { PosController } from './pos.controller';
import { PosService } from './pos.service';
import { PosOperacionesService } from './pos-operaciones.service';
import { PosProductosService } from './pos-productos.service';
import { PosMercaderiaService } from './pos-mercaderia.service';
import { PosReportesService } from './pos-reportes.service';
import { PosPromosService } from './pos-promos.service';
import { PosProveedoresService } from './pos-proveedores.service';
import { PosGastosService } from './pos-gastos.service';
import { PosCuponesService } from './pos-cupones.service';
import { PosDevolucionesService } from './pos-devoluciones.service';
import { PosImportarService } from './pos-importar.service';
import { PosSucursalesService } from './pos-sucursales.service';
import { PosAvisosService } from './pos-avisos.service';
import { PosFotosService } from './pos-fotos.service';

// Punto de venta (28/12/2026). Arranca por kiosco y almacén. Ver README.md. Prisma, Audit y Mail son globales.
@Module({
  controllers: [PosController],
  providers: [PosService, PosOperacionesService, PosProductosService, PosPromosService, PosMercaderiaService, PosReportesService, PosProveedoresService, PosGastosService, PosCuponesService, PosDevolucionesService, PosImportarService, PosSucursalesService, PosAvisosService, PosFotosService],
  exports: [PosAvisosService, PosReportesService],
})
export class PosModule {}
