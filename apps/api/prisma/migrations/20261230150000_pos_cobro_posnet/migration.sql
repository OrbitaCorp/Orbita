-- Punto de venta: el cobro con QR de Mercado Pago pasa a servir también para el posnet (Point). La tabla se creó en la
-- migración anterior, del mismo lanzamiento: cambia de nombre antes de que nada la use.

ALTER TABLE "pos_cobros_qr" RENAME TO "pos_cobros_mp";
ALTER TABLE "pos_cobros_mp" RENAME CONSTRAINT "pos_cobros_qr_pkey" TO "pos_cobros_mp_pkey";
ALTER TABLE "pos_cobros_mp" RENAME CONSTRAINT "pos_cobros_qr_monto" TO "pos_cobros_mp_monto";
ALTER TABLE "pos_cobros_mp" RENAME CONSTRAINT "pos_cobros_qr_business_id_fkey" TO "pos_cobros_mp_business_id_fkey";
ALTER TABLE "pos_cobros_mp" RENAME CONSTRAINT "pos_cobros_qr_venta_id_fkey" TO "pos_cobros_mp_venta_id_fkey";
ALTER INDEX "pos_cobros_qr_business_id_created_at_idx" RENAME TO "pos_cobros_mp_business_id_created_at_idx";
ALTER INDEX "pos_cobros_qr_venta_id_idx" RENAME TO "pos_cobros_mp_venta_id_idx";
ALTER TYPE "PosCobroQrEstado" RENAME TO "PosCobroMpEstado";

ALTER TABLE "pos_cobros_mp"
    ADD COLUMN "medio" "PaymentMethod" NOT NULL DEFAULT 'QR',
    ADD COLUMN "posnet" VARCHAR(80),
    ADD COLUMN "detalle" VARCHAR(60);

ALTER TABLE "pos_config" ADD COLUMN "mp_posnets" JSONB NOT NULL DEFAULT '{}';
