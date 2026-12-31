-- Punto de venta: los cobros de la caja dejan de ser solo de Mercado Pago (se suma Payway). Las tablas se crearon en las dos
-- migraciones anteriores, del mismo lanzamiento: cambian de nombre antes de que nada las use.

ALTER TABLE "pos_cobros_mp" RENAME TO "pos_cobros";
ALTER TABLE "pos_cobros" RENAME CONSTRAINT "pos_cobros_mp_pkey" TO "pos_cobros_pkey";
ALTER TABLE "pos_cobros" RENAME CONSTRAINT "pos_cobros_mp_monto" TO "pos_cobros_monto";
ALTER TABLE "pos_cobros" RENAME CONSTRAINT "pos_cobros_mp_business_id_fkey" TO "pos_cobros_business_id_fkey";
ALTER TABLE "pos_cobros" RENAME CONSTRAINT "pos_cobros_mp_venta_id_fkey" TO "pos_cobros_venta_id_fkey";
ALTER INDEX "pos_cobros_mp_business_id_created_at_idx" RENAME TO "pos_cobros_business_id_created_at_idx";
ALTER INDEX "pos_cobros_mp_venta_id_idx" RENAME TO "pos_cobros_venta_id_idx";
ALTER TYPE "PosCobroMpEstado" RENAME TO "PosCobroEstado";
ALTER TABLE "pos_cobros" RENAME COLUMN "mp_order_id" TO "orden_id";

CREATE TYPE "PosCobroProveedor" AS ENUM ('MERCADOPAGO', 'PAYWAY');
ALTER TABLE "pos_cobros"
    ADD COLUMN "proveedor" "PosCobroProveedor" NOT NULL DEFAULT 'MERCADOPAGO',
    ADD COLUMN "pedido_en" TIMESTAMP(3),
    ADD COLUMN "devolviendo" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "pos_payway" (
    "business_id" TEXT NOT NULL,
    "cuit" VARCHAR(11) NOT NULL,
    "clave_publica" VARCHAR(200) NOT NULL,
    "clave_secreta" TEXT NOT NULL,
    "terminales" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_payway_pkey" PRIMARY KEY ("business_id")
);
ALTER TABLE "pos_payway" ADD CONSTRAINT "pos_payway_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_payway" ENABLE ROW LEVEL SECURITY;
