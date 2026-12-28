// Cada plan de Turnos en el panel: qué se ve y qué no en Equipo, Espacios, Ganancias y Avanzado (19/12).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RUBROS_TURNOS, recursosDe, rubroPorKey } from '../../datos'
import { fijarReloj, SEMANA_PARTIDA } from '../../horario'
import type { TurnoAgenda } from '../../datos/agenda'
import { rolesDe, type Persona } from '../../datos/equipo'
import {
  avanzadoRecomendado, avisoDeAgendas, avisoDeAvanzado, avisoDeEquipo, avisoDeFinDePrueba, fraseDeResultados, montoTurnos, planRecomendado, preciosDelAvanzado, preguntaTamano, PRECIOS_TURNOS_POR_DEFECTO, sumaDelAvanzado,
  type PlanDelPanel,
} from '../../datos/planes'
import { funcionesDe } from '../avanzado/datosAvanzado'
import AvanzadoTurnos from '../avanzado/AvanzadoTurnos'
import { TarjetaAvanzado } from '../configuracion/SuscripcionTurnos'
import { PlanDelAlta } from '../../datos/PlanDelAlta'
import Equipo from '../Equipo'
import Espacios from '../Espacios'
import Ganancias from '../Ganancias'

const precios = { independiente: 12900, equipo: 24900, centro: 39900 }
const plan = (vigente: PlanDelPanel['vigente'], elegido = vigente, contrato = false): PlanDelPanel => ({
  vigente, elegido, precios, avanzado: { vigente: contrato || vigente === 'centro', elegido: contrato, precio: elegido === 'independiente' ? 5000 : 7000 },
})
const texto = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const nada = () => {}
beforeEach(() => fijarReloj({ hoy: '2026-12-19', minutos: 11 * 60 }))
afterEach(() => fijarReloj(null))

const barberia = rubroPorKey('barberia')
const spa = rubroPorKey('spa')
const lu: Persona = { id: 'p1', nombre: 'Lu Benítez', rolId: 'profesional', email: '', telefono: '', color: '#3B82F6', recursoId: recursosDe(barberia)[0].id, pago: null }

const equipo = (p?: PlanDelPanel | null) => texto(renderToStaticMarkup(createElement(Equipo, {
  rubro: barberia, semana: SEMANA_PARTIDA, recursos: recursosDe(barberia).slice(0, 1), turnos: [], personas: [lu], roles: rolesDe(barberia),
  jornada: () => [], onGuardar: async () => undefined, onBorrar: nada, onGuardarRol: nada, onBorrarRol: nada, onVerComo: nada,
  real: true, plan: p, onVerPlanes: nada,
} as unknown as Parameters<typeof Equipo>[0])))

describe('Equipo según el plan', () => {
  it('en Independiente queda la ficha de quien atiende y dice qué plan incluye el equipo', () => {
    const t = equipo(plan('independiente'))
    expect(t).toContain('Lu Benítez')
    expect(t).toContain('Editar')
    expect(t).toContain('Sumá a tu equipo con el plan Equipo')
    expect(t).toContain('$24.900 por mes')
    for (const no of ['Invitar miembro', 'Roles y permisos', 'Ver su panel']) expect(t).not.toContain(no)
  })

  it('en la prueba con Independiente elegido se puede todo, y avisa qué va a necesitar', () => {
    const t = equipo(plan('centro', 'independiente'))
    for (const si of ['Invitar miembro', 'Roles y permisos', 'Estás probando el equipo']) expect(t).toContain(si)
  })

  it('en Equipo, en Centro y sin saber el plan, no hay avisos', () => {
    for (const p of [plan('equipo'), plan('centro'), null, undefined]) {
      const t = equipo(p)
      expect(t).toContain('Invitar miembro')
      expect(t).not.toContain('Ver planes')
    }
    expect(avisoDeEquipo(plan('centro', 'equipo'))).toBeNull()
  })
})

