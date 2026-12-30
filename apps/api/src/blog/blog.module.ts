import { Module } from '@nestjs/common';
import { CostsModule } from '../platform/costs/costs.module';
import { BlogBorradorService } from './blog-borrador.service';
import { BlogController, StorefrontBlogController } from './blog.controller';
import { BlogService } from './blog.service';

@Module({
  imports: [CostsModule],
  controllers: [BlogController, StorefrontBlogController],
  providers: [BlogService, BlogBorradorService],
})
export class BlogModule {}
