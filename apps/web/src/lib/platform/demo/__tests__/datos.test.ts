import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CAPITULOS } from '@/modules/ventas/panel/manual/contenido'
import { CONSULTAS_DE_EJEMPLO, EQUIPO_DE_EJEMPLO, NEGOCIOS_DE_EJEMPLO, OPINIONES_DEL_MANUAL } from '../datos'
import { resolverDemo } from '../resolver'

// Lo que ve la cuenta de demostración (la que revisan Apple y Google) tiene que ser
// inventado de punta a punta: ni un correo al que se le pueda escribir, ni el nombre
// de un cliente, ni un enlace que caiga en la tienda de alguien. Acá se cuida eso, y
// que los datos de ejemplo se sostengan entre sí.

const AHORA = new Date('2026-12-23T15:00:00.000Z')
const CARPETA = join(process.cwd(), 'src', 'lib', 'platform', 'demo')

/** Todo lo que la demostración puede llegar a mostrar, en un solo texto. */
function todoLoQueContesta(): string {
  const pedir = (ruta: string) => {
    const r = resolverDemo('GET', ruta, undefined, AHORA)
    if (!r.ok) throw new Error(`${ruta} → ${r.status} ${r.mensaje}`)
    return r.datos
  }
  const partes: unknown[] = [
    pedir('/platform/overview'),
    pedir('/platform/businesses?tipo=reales&limit=100'),
    pedir('/platform/businesses?tipo=pruebas&limit=100'),
    pedir('/platform/subscriptions'),
    pedir('/platform/growth-series?days=180'),
    pedir('/platform/revenue-series?days=180'),
    pedir('/platform/support?limit=100'),
    pedir('/platform/support/summary'),
  ]
  for (const n of NEGOCIOS_DE_EJEMPLO) {
    for (const sufijo of ['', '/series?days=30', '/products', '/reviews', '/search-console']) partes.push(pedir(`/platform/businesses/${n.id}${sufijo}`))
  }
  for (const c of CONSULTAS_DE_EJEMPLO) partes.push(pedir(`/platform/support/${c.id}`))
  return JSON.stringify(partes)
}

/** El código de la demostración tal como está escrito (sin las pruebas): ahí también cuenta lo que diga un comentario. */
function fuentes(): string {
  return readdirSync(CARPETA).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join(CARPETA, f), 'utf8')).join('\n')
}

const CORREO = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g

