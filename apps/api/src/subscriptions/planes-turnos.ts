// Los planes de Turnos (14/12): tres tamaños de negocio, el mismo nombre en
// todos los rubros, y el precio según el tipo de negocio.
//
//   - Independiente: una agenda (vos solo/a).
//   - Equipo: hasta 5 agendas, con cuentas para el equipo y sus comisiones.
//   - Centro: hasta 15 agendas, con el Avanzado incluido.
//
// El plan es el TAMAÑO. Aparte, y en cualquier tamaño, se puede sumar el
// Avanzado: Orbi contestando el WhatsApp, "te toca volver", tarjeta de
// fidelidad y catálogo. Quien atiende solo puede querer todo, así que no
// depende de tener un plan más grande. Sale lo mismo en todos los rubros, pero
// menos en Independiente que en Equipo (claves `turnos.avanzado.independiente` y
// `turnos.avanzado`), y en Centro no se cobra aparte.
//
// El precio cambia por GRUPO de rubros, no por rubro: belleza, profesionales
// (consultorios: lo que en el alta es la familia "Salud") y bienestar y clases.
// Son nueve números, que el superadmin edita en una grilla (grupo × plan) y se
// guardan en la misma tabla que los de Tienda (plan_prices), con la clave
// `turnos.<grupo>.<plan>`: la última fila de cada clave es la vigente.
//
// El modelo completo (por qué estos tres, qué incluye cada uno y qué
// recomienda el alta en cada rubro) está en el documento de modelos de
// negocio, fuera del repo. La versión del frontend de este catálogo, con los
// textos que lee el dueño, es apps/web/src/modules/turnos/datos/planes.ts.

export const GRUPOS_TURNOS = ['belleza', 'profesionales', 'bienestar'] as const;
export type GrupoTurnos = (typeof GRUPOS_TURNOS)[number];

export const PLANES_TURNOS = ['independiente', 'equipo', 'centro'] as const;
export type PlanTurnos = (typeof PLANES_TURNOS)[number];

export function esPlanTurnos(v: unknown): v is PlanTurnos {
  return typeof v === 'string' && (PLANES_TURNOS as readonly string[]).includes(v);
}

export const NOMBRE_PLAN_TURNOS: Record<PlanTurnos, string> = { independiente: 'Independiente', equipo: 'Equipo', centro: 'Centro' };

/** Cuántas agendas (profesionales o espacios) entran en cada plan. */
export const AGENDAS_POR_PLAN: Record<PlanTurnos, number> = { independiente: 1, equipo: 5, centro: 15 };

/** Los nueve precios de los planes y lo que se suma por el Avanzado, en cualquier rubro: en Equipo (`avanzado`) y en Independiente. */
export type PreciosTurnos = Record<GrupoTurnos, Record<PlanTurnos, number>> & { avanzado: number; avanzadoIndependiente: number };

/** Por mes, precio final. Los profesionales pagan algo más: su turno vale más y cada ausencia les cuesta más. */
export const PRECIOS_TURNOS_POR_DEFECTO: PreciosTurnos = {
  belleza: { independiente: 12900, equipo: 24900, centro: 39900 },
  profesionales: { independiente: 15900, equipo: 29900, centro: 49900 },
  bienestar: { independiente: 12900, equipo: 24900, centro: 39900 },
  avanzado: 7000,
  avanzadoIndependiente: 5000,
};

// Qué grupo le toca a cada rubro de Turnos (las claves de RUBROS_TURNOS en el
// frontend). Lo que no está acá es belleza: es la familia más grande y la que
// suma rubros nuevos más seguido.
const PROFESIONALES = new Set([
  'consulta', 'centro-medico', 'clinica', 'odonto', 'medicina-estetica', 'kinesio', 'psico', 'nutricion', 'podologia', 'fono', 'medicina-alternativa',
]);
const BIENESTAR = new Set(['electro', 'clases']);

export function grupoDeRubro(rubro: string | null | undefined): GrupoTurnos {
  if (rubro && PROFESIONALES.has(rubro)) return 'profesionales';
  if (rubro && BIENESTAR.has(rubro)) return 'bienestar';
  return 'belleza';
}

