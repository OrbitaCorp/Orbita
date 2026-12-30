// Un turno fijo (una serie de Alquileres: src/alquileres/alquileres-series.service.ts) es una reserva común por semana.
// Lo único que el motor sabe de ellos es esto: cómo se reconoce una y cuántos turnos seguidos puede tener.

const PREFIJO = 'serie:';
/** El principio de la clave de idempotencia de las reservas de una serie; lo que sigue es la fecha. */
export const claveDeSerie = (serieId: string): string => `${PREFIJO}${serieId}:`;
export const esDeUnaSerie = (clave: string | null | undefined): boolean => !!clave?.startsWith(PREFIJO);

/**
 * Cuántos turnos seguidos puede tener un turno fijo (un consultorio de medio día). El `maximoSeguidos` del recurso es
 * para quien reserva desde el sitio; un turno fijo lo arma el dueño.
 */
export const SEGUIDOS_DE_UN_TURNO_FIJO = 12;
