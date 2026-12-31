-- Punto de venta (POS): la caja, el fiado y lo propio de cada venta de mostrador. La venta en sí es un pedido
-- (orders, channel POS). Migración aditiva. Ver src/pos/README.md.

CREATE TYPE "PosCajaMovimientoTipo" AS ENUM ('INGRESO', 'RETIRO');

CREATE TYPE "PosFiadoTipo" AS ENUM ('CARGO', 'PAGO', 'ANULACION');

CREATE TABLE "pos_config" (
    "business_id" TEXT NOT NULL,
    "ancho_ticket" INTEGER NOT NULL DEFAULT 80,
    "leyenda_ticket" VARCHAR(160),
    "variante_libre_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_config_pkey" PRIMARY KEY ("business_id")
);

CREATE TABLE "pos_cajas" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "monto_inicial" DECIMAL(12,2) NOT NULL,
    "abierta_en" TIMESTAMP(3) NOT NULL,
    "abierta_por_id" TEXT,
    "cerrada_en" TIMESTAMP(3),
    "cerrada_por_id" TEXT,
    "contado" DECIMAL(12,2),
    "nota" VARCHAR(300),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_cajas_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pos_caja_movimientos" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "caja_id" TEXT NOT NULL,
    "tipo" "PosCajaMovimientoTipo" NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "concepto" VARCHAR(120) NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_caja_movimientos_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pos_ventas" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "caja_id" TEXT,
    "member_id" TEXT,
    "fecha" TIMESTAMP(3) NOT NULL,
    "sin_conexion" BOOLEAN NOT NULL DEFAULT false,
    "recibido" DECIMAL(12,2),
    "fiado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "avisos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "anulada_en" TIMESTAMP(3),
    "anulada_por_id" TEXT,
    "anulada_en_caja_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_ventas_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pos_fiado_cuentas" (
    "customer_id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "limite" DECIMAL(12,2),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_fiado_cuentas_pkey" PRIMARY KEY ("customer_id")
);

CREATE TABLE "pos_fiado_movimientos" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "tipo" "PosFiadoTipo" NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "order_id" TEXT,
    "caja_id" TEXT,
    "metodo" "PaymentMethod",
    "nota" VARCHAR(160),
    "fecha" TIMESTAMP(3) NOT NULL,
    "member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_fiado_movimientos_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "pos_cajas_business_id_abierta_en_idx" ON "pos_cajas"("business_id", "abierta_en" DESC);

CREATE INDEX "pos_caja_movimientos_caja_id_idx" ON "pos_caja_movimientos"("caja_id");

CREATE INDEX "pos_caja_movimientos_business_id_idx" ON "pos_caja_movimientos"("business_id");

CREATE UNIQUE INDEX "pos_ventas_order_id_key" ON "pos_ventas"("order_id");

CREATE INDEX "pos_ventas_business_id_fecha_idx" ON "pos_ventas"("business_id", "fecha" DESC);

CREATE INDEX "pos_ventas_caja_id_idx" ON "pos_ventas"("caja_id");

CREATE INDEX "pos_fiado_cuentas_business_id_idx" ON "pos_fiado_cuentas"("business_id");

CREATE INDEX "pos_fiado_movimientos_business_id_customer_id_fecha_idx" ON "pos_fiado_movimientos"("business_id", "customer_id", "fecha");

CREATE INDEX "pos_fiado_movimientos_caja_id_idx" ON "pos_fiado_movimientos"("caja_id");

CREATE INDEX "pos_fiado_movimientos_order_id_idx" ON "pos_fiado_movimientos"("order_id");

ALTER TABLE "pos_config" ADD CONSTRAINT "pos_config_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_cajas" ADD CONSTRAINT "pos_cajas_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_cajas" ADD CONSTRAINT "pos_cajas_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "pos_cajas" ADD CONSTRAINT "pos_cajas_abierta_por_id_fkey" FOREIGN KEY ("abierta_por_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_cajas" ADD CONSTRAINT "pos_cajas_cerrada_por_id_fkey" FOREIGN KEY ("cerrada_por_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_caja_movimientos" ADD CONSTRAINT "pos_caja_movimientos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_caja_movimientos" ADD CONSTRAINT "pos_caja_movimientos_caja_id_fkey" FOREIGN KEY ("caja_id") REFERENCES "pos_cajas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_caja_movimientos" ADD CONSTRAINT "pos_caja_movimientos_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_ventas" ADD CONSTRAINT "pos_ventas_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_ventas" ADD CONSTRAINT "pos_ventas_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_ventas" ADD CONSTRAINT "pos_ventas_caja_id_fkey" FOREIGN KEY ("caja_id") REFERENCES "pos_cajas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_ventas" ADD CONSTRAINT "pos_ventas_anulada_en_caja_id_fkey" FOREIGN KEY ("anulada_en_caja_id") REFERENCES "pos_cajas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_ventas" ADD CONSTRAINT "pos_ventas_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_ventas" ADD CONSTRAINT "pos_ventas_anulada_por_id_fkey" FOREIGN KEY ("anulada_por_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_fiado_cuentas" ADD CONSTRAINT "pos_fiado_cuentas_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_fiado_cuentas" ADD CONSTRAINT "pos_fiado_cuentas_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_fiado_movimientos" ADD CONSTRAINT "pos_fiado_movimientos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_fiado_movimientos" ADD CONSTRAINT "pos_fiado_movimientos_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "pos_fiado_movimientos" ADD CONSTRAINT "pos_fiado_movimientos_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_fiado_movimientos" ADD CONSTRAINT "pos_fiado_movimientos_caja_id_fkey" FOREIGN KEY ("caja_id") REFERENCES "pos_cajas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_fiado_movimientos" ADD CONSTRAINT "pos_fiado_movimientos_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Una sola caja abierta por sucursal (Prisma no tiene @@unique con WHERE).
CREATE UNIQUE INDEX "pos_cajas_una_abierta_por_sucursal" ON "pos_cajas"("branch_id") WHERE "cerrada_en" IS NULL;

-- Como todas las tablas: RLS prendido y sin políticas (solo la API, con su rol, las lee). Ver rls-supabase.unit-spec.
ALTER TABLE "pos_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pos_cajas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pos_caja_movimientos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pos_ventas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pos_fiado_cuentas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pos_fiado_movimientos" ENABLE ROW LEVEL SECURITY;

-- Permisos: vender (y manejar la caja) lo tiene cualquiera del equipo; gestionar (productos, precios, anular, ver
-- los cierres), el dueño y el admin. Sin PosConfig, el módulo contesta 404 aunque se tengan.
INSERT INTO "permissions" ("id", "group", "code", "label")
VALUES
  (gen_random_uuid(), 'Punto de venta', 'pos.sell', 'Vender en el mostrador'),
  (gen_random_uuid(), 'Punto de venta', 'pos.manage', 'Gestionar el punto de venta')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE p."code" = 'pos.sell' AND r."is_default" = true AND r."name" IN ('owner', 'admin', 'empleado')
ON CONFLICT DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE p."code" = 'pos.manage' AND r."is_default" = true AND r."name" IN ('owner', 'admin')
ON CONFLICT DO NOTHING;
