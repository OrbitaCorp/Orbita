-- DataMigration: venustyle y gvstore entran a la campaña "Primeros 30" (pedido
-- de Mateo, 2026-12-02). Ya estaban registradas (con cortesía) cuando se armó la
-- campaña, así que no entraron por el alta. Queda igual que un negocio que entra
-- por el alta, con una diferencia: como todavía no pagaron nada, les quedan los
-- `months` cobros congelados enteros (el alta deja `months - 1` porque el primer
-- mes ya lo cobró). Cuando activen el plan mensual pagan el precio de la campaña
-- de su tier (ver precioCongeladoParaPlan en subscriptions.service.ts).
--
-- Seguro de correr en cualquier base y más de una vez:
--   - La campaña se busca por lo que es (pública y con 30 lugares) y, si eso no
--     alcanza, por el nombre. Si no hay exactamente una, no toca nada.
--   - Solo toca suscripciones que todavía no están en ninguna campaña, y suma a
--     `used_slots` exactamente las que cambió.
-- En una base sin esas tiendas (desarrollo) no hace nada.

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
     AND b."subdomain" IN ('venustyle', 'gvstore')
     AND b."deleted_at" IS NULL
     AND s."campaign_id" IS NULL;
  GET DIAGNOSTICS sumadas = ROW_COUNT;

  UPDATE "price_campaigns"
     SET "used_slots" = "used_slots" + sumadas,
         "updated_at" = CURRENT_TIMESTAMP
   WHERE "id" = campania_id AND sumadas > 0;

  RAISE NOTICE 'Primeros 30: % negocio(s) sumado(s)', sumadas;
END $$;
