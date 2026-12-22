import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DIAS_GRATIS, LINK_CONSULTA, LINK_CREAR, MENSAJE_CONSULTA, MENSAJE_CREAR } from './whatsappOrbita';

// La landing abre WhatsApp con un mensaje ya escrito y la API lo reconoce por sus palabras. Si un lado cambia sin el otro,
// la persona toca «Crear por WhatsApp» y no le crean la tienda.
const alta = readFileSync(path.resolve(process.cwd(), '../api/src/marketing/whatsapp-ventas/alta/alta-whatsapp.service.ts'), 'utf8');
const frases = [...(alta.match(/const PEDIDOS_DE_ALTA = \[([^\]]+)\]/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(m => m[1]);

describe('WhatsApp de Órbita en la landing', () => {
    it('el mensaje de crear arranca el alta, y el de consulta no', () => {
        expect(frases.length).toBeGreaterThan(5);
        expect(frases.some(f => MENSAJE_CREAR.toLowerCase().includes(f))).toBe(true);
        expect(frases.some(f => MENSAJE_CONSULTA.toLowerCase().includes(f))).toBe(false);
    });

    it('promete los mismos días gratis que da la API', () => {
        const produccion = readFileSync(path.resolve(process.cwd(), '../api/deploy/env-vars.yaml'), 'utf8');
        // Las preguntas frecuentes de fábrica viven en lib/sitio/defaults.ts (se editan desde Superadmin → Sitio web).
        const faq = readFileSync(path.resolve(process.cwd(), 'src/lib/sitio/defaults.ts'), 'utf8');
        expect(faq).toContain(`Tenés ${DIAS_GRATIS} días gratis, sin tarjeta`);
        expect(produccion).toContain(`ALTA_WHATSAPP_DIAS_PRUEBA: "${DIAS_GRATIS}"`);
        expect(alta).toContain(`ALTA_WHATSAPP_DIAS_PRUEBA') ?? ${DIAS_GRATIS})`);
    });

    it('los links llevan el número completo y el mensaje', () => {
        for (const l of [LINK_CREAR, LINK_CONSULTA]) expect(l).toMatch(/^https:\/\/wa\.me\/549\d{10}\?text=Hola/);
    });
});
