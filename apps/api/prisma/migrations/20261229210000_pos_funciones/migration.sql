-- Punto de venta: lo que faltaba para los 13 subrubros. Migración aditiva.

-- Lo propio del mostrador de cada producto: otros precios, envase, serie y a qué producto suelto pasa.
CREATE TABLE "pos_variantes" (
    "variant_id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "precio_mayor" DECIMAL(12,2),
    "precio_docena" DECIMAL(12,2),
    "bulto_unidades" INTEGER,
    "bulto_precio" DECIMAL(12,2),
    "envase" DECIMAL(12,2),
    "pide_serie" BOOLEAN NOT NULL DEFAULT false,
    "suelto_id" TEXT,
    "suelto_milesimas" INTEGER,

    CONSTRAINT "pos_variantes_pkey" PRIMARY KEY ("variant_id"),
    CONSTRAINT "pos_variantes_bulto" CHECK (("bulto_unidades" IS NULL) = ("bulto_precio" IS NULL) AND ("bulto_unidades" IS NULL OR "bulto_unidades" >= 2)),
    CONSTRAINT "pos_variantes_suelto" CHECK (("suelto_id" IS NULL) = ("suelto_milesimas" IS NULL) AND ("suelto_milesimas" IS NULL OR "suelto_milesimas" >= 1))
);
CREATE INDEX "pos_variantes_business_id_idx" ON "pos_variantes"("business_id");
ALTER TABLE "pos_variantes" ADD CONSTRAINT "pos_variantes_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_variantes" ADD CONSTRAINT "pos_variantes_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_variantes" ENABLE ROW LEVEL SECURITY;

-- Vencimientos: cuánto entró con cada fecha.
CREATE TABLE "pos_lotes" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "variant_id" TEXT NOT NULL,
    "vence" DATE NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_lotes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pos_lotes_cantidad" CHECK ("cantidad" > 0)
);
CREATE INDEX "pos_lotes_business_id_vence_idx" ON "pos_lotes"("business_id", "vence");
CREATE INDEX "pos_lotes_variant_id_idx" ON "pos_lotes"("variant_id");
ALTER TABLE "pos_lotes" ADD CONSTRAINT "pos_lotes_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_lotes" ADD CONSTRAINT "pos_lotes_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_lotes" ENABLE ROW LEVEL SECURITY;

-- Mercadería que entró: una compra a un proveedor o el desposte de una media res.
CREATE TYPE "PosEntradaTipo" AS ENUM ('COMPRA', 'DESPOSTE');
CREATE TABLE "pos_entradas" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "tipo" "PosEntradaTipo" NOT NULL,
    "supplier_id" TEXT,
    "nombre" VARCHAR(120),
    "comprobante" VARCHAR(40),
    "fecha" DATE NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "pagado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "milesimas" INTEGER,
    "renglones" JSONB NOT NULL,
    "member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_entradas_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "pos_entradas_business_id_tipo_fecha_idx" ON "pos_entradas"("business_id", "tipo", "fecha" DESC);
CREATE INDEX "pos_entradas_supplier_id_idx" ON "pos_entradas"("supplier_id");
ALTER TABLE "pos_entradas" ADD CONSTRAINT "pos_entradas_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_entradas" ADD CONSTRAINT "pos_entradas_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_entradas" ADD CONSTRAINT "pos_entradas_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_entradas" ENABLE ROW LEVEL SECURITY;

-- Encargos (con seña) y presupuestos. Los crea la caja: el id lo pone ella.
CREATE TYPE "PosDocumentoTipo" AS ENUM ('ENCARGO', 'PRESUPUESTO');
CREATE TYPE "PosDocumentoEstado" AS ENUM ('PENDIENTE', 'HECHO', 'CANCELADO');
CREATE TABLE "pos_documentos" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "tipo" "PosDocumentoTipo" NOT NULL,
    "estado" "PosDocumentoEstado" NOT NULL DEFAULT 'PENDIENTE',
    "customer_id" TEXT,
    "nombre" VARCHAR(80) NOT NULL,
    "telefono" VARCHAR(30),
    "nota" VARCHAR(300),
    "renglones" JSONB NOT NULL,
    "descuento" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL,
    "sena" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sena_metodo" "PaymentMethod",
    "caja_id" TEXT,
    "entrega" TIMESTAMP(3),
    "vence" DATE,
    "order_id" TEXT,
    "member_id" TEXT,
    "fecha" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_documentos_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pos_documentos_sena" CHECK (("sena" = 0) = ("sena_metodo" IS NULL) AND "sena" >= 0 AND "sena" <= "total")
);
CREATE INDEX "pos_documentos_business_id_estado_fecha_idx" ON "pos_documentos"("business_id", "estado", "fecha" DESC);
CREATE INDEX "pos_documentos_caja_id_idx" ON "pos_documentos"("caja_id");
CREATE INDEX "pos_documentos_order_id_idx" ON "pos_documentos"("order_id");
ALTER TABLE "pos_documentos" ADD CONSTRAINT "pos_documentos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_documentos" ADD CONSTRAINT "pos_documentos_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_documentos" ADD CONSTRAINT "pos_documentos_caja_id_fkey" FOREIGN KEY ("caja_id") REFERENCES "pos_cajas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_documentos" ADD CONSTRAINT "pos_documentos_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_documentos" ADD CONSTRAINT "pos_documentos_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_documentos" ENABLE ROW LEVEL SECURITY;

-- La parte de una venta que ya estaba paga con una seña o con lo que el cliente devolvió, y qué devolvió.
ALTER TABLE "pos_ventas" ADD COLUMN "sena" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "pos_ventas" ADD COLUMN "cambio" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "pos_ventas" ADD COLUMN "devueltos" JSONB NOT NULL DEFAULT '[]';

-- Varias cajas: una abierta por puesto, no por sucursal. '' es la caja principal.
ALTER TABLE "pos_config" ADD COLUMN "puestos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "pos_cajas" ADD COLUMN "puesto" VARCHAR(30) NOT NULL DEFAULT '';
CREATE UNIQUE INDEX "pos_cajas_una_abierta_por_puesto" ON "pos_cajas"("branch_id", "puesto") WHERE "cerrada_en" IS NULL;
DROP INDEX "pos_cajas_una_abierta_por_sucursal";
