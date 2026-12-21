-- Qué módulos se pueden crear desde el alta (Superadmin → Wizard). Sin fila, el de fábrica.
CREATE TABLE "alta_modulos" (
    "modulo" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alta_modulos_pkey" PRIMARY KEY ("modulo")
);
