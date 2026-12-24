-- Puntos y premios de Turnos (Avanzado → Tarjeta de fidelidad): un renglón por cada vez que alguien suma o usa puntos.
-- El saldo sale de sumarlos (dominio/puntos-turnos.ts). Ver ReservaPuntos en schema.prisma.
CREATE TYPE "ReservaPuntosTipo" AS ENUM ('TURNO', 'BIENVENIDA', 'CANJE', 'AJUSTE');

CREATE TABLE "reservas_puntos" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "cliente_id" TEXT NOT NULL,
    "tipo" "ReservaPuntosTipo" NOT NULL,
    "puntos" INTEGER NOT NULL,
    "concepto" VARCHAR(120) NOT NULL,
    "reserva_id" TEXT,
    "vence_en" TIMESTAMP(3),
    "avisado_en" TIMESTAMP(3),
    "clave" VARCHAR(80),
    "creado_por_member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reservas_puntos_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "reservas_puntos_business_id_clave_key" ON "reservas_puntos"("business_id", "clave");
CREATE INDEX "reservas_puntos_business_id_cliente_id_created_at_idx" ON "reservas_puntos"("business_id", "cliente_id", "created_at");
CREATE INDEX "reservas_puntos_vence_en_idx" ON "reservas_puntos"("vence_en");
ALTER TABLE "reservas_puntos" ADD CONSTRAINT "reservas_puntos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reservas_puntos" ADD CONSTRAINT "reservas_puntos_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Como todas las tablas: RLS prendido y sin políticas (solo la API, con su rol, las lee). Ver rls-supabase.unit-spec.
ALTER TABLE "reservas_puntos" ENABLE ROW LEVEL SECURITY;
