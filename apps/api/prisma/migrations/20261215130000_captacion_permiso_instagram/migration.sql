-- Carga de una sola vez (en lugar de un formulario del super panel que se iba a usar una vez): el permiso de las
-- tiendas de la lista que tienen Instagram y no tienen celular, para la cola de captación por Instagram. Es la misma
-- confirmación que se cargó para las que tienen celular (20261215010000). Las que se sumen después NO quedan con permiso.
UPDATE "marketing_leads"
SET "permiso_at" = CURRENT_TIMESTAMP,
    "permiso_por" = 'Mateo Rojas',
    "permiso_como" = 'Aceptaron recibir mensajes en una promoción paga en Instagram que hice por fuera del sistema.',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "rubro" = 'TIENDA' AND "instagram" IS NOT NULL AND "telefono" IS NULL AND "permiso_at" IS NULL;
