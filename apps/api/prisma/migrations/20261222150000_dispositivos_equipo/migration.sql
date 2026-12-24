-- Los teléfonos del equipo de Órbita con la app (src/notificaciones-app,
-- NotificacionesEquipoService): a donde llegan los avisos de la plataforma.
-- Solo agrega una tabla: no toca datos existentes. Cada fila vale mientras viva
-- la sesión del superadmin con la que se registró (refresh_token_id): se borra
-- con ella, y con la cuenta de la persona si se la da de baja.

-- CreateTable
CREATE TABLE "dispositivos_equipo" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "plataforma" TEXT NOT NULL,
    "version_app" TEXT,
    "platform_admin_id" TEXT NOT NULL,
    "refresh_token_id" TEXT,
    "ticket_id" TEXT,
    "ticket_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dispositivos_equipo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dispositivos_equipo_token_key" ON "dispositivos_equipo"("token");

-- CreateIndex
CREATE INDEX "dispositivos_equipo_platform_admin_id_idx" ON "dispositivos_equipo"("platform_admin_id");

-- CreateIndex
CREATE INDEX "dispositivos_equipo_refresh_token_id_idx" ON "dispositivos_equipo"("refresh_token_id");

-- AddForeignKey
ALTER TABLE "dispositivos_equipo" ADD CONSTRAINT "dispositivos_equipo_platform_admin_id_fkey" FOREIGN KEY ("platform_admin_id") REFERENCES "platform_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispositivos_equipo" ADD CONSTRAINT "dispositivos_equipo_refresh_token_id_fkey" FOREIGN KEY ("refresh_token_id") REFERENCES "refresh_tokens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS: como el resto de las tablas, nadie entra por la API pública de Supabase.
ALTER TABLE "dispositivos_equipo" ENABLE ROW LEVEL SECURITY;
