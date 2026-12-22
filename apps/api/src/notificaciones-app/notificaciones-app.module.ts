import { Global, Module } from '@nestjs/common';
import { NotificacionesAppController } from './notificaciones-app.controller';
import { NotificacionesAppService } from './notificaciones-app.service';
import { ExpoPush } from './expo-push';

// Global: lo usan AuthService (la sesión del teléfono sigue a la del panel) y
// NotificationsService (el celular es un canal más). No importa a ninguno de
// los dos, así que no arma ciclos.
@Global()
@Module({
  controllers: [NotificacionesAppController],
  providers: [NotificacionesAppService, ExpoPush],
  exports: [NotificacionesAppService],
})
export class NotificacionesAppModule {}
