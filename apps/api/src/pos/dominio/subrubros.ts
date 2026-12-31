// Los 13 subrubros del POS y las funciones que trae cada uno. Es la lista de la API: con esto valida el alta y arma la
// configuración de un negocio nuevo. Los nombres, los textos y lo que ya está construido viven en la web
// (apps/web/src/modules/pos/datos/subrubros.ts); un test de allá cuida que las dos listas digan lo mismo.
//
// Sale del relevamiento de diciembre de 2026: pocas funciones, y cada subrubro prende las suyas. No hay un panel por rubro.

export const MODULOS_POS = [
  'peso', 'medida', 'balanza', 'fiado', 'promos', 'docena', 'bulto', 'envases', 'variantes', 'cambios', 'serie', 'mayor', 'suelto',
  'encargos', 'presup', 'venc', 'merma', 'desposte', 'precios', 'prov', 'gondola', 'cajas',
] as const;
export type ModuloPos = (typeof MODULOS_POS)[number];

export const SUBRUBROS_POS = {
  kiosco: ['fiado', 'venc', 'promos', 'prov'],
  almacen: ['peso', 'fiado', 'venc', 'prov', 'gondola'],
  super: ['peso', 'balanza', 'promos', 'cajas', 'venc', 'prov', 'gondola', 'fiado'],
  carniceria: ['peso', 'balanza', 'desposte', 'merma', 'fiado', 'mayor', 'prov'],
  verduleria: ['peso', 'precios', 'merma', 'prov'],
  fiambreria: ['peso', 'balanza', 'venc', 'prov'],
  panaderia: ['peso', 'docena', 'encargos', 'merma', 'prov'],
  bebidas: ['envases', 'bulto', 'prov'],
  ferreteria: ['medida', 'peso', 'presup', 'fiado', 'mayor', 'prov'],
  libreria: ['medida', 'prov'],
  ropa: ['variantes', 'cambios', 'gondola', 'prov'],
  petshop: ['peso', 'suelto', 'venc', 'fiado', 'prov'],
  celulares: ['serie', 'presup', 'prov'],
} as const satisfies Record<string, readonly ModuloPos[]>;
export type SubrubroPos = keyof typeof SUBRUBROS_POS;

export const CLAVES_SUBRUBROS = Object.keys(SUBRUBROS_POS) as SubrubroPos[];
export const esSubrubroPos = (v: unknown): v is SubrubroPos => typeof v === 'string' && Object.hasOwn(SUBRUBROS_POS, v);

/** Las funciones con las que arranca un negocio: la suma de las de sus subrubros, en el orden de la lista. */
export function modulosDe(subrubros: readonly string[]): ModuloPos[] {
  const suma = new Set<ModuloPos>(subrubros.filter(esSubrubroPos).flatMap((s) => [...SUBRUBROS_POS[s]]));
  return MODULOS_POS.filter((m) => suma.has(m));
}
