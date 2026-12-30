import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUser } from '@/lib/auth/AuthContext'
import type { Cartera, FilaDeCartera } from '@/lib/platform/api'
import { TabCartera } from './Cartera'
import { SuperAdminDashboard, seccionDelRol } from './SuperAdminDashboard'

// La cartera pintada con datos, y lo que cambia en el menú y en Marketing según quién entra. Lo que le llega a cada rol
// lo decide la API (cartera.spec.ts y platform.rol-marketing.unit-spec.ts): acá se cuida que la pantalla no le
// ofrezca a nadie algo que no va a poder abrir, y que diga lo que tiene que decir.

const estado = vi.hoisted(() => ({
  user: null as unknown,
  query: {} as Record<string, string>,
  cartera: null as unknown,
  error: false,
  status: null as number | null,
}))
vi.mock('next/router', () => ({
  useRouter: () => ({ query: estado.query, isReady: true, pathname: '/superadmin', push: () => Promise.resolve(true), replace: () => Promise.resolve(true) }),
}))
vi.mock('@/lib/auth/AuthContext', async (original) => ({
  ...(await original<typeof import('@/lib/auth/AuthContext')>()),
  useAuth: () => ({ status: 'authenticated', user: estado.user, logout: () => Promise.resolve(), marcarContrasenaPropia: () => {} }),
}))
// Sin navegador no corren los efectos: la cartera llega ya resuelta y el resto de los pedidos queda cargando.
vi.mock('./ui', async (original) => ({
  ...(await original<typeof import('./ui')>()),
  useFetch: (fn: () => Promise<unknown>) => (fn.toString().includes('cartera()')
    ? { data: estado.error ? null : estado.cartera, error: estado.error, status: estado.status, loading: false }
    : { data: null, error: false, status: null, loading: true }),
}))

const admin = (role: string): AuthUser => ({ type: 'platform_admin', admin: { id: 'a1', name: 'Quien entra', email: 'quien.entra@ejemplo.com', role } }) as AuthUser
const fila = (extra: Partial<FilaDeCartera> = {}): FilaDeCartera => ({
  id: 'b1',
  name: 'Rama Indumentaria',
  industry: 'indumentaria',
  subrubros: ['calzado'],
  modulo: 'TIENDA',
  createdAt: '2026-08-12T15:00:00.000Z',
  mode: 'FULL',
  localFisico: true,
  cargado: 37,
  equipo: 3,
  plan: { clave: 'mensualAvanzado', turnos: null, turnosAvanzado: false },
  pago: { tipo: 'paga', estado: 'al_dia', pagos: 4, vinoDePrueba: false, hasta: '2027-01-20T15:00:00.000Z', renuevaSolo: true },
  armado: 'vendiendo',
  pausada: false,
  ultimoAcceso: null,
  ultimoCorreo: null,
  owner: { name: 'Lorena Gómez', email: 'lorena@rama.com' },
  contact: { email: 'hola@rama.com', whatsapp: '+54 9 3757 000000', instagram: '@rama', tiktok: null, facebook: null },
  store: { subdomain: 'rama', customDomains: [] },
  ...extra,
})
const CARTERA: Cartera = {
  total: 3,
  data: [
    fila(),
    fila({ id: 'b2', name: 'Kiosco Sol', industry: 'kiosco', mode: 'SHOWCASE', localFisico: null, cargado: 0, equipo: 1, armado: 'sin_productos', plan: { clave: 'mensual', turnos: null, turnosAvanzado: false }, pago: { tipo: 'prueba', estado: 'suspendida', pagos: 0, vinoDePrueba: false, hasta: '2026-12-10T15:00:00.000Z', renuevaSolo: false }, contact: { email: null, whatsapp: null, instagram: null, tiktok: null, facebook: null }, store: { subdomain: 'kioscosol', customDomains: [] } }),
    fila({ id: 'b3', name: 'Barbería Don Aurelio', industry: 'turnos', modulo: 'TURNOS', cargado: 2, equipo: 2, armado: 'sin_ventas', plan: { clave: 'mensual', turnos: 'equipo', turnosAvanzado: true }, pago: { tipo: 'paga', estado: 'al_dia', pagos: 1, vinoDePrueba: false, hasta: '2027-01-05T15:00:00.000Z', renuevaSolo: false }, store: { subdomain: 'donaurelio', customDomains: ['donaurelio.com.ar'] } }),
  ],
}

