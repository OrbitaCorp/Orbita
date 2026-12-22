-- Sitio web de Orbita (super admin -> Sitio web): lo que el equipo edita de
-- orbita.site sin desplegar. Cuatro tablas nuevas, de la plataforma (sin
-- business_id): no tocan ninguna otra. Ver SitioPublicacion, SitioVersion,
-- SitioPlantilla y SitioProgramacion en schema.prisma y src/sitio/README.md.
-- Con RLS, como el resto: solo la API llega a ellas.
CREATE TABLE "sitio_publicacion" (
    "id" TEXT NOT NULL,
    "publicado" JSONB,
    "borrador" JSONB,
    "version" INTEGER NOT NULL DEFAULT 0,
    "publicado_at" TIMESTAMP(3),
    "publicado_por_id" TEXT,
    "publicado_por" VARCHAR(120),
    "borrador_at" TIMESTAMP(3),
    "borrador_por_id" TEXT,
    "borrador_por" VARCHAR(120),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sitio_publicacion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sitio_versiones" (
    "id" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "config" JSONB NOT NULL,
    "nota" VARCHAR(200),
    "autor_id" TEXT,
    "autor" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sitio_versiones_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sitio_plantillas" (
    "id" TEXT NOT NULL,
    "nombre" VARCHAR(60) NOT NULL,
    "descripcion" VARCHAR(200),
    "tematica" JSONB NOT NULL,
    "autor_id" TEXT,
    "autor" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sitio_plantillas_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sitio_programaciones" (
    "id" TEXT NOT NULL,
    "nombre" VARCHAR(60) NOT NULL,
    "tematica" JSONB NOT NULL,
    "desde" TIMESTAMP(3) NOT NULL,
    "hasta" TIMESTAMP(3) NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "autor_id" TEXT,
    "autor" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sitio_programaciones_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "sitio_versiones_numero_key" ON "sitio_versiones"("numero");
CREATE INDEX "sitio_versiones_created_at_idx" ON "sitio_versiones"("created_at");
CREATE INDEX "sitio_programaciones_activa_desde_hasta_idx" ON "sitio_programaciones"("activa", "desde", "hasta");

ALTER TABLE "sitio_publicacion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sitio_versiones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sitio_plantillas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sitio_programaciones" ENABLE ROW LEVEL SECURITY;
