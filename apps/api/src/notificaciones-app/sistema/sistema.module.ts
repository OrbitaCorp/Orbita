import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { WhatsappModule } from '../../whatsapp/whatsapp.module';
import { ConexionesService } from './conexiones.service';
import { IngresosInterceptor } from './ingresos.interceptor';
import { SistemaController } from './sistema.controller';

// Los avisos de «Fallas y seguridad» que no nacen de algo que hizo un negocio: Órbita caída (22), una conexión nuestra
// cortada (25), el gasto del mes (26) y los ingresos al superadmin (27). Global porque el disparo de cada 5 minutos
// (InternalCronController) usa ConexionesService.
@Global()
@Module({
  imports: [WhatsappModule], // ConexionesService le pregunta a Meta por el número de Órbita.
  controllers: [SistemaController],
  providers: [ConexionesService, { provide: APP_INTERCEPTOR, useClass: IngresosInterceptor }],
  exports: [ConexionesService],
})
export class SistemaModule {}
