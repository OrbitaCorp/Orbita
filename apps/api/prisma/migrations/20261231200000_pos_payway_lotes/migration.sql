-- Punto de venta: el cierre de lote de las terminales de Payway (sin cerrarlo no acreditan los pagos) y las cuotas de cada cobro,
-- que Payway pide siempre. Ver src/pos-cobros/payway.lotes.ts.

ALTER TABLE "pos_cobros" ADD COLUMN "cuotas" SMALLINT;

CREATE TYPE "PosPaywayLoteEstado" AS ENUM ('PENDIENTE', 'CERRADO', 'FALLO');
CREATE TABLE "pos_payway_lotes" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "terminal" VARCHAR(80) NOT NULL,
    "estado" "PosPaywayLoteEstado" NOT NULL DEFAULT 'PENDIENTE',
    "cierre_id" VARCHAR(64),
    "detalle" VARCHAR(60),
    "cerrado_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_payway_lotes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "pos_payway_lotes_business_id_terminal_created_at_idx" ON "pos_payway_lotes"("business_id", "terminal", "created_at" DESC);
-- Uno por vez en cada terminal: la caja y la tarea automática pueden pedirlo juntas.
CREATE UNIQUE INDEX "pos_payway_lotes_uno_por_vez" ON "pos_payway_lotes"("business_id", "terminal") WHERE "estado" = 'PENDIENTE';
ALTER TABLE "pos_payway_lotes" ADD CONSTRAINT "pos_payway_lotes_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_payway_lotes" ENABLE ROW LEVEL SECURITY;
