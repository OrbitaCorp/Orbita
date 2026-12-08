-- Alta de tiendas por WhatsApp (docs/producto/ALTA-POR-WHATSAPP.md). Todo aditivo: columnas con default y una tabla nueva.
-- CreateEnum
CREATE TYPE "AltaWhatsappEstado" AS ENUM ('EN_CURSO', 'CREADA', 'CANCELADA', 'ABANDONADA');

-- AlterTable
ALTER TABLE "password_reset_tokens" ADD COLUMN     "por_whatsapp" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "marketing_whatsapp_bots" ADD COLUMN     "alta_activa" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "es_prueba" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "altas_whatsapp" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "wa_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "estado" "AltaWhatsappEstado" NOT NULL DEFAULT 'EN_CURSO',
    "paso" TEXT NOT NULL,
    "datos" JSONB NOT NULL DEFAULT '{}',
    "terminos_aceptados_at" TIMESTAMP(3),
    "terminos_version" TEXT,
    "tienda_id" TEXT,
    "creada_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "altas_whatsapp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "altas_whatsapp_business_id_wa_id_idx" ON "altas_whatsapp"("business_id", "wa_id");

-- CreateIndex
CREATE INDEX "altas_whatsapp_business_id_estado_creada_at_idx" ON "altas_whatsapp"("business_id", "estado", "creada_at");

-- AddForeignKey
ALTER TABLE "altas_whatsapp" ADD CONSTRAINT "altas_whatsapp_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Como el resto de las tablas: sin acceso por la API pública de Supabase (la API usa la conexión directa).
ALTER TABLE "altas_whatsapp" ENABLE ROW LEVEL SECURITY;
