import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CasillaCorreo, FilaDeCartera } from '@/lib/platform/api'
import { EscribirANegocios } from './EscribirANegocios'

// El cuadro para escribirles a los negocios desde la cartera, pintado: a quiénes va, desde qué casilla y qué se le dice a
// quien escribe antes de mandar. El envío en sí (tandas, cortes, resumen) está en correoANegocios.test.ts.

const estado = vi.hoisted(() => ({ casillas: null as unknown, cupo: null as unknown, errorCasillas: false }))
// Sin navegador no corren los efectos: las casillas y el cupo llegan ya resueltos, y la vista previa no se pide.
vi.mock('./ui', async (original) => ({
  ...(await original<typeof import('./ui')>()),
  useFetch: (fn: () => Promise<unknown>) => {
    const que = fn.toString()
    if (que.includes('correoCasillas')) return { data: estado.errorCasillas ? null : estado.casillas, error: estado.errorCasillas, status: null, loading: false }
    if (que.includes('correoCupo')) return { data: estado.cupo, error: false, status: null, loading: false }
    return { data: null, error: false, status: null, loading: true }
  },
}))

const casilla = (id: string, name: string, email: string, verified: boolean | null = true): CasillaCorreo =>
  ({ id, email, name, jobTitle: null, phone: null, whatsapp: null, signatureImageUrl: null, signatureBanner: false, verified })
const fila = (id: string, name: string, extra: Partial<FilaDeCartera> = {}): FilaDeCartera => ({
  id, name, industry: 'indumentaria', subrubros: [], modulo: 'TIENDA', createdAt: '2026-08-01T12:00:00.000Z', mode: 'FULL', localFisico: true, cargado: 10, equipo: 1,
  plan: null, pago: null, armado: 'sin_productos', pausada: false, ultimoAcceso: null, ultimoCorreo: null,
  owner: { name: `Dueña de ${name}`, email: `${id}@ejemplo.com` },
  contact: { email: null, whatsapp: null, instagram: null, tiktok: null, facebook: null },
  store: { subdomain: id, customDomains: [] },
  ...extra,
})
const SIN_EMAIL = { owner: null, contact: { email: null, whatsapp: '+54 9 3757 000000', instagram: null, tiktok: null, facebook: null } }

const pintar = (candidatos: FilaDeCartera[], adminEmail = 'paula@ejemplo.com') =>
  renderToStaticMarkup(createElement(EscribirANegocios, { candidatos, adminEmail, onCerrar: () => {}, onEnviado: () => {} }))
