import { describe, expect, it } from 'vitest'
import { medidasDelArranque } from '../medidas'
import { ARCO, curva, DURACION, escalon, lineaDeTiempo, mediaVuelta, MOMENTOS, SATELITE, tramo, valorEn, type Tabla } from '../tiempos'

const m = medidasDelArranque({ ancho: 390, alto: 844, margenDeArriba: 47, margenDeAbajo: 34 })
const linea = lineaDeTiempo(m)
const tablas = Object.entries(linea) as [keyof typeof linea, Tabla][]

describe('las curvas', () => {
  it('son las de CSS: empiezan en 0, terminan en 1 y «ease» pasa por donde tiene que pasar', () => {
    const ease = curva(0.25, 0.1, 0.25, 1)
    expect(ease(0)).toBe(0)
    expect(ease(1)).toBe(1)
    expect(ease(0.5)).toBeCloseTo(0.8024, 3)
  })

  it('una recta es una recta', () => {
    const recta = curva(0.3, 0.3, 0.7, 0.7)
    for (const t of [0.1, 0.37, 0.5, 0.82]) expect(recta(t)).toBeCloseTo(t, 4)
  })
})

describe('el dibujo del logo', () => {
  it('el trazo mide lo que mide en el logo y el satélite queda en el hueco', () => {
    // 60 unidades de trazo sobre un aro de radio 13.
    expect(ARCO).toBeCloseTo(264.44, 1)
    expect(SATELITE).toBeGreaterThan(ARCO)
    expect(SATELITE).toBeLessThan(360)
    expect(SATELITE).toBeCloseTo(324.46, 1)
  })
})

describe('las tablas', () => {
  it('un tramo va de un valor al otro entre sus dos instantes, y afuera se queda quieto', () => {
    const t = tramo(100, 300, 10, 50)
    expect(valorEn(t, 0)).toBe(10)
    expect(valorEn(t, 100)).toBe(10)
    expect(valorEn(t, 200)).toBeCloseTo(30, 6)
    expect(valorEn(t, 300)).toBe(50)
    expect(valorEn(t, 9999)).toBe(50)
  })

  it('un escalón cambia en un milisegundo', () => {
    const e = escalon(500, 0, 1)
    expect(valorEn(e, 498)).toBe(0)
    expect(valorEn(e, 499)).toBe(0)
    expect(valorEn(e, 500)).toBe(1)
    expect(valorEn(e, 501)).toBe(1)
  })

  it('todas sirven para el teléfono: instantes en orden, un valor por instante y nada fuera del reloj', () => {
    for (const [nombre, { entrada, salida }] of tablas) {
      expect(entrada.length, nombre).toBeGreaterThanOrEqual(2)
      expect(salida.length, nombre).toBe(entrada.length)
      for (let i = 1; i < entrada.length; i++) expect(entrada[i], `${nombre}[${i}]`).toBeGreaterThanOrEqual(entrada[i - 1])
      expect(entrada[0], nombre).toBeGreaterThanOrEqual(0)
      expect(entrada[entrada.length - 1], nombre).toBeLessThanOrEqual(DURACION)
      for (const valor of salida) expect(Number.isFinite(valor), nombre).toBe(true)
    }
  })

  it('las opacidades no se salen de 0 a 1', () => {
    const opacidades = tablas.filter(([nombre]) => /Opacidad$|^(tapaDeArriba|mitadDeAbajo|brillo|atmosfera|velo|todo)$/.test(nombre))
    expect(opacidades).toHaveLength(11)
    for (const [nombre, { salida }] of opacidades) {
      for (const valor of salida) {
        expect(valor, nombre).toBeGreaterThanOrEqual(0)
        expect(valor, nombre).toBeLessThanOrEqual(1)
      }
    }
  })
})

