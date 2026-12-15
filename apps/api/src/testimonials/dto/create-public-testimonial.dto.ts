import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreatePublicTestimonialDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribí tu nombre' })
  @MinLength(2, { message: 'Tu nombre debe tener al menos 2 caracteres' })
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
  @Min(1, { message: 'La calificación debe ser entre 1 y 5' })
  @Max(5, { message: 'La calificación debe ser entre 1 y 5' })
  rating!: number;

  @IsString()
  @IsNotEmpty({ message: 'Contanos cómo fue tu experiencia' })
  @MinLength(10, { message: 'Contanos un poquito más (mínimo 10 caracteres)' })
  @MaxLength(800, { message: 'El testimonio no puede superar los 800 caracteres' })
  text!: string;

  // Honeypot anti-spam: los bots llenan cualquier campo oculto llamado `website`.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
