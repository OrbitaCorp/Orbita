-- Turnos: cuándo se le recordó al negocio que un turno sigue sin confirmar y cuándo se le recordó la seña a quien
-- reservó. Solo suma columnas vacías. Ver TurnosPendientesService.
ALTER TABLE "reservas" ADD COLUMN "aviso_sin_confirmar_en" TIMESTAMP(3),
ADD COLUMN "aviso_sena_en" TIMESTAMP(3);
