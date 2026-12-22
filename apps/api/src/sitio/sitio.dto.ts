import { IsBoolean, IsISO8601, IsInt, IsObject, IsOptional, IsString, Length, MaxLength, Min } from 'class-validator';

// `config` y `tematica` llegan como objetos sin decoradores por dentro: los
// revisa documento.ts (tamaño, profundidad, tipos y nombres de las claves), que
// es donde vive esa regla. Acá solo se exige que sean objetos.

// Guardar el borrador o publicar. `version` es la que tenía abierta quien
// guarda: si otra persona guardó en el medio, la API contesta 409 en vez de
// pisarle el trabajo.
export class GuardarSitioDto {
  @IsObject()
  config!: Record<string, unknown>;

  @IsInt()
  @Min(0)
  version!: number;

  // Qué cambió, para el historial ("Navidad: anuncio y colores"). Opcional.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nota?: string | null;
}

export class DescartarBorradorDto {
  @IsInt()
  @Min(0)
  version!: number;
}

export class PlantillaSitioDto {
  @IsString()
  @Length(2, 60)
  nombre!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  descripcion?: string | null;

  @IsObject()
  tematica!: Record<string, unknown>;
}

// `desde` y `hasta` son instantes (ISO con zona). El panel los arma a partir de
// días en hora de Argentina: "del 8 al 25 inclusive" llega como las 00:00 del 8
// y las 00:00 del 26.
export class ProgramacionSitioDto {
  @IsString()
  @Length(2, 60)
  nombre!: string;

  @IsObject()
  tematica!: Record<string, unknown>;

  @IsISO8601({ strict: true })
  desde!: string;

  @IsISO8601({ strict: true })
  hasta!: string;

  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}
