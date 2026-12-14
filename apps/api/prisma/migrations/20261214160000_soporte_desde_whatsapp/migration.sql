-- Lo que un dueño reporta por WhatsApp (un error o una sugerencia) entra a la bandeja de Soporte.
ALTER TYPE "SupportRequestSource" ADD VALUE IF NOT EXISTS 'WHATSAPP';
