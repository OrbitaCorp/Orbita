-- Alquileres: lo que anotan los modulos de cada subrubro (consumos, entradas, contratos, turnos fijos). Un renglon
-- por cosa, con su forma en `datos` segun `tipo`. Ver AlquilerRegistro en schema.prisma y src/alquileres/README.md.
-- Una tabla nueva: no toca ninguna otra.
CREATE TABLE "alquileres_registros" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "tipo" VARCHAR(20) NOT NULL,
    "estado" VARCHAR(20) NOT NULL,
    "recurso_id" TEXT,
    "reserva_id" TEXT,
    "fecha" VARCHAR(10),
    "clave" VARCHAR(80),
    "datos" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "creado_por_member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alquileres_registros_pkey" PRIMARY KEY ("id")
);

-- Uno solo por reserva o por unidad (la clave la arma la API). Sin clave puede haber varios: para Postgres dos NULL no son iguales.
CREATE UNIQUE INDEX "alquileres_registros_business_id_tipo_clave_key" ON "alquileres_registros"("business_id", "tipo", "clave");
CREATE INDEX "alquileres_registros_business_id_fecha_idx" ON "alquileres_registros"("business_id", "fecha");
CREATE INDEX "alquileres_registros_reserva_id_idx" ON "alquileres_registros"("reserva_id");
CREATE INDEX "alquileres_registros_recurso_id_idx" ON "alquileres_registros"("recurso_id");
CREATE INDEX "alquileres_registros_tipo_estado_updated_at_idx" ON "alquileres_registros"("tipo", "estado", "updated_at");

ALTER TABLE "alquileres_registros" ADD CONSTRAINT "alquileres_registros_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "alquileres_registros" ADD CONSTRAINT "alquileres_registros_recurso_id_fkey" FOREIGN KEY ("recurso_id") REFERENCES "reservas_recursos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "alquileres_registros" ADD CONSTRAINT "alquileres_registros_reserva_id_fkey" FOREIGN KEY ("reserva_id") REFERENCES "reservas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Como todas las tablas: RLS prendido y sin politicas (solo la API, con su rol, las lee). Los permisos de anon y
-- authenticated ya los quita para toda tabla nueva la migracion 20260910110000_rls_tablas_publicas. Ver rls-supabase.unit-spec.
ALTER TABLE "alquileres_registros" ENABLE ROW LEVEL SECURITY;
