-- Cuándo se comprobó el email actual de la cuenta de un cliente (con el código
-- por email o al entrar con Google). Opcional y sin default: las cuentas que ya
-- existen quedan en null, y se completa la próxima vez que se compruebe.
ALTER TABLE "customers" ADD COLUMN "email_proven_at" TIMESTAMP(3);