describe('los datos de ejemplo son inventados', () => {
  it('ningún correo es de otro dominio que ejemplo.com', () => {
    for (const texto of [todoLoQueContesta(), fuentes()]) {
      const correos = texto.match(CORREO) ?? []
      expect(correos.length).toBeGreaterThan(10)
      expect(correos.filter((c) => !c.endsWith('@ejemplo.com'))).toEqual([])
    }
  })

  it('no nombran a ningún negocio real del repo ni a nadie del equipo', () => {
    // tefaltacalle y Venus Style son tiendas de clientes; Nébula, las de la demo pública de orbita.site.
    const NEGOCIOS_REALES = /tefaltacalle|te falta calle|venus\s?style|n[eé]bula/i
    const DEL_EQUIPO = /\b(Ale|Alexis|Alan|Mateo|Mili|Milagros)\b/
    for (const texto of [todoLoQueContesta(), fuentes()]) {
      expect(texto).not.toMatch(NEGOCIOS_REALES)
      expect(texto).not.toMatch(DEL_EQUIPO)
    }
  })

  it('los subdominios terminan en -ejemplo: el enlace de la ficha no cae en la tienda de un cliente', () => {
    for (const n of NEGOCIOS_DE_EJEMPLO) {
      // La misma forma que valida la API (SUBDOMINIO_RE), con el final que los aparta de los de verdad.
      expect(n.subdominio).toMatch(/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/)
      expect(n.subdominio.endsWith('-ejemplo')).toBe(true)
    }
  })

  it('los dominios propios y los enlaces cuelgan de ejemplo.com o de orbita.site', () => {
    for (const n of NEGOCIOS_DE_EJEMPLO) if (n.dominio) expect(n.dominio.dominio).toMatch(/^[a-z0-9-]+\.ejemplo\.com$/)
    const enlaces = todoLoQueContesta().match(/https?:\/\/[^/"\\ ]+/g) ?? []
    expect(enlaces.length).toBeGreaterThan(5)
    for (const e of enlaces) expect(e).toMatch(/^https:\/\/[a-z0-9-]+\.(ejemplo\.com|orbita\.site)$/)
    // Y los de orbita.site son los subdominios de ejemplo.
    for (const e of enlaces.filter((x) => x.endsWith('.orbita.site'))) expect(e).toMatch(/-ejemplo\.orbita\.site$/)
  })

  it('los teléfonos son de mentira: con 0000 en el medio no existen, y el enlace para llamar no le suena a nadie', () => {
    const telefonos = CONSULTAS_DE_EJEMPLO.flatMap((c) => (c.telefono ? [c.telefono] : []))
    expect(telefonos.length).toBeGreaterThan(0)
    for (const t of telefonos) expect(t).toMatch(/^\+54 9 11 0000-01\d\d$/)
    // Y no hay otros números sueltos en lo que la demostración muestra.
    const todos = todoLoQueContesta().match(/\+54[\d -]{8,}/g) ?? []
    expect(todos.length).toBe(telefonos.length)
    for (const t of todos) expect(telefonos).toContain(t)
  })

  it('nadie del equipo de ejemplo tiene un correo de Órbita', () => {
    for (const p of Object.values(EQUIPO_DE_EJEMPLO)) expect(p.email).toMatch(/@ejemplo\.com$/)
  })
})

describe('los negocios de ejemplo', () => {
  const reales = NEGOCIOS_DE_EJEMPLO.filter((n) => !n.dePrueba)

  it('son entre 12 y 20, de los cuatro módulos, con todos los estados y varias suscripciones', () => {
    expect(NEGOCIOS_DE_EJEMPLO.length).toBeGreaterThanOrEqual(12)
    expect(NEGOCIOS_DE_EJEMPLO.length).toBeLessThanOrEqual(20)
    expect(new Set(reales.map((n) => n.modulo))).toEqual(new Set(['TIENDA', 'TURNOS', 'GIMNASIO', 'ALQUILERES']))
    expect(new Set(reales.map((n) => n.estado))).toEqual(new Set(['active', 'paused', 'draft']))
    expect(new Set(reales.map((n) => n.modo))).toEqual(new Set(['FULL', 'SHOWCASE']))
    expect(new Set(reales.map((n) => n.suscripcion?.origen ?? 'ninguna'))).toEqual(new Set(['PAID', 'COMP', 'ninguna']))
    expect(new Set(reales.flatMap((n) => (n.suscripcion ? [n.suscripcion.estado] : [])))).toEqual(new Set(['ACTIVE', 'PAST_DUE', 'SUSPENDED']))
    // La pestaña «De prueba» de Negocios tampoco queda vacía.
    expect(NEGOCIOS_DE_EJEMPLO.length - reales.length).toBeGreaterThan(0)
  })

  it('no repiten id, nombre, subdominio ni correo del propietario', () => {
    for (const campo of [
      (n: (typeof NEGOCIOS_DE_EJEMPLO)[number]) => n.id,
      (n: (typeof NEGOCIOS_DE_EJEMPLO)[number]) => n.nombre,
      (n: (typeof NEGOCIOS_DE_EJEMPLO)[number]) => n.subdominio,
      (n: (typeof NEGOCIOS_DE_EJEMPLO)[number]) => n.propietario.email,
    ]) {
      const valores = NEGOCIOS_DE_EJEMPLO.map(campo)
      expect(new Set(valores).size).toBe(valores.length)
    }
  })

  it('la plata está en pesos y en valores razonables', () => {
    for (const n of NEGOCIOS_DE_EJEMPLO) {
      for (const p of n.catalogo) {
        expect(p.precio).toBeGreaterThanOrEqual(500)
        expect(p.precio).toBeLessThanOrEqual(1_000_000)
        expect(p.stock === 0).toBe(p.estado === 'OUT_OF_STOCK')
      }
      // Lo que se paga por mes: entre el plan más chico de Turnos y un plan con el Avanzado sumado.
      if (n.suscripcion?.origen === 'PAID') {
        expect(n.suscripcion.monto).toBeGreaterThanOrEqual(12_900)
        expect(n.suscripcion.monto).toBeLessThanOrEqual(60_000)
      }
    }
  })

  it('cada historia cierra: quien paga empezó después de anotarse, y las reseñas son de productos de su catálogo', () => {
    for (const n of NEGOCIOS_DE_EJEMPLO) {
      const s = n.suscripcion
      if (s?.origen === 'PAID') expect(s.desdeHace).toBeLessThanOrEqual(n.creadoHace)
      if (s?.origen === 'COMP') expect(s.cedidaHace).toBeLessThanOrEqual(n.creadoHace)
      for (const r of n.resenas) {
        expect(n.catalogo.map((p) => p.nombre)).toContain(r.producto)
        expect(r.hace).toBeLessThanOrEqual(n.creadoHace)
      }
      for (const m of n.movimientos ?? []) expect(m.hace).toBeLessThanOrEqual(n.creadoHace)
      // Sin publicar no hay pedidos ni reseñas, y solo una tienda tiene catálogo.
      if (n.estado === 'draft') expect(n.resenas).toEqual([])
      if (n.modulo !== 'TIENDA') expect(n.catalogo).toEqual([])
    }
  })
})

describe('las consultas de ejemplo', () => {
  it('son entre 6 y 10, de las cinco categorías, con abiertas, respondidas y cerradas', () => {
    expect(CONSULTAS_DE_EJEMPLO.length).toBeGreaterThanOrEqual(6)
    expect(CONSULTAS_DE_EJEMPLO.length).toBeLessThanOrEqual(10)
    expect(new Set(CONSULTAS_DE_EJEMPLO.map((c) => c.categoria))).toEqual(new Set(['DOMINIO', 'FACTURACION', 'TECNICO', 'CUENTA', 'OTRO']))
    expect(new Set(CONSULTAS_DE_EJEMPLO.map((c) => c.estado))).toEqual(new Set(['OPEN', 'ANSWERED', 'CLOSED']))
    expect(new Set(CONSULTAS_DE_EJEMPLO.map((c) => c.origen))).toEqual(new Set(['PANEL', 'LANDING', 'WHATSAPP']))
    const numeros = CONSULTAS_DE_EJEMPLO.map((c) => c.numero)
    expect(new Set(numeros).size).toBe(numeros.length)
  })

  it('cada una es de un negocio de ejemplo (o de alguien sin cuenta) y posterior a su alta', () => {
    for (const c of CONSULTAS_DE_EJEMPLO) {
      if (c.negocio === null) {
        // Sin negocio solo llega por el formulario de la web, y ahí hay que saber quién escribe.
        expect(c.origen).toBe('LANDING')
        expect(c.contacto).toBeDefined()
        continue
      }
      const negocio = NEGOCIOS_DE_EJEMPLO.find((n) => n.id === c.negocio)
      expect(negocio, c.id).toBeDefined()
      expect(c.mensajes[0].hace).toBeLessThan(negocio!.creadoHace * 24 * 60)
    }
  })

  it('el hilo va en orden, lo abre el negocio y su estado es el de quién habló último', () => {
    for (const c of CONSULTAS_DE_EJEMPLO) {
      expect(c.mensajes[0].de).toBe('negocio')
      const tiempos = c.mensajes.map((m) => m.hace)
      expect(tiempos).toEqual([...tiempos].sort((a, b) => b - a))
      expect(new Set(tiempos).size).toBe(tiempos.length)
      const ultimo = c.mensajes[c.mensajes.length - 1].de
      // Abierta = le toca a Órbita; respondida = ya contestó el equipo.
      if (c.estado === 'OPEN') expect(ultimo).toBe('negocio')
      if (c.estado === 'ANSWERED') expect(ultimo).not.toBe('negocio')
    }
  })

  it('las opiniones del manual son de capítulos que existen y de negocios de ejemplo', () => {
    const capitulos = CAPITULOS.map((c) => c.id)
    for (const o of OPINIONES_DEL_MANUAL) {
      expect(capitulos).toContain(o.capitulo)
      for (const k of o.comentarios) expect(NEGOCIOS_DE_EJEMPLO.map((n) => n.id)).toContain(k.negocio)
    }
  })
})