const texto = (html: string) => html.replace(/<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const titulo = (html: string) => /<h3[^>]*>([^<]*)<\/h3>/.exec(html)?.[1]

beforeEach(() => {
  estado.casillas = [casilla('c1', 'Lucía Ferro', 'lucia@ejemplo.com'), casilla('c2', 'Paula Miño', 'paula@ejemplo.com')]
  estado.cupo = { tope: 100, quedan: 80 }
  estado.errorCasillas = false
})

describe('a varios negocios', () => {
  const tres = [fila('rama', 'Rama'), fila('sol', 'Kiosco Sol', SIN_EMAIL), fila('tero', 'El Tero')]

  it('les va a los que tienen email, y dice cuántos son y cuántos quedan afuera', () => {
    const html = pintar(tres)
    expect(titulo(html)).toBe('Correo a 2 negocios')
    expect(html).toMatch(/<div class="sa-redactar-fila ca-para"><span>Para<\/span><button type="button" aria-expanded="false"[^>]*><b>2 negocios<\/b>/)
    expect(texto(html)).toContain('Hay 1 que no tiene un email cargado: a ese no le llega.')
    expect(html).toMatch(/Enviar a <!-- -->2 negocios<\/button>|Enviar a 2 negocios<\/button>/)
  })

  it('no se escribe ninguna dirección: se parte de los negocios', () => {
    const html = pintar(tres)
    // Ni un campo para tipear destinatarios, ni las direcciones juntas en un «Para».
    expect(html).not.toMatch(/<input[^>]*type="email"|placeholder="[^"]*@/)
    expect(html).not.toContain('rama@ejemplo.com, ')
  })

  it('la vista previa deja elegir como quién se la mira, entre los que la reciben', () => {
    const opciones = [.../<div class="ca-muestra">[\s\S]*?<\/select>/.exec(pintar(tres))![0].matchAll(/<option value="([^"]+)"[^>]*>([^<]+)</g)].map((m) => [m[1], m[2]])
    expect(opciones).toEqual([['rama', 'Rama'], ['tero', 'El Tero']])
  })

  it('ofrece lo que se completa solo para cada uno, y dice que cada negocio recibe el suyo', () => {
    const html = pintar(tres)
    expect([.../<div class="ca-variables">[\s\S]*?<\/div>/.exec(html)![0].matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map((m) => m[1])).toEqual(['Nombre', 'Negocio', 'Su tienda'])
    expect(texto(html)).toContain('Cada negocio recibe su propio correo, con la firma de la casilla.')
  })

  it('sale desde la casilla de quien está usando el panel; si no tiene una, desde la primera', () => {
    expect(pintar(tres)).toMatch(/<option value="c2" selected="">Paula Miño · paula@ejemplo\.com<\/option>/)
    expect(pintar(tres, 'otra.persona@ejemplo.com')).toMatch(/<option value="c1" selected="">Lucía Ferro · lucia@ejemplo\.com<\/option>/)
  })

  it('avisa cuando al día le queda poco, y con margen no dice nada', () => {
    expect(texto(pintar(tres))).not.toContain('del día')
    estado.cupo = { tope: 100, quedan: 12 }
    expect(texto(pintar(tres))).toContain('Hoy quedan 12 correos de los 100 del día.')
    estado.cupo = { tope: 100, quedan: 1 }
    expect(texto(pintar(tres))).toContain('Hoy queda 1 correo de los 100 del día.')
  })

  it('avisa si la casilla elegida no puede enviar', () => {
    estado.casillas = [casilla('c1', 'Novedades', 'hola@novedades.ejemplo.com', false)]
    expect(texto(pintar(tres))).toContain('El dominio de esta casilla no está verificado')
  })
})

describe('a un solo negocio', () => {
  it('dice a quién y a qué dirección, y manda sin vueltas', () => {
    const html = pintar([fila('rama', 'Rama')])
    expect(titulo(html)).toBe('Correo a Rama')
    expect(html).toContain('<input readOnly="" value="Dueña de Rama · rama@ejemplo.com"/>')
    expect(texto(html)).toContain('Enviar correo')
    expect(html).not.toContain('ca-para')
    expect(html).not.toContain('ca-muestra')
  })

  it('sin dueña o dueño cargado va al email de contacto de la tienda', () => {
    const html = pintar([fila('rama', 'Rama', { owner: null, contact: { email: 'hola@rama.ejemplo.com', whatsapp: null, instagram: null, tiktok: null, facebook: null } })])
    expect(html).toContain('<input readOnly="" value="hola@rama.ejemplo.com"/>')
  })
})

describe('cuando no se puede escribir', () => {
  it('sin ningún email lo dice, en vez de mostrar un correo que no va a ningún lado', () => {
    expect(texto(pintar([fila('sol', 'Kiosco Sol', SIN_EMAIL)]))).toContain('Este negocio no tiene un email cargado')
    expect(texto(pintar([fila('sol', 'Kiosco Sol', SIN_EMAIL), fila('luna', 'Luna', SIN_EMAIL)]))).toContain('Ninguno de estos negocios tiene un email cargado.')
  })

  it('sin casillas dice dónde se crean, y si no cargaron no dice que no hay', () => {
    estado.casillas = []
    expect(texto(pintar([fila('rama', 'Rama')]))).toContain('No hay casillas de correo.')
    estado.errorCasillas = true
    expect(texto(pintar([fila('rama', 'Rama')]))).toContain('No se pudo cargar el correo.')
  })
})
