import { describe, expect, it } from 'vitest'
import type { FilaDeCartera, PagoDeCartera } from '@/lib/platform/api'
import {
  FILTROS_DE_CARTERA, QUE_MIRA,
  armadoDe, canalesDe, cargadoDe, coincide, cuentasDe, entraEn, equipoDe, pagoDe, planDe, ultimoIngreso, ventaDe,
  type FiltroDeCartera,
} from './carteraFilas'

// Lo que la cartera dice de cada negocio. Es lo que lee marketing para saber quién paga, quién renovó y quién quedó a
// medio armar: si una frase miente, alguien le escribe al negocio equivocado.

const pago = (extra: Partial<PagoDeCartera> = {}): PagoDeCartera => ({
  tipo: 'paga', estado: 'al_dia', pagos: 1, vinoDePrueba: false, hasta: '2027-01-20T15:00:00.000Z', renuevaSolo: true, ...extra,
})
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
  pago: pago({ pagos: 4 }),
  armado: 'vendiendo',
  pausada: false,
  ultimoAcceso: '2026-12-28T15:00:00.000Z',
  ultimoCorreo: null,
  owner: { name: 'Lorena Gómez', email: 'lorena@rama.com' },
  contact: { email: 'hola@rama.com', whatsapp: '+54 9 3757 000000', instagram: '@rama', tiktok: null, facebook: null },
  store: { subdomain: 'rama', customDomains: ['rama.com.ar'] },
  ...extra,
})

describe('los filtros de la cartera', () => {
  const casos: Record<string, FilaDeCartera> = {
    renovo: fila({ id: 'renovo' }),
    primerPeriodo: fila({ id: 'primerPeriodo', pago: pago({ pagos: 1 }) }),
    enPrueba: fila({ id: 'enPrueba', pago: pago({ tipo: 'prueba', pagos: 0, renuevaSolo: false }) }),
    cortesia: fila({ id: 'cortesia', pago: pago({ tipo: 'cortesia', pagos: 0, renuevaSolo: false }) }),
    vencido: fila({ id: 'vencido', pago: pago({ estado: 'vencido', pagos: 2 }) }),
    suspendida: fila({ id: 'suspendida', pago: pago({ estado: 'suspendida', pagos: 1 }) }),
    pruebaVencida: fila({ id: 'pruebaVencida', pago: pago({ tipo: 'prueba', estado: 'suspendida', pagos: 0 }), armado: 'sin_productos' }),
    baja: fila({ id: 'baja', pago: pago({ estado: 'baja', pagos: 3 }) }),
    sinPlan: fila({ id: 'sinPlan', pago: null, plan: null, armado: 'sin_publicar' }),
    recien: fila({ id: 'recien', pago: pago({ tipo: 'prueba', pagos: 0 }), armado: 'bienvenida' }),
  }
  const todas = Object.values(casos)
  const queEntran = (filtro: FiltroDeCartera) => todas.filter((f) => entraEn(f, filtro)).map((f) => f.id)

  it('pagan: los que pagan su plan y están al día', () => {
    expect(queEntran('pagan')).toEqual(['renovo', 'primerPeriodo'])
  })

  it('renovaron: los que pagan y ya tienen más de un cobro', () => {
    expect(queEntran('renovaron')).toEqual(['renovo'])
  })

  it('no renovaron: se les terminó el período y no siguieron, hayan pagado antes o no', () => {
    expect(queEntran('no_renovaron')).toEqual(['vencido', 'suspendida', 'pruebaVencida', 'baja'])
  })

  it('en prueba y con cortesía: solo mientras están al día', () => {
    expect(queEntran('prueba')).toEqual(['enPrueba', 'recien'])
    expect(queEntran('cortesia')).toEqual(['cortesia'])
  })

  it('a medio armar: no cargó nada, no publicó o recién la crea; pague o no', () => {
    expect(queEntran('a_medio_armar')).toEqual(['pruebaVencida', 'sinPlan', 'recien'])
    expect(entraEn(fila({ armado: 'sin_productos' }), 'pagan')).toBe(true)
    expect(entraEn(fila({ armado: 'sin_ventas' }), 'a_medio_armar')).toBe(false)
    expect(entraEn(fila({ armado: 'se_enfrio' }), 'a_medio_armar')).toBe(false)
  })

  it('todos: todos, también el que no tiene plan', () => {
    expect(queEntran('todos')).toHaveLength(todas.length)
  })

  it('las cuentas de las solapas salen de los mismos filtros', () => {
    expect(cuentasDe(todas)).toEqual({ todos: 10, pagan: 2, renovaron: 1, no_renovaron: 4, prueba: 2, cortesia: 1, a_medio_armar: 3 })
    expect(cuentasDe([])).toEqual({ todos: 0, pagan: 0, renovaron: 0, no_renovaron: 0, prueba: 0, cortesia: 0, a_medio_armar: 0 })
  })

  it('cada filtro tiene su nombre y dice qué mira', () => {
    expect(FILTROS_DE_CARTERA.map((f) => f.texto)).toEqual(['Todos', 'Pagan', 'Renovaron', 'No renovaron', 'En prueba', 'Cortesía', 'A medio armar'])
    for (const { id } of FILTROS_DE_CARTERA) expect(QUE_MIRA[id].length).toBeGreaterThan(20)
  })
})

