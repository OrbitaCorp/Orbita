-- Bandeja de WhatsApp de la empresa en el superadmin: por qué número pasó cada mensaje del dueño, y las plantillas enviadas.
ALTER TABLE "whatsapp_owner_messages" ADD COLUMN "canal_id" TEXT;
CREATE INDEX "whatsapp_owner_messages_canal_id_created_at_idx" ON "whatsapp_owner_messages"("canal_id", "created_at");

CREATE TABLE "whatsapp_plantillas_enviadas" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "wa_id" TEXT NOT NULL,
    "plantilla" TEXT NOT NULL,
    "texto" TEXT NOT NULL DEFAULT '',
    "external_id" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'sent',
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "whatsapp_plantillas_enviadas_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "whatsapp_plantillas_enviadas_external_id_key" ON "whatsapp_plantillas_enviadas"("external_id");
CREATE INDEX "whatsapp_plantillas_enviadas_business_id_created_at_idx" ON "whatsapp_plantillas_enviadas"("business_id", "created_at");
CREATE INDEX "whatsapp_plantillas_enviadas_business_id_wa_id_created_at_idx" ON "whatsapp_plantillas_enviadas"("business_id", "wa_id", "created_at");

-- Como todas las tablas: RLS prendido y sin políticas (solo la API, con su rol, la lee). Ver rls-supabase.unit-spec.
ALTER TABLE "whatsapp_plantillas_enviadas" ENABLE ROW LEVEL SECURITY;
