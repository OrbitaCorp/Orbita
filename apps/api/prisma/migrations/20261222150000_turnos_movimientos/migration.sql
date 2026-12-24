-- Gastos y adelantos de Turnos (Ganancias): la plata que no sale de un turno. Ver ReservaMovimiento en schema.prisma.
CREATE TYPE "ReservaMovimientoTipo" AS ENUM ('GASTO_NEGOCIO', 'GASTO_PROPIO', 'ADELANTO');

CREATE TABLE "reservas_movimientos" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "modulo" "ReservaModulo" NOT NULL,
    "tipo" "ReservaMovimientoTipo" NOT NULL,
    "persona_id" VARCHAR(60),
    "fecha" VARCHAR(10) NOT NULL,
    "concepto" VARCHAR(120) NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "creado_por_member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reservas_movimientos_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "reservas_movimientos_business_id_modulo_fecha_idx" ON "reservas_movimientos"("business_id", "modulo", "fecha");
ALTER TABLE "reservas_movimientos" ADD CONSTRAINT "reservas_movimientos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Como todas las tablas: RLS prendido y sin políticas (solo la API, con su rol, las lee). Ver rls-supabase.unit-spec.
ALTER TABLE "reservas_movimientos" ENABLE ROW LEVEL SECURITY;
