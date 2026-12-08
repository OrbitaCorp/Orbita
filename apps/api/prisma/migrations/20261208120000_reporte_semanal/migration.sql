-- CreateTable
CREATE TABLE "product_views_daily" (
    "business_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "product_views_daily_pkey" PRIMARY KEY ("product_id","day")
);

-- CreateTable
CREATE TABLE "weekly_reports" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "week_start" DATE NOT NULL,
    "token" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weekly_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_views_daily_business_id_day_idx" ON "product_views_daily"("business_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_reports_token_key" ON "weekly_reports"("token");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_reports_business_id_week_start_key" ON "weekly_reports"("business_id", "week_start");

-- AddForeignKey
ALTER TABLE "product_views_daily" ADD CONSTRAINT "product_views_daily_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_views_daily" ADD CONSTRAINT "product_views_daily_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_reports" ADD CONSTRAINT "weekly_reports_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Como el resto de public: cerrada a la API REST de Supabase (ver 20260910110000_rls_tablas_publicas).
-- La API entra con su propio rol; nadie lee esto con la clave pública de Supabase.
ALTER TABLE "product_views_daily" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "weekly_reports" ENABLE ROW LEVEL SECURITY;
