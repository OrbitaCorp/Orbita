import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { CurrentBusiness } from '../common/decorators/current-business.decorator';
import { AuthContext } from '../common/types/auth-context.type';
import { assertMemberContext } from '../common/utils/assert-member-context';
import { TestimonialsService } from './testimonials.service';
import { CreateManualTestimonialDto } from './dto/create-manual-testimonial.dto';
import { UpdateTestimonialStatusDto } from './dto/update-testimonial-status.dto';

@Controller('testimonials')
export class TestimonialsController {
  constructor(private readonly testimonialsService: TestimonialsService) {}

  @Get()
  @RequirePermission('catalog.view')
  list(@CurrentBusiness() ctx: AuthContext, @Query('status') status?: string) {
    const member = assertMemberContext(ctx);
    return this.testimonialsService.listForPanel(member.businessId, status);
  }

  @Post()
  @RequirePermission('config.edit')
  createManual(@CurrentBusiness() ctx: AuthContext, @Body() dto: CreateManualTestimonialDto) {
    const member = assertMemberContext(ctx);
    return this.testimonialsService.createManual(member.businessId, dto);
  }

  @Patch(':id/status')
  @RequirePermission('config.edit')
  updateStatus(
    @CurrentBusiness() ctx: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTestimonialStatusDto,
  ) {
    const member = assertMemberContext(ctx);
    return this.testimonialsService.updateStatus(member.businessId, id, dto);
  }

  @Delete(':id')
  @RequirePermission('config.edit')
  remove(@CurrentBusiness() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const member = assertMemberContext(ctx);
    return this.testimonialsService.remove(member.businessId, id);
  }
}
