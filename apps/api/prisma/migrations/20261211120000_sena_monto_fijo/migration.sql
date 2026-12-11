-- Seña de monto fijo (Turnos): mayor a 0 manda sobre sena_porcentaje. Aditiva, sin datos que mover.
ALTER TABLE "reservas_config" ADD COLUMN "sena_monto" INTEGER NOT NULL DEFAULT 0;
