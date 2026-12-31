import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CostsModule } from '../platform/costs/costs.module';
import { AnunciosGoogleAdsService } from './anuncios.service';
import { ConexionGoogleAdsService } from './conexion.service';
import { GoogleAdsClient } from './google-ads.client';
import { GoogleAdsController } from './google-ads.controller';

@Module({
  imports: [AuditModule, CostsModule],
  controllers: [GoogleAdsController],
  providers: [GoogleAdsClient, ConexionGoogleAdsService, AnunciosGoogleAdsService],
  exports: [AnunciosGoogleAdsService],
})
export class GoogleAdsModule {}
