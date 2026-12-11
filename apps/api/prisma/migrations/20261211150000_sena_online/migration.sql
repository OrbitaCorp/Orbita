-- La seña se paga online con el Mercado Pago del negocio.
ALTER TABLE "reservas_config" ADD COLUMN "sena_online" BOOLEAN NOT NULL DEFAULT false;
