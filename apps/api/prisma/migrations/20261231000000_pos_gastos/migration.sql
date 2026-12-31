-- Punto de venta: los gastos del negocio (alquiler, luz, sueldos), que no son compras de mercadería.

CREATE TABLE "pos_gastos" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "categoria" VARCHAR(40) NOT NULL,
    "detalle" VARCHAR(120),
    "monto" DECIMAL(12,2) NOT NULL,
    "member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_gastos_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "pos_gastos_business_id_fecha_idx" ON "pos_gastos"("business_id", "fecha" DESC);
ALTER TABLE "pos_gastos" ADD CONSTRAINT "pos_gastos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_gastos" ADD CONSTRAINT "pos_gastos_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pos_gastos" ENABLE ROW LEVEL SECURITY;

-- Todos los rubros le compran a alguien: Compras y proveedores pasa a venir prendido en los 13 (src/pos/dominio/subrubros.ts).
UPDATE "pos_config" SET "modulos" = array_append("modulos", 'prov') WHERE NOT ('prov' = ANY("modulos")) AND cardinality("modulos") > 0;