describe('Espacios según el plan', () => {
  const espacios = (cuantos: number, p?: PlanDelPanel) => {
    const base = recursosDe(spa)[0]
    return texto(renderToStaticMarkup(createElement(Espacios, {
      rubro: spa, semana: SEMANA_PARTIDA, recursos: Array.from({ length: cuantos }, (_, i) => ({ ...base, id: `r${i}`, nombre: `Sala ${i + 1}` })),
      turnos: [], jornada: () => [], personas: [], onGuardar: nada, onBorrar: nada, plan: p, onVerPlanes: nada,
    } as unknown as Parameters<typeof Espacios>[0])))
  }

  it('al llegar al tope, en lugar de agregar dice qué plan da más', () => {
    const t = espacios(1, plan('independiente'))
    expect(t).toContain('Tu plan Independiente incluye 1 agenda')
    expect(t).toContain('Con Equipo tenés hasta 5, $24.900 por mes')
    expect(t).not.toContain('Agregar una cabina')
    expect(espacios(4, plan('equipo'))).toContain('Agregar una cabina')
    expect(espacios(5, plan('equipo'))).toContain('Con Centro tenés hasta 15')
  })

  it('en la prueba avisa si se pasó del plan elegido; en el tope de Centro no ofrece otro', () => {
    expect(avisoDeAgendas(plan('centro', 'independiente'), 1)).toBeNull()
    expect(avisoDeAgendas(plan('centro', 'independiente'), 2)).toMatchObject({ tipo: 'prueba' })
    expect(avisoDeAgendas(plan('centro'), 15)).toMatchObject({ tipo: 'frena', texto: 'Si necesitás más, escribinos y lo vemos.' })
  })
})

describe('Ganancias de quien atiende solo', () => {
  const turnos: TurnoAgenda[] = [10000, 20000].map((precio, i) => ({ id: `t${i}`, recursoId: 'r1', estado: 'completado', precio, inicio: 600 + i * 60, duracion: 30, clienteId: 'c1', servicio: 'Corte' }) as unknown as TurnoAgenda)
  const ganancias = (solo: boolean) => texto(renderToStaticMarkup(createElement(Ganancias, {
    rubro: barberia, personas: [lu], roles: rolesDe(barberia), clientes: [], turnosDelDia: (d: number) => (d === 0 ? turnos : []), pagadoHasta: {},
    alcance: 'todo', puedeLiquidar: true, onPagar: nada, onPago: nada, onAvisar: nada, solo,
  })))

  it('ve lo facturado, el promedio y lo que atendió, sin reparto ni comisiones', () => {
    const t = ganancias(true)
    for (const si of ['$30.000', 'Promedio por turno', '$15.000', 'Lo que atendiste', 'Corte']) expect(t).toContain(si)
    for (const no of ['Para el equipo', 'Pendiente de pago', 'Cómo se reparte', 'Sin definir', 'comisiones']) expect(t).not.toContain(no)
  })

  it('con equipo sigue como estaba', () => {
    expect(ganancias(false)).toContain('Para el equipo')
  })
})

describe('Avanzado rubro por rubro', () => {
  it('en un negocio real no aparece lo que todavía es una muestra; en la demo sí', () => {
    for (const r of RUBROS_TURNOS) {
      const ids = funcionesDe(r, true).map(f => f.id)
      for (const demo of ['paquetes', 'precios-horario'] as const) expect(ids).not.toContain(demo)
      expect(funcionesDe(r).map(f => f.id)).toContain('paquetes')
    }
  })

  it('cada rubro tiene al menos una función de verdad recomendada', () => {
    const sin = RUBROS_TURNOS.filter(r => !funcionesDe(r, true).some(f => f.recomendada?.(r))).map(r => r.key)
    expect(sin).toEqual([])
  })

  it('en salud no hay tarjeta de fidelidad, salvo en medicina alternativa; y el texto de los planes dice lo mismo', () => {
    for (const r of RUBROS_TURNOS) {
      const ids = funcionesDe(r, true).map(f => f.id)
      expect(ids.includes('fidelidad')).toBe(r.familia !== 'salud' || r.key === 'medicina-alternativa')
      expect(sumaDelAvanzado(r).join().includes('Tarjeta de fidelidad')).toBe(ids.includes('fidelidad'))
      expect(sumaDelAvanzado(r).join().includes('Catálogo')).toBe(ids.includes('catalogo'))
      expect(sumaDelAvanzado(r).join().includes('Membresías')).toBe(ids.includes('membresias'))
      expect(ids).toContain('mostrador')
    }
  })

  it('solo la regla para quien falta va en todos los planes', () => {
    for (const r of RUBROS_TURNOS) expect(funcionesDe(r, true).filter(f => f.enTodos).map(f => f.id)).toEqual(['faltas'])
  })
})

