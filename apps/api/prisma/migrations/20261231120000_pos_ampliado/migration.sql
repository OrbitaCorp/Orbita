-- Punto de venta: marcas, devolver parte de una venta, devolver al proveedor, cupones, sucursales y depósitos con
-- pases, y permisos por tarea. Todo suma: no borra ni renombra nada.

-- ── Marca del producto ──────────────────────────────────────────────────────
ALTER TABLE "products" ADD COLUMN "marca" VARCHAR(60);

-- ── Sucursales y depósitos ──────────────────────────────────────────────────
ALTER TABLE "branches" ADD COLUMN "es_deposito" BOOLEAN NOT NULL DEFAULT false;

-- Los vencimientos y las compras pasan a saber en qué sucursal están. Lo que ya había es de la principal.
ALTER TABLE "pos_lotes" ADD COLUMN "branch_id" TEXT;
UPDATE "pos_lotes" l SET "branch_id" = (
  SELECT b."id" FROM "branches" b WHERE b."business_id" = l."business_id"
  ORDER BY b."is_default" DESC, b."created_at" ASC LIMIT 1
);
ALTER TABLE "pos_lotes" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "pos_lotes" ADD CONSTRAINT "pos_lotes_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_entradas" ADD COLUMN "branch_id" TEXT;
UPDATE "pos_entradas" e SET "branch_id" = (
  SELECT b."id" FROM "branches" b WHERE b."business_id" = e."business_id"
  ORDER BY b."is_default" DESC, b."created_at" ASC LIMIT 1
);
ALTER TABLE "pos_entradas" ALTER COLUMN "branch_id" SET NOT NULL;
ALTER TABLE "pos_entradas" ADD CONSTRAINT "pos_entradas_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Lo que se le devolvió al proveedor, en plata. Cuánto de cada producto va en "renglones" (devuelta).
ALTER TABLE "pos_entradas" ADD COLUMN "devuelto" DECIMAL(12,2) NOT NULL DEFAULT 0;

CREATE TABLE "pos_pases" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "desde_id" TEXT NOT NULL,
    "hasta_id" TEXT NOT NULL,
    "renglones" JSONB NOT NULL,
    "nota" VARCHAR(160),
    "member_id" TEXT,
    "deshecho_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_pases_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "pos_pases_business_id_created_at_idx" ON "pos_pases"("business_id", "created_at" DESC);
ALTER TABLE "pos_pases" ADD CONSTRAINT "pos_pases_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_pases" ADD CONSTRAINT "pos_pases_desde_id_fkey" FOREIGN KEY ("desde_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_pases" ADD CONSTRAINT "pos_pases_hasta_id_fkey" FOREIGN KEY ("hasta_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_pases" ADD CONSTRAINT "pos_pases_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_pases" ENABLE ROW LEVEL SECURITY;

-- La clave de la caja para los cobros lleva adelante de qué sucursal es (menos en la principal).
ALTER TABLE "pos_cobros" ALTER COLUMN "puesto" TYPE VARCHAR(50);

-- ── Cupones ─────────────────────────────────────────────────────────────────
CREATE TABLE "pos_cupones" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "codigo" VARCHAR(30) NOT NULL,
    "porcentaje" INTEGER,
    "monto" DECIMAL(12,2),
    "minimo" DECIMAL(12,2),
    "desde" DATE,
    "hasta" DATE,
    "usos_max" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_cupones_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "pos_cupones_business_id_codigo_key" ON "pos_cupones"("business_id", "codigo");
ALTER TABLE "pos_cupones" ADD CONSTRAINT "pos_cupones_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_cupones" ENABLE ROW LEVEL SECURITY;

-- El código y el importe quedan en la venta aunque después se borre el cupón.
ALTER TABLE "pos_ventas" ADD COLUMN "cupon_id" TEXT;
ALTER TABLE "pos_ventas" ADD COLUMN "cupon_codigo" VARCHAR(30);
ALTER TABLE "pos_ventas" ADD COLUMN "cupon_monto" DECIMAL(12,2) NOT NULL DEFAULT 0;
CREATE INDEX "pos_ventas_cupon_id_idx" ON "pos_ventas"("cupon_id");
ALTER TABLE "pos_ventas" ADD CONSTRAINT "pos_ventas_cupon_id_fkey" FOREIGN KEY ("cupon_id") REFERENCES "pos_cupones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ── Devolver parte de una venta ─────────────────────────────────────────────
-- El id lo pone la caja: repetir el pedido no devuelve dos veces.
CREATE TABLE "pos_devoluciones" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "venta_id" TEXT NOT NULL,
    "caja_id" TEXT,
    "member_id" TEXT,
    "renglones" JSONB NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "metodo" "PaymentMethod",
    "fiado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "repone" BOOLEAN NOT NULL DEFAULT true,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_devoluciones_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "pos_devoluciones_business_id_fecha_idx" ON "pos_devoluciones"("business_id", "fecha" DESC);
CREATE INDEX "pos_devoluciones_venta_id_idx" ON "pos_devoluciones"("venta_id");
CREATE INDEX "pos_devoluciones_caja_id_idx" ON "pos_devoluciones"("caja_id");
ALTER TABLE "pos_devoluciones" ADD CONSTRAINT "pos_devoluciones_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_devoluciones" ADD CONSTRAINT "pos_devoluciones_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "pos_ventas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_devoluciones" ADD CONSTRAINT "pos_devoluciones_caja_id_fkey" FOREIGN KEY ("caja_id") REFERENCES "pos_cajas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_devoluciones" ADD CONSTRAINT "pos_devoluciones_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_devoluciones" ENABLE ROW LEVEL SECURITY;

-- ── Permisos por tarea ──────────────────────────────────────────────────────
-- pos.manage sigue dando todo. Estos sirven para darle a un empleado una tarea sola (src/pos/dominio/permisos.ts).
INSERT INTO "permissions" ("id", "group", "code", "label")
VALUES
  (gen_random_uuid(), 'Punto de venta', 'pos.discount', 'Hacer descuentos'),
  (gen_random_uuid(), 'Punto de venta', 'pos.refund', 'Anular ventas y devolver'),
  (gen_random_uuid(), 'Punto de venta', 'pos.products', 'Cambiar productos, precios y stock'),
  (gen_random_uuid(), 'Punto de venta', 'pos.purchases', 'Cargar compras, proveedores y gastos'),
  (gen_random_uuid(), 'Punto de venta', 'pos.customers', 'Cambiar clientes y límites de fiado'),
  (gen_random_uuid(), 'Punto de venta', 'pos.reports', 'Ver reportes y cierres de caja')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE p."code" IN ('pos.discount', 'pos.refund', 'pos.products', 'pos.purchases', 'pos.customers', 'pos.reports')
  AND r."is_default" = true AND r."name" IN ('owner', 'admin')
ON CONFLICT DO NOTHING;
