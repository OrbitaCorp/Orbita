-- Píxel de Meta propio de cada tienda (paquete Avanzado): la configuración y el registro de compras avisadas a Meta
-- desde el servidor (API de Conversiones). Ver MetaPixelConfig y MetaCompra en schema.prisma.

CREATE TABLE "meta_pixel_configs" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "pixel_id" TEXT NOT NULL,
    "capi_token" TEXT,
    "capi_probado_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "meta_pixel_configs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "meta_pixel_configs_business_id_key" ON "meta_pixel_configs"("business_id");
ALTER TABLE "meta_pixel_configs" ADD CONSTRAINT "meta_pixel_configs_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "meta_compras" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "origen" TEXT NOT NULL DEFAULT 'web',
    "sin_publicidad" BOOLEAN NOT NULL DEFAULT false,
    "fbp" TEXT,
    "fbc" TEXT,
    "ip" TEXT,
    "user_agent" TEXT,
    "url" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "error" TEXT,
    "enviada_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "meta_compras_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "meta_compras_order_id_key" ON "meta_compras"("order_id");
CREATE INDEX "meta_compras_business_id_created_at_idx" ON "meta_compras"("business_id", "created_at");
ALTER TABLE "meta_compras" ADD CONSTRAINT "meta_compras_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Como todas las tablas: RLS prendido y sin políticas (solo la API, con su rol, las lee). Ver rls-supabase.unit-spec.
ALTER TABLE "meta_pixel_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "meta_compras" ENABLE ROW LEVEL SECURITY;
