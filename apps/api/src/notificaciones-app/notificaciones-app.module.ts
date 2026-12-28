import { Global, Module } from '@nestjs/common';
import { AvisosDelEquipoController } from './avisos-del-equipo.controller';
import { NotificacionesAppController } from './notificaciones-app.controller';
import { NotificacionesAppService } from './notificaciones-app.service';
import { NotificacionesEquipoService } from './notificaciones-equipo.service';
import { ExpoPush } from './expo-push';

// Global: lo usan AuthService (el teléfono sigue a la sesión del superadmin) y
// los servicios que le avisan algo al equipo (soporte, altas, cobros, dominios,
// WhatsApp, Instagram, Orbi). No importa a ninguno de ellos, así que no arma ciclos.
//
// NotificacionesEquipoService es el que está en uso: la app es del equipo de
// Órbita (22/12/2026). NotificacionesAppService es el de cuando la app era
// también de los negocios: ya no se le puede registrar un teléfono (el
// controlador no lo ofrece) y queda hasta la limpieza, con la tabla dispositivos_app.
@Global()
@Module({
  controllers: [NotificacionesAppController, AvisosDelEquipoController],
  providers: [NotificacionesAppService, NotificacionesEquipoService, ExpoPush],
  exports: [NotificacionesAppService, NotificacionesEquipoService],
})
export class NotificacionesAppModule {}
