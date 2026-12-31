-- Punto de venta: cobrar con un QR de Mercado Pago con el importe puesto. Migración aditiva.

ALTER TABLE "pos_config"
    ADD COLUMN "mp_usuario" TEXT,
    ADD COLUMN "mp_sucursal" TEXT,
    ADD COLUMN "mp_puestos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE TYPE "PosCobroQrEstado" AS ENUM ('PENDIENTE', 'PAGADO', 'CANCELADO', 'VENCIDO', 'DEVUELTO');

CREATE TABLE "pos_cobros_qr" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "puesto" VARCHAR(30) NOT NULL DEFAULT '',
    "monto" DECIMAL(12,2) NOT NULL,
    "estado" "PosCobroQrEstado" NOT NULL DEFAULT 'PENDIENTE',
    "mp_order_id" VARCHAR(64),
    "qr" TEXT,
    "vence" TIMESTAMP(3) NOT NULL,
    "pagado_en" TIMESTAMP(3),
    "venta_id" TEXT,
    "member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_cobros_qr_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pos_cobros_qr_monto" CHECK ("monto" > 0)
);
CREATE INDEX "pos_cobros_qr_business_id_created_at_idx" ON "pos_cobros_qr"("business_id", "created_at" DESC);
CREATE INDEX "pos_cobros_qr_venta_id_idx" ON "pos_cobros_qr"("venta_id");
ALTER TABLE "pos_cobros_qr" ADD CONSTRAINT "pos_cobros_qr_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_cobros_qr" ADD CONSTRAINT "pos_cobros_qr_venta_id_fkey" FOREIGN KEY ("venta_id") REFERENCES "pos_ventas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_cobros_qr" ENABLE ROW LEVEL SECURITY;