describe('buscar en la cartera', () => {
  const f = fila({ industry: 'Decoración', subrubros: ['bazar'] })
  it.each(['rama', 'RAMA', 'decoracion', 'Decoración', 'bazar', 'rama.com.ar', 'lorena', 'lorena@rama.com', 'gomez', '  rama  '])('encuentra por «%s»', (q) => {
    expect(coincide(f, q)).toBe(true)
  })
  it('sin nada escrito, entran todos; con algo que no es suyo, no', () => {
    expect(coincide(f, '')).toBe(true)
    expect(coincide(f, '   ')).toBe(true)
    expect(coincide(f, 'ferretería')).toBe(false)
  })
  it('un negocio de Turnos se encuentra por su módulo aunque el rubro diga otra cosa', () => {
    expect(coincide(fila({ modulo: 'TURNOS', industry: 'barbería' }), 'turnos')).toBe(true)
  })
  it('no busca por los datos de contacto: un teléfono no trae a nadie', () => {
    expect(coincide(f, '3757')).toBe(false)
  })
})

describe('el plan y el pago, en palabras', () => {
  it('el plan que contrató, con el nombre que usa el resto del panel', () => {
    expect(planDe(fila())).toBe('Mensual con Avanzado')
    expect(planDe(fila({ plan: { clave: 'anual', turnos: null, turnosAvanzado: false } }))).toBe('Anual')
    expect(planDe(fila({ plan: { clave: 'starter', turnos: null, turnosAvanzado: false } }))).toBe('Inicial')
    // Uno que el panel todavía no conoce se muestra como llega: no se esconde.
    expect(planDe(fila({ plan: { clave: 'bienal', turnos: null, turnosAvanzado: false } }))).toBe('bienal')
  })

  it('en Turnos, el tamaño que eligió', () => {
    const turnos = (t: string, avanzado = false) => planDe(fila({ modulo: 'TURNOS', plan: { clave: 'mensual', turnos: t, turnosAvanzado: avanzado } }))
    expect(turnos('independiente')).toBe('Turnos Independiente')
    expect(turnos('equipo', true)).toBe('Turnos Equipo con Avanzado')
    expect(turnos('centro')).toBe('Turnos Centro')
    // Un negocio de Turnos de antes de los planes no tiene tamaño: se dice el plan.
    expect(planDe(fila({ modulo: 'TURNOS', plan: { clave: 'mensual', turnos: null, turnosAvanzado: false } }))).toBe('Mensual')
  })

  it('una prueba o una cortesía no son un plan contratado: se dice lo que son', () => {
    expect(planDe(fila({ pago: pago({ tipo: 'prueba' }) }))).toBe('Prueba gratis')
    expect(planDe(fila({ pago: pago({ tipo: 'cortesia' }) }))).toBe('Cortesía')
    expect(planDe(fila({ pago: null, plan: null }))).toBe('Sin plan')
  })

  it('paga: si renovó y cuántas veces', () => {
    expect(pagoDe(fila({ pago: pago({ pagos: 1 }) }))).toEqual({ estado: 'Paga', detalle: 'primer período', tono: null })
    expect(pagoDe(fila({ pago: pago({ pagos: 2 }) }))).toEqual({ estado: 'Paga', detalle: 'renovó 1 vez', tono: null })
    expect(pagoDe(fila({ pago: pago({ pagos: 4 }) }))).toEqual({ estado: 'Paga', detalle: 'renovó 3 veces', tono: null })
    expect(pagoDe(fila({ pago: pago({ pagos: 1, vinoDePrueba: true }) })).detalle).toBe('venía de la prueba gratis')
    // Sin ningún cobro anotado (una cuenta vieja) no se inventa una renovación.
    expect(pagoDe(fila({ pago: pago({ pagos: 0 }) })).detalle).toBe('primer período')
  })

  it('una prueba o una cortesía al día: hasta cuándo, sin color', () => {
    expect(pagoDe(fila({ pago: pago({ tipo: 'prueba', pagos: 0 }) }))).toEqual({ estado: 'Hasta el 20/01/2027', detalle: '', tono: null })
    expect(pagoDe(fila({ pago: pago({ tipo: 'cortesia', pagos: 0 }) }))).toEqual({ estado: 'Hasta el 20/01/2027', detalle: '', tono: null })
  })

  it('con el pago vencido todavía se puede resolver: va en ámbar', () => {
    expect(pagoDe(fila({ pago: pago({ estado: 'vencido', pagos: 2 }) }))).toEqual({ estado: 'Pago vencido', detalle: 'todavía no renovó', tono: 'amber' })
    expect(pagoDe(fila({ pago: pago({ estado: 'vencido', tipo: 'prueba', pagos: 0 }) })).detalle).toBe('terminó la prueba')
    expect(pagoDe(fila({ pago: pago({ estado: 'vencido', tipo: 'cortesia', pagos: 0 }) })).detalle).toBe('terminó la cortesía')
  })

  it('suspendida: qué había hecho antes, en rojo', () => {
    const de = (extra: Partial<PagoDeCartera>) => pagoDe(fila({ pago: pago({ estado: 'suspendida', ...extra }) }))
    expect(de({ pagos: 1 })).toEqual({ estado: 'Suspendida', detalle: 'pagó una vez y no renovó', tono: 'red' })
    expect(de({ pagos: 3 }).detalle).toBe('renovó 2 veces y dejó de pagar')
    expect(de({ pagos: 0 }).detalle).toBe('no renovó')
    expect(de({ tipo: 'prueba', pagos: 0 }).detalle).toBe('no pagó al terminar la prueba')
    expect(de({ tipo: 'cortesia', pagos: 0 }).detalle).toBe('no siguió al terminar la cortesía')
  })

  it('se dio de baja: cuánto llegó a pagar', () => {
    const de = (extra: Partial<PagoDeCartera>) => pagoDe(fila({ pago: pago({ estado: 'baja', ...extra }) }))
    expect(de({ pagos: 3 })).toEqual({ estado: 'Se dio de baja', detalle: 'pagó 3 veces', tono: 'red' })
    expect(de({ pagos: 1 }).detalle).toBe('pagó 1 vez')
    expect(de({ tipo: 'prueba', pagos: 0 }).detalle).toBe('estaba en la prueba gratis')
    expect(de({ tipo: 'cortesia', pagos: 0 }).detalle).toBe('tenía una cortesía')
    expect(de({ pagos: 0 }).detalle).toBe('')
  })

  it('sin suscripción', () => {
    expect(pagoDe(fila({ pago: null }))).toEqual({ estado: 'Sin plan', detalle: '', tono: null })
  })

  it('en ningún caso habla de plata', () => {
    const todos = [pago(), pago({ pagos: 5 }), pago({ tipo: 'prueba' }), pago({ tipo: 'cortesia' }), pago({ estado: 'vencido' }), pago({ estado: 'suspendida' }), pago({ estado: 'baja' })]
    for (const p of todos) expect(JSON.stringify(pagoDe(fila({ pago: p })))).not.toMatch(/\$|peso|monto/i)
  })
})

