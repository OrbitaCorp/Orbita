-- Números del dueño para cargar productos por WhatsApp: los vinculados y los códigos de un solo uso para vincularlos.
CREATE TABLE "whatsapp_owner_numbers" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "wa_id" TEXT NOT NULL,
    "nombre" TEXT,
    "created_by" TEXT,
    "last_inbound_at" TIMESTAMP(3),
    "last_reply_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_owner_numbers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "whatsapp_owner_numbers_business_id_wa_id_key" ON "whatsapp_owner_numbers"("business_id", "wa_id");
ALTER TABLE "whatsapp_owner_numbers" ADD CONSTRAINT "whatsapp_owner_numbers_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "whatsapp_owner_codes" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "created_by" TEXT,
    "code_hash" TEXT NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_owner_codes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "whatsapp_owner_codes_business_id_created_at_idx" ON "whatsapp_owner_codes"("business_id", "created_at");
ALTER TABLE "whatsapp_owner_codes" ADD CONSTRAINT "whatsapp_owner_codes_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tablas del negocio: cerradas a la API pública de Supabase (sin FORCE, igual que el resto; ver 20260910110000_rls_tablas_publicas).
ALTER TABLE "whatsapp_owner_numbers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "whatsapp_owner_codes" ENABLE ROW LEVEL SECURITY;
