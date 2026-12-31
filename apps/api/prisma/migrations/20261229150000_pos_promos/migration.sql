-- Punto de venta: promociones por cantidad (2x1, 3x2, segunda unidad con descuento). Migración aditiva.

CREATE TABLE "pos_promos" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "nombre" VARCHAR(60) NOT NULL,
    "lleva" INTEGER NOT NULL,
    "paga" INTEGER NOT NULL,
    "descuento" INTEGER NOT NULL DEFAULT 100,
    "combina" BOOLEAN NOT NULL DEFAULT false,
    "variantes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "categorias" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "desde" DATE,
    "hasta" DATE,
    "dias" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_promos_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "pos_promos_cantidades" CHECK ("paga" >= 1 AND "lleva" > "paga" AND "descuento" BETWEEN 1 AND 100)
);
CREATE INDEX "pos_promos_business_id_idx" ON "pos_promos"("business_id");
ALTER TABLE "pos_promos" ADD CONSTRAINT "pos_promos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_promos" ENABLE ROW LEVEL SECURITY;

-- Qué promociones entraron en cada venta y cuánto descontó cada una.
ALTER TABLE "pos_ventas" ADD COLUMN "promos" JSONB NOT NULL DEFAULT '[]';
