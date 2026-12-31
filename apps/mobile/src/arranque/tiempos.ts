import type { MedidasDelArranque } from './medidas'

// ─── Los tiempos del arranque ────────────────────────────────────────────────
//
// La animación entera cuelga de un solo reloj, que avanza parejo de 0 a
// DURACION milisegundos. Cada cosa que se mueve es una tabla: «en tal instante
// del reloj, tal valor», y entre un instante y el siguiente se va derecho. Así
// todo queda sincronizado (el satélite, el trazo que deja, el planeta y la
// órbita que crecen juntos) y el teléfono la resuelve sin pasar por JavaScript:
// no se traba aunque la app esté cargando el panel.
//
// Lo que se ve, en orden:
//   1. El planeta del logo, quieto en el medio: es lo mismo que muestra la imagen
//      de arranque del teléfono, así que no se nota el cambio.
//   2. El satélite sale del planeta y da una vuelta dejando la órbita dibujada.
//   3. El viaje: nos acercamos. El planeta crece hasta ser el suelo de la
//      pantalla y la órbita crece con él hasta salir de cuadro.
//   4. Todo se desvanece sobre la pantalla que haya debajo (la carga, el bloqueo
//      o el panel), que es la misma escena.
//
// Es lógica pura: ver __tests__/tiempos.test.ts.

/** `cubic-bezier(x1, y1, x2, y2)` de CSS: para una fracción del tiempo (0 a 1) da el avance (0 a 1). */
export function curva(x1: number, y1: number, x2: number, y2: number): (tiempo: number) => number {
  const eje = (s: number, p1: number, p2: number) => 3 * (1 - s) ** 2 * s * p1 + 3 * (1 - s) * s * s * p2 + s ** 3
  return tiempo => {
    if (tiempo <= 0) return 0
    if (tiempo >= 1) return 1
    let desde = 0
    let hasta = 1
    for (let i = 0; i < 40; i++) {
      const medio = (desde + hasta) / 2
      if (eje(medio, x1, x2) < tiempo) desde = medio
      else hasta = medio
    }
    return eje((desde + hasta) / 2, y1, y2)
  }
}

// La vuelta del satélite arranca despacio y frena al llegar; el viaje tarda en
// arrancar y después cae de golpe, como cuando algo se acerca.
const DE_LA_VUELTA = curva(0.6, 0.05, 0.2, 1)
const DEL_VIAJE = curva(0.66, 0, 0.18, 1)
const DE_SALIDA = curva(0.2, 0.8, 0.2, 1)
const PAREJO = (tiempo: number) => tiempo

/** Cuándo pasa cada cosa, en milisegundos del reloj. */
export const MOMENTOS = {
  lanza: { desde: 150, hasta: 390 },
  vuelta: { desde: 330, hasta: 950 },
  viaje: { desde: 1000, hasta: 1850 },
  // La atmósfera aparece de a poco al empezar el viaje: de lejos, el planeta es el punto blanco del logo.
  atmosfera: { desde: 1000, hasta: 1220 },
  brillo: { desde: 1000, hasta: 1420 },
  // La órbita del logo se ve entera un rato y se apaga antes de volverse una mancha enorme.
  orbita: { entera: 1150, apagada: 1450 },
  // El planeta ya está casi quieto: desde acá se le puede pedir al teléfono que muestre algo encima (el pedido de
  // huella o cara, que además tarda un instante en aparecer).
  llegada: 1700,
  fin: { desde: 1820, hasta: 2200 },
} as const

export const DURACION = MOMENTOS.fin.hasta

// El logo (apps/web/public/logo.svg) mide 30 unidades de lado: el aro tiene radio
// 13 y un trazo de 60 unidades de largo; el satélite está en (25,5; 7,5).
/** Los grados que mide el trazo del logo, desde las 3 en el sentido de las agujas. */
export const ARCO = (60 / (2 * Math.PI * 13)) * 360
/** Dónde queda el satélite, en esos mismos grados. */
export const SATELITE = 360 - (Math.atan2(7.5, 10.5) * 180) / Math.PI
/** Lo que hay del planeta al satélite, en lados del logo: de ahí sale cuando despega. */
export const DESPEGUE = { x: -10.5 / 30, y: 7.5 / 30 } as const

export interface Tabla {
  /** Instantes del reloj, de menor a mayor. */
  entrada: number[]
  /** El valor en cada instante. Antes del primero vale el primero; después del último, el último. */
  salida: number[]
}

const PASOS = 24

/** Algo que va de `a` a `b` entre dos instantes, siguiendo una curva. */
export function tramo(desde: number, hasta: number, a: number, b: number, forma: (tiempo: number) => number = PAREJO, pasos = PASOS): Tabla {
  const entrada: number[] = []
  const salida: number[] = []
  for (let i = 0; i <= pasos; i++) {
    entrada.push(desde + ((hasta - desde) * i) / pasos)
    salida.push(a + (b - a) * forma(i / pasos))
  }
  return { entrada, salida }
}

/** Algo que cambia de golpe en un instante (en un milisegundo, que es menos que un cuadro). */
export function escalon(instante: number, antes: number, despues: number): Tabla {
  return { entrada: [instante - 1, instante], salida: [antes, despues] }
}

/** El valor de una tabla en un instante. Es lo que hace el teléfono; acá sirve para las pruebas. */
export function valorEn({ entrada, salida }: Tabla, instante: number): number {
  if (instante <= entrada[0]) return salida[0]
  const ultimo = entrada.length - 1
  if (instante >= entrada[ultimo]) return salida[ultimo]
  let i = 1
  while (entrada[i] < instante) i++
  const ancho = entrada[i] - entrada[i - 1]
  return ancho === 0 ? salida[i] : salida[i - 1] + ((salida[i] - salida[i - 1]) * (instante - entrada[i - 1])) / ancho
}