describe('el satélite dibuja la órbita', () => {
  const { desde, hasta } = MOMENTOS.vuelta
  const instantes = Array.from({ length: 125 }, (_, i) => desde + ((hasta - desde) * i) / 124)

  /**
   * ¿Se ve ese punto del aro? Lo mismo que hace el dibujo (pantallas/Arranque.tsx), de adelante para atrás: la mitad
   * de abajo ya dibujada, la tapa quieta de arriba y la tapa que gira con la punta. El grado 0 son las 3; abajo, de 0 a 180.
   */
  const seVe = (grado: number, t: number) => {
    const abajo = grado < 180
    if (abajo && valorEn(linea.mitadDeAbajo, t) > 0.5) return true
    if (!abajo && valorEn(linea.tapaDeArriba, t) > 0.5) return false
    const desdeLaPunta = (((grado - valorEn(linea.trazo, t)) % 360) + 360) % 360
    return desdeLaPunta >= 180
  }

  it('en todo momento se ve exactamente el arco que va de las 3 a la punta', () => {
    for (const t of instantes) {
      const punta = valorEn(linea.trazo, t)
      for (let grado = 0.5; grado < 360; grado += 1) {
        // Lo que queda a menos de un grado de la punta lo tapa su extremo redondo, que mide siete para cada lado.
        if (Math.abs(grado - punta) < 1) continue
        expect(seVe(grado, t), `${grado}° a los ${Math.round(t)} ms, con la punta en ${punta.toFixed(1)}°`).toBe(grado < punta)
      }
    }
  })

  it('las tapas cambian justo en la media vuelta, y nunca faltan las dos', () => {
    const mitad = mediaVuelta()
    expect(mitad).toBeGreaterThan(desde)
    expect(mitad).toBeLessThan(hasta)
    expect(valorEn(linea.trazo, mitad)).toBeCloseTo(180, 6)
    for (const t of instantes) expect(valorEn(linea.tapaDeArriba, t) + valorEn(linea.mitadDeAbajo, t)).toBeCloseTo(1, 9)
    expect(valorEn(linea.mitadDeAbajo, mitad - 1)).toBe(0)
    expect(valorEn(linea.mitadDeAbajo, mitad)).toBe(1)
  })

  it('el satélite va siempre adelante del trazo, y los dos terminan en su lugar del logo', () => {
    for (const t of instantes.slice(1)) {
      const satelite = valorEn(linea.sateliteGiro, t) + SATELITE   // grados desde las 3
      expect(satelite, `a los ${t} ms`).toBeGreaterThanOrEqual(valorEn(linea.trazo, t) - 1e-9)
    }
    expect(valorEn(linea.sateliteGiro, hasta)).toBeCloseTo(0, 9)
    expect(valorEn(linea.trazo, hasta)).toBeCloseTo(ARCO, 9)
  })

  it('antes de la vuelta no hay trazo, y el satélite ya despegó cuando empieza a girar', () => {
    expect(valorEn(linea.trazoOpacidad, desde - 2)).toBe(0)
    expect(valorEn(linea.trazoOpacidad, desde)).toBe(1)
    expect(MOMENTOS.lanza.desde).toBeLessThan(desde)
    expect(valorEn(linea.sateliteOpacidad, desde)).toBe(1)
    expect(valorEn(linea.sateliteEscala, 0)).toBeCloseTo(0.2, 9)
    expect(valorEn(linea.sateliteX, MOMENTOS.lanza.hasta)).toBeCloseTo(0, 9)
    expect(valorEn(linea.sateliteY, MOMENTOS.lanza.hasta)).toBeCloseTo(0, 9)
  })
})

