-- El Avanzado de Turnos, que se suma a cualquier plan (en Centro viene incluido).
ALTER TABLE "subscriptions" ADD COLUMN "turnos_avanzado" BOOLEAN NOT NULL DEFAULT false;