/** El instante en que el trazo llega a la mitad de la vuelta (180°): ahí cambia lo que lo tapa. */
export function mediaVuelta(): number {
  const { desde, hasta } = MOMENTOS.vuelta
  let antes = 0
  let despues = 1
  for (let i = 0; i < 40; i++) {
    const medio = (antes + despues) / 2
    if (ARCO * DE_LA_VUELTA(medio) < 180) antes = medio
    else despues = medio
  }
  return desde + (hasta - desde) * ((antes + despues) / 2)
}

export interface LineaDeTiempo {
  /** El satélite: sale del planeta (se corre, crece y aparece) y da la vuelta. Giros en grados. */
  sateliteX: Tabla
  sateliteY: Tabla
  sateliteEscala: Tabla
  sateliteOpacidad: Tabla
  sateliteGiro: Tabla
  /**
   * La órbita que deja dibujada: cuántos grados se ven, desde las 3. El teléfono
   * no sabe «dibujar un trazo» de a poco sin pasar por JavaScript, así que el aro
   * está entero desde el principio y lo que se mueve es lo que lo tapa, del color
   * del cielo: una mitad que gira pegada a la punta del trazo y, hasta la media
   * vuelta, otra quieta arriba. Pasada la media vuelta, la que gira empieza a
   * tapar el comienzo: por eso ahí aparece encima la mitad de abajo, ya dibujada.
   */
  trazo: Tabla
  /** El aro y sus tapas aparecen de golpe, cuando empieza la vuelta. */
  trazoOpacidad: Tabla
  tapaDeArriba: Tabla
  mitadDeAbajo: Tabla
  /** El logo armado se va, también de golpe, cuando empieza el viaje: lo reemplazan el planeta y la órbita que crecen. */
  logoOpacidad: Tabla
  planetaOpacidad: Tabla
  planetaBaja: Tabla
  planetaEscala: Tabla
  /** El planeta arranca blanco y sin atmósfera, como en el logo, y toma el color de la hoja. */
  brillo: Tabla
  atmosfera: Tabla
  orbitaOpacidad: Tabla
  orbitaBaja: Tabla
  orbitaEscala: Tabla
  /** La órbita no se transparenta: la va cubriendo el cielo. Se ve igual y no se notan las piezas de las que está hecha. */
  velo: Tabla
  /** La escena entera, que al final se desvanece sobre lo que haya debajo. */
  todo: Tabla
}

export function lineaDeTiempo(m: MedidasDelArranque): LineaDeTiempo {
  const { lanza, vuelta, viaje, atmosfera, brillo, orbita, fin } = MOMENTOS
  const mitad = mediaVuelta()

  // El instante de la media vuelta va como un paso más, para que el cambio de tapas caiga justo en 180°.
  const giro = tramo(vuelta.desde, vuelta.hasta, 0, ARCO, DE_LA_VUELTA)
  const corte = giro.entrada.findIndex(instante => instante > mitad)

  return {
    sateliteX: tramo(lanza.desde, lanza.hasta, DESPEGUE.x * m.logo, 0, DE_SALIDA),
    sateliteY: tramo(lanza.desde, lanza.hasta, DESPEGUE.y * m.logo, 0, DE_SALIDA),
    sateliteEscala: tramo(lanza.desde, lanza.hasta, 0.2, 1, DE_SALIDA),
    sateliteOpacidad: tramo(lanza.desde, lanza.desde + (lanza.hasta - lanza.desde) * 0.3, 0, 1, PAREJO, 1),
    sateliteGiro: tramo(vuelta.desde, vuelta.hasta, -SATELITE, 0, DE_LA_VUELTA),
    trazo: {
      entrada: [...giro.entrada.slice(0, corte), mitad, ...giro.entrada.slice(corte)],
      salida: [...giro.salida.slice(0, corte), 180, ...giro.salida.slice(corte)],
    },
    trazoOpacidad: escalon(vuelta.desde, 0, 1),
    tapaDeArriba: escalon(mitad, 1, 0),
    mitadDeAbajo: escalon(mitad, 0, 1),
    // Un milisegundo después que los que lo reemplazan, que están debajo: así en el cambio nunca falta nada.
    logoOpacidad: escalon(viaje.desde + 1, 1, 0),
    planetaOpacidad: escalon(viaje.desde, 0, 1),
    planetaBaja: tramo(viaje.desde, viaje.hasta, -m.baja, 0, DEL_VIAJE),
    planetaEscala: tramo(viaje.desde, viaje.hasta, 1 / m.aumento, 1, DEL_VIAJE),
    brillo: tramo(brillo.desde, brillo.hasta, 1, 0, curva(0, 0, 0.58, 1), 12),
    atmosfera: tramo(atmosfera.desde, atmosfera.hasta, 0, 1, PAREJO, 1),
    orbitaOpacidad: { entrada: [viaje.desde - 1, viaje.desde, orbita.apagada, orbita.apagada + 1], salida: [0, 1, 1, 0] },
    orbitaBaja: tramo(viaje.desde, viaje.hasta, 0, m.baja, DEL_VIAJE),
    orbitaEscala: tramo(viaje.desde, viaje.hasta, 1, m.aumento, DEL_VIAJE),
    velo: tramo(orbita.entera, orbita.apagada, 0, 1, PAREJO, 1),
    todo: tramo(fin.desde, fin.hasta, 1, 0, curva(0.4, 0, 0.6, 1), 12),
  }
}
