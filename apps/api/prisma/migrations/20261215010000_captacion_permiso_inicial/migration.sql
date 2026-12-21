-- Carga de una sola vez (en lugar de un formulario del super panel que se iba a usar una vez): el permiso de las
-- tiendas que ya estaban en la lista y la captación prendida con 10 por tanda.
-- Las tiendas que se sumen después NO quedan con permiso.
UPDATE "marketing_leads"
SET "permiso_at" = CURRENT_TIMESTAMP,
    "permiso_por" = 'Mateo Rojas',
    "permiso_como" = 'Aceptaron recibir mensajes en una promoción paga en Instagram que hice por fuera del sistema.',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "rubro" = 'TIENDA' AND "telefono" IS NOT NULL AND "permiso_at" IS NULL;

UPDATE "marketing_whatsapp_bots"
SET "captacion_activa" = true,
    "captacion_por_dia" = 10,
    "captacion_pausa" = NULL,
    "captacion_desde" = CURRENT_TIMESTAMP,
    "updated_at" = CURRENT_TIMESTAMP
WHERE "activo" = true AND "numero" IS NOT NULL;
