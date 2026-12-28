import { beforeEach, describe, expect, it } from 'vitest'
import type {
  AdminSupportDetail, AvisoRecibido, BusinessDetail, BusinessList, BusinessProductRow, BusinessReviewRow, BusinessSeriesPoint, GoogleResumen,
  GrowthPoint, MisAvisos, Overview, RevenuePoint, SubscriptionListRow, SupportList, SupportSummary,
} from '../../api'
import { rutaDeAviso } from '@/lib/app/destino'
import { _reiniciarAvisosDeEjemplo } from '../avisos'
import { NEGOCIOS_DE_EJEMPLO } from '../datos'
import {
  NO_ESTA_EN_LA_DEMO, NO_SE_CAMBIA_EN_LA_DEMO, RUTAS_DE_LA_DEMO, SIEMPRE_A_LA_API, resolverDemo, type MetodoDemo,
} from '../resolver'
import { _reiniciarSoporteDeEjemplo } from '../soporte'

// El resolvedor de la demostración: lo que contesta en lugar de la API cuando entra
// la cuenta que revisan Apple y Google. Se prueba como lo usa el cliente de
// plataforma: con el método y la ruta, y mirando que lo que devuelve se sostenga
// entre pantallas (el resumen cuenta lo mismo que la lista, y la ficha lo mismo
// que su gráfico).

const AHORA = new Date('2026-12-23T15:00:00.000Z')
const DIA = 86_400_000

