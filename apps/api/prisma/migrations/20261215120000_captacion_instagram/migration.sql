-- Captación por Instagram: cuándo se mandó el primer mensaje y el recordatorio (los manda una persona desde la app).
ALTER TABLE "marketing_leads" ADD COLUMN "instagram_envio_at" TIMESTAMP(3),
ADD COLUMN "instagram_recordatorio_at" TIMESTAMP(3);
