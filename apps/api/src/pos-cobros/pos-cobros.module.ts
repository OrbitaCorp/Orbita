import { Module } from '@nestjs/common';
import { MercadopagoModule } from '../mercadopago/mercadopago.module';
import { CloverCuenta } from './clover.cuenta';
import { CloverProcesador } from './clover.procesador';
import { MercadopagoProcesador } from './mercadopago.procesador';
import { NaveProcesador } from './nave.procesador';
import { PaywayLotes } from './payway.lotes';
import { PaywayProcesador } from './payway.procesador';
import { PosCobrosController } from './pos-cobros.controller';
import { PosCobrosService } from './pos-cobros.service';

// Cobrar desde la caja del punto de venta (QR y posnet), con un procesador por proveedor. Ver ../pos/README.md.
@Module({
  imports: [MercadopagoModule], // la cuenta que el negocio ya conectó
  controllers: [PosCobrosController],
  providers: [PosCobrosService, MercadopagoProcesador, PaywayProcesador, PaywayLotes, NaveProcesador, CloverCuenta, CloverProcesador],
  exports: [PaywayLotes], // la tarea de cada 5 minutos cierra los que quedaron
})
export class PosCobrosModule {}