describe('el modelo: el plan es el tamaño y el Avanzado se suma a cualquiera', () => {
  const recomendado = (key: string) => {
    const r = rubroPorKey(key)
    const p = planRecomendado(r)
    const grupo = r.familia === 'salud' ? 'profesionales' : r.familia === 'belleza' ? 'belleza' : 'bienestar'
    return montoTurnos(PRECIOS_TURNOS_POR_DEFECTO[grupo], preciosDelAvanzado(PRECIOS_TURNOS_POR_DEFECTO), p, avanzadoRecomendado(r))
  }

  it('lo que se le recomienda a cada tipo de negocio', () => {
    for (const k of ['unas', 'pestanas', 'estilista']) expect(recomendado(k)).toBe(17900)
    for (const k of ['podologia', 'nutricion']) expect(recomendado(k)).toBe(20900)
    for (const k of ['maquillaje', 'tatuajes', 'clases']) expect(recomendado(k)).toBe(12900)
    for (const k of ['psico', 'kinesio', 'fono', 'consulta', 'medicina-alternativa']) expect(recomendado(k)).toBe(15900)
    for (const k of ['barberia', 'peluqueria', 'estetica', 'depilacion', 'spa', 'electro']) expect(recomendado(k)).toBe(31900)
    for (const k of ['odonto', 'medicina-estetica']) expect(recomendado(k)).toBe(36900)
    for (const k of ['centro-medico', 'clinica']) expect(recomendado(k)).toBe(49900)
  })

  it('el aviso del hub: falta contratarlo, se está probando, o nada', () => {
    expect(avisoDeAvanzado(plan('independiente'))).toMatchObject({ tipo: 'frena', titulo: 'Sumá el Avanzado por $5.000 por mes' })
    expect(avisoDeAvanzado(plan('centro', 'independiente'))).toMatchObject({ tipo: 'prueba' })
    for (const p of [plan('independiente', 'independiente', true), plan('centro', 'equipo', true), plan('centro'), null]) expect(avisoDeAvanzado(p)).toBeNull()
  })

  it('al terminar la prueba dice la fecha, lo que hizo Orbi y cuánto sale seguir', () => {
    const fin = { vence: '2026-12-22T15:00:00.000Z', resultados: { mensajes: 42, turnos: 9, avisos: 0, premios: 0 } }
    expect(avisoDeFinDePrueba(plan('centro', 'independiente'))).toBeNull()
    expect(avisoDeFinDePrueba({ ...plan('centro', 'independiente'), finDePrueba: fin })).toMatchObject({
      titulo: 'Tu prueba gratis termina el 22 de diciembre',
      texto: 'Orbi contestó 42 mensajes y sacó 9 turnos. Elegiste Independiente, $12.900 por mes. Para que Orbi siga contestando, sumá el Avanzado por $5.000 por mes más.',
    })
    expect(avisoDeFinDePrueba({ ...plan('centro', 'independiente', true), finDePrueba: { ...fin, resultados: null } })?.texto).toBe('Seguís con Independiente + Avanzado por $17.900 por mes.')
  })

  it('la frase de lo que hizo no muestra ceros', () => {
    expect(fraseDeResultados({ mensajes: 42, turnos: 9, avisos: 4, premios: 1 }))
      .toBe('Orbi contestó 42 mensajes y sacó 9 turnos. Salieron 4 avisos de «te toca volver». La tarjeta de fidelidad dio 1 turno de premio.')
    expect(fraseDeResultados({ mensajes: 0, turnos: 1, avisos: 0, premios: 0 })).toBe('Orbi sacó 1 turno.')
    expect(fraseDeResultados({ mensajes: 0, turnos: 0, avisos: 0, premios: 0 })).toBeNull()
    expect(fraseDeResultados({ mensajes: 0, turnos: 0, avisos: 0, premios: 0, canjes: 0 })).toBeNull()
    expect(fraseDeResultados({ mensajes: 0, turnos: 0, avisos: 0, premios: 0, canjes: 3 })).toBe('Se canjearon 3 premios con puntos.')
  })
})

