-- Recordatorio automático de una reserva: cada negocio elige por dónde sale
-- (ninguno, email o WhatsApp) y cuántas horas antes. Por defecto, ninguno:
-- los negocios que ya existen no empiezan a mandar nada sin haberlo elegido.
-- En la reserva queda cuándo salió el suyo, para no mandarlo dos veces; al
-- reprogramarla vuelve a quedar vacío.
CREATE TYPE "ReservaRecordatorioCanal" AS ENUM ('NINGUNO', 'EMAIL', 'WHATSAPP');

ALTER TABLE "reservas_config" ADD COLUMN "recordatorio_canal" "ReservaRecordatorioCanal" NOT NULL DEFAULT 'NINGUNO';
ALTER TABLE "reservas_config" ADD COLUMN "recordatorio_horas" INTEGER NOT NULL DEFAULT 24;

ALTER TABLE "reservas" ADD COLUMN "recordatorio_enviado_en" TIMESTAMP(3);

CREATE INDEX "reservas_estado_inicio_idx" ON "reservas"("estado", "inicio");
