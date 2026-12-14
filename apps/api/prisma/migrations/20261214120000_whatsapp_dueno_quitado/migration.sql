-- El celular del dueño que quitó de «Manejá tu tienda por WhatsApp»: no se vuelve a vincular solo.
ALTER TABLE "business_config" ADD COLUMN "whatsapp_dueno_quitado" TEXT;