function pedir<T>(ruta: string, metodo: MetodoDemo = 'GET', cuerpo?: unknown, ahora: Date = AHORA): T {
  const r = resolverDemo(metodo, ruta, cuerpo, ahora)
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${r.mensaje}`)
  return r.datos as T
}
const falla = (ruta: string, metodo: MetodoDemo = 'GET', cuerpo?: unknown) => {
  const r = resolverDemo(metodo, ruta, cuerpo, AHORA)
  if (r.ok) throw new Error(`${metodo} ${ruta} contestó datos`)
  return { status: r.status, mensaje: r.mensaje }
}
const suma = <T,>(items: T[], de: (x: T) => number) => items.reduce((total, x) => total + de(x), 0)

beforeEach(() => {
  _reiniciarSoporteDeEjemplo()
  _reiniciarAvisosDeEjemplo()
})

describe('qué contesta la demostración', () => {
  it('estas rutas y ninguna más', () => {
    expect(RUTAS_DE_LA_DEMO).toEqual([
      'GET /platform/overview',
      'GET /platform/growth-series',
      'GET /platform/revenue-series',
      'GET /platform/subscriptions',
      'GET /platform/businesses',
      'GET /platform/businesses/:id',
      'GET /platform/businesses/:id/series',
      'GET /platform/businesses/:id/products',
      'GET /platform/businesses/:id/reviews',
      'GET /platform/businesses/:id/search-console',
      'GET /platform/subscriptions/:id/link-de-pago',
      'GET /platform/support',
      'GET /platform/support/summary',
      'GET /platform/support/:id',
      'POST /platform/support/:id/reply',
      'PUT /platform/support/:id/status',
      'GET /platform/me/avisos',
      'GET /platform/me/avisos/recibidos',
      'PUT /platform/me/avisos',
    ])
  })

  it('un GET que no conoce da 404: no inventa una respuesta con la forma equivocada', () => {
    for (const ruta of ['/platform/admins', '/platform/logs?limit=50', '/platform/orbi/estado', '/platform/domains', '/platform/business-contacts', '/platform/costs/overview?months=3', '/platform/businesses/demo-yerbal/otra-cosa', '/auth/me', '/platform']) {
      expect(falla(ruta)).toEqual({ status: 404, mensaje: NO_ESTA_EN_LA_DEMO })
    }
  })

  it('un negocio o una consulta que no son de ejemplo no existen', () => {
    for (const sufijo of ['', '/series?days=30', '/products', '/reviews', '/search-console']) {
      expect(falla(`/platform/businesses/3f2b6c1e-0000-4000-8000-000000000000${sufijo}`)).toEqual({ status: 404, mensaje: 'Negocio no encontrado' })
    }
    expect(falla('/platform/support/otra')).toEqual({ status: 404, mensaje: 'Consulta no encontrada' })
  })

  it('todo cambio que no sea de Soporte ni de «Notificaciones» da 403 con un mensaje para leer', () => {
    const negocio = NEGOCIOS_DE_EJEMPLO[0].id
    const cambios: [MetodoDemo, string, unknown?][] = [
      ['POST', `/platform/businesses/${negocio}/suspend`, { reason: 'x' }],
      ['POST', `/platform/businesses/${negocio}/reactivate`],
      ['POST', `/platform/businesses/${negocio}/mark-test`],
      ['POST', `/platform/businesses/${negocio}/unmark-test`],
      ['POST', `/platform/businesses/${negocio}/hide-from-search`, { reason: 'x' }],
      ['POST', `/platform/businesses/${negocio}/show-in-search`],
      ['POST', `/platform/businesses/${negocio}/search-console/sync`],
      ['POST', `/platform/subscriptions/${negocio}/grant-comp`, { currentPeriodEnd: AHORA.toISOString(), grantReason: 'x' }],
      ['PUT', `/platform/subscriptions/${negocio}/comp`, { currentPeriodEnd: AHORA.toISOString() }],
      ['POST', '/platform/admins', { name: 'x', email: 'x@ejemplo.com', role: 'SUPERADMIN' }],
      ['DELETE', '/platform/admins/1'],
      ['PATCH', '/platform/marketing/leads/1', {}],
      ['PUT', '/platform/plan-prices', {}],
      ['POST', '/platform/orbi/mantenimiento', {}],
      // Las rutas de lectura no aceptan otro método, ni las de Soporte uno que no sea el suyo.
      ['POST', '/platform/overview'],
      ['DELETE', `/platform/businesses/${negocio}`],
      ['DELETE', '/platform/support/demo-consulta-48'],
      ['PUT', '/platform/support/demo-consulta-48/reply', { message: 'Una respuesta larga' }],
      ['POST', '/otra/cosa'],
    ]
    for (const [metodo, ruta, cuerpo] of cambios) {
      expect(falla(ruta, metodo, cuerpo), `${metodo} ${ruta}`).toEqual({ status: 403, mensaje: NO_SE_CAMBIA_EN_LA_DEMO })
    }
    expect(NO_SE_CAMBIA_EN_LA_DEMO).toBe('Esto no se puede cambiar en la demostración.')
  })

  it('el link de pago no se arma: es un GET, pero es para cobrarle a un negocio', () => {
    expect(falla(`/platform/subscriptions/${NEGOCIOS_DE_EJEMPLO[0].id}/link-de-pago`)).toEqual({ status: 403, mensaje: 'En la demostración no se generan links de pago.' })
  })

  it('cambiar la contraseña no lo contesta la demostración: el cliente lo manda a la API de verdad', () => {
    expect(SIEMPRE_A_LA_API).toBe('/platform/me/change-password')
    expect(RUTAS_DE_LA_DEMO.some((r) => r.includes('change-password'))).toBe(false)
  })
})

describe('Resumen', () => {
  const resumen = pedir<Overview>('/platform/overview')
  const reales = NEGOCIOS_DE_EJEMPLO.filter((n) => !n.dePrueba)

  it('cuenta los mismos negocios que muestra la lista, con los de prueba aparte', () => {
    const lista = pedir<BusinessList>('/platform/businesses?tipo=reales&limit=100')
    expect(resumen.businesses.total).toBe(lista.total)
    expect(resumen.businesses.total).toBe(reales.length)
    expect(resumen.businesses.active + resumen.businesses.paused + resumen.businesses.draft).toBe(resumen.businesses.total)
    for (const estado of ['active', 'paused', 'draft'] as const) {
      expect(resumen.businesses[estado]).toBe(lista.data.filter((b) => b.status === estado).length)
    }
    expect(resumen.businesses.test).toBe(lista.tipos.pruebas)
    expect(suma(Object.values(resumen.businesses.byMode), (n) => n)).toBe(resumen.businesses.total)
    expect(suma(resumen.businesses.byIndustry, (r) => r.count)).toBe(resumen.businesses.total)
    // De mayor a menor, como los manda la API.
    const cantidades = resumen.businesses.byIndustry.map((r) => r.count)
    expect(cantidades).toEqual([...cantidades].sort((a, b) => b - a))
    expect(resumen.domains.subdomainsInUse).toBe(resumen.businesses.total)
    expect(resumen.generatedAt).toBe(AHORA.toISOString())
  })

  it('la facturación mensual es la suma de las suscripciones pagas al día, que son «los que más facturan»', () => {
    const subs = pedir<SubscriptionListRow[]>('/platform/subscriptions')
    const pagasAlDia = subs.filter((s) => s.status === 'ACTIVE' && s.origin === 'PAID')
    expect(pagasAlDia.length).toBeGreaterThanOrEqual(5)
    expect(resumen.subscriptions.mrr).toBe(suma(pagasAlDia, (s) => s.amount))
    expect(resumen.subscriptions.currency).toBe('ARS')
    expect(suma(Object.values(resumen.subscriptions.byStatus), (n) => n)).toBe(subs.length)
    expect(suma(Object.values(resumen.subscriptions.byOrigin), (n) => n)).toBe(subs.length)
    // Cada fila trae su negocio (la tabla muestra el nombre) y ninguno es de prueba.
    for (const s of subs) {
      expect(s.business).toEqual({ id: s.businessId, name: expect.any(String), subdomain: expect.any(String) })
      expect(reales.map((n) => n.id)).toContain(s.businessId)
    }
    // Una cortesía no se cobra.
    for (const s of subs.filter((x) => x.origin === 'COMP')) expect(s.amount).toBe(0)
  })

  it('los gráficos tienen un punto por día para cualquier rango, y terminan hoy', () => {
    for (const dias of [7, 30, 90, 180]) {
      for (const ruta of ['growth-series', 'revenue-series']) {
        const { series } = pedir<{ series: { date: string }[] }>(`/platform/${ruta}?days=${dias}`)
        expect(series).toHaveLength(dias)
        expect(series[dias - 1].date).toBe('2026-12-23')
        expect(series[0].date).toBe(new Date(AHORA.getTime() - (dias - 1) * DIA).toISOString().slice(0, 10))
      }
    }
    // Sin `days` son 30, igual que la API.
    expect(pedir<{ series: unknown[] }>('/platform/growth-series').series).toHaveLength(30)
    expect(pedir<{ series: unknown[] }>('/platform/revenue-series?days=cualquiera').series).toHaveLength(30)
  })

  it('las altas del gráfico son los negocios que la lista dice que se anotaron en esos días', () => {
    const altas30 = pedir<{ series: GrowthPoint[] }>('/platform/growth-series?days=30').series
    expect(suma(altas30, (p) => p.businesses)).toBe(resumen.businesses.newLast30Days)
    for (const dias of [7, 30, 90, 180]) {
      const { series } = pedir<{ series: GrowthPoint[] }>(`/platform/growth-series?days=${dias}`)
      expect(suma(series, (p) => p.businesses)).toBe(reales.filter((n) => n.creadoHace < dias).length)
      // En cualquier rango se ve algo: ni el de 7 días queda en cero.
      expect(suma(series, (p) => p.businesses)).toBeGreaterThan(0)
      expect(suma(series, (p) => p.subscriptions)).toBeGreaterThan(0)
    }
  })

  it('los ingresos son los cobros aprobados que figuran en la ficha de cada negocio', () => {
    const { series } = pedir<{ series: RevenuePoint[] }>('/platform/revenue-series?days=180')
    const desde = AHORA.getTime() - 179 * DIA
    let cobrado = 0
    for (const n of reales) {
      const ficha = pedir<BusinessDetail>(`/platform/businesses/${n.id}`)
      for (const p of ficha.subscription?.payments ?? []) {
        if (p.status === 'APPROVED' && p.paidAt && Date.parse(p.paidAt) >= desde) cobrado += p.amount
      }
    }
    expect(suma(series, (p) => p.amount)).toBe(cobrado)
    expect(cobrado).toBeGreaterThan(0)
    // En un mes, cada suscripción paga al día se cobró una vez: da la facturación mensual.
    expect(suma(pedir<{ series: RevenuePoint[] }>('/platform/revenue-series?days=30').series, (p) => p.amount)).toBe(resumen.subscriptions.mrr)
    expect(suma(pedir<{ series: RevenuePoint[] }>('/platform/revenue-series?days=7').series, (p) => p.amount)).toBeGreaterThan(0)
  })

  it('hay un dominio por vencer, que es uno comprado', () => {
    expect(resumen.domains.expiringSoon).toBe(1)
    expect(resumen.domains.customBySource.PURCHASED).toBeGreaterThanOrEqual(1)
  })
})

describe('Negocios', () => {
  it('la lista viene con la forma de la API, los más nuevos primero', () => {
    const lista = pedir<BusinessList>('/platform/businesses?search=&tipo=reales&limit=50')
    expect(lista.page).toBe(1)
    expect(lista.limit).toBe(50)
    expect(lista.data).toHaveLength(lista.total)
    const fechas = lista.data.map((b) => b.createdAt)
    expect(fechas).toEqual([...fechas].sort().reverse())
    for (const b of lista.data) {
      expect(Object.keys(b).sort()).toEqual(['counts', 'createdAt', 'customDomain', 'esPrueba', 'id', 'industry', 'mode', 'modulo', 'name', 'owner', 'status', 'subdomain', 'subscription'])
      expect(b.esPrueba).toBe(false)
      expect(b.owner).toEqual({ name: expect.any(String), email: expect.stringMatching(/@ejemplo\.com$/), lastAccessAt: b.owner!.lastAccessAt === null ? null : expect.any(String) })
      expect(Object.keys(b.counts).sort()).toEqual(['customers', 'orders', 'products'])
      if (b.subscription) expect(Object.keys(b.subscription).sort()).toEqual(['amount', 'currentPeriodEnd', 'origin', 'plan', 'status'])
    }
  })

  it('separa los reales de los de prueba, y dice cuántos hay de cada uno', () => {
    const reales = pedir<BusinessList>('/platform/businesses?tipo=reales&limit=50')
    const pruebas = pedir<BusinessList>('/platform/businesses?tipo=pruebas&limit=50')
    expect(reales.tipos).toEqual(pruebas.tipos)
    expect(reales.total).toBe(reales.tipos.reales)
    expect(pruebas.total).toBe(pruebas.tipos.pruebas)
    expect(pruebas.total).toBeGreaterThan(0)
    expect(pruebas.data.every((b) => b.esPrueba)).toBe(true)
    // Sin `tipo` son los reales: los de prueba no se mezclan si nadie los pide.
    expect(pedir<BusinessList>('/platform/businesses').total).toBe(reales.total)
  })

  it('filtra por módulo y cuenta cuántos hay de cada uno dentro del tipo elegido', () => {
    const todos = pedir<BusinessList>('/platform/businesses?tipo=reales&limit=50')
    expect(todos.modulos.POS).toBe(0)
    expect(suma(Object.values(todos.modulos), (n) => n)).toBe(todos.total)
    for (const modulo of ['TIENDA', 'TURNOS', 'ALQUILERES', 'GIMNASIO', 'POS'] as const) {
      const lista = pedir<BusinessList>(`/platform/businesses?tipo=reales&modulo=${modulo}&limit=50`)
      expect(lista.total).toBe(todos.modulos[modulo])
      expect(lista.data.every((b) => b.modulo === modulo)).toBe(true)
      // Los contadores no cambian con el filtro de módulo ni con el buscador.
      expect(lista.modulos).toEqual(todos.modulos)
    }
    expect(pedir<BusinessList>('/platform/businesses?tipo=pruebas&limit=50').modulos).not.toEqual(todos.modulos)
  })

  it('busca por nombre, dirección web o rubro, sin fijarse en mayúsculas ni tildes', () => {
    const buscar = (texto: string) => pedir<BusinessList>(`/platform/businesses?search=${encodeURIComponent(texto)}&tipo=reales&limit=50`)
    expect(buscar('lapacho').data.map((b) => b.name)).toEqual(['Lapacho Deco'])
    expect(buscar('  BARBERIA ').data.map((b) => b.name)).toEqual(['Barbería Don Aurelio'])
    expect(buscar('tres-bulones').data.map((b) => b.name)).toEqual(['Ferretería Tres Bulones'])
    expect(buscar('dietética').total).toBe(2)
    expect(buscar('no existe').data).toEqual([])
    expect(buscar('no existe').total).toBe(0)
    // Con el buscador, los contadores de módulo siguen siendo los del tipo entero.
    expect(suma(Object.values(buscar('lapacho').modulos), (n) => n)).toBe(buscar('').total)
  })

  it('pagina, y filtra por estado, modo y suscripción como la lista de verdad', () => {
    const total = pedir<BusinessList>('/platform/businesses?limit=100').total
    const primera = pedir<BusinessList>('/platform/businesses?limit=5&page=1')
    const segunda = pedir<BusinessList>('/platform/businesses?limit=5&page=2')
    expect(primera.data).toHaveLength(5)
    expect(primera.total).toBe(total)
    expect(segunda.page).toBe(2)
    expect(primera.data.map((b) => b.id)).not.toContain(segunda.data[0].id)
    expect(pedir<BusinessList>('/platform/businesses?limit=5&page=99').data).toEqual([])
    // Sin `limit` son 20, como en la API.
    expect(pedir<BusinessList>('/platform/businesses').limit).toBe(20)

    expect(pedir<BusinessList>('/platform/businesses?status=paused').data.every((b) => b.status === 'paused')).toBe(true)
    expect(pedir<BusinessList>('/platform/businesses?mode=SHOWCASE').data.every((b) => b.mode === 'SHOWCASE')).toBe(true)
    expect(pedir<BusinessList>('/platform/businesses?subscription=NONE').data.every((b) => b.subscription === null)).toBe(true)
    expect(pedir<BusinessList>('/platform/businesses?subscription=PAST_DUE').data.map((b) => b.subscription?.status)).toEqual(['PAST_DUE'])
  })
})

describe('la ficha de un negocio', () => {
  it('todos los negocios de la lista tienen ficha, catálogo, reseñas, gráfico y «Cómo te ve Google»', () => {
    for (const tipo of ['reales', 'pruebas']) {
      for (const fila of pedir<BusinessList>(`/platform/businesses?tipo=${tipo}&limit=50`).data) {
        const ficha = pedir<BusinessDetail>(`/platform/businesses/${fila.id}`)
        expect(Object.keys(ficha).sort()).toEqual([
          'activity', 'branches', 'createdAt', 'customDomains', 'description', 'hiddenFromSearch', 'hiddenFromSearchReason', 'id', 'industry',
          'isDemo', 'isTest', 'metrics', 'mode', 'name', 'status', 'subdomain', 'subrubros', 'subscription', 'team',
        ])
        // Lo que dice la ficha es lo que decía su fila.
        expect({ name: ficha.name, status: ficha.status, subdomain: ficha.subdomain, industry: ficha.industry, mode: ficha.mode, createdAt: ficha.createdAt })
          .toEqual({ name: fila.name, status: fila.status, subdomain: fila.subdomain, industry: fila.industry, mode: fila.mode, createdAt: fila.createdAt })
        expect(ficha.isTest).toBe(fila.esPrueba)
        expect(ficha.metrics.products).toBe(fila.counts.products)
        expect(ficha.metrics.orders).toBe(fila.counts.orders)
        expect(ficha.metrics.customers).toBe(fila.counts.customers)
        expect(ficha.subscription?.status ?? null).toBe(fila.subscription?.status ?? null)
        expect(ficha.subscription?.currentPeriodEnd ?? null).toBe(fila.subscription?.currentPeriodEnd ?? null)
        expect(ficha.customDomains[0]?.domain ?? null).toBe(fila.customDomain)
        // El equipo empieza por el propietario, que es el de la lista.
        expect(ficha.team[0]).toMatchObject({ name: fila.owner!.name, email: fila.owner!.email, role: 'owner' })
        expect(Array.isArray(ficha.subrubros)).toBe(true)

        const productos = pedir<{ data: BusinessProductRow[] }>(`/platform/businesses/${fila.id}/products`).data
        expect(productos).toHaveLength(ficha.metrics.products)
        for (const p of productos) expect(Object.keys(p).sort()).toEqual(['basePrice', 'categoryName', 'id', 'name', 'status', 'totalStock'])
        const resenas = pedir<{ data: BusinessReviewRow[] }>(`/platform/businesses/${fila.id}/reviews`).data
        for (const r of resenas) {
          expect(Object.keys(r).sort()).toEqual(['createdAt', 'customerName', 'id', 'isVerified', 'productName', 'status', 'text'])
          expect(productos.map((p) => p.name)).toContain(r.productName)
        }
        expect(resenas.map((r) => r.createdAt)).toEqual(resenas.map((r) => r.createdAt).sort().reverse())

        const google = pedir<GoogleResumen>(`/platform/businesses/${fila.id}/search-console`)
        expect(Object.keys(google).sort()).toEqual(['aviso', 'configurado', 'consultas', 'dominioPropio', 'errores', 'inicio', 'origen', 'paginas', 'periodo', 'propiedad', 'rendimiento', 'sitemapSubdominioAt'])
        expect(google.configurado).toBe(true)
        if (google.rendimiento) {
          expect(google.rendimiento.ctr).toBeCloseTo(google.rendimiento.clics / google.rendimiento.impresiones)
          expect(suma(google.consultas, (c) => c.clics)).toBeLessThanOrEqual(google.rendimiento.clics)
          expect(suma(google.paginas, (p) => p.clics)).toBeLessThanOrEqual(google.rendimiento.clics)
          for (const p of google.paginas) expect(p.url.startsWith(google.origen!)).toBe(true)
        }
      }
    }
  })

  it('los números de la ficha salen de su gráfico: «últimos 30 días» es la suma de los 30 puntos', () => {
    for (const n of NEGOCIOS_DE_EJEMPLO) {
      const { metrics } = pedir<BusinessDetail>(`/platform/businesses/${n.id}`)
      const { series } = pedir<{ series: BusinessSeriesPoint[] }>(`/platform/businesses/${n.id}/series?days=30`)
      expect(series).toHaveLength(30)
      expect(suma(series, (p) => p.orders)).toBe(metrics.ordersLast30Days)
      expect(suma(series, (p) => p.sales)).toBe(metrics.salesLast30Days)
      // Y el total de siempre, del gráfico desde el día del alta.
      const todo = pedir<{ series: BusinessSeriesPoint[] }>(`/platform/businesses/${n.id}/series?days=${Math.min(n.creadoHace + 1, 366)}`).series
      if (n.creadoHace < 366) {
        expect(suma(todo, (p) => p.orders)).toBe(metrics.orders)
        expect(suma(todo, (p) => p.sales)).toBe(metrics.salesAllTime)
        expect(suma(todo, (p) => p.newCustomers)).toBe(metrics.customers)
      }
      expect(metrics.ordersLast30Days).toBeLessThanOrEqual(metrics.orders)
      expect(metrics.customers).toBeLessThanOrEqual(n.modulo === 'TIENDA' ? metrics.orders : metrics.customers)
    }
  })

  it('una tienda que vende tiene movimiento en cualquier rango; un borrador, ninguno', () => {
    for (const dias of [7, 30, 90, 180]) {
      const { series } = pedir<{ series: BusinessSeriesPoint[] }>(`/platform/businesses/demo-yerbal/series?days=${dias}`)
      expect(series).toHaveLength(dias)
      expect(series[dias - 1].date).toBe('2026-12-23')
      expect(suma(series, (p) => p.orders)).toBeGreaterThan(dias)
      expect(suma(series, (p) => p.sales)).toBeGreaterThan(0)
      for (const p of series) expect(p.orders === 0).toBe(p.sales === 0)
    }
    const borrador = pedir<BusinessDetail>('/platform/businesses/demo-la-tranquera')
    expect(borrador.status).toBe('draft')
    expect(borrador.metrics).toMatchObject({ orders: 0, salesAllTime: 0, customers: 0 })
    expect(borrador.subscription).toBeNull()
    // Turnos, Gimnasio y Alquileres no tienen pedidos: suman clientes.
    const barberia = pedir<BusinessDetail>('/platform/businesses/demo-don-aurelio')
    expect(barberia.metrics.orders).toBe(0)
    expect(barberia.metrics.customers).toBeGreaterThan(50)
    expect(barberia.subscription).toMatchObject({ turnosPlan: 'equipo', turnosAvanzado: true, amount: 31_900 })
  })

  it('la suscripción cuenta su historia: al día, con un cobro que falló, o de cortesía', () => {
    const alDia = pedir<BusinessDetail>('/platform/businesses/demo-lapacho-deco').subscription!
    expect(alDia).toMatchObject({ status: 'ACTIVE', origin: 'PAID', plan: 'starter', currency: 'ARS', grantReason: null, grantedBy: null })
    expect(Date.parse(alDia.currentPeriodEnd)).toBeGreaterThan(AHORA.getTime())
    expect(alDia.payments).toHaveLength(12)
    expect(alDia.payments.every((p) => p.status === 'APPROVED' && p.paidAt !== null && p.amount === alDia.amount)).toBe(true)
    // Del más nuevo al más viejo, un período pegado al otro.
    for (let i = 0; i < alDia.payments.length - 1; i++) expect(alDia.payments[i].periodStart).toBe(alDia.payments[i + 1].periodEnd)
    expect(alDia.payments[0].periodEnd).toBe(alDia.currentPeriodEnd)

    const vencida = pedir<BusinessDetail>('/platform/businesses/demo-tres-bulones').subscription!
    expect(vencida.status).toBe('PAST_DUE')
    expect(vencida.payments[0]).toMatchObject({ status: 'FAILED', paidAt: null })
    expect(vencida.payments[0].failedReason).toEqual(expect.any(String))
    expect(vencida.payments[1].status).toBe('APPROVED')
    // El período pago ya terminó, pero hace menos de una semana: sigue en los días de gracia.
    const vencioHace = (AHORA.getTime() - Date.parse(vencida.currentPeriodEnd)) / DIA
    expect(vencioHace).toBeGreaterThan(0)
    expect(vencioHace).toBeLessThan(7)

    const cortesia = pedir<BusinessDetail>('/platform/businesses/demo-mburucuya')
    expect(cortesia.subscription).toMatchObject({ status: 'ACTIVE', origin: 'COMP', plan: 'standard', amount: 0, payments: [] })
    expect(cortesia.subscription!.grantReason).toEqual(expect.any(String))
    expect(cortesia.subscription!.grantedBy).toEqual({ name: expect.any(String), email: expect.stringMatching(/@ejemplo\.com$/) })
    // Quien se la cedió figura en «Qué hicimos con este negocio».
    expect(cortesia.activity).toEqual([{ action: 'grant_comp', details: expect.any(Object), admin: cortesia.subscription!.grantedBy, createdAt: expect.any(String) }])
  })

  it('el pausado, el oculto y el de prueba se ven como tales', () => {
    const pausado = pedir<BusinessDetail>('/platform/businesses/demo-pedal-rojo')
    expect(pausado.status).toBe('paused')
    expect(pausado.subscription!.status).toBe('SUSPENDED')
    expect(pausado.activity.map((a) => a.action)).toEqual(['suspend_business'])
    // Desde que se pausó no vende.
    const { series } = pedir<{ series: BusinessSeriesPoint[] }>('/platform/businesses/demo-pedal-rojo/series?days=7')
    expect(suma(series, (p) => p.orders)).toBe(0)

    const oculto = pedir<BusinessDetail>('/platform/businesses/demo-arroyo-dormido')
    expect(oculto.hiddenFromSearch).toBe(true)
    expect(oculto.hiddenFromSearchReason).toEqual(expect.any(String))
    expect(pedir<GoogleResumen>('/platform/businesses/demo-arroyo-dormido/search-console').rendimiento).toBeNull()
    expect(pedir<BusinessDetail>('/platform/businesses/demo-lapacho-deco').hiddenFromSearch).toBe(false)

    const dePrueba = pedir<BusinessDetail>('/platform/businesses/demo-pruebas-tienda')
    expect(dePrueba.isTest).toBe(true)
    expect(dePrueba.isDemo).toBe(false)
  })

  it('«Cómo te ve Google» cubre sus tres casos: con datos, con el dominio sin verificar y sin publicar', () => {
    const conDatos = pedir<GoogleResumen>('/platform/businesses/demo-lapacho-deco/search-console')
    expect(conDatos.dominioPropio).toMatchObject({ domain: 'lapachodeco.ejemplo.com', estado: 'VERIFICADO' })
    expect(conDatos.origen).toBe('https://lapachodeco.ejemplo.com')
    expect(conDatos.periodo).toEqual({ desde: '2026-11-24', hasta: '2026-12-21' })
    expect(conDatos.rendimiento!.clics).toBeGreaterThan(0)
    expect(conDatos.consultas[0].consulta).toBe('lapacho deco')
    expect(conDatos.paginas[0].url).toBe('https://lapachodeco.ejemplo.com/')
    expect(conDatos.inicio!.veredicto).toBe('PASS')

    const sinVerificar = pedir<GoogleResumen>('/platform/businesses/demo-tinta-guarani/search-console')
    expect(sinVerificar.dominioPropio!.estado).toBe('PENDIENTE')
    expect(sinVerificar.aviso).toMatch(/todavía no está verificado/)
    expect(sinVerificar.rendimiento).toBeNull()

    const sinPublicar = pedir<GoogleResumen>('/platform/businesses/demo-raiz-viva/search-console')
    expect(sinPublicar).toMatchObject({ sitemapSubdominioAt: null, rendimiento: null, consultas: [], paginas: [] })
    expect(sinPublicar.inicio!.veredicto).toBeNull()

    const porSubdominio = pedir<GoogleResumen>('/platform/businesses/demo-yerbal/search-console')
    expect(porSubdominio.dominioPropio).toBeNull()
    expect(porSubdominio.origen).toBe('https://yerbal-almacen-ejemplo.orbita.site')
    expect(porSubdominio.sitemapSubdominioAt).toEqual(expect.any(String))
  })
})

describe('las fechas se calculan al pedirlas', () => {
  it('otro día, las mismas cuentas con las fechas corridas', () => {
    const otroDia = new Date('2027-03-02T09:30:00.000Z')
    const hoy = pedir<BusinessDetail>('/platform/businesses/demo-yerbal')
    const despues = pedir<BusinessDetail>('/platform/businesses/demo-yerbal', 'GET', undefined, otroDia)
    expect(despues.metrics).toEqual(hoy.metrics)
    expect(Date.parse(despues.createdAt) - Date.parse(hoy.createdAt)).toBe(otroDia.getTime() - AHORA.getTime())
    expect(Date.parse(despues.subscription!.currentPeriodEnd)).toBeGreaterThan(otroDia.getTime())

    const serie = pedir<{ series: BusinessSeriesPoint[] }>('/platform/businesses/demo-yerbal/series?days=7', 'GET', undefined, otroDia).series
    expect(serie[6].date).toBe('2027-03-02')
    expect(serie.map((p) => p.orders)).toEqual(pedir<{ series: BusinessSeriesPoint[] }>('/platform/businesses/demo-yerbal/series?days=7').series.map((p) => p.orders))
    expect(pedir<Overview>('/platform/overview', 'GET', undefined, otroDia).generatedAt).toBe(otroDia.toISOString())
  })

  it('sin pasarle la hora usa la de ahora', () => {
    const r = resolverDemo('GET', '/platform/overview')
    expect(r.ok).toBe(true)
    if (r.ok) expect(Math.abs(Date.parse((r.datos as Overview).generatedAt) - Date.now())).toBeLessThan(5_000)
  })
})

describe('Soporte', () => {
  const lista = (consulta = '') => pedir<SupportList>(`/platform/support${consulta}`)
  const resumen = () => pedir<SupportSummary>('/platform/support/summary')
  const abrir = (id: string) => pedir<AdminSupportDetail>(`/platform/support/${id}`)

  it('la lista trae primero las abiertas y, en cada estado, la de actividad más reciente arriba', () => {
    const { data, total, openCount, page, limit } = lista('?page=1&limit=20')
    expect(total).toBe(8)
    expect({ page, limit }).toEqual({ page: 1, limit: 20 })
    expect(data.map((c) => c.status)).toEqual(['OPEN', 'OPEN', 'OPEN', 'ANSWERED', 'ANSWERED', 'ANSWERED', 'CLOSED', 'CLOSED'])
    for (const estado of ['OPEN', 'ANSWERED', 'CLOSED']) {
      const fechas = data.filter((c) => c.status === estado).map((c) => c.lastMessageAt)
      expect(fechas).toEqual([...fechas].sort().reverse())
    }
    expect(openCount).toBe(3)
    for (const c of data) {
      expect(Object.keys(c).sort()).toEqual(['business', 'category', 'contact', 'createdAt', 'hasAccount', 'id', 'lastMessage', 'lastMessageAt', 'messagesCount', 'number', 'source', 'status', 'subject'])
      expect(c.lastMessage!.excerpt.length).toBeLessThanOrEqual(120)
      expect(c.lastMessage!.excerpt).not.toMatch(/\n/)
      expect(c.lastMessage!.createdAt).toBe(c.lastMessageAt)
      expect(Date.parse(c.createdAt)).toBeLessThanOrEqual(Date.parse(c.lastMessageAt))
    }
    // «Hace 2 horas»: la más nueva es de hoy.
    expect(AHORA.getTime() - Date.parse(data[0].lastMessageAt)).toBeLessThan(3 * 3_600_000)
  })

  it('el resumen cuenta lo mismo que la lista, y trae las opiniones del manual', () => {
    const r = resumen()
    expect({ open: r.open, answered: r.answered, closed: r.closed }).toEqual({ open: 3, answered: 3, closed: 2 })
    expect(r.open).toBe(lista().openCount)
    expect(r.open + r.answered + r.closed).toBe(lista().total)
    expect(r.manual.length).toBeGreaterThan(2)
    for (const capitulo of r.manual) {
      expect(Object.keys(capitulo).sort()).toEqual(['chapterId', 'comments', 'helpful', 'notHelpful'])
      for (const k of capitulo.comments) expect(Object.keys(k).sort()).toEqual(['businessName', 'comment', 'createdAt', 'helpful'])
    }
  })

  it('filtra por estado, categoría, con o sin cuenta, negocio y texto, y pagina', () => {
    expect(lista('?status=OPEN').data.every((c) => c.status === 'OPEN')).toBe(true)
    expect(lista('?status=OPEN').total).toBe(3)
    expect(lista('?status=CLOSED&category=FACTURACION').data.map((c) => c.number)).toEqual([42])
    expect(lista('?category=DOMINIO').data.map((c) => c.number)).toEqual([46])
    const sinCuenta = lista('?account=without').data
    expect(sinCuenta.map((c) => c.number)).toEqual([41])
    expect(sinCuenta[0]).toMatchObject({ source: 'LANDING', hasAccount: false, business: null, contact: { memberId: null } })
    expect(lista('?account=with').total).toBe(7)
    expect(lista('?businessId=demo-yerbal').data.map((c) => c.number)).toEqual([45])
    // Por asunto, por negocio y por quién escribió, sin fijarse en tildes.
    expect(lista('?q=dominio').data.map((c) => c.number)).toEqual([46])
    expect(lista('?q=ferreteria').data.map((c) => c.number)).toEqual([47])
    expect(lista(`?q=${encodeURIComponent('graciela.otano@')}`).data.map((c) => c.number)).toEqual([41])
    expect(lista('?q=nada+que+ver').total).toBe(0)
    // El contador de abiertas es de todo Soporte, no de la búsqueda.
    expect(lista('?status=CLOSED').openCount).toBe(3)

    const primera = lista('?limit=3&page=1')
    const tercera = lista('?limit=3&page=3')
    expect(primera.data).toHaveLength(3)
    expect(tercera.data).toHaveLength(2)
    expect(lista('?limit=3&page=4').data).toEqual([])
    expect(tercera.total).toBe(8)
  })

  it('la conversación trae el hilo en orden, con quién firma cada mensaje', () => {
    const c = abrir('demo-consulta-46')
    expect(c).toMatchObject({ number: 46, status: 'OPEN', category: 'DOMINIO', source: 'PANEL', hasAccount: true, contactPhone: null, messagesCount: 3 })
    expect(c.business).toEqual({ id: 'demo-tinta-guarani', name: 'Tinta Guaraní', subdomain: 'tinta-guarani-ejemplo' })
    expect(c.contact).toEqual({ name: 'Elena Vera', email: 'elena.vera@ejemplo.com', memberId: 'demo-tinta-guarani-m1' })
    expect(c.messages.map((m) => m.author)).toEqual(['MEMBER', 'ADMIN', 'MEMBER'])
    expect(c.messages.map((m) => m.createdAt)).toEqual(c.messages.map((m) => m.createdAt).sort())
    expect(c.messages[0]).toMatchObject({ authorName: 'Elena Vera', authorTitle: null, attachments: [] })
    expect(c.messages[1]).toMatchObject({ authorName: 'Paula Miño', authorTitle: 'Soporte' })
    expect(c.createdAt).toBe(c.messages[0].createdAt)
    expect(c.lastMessageAt).toBe(c.messages[2].createdAt)
    for (const m of c.messages) expect(Object.keys(m).sort()).toEqual(['attachments', 'author', 'authorName', 'authorTitle', 'body', 'createdAt', 'id'])

    // La que llegó por WhatsApp trae el teléfono; la del formulario de la web, a quien escribió.
    expect(abrir('demo-consulta-43')).toMatchObject({ source: 'WHATSAPP', contactPhone: '+54 9 11 0000-0142' })
    expect(abrir('demo-consulta-41')).toMatchObject({ source: 'LANDING', business: null, contact: { name: 'Graciela Otaño', memberId: null } })
  })

  it('responder suma el mensaje al hilo, deja la consulta respondida y la baja en la lista', () => {
    const antes = abrir('demo-consulta-48')
    expect(lista().data[0].id).toBe('demo-consulta-48')
    const despues = new Date(AHORA.getTime() + 60_000)

    const respondida = pedir<AdminSupportDetail>('/platform/support/demo-consulta-48/reply', 'POST', { message: '  Hola, Marisol. Probá recargar la tienda: las fotos ya están publicadas.  ' }, despues)
    expect(respondida.status).toBe('ANSWERED')
    expect(respondida.messagesCount).toBe(antes.messagesCount + 1)
    const nuevo = respondida.messages[respondida.messages.length - 1]
    expect(nuevo).toMatchObject({ author: 'ADMIN', authorName: 'Cuenta de demostración', authorTitle: null, body: 'Hola, Marisol. Probá recargar la tienda: las fotos ya están publicadas.', attachments: [], createdAt: despues.toISOString() })
    expect(respondida.lastMessageAt).toBe(despues.toISOString())

    // Lo que devuelve responder es lo que después dicen la conversación, la lista y los contadores.
    expect(abrir('demo-consulta-48')).toEqual(respondida)
    const fila = lista().data.find((c) => c.id === 'demo-consulta-48')!
    expect(fila).toMatchObject({ status: 'ANSWERED', messagesCount: antes.messagesCount + 1, lastMessage: { author: 'ADMIN', excerpt: 'Hola, Marisol. Probá recargar la tienda: las fotos ya están publicadas.' } })
    expect(lista('?status=OPEN').data.map((c) => c.id)).not.toContain('demo-consulta-48')
    // Es la respondida más reciente: queda primera entre las respondidas, debajo de las abiertas.
    expect(lista().data.map((c) => c.id).indexOf('demo-consulta-48')).toBe(2)
    expect(lista().openCount).toBe(2)
    expect(resumen()).toMatchObject({ open: 2, answered: 4, closed: 2 })
  })

  it('cerrar y reabrir cambia la conversación, la lista y los contadores', () => {
    const cerrada = pedir<AdminSupportDetail>('/platform/support/demo-consulta-47/status', 'PUT', { status: 'CLOSED' })
    expect(cerrada.status).toBe('CLOSED')
    expect(abrir('demo-consulta-47').status).toBe('CLOSED')
    expect(lista('?status=CLOSED').data.map((c) => c.number)).toContain(47)
    expect(resumen()).toMatchObject({ open: 2, answered: 3, closed: 3 })
    // Cerrar no toca el hilo ni la fecha de la última actividad.
    expect(cerrada.messagesCount).toBe(1)
    expect(Date.parse(cerrada.lastMessageAt)).toBeLessThan(AHORA.getTime())

    const reabierta = pedir<AdminSupportDetail>('/platform/support/demo-consulta-47/status', 'PUT', { status: 'OPEN' })
    expect(reabierta.status).toBe('OPEN')
    expect(resumen()).toMatchObject({ open: 3, answered: 3, closed: 2 })

    // Responder una cerrada la deja como respondida (lo dice la propia pantalla).
    const yaCerrada = pedir<AdminSupportDetail>('/platform/support/demo-consulta-42/reply', 'POST', { message: 'Cualquier otra cosa, escribinos.' })
    expect(yaCerrada.status).toBe('ANSWERED')
    expect(resumen()).toMatchObject({ open: 3, answered: 4, closed: 1 })
  })

  it('valida lo mismo que la API: la respuesta de 10 a 5000 caracteres, y solo cerrar o reabrir', () => {
    for (const cuerpo of [undefined, null, {}, { message: '' }, { message: 'corta' }, { message: '   nueve    ' }, { message: 42 }, { message: 'x'.repeat(5001) }]) {
      expect(falla('/platform/support/demo-consulta-48/reply', 'POST', cuerpo).status, JSON.stringify(cuerpo)?.slice(0, 40)).toBe(400)
    }
    for (const cuerpo of [undefined, {}, { status: 'ANSWERED' }, { status: 'closed' }]) {
      expect(falla('/platform/support/demo-consulta-48/status', 'PUT', cuerpo).status).toBe(400)
    }
    expect(falla('/platform/support/otra/reply', 'POST', { message: 'Una respuesta larga' })).toEqual({ status: 404, mensaje: 'Consulta no encontrada' })
    expect(falla('/platform/support/otra/status', 'PUT', { status: 'CLOSED' })).toEqual({ status: 404, mensaje: 'Consulta no encontrada' })
    // Nada de eso tocó la consulta.
    expect(abrir('demo-consulta-48')).toMatchObject({ status: 'OPEN', messagesCount: 1 })
  })

  it('nada se guarda: al empezar de nuevo (como al recargar la página) vuelve al punto de partida', () => {
    pedir('/platform/support/demo-consulta-48/reply', 'POST', { message: 'Una respuesta de prueba.' })
    pedir('/platform/support/demo-consulta-46/status', 'PUT', { status: 'CLOSED' })
    expect(resumen()).toMatchObject({ open: 1, answered: 4, closed: 3 })
    _reiniciarSoporteDeEjemplo()
    expect(resumen()).toMatchObject({ open: 3, answered: 3, closed: 2 })
    expect(abrir('demo-consulta-48').messagesCount).toBe(1)
  })

  it('lo que devuelve es una copia: tocarlo no cambia lo que queda en memoria', () => {
    const c = abrir('demo-consulta-46')
    c.status = 'CLOSED'
    c.messages.pop()
    c.contact.name = 'Otra persona'
    c.business!.name = 'Otro negocio'
    expect(abrir('demo-consulta-46')).toMatchObject({ status: 'OPEN', messagesCount: 3, contact: { name: 'Elena Vera' }, business: { name: 'Tinta Guaraní' } })
    expect(abrir('demo-consulta-46').messages).toHaveLength(3)
  })

  it('las fechas de un hilo quedan fijas desde la primera vez: una respuesta nunca queda antes de lo que contesta', () => {
    const alAbrir = abrir('demo-consulta-48')
    // Tres horas después con la pantalla abierta: el mensaje del negocio sigue teniendo la hora que tenía.
    const masTarde = new Date(AHORA.getTime() + 3 * 3_600_000)
    expect(pedir<AdminSupportDetail>('/platform/support/demo-consulta-48', 'GET', undefined, masTarde).messages[0].createdAt).toBe(alAbrir.messages[0].createdAt)
    // Y si el reloj del teléfono atrasa, la respuesta igual queda después.
    const relojAtrasado = new Date(AHORA.getTime() - 30 * DIA)
    const respondida = pedir<AdminSupportDetail>('/platform/support/demo-consulta-48/reply', 'POST', { message: 'Una respuesta con el reloj atrasado.' }, relojAtrasado)
    expect(Date.parse(respondida.messages[1].createdAt)).toBeGreaterThan(Date.parse(respondida.messages[0].createdAt))
  })
})

describe('«Notificaciones»', () => {
  const recibe = () => {
    const { tipos, detalle } = pedir<MisAvisos>('/platform/me/avisos')
    return { ...Object.fromEntries(tipos.map((t) => [t.tipo, t.recibe])), detalle }
  }

  it('los interruptores andan, en memoria: es lo que toca quien revisa la app', () => {
    expect(recibe()).toEqual({ soporte: true, altas: true, detalle: true })
    expect(pedir('/platform/me/avisos', 'PUT', { tipo: 'altas', recibe: false })).toEqual({ tipo: 'altas', recibe: false })
    pedir('/platform/me/avisos', 'PUT', { tipo: 'detalle', recibe: false })
    expect(recibe()).toEqual({ soporte: true, altas: false, detalle: false })
    pedir('/platform/me/avisos', 'PUT', { tipo: 'altas', recibe: true })
    expect(recibe()).toEqual({ soporte: true, altas: true, detalle: false })
    for (const cuerpo of [undefined, {}, { tipo: 'pagos', recibe: true }, { tipo: 'altas', recibe: 'no' }]) {
      expect(falla('/platform/me/avisos', 'PUT', cuerpo)).toEqual({ status: 400, mensaje: 'Ese aviso no le corresponde a tu cuenta' })
    }
  })

  it('las recibidas son de los últimos 30 días, de la más nueva a la más vieja, y cada una abre algo que está', () => {
    const recibidas = pedir<AvisoRecibido[]>('/platform/me/avisos/recibidos')
    const fechas = recibidas.map((a) => a.enviadoEn)
    expect(fechas).toEqual([...fechas].sort().reverse())
    expect(fechas[0] < AHORA.toISOString()).toBe(true)
    expect(AHORA.getTime() - Date.parse(fechas[fechas.length - 1])).toBeLessThan(30 * DIA)
    expect(new Set(recibidas.map((a) => a.id)).size).toBe(recibidas.length)
    expect(new Set(recibidas.map((a) => a.tipo))).toEqual(new Set(['soporte', 'altas']))
    for (const a of recibidas) {
      expect(rutaDeAviso(a.ir), a.ir).toBe(a.ir)
      const consulta = /consulta=(\d+)$/.exec(a.ir)?.[1]
      // Lo mismo que hace Soporte con ?consulta=: la busca por su número.
      if (consulta) expect(pedir<SupportList>(`/platform/support?q=${encodeURIComponent(`#${consulta}`)}`).data.map((c) => c.number)).toEqual([Number(consulta)])
      else expect(pedir<BusinessDetail>(`/platform/businesses/${a.ir.split('/').pop()}`).name).toBe(a.titulo.replace('Negocio nuevo: ', ''))
    }
  })
})
