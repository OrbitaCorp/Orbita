-- La muestra que Orbi le arma a un comercio con las fotos que manda por WhatsApp
-- (src/marketing/whatsapp-ventas/muestra). Solo agrega una tabla: no toca datos
-- existentes.

-- CreateEnum
CREATE TYPE "MuestraWhatsappEstado" AS ENUM ('NOMBRE', 'ESPERANDO_FOTOS', 'ARMANDO', 'LISTA', 'ACEPTADA', 'TIENDA', 'VENCIDA', 'CANCELADA');

-- CreateTable
CREATE TABLE "muestras_whatsapp" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "wa_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "estado" "MuestraWhatsappEstado" NOT NULL,
    "negocio" TEXT,
    "subrubro" TEXT,
    "desde" TIMESTAMP(3) NOT NULL,
    "fotos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tienda_id" TEXT,
    "lista_at" TIMESTAMP(3),
    "vence_at" TIMESTAMP(3),
    "aviso_fotos_at" TIMESTAMP(3),
    "aviso_lista_at" TIMESTAMP(3),
    "aviso_vence_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "muestras_whatsapp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "muestras_whatsapp_business_id_wa_id_key" ON "muestras_whatsapp"("business_id", "wa_id");

-- CreateIndex
CREATE INDEX "muestras_whatsapp_estado_vence_at_idx" ON "muestras_whatsapp"("estado", "vence_at");

-- AddForeignKey
ALTER TABLE "muestras_whatsapp" ADD CONSTRAINT "muestras_whatsapp_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RLS: como el resto de las tablas, nadie entra por la API pública de Supabase.
ALTER TABLE "muestras_whatsapp" ENABLE ROW LEVEL SECURITY;
