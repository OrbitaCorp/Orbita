-- Punto de venta: cobrar con el posnet de Nave (src/pos-cobros/nave.procesador.ts).

ALTER TYPE "PosCobroProveedor" ADD VALUE 'NAVE';

CREATE TABLE "pos_nave" (
    "business_id" TEXT NOT NULL,
    "client_id" VARCHAR(200) NOT NULL,
    "client_secret" TEXT NOT NULL,
    "audiencia" VARCHAR(200) NOT NULL,
    "puntos" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pos_nave_pkey" PRIMARY KEY ("business_id")
);
ALTER TABLE "pos_nave" ADD CONSTRAINT "pos_nave_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pos_nave" ENABLE ROW LEVEL SECURITY;
