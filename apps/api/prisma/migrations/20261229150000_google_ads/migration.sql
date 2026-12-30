-- Google Ads desde el panel de Traslados (paquete Avanzado): la cuenta que conectó cada negocio y los anuncios que creó desde Órbita.
-- Solo agrega tablas: se puede aplicar antes de desplegar la API.
CREATE TABLE "google_ads_connections" (
    "business_id" TEXT NOT NULL,
    "refresh_token" TEXT NOT NULL,
    "customer_id" TEXT,
    "customer_name" TEXT,
    "currency" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "google_ads_connections_pkey" PRIMARY KEY ("business_id")
);

CREATE TABLE "google_ads_campaigns" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "budget_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "google_ads_campaigns_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "google_ads_campaigns_business_id_customer_id_idx" ON "google_ads_campaigns"("business_id", "customer_id");

ALTER TABLE "google_ads_connections" ADD CONSTRAINT "google_ads_connections_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "google_ads_campaigns" ADD CONSTRAINT "google_ads_campaigns_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS: nadie llega a estas tablas por la API pública de Supabase (la de Órbita entra con su rol de backend).
ALTER TABLE "google_ads_connections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "google_ads_campaigns" ENABLE ROW LEVEL SECURITY;
