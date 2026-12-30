import { HORIZONTE } from '../tema'

// ─── Las medidas del arranque ────────────────────────────────────────────────
//
// El arranque animado (pantallas/Arranque.tsx) termina en la escena de las
// pantallas propias de la app: el cielo con el logo, los anillos y el planeta
// (pantallas/Marca.tsx). Acá están las cuentas que comparten: qué forma tiene la
// pantalla, cuánto mide la hoja y dónde queda el horizonte. Es lógica pura, para
// poder probarla sin un teléfono: ver __tests__/medidas.test.ts.

export type Forma = keyof typeof HORIZONTE

/** La forma de la pantalla: de eso dependen los anillos, el logo y cuánto lugar se le deja al texto. */
export function formaDe(ancho: number, alto: number): Forma {
  return alto < 480 ? 'acostado' : ancho > 768 ? 'tablet' : 'telefono'
}

/** El aire de la hoja arriba y abajo del texto; abajo se le suma el margen seguro del teléfono. */
export const AIRE_DE_LA_HOJA = { arriba: 14, abajo: 15 } as const

export interface Pantalla {
  ancho: number
  alto: number
  /** Los márgenes seguros: la barra de estado y la de gestos. */
  margenDeArriba: number
  margenDeAbajo: number
}

export interface Escenario {
  forma: Forma
  /** Cuánto baja la curva del planeta en los costados, y el ancho de cada anillo. */
  flecha: number
  anillo: number
  /** Lo que se le deja al texto aunque sea más corto, o no haya (la carga): así el horizonte queda a la misma altura. */
  altoDelTexto: number | undefined
}

// Lo que mide el formulario de la entrada en un teléfono: apps/web/src/pages/app/index.tsx, `.ap-contenido`.
const ALTO_DEL_FORMULARIO = 454
const entre = (minimo: number, valor: number, maximo: number) => Math.min(maximo, Math.max(minimo, valor))

/**
 * La escena para una pantalla, según lo que viene después. Con la sesión hecha es la carga o el bloqueo: en el
 * teléfono el horizonte queda donde lo pide el bloqueo y en la tablet, donde lo pide el formulario de la entrada.
 *
 * Sin sesión (`haciaLaEntrada`) lo que viene en el teléfono es ese formulario, que ocupa más: la escena ya se arma
 * con el horizonte de la entrada, con las mismas cuentas que hace la web (`--anillo` y `--flecha`), para que no
 * pegue un salto cuando aparece.
 */
export function escenaDe({ ancho, alto, margenDeArriba, margenDeAbajo }: Pantalla, haciaLaEntrada: boolean): Escenario {
  const forma = formaDe(ancho, alto)
  if (forma === 'telefono' && haciaLaEntrada) {
    // Lo que ocupa la página: la app pinta aparte las dos barras.
    const pagina = alto - margenDeArriba - margenDeAbajo
    return {
      forma,
      anillo: entre(4, (pagina - 470) / 14, HORIZONTE.telefono.anillo),
      flecha: entre(10, (pagina - 470) / 10, HORIZONTE.telefono.flecha),
      altoDelTexto: ALTO_DEL_FORMULARIO - AIRE_DE_LA_HOJA.arriba - AIRE_DE_LA_HOJA.abajo,
    }
  }
  return { forma, ...HORIZONTE[forma], altoDelTexto: { telefono: 190, tablet: 420, acostado: undefined }[forma] }
}

/** Cuánto mide la hoja (el planeta) en la pantalla de carga, que no lleva texto. */
export function altoDeLaHoja({ altoDelTexto = 0 }: Escenario, margenDeAbajo: number): number {
  return AIRE_DE_LA_HOJA.arriba + altoDelTexto + margenDeAbajo + AIRE_DE_LA_HOJA.abajo
}

export interface MedidasDelArranque {
  ancho: number
  alto: number
  forma: Forma
  /** Cuánto baja la curva del planeta en los costados, y el ancho de cada anillo. */
  flecha: number
  anillo: number
  /** El lado del logo que se arma en el medio de la pantalla. */
  logo: number
  /** El diámetro del planeta del logo: el punto blanco del medio. */
  punto: number
  /** El radio del planeta de la escena: un círculo con la misma curva que el horizonte en su punto más alto. */
  radio: number
  /** Dónde queda el punto más alto del planeta al terminar, medido desde arriba de la pantalla. */
  horizonte: number
  /** Cuánto baja el centro del planeta durante el viaje: del medio de la pantalla a su lugar. */
  baja: number
  /** Cuánto se agranda el planeta (y la órbita con él) durante el viaje. */
  aumento: number
}

/** El lado del logo que se arma en el medio de la pantalla. */
export const LADO_DEL_LOGO = 118
// El planeta del logo ocupa 9 de las 30 unidades del dibujo (apps/web/public/logo.svg).
const PUNTO_DEL_LOGO = 9 / 30

/**
 * El horizonte de la escena es una elipse más ancha que la pantalla (110 % de
 * cada lado) y `flecha × 9,15` de alto: así lo dibujan la web
 * (modules/superadmin/cielo.ts) y scripts/generar-iconos.cjs. Una elipse no se
 * puede agrandar desde un punto sin que se deforme, así que el viaje se hace con
 * un círculo que arriba tiene esa misma curva: radio = a² / b. En los bordes de la
 * pantalla se separan un punto en un teléfono y dos en una tablet, y el arranque
 * termina fundiéndose con la escena de verdad: no se llega a ver.
 */
export function radioDelPlaneta(ancho: number, flecha: number): number {
  return (1.1 * ancho) ** 2 / (9.15 * flecha)
}

export function medidasDelArranque(pantalla: Pantalla, haciaLaEntrada = false): MedidasDelArranque {
  const { ancho, alto, margenDeAbajo } = pantalla
  const escena = escenaDe(pantalla, haciaLaEntrada)
  const { forma, flecha, anillo } = escena
  // 118 de lado, con el planeta de 35,4: el mismo tamaño que tiene en la imagen de arranque del
  // teléfono (scripts/generar-iconos.cjs), para que al pasar de una a la otra no pegue un salto.
  // En una pantalla muy baja se achica para que la vuelta del satélite entre.
  const logo = Math.round(Math.min(LADO_DEL_LOGO, alto * 0.3))
  const punto = logo * PUNTO_DEL_LOGO
  const radio = radioDelPlaneta(ancho, flecha)
  // El dibujo del horizonte se mete un punto abajo de la hoja (pantallas/Marca.tsx): de ahí el +1.
  const horizonte = alto - altoDeLaHoja(escena, margenDeAbajo) - flecha + 1
  return {
    ancho,
    alto,
    forma,
    flecha,
    anillo,
    logo,
    punto,
    radio,
    horizonte,
    baja: horizonte + radio - alto / 2,
    aumento: (2 * radio) / punto,
  }
}
