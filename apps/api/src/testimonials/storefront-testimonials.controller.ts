import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { TestimonialsService } from './testimonials.service';
import { CreatePublicTestimonialDto } from './dto/create-public-testimonial.dto';

@Controller('storefront/:slug/testimonials')
export class StorefrontTestimonialsController {
  constructor(private readonly testimonialsService: TestimonialsService) {}

  @Get()
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  listPublic(@Param('slug') slug: string) {
    return this.testimonialsService.listPublicBySlug(slug);
  }

  @Post()
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  createPublic(@Param('slug') slug: string, @Body() dto: CreatePublicTestimonialDto) {
    return this.testimonialsService.createPublicBySlug(slug, dto);
  }
}
