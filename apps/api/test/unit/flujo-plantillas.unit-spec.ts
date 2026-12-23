import { flujosDePlantillas } from '../../src/marketing/captacion/flujo';
import { MUESTRAS, MUESTRA_SEGUNDO, VARIANTES } from '../../src/marketing/captacion/mensajes';

const armar = (estados: Record<string, string> = {}, enviadas: Record<string, number> = {}) => flujosDePlantillas({ estados, enviadas, fecha: '2026-12-26' });
const usos = (f: ReturnType<typeof armar>, id: string, nodo: string) => f.find((x) => x.id === id)!.nodos.find((n) => n.id === nodo)!.plantillas!.map((p) => p.uso);

describe('El diagrama de plantillas', () => {
  it('cada botón lleva a un solo lugar, y cada hilo une cosas que existen', () => {
    for (const f of armar()) {
      const nodos = new Map(f.nodos.map((n) => [n.id, n]));
      expect(nodos.size).toBe(f.nodos.length);
      for (const h of f.hilos) {
        const [de, a] = [nodos.get(h.de), nodos.get(h.a)];
        if (!de || !a) throw new Error(`${f.id}: ${h.de} → ${h.a}`);
        if (h.opcion) expect(de.opciones).toContain(h.opcion);
        else expect(h.cuando).toBeTruthy();
        // El toque va a la columna de al lado; el silencio, al de abajo: así los hilos no cruzan por detrás de otra tarjeta.
        if (de.columna === a.columna) {
          const columna = f.nodos.filter((n) => n.columna === de.columna);
          expect(columna.indexOf(a)).toBe(columna.indexOf(de) + 1);
        } else expect(a.columna).toBe(de.columna + 1);
      }
      for (const n of f.nodos) {
        for (const o of n.opciones) expect(f.hilos.filter((h) => h.de === n.id && h.opcion === o)).toHaveLength(1);
        if (n.columna > 0) expect(f.hilos.some((h) => h.a === n.id)).toBe(true);
        for (const p of n.plantillas ?? []) expect(p.texto).not.toMatch(/\{\{|undefined/);
      }
    }
  });

  it('están todas, una sola vez', () => {
    const nombres = armar().flatMap((f) => f.nodos.flatMap((n) => (n.plantillas ?? []).map((p) => p.nombre)));
    expect(new Set(nombres).size).toBe(nombres.length);
    expect(nombres).toHaveLength(34);
  });

  it('dice cuáles salen: las de antes, hasta que Meta aprueba una de la muestra', () => {
    const viejas = Object.fromEntries(VARIANTES.map((v) => [v.nombre, 'APPROVED']));
    const antes = armar({ ...viejas, [MUESTRAS[0].nombre]: 'PENDING' });
    expect(usos(antes, 'muestra', 'primero')).toEqual(['revision', 'sin-pedir']);
    expect(usos(antes, 'captacion', 'primero')).toEqual(['sin-pedir', 'sale', 'sale', 'sale', 'sale', 'sale']);
    const despues = armar({ ...viejas, [MUESTRAS[0].nombre]: 'APPROVED', [MUESTRA_SEGUNDO.nombre]: 'REJECTED' });
    expect(usos(despues, 'muestra', 'primero')).toEqual(['sale', 'sin-pedir']);
    expect(usos(despues, 'muestra', 'segundo')).toEqual(['rechazada']);
    expect(new Set(usos(despues, 'captacion', 'primero'))).toEqual(new Set(['retirada']));
    expect(usos(despues, 'captacion', 'segundo')).toEqual(['sin-pedir']);
  });
});
