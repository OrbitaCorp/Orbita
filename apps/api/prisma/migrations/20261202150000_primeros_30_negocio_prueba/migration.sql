-- DataMigration TEMPORAL: la tienda de pruebas `negocio` entra a la campaña
-- "Primeros 30" para que Mateo vea cómo se muestra (pedido del 2026-12-02). Se
-- saca con otra migración cuando termine de mirar, que vuelve su suscripción a
-- como estaba (sin campaña) y devuelve el lugar.
--
-- Misma lógica que 20261202120000_primeros_30_venustyle_gvstore: la campaña se
-- busca por lo que es (pública, 30 lugares) o por el nombre; si no hay
-- exactamente una no toca nada, y solo suma si `negocio` no estaba en ninguna
-- campaña.

DO $$
DECLARE
  campania_id TEXT;
  cantidad    INTEGER;
  sumadas     INTEGER;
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
     SET "campaign_id"         = c."id",
         "frozen_amount"       = CASE WHEN s."plan" IN ('mensualAvanzado', 'semestralAvanzado', 'anualAvanzado')
                                      THEN c."price_advanced" ELSE c."price_base" END,
         "frozen_charges_left" = c."months",
         "updated_at"          = CURRENT_TIMESTAMP
    FROM "businesses" b, "price_campaigns" c
   WHERE s."business_id" = b."id"
     AND c."id" = campania_id
     AND b."subdomain" IN ('negocio')
     AND b."deleted_at" IS NULL
     AND s."campaign_id" IS NULL;
  GET DIAGNOSTICS sumadas = ROW_COUNT;

  UPDATE "price_campaigns"
     SET "used_slots" = "used_slots" + sumadas,
         "updated_at" = CURRENT_TIMESTAMP
   WHERE "id" = campania_id AND sumadas > 0;

  RAISE NOTICE 'Primeros 30: % negocio(s) sumado(s)', sumadas;
END $$;
