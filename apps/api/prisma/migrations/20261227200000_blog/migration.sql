-- El blog del sitio de Traslados. Solo agrega una tabla: se puede aplicar antes de desplegar la API.
CREATE TYPE "BlogPostStatus" AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TABLE "blog_posts" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "product_id" TEXT,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL DEFAULT '',
    "sections" JSONB NOT NULL DEFAULT '[]',
    "image_url" TEXT,
    "status" "BlogPostStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "blog_posts_business_id_slug_key" ON "blog_posts"("business_id", "slug");
CREATE INDEX "blog_posts_business_id_status_published_at_idx" ON "blog_posts"("business_id", "status", "published_at");
CREATE INDEX "blog_posts_product_id_idx" ON "blog_posts"("product_id");

ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RLS: nadie llega a blog_posts por la API pública de Supabase (la de Órbita entra con su rol de backend).
ALTER TABLE "blog_posts" ENABLE ROW LEVEL SECURITY;
