-- Punto de venta: vender por kilo y por metro, y leer etiquetas de balanza. Migración aditiva.

-- Cómo se vende un producto del mostrador: 'KG', 'M' o null (por unidad). Con unidad, su stock se guarda en milésimas.
ALTER TABLE "products" ADD COLUMN "unidad_medida" VARCHAR(4);

-- Cuánto se llevó en un renglón por medida. Su quantity es 1 y su unit_price, el importe.
ALTER TABLE "order_items" ADD COLUMN "medida_unidad" VARCHAR(4);
ALTER TABLE "order_items" ADD COLUMN "medida_milesimas" INTEGER;
ALTER TABLE "order_items" ADD COLUMN "medida_precio" DECIMAL(12,2);

-- Cómo vienen las etiquetas de la balanza del negocio.
ALTER TABLE "pos_config" ADD COLUMN "balanza" JSONB NOT NULL DEFAULT '[]';
