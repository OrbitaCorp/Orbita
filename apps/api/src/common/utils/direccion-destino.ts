// La dirección de cada destino de Traslados (/traslados/cataratas-del-iguazu), que sale del nombre y no está en la base.
// Es una COPIA de apps/web/src/modules/turismo/direcciones.ts (la imagen de la API se arma solo con apps/api): el test
// direcciones.test.ts de la web corre las dos y compara. Si tocás una, tocá la otra.

const LARGO_MAXIMO = 70;

type ConNombre = { id: string; nombre: string };

export function slugDestino(nombre: string): string {
  const s = nombre
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length <= LARGO_MAXIMO) return s;
  const corte = s.slice(0, LARGO_MAXIMO + 1).lastIndexOf('-');
  return s.slice(0, corte > 0 ? corte : LARGO_MAXIMO);
}

/** Id del destino → su dirección. Si dos se llaman igual, uno se queda con el nombre y los demás suman parte de su id. */
export function direccionesDeDestinos(destinos: readonly ConNombre[]): Map<string, string> {
  const usadas = new Set<string>();
  const porId = new Map<string, string>();
  for (const d of [...destinos].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const base = slugDestino(d.nombre);
    const direccion = !base ? d.id : usadas.has(base) ? `${base}-${d.id.slice(0, 8)}` : base;
    usadas.add(direccion);
    porId.set(d.id, direccion);
  }
  return porId;
}
