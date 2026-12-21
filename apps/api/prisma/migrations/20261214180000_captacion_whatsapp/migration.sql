-- Captación de tiendas por WhatsApp. Aditiva.
ALTER TABLE "marketing_whatsapp_bots"
  ADD COLUMN "captacion_activa" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "captacion_por_dia" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN "captacion_pausa" TEXT,
  ADD COLUMN "captacion_desde" TIMESTAMP(3);

ALTER TABLE "marketing_leads"
  ADD COLUMN "permiso_at" TIMESTAMP(3),
  ADD COLUMN "permiso_por" TEXT,
  ADD COLUMN "permiso_como" TEXT,
  ADD COLUMN "wa_id" TEXT,
  ADD COLUMN "envio_at" TIMESTAMP(3),
  ADD COLUMN "recordatorio_at" TIMESTAMP(3),
  ADD COLUMN "respondio_at" TIMESTAMP(3),
  ADD COLUMN "baja_at" TIMESTAMP(3),
  ADD COLUMN "envio_error" TEXT;

CREATE INDEX "marketing_leads_wa_id_idx" ON "marketing_leads"("wa_id");
CREATE INDEX "marketing_leads_envio_at_idx" ON "marketing_leads"("envio_at");
