-- Cargar productos desde el WhatsApp del dueño: el borrador que está armando y su charla con Orbi.
ALTER TABLE "whatsapp_owner_numbers" ADD COLUMN "borrador" JSONB;
ALTER TABLE "whatsapp_owner_numbers" ADD COLUMN "borrador_at" TIMESTAMP(3);

CREATE TABLE "whatsapp_owner_messages" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "owner_number_id" TEXT NOT NULL,
    "external_id" TEXT,
    "direction" TEXT NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'text',
    "texto" TEXT NOT NULL DEFAULT '',
    "opcion_id" TEXT,
    "adjuntos" JSONB,
    "procesado_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_owner_messages_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "whatsapp_owner_messages_external_id_key" ON "whatsapp_owner_messages"("external_id");
CREATE INDEX "whatsapp_owner_messages_owner_number_id_created_at_idx" ON "whatsapp_owner_messages"("owner_number_id", "created_at");
ALTER TABLE "whatsapp_owner_messages" ADD CONSTRAINT "whatsapp_owner_messages_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "whatsapp_owner_messages" ADD CONSTRAINT "whatsapp_owner_messages_owner_number_id_fkey" FOREIGN KEY ("owner_number_id") REFERENCES "whatsapp_owner_numbers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tabla del negocio: cerrada a la API pública de Supabase (sin FORCE, igual que el resto; ver 20260910110000_rls_tablas_publicas).
ALTER TABLE "whatsapp_owner_messages" ENABLE ROW LEVEL SECURITY;
