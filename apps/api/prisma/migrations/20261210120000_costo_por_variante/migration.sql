-- Costo por variante (talle, color…): null = usa el costo del producto.
ALTER TABLE "product_variants" ADD COLUMN "cost" DECIMAL(12,2);
