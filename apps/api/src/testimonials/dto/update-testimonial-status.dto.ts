import { IsIn } from 'class-validator';

export class UpdateTestimonialStatusDto {
  @IsIn(['PENDING', 'APPROVED', 'HIDDEN'])
  status!: 'PENDING' | 'APPROVED' | 'HIDDEN';
}
