import { Module } from '@nestjs/common';
import { PlatformAdminLogModule } from '../platform/platform-admin-log.module';
import { SitioPlataformaController } from './sitio-plataforma.controller';
import { SitioPublicoController } from './sitio-publico.controller';
import { SitioService } from './sitio.service';

// Sitio web de Órbita: lo que el equipo edita de orbita.site desde el super
// admin. Ver README.md. Módulo propio (y no dentro de PlatformModule) porque
// tiene una parte pública, la que lee la landing, que no es del super panel.
@Module({
  imports: [PlatformAdminLogModule],
  controllers: [SitioPlataformaController, SitioPublicoController],
  providers: [SitioService],
})
export class SitioModule {}
