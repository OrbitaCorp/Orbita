-- Las notificaciones de la app del equipo de Órbita (src/notificaciones-app,
-- NotificacionesEquipoService). Solo agrega cuatro tablas: no toca ninguna que
-- exista ni datos cargados.
--
-- avisos_equipo_apagados: lo que cada persona apagó (un tipo de aviso, o los
-- montos y mensajes a la vista). Sin fila, está prendido.
--
-- avisos_equipo_recibidos: los avisos que le salieron a cada persona, para
-- encontrar uno borrado sin querer. A los 30 días se borran.
--
-- avisos_equipo_enviados: cuándo salió el último aviso de cada asunto que no se
-- repite y cuántas novedades junta. La clave única hace que, con dos pedidos a
-- la vez, salga uno solo.
--
-- avisos_equipo_estado: lo que los chequeos automáticos se acuerdan de una
-- corrida a la otra (la última calidad del número, desde cuándo no responde la web).
--
-- Las dos primeras se borran con la cuenta de la persona.

-- CreateTable
CREATE TABLE "avisos_equipo_apagados" (
    "platform_admin_id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avisos_equipo_apagados_pkey" PRIMARY KEY ("platform_admin_id","tipo")
);

-- CreateTable
CREATE TABLE "avisos_equipo_recibidos" (
    "id" TEXT NOT NULL,
    "platform_admin_id" TEXT NOT NULL,
    "evento" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "cuerpo" TEXT NOT NULL,
    "ir" TEXT NOT NULL,
    "asunto" TEXT,
    "enviado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "avisos_equipo_recibidos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avisos_equipo_enviados" (
    "asunto" TEXT NOT NULL,
    "enviado_en" TIMESTAMP(3) NOT NULL,
    "veces" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "avisos_equipo_enviados_pkey" PRIMARY KEY ("asunto")
);

-- CreateTable
CREATE TABLE "avisos_equipo_estado" (
    "clave" TEXT NOT NULL,
    "valor" JSONB NOT NULL,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "avisos_equipo_estado_pkey" PRIMARY KEY ("clave")
);

-- CreateIndex
CREATE INDEX "avisos_equipo_recibidos_platform_admin_id_enviado_en_idx" ON "avisos_equipo_recibidos"("platform_admin_id", "enviado_en");

-- AddForeignKey
ALTER TABLE "avisos_equipo_apagados" ADD CONSTRAINT "avisos_equipo_apagados_platform_admin_id_fkey" FOREIGN KEY ("platform_admin_id") REFERENCES "platform_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avisos_equipo_recibidos" ADD CONSTRAINT "avisos_equipo_recibidos_platform_admin_id_fkey" FOREIGN KEY ("platform_admin_id") REFERENCES "platform_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS: como el resto de las tablas, nadie entra por la API pública de Supabase.
ALTER TABLE "avisos_equipo_apagados" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "avisos_equipo_recibidos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "avisos_equipo_enviados" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "avisos_equipo_estado" ENABLE ROW LEVEL SECURITY;
