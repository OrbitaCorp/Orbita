-- Punto de venta: qué funciones tiene prendidas cada negocio (la suma de las de sus subrubros, ver
-- src/pos/dominio/subrubros.ts) y cómo ve los productos al vender. Migración aditiva.

ALTER TABLE "pos_config" ADD COLUMN "modulos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "pos_config" ADD COLUMN "vista" VARCHAR(10);

-- Los que ya existían son de kiosco o de almacén: los únicos subrubros hasta ahora.
UPDATE "pos_config" c SET "modulos" = CASE
    WHEN 'almacen' = ANY(b."subrubros") AND 'kiosco' = ANY(b."subrubros") THEN ARRAY['peso', 'fiado', 'promos', 'venc', 'prov', 'gondola']
    WHEN 'almacen' = ANY(b."subrubros") THEN ARRAY['peso', 'fiado', 'venc', 'prov', 'gondola']
    ELSE ARRAY['fiado', 'promos', 'venc']
END
FROM "businesses" b WHERE b."id" = c."business_id";
