import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateManualTestimonialDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribí el nombre del pasajero' })
  @MinLength(2)
  @MaxLength(80)
  authorName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  authorOrigin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  serviceName?: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsString()
  @IsNotEmpty({ message: 'Escribí el comentario del pasajero' })
  @MinLength(5)
  @MaxLength(800)
  text!: string;

  @IsOptional()
  @IsIn(['APPROVED', 'PENDING', 'HIDDEN'])
  status?: 'APPROVED' | 'PENDING' | 'HIDDEN';
}
