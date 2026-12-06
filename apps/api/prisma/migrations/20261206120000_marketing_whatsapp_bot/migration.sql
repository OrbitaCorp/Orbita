-- Orbi en el WhatsApp de la empresa (Superadmin → Marketing → WhatsApp): atiende a los clientes como el bot de ventas de
-- Instagram y contesta a los socios con datos internos. Solo agrega una tabla.

CREATE TABLE "marketing_whatsapp_bots" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT false,
    "usar_ia" BOOLEAN NOT NULL DEFAULT true,
    "correos_aviso" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "socios_activo" BOOLEAN NOT NULL DEFAULT false,
    "socios" JSONB NOT NULL DEFAULT '[]',
    "numero" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketing_whatsapp_bots_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "marketing_whatsapp_bots_business_id_key" ON "marketing_whatsapp_bots"("business_id");
ALTER TABLE "marketing_whatsapp_bots" ADD CONSTRAINT "marketing_whatsapp_bots_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Igual que el resto de las tablas: la API entra con su propio rol; nadie lee esto con la clave pública de Supabase.
ALTER TABLE "marketing_whatsapp_bots" ENABLE ROW LEVEL SECURITY;