describe('el armado, en palabras', () => {
  it('una tienda: sin productos, sin publicar, sin ventas o vendiendo', () => {
    expect(armadoDe(fila({ armado: 'bienvenida' }))).toEqual({ texto: 'Recién creada', ojo: false })
    expect(armadoDe(fila({ armado: 'sin_productos' }))).toEqual({ texto: 'Sin productos', ojo: true })
    expect(armadoDe(fila({ armado: 'sin_publicar' }))).toEqual({ texto: 'Sin publicar', ojo: true })
    expect(armadoDe(fila({ armado: 'se_enfrio' }))).toEqual({ texto: 'Dejó de entrar', ojo: true })
    expect(armadoDe(fila({ armado: 'sin_ventas' }))).toEqual({ texto: 'Sin ventas todavía', ojo: false })
    expect(armadoDe(fila({ armado: 'vendiendo' }))).toEqual({ texto: 'Vendiendo', ojo: false })
  })

  it('Turnos, Alquileres y Gimnasio hablan de su agenda y de reservas, no de productos ni de ventas', () => {
    expect(armadoDe(fila({ modulo: 'TURNOS', armado: 'sin_productos' })).texto).toBe('Sin agendas')
    expect(armadoDe(fila({ modulo: 'ALQUILERES', armado: 'sin_productos' })).texto).toBe('Sin espacios')
    expect(armadoDe(fila({ modulo: 'GIMNASIO', armado: 'sin_productos' })).texto).toBe('Sin clases')
    expect(armadoDe(fila({ modulo: 'TURNOS', armado: 'sin_ventas' })).texto).toBe('Sin reservas todavía')
    expect(armadoDe(fila({ modulo: 'GIMNASIO', armado: 'vendiendo' })).texto).toBe('Con reservas')
  })

  it('cuánto cargó, con su nombre y en singular cuando es uno', () => {
    expect(cargadoDe(fila({ cargado: 37 }))).toBe('37\u00a0productos')
    expect(cargadoDe(fila({ cargado: 1 }))).toBe('1\u00a0producto')
    expect(cargadoDe(fila({ cargado: 0 }))).toBe('0\u00a0productos')
    expect(cargadoDe(fila({ cargado: 1250 }))).toBe('1.250\u00a0productos')
    expect(cargadoDe(fila({ modulo: 'TURNOS', cargado: 4 }))).toBe('4\u00a0agendas')
    expect(cargadoDe(fila({ modulo: 'ALQUILERES', cargado: 1 }))).toBe('1\u00a0espacio')
    expect(cargadoDe(fila({ modulo: 'GIMNASIO', cargado: 6 }))).toBe('6\u00a0clases')
  })

  it('cuándo entró por última vez su dueño/a', () => {
    const ahora = new Date('2026-12-29T15:00:00.000Z')
    expect(ultimoIngreso(null, ahora)).toBe('Nunca entró al panel')
    expect(ultimoIngreso('2026-12-29T10:00:00.000Z', ahora)).toBe('Entró hoy')
    expect(ultimoIngreso('2026-12-28T12:00:00.000Z', ahora)).toBe('Entró ayer')
    expect(ultimoIngreso('2026-12-17T15:00:00.000Z', ahora)).toBe('Entró hace 12 días')
    expect(ultimoIngreso('2026-08-29T15:00:00.000Z', ahora)).toBe('Entró hace 4 meses')
    // Un reloj corrido (el ingreso «en el futuro») no arma una frase rara.
    expect(ultimoIngreso('2026-12-30T15:00:00.000Z', ahora)).toBe('Entró hoy')
  })
})

