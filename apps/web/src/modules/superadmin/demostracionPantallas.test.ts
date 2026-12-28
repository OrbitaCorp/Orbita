import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUser } from '@/lib/auth/AuthContext'
import { PlatformApiError, platformApi, type AdminRow } from '@/lib/platform/api'
import { CONSULTAS_DE_EJEMPLO, NEGOCIOS_DE_EJEMPLO } from '@/lib/platform/demo/datos'
import { establecerModoDemo } from '@/lib/platform/demo/modo'
import { _reiniciarSoporteDeEjemplo } from '@/lib/platform/demo/soporte'
import { AjustesDeAvisos, AvisosRecibidos } from './avisos/Avisos'
import { BusinessDetailPage } from './BusinessDetailPage'
import { SuperAdminDashboard } from './SuperAdminDashboard'

// Las pantallas de verdad, pintadas con los datos de la demostración. Los tipos ya
// cuidan la forma de cada respuesta; esto cuida lo que los tipos no ven: que cada
// pantalla llegue a dibujarse entera con esos datos (ni un "No se pudo cargar", ni
// un campo que falta y la rompe) y que diga lo que tiene que decir.
//
// Acá no hay navegador: las pantallas se pintan en el servidor, donde los efectos
// no corren, así que el `useFetch` del superadmin se reemplaza por uno que pide lo
// mismo y deja pintar de nuevo cuando llegó la respuesta. Lo que pide sale por el
// cliente de plataforma de siempre, con el modo demostración activo.

type Pedido = { listo: boolean; data: unknown; error: boolean; status: number | null; promesa: Promise<void> }
const estado = vi.hoisted(() => ({ user: null as unknown, query: {} as Record<string, string>, pedidos: new Map<string, unknown>(), red: [] as string[] }))

vi.mock('next/router', () => ({
  useRouter: () => ({ query: estado.query, isReady: true, pathname: '/superadmin', push: () => Promise.resolve(true), replace: () => Promise.resolve(true) }),
}))
vi.mock('@/lib/auth/AuthContext', async (original) => ({
  ...(await original<typeof import('@/lib/auth/AuthContext')>()),
  useAuth: () => ({ status: 'authenticated', user: estado.user, logout: () => Promise.resolve(), marcarContrasenaPropia: () => {} }),
}))
// Si algo de estas pantallas saliera a la red, queda anotado (y la prueba lo dice).
vi.mock('@/lib/auth/authClient', async (original) => ({
  ...(await original<typeof import('@/lib/auth/authClient')>()),
  authedFetch: (url: string) => {
    estado.red.push(url)
    return Promise.resolve({ ok: false, status: 403, json: async () => ({ message: 'La cuenta de demostración no tiene acceso a esta parte' }) })
  },
}))
vi.mock('./ui', async (original) => ({
  ...(await original<typeof import('./ui')>()),
  // El mismo contrato que el useFetch de ui.tsx, sin efectos: pide una vez por pedido distinto y recuerda la respuesta.
  useFetch: (fn: () => Promise<unknown>, deps: unknown[]) => {
    const clave = `${fn.toString()} ${JSON.stringify(deps)}`
    let p = estado.pedidos.get(clave) as Pedido | undefined
    if (!p) {
      const nuevo: Pedido = { listo: false, data: null, error: false, status: null, promesa: Promise.resolve() }
      nuevo.promesa = fn().then(
        (d) => { nuevo.data = d },
        (e: unknown) => { nuevo.error = true; nuevo.status = e instanceof PlatformApiError ? e.status : 0 },
      ).then(() => { nuevo.listo = true })
      estado.pedidos.set(clave, nuevo)
      p = nuevo
    }
    return { data: p.data, error: p.error, status: p.status, loading: !p.listo }
  },
}))

/** Pinta, espera lo que la pantalla pidió y vuelve a pintar, hasta que no queda nada por llegar. */
async function pintar(elemento: ReactElement): Promise<string> {
  for (let vuelta = 0; vuelta < 10; vuelta++) {
    const html = renderToStaticMarkup(elemento)
    const pendientes = [...estado.pedidos.values()].filter((p) => !(p as Pedido).listo) as Pedido[]
    if (pendientes.length === 0) return html
    await Promise.all(pendientes.map((p) => p.promesa))
  }
  throw new Error('La pantalla no termina de pedir datos')
}

