import { Module } from '@nestjs/common';
import { CostsModule } from '../platform/costs/costs.module';
import { IdiomasController, StorefrontIdiomasController } from './idiomas.controller';
import { IdiomasService } from './idiomas.service';

@Module({
  imports: [CostsModule],
  controllers: [IdiomasController, StorefrontIdiomasController],
  providers: [IdiomasService],
})
export class IdiomasModule {}
