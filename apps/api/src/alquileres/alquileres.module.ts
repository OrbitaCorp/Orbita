import { Module } from '@nestjs/common';
import { StorefrontModule } from '../storefront/storefront.module';
import { ReservasModule } from '../reservas/reservas.module';
import { AlquileresPanelController } from './alquileres-panel.controller';
import { AlquileresPublicoController } from './alquileres-publico.controller';
import { AlquileresEsperaService } from './alquileres-espera.service';
import { AlquileresIngresosService } from './alquileres-ingresos.service';
import { AlquileresRegistrosService } from './alquileres-registros.service';
import { AlquileresSeriesService } from './alquileres-series.service';

// Lo propio de Alquileres en la API: lo que un alojamiento cobró afuera de
// Órbita (hoy, por Airbnb), importado del archivo de ganancias, y lo que anotan
// los módulos de cada subrubro (consumos, contratos, turnos fijos). Tablas
// propias, al lado del motor de reservas y sin tocarlo, como Gimnasio. Del
// motor usa el catálogo (ReservasModule lo exporta) para saber si una
// propiedad es del negocio, y ReservasService para crear y cancelar los turnos
// fijos. StorefrontModule: el slug del sitio, para la guía del huésped y «Avisame si se libera». Prisma y Audit son globales. Ver README.md.
@Module({
  imports: [ReservasModule, StorefrontModule],
  controllers: [AlquileresPanelController, AlquileresPublicoController],
  providers: [AlquileresEsperaService, AlquileresIngresosService, AlquileresRegistrosService, AlquileresSeriesService],
  // Los turnos fijos los extiende el job de cada 5 minutos (internal-cron).
  exports: [AlquileresSeriesService],
})
export class AlquileresModule {}
