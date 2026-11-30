-- "Mis turnos": la cuenta que guardó la reserva, con su sesión y el enlace
-- personal. Es aparte de cliente_id, la ficha del negocio. Opcional y sin
-- default: las reservas que ya existen no cambian y quedan sin cuenta.
ALTER TABLE "reservas" ADD COLUMN "cuenta_id" TEXT;

CREATE INDEX "reservas_cuenta_id_inicio_idx" ON "reservas"("cuenta_id", "inicio");

ALTER TABLE "reservas" ADD CONSTRAINT "reservas_cuenta_id_fkey" FOREIGN KEY ("cuenta_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
