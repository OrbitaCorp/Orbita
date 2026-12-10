-- Manejar la tienda por WhatsApp: el interruptor del número de Órbita y la importación pendiente de cada número del dueño.
ALTER TABLE "marketing_whatsapp_bots" ADD COLUMN "duenos_activo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "whatsapp_owner_numbers" ADD COLUMN "importacion" JSONB;
ALTER TABLE "whatsapp_owner_numbers" ADD COLUMN "importacion_at" TIMESTAMP(3);
CREATE INDEX "whatsapp_owner_numbers_wa_id_idx" ON "whatsapp_owner_numbers"("wa_id");
