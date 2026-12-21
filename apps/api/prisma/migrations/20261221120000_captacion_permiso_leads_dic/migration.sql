-- Carga de una sola vez (en lugar de un formulario del super panel que se iba a usar una vez): el permiso de las 993
-- tiendas que se sumaron el 20/12/2026 desde Google Maps. Mateo confirmó el 21/12 que dieron permiso; no dijo cómo.
-- Las que se sumen después NO quedan con permiso.
UPDATE "marketing_leads"
SET "permiso_at" = CURRENT_TIMESTAMP,
    "permiso_por" = 'Mateo Rojas',
    "permiso_como" = 'Mateo confirmó el 21/12/2026 que dieron permiso, sin detallar cómo.',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "fuente" = 'Google Maps auto (Tiendas, dic 2026)' AND "rubro" = 'TIENDA' AND "permiso_at" IS NULL;