/** El texto de la pantalla, sin etiquetas ni estilos: lo que leería una persona. */
const texto = (html: string) => html
  .replace(/<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ')

const revisor = { type: 'platform_admin', admin: { id: 'r1', name: 'Revisión de las tiendas', email: 'revision@ejemplo.com', role: 'REVISOR' } } as AuthUser
const superadmin = { type: 'platform_admin', admin: { id: 'a1', name: 'Alguien del equipo', email: 'equipo@ejemplo.com', role: 'SUPERADMIN' } } as AuthUser
const reales = NEGOCIOS_DE_EJEMPLO.filter((n) => !n.dePrueba)
const SIN_CARGAR = /No se pudo cargar|No se pudieron cargar|Sin resultados|todavía no tiene el módulo/

const tablero = (seccion?: string) => {
  estado.query = seccion ? { seccion } : {}
  return pintar(createElement(SuperAdminDashboard))
}
const ficha = (id: string) => {
  estado.query = { id }
  return pintar(createElement(BusinessDetailPage))
}

beforeAll(() => establecerModoDemo(true))
afterAll(() => establecerModoDemo(false))
beforeEach(() => {
  estado.user = revisor
  estado.query = {}
  estado.pedidos.clear()
  estado.red.length = 0
  _reiniciarSoporteDeEjemplo()
})

describe('Resumen con los datos de la demostración', () => {
  it('muestra los indicadores, los repartos y los que más facturan', async () => {
    const t = texto(await tablero())
    expect(t).not.toMatch(SIN_CARGAR)
    expect(t).toMatch(/Facturación mensual \$\s?162\.400/)
    // Cuántos hay, cuántos se sumaron y cómo están repartidos; los de prueba, aparte.
    expect(t).toContain(`Negocios ${reales.length} +6 en los últimos 30 días`)
    expect(t).toContain('12 activos 1 pausado 3 en borrador')
    expect(t).toContain('De prueba, aparte (no cuentan) 2')
    // Lo que espera a alguien está arriba, con su enlace.
    expect(t).toContain('Para atender 3 consultas abiertas Responder en Soporte 1 pago vencido Ver en Negocios')
    // Los que más facturan: de mayor a menor, con el plan traducido y la plata en pesos.
    expect(t).toMatch(/Los que más facturan.*Barbería Don Aurelio Inicial \$\s?31\.900.*Kinesiología Ribera Inicial \$\s?29\.900.*Lapacho Deco Inicial \$\s?21\.700/)
    // Ni las cortesías ni la que tiene el pago vencido entran en esa tabla.
    const tabla = t.slice(t.indexOf('Los que más facturan'), t.indexOf('Negocios por rubro'))
    expect(tabla).toContain('Lapacho Deco')
    expect(tabla).not.toMatch(/Mburucuyá|Tres Bulones|Pedal Rojo/)
    expect(t).toMatch(/Suscripciones por estado Al día 12 \d+% Pago vencido 1 \d+% Suspendida 1 \d+%/)
    expect(t).toMatch(/Suscripciones por origen Paga 10 \d+% Cortesía 4 \d+%/)
    // Cómo están las suscripciones va antes que la tabla de quién paga más.
    expect(t).toMatch(/Suscripciones por estado.*Suscripciones por origen.*Los que más facturan/)
    expect(t).toMatch(/Modo checkout 14 \d+% Modo vidriera 2 \d+%/)
    expect(t).toMatch(/Negocios por rubro.*Turnos 3 \d+%.*y 2 más/)
  })

  it('la pastilla de Soporte del menú cuenta las consultas de ejemplo que esperan respuesta', async () => {
    const html = await tablero()
    expect(html).toContain('aria-label="3 abiertas"')
    expect(estado.red).toEqual([])
  })

  it('el estado de Orbi no se le pide a la cuenta de demostración (no tiene esa sección); a quien la tiene, sí', async () => {
    const orbi = vi.spyOn(platformApi, 'orbiEstado')
    const soporte = vi.spyOn(platformApi, 'supportSummary')
    try {
      await tablero()
      expect(soporte).toHaveBeenCalled()
      expect(orbi).not.toHaveBeenCalled()

      estado.pedidos.clear()
      estado.user = superadmin
      await tablero()
      expect(orbi).toHaveBeenCalledTimes(1)
    } finally {
      orbi.mockRestore()
      soporte.mockRestore()
    }
  })
})

describe('Admins, para quien administra de verdad', () => {
  it('en la lista, la cuenta de demostración lleva su pastilla en ámbar: no se confunde con alguien del equipo', async () => {
    const fila = (id: string, name: string, role: AdminRow['role']): AdminRow => ({
      id, name, email: `${id}@ejemplo.com`, role, jobTitle: null, personalEmail: null, isActive: true,
      hasPassword: true, hasTempPassword: false, hasGoogle: false, lastAccessAt: null, createdAt: '2026-12-01T12:00:00.000Z', permisos: [],
    })
    const admins = vi.spyOn(platformApi, 'admins').mockResolvedValue([fila('a1', 'Alguien del equipo', 'SUPERADMIN'), fila('o1', 'Quien atiende', 'OPERATOR'), fila('r1', 'Revisión de las tiendas', 'REVISOR')])
    try {
      estado.user = superadmin
      const html = await tablero('admins')
      // La de demostración es la única con etiqueta de color: los roles del equipo van en texto común.
      const etiqueta = (rol: string) => new RegExp(`<span[^>]*class="sa-etiqueta"[^>]*data-tono="([a-z]+)"[^>]*>${rol}<`).exec(html)?.[1]
      expect(etiqueta('Demostración')).toBe('amber')
      expect(etiqueta('Super administrador')).toBeUndefined()
      expect(etiqueta('Operador')).toBeUndefined()
      expect(texto(html)).toMatch(/Super administrador.*Operador/)
    } finally {
      admins.mockRestore()
    }
  })
})

describe('Negocios con los datos de la demostración', () => {
  it('lista todos los negocios de ejemplo, con su módulo, su dueño, su estado y su suscripción', async () => {
    const t = texto(await tablero('negocios'))
    expect(t).not.toMatch(SIN_CARGAR)
    for (const n of reales) {
      expect(t, n.nombre).toContain(n.nombre)
      expect(t, n.nombre).toContain(`${n.subdominio}.orbita.site`)
      expect(t, n.nombre).toContain(n.propietario.email)
    }
    for (const n of NEGOCIOS_DE_EJEMPLO.filter((x) => x.dePrueba)) expect(t).not.toContain(n.nombre)
    expect(t).toContain(`Reales · ${reales.length}`)
    expect(t).toContain('De prueba · 2')
    expect(t).toMatch(/Todos Tienda ?9 Turnos ?3 Alquileres ?2 Gimnasio ?2 POS ?0/)
    expect(t).toContain(`${reales.length} negocios`)
    expect(t).toContain('lapacho-deco-ejemplo.orbita.site · lapachodeco.ejemplo.com')
    for (const palabra of ['Activo', 'Pausado', 'Borrador', 'Al día', 'Pago vencido', 'Suspendida', 'Cortesía', 'Sin suscripción']) expect(t, palabra).toContain(palabra)
    expect(estado.red).toEqual([])
  })
})

describe('la ficha de un negocio con los datos de la demostración', () => {
  it('todas las fichas se dibujan enteras', async () => {
    for (const n of NEGOCIOS_DE_EJEMPLO) {
      estado.pedidos.clear()
      const t = texto(await ficha(n.id))
      expect(t, n.nombre).not.toMatch(SIN_CARGAR)
      expect(t, n.nombre).toContain(n.nombre)
      expect(t, n.nombre).toContain(`${n.subdominio}.orbita.site`)
      for (const titulo of ['Ventas totales', 'Pedidos y clientes nuevos por día', 'Ventas por día', 'Suscripción', 'Catálogo', 'Reseñas de clientes', 'Equipo', 'Dominios propios', 'Cómo te ve Google']) {
        expect(t, `${n.nombre}: ${titulo}`).toContain(titulo)
      }
      expect(t, n.nombre).toContain(n.propietario.email)
      for (const p of n.catalogo) expect(t, `${n.nombre}: ${p.nombre}`).toContain(p.nombre)
      for (const r of n.resenas) expect(t, n.nombre).toContain(r.texto)
      expect(t, n.nombre).not.toContain('No se pudo consultar Search Console')
    }
    expect(estado.red).toEqual([])
  })

  it('una tienda que vende: sus números, su plan, sus pagos, su dominio y cómo la ve Google', async () => {
    const t = texto(await ficha('demo-lapacho-deco'))
    expect(t).toMatch(/Hogar \/ Deco \/ Bazar · dado de alta el \d{2}\/\d{2}\/\d{4}/)
    expect(t).toMatch(/Ventas totales \$\s?48\.856\.800/)
    expect(t).toMatch(/Pedidos totales 1\.289 96 en los últimos 30 días/)
    expect(t).toMatch(/\$\s?21\.700 por mes, plan Inicial Estado Al día Pago al día hasta el \d{2}\/\d{2}\/\d{4}/)
    expect(t).toContain('Últimos pagos')
    expect((t.match(/Aprobado/g) ?? []).length).toBe(5)
    expect(t).toContain('Copiar link de pago')
    expect(t).toMatch(/Almohadón de lino 45×45 Textiles Publicado \$\s?18\.900 24/)
    expect(t).toContain('Lucía M. sobre Manta tejida de algodón')
    expect(t).toMatch(/Marisol Quintana marisol\.quintana@ejemplo\.com Dueño IR Ignacio Rolón ignacio\.rolon@ejemplo\.com Empleado/)
    expect(t).toMatch(/lapachodeco\.ejemplo\.com Vendido · vence \d{2}\/\d{2}\/\d{4} Activo/)
    expect(t).toMatch(/lapachodeco\.ejemplo\.com Dominio propio · Sitemap enviado el \d{2}\/\d{2}\/\d{4} Verificado/)
    expect(t).toMatch(/La portada está en el índice de Google Portada · Enviada e indexada/)
    expect(t).toMatch(/Clics desde Google \d+ Veces que apareció [\d.]+ Clics sobre apariciones [\d,]+% Posición media [\d,]+/)
    expect(t).toMatch(/Búsqueda Clics Apariciones Posición lapacho deco \d+ \d+ 1,2/)
    expect(t).toMatch(/Página Clics Apariciones \/ \d+ [\d.]+ \/catalogo \d+/)
    expect(t).toContain('Enviar a Google')
    // Las acciones están a la vista: en la demostración se leen, y al tocarlas contestan que ahí no se cambia nada.
    for (const boton of ['Marcar como de prueba', 'Ocultar de Google y del directorio', 'Suspender negocio', 'Ceder licencia de cortesía']) expect(t).toContain(boton)
  })

  it('un negocio de Turnos: sin pedidos, con sus clientes y su plan por tamaño', async () => {
    const t = texto(await ficha('demo-don-aurelio'))
    expect(t).toContain('Turnos · Barbería · dado de alta el')
    expect(t).toMatch(/Pedidos totales 0 0 en los últimos 30 días/)
    expect(t).toMatch(/Clientes 356\b/)
    expect(t).toMatch(/\$\s?31\.900 por mes, plan Inicial · Turnos Equipo \+ Avanzado/)
    expect(t).toContain('Todavía no cargó ningún producto.')
    expect(t).toContain('Todavía nadie dejó una reseña.')
    expect(t).toContain('barbería con turno')
  })

  it('una cortesía, un pago vencido, un pausado, un oculto y un borrador se leen como lo que son', async () => {
    const cortesia = texto(await ficha('demo-mburucuya'))
    expect(cortesia).toMatch(/\$\s?0 por mes, plan Estándar Estado Al día Cortesía Cortesía hasta el \d{2}\/\d{2}\/\d{4}/)
    expect(cortesia).toContain('Cortesía: Clienta fundadora: seis meses de cortesía, la cedió Tomás Aguirre')
    expect(cortesia).toContain('Modificar cortesía')
    expect(cortesia).toMatch(/Qué hicimos con este negocio.*Ceder cortesía Por Tomás Aguirre/)

    const vencido = texto(await ficha('demo-tres-bulones'))
    expect(vencido).toMatch(/plan Inicial Estado Pago vencido/)
    expect(vencido).toContain('Falló el cobro')

    const pausado = texto(await ficha('demo-pedal-rojo'))
    expect(pausado).toContain('Pausado')
    expect(pausado).toContain('Reactivar negocio')
    expect(pausado).toMatch(/plan Inicial Estado Suspendida/)
    expect(pausado).toMatch(/Suspender negocio Por Tomás Aguirre/)

    const oculto = texto(await ficha('demo-arroyo-dormido'))
    expect(oculto).toContain('Oculta de Google y del directorio (sigue en línea y vendiendo): Piloto de Alquileres, todavía sin salir a los buscadores')
    expect(oculto).toContain('Volver a mostrar en Google')
    expect(oculto).toContain('Sitemap sin enviar')

    const borrador = texto(await ficha('demo-la-tranquera'))
    expect(borrador).toContain('Borrador')
    expect(borrador).toContain('Este negocio todavía no tiene ninguna suscripción.')
    expect(borrador).toContain('Google todavía no tiene datos de la portada')

    const sinVerificar = texto(await ficha('demo-tinta-guarani'))
    expect(sinVerificar).toContain('Sin verificar')
    expect(sinVerificar).toContain('El dominio propio todavía no está verificado en Search Console')

    const dePrueba = texto(await ficha('demo-pruebas-tienda'))
    expect(dePrueba).toContain('De prueba')
    expect(dePrueba).toContain('Marcar como real')
  })

  it('un negocio que no es de ejemplo no se abre: la pantalla dice que no lo pudo cargar', async () => {
    const t = texto(await ficha('3f2b6c1e-0000-4000-8000-000000000000'))
    expect(t).toContain('No se pudo cargar el negocio.')
    expect(estado.red).toEqual([])
  })
})

describe('Soporte con los datos de la demostración', () => {
  it('abre en las consultas abiertas, con sus contadores y lo que opinan del manual', async () => {
    const t = texto(await tablero('soporte'))
    expect(t).not.toMatch(SIN_CARGAR)
    // Los tres números de arriba y los de las pestañas del filtro.
    expect(t).toMatch(/Abiertas 3 .*Respondidas 3 .*Cerradas 2 /)
    expect(t).toMatch(/Abiertas ?3 Respondidas ?3 Cerradas ?2 Todas ?8/)
    const abiertas = CONSULTAS_DE_EJEMPLO.filter((c) => c.estado === 'OPEN')
    for (const c of abiertas) {
      expect(t, c.asunto).toContain(`#${c.numero}`)
      expect(t, c.asunto).toContain(c.asunto)
    }
    for (const c of CONSULTAS_DE_EJEMPLO.filter((x) => x.estado !== 'OPEN')) expect(t, c.asunto).not.toContain(c.asunto)
    // La más nueva es de hace un rato: «hoy 10:25» (o «ayer», si la prueba corre pasada la medianoche).
    expect(t).toMatch(/Las fotos nuevas no se ven en la tienda #48 Marisol Quintana · Hola\. Ayer cambié .* Lapacho Deco lapacho-deco-ejemplo\.orbita\.site Problema técnico .*Abierta (hoy \d{2}:\d{2}|ayer)/)
    // En la que el negocio volvió a escribir, la última palabra es suya (sin el "Órbita:" adelante).
    expect(t).toContain('#46 Elena Vera · Listo, anoche cargué el CNAME')
    expect(t).toContain(`1–${abiertas.length} de ${abiertas.length}`)
    // El manual: capítulos con su título, votos y comentarios de negocios de ejemplo.
    expect(t).toMatch(/Qué dice el manual.*Productos 14 3 82% útil/)
    expect(t).toContain('Yerbal Almacén Natural')
    expect(t).toContain('Con el paso a paso del Excel cargué todo en una tarde.')
    expect(estado.red).toEqual([])
  })
})

describe('«Notificaciones» con los datos de la demostración', () => {
  it('las que llegaron, por día, y cada una con su hora', async () => {
    const t = texto(await pintar(createElement(AvisosRecibidos, { onAbrir: () => {} })))
    expect(t).not.toMatch(SIN_CARGAR)
    expect(t).toMatch(/^ (Hoy|Ayer) /)
    expect(t).toMatch(/Consulta nueva #48 · Lapacho Deco «Las fotos nuevas no se ven en la tienda» \d{2}:\d{2}/)
    expect(t).toMatch(/Negocio nuevo: .+ Vino por la web\. Tienda, con los 25 días gratis\. \d{2}:\d{2}/)
    expect(estado.red).toEqual([])
  })

  it('elegir cuáles, y ocultar los montos y los mensajes', async () => {
    const html = await pintar(createElement(AjustesDeAvisos))
    const interruptores = [...html.matchAll(/role="switch" aria-checked="(true|false)"[\s\S]*?<\/button>/g)].map((m) => [texto(m[0]).replace(/^[^>]*> /, '').trim().slice(0, 24), m[1]])
    expect(interruptores).toEqual([['Consultas de soporte Las', 'true'], ['Clientes nuevos Se regis', 'true'], ['Ocultar montos y mensaje', 'false']])
    expect(estado.red).toEqual([])
  })

  it('con una API que todavía no lo tiene, lo dice; si falla, deja reintentar', async () => {
    const mios = vi.spyOn(platformApi, 'misAvisos').mockRejectedValue(new PlatformApiError(404, 'Platform API 404'))
    const recibidas = vi.spyOn(platformApi, 'avisosRecibidos').mockRejectedValue(new PlatformApiError(500, 'Platform API 500'))
    try {
      expect(texto(await pintar(createElement(AjustesDeAvisos)))).toMatch(/Esta parte todavía no está disponible\. +Reintentar/)
      expect(texto(await pintar(createElement(AvisosRecibidos, { onAbrir: () => {} })))).toMatch(/No se pudieron cargar tus notificaciones\. +Reintentar/)
    } finally {
      mios.mockRestore()
      recibidas.mockRestore()
    }
  })
})