describe('el viaje', () => {
  const { desde, hasta } = MOMENTOS.viaje
  const instantes = Array.from({ length: 41 }, (_, i) => desde + ((hasta - desde) * i) / 40)

  it('el planeta arranca del tamaño del punto del logo, en el medio, y termina en su lugar', () => {
    expect(valorEn(linea.planetaEscala, desde) * 2 * m.radio).toBeCloseTo(m.punto, 6)
    expect(valorEn(linea.planetaBaja, desde)).toBeCloseTo(-m.baja, 6)
    expect(valorEn(linea.planetaEscala, hasta)).toBe(1)
    expect(valorEn(linea.planetaBaja, hasta)).toBeCloseTo(0, 9)
  })

  it('la órbita crece con el planeta: siempre alrededor, a la misma proporción', () => {
    for (const t of instantes) {
      // Los dos centros, medidos desde el medio de la pantalla.
      const centroDelPlaneta = m.baja + valorEn(linea.planetaBaja, t)
      expect(valorEn(linea.orbitaBaja, t), `a los ${t} ms`).toBeCloseTo(centroDelPlaneta, 6)
      expect(valorEn(linea.orbitaEscala, t) / valorEn(linea.planetaEscala, t), `a los ${t} ms`).toBeCloseTo(m.aumento, 5)
    }
  })

  it('el logo armado se va recién cuando ya están el planeta y la órbita que lo reemplazan', () => {
    for (let t = desde - 5; t <= desde + 5; t += 0.25) {
      if (valorEn(linea.logoOpacidad, t) === 1) continue
      expect(valorEn(linea.planetaOpacidad, t), `a los ${t} ms`).toBe(1)
      expect(valorEn(linea.orbitaOpacidad, t), `a los ${t} ms`).toBe(1)
    }
    expect(valorEn(linea.logoOpacidad, desde)).toBe(1)
    expect(valorEn(linea.logoOpacidad, desde + 1)).toBe(0)
    // Antes, lo que reemplaza al logo no se ve.
    expect(valorEn(linea.planetaOpacidad, desde - 1)).toBe(0)
    expect(valorEn(linea.orbitaOpacidad, desde - 1)).toBe(0)
  })

  it('la órbita se apaga del todo antes de sacarla, y antes de que el planeta llegue', () => {
    const { entera, apagada } = MOMENTOS.orbita
    expect(valorEn(linea.velo, entera)).toBe(0)
    expect(valorEn(linea.velo, apagada)).toBe(1)
    expect(valorEn(linea.orbitaOpacidad, apagada)).toBe(1)
    expect(valorEn(linea.orbitaOpacidad, apagada + 1)).toBe(0)
    expect(apagada).toBeLessThan(MOMENTOS.llegada)
    // Mientras se ve entera todavía entra, al menos en parte, en la pantalla.
    expect(valorEn(linea.orbitaEscala, entera) * m.logo).toBeLessThan(m.alto * 2)
  })

  it('al empezar es el planeta del logo: blanco y sin atmósfera', () => {
    expect(valorEn(linea.atmosfera, desde)).toBe(0)
    expect(valorEn(linea.atmosfera, MOMENTOS.atmosfera.hasta)).toBe(1)
    expect(MOMENTOS.atmosfera.hasta).toBeLessThan(MOMENTOS.brillo.hasta)
  })

  it('el planeta deja de ser blanco durante el viaje', () => {
    expect(valorEn(linea.brillo, desde)).toBe(1)
    expect(valorEn(linea.brillo, MOMENTOS.brillo.hasta)).toBe(0)
    expect(MOMENTOS.brillo.hasta).toBeLessThan(hasta)
  })

  it('cuando se da por llegado, el planeta ya está casi quieto', () => {
    expect(valorEn(linea.planetaEscala, MOMENTOS.llegada)).toBeGreaterThan(0.98)
    expect(MOMENTOS.llegada).toBeLessThan(MOMENTOS.fin.desde)
  })
})

describe('el final', () => {
  it('la escena se desvanece recién cuando el planeta llegó, y el reloj termina con todo apagado', () => {
    const { desde, hasta } = MOMENTOS.fin
    expect(valorEn(linea.todo, desde)).toBe(1)
    expect(valorEn(linea.todo, hasta)).toBe(0)
    expect(hasta).toBe(DURACION)
    // Al empezar a desvanecerse, al planeta le faltan menos de dos puntos.
    expect(Math.abs(valorEn(linea.planetaBaja, desde))).toBeLessThan(2)
    expect(1 - valorEn(linea.planetaEscala, desde)).toBeLessThan(0.002)
  })

  it('dura poco: alrededor de dos segundos', () => {
    expect(DURACION).toBeLessThanOrEqual(2300)
  })
})
