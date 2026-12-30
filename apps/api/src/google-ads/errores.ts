/** Un error de Google Ads: `codigos` son los de su API («CUSTOMER_NOT_ENABLED») y `textos`, lo que rechazó. */
export class ErrorDeGoogleAds extends Error {
  constructor(readonly status: number, readonly codigos: string[], readonly textos: string[], detalle: string) {
    super(`Google Ads ${status} ${codigos.join(', ')}: ${detalle}`.slice(0, 600));
  }
  tiene(...codigos: string[]) { return codigos.some((c) => this.codigos.includes(c)); }
  /** No se sabe si lo hizo o no. */
  get dudoso() { return this.status === 0 || this.status >= 500; }
}

interface FallaDeGoogle { errors?: { errorCode?: Record<string, string>; message?: string; trigger?: { stringValue?: string } }[] }

/** Lee la respuesta de error de la API. searchStream la manda adentro de una lista. */
export function leerError(status: number, cuerpo: unknown): ErrorDeGoogleAds {
  const error = ((Array.isArray(cuerpo) ? cuerpo[0] : cuerpo) as { error?: { status?: string; message?: string; details?: FallaDeGoogle[] } } | null)?.error;
  const errores = (error?.details ?? []).flatMap((d) => d.errors ?? []);
  return new ErrorDeGoogleAds(
    status,
    [...errores.flatMap((e) => Object.values(e.errorCode ?? {})), ...(error?.status ? [error.status] : [])],
    [...new Set(errores.map((e) => e.trigger?.stringValue).filter((t): t is string => !!t))],
    errores.map((e) => e.message).filter(Boolean).join(' ') || error?.message || 'sin detalle',
  );
}

export const PIDE_RECONECTAR = ['OAUTH_TOKEN_REVOKED', 'OAUTH_TOKEN_INVALID', 'invalid_grant'];

/** Para mostrarle al dueño. */
export function explicarError(e: ErrorDeGoogleAds): string {
  if (e.tiene(...PIDE_RECONECTAR)) return 'Google cortó el permiso de Órbita sobre tu cuenta. Volvé a conectarla.';
  if (e.tiene('USER_PERMISSION_DENIED', 'CUSTOMER_NOT_FOUND')) return 'Esa cuenta de Google Ads ya no te deja manejar anuncios. Revisá en Google que sigas teniendo acceso.';
  if (e.tiene('CUSTOMER_NOT_ENABLED')) return 'Tu cuenta de Google Ads no está activa. Entrá a Google Ads, terminá de configurarla y probá de nuevo.';
  if (e.tiene('BUDGET_BELOW_PER_DAY_MINIMUM', 'MONEY_AMOUNT_LESS_THAN_CURRENCY_MINIMUM_CPC')) return 'Ese presupuesto por día es menos de lo que acepta Google. Poné un poco más.';
  if (e.tiene('NON_MULTIPLE_OF_MINIMUM_CURRENCY_UNIT')) return 'Poné un presupuesto sin centavos.';
  if (e.tiene('POLICY_ERROR', 'POLICY_FINDING')) return `Google no acepta ${e.textos.length > 0 ? `este texto: «${e.textos.join('», «')}»` : 'uno de los textos'}. Cambialo y probá de nuevo.`;
  if (e.tiene('CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION')) return 'Google todavía no habilitó a Órbita para manejar anuncios reales. Te avisamos cuando esté.';
  if (e.tiene('RESOURCE_EXHAUSTED', 'RESOURCE_TEMPORARILY_EXHAUSTED')) return 'Google no recibe más pedidos por ahora. Probá más tarde.';
  if (e.dudoso) return 'Google Ads no contesta. Probá de nuevo en unos minutos.';
  return `Google no lo aceptó${e.textos.length > 0 ? `: revisá «${e.textos.join('», «')}»` : ''}. Si sigue pasando, escribinos por Soporte.`;
}
