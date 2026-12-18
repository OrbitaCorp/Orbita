-- Alta por WhatsApp, rubro Turismo / Traslados: números que ya se sabe que son de ese rubro (se cargan en el super
-- panel). Cuando escriben, Orbi les presenta la página de turismo en vez de la tienda.
ALTER TABLE "marketing_whatsapp_bots" ADD COLUMN "numeros_turismo" JSONB NOT NULL DEFAULT '[]';
