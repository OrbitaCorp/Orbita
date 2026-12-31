-- Punto de venta: los correos que avisa (src/pos/dominio/avisos.ts) y la baja de alguien del equipo sin perder su nombre en
-- lo que vendió. Solo agrega columnas.

-- Los que el dueño apagó para todos.
ALTER TABLE "pos_config" ADD COLUMN "avisos_apagados" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "members"
    -- Los que cada persona apagó para sí.
    ADD COLUMN "pos_avisos_apagados" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    -- Cuándo dejó el equipo. Con fecha no entra más y no aparece en ninguna lista: queda su nombre.
    ADD COLUMN "baja_en" TIMESTAMP(3);
