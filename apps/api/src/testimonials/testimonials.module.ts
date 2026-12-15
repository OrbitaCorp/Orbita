import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { TestimonialsService } from './testimonials.service';
import { TestimonialsController } from './testimonials.controller';
import { StorefrontTestimonialsController } from './storefront-testimonials.controller';

@Module({
  imports: [PrismaModule],
  controllers: [TestimonialsController, StorefrontTestimonialsController],
  providers: [TestimonialsService],
  exports: [TestimonialsService],
})
export class TestimonialsModule {}
