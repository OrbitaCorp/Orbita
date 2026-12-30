-- La página de Traslados en inglés y portugués (paquete Avanzado): qué idiomas prendió cada negocio y sus textos ya traducidos.
-- Solo agrega tablas: se puede aplicar antes de desplegar la API.
CREATE TABLE "site_languages" (
    "business_id" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_languages_pkey" PRIMARY KEY ("business_id", "language")
);

CREATE TABLE "site_translations" (
    "business_id" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "translated" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_translations_pkey" PRIMARY KEY ("business_id", "language", "hash")
);

ALTER TABLE "site_languages" ADD CONSTRAINT "site_languages_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "site_translations" ADD CONSTRAINT "site_translations_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS: nadie llega a estas tablas por la API pública de Supabase (la de Órbita entra con su rol de backend).
ALTER TABLE "site_languages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_translations" ENABLE ROW LEVEL SECURITY;
