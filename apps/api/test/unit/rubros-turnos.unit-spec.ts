import { readFileSync } from 'fs';
import { join } from 'path';
import { RUBROS_TURNOS, SIN_CATALOGO, UNIDAD_DE_TURNOS, preguntaDeTamano, primerEspacioDe, rubroTurnos } from '../../src/onboarding/rubros-turnos';
import { RUBROS_TURNOS_COMUNES, clasificacionPorPalabras } from '../../src/marketing/whatsapp-ventas/alta/rubros';
import { grupoDeRubro } from '../../src/subscriptions/planes-turnos';

// El catálogo de rubros de Turnos de la API (src/onboarding/rubros-turnos.ts, lo usa el alta por WhatsApp) es una copia
// del de la web (apps/web/src/modules/turnos/datos/index.ts, RUBROS_TURNOS): la API no puede importar del frontend. Este
// test lee el archivo de la web y falla si se desincronizan, para que un rubro, un servicio o una seña sugerida nueva
// llegue también al alta por WhatsApp.

const WEB = join(__dirname, '../../../web/src/modules/turnos/datos/index.ts');

interface RubroDeLaWeb { key: string; familia: string; label: string; modo: string; sena: number; profesional: string; servicios: { nombre: string; duracion: number; precio: number }[] }

function rubrosDeLaWeb(): RubroDeLaWeb[] {
  const fuente = readFileSync(WEB, 'utf8');
  const desde = fuente.indexOf('export const RUBROS_TURNOS');
  const hasta = fuente.indexOf('\n]', desde);
  expect(desde).toBeGreaterThan(-1);
  const bloque = fuente.slice(desde, hasta);
  return bloque.split(/\{\s*key: '/).slice(1).map((parte) => {
    const campo = (nombre: string) => new RegExp(`${nombre}: '((?:[^'\\\\]|\\\\.)*)'`).exec(parte)?.[1] ?? '';
    return {
      key: parte.slice(0, parte.indexOf("'")),
      familia: campo('familia'),
      label: campo('label'),
      modo: campo('modo'),
      sena: Number(/sena: (\d+)/.exec(parte)?.[1] ?? NaN),
      profesional: campo('profesional'),
      servicios: [...parte.matchAll(/\{\s*nombre: '((?:[^'\\]|\\.)*)', duracion: (\d+), precio: (\d+)\s*\}/g)].map((m) => ({
        nombre: m[1], duracion: Number(m[2]), precio: Number(m[3]),
      })),
    };
  });
}

describe('Rubros de Turnos: la API y la web dicen lo mismo', () => {
  const web = rubrosDeLaWeb();

  it('los mismos rubros, en el mismo orden', () => {
    expect(web.length).toBeGreaterThan(10);
    expect(RUBROS_TURNOS.map((r) => r.key)).toEqual(web.map((r) => r.key));
  });

  it.each(RUBROS_TURNOS.map((r) => [r.key]))('%s: nombre, familia, modo, seña, profesional y servicios', (key) => {
    const api = rubroTurnos(key)!;
    const w = web.find((r) => r.key === key)!;
    expect({ familia: api.familia, label: api.label, modo: api.modo, sena: api.sena, profesional: api.profesional }).toEqual({
      familia: w.familia, label: w.label, modo: w.modo, sena: w.sena, profesional: w.profesional,
    });
    expect(api.servicios).toEqual(w.servicios);
  });

  it('los mismos rubros sin catálogo de productos', () => {
    const fuente = readFileSync(join(__dirname, '../../../web/src/modules/turnos/datos/catalogo.ts'), 'utf8');
    const lista = /const SIN_CATALOGO = \[([^\]]+)\]/.exec(fuente)?.[1] ?? '';
    expect([...lista.matchAll(/'([\w-]+)'/g)].map((m) => m[1])).toEqual([...SIN_CATALOGO]);
    for (const k of SIN_CATALOGO) expect(rubroTurnos(k)).toBeDefined();
  });

  it('cada rubro tiene servicios para sugerir y un grupo de precios', () => {
    for (const r of RUBROS_TURNOS) {
      expect(r.servicios.length).toBeGreaterThan(0);
      expect(['belleza', 'profesionales', 'bienestar']).toContain(grupoDeRubro(r.key));
    }
    // La familia "salud" paga como profesionales; belleza, como belleza.
    for (const r of RUBROS_TURNOS.filter((x) => x.familia === 'salud')) expect(grupoDeRubro(r.key)).toBe('profesionales');
    for (const r of RUBROS_TURNOS.filter((x) => x.familia === 'belleza')) expect(grupoDeRubro(r.key)).toBe('belleza');
  });

  it('los rubros de la lista del WhatsApp existen', () => {
    for (const k of RUBROS_TURNOS_COMUNES) expect(rubroTurnos(k)).toBeDefined();
  });

  it('cuenta barberos, cabinas o consultorios como la web, y pregunta el tamaño igual', () => {
    const planes = readFileSync(join(__dirname, '../../../web/src/modules/turnos/datos/planes.ts'), 'utf8');
    const tabla = (nombre: string) => planes.slice(planes.indexOf(`const ${nombre}`), planes.indexOf('\n}', planes.indexOf(`const ${nombre}`)));
    const unidades = Object.fromEntries([...tabla('UNIDAD').matchAll(/(\w+): \['([^']+)', '([^']+)'\]/g)].map((m) => [m[1], [m[2], m[3]]]));
    expect(UNIDAD_DE_TURNOS).toEqual(unidades);
    const preguntas = Object.fromEntries([...tabla('PREGUNTA_ESPACIOS').matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]));
    for (const r of RUBROS_TURNOS) expect([r.key, preguntaDeTamano(r)]).toEqual([r.key, preguntas[r.key] ?? '¿Cuántos atienden?']);
  });

  it('sin IA, el nombre de cada rubro alcanza para reconocerlo', () => {
    for (const r of RUBROS_TURNOS) {
      const c = clasificacionPorPalabras(r.label);
      expect([r.key, 'turno' in c ? c.turno : c.tipo]).toEqual([r.key, r.key]);
    }
    expect(clasificacionPorPalabras('tengo un consultorio de psicología')).toEqual({ tipo: 'turnos', turno: 'psico' });
    expect(clasificacionPorPalabras('soy médico, tengo consultorio')).toEqual({ tipo: 'turnos', turno: 'consulta' });
  });

  it('el primer espacio se llama como en la web (Consultorio, Equipo o Cabina)', () => {
    expect(primerEspacioDe(rubroTurnos('clinica')!)).toBe('Consultorio 1');
    expect(primerEspacioDe(rubroTurnos('electro')!)).toBe('Equipo 1');
    expect(primerEspacioDe(rubroTurnos('estetica')!)).toBe('Cabina 1');
  });
});
