-- DataMigration: deshace 20261202150000_primeros_30_negocio_prueba. La tienda
-- de pruebas `negocio` sale de la campaña "Primeros 30" (Mateo terminó de mirar,
-- 2026-12-02): su suscripción vuelve a no tener campaña ni precio congelado, y
-- la campaña recupera el lugar.
--
-- La campaña se busca igual que al sumarla. Solo toca `negocio` si sigue en ESA
-- campaña; si no hay exactamente una campaña que coincida, o la tienda ya no
-- está, no hace nada. El lugar nunca baja de 0.

DO $$
DECLARE
  campania_id TEXT;
  cantidad    INTEGER;
  sacadas     INTEGER;
BEGIN
  SELECT count(*) INTO cantidad FROM "price_campaigns" WHERE "code" IS NULL AND "max_slots" = 30;
  IF cantidad = 1 THEN
    SELECT "id" INTO campania_id FROM "price_campaigns" WHERE "code" IS NULL AND "max_slots" = 30;
  ELSE
    SELECT count(*) INTO cantidad FROM "price_campaigns" WHERE lower("name") LIKE 'primeros 30%';
    IF cantidad = 1 THEN
      SELECT "id" INTO campania_id FROM "price_campaigns" WHERE lower("name") LIKE 'primeros 30%';
    END IF;
  END IF;

  IF campania_id IS NULL THEN
    RAISE NOTICE 'Primeros 30: no hay una sola campaña que coincida, no se toca nada';
    RETURN;
  END IF;

  UPDATE "subscriptions" s
     SET "campaign_id"         = NULL,
         "frozen_amount"       = NULL,
         "frozen_charges_left" = 0,
         "updated_at"          = CURRENT_TIMESTAMP
    FROM "businesses" b
   WHERE s."business_id" = b."id"
     AND b."subdomain" = 'negocio'
     AND s."campaign_id" = campania_id;
  GET DIAGNOSTICS sacadas = ROW_COUNT;

  UPDATE "price_campaigns"
     SET "used_slots" = GREATEST("used_slots" - sacadas, 0),
         "updated_at" = CURRENT_TIMESTAMP
   WHERE "id" = campania_id AND sacadas > 0;

  RAISE NOTICE 'Primeros 30: % negocio(s) sacado(s)', sacadas;
END $$;
