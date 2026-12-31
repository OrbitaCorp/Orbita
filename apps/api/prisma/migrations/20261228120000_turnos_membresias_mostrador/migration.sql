-- Turnos (Avanzado): membresías por mes con sus pagos, y lo que se pide desde el QR del mostrador.
-- Solo suma tablas. Ver TurnosMembresia, TurnosMembresiaPago y TurnosPedido en schema.prisma.
CREATE TYPE "TurnosMembresiaEstado" AS ENUM ('ACTIVA', 'PAUSADA', 'CANCELADA');

CREATE TYPE "TurnosPedidoTipo" AS ENUM ('ENTRAR', 'CANJE', 'LLEGADA', 'MEMBRESIA');

CREATE TYPE "TurnosPedidoEstado" AS ENUM ('CODIGO', 'PENDIENTE', 'ACEPTADO', 'RECHAZADO');

CREATE TABLE "turnos_membresias" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "cliente_id" TEXT NOT NULL,
    "plan_id" VARCHAR(60) NOT NULL,
    "plan" JSONB NOT NULL,
    "estado" "TurnosMembresiaEstado" NOT NULL DEFAULT 'ACTIVA',
    "desde" VARCHAR(10),
    "meses" INTEGER NOT NULL DEFAULT 0,
    "hasta" VARCHAR(10),
    "tanda" INTEGER NOT NULL DEFAULT 0,
    "pausada_el" VARCHAR(10),
    "aviso_previo" VARCHAR(10),
    "aviso_vencida" VARCHAR(10),
    "creada_por_member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "turnos_membresias_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "turnos_membresia_pagos" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "membresia_id" TEXT NOT NULL,
    "fecha" VARCHAR(10) NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "medio" VARCHAR(20) NOT NULL,
    "nota" VARCHAR(200),
    "meses" INTEGER NOT NULL,
    "plan_nombre" VARCHAR(60) NOT NULL,
    "desde" VARCHAR(10) NOT NULL,
    "hasta" VARCHAR(10) NOT NULL,
    "antes" JSONB NOT NULL,
    "mp_payment_id" VARCHAR(60),
    "clave" VARCHAR(80) NOT NULL,
    "registrado_por_member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "turnos_membresia_pagos_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "turnos_pedidos" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "tipo" "TurnosPedidoTipo" NOT NULL,
    "estado" "TurnosPedidoEstado" NOT NULL DEFAULT 'PENDIENTE',
    "token" VARCHAR(64) NOT NULL,
    "cliente_id" TEXT,
    "nombre" VARCHAR(120) NOT NULL,
    "telefono" VARCHAR(30),
    "email" VARCHAR(254),
    "datos" JSONB NOT NULL,
    "vence" TIMESTAMP(3) NOT NULL,
    "resuelto_en" TIMESTAMP(3),
    "resuelto_por_member_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "turnos_pedidos_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "turnos_membresias_business_id_cliente_id_idx" ON "turnos_membresias"("business_id", "cliente_id");
CREATE INDEX "turnos_membresias_business_id_estado_hasta_idx" ON "turnos_membresias"("business_id", "estado", "hasta");
CREATE INDEX "turnos_membresia_pagos_membresia_id_created_at_idx" ON "turnos_membresia_pagos"("membresia_id", "created_at");
CREATE INDEX "turnos_membresia_pagos_business_id_fecha_idx" ON "turnos_membresia_pagos"("business_id", "fecha");
CREATE UNIQUE INDEX "turnos_membresia_pagos_business_id_clave_key" ON "turnos_membresia_pagos"("business_id", "clave");
CREATE UNIQUE INDEX "turnos_pedidos_token_key" ON "turnos_pedidos"("token");
CREATE INDEX "turnos_pedidos_business_id_estado_vence_idx" ON "turnos_pedidos"("business_id", "estado", "vence");
CREATE INDEX "turnos_pedidos_vence_idx" ON "turnos_pedidos"("vence");
ALTER TABLE "turnos_membresias" ADD CONSTRAINT "turnos_membresias_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "turnos_membresias" ADD CONSTRAINT "turnos_membresias_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "turnos_membresia_pagos" ADD CONSTRAINT "turnos_membresia_pagos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "turnos_membresia_pagos" ADD CONSTRAINT "turnos_membresia_pagos_membresia_id_fkey" FOREIGN KEY ("membresia_id") REFERENCES "turnos_membresias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "turnos_pedidos" ADD CONSTRAINT "turnos_pedidos_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "turnos_pedidos" ADD CONSTRAINT "turnos_pedidos_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Lo que Prisma no modela.
ALTER TABLE "turnos_membresia_pagos" ADD CONSTRAINT "turnos_membresia_pagos_valores" CHECK ("monto" >= 0 AND "meses" >= 1 AND "hasta" >= "desde");
-- Una membresía viva por persona: una cancelada no molesta.
CREATE UNIQUE INDEX "turnos_membresias_una_por_persona" ON "turnos_membresias"("business_id", "cliente_id") WHERE "estado" <> 'CANCELADA';

-- Como todas las tablas: RLS prendido y sin políticas (solo la API, con su rol, las lee). Ver rls-supabase.unit-spec.
ALTER TABLE "turnos_membresias" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "turnos_membresia_pagos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "turnos_pedidos" ENABLE ROW LEVEL SECURITY;
