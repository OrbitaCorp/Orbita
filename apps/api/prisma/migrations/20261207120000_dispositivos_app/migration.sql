-- Los teléfonos con la app de Órbita que reciben notificaciones de un negocio
-- (src/notificaciones-app). Solo agrega una tabla: no toca datos existentes.
-- Cada fila vale mientras viva la sesión del panel con la que se registró
-- (refresh_token_id): se borra con ella.

-- CreateTable
CREATE TABLE "dispositivos_app" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "plataforma" TEXT NOT NULL,
    "version_app" TEXT,
    "business_id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "refresh_token_id" TEXT,
    "ticket_id" TEXT,
    "ticket_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dispositivos_app_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dispositivos_app_token_key" ON "dispositivos_app"("token");

-- CreateIndex
CREATE INDEX "dispositivos_app_business_id_idx" ON "dispositivos_app"("business_id");

-- CreateIndex
CREATE INDEX "dispositivos_app_refresh_token_id_idx" ON "dispositivos_app"("refresh_token_id");

-- AddForeignKey
ALTER TABLE "dispositivos_app" ADD CONSTRAINT "dispositivos_app_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispositivos_app" ADD CONSTRAINT "dispositivos_app_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispositivos_app" ADD CONSTRAINT "dispositivos_app_refresh_token_id_fkey" FOREIGN KEY ("refresh_token_id") REFERENCES "refresh_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Como todas las tablas: RLS prendido y sin políticas. A la base entra solo la
-- API (con su usuario, que la salta); por la API pública de Supabase no se
-- puede leer ni escribir nada de acá.
ALTER TABLE "dispositivos_app" ENABLE ROW LEVEL SECURITY;
