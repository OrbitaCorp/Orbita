-- Punto de venta: cobrar con los aparatos Clover (src/pos-cobros/clover.procesador.ts).

ALTER TYPE "PosCobroProveedor" ADD VALUE 'CLOVER';

CREATE TABLE "pos_clover" (
    "business_id" TEXT NOT NULL,
    "comercio" VARCHAR(40) NOT NULL,
    "nombre" VARCHAR(120) NOT NULL DEFAULT '',
    "acceso" TEXT NOT NULL,
    "renovacion" TEXT NOT NULL,
    "vence" TIMESTAMP(3) NOT NULL,
    "caida" BOOLEAN NOT NULL DEFAULT false,
    "posnets" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_clover_pkey" PRIMARY KEY ("business_id")
);
ALTER TABLE "pos_clover" ADD CONSTRAINT "pos_clover_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_clover" ENABLE ROW LEVEL SECURITY;

-- Nave dio una sola credencial para todos los negocios: va en las variables del servidor, no acá. La tabla es del mismo
-- lanzamiento, así que se achica antes de que nada la use.
ALTER TABLE "pos_nave" DROP COLUMN "client_id", DROP COLUMN "client_secret", DROP COLUMN "audiencia";