/** El texto de la pantalla, sin etiquetas ni estilos: lo que leería una persona. */
const texto = (html: string) => html.replace(/<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, ' ').replace(/<wbr\s*\/?>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ')
/** La tabla sola: en la prueba se pintan la tabla y la lista del teléfono a la vez. */
const tablaDe = (html: string) => /<table[\s\S]*?<\/table>/.exec(html)?.[0] ?? ''
const menuDe = (html: string) => [...html.matchAll(/<span class="flex-1 text-left">([^<]+)<\/span>/g)].map((m) => m[1])
const abiertaEn = (html: string) => /<button aria-current="page"[^>]*>(?:<svg[\s\S]*?<\/svg>)?<span class="flex-1 text-left">([^<]+)</.exec(html)?.[1]
const solapasDe = (html: string) => [...html.matchAll(/<button type="button" role="tab"[^>]*>([^<]+)/g)].map((m) => m[1])
const tablero = (role: string, query: Record<string, string> = {}) => {
  estado.user = admin(role)
  estado.query = query
  return renderToStaticMarkup(createElement(SuperAdminDashboard))
}

beforeEach(() => {
  estado.user = null
  estado.query = {}
  estado.cartera = CARTERA
  estado.error = false
  estado.status = null
})

describe('la pantalla de la cartera', () => {
  const pintar = (conFicha = false, puedeEscribir = true) => renderToStaticMarkup(createElement(TabCartera, { conFicha, puedeEscribir, adminEmail: 'equipo@ejemplo.com', onVerWizard: () => {} }))
  /** El botón de arriba para escribirles a los que se están viendo (en el teléfono, el que flota). */
  const escribirles = (html: string) => /<div class="sa-encabezado"[^>]*>[\s\S]*?<\/div>(<button[^>]*>[\s\S]*?<\/button>)?<\/div>/.exec(html)?.[1] ?? null

  it('las solapas son las preguntas que se le hacen, con cuántos hay en cada una', () => {
    const html = pintar()
    expect(solapasDe(html)).toEqual(['Todos', 'Pagan', 'Renovaron', 'No renovaron', 'En prueba', 'Cortesía', 'A medio armar'])
    const cuentas = [...html.matchAll(/role="tab"[^>]*>[^<]+<em>(\d+)<\/em>/g)].map((m) => Number(m[1]))
    expect(cuentas).toEqual([3, 2, 1, 1, 0, 0, 1])
  })

  it('cada negocio dice su rubro, su plan y su pago, su armado, cómo vende, su tamaño y cómo contactarlo', () => {
    const t = texto(tablaDe(pintar()))
    expect(t).toContain('Negocio Plan y pago Armado Cómo vende Tamaño Contacto')
    expect(t).toMatch(/Rama Indumentaria Indumentaria rama ?\.\S+ .*Mensual con Avanzado Paga , renovó 3 veces Vendiendo Nunca entró al panel Tienda online Con local 37 productos Equipo de 3 WhatsApp · Instagram · Email/)
    // La que terminó la prueba y no pagó, a medio armar, en vidriera, sin datos de local ni de contacto.
    expect(t).toMatch(/Kiosco Sol Kiosco .*Prueba gratis Suspendida , no pagó al terminar la prueba Sin productos .*Vidriera 0 productos Una persona Sin datos/)
    // Un negocio de Turnos: su módulo, su plan de Turnos, su agenda y su dominio propio.
    expect(t).toMatch(/Barbería Don Aurelio Turnos donaurelio ?\.com\.ar .*Turnos Equipo con Avanzado Paga , primer período Sin reservas todavía .*Reservas online Con local 2 agendas Equipo de 2/)
  })

  it('lo que hay para mirar va marcado; lo normal, sin color', () => {
    const tabla = tablaDe(pintar())
    expect(tabla).toContain('<span class="ca-pago" data-tono="red"><i aria-hidden="true"></i><span>Suspendida</span>')
    expect(tabla).toContain('<span class="ca-armado" data-ojo=""><i aria-hidden="true"></i>Sin productos</span>')
    expect(tabla).toContain('<span class="ca-pago"><span>Paga</span>')
    expect(tabla).toContain('<span class="ca-armado">Vendiendo</span>')
  })

  it('la dirección de la tienda y los canales son enlaces que se abren aparte', () => {
    const tabla = tablaDe(pintar())
    expect(tabla).toMatch(/<a class="ca-web" href="[^"]*rama[^"]*" target="_blank" rel="noreferrer">/)
    expect(tabla).toContain('href="https://donaurelio.com.ar"')
    expect(tabla).toContain('<a href="https://wa.me/5493757000000" title="+54 9 3757 000000" data-principal="" target="_blank" rel="noreferrer">WhatsApp</a>')
    expect(tabla).toContain('<a href="https://www.instagram.com/rama" title="@rama" target="_blank" rel="noreferrer">Instagram</a>')
    // El mail abre el correo: no es una pestaña nueva.
    expect(tabla).toContain('<a href="mailto:hola@rama.com" title="hola@rama.com">Email</a>')
  })

  it('no muestra plata en ningún lado', () => {
    expect(texto(pintar(true))).not.toMatch(/\$|ARS|factur|ingresos|ventas de/i)
  })

  it('en el teléfono cada negocio es un renglón que se toca, con lo que hay para mirar en su renglón y con su color', () => {
    const html = pintar()
    const lista = /<ul class="sa-lista">[\s\S]*<\/ul>/.exec(html)?.[0] ?? ''
    expect([...lista.matchAll(/<button type="button" class="sa-fila"/g)]).toHaveLength(3)
    const t = texto(lista)
    expect(t).toContain('Rama Indumentaria Indumentaria · 37 productos Mensual con Avanzado · Paga , renovó 3 veces')
    expect(t).toContain('Kiosco Sol Kiosco · 0 productos Prueba gratis · Suspendida , no pagó al terminar la prueba Sin productos')
    expect(t).toContain('Barbería Don Aurelio Turnos · 2 agendas Turnos Equipo con Avanzado · Paga , primer período')
    // Nada a la derecha: no le saca lugar al nombre.
    expect(lista).not.toContain('sa-fila-derecha')
    expect(lista).toContain('<span class="sa-fila-detalle"><span class="ca-armado" data-ojo=""><i aria-hidden="true"></i>Sin productos</span></span>')
  })

  it('quien puede mandar correos desde el panel les escribe desde acá, sin copiar direcciones', () => {
    const boton = escribirles(pintar())
    expect(boton).toContain('Escribirles')
    expect(boton).not.toContain('disabled')
    // El operador no manda correos (la API se lo niega): no se le ofrece.
    expect(escribirles(pintar(true, false))).toBeNull()
    expect(texto(pintar(true, false))).not.toContain('Escribirle')
  })

  it('con un solo negocio a la vista es «Escribirle», y sin nadie con email queda apagado', () => {
    estado.cartera = { total: 1, data: [fila()] }
    expect(escribirles(pintar())).toContain('Escribirle<')
    estado.cartera = { total: 2, data: [fila({ owner: null, contact: { email: null, whatsapp: '+54 9 3757 000000', instagram: null, tiktok: null, facebook: null } }), fila({ id: 'b2', owner: null, contact: { email: null, whatsapp: null, instagram: null, tiktok: null, facebook: null } })] }
    expect(escribirles(pintar())).toMatch(/<button[^>]* disabled=""/)
    // Alcanza con el email de contacto de la tienda.
    estado.cartera = { total: 1, data: [fila({ owner: null })] }
    expect(escribirles(pintar())).not.toContain('disabled')
  })

  it('la tabla dice a quién ya se le escribió desde el panel, y cuándo', () => {
    const haceTresDias = new Date(Date.now() - 3 * 86_400_000 - 60_000).toISOString()
    estado.cartera = { total: 2, data: [fila({ ultimoCorreo: haceTresDias }), fila({ id: 'b2', name: 'Kiosco Sol' })] }
    const filas = [...tablaDe(pintar()).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].slice(1).map((m) => texto(m[1]))
    expect(filas).toHaveLength(2)
    expect(filas[0].trim()).toMatch(/WhatsApp · Instagram · Email Se le escribió hace 3 días$/)
    expect(filas[1]).not.toContain('Se le escribió')
  })

  it('al pie dice cuántos hay y qué se está mirando', () => {
    expect(texto(pintar())).toContain('3 negocios. Los negocios reales: sin los de prueba del equipo ni la demo.')
  })

  it('sin negocios lo dice, y si la API todavía no tiene esta parte no dice que se rompió', () => {
    estado.cartera = { total: 0, data: [] }
    expect(texto(pintar())).toContain('No hay negocios en este grupo.')
    estado.error = true
    estado.status = 404
    expect(texto(pintar())).toContain('Esta parte se está actualizando. Probá de nuevo en unos minutos.')
    estado.status = 500
    expect(texto(pintar())).toContain('No se pudieron cargar los negocios.')
  })
})

describe('quién ve qué', () => {
  it('superadmin y operador ven la cartera además de Negocios; la cuenta de demostración, no', () => {
    for (const rol of ['SUPERADMIN', 'OPERATOR']) {
      const html = tablero(rol, { seccion: 'clientes' })
      expect(menuDe(html), rol).toContain('Negocios')
      expect(menuDe(html), rol).toContain('Clientes')
      expect(abiertaEn(html), rol).toBe('Clientes')
      // «Negocios» sigue siendo la lista de siempre.
      expect(abiertaEn(tablero(rol, { seccion: 'negocios' })), rol).toBe('Negocios')
    }
    const demo = tablero('REVISOR', { seccion: 'clientes' })
    expect(menuDe(demo)).not.toContain('Clientes')
    expect(abiertaEn(demo)).toBe('Resumen')
  })

  it('escribirles desde la cartera es de superadmin y marketing; el operador la mira y nada más', () => {
    for (const rol of ['SUPERADMIN', 'MARKETING']) expect(tablero(rol, { seccion: 'clientes' }), rol).toMatch(/<button type="button"[^>]*>(?:<svg[\s\S]*?<\/svg>)? ?Escribirles<\/button>/)
    expect(texto(tablero('OPERATOR', { seccion: 'clientes' }))).not.toContain('Escribirle')
  })

  it('en el menú, la cartera va pegada a Negocios', () => {
    const menu = menuDe(tablero('SUPERADMIN'))
    expect(menu.indexOf('Clientes')).toBe(menu.indexOf('Negocios') + 1)
  })

  it('marketing ve la cartera en lugar de Negocios, y un enlace viejo a Negocios le abre la cartera', () => {
    const html = tablero('MARKETING', { seccion: 'clientes' })
    expect(menuDe(html)).toEqual(['Resumen', 'Clientes', 'Marketing', 'Plantillas', 'Correo', 'Wizard', 'Cerrar sesión'])
    expect(abiertaEn(html)).toBe('Clientes')
    expect(texto(html)).toContain('Rama Indumentaria')
    const porNegocios = tablero('MARKETING', { seccion: 'negocios' })
    expect(abiertaEn(porNegocios)).toBe('Clientes')
    // No es la lista de siempre: no hay ficha ni «de prueba».
    expect(texto(porNegocios)).not.toMatch(/De prueba|Crear negocio/)
    expect(seccionDelRol('MARKETING', 'negocios')).toBe('clientes')
    expect(seccionDelRol('MARKETING', 'marketing')).toBe('marketing')
    for (const rol of ['SUPERADMIN', 'OPERATOR', 'REVISOR', undefined]) expect(seccionDelRol(rol, 'negocios')).toBe('negocios')
  })

  it('en la barra de abajo del celular, a marketing le entran sus cuatro y al resto no le cambia nada', () => {
    const barra = (html: string) => [.../<nav class="sa-pestanas"[\s\S]*?<\/nav>/.exec(html)![0].matchAll(/<span>([^<]+)<\/span><\/button>/g)].map((m) => m[1])
    expect(barra(tablero('MARKETING'))).toEqual(['Resumen', 'Clientes', 'Marketing', 'Correo', 'Más'])
    expect(barra(tablero('SUPERADMIN'))).toEqual(['Resumen', 'Negocios', 'Soporte', 'Módulos', 'Más'])
    expect(barra(tablero('OPERATOR'))).toEqual(['Resumen', 'Negocios', 'Soporte', 'Módulos', 'Más'])
  })

  it('en Marketing, WhatsApp no se le ofrece a marketing; sí los leads', () => {
    expect(solapasDe(tablero('MARKETING', { seccion: 'marketing' }))).toEqual(['TikTok', 'Instagram', 'Leads', 'Videos'])
    expect(solapasDe(tablero('SUPERADMIN', { seccion: 'marketing' }))).toEqual(['TikTok', 'Instagram', 'WhatsApp', 'Leads', 'Videos'])
    // El operador no cambia: ve la solapa de WhatsApp como antes (la API nunca le dio los datos) y no ve los leads.
    expect(solapasDe(tablero('OPERATOR', { seccion: 'marketing' }))).toEqual(['TikTok', 'Instagram', 'WhatsApp', 'Videos'])
  })

  it('un aviso viejo que pide la charla de WhatsApp no le abre esa solapa a marketing', () => {
    const html = tablero('MARKETING', { seccion: 'marketing', canal: 'whatsapp', charla: 'c-1' })
    expect(solapasDe(html)).not.toContain('WhatsApp')
    expect(html).toMatch(/role="tab" aria-selected="true"[^>]*>TikTok/)
  })

  it('marketing abre Wizard y Plantillas; el operador sigue sin Plantillas', () => {
    expect(abiertaEn(tablero('MARKETING', { seccion: 'wizard' }))).toBe('Wizard')
    expect(abiertaEn(tablero('MARKETING', { seccion: 'plantillas' }))).toBe('Plantillas')
    expect(abiertaEn(tablero('OPERATOR', { seccion: 'plantillas' }))).toBe('Resumen')
    // Lo que sigue sin ser suyo cae en Resumen.
    for (const seccion of ['soporte', 'seguimiento', 'duenos', 'dominios', 'descuentos', 'campanias', 'costos', 'orbi', 'modulos', 'auditoria', 'admins', 'logs', 'testeo', 'sitio']) {
      expect(abiertaEn(tablero('MARKETING', { seccion })), seccion).toBe('Resumen')
    }
  })
})
