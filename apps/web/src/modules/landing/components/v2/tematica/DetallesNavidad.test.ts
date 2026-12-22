import { describe, expect, it } from 'vitest';
import { conDetallesDeNavidad, TEMATICAS_DE_FABRICA } from '@/lib/sitio/tematicas';
import { letraParaGorro } from './DetallesNavidad';

describe('los detalles de Navidad', () => {
    it('van solo con la temática de Navidad', () => {
        expect(TEMATICAS_DE_FABRICA.filter(t => conDetallesDeNavidad(t.tematica)).map(t => t.id)).toEqual(['navidad']);
    });

    it('sin adorno no van: el equipo los saca desde el editor', () => {
        expect(conDetallesDeNavidad({ base: 'navidad', adorno: 'ninguno' })).toBe(false);
    });

    it('el gorro va en la última letra redonda, y nunca sobre una con tilde', () => {
        expect(letraParaGorro('Tu negocio,')).toBe(9);
        expect(letraParaGorro('en órbita.')).toBe(8);
        expect(letraParaGorro('café')).toBe(1);
        expect(letraParaGorro('')).toBe(-1);
        expect(letraParaGorro('¡Sí!')).toBe(-1);
    });
});
