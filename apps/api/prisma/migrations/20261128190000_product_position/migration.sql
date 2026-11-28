ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "position" INTEGER;
CREATE INDEX IF NOT EXISTS "products_business_id_category_id_position_idx" ON "products"("business_id", "category_id", "position");