/** Las claves de plan_prices del Avanzado de Turnos: la de Equipo y la de Independiente. */
export const CLAVE_AVANZADO_TURNOS = 'turnos.avanzado';
export const CLAVE_AVANZADO_INDEPENDIENTE = 'turnos.avanzado.independiente';

export const claveTurnos = (grupo: GrupoTurnos, plan: PlanTurnos) => `turnos.${grupo}.${plan}`;

/** La clave de plan_prices leída de vuelta, o null si no es de Turnos. */
export function leerClaveTurnos(clave: string): { grupo: GrupoTurnos; plan: PlanTurnos } | null {
  const [mod, grupo, plan] = clave.split('.');
  if (mod !== 'turnos') return null;
  if (!(GRUPOS_TURNOS as readonly string[]).includes(grupo) || !(PLANES_TURNOS as readonly string[]).includes(plan)) return null;
  return { grupo: grupo as GrupoTurnos, plan: plan as PlanTurnos };
}

export function copiarPrecios(p: PreciosTurnos): PreciosTurnos {
  return { belleza: { ...p.belleza }, profesionales: { ...p.profesionales }, bienestar: { ...p.bienestar }, avanzado: p.avanzado, avanzadoIndependiente: p.avanzadoIndependiente };
}

/** El Avanzado viene con Centro, sin pagarlo aparte. */
export const avanzadoIncluido = (plan: PlanTurnos) => plan === 'centro';

/** Lo que suma el Avanzado en cada plan. En Centro no se cobra (montoDeTurnos): ahí va el de Equipo, solo como referencia. */
export const preciosDelAvanzado = (p: Pick<PreciosTurnos, 'avanzado' | 'avanzadoIndependiente'>): Record<PlanTurnos, number> =>
  ({ independiente: p.avanzadoIndependiente, equipo: p.avanzado, centro: p.avanzado });

/** Lo que paga por mes: el plan y, si lo contrató y no viene incluido, el Avanzado de ese plan. */
export function montoDeTurnos(precios: Record<PlanTurnos, number>, preciosAvanzado: Record<PlanTurnos, number>, plan: PlanTurnos, avanzado: boolean): number {
  return precios[plan] + (avanzado && !avanzadoIncluido(plan) ? preciosAvanzado[plan] : 0);
}

/**
 * Lo que está mal en una grilla de precios, o null si se puede guardar. Cada
 * plan más caro que el anterior (un Equipo que sale igual que Independiente no
 * lo entiende nadie) y ninguno por debajo de lo que cobra Mercado Pago. Equipo
 * con el Avanzado tiene que salir menos que Centro, que ya lo trae: si no,
 * Centro costaría menos que lo mismo en chico.
 */
export function errorDePreciosTurnos(p: PreciosTurnos, minimo: number): string | null {
  const NOMBRE_GRUPO: Record<GrupoTurnos, string> = { belleza: 'Belleza', profesionales: 'Profesionales', bienestar: 'Bienestar y clases' };
  for (const g of GRUPOS_TURNOS) {
    for (const plan of PLANES_TURNOS) {
      const v = p[g][plan];
      if (!Number.isFinite(v) || v < minimo) return `${NOMBRE_GRUPO[g]}: ningún plan puede costar menos de $${minimo} (Mercado Pago no cobra menos que eso).`;
    }
    if (p[g].equipo <= p[g].independiente) return `${NOMBRE_GRUPO[g]}: Equipo tiene que costar más que Independiente.`;
    if (p[g].centro <= p[g].equipo) return `${NOMBRE_GRUPO[g]}: Centro tiene que costar más que Equipo.`;
  }
  if ([p.avanzado, p.avanzadoIndependiente].some((v) => !Number.isFinite(v) || v <= 0)) return 'El Avanzado tiene que tener un precio mayor a cero.';
  for (const g of GRUPOS_TURNOS) {
    if (p[g].equipo + p.avanzado >= p[g].centro) return `${NOMBRE_GRUPO[g]}: Equipo con Avanzado tiene que costar menos que Centro, que ya lo incluye.`;
  }
  return null;
}