describe('el tamaño y cómo vende', () => {
  it('una persona o un equipo', () => {
    expect(equipoDe(fila({ equipo: 1 }))).toBe('Una persona')
    expect(equipoDe(fila({ equipo: 3 }))).toBe('Equipo de 3')
    expect(equipoDe(fila({ equipo: 0 }))).toBe('Una persona')
  })

  it('tienda online, vidriera o reservas; con local, sin local o sin el dato', () => {
    expect(ventaDe(fila())).toEqual({ modo: 'Tienda online', local: 'Con local' })
    expect(ventaDe(fila({ mode: 'SHOWCASE', localFisico: false }))).toEqual({ modo: 'Vidriera', local: 'Sin local' })
    expect(ventaDe(fila({ localFisico: null }))).toEqual({ modo: 'Tienda online', local: null })
    // En los módulos de reservas no hay carrito ni vidriera: toman reservas.
    expect(ventaDe(fila({ modulo: 'TURNOS', mode: 'FULL' })).modo).toBe('Reservas online')
    expect(ventaDe(fila({ modulo: 'GIMNASIO', mode: 'SHOWCASE' })).modo).toBe('Reservas online')
  })
})

describe('por dónde escribirle', () => {
  it('WhatsApp primero, después las redes y el mail, cada uno con su enlace', () => {
    expect(canalesDe(fila().contact)).toEqual([
      { nombre: 'WhatsApp', texto: '+54 9 3757 000000', url: 'https://wa.me/5493757000000', principal: true },
      { nombre: 'Instagram', texto: '@rama', url: 'https://www.instagram.com/rama' },
      { nombre: 'Email', texto: 'hola@rama.com', url: 'mailto:hola@rama.com' },
    ])
  })

  it('acepta el usuario con o sin arroba y la dirección entera', () => {
    const de = (contact: Partial<FilaDeCartera['contact']>) => canalesDe({ email: null, whatsapp: null, instagram: null, tiktok: null, facebook: null, ...contact })
    expect(de({ instagram: 'rama' })).toEqual([{ nombre: 'Instagram', texto: '@rama', url: 'https://www.instagram.com/rama' }])
    expect(de({ instagram: 'https://instagram.com/rama' })[0].url).toBe('https://instagram.com/rama')
    expect(de({ tiktok: '@rama' })).toEqual([{ nombre: 'TikTok', texto: '@rama', url: 'https://www.tiktok.com/@rama' }])
    expect(de({ facebook: 'ramaindumentaria' })).toEqual([{ nombre: 'Facebook', texto: 'ramaindumentaria', url: 'https://www.facebook.com/ramaindumentaria' }])
  })

  it('sin nada cargado no hay canales', () => {
    expect(canalesDe({ email: null, whatsapp: null, instagram: null, tiktok: null, facebook: null })).toEqual([])
    // Un WhatsApp sin números no arma un enlace roto.
    expect(canalesDe({ email: null, whatsapp: 'consultar', instagram: null, tiktok: null, facebook: null })).toEqual([])
  })
})
