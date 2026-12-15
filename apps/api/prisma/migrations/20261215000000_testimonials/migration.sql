-- CreateEnum
CREATE TYPE "TestimonialStatus" AS ENUM ('PENDING', 'APPROVED', 'HIDDEN');

-- CreateTable
CREATE TABLE "testimonials" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "author_name" TEXT NOT NULL,
    "author_origin" TEXT,
    "service_name" TEXT,
    "rating" INTEGER NOT NULL DEFAULT 5,
    "text" TEXT NOT NULL,
    "status" "TestimonialStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "testimonials_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "testimonials_business_id_status_created_at_idx" ON "testimonials"("business_id", "status", "created_at");

-- AddForeignKey
ALTER TABLE "testimonials" ADD CONSTRAINT "testimonials_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS: nadie llega a testimonials por la API pública de Supabase.
-- La API de Órbita accede con su rol de backend (que saltea RLS).
ALTER TABLE "testimonials" ENABLE ROW LEVEL SECURITY;
