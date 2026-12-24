-- Facturación electrónica ARCA: configuración por negocio, comprobantes, ticket de acceso y candado de numeración.
-- CreateEnum
CREATE TYPE "ArcaCondicionEmisor" AS ENUM ('MONOTRIBUTO', 'RESPONSABLE_INSCRIPTO');

-- CreateEnum
CREATE TYPE "ArcaEstado" AS ENUM ('PENDIENTE', 'AUTORIZADA', 'RECHAZADA');

-- CreateTable
CREATE TABLE "arca_config" (
    "business_id" TEXT NOT NULL,
    "cuit" VARCHAR(11) NOT NULL,
    "condicion_iva" "ArcaCondicionEmisor" NOT NULL,
    "punto_venta" INTEGER NOT NULL,
    "razon_social" TEXT NOT NULL,
    "domicilio" TEXT NOT NULL,
    "ingresos_brutos" TEXT,
    "inicio_actividades" TEXT,
    "concepto" INTEGER NOT NULL DEFAULT 1,
    "habilitada_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "arca_config_pkey" PRIMARY KEY ("business_id")
);

-- CreateTable
CREATE TABLE "arca_comprobantes" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "entorno" TEXT NOT NULL,
    "cuit" VARCHAR(11) NOT NULL,
    "punto_venta" INTEGER NOT NULL,
    "tipo" INTEGER NOT NULL,
    "numero" INTEGER,
    "estado" "ArcaEstado" NOT NULL DEFAULT 'PENDIENTE',
    "anulada" BOOLEAN NOT NULL DEFAULT false,
    "asociado_id" TEXT,
    "fecha" TEXT NOT NULL,
    "concepto" INTEGER NOT NULL,
    "doc_tipo" INTEGER NOT NULL,
    "doc_nro" TEXT NOT NULL,
    "condicion_receptor" INTEGER NOT NULL,
    "receptor_nombre" TEXT,
    "total" DECIMAL(12,2) NOT NULL,
    "neto" DECIMAL(12,2) NOT NULL,
    "iva" DECIMAL(12,2) NOT NULL,
    "alicuota_id" INTEGER,
    "emisor" JSONB NOT NULL,
    "items" JSONB NOT NULL,
    "cae" TEXT,
    "cae_vencimiento" TEXT,
    "mensaje" TEXT,
    "member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "arca_comprobantes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "arca_tickets" (
    "entorno" TEXT NOT NULL,
    "servicio" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "sign" TEXT NOT NULL,
    "vence_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "arca_tickets_pkey" PRIMARY KEY ("entorno","servicio")
);

-- CreateTable
CREATE TABLE "arca_secuencias" (
    "entorno" TEXT NOT NULL,
    "cuit" VARCHAR(11) NOT NULL,
    "punto_venta" INTEGER NOT NULL,
    "tipo" INTEGER NOT NULL,
    "bloqueada_hasta" TIMESTAMP(3),

    CONSTRAINT "arca_secuencias_pkey" PRIMARY KEY ("entorno","cuit","punto_venta","tipo")
);

-- CreateIndex
CREATE INDEX "arca_config_cuit_idx" ON "arca_config"("cuit");

-- CreateIndex
CREATE INDEX "arca_comprobantes_business_id_created_at_idx" ON "arca_comprobantes"("business_id", "created_at");

-- CreateIndex
CREATE INDEX "arca_comprobantes_order_id_idx" ON "arca_comprobantes"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "arca_comprobantes_entorno_cuit_punto_venta_tipo_numero_key" ON "arca_comprobantes"("entorno", "cuit", "punto_venta", "tipo", "numero");

-- AddForeignKey
ALTER TABLE "arca_config" ADD CONSTRAINT "arca_config_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arca_comprobantes" ADD CONSTRAINT "arca_comprobantes_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "arca_comprobantes" ADD CONSTRAINT "arca_comprobantes_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Un pedido no puede tener dos facturas vivas, ni una factura dos notas de crédito.
-- Prisma no expresa índices parciales, por eso van a mano.
CREATE UNIQUE INDEX "arca_comprobantes_una_factura_por_pedido" ON "arca_comprobantes"("order_id", "entorno")
  WHERE "asociado_id" IS NULL AND "anulada" = false AND "estado" <> 'RECHAZADA';
CREATE UNIQUE INDEX "arca_comprobantes_una_nota_por_factura" ON "arca_comprobantes"("asociado_id")
  WHERE "asociado_id" IS NOT NULL AND "estado" <> 'RECHAZADA';

-- Como todas las tablas: RLS prendido y sin políticas (solo la API, con su rol, la lee). Ver rls-supabase.unit-spec.
ALTER TABLE "arca_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "arca_comprobantes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "arca_tickets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "arca_secuencias" ENABLE ROW LEVEL SECURITY;
