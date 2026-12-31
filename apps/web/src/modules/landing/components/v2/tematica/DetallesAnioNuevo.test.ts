import { describe, expect, it } from 'vitest';
import { asomoDelNuevo, cambioDeAnio, partesDeCuenta } from '@/lib/sitio/anioNuevo';
import { normalizarTematica } from '@/lib/sitio/normalizar';
import { conDetallesDeAnioNuevo, TEMATICAS_DE_FABRICA } from '@/lib/sitio/tematicas';

const en = (hora: string) => Date.parse(`${hora}-03:00`);

describe('los detalles de Año Nuevo', () => {
    it('van solo con la temática de Año Nuevo, y sin adorno no van', () => {
        expect(TEMATICAS_DE_FABRICA.filter(t => conDetallesDeAnioNuevo(t.tematica)).map(t => t.id)).toEqual(['anio-nuevo']);
        expect(conDetallesDeAnioNuevo({ base: 'anio-nuevo', adorno: 'ninguno' })).toBe(false);
    });

    it('el año cambia a la medianoche de Argentina, no a la de Greenwich', () => {
        expect(cambioDeAnio(en('2026-12-31T23:59:59'))).toEqual({ de: 2026, a: 2027, falta: 1000 });
        expect(cambioDeAnio(en('2026-12-31T21:30:00')).falta).toBe(2.5 * 3_600_000);
        expect(cambioDeAnio(en('2027-01-01T00:00:00'))).toEqual({ de: 2026, a: 2027, falta: 0 });
    });

    it('todo enero festeja el año que empezó, y en febrero ya cuenta hacia el siguiente', () => {
        expect(cambioDeAnio(en('2027-01-31T23:00:00'))).toMatchObject({ de: 2026, a: 2027, falta: 0 });
        expect(cambioDeAnio(en('2027-02-01T00:00:00'))).toMatchObject({ de: 2027, a: 2028 });
    });

    it('el contador llega a cero recién cuando cambia', () => {
        expect(partesDeCuenta(1)).toEqual({ dias: 0, horas: 0, min: 0, seg: 1 });
        expect(partesDeCuenta(0)).toEqual({ dias: 0, horas: 0, min: 0, seg: 0 });
        expect(partesDeCuenta(((25 * 60 + 2) * 60 + 3) * 1000)).toEqual({ dias: 1, horas: 1, min: 2, seg: 3 });
    });

    it('el número nuevo sube de a poco, nunca tapa al que está, y entra a la medianoche', () => {
        const dias = [30, 6, 4, 2, 1, 0.001].map(d => asomoDelNuevo(d * 86_400_000));
        for (let i = 1; i < dias.length; i++) expect(dias[i]).toBeGreaterThanOrEqual(dias[i - 1]);
        expect(dias[0]).toBeGreaterThan(0);
        expect(Math.max(...dias)).toBeLessThan(0.5);
        expect(asomoDelNuevo(0)).toBe(1);
    });

    it('en las tiendas no sale nada salvo que el equipo lo prenda', () => {
        expect(TEMATICAS_DE_FABRICA.every(t => !t.tematica.tiendas)).toBe(true);
        expect(normalizarTematica({ base: 'anio-nuevo' }).tiendas).toBe(false);
        expect(normalizarTematica({ base: 'anio-nuevo', tiendas: 'sí' }).tiendas).toBe(false);
        expect(normalizarTematica({ base: 'anio-nuevo', tiendas: true }).tiendas).toBe(true);
    });
});
