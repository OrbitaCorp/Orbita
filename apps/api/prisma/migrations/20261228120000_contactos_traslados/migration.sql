-- Contactos desde el sitio de Traslados y el código de conversión de Google Ads de cada negocio.
-- Solo agrega tablas: se puede aplicar antes de desplegar la API.
CREATE TABLE "contact_taps_daily" (
    "business_id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "channel" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "from_ads" BOOLEAN NOT NULL,
    "taps" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "contact_taps_daily_pkey" PRIMARY KEY ("business_id", "day", "channel", "place", "from_ads")
);

CREATE TABLE "google_ads_tags" (
    "business_id" TEXT NOT NULL,
    "conversion_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "google_ads_tags_pkey" PRIMARY KEY ("business_id")
);

ALTER TABLE "contact_taps_daily" ADD CONSTRAINT "contact_taps_daily_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "google_ads_tags" ADD CONSTRAINT "google_ads_tags_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS: nadie llega a estas tablas por la API pública de Supabase (la de Órbita entra con su rol de backend).
ALTER TABLE "contact_taps_daily" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "google_ads_tags" ENABLE ROW LEVEL SECURITY;
