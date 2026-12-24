-- Facturar turnos con ARCA. Un comprobante es de un pedido (Tienda) o de una reserva (Turnos), nunca de los dos.
ALTER TABLE "arca_comprobantes" ALTER COLUMN "order_id" DROP NOT NULL;
ALTER TABLE "arca_comprobantes" ADD COLUMN "reserva_id" TEXT;
-- Cuándo se prestó el servicio ("AAAA-MM-DD"): ARCA lo pide aparte de la fecha de la factura.
ALTER TABLE "arca_comprobantes" ADD COLUMN "fecha_servicio" TEXT;

ALTER TABLE "arca_comprobantes" ADD CONSTRAINT "arca_comprobantes_reserva_id_fkey"
  FOREIGN KEY ("reserva_id") REFERENCES "reservas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "arca_comprobantes" ADD CONSTRAINT "arca_comprobantes_un_origen"
  CHECK (("order_id" IS NULL) <> ("reserva_id" IS NULL));
CREATE INDEX "arca_comprobantes_reserva_id_idx" ON "arca_comprobantes"("reserva_id");

-- Igual que con los pedidos: un turno no puede tener dos facturas vivas. Prisma no expresa índices parciales.
CREATE UNIQUE INDEX "arca_comprobantes_una_factura_por_reserva" ON "arca_comprobantes"("reserva_id", "entorno")
  WHERE "asociado_id" IS NULL AND "anulada" = false AND "estado" <> 'RECHAZADA';

-- El IVA de los servicios de un responsable inscripto: '21', '10.5' o 'EXENTO'. El monotributo no lo discrimina.
ALTER TABLE "arca_config" ADD COLUMN "iva_servicios" VARCHAR(8) NOT NULL DEFAULT '21';
