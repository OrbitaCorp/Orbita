-- Las plantillas de mensajes de WhatsApp que Órbita crea en la cuenta de
-- WhatsApp Business de cada negocio (por ahora, la del recordatorio de una
-- reserva). Meta las revisa: `estado` es el suyo tal cual (PENDING, APPROVED,
-- REJECTED, PAUSED…). Van por cuenta (waba_id): si el negocio conecta otra,
-- se crean de nuevo en esa. Solo agrega una tabla.
CREATE TABLE "whatsapp_plantillas" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "waba_id" TEXT NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "idioma" VARCHAR(10) NOT NULL,
    "meta_id" TEXT,
    "estado" VARCHAR(30) NOT NULL,
    "motivo" VARCHAR(300),
    "revisada_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_plantillas_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "whatsapp_plantillas_business_id_waba_id_nombre_key" ON "whatsapp_plantillas"("business_id", "waba_id", "nombre");
CREATE INDEX "whatsapp_plantillas_estado_idx" ON "whatsapp_plantillas"("estado");
ALTER TABLE "whatsapp_plantillas" ADD CONSTRAINT "whatsapp_plantillas_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Como el resto de public: cerrada a la API REST de Supabase (ver 20260910110000_rls_tablas_publicas).
ALTER TABLE "whatsapp_plantillas" ENABLE ROW LEVEL SECURITY;
