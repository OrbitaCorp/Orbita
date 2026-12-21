import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import { MetaPixelController } from './meta-pixel.controller';
import { MetaPixelService } from './meta-pixel.service';

// Píxel de Meta propio de cada tienda (paquete Avanzado). StorefrontModule lo usa para exponer el píxel a la tienda.
@Module({
  imports: [BusinessesModule], // hasActiveAddon()
  controllers: [MetaPixelController],
  providers: [MetaPixelService],
  exports: [MetaPixelService],
})
export class MetaPixelModule {}