describe('el plan en el alta', () => {
  const alta = (key: string, elegido: PlanDelPanel['elegido'], avanzado = false, declarado: PlanDelPanel['elegido'] | null = elegido) =>
    texto(renderToStaticMarkup(createElement(PlanDelAlta, {
      rubro: rubroPorKey(key), precios: PRECIOS_TURNOS_POR_DEFECTO, plan: elegido, onPlan: nada, declarado, avanzado, onAvanzado: nada, dias: 25,
    }))).replace(/\u00a0/g, ' ')

  it('suma el tamaño y el Avanzado en un solo precio', () => {
    expect(alta('barberia', 'independiente')).toContain('Plan Independiente $ 12.900 por mes')
    expect(alta('barberia', 'independiente', true)).toContain('Plan Independiente + Avanzado $ 17.900 por mes')
    const t = alta('barberia', 'equipo', true)
    for (const si of ['Solo yo', 'Hasta 5 barberos', 'Cada barbero entra con su usuario', '+ $ 7.000 por mes', 'Plan Equipo + Avanzado $ 31.900 por mes', '$ 4.980 por barbero']) expect(t).toContain(si)
  })

  it('en Centro el Avanzado viene incluido: no se ofrece ni se suma', () => {
    const t = alta('barberia', 'centro', true)
    expect(t).toContain('Ya incluido')
    expect(t).not.toContain('Sumar el Avanzado')
    expect(t).toContain('Plan Centro $ 39.900 por mes')
  })

  it('si elige menos de lo que dijo tener, cuenta qué queda afuera y cuánto es la diferencia', () => {
    const t = alta('barberia', 'independiente', false, 'equipo')
    expect(t).toContain('Nos dijiste «Hasta 5 barberos»')
    expect(t).toContain('$ 12.000 por mes')
    expect(alta('barberia', 'equipo', false, 'centro')).toContain('entran 5')
    for (const d of ['independiente', 'equipo', null] as const) expect(alta('barberia', 'equipo', false, d)).not.toContain('Nos dijiste')
  })

  it('en un rubro por cabinas no habla de personas', () => {
    const t = alta('estetica', 'independiente')
    expect(t).toContain('1 cabina')
    expect(t).not.toContain('Solo yo')
    expect(preguntaTamano(rubroPorKey('estetica'))).toBe('¿Cuántas cabinas tenés?')
    expect(preguntaTamano(rubroPorKey('barberia'))).toBe('¿Cuántos atienden?')
  })
})

describe('la tarjeta del Avanzado en Suscripción', () => {
  const tarjeta = (p: Partial<Parameters<typeof TarjetaAvanzado>[0]>) => texto(renderToStaticMarkup(createElement(TarjetaAvanzado, {
    rubro: barberia, plan: 'equipo', contratado: false, precio: 7000, estado: 'prueba', resultados: null, guardando: false, onCambiar: nada, ...p,
  })))

  it('en la prueba muestra lo que hizo y ofrece quedárselo', () => {
    const t = tarjeta({ resultados: { mensajes: 42, turnos: 9, avisos: 0, premios: 0 } })
    for (const si of ['En tu prueba', 'Orbi contestó 42 mensajes y sacó 9 turnos.', 'Sumar por $', '7.000', 'se apaga al terminar la prueba']) expect(t).toContain(si)
  })

  it('contratado se puede sacar; en Centro no hay nada que cobrar', () => {
    expect(tarjeta({ contratado: true, estado: 'activo' })).toContain('Sacar el Avanzado')
    const centro = tarjeta({ plan: 'centro', estado: 'activo' })
    expect(centro).toContain('Incluido en Centro')
    for (const no of ['Sumar por', 'Sacar el Avanzado']) expect(centro).not.toContain(no)
  })
})
