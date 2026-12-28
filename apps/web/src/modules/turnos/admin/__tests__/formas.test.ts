// "Ver como": qué se guarda, y que todas las formas de un módulo muestren lo mismo.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RUBROS_TURNOS, esSalud, rubroPorKey, type Cliente } from '../../datos'
import { fijarReloj } from '../../horario'
import type { TurnoAgenda } from '../../datos/agenda'
import { agruparClientes, diasSinVenir, porLetra } from '../../datos/clientes'
import { ahoraYDespues, diaTxt, enOrdenDeDias, mitades, nombreCorto, nombresTxt, pasoSiguiente, porSemana, ratosLibres, ratosTxt } from '../../datos/dia'
import { entradasDe } from '../../datos/equipo'
import { BENEFICIOS_INICIALES, POLITICA_INICIAL } from '../../datos/negocio'
import { AgendaLibreta, AgendaPorEstado, AgendaTablero } from '../AgendaFormas'
import { LibretaMes, LibretaSemana, TableroMes, TableroSemana, type PropsPeriodo } from '../AgendaPeriodo'
import GastosTurnos from '../GastosTurnos'
import MetricasTurnos from '../MetricasTurnos'
import RolesPermisos from '../Roles'
import { gruposDeReglas, type CtxReglas, type Regla, type Reglas } from '../configuracion/reglas'
import { ReglasFormas } from '../configuracion/ReglasFormas'
import { FORMAS_DE, claveDeFormas, parsearFormas } from '../formas'

const texto = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,;])/g, '$1')
beforeEach(() => fijarReloj({ hoy: '2026-12-05', minutos: 11 * 60 }))
afterEach(() => fijarReloj(null))

describe('lo guardado', () => {
  it('lee lo que eligió cada uno e ignora lo que no existe', () => {
    expect(parsearFormas('{"agenda":"libreta","clientes":"columnas","otro":"tablero","reglas":"tablero"}')).toEqual({ agenda: 'libreta', reglas: 'tablero' })
    for (const roto of [null, '', 'no es json', 'null', '[]', '3']) expect(parsearFormas(roto)).toEqual({})
  })
  it('es de cada persona, y la demo tiene la suya', () => {
    expect(new Set([claveDeFormas('a'), claveDeFormas('b'), claveDeFormas()]).size).toBe(3)
  })
  it('las de fábrica', () => {
    expect(Object.fromEntries(Object.entries(FORMAS_DE).map(([m, f]) => [m, f[0]]))).toEqual({
      agenda: 'columnas', clientes: 'renglones', servicios: 'renglones', equipo: 'renglones', espacios: 'renglones', ganancias: 'renglones', reglas: 'palabras',
    })
  })
})

const turno = (id: string, inicio: number, estado: TurnoAgenda['estado'], extra: Partial<TurnoAgenda> = {}): TurnoAgenda =>
  ({ id, recursoId: 'r1', dia: 0, inicio, duracion: 30, clienteId: id, servicio: 'Corte', precio: 1000, estado, ...extra }) as TurnoAgenda

describe('el día', () => {
  const turnos = [turno('a', 600, 'completado'), turno('b', 645, 'en-curso'), turno('c', 720, 'confirmado'), turno('d', 750, 'pendiente'), turno('e', 690, 'cancelado')]
  it('quién está y quién sigue', () => {
    const { ahora, sigue } = ahoraYDespues(turnos, 'r1', 0)
    expect([ahora?.id, sigue?.id]).toEqual(['b', 'c'])
    expect(ahoraYDespues(turnos, 'r1', 1)).toMatchObject({ ahora: null, sigue: { id: 'a' } })
    expect(ahoraYDespues(turnos, 'r1', -1)).toEqual({ ahora: null, sigue: null })
  })
  it('los ratos libres, de ahora en adelante y sin contar los cancelados', () => {
    const ratos = ratosLibres(turnos, [[540, 780], [960, 1080]], 'r1', 0)
    expect(ratos).toEqual([[675, 720], [960, 1080]])
    expect(ratosTxt(ratos)).toBe('de 11:15 a 12:00 y de 16:00 a 18:00')
    expect(ratosTxt([])).toBe('')
    expect(ratosLibres(turnos, [[540, 780]], 'r1', -1)).toEqual([])
  })
  it('el paso que sigue: nunca atendido antes de la hora', () => {
    expect(pasoSiguiente(turno('x', 900, 'pendiente'))?.estado).toBe('confirmado')
    expect(pasoSiguiente(turno('x', 900, 'confirmado'))).toBeNull()
    expect(pasoSiguiente(turno('x', 600, 'confirmado', { dia: 2 }))).toBeNull()
    expect(pasoSiguiente(turno('x', 600, 'confirmado'))?.estado).toBe('completado')
    expect(pasoSiguiente(turno('x', 645, 'en-curso'))?.estado).toBe('completado')
    for (const e of ['completado', 'ausente', 'cancelado'] as const) expect(pasoSiguiente(turno('x', 600, e))).toBeNull()
  })
  it('los nombres cortos', () => {
    expect([nombreCorto('Lucas Díaz', true), nombreCorto('Dra. Ana Ruiz', true), nombreCorto('Cabina 2', false)]).toEqual(['Lucas', 'Dra. Ana', 'Cabina 2'])
  })

  const rubro = rubroPorKey('barberia')
  const props = {
    rubro, dia: 0, turnos, recursos: [{ id: 'r1', nombre: 'Lucas Díaz', rol: 'Barbero', color: '#3B82F6', horario: '', dias: '', atiende: [] }],
    jornada: () => [[540, 780], [960, 1080]] as [number, number][], nombreCliente: (id: string) => `Cliente ${id.toUpperCase()}`, puedeAgendar: true, editables: ['r1'],
    onAbrir: () => {}, onNuevo: () => {}, onEstado: async () => {},
  }
  it('tablero', () => {
    const t = texto(renderToStaticMarkup(createElement(AgendaTablero, { ...props, desde: 540, hasta: 1080 })))
    for (const x of ['Lucas está con', 'hasta 11:15', 'Sigue Cliente C a las 12:00', 'Falta confirmar', 'Lugar libre hoy', 'Dar turno']) expect(t).toContain(x)
  })
  it('libreta y por estado muestran todos los turnos', () => {
    const lib = texto(renderToStaticMarkup(createElement(AgendaLibreta, props)))
    for (const id of 'ABCDE') expect(lib).toContain(`Cliente ${id}`)
    expect(lib).toContain('Mañana')
    const est = texto(renderToStaticMarkup(createElement(AgendaPorEstado, { ...props, conHoy: true, conQuien: false })))
    for (const id of 'ABCD') expect(est).toContain(`Cliente ${id}`)
    expect(est).not.toContain('Cliente E')
    expect(est).toContain('En el sillón 1')
  })
  it('sin permiso no ofrece nada para tocar de un paso', () => {
    const sin = { ...props, editables: [], puedeAgendar: false }
    expect(texto(renderToStaticMarkup(createElement(AgendaPorEstado, { ...sin, conHoy: true, conQuien: false })))).not.toContain('Atendido ')
    expect(texto(renderToStaticMarkup(createElement(AgendaTablero, { ...sin, desde: 540, hasta: 1080 })))).not.toContain('Dar turno')
    expect(texto(renderToStaticMarkup(createElement(AgendaLibreta, sin)))).not.toContain('Anotar')
  })
})

describe('la semana y el mes', () => {
  // Hoy es sábado 5: el lunes de esa semana es el 30/11 (-5).
  const porDia = new Map([[-5, [turno('a', 600, 'completado', { dia: -5 })]], [0, [turno('b', 540, 'completado', { dia: 0 }), turno('c', 700, 'confirmado', { dia: 0 })]], [2, [turno('d', 600, 'pendiente', { dia: 2 }), turno('e', 660, 'cancelado', { dia: 2 })]]])
  const base: PropsPeriodo = {
    rubro: rubroPorKey('barberia'), dias: [-5, -4, 0, 2], turnosDe: d => porDia.get(d) ?? [], atiende: d => d !== -4, conQuien: true,
    recursos: [{ id: 'r1', nombre: 'Lucas Díaz', rol: 'Barbero', color: '#3B82F6', horario: '', dias: '', atiende: [] }],
    nombreCliente: id => `Cliente ${id.toUpperCase()}`, puedeAgendar: true, editables: ['r1'], onAbrir: () => {}, onNuevo: () => {}, onEstado: async () => {}, onVerDia: () => {},
  }
  const ver = (C: (p: PropsPeriodo) => ReturnType<typeof TableroSemana>, p = base) => texto(renderToStaticMarkup(createElement(C, p)))

  it('los días', () => {
    expect([diaTxt(0), diaTxt(-5), diaTxt(2)]).toEqual(['Hoy', 'Lun 30', 'Lun 7'])
    expect(porSemana([-4, -3, 0, 1, 2, 9])).toEqual([[-4, -3, 0, 1], [2], [9]])
    expect([mitades([1, 2, 3]), mitades([1]), mitades([])]).toEqual([[[1, 2], [3]], [[1]], []])
    expect([nombresTxt(['Ana']), nombresTxt(['Ana', 'Beto']), nombresTxt(['Ana', 'Beto', 'Caro', 'Dani', 'Ema'])]).toEqual(['Ana', 'Ana y Beto', 'Ana, Beto, Caro y 2 más'])
    expect(enOrdenDeDias([...porDia.values()].flat().reverse()).map(t => t.id).join('')).toBe('abcde')
  })
  it('tablero de la semana: hoy empieza por lo que falta, y lo que hay que confirmar va aparte', () => {
    const t = ver(TableroSemana)
    for (const x of ['Hoy 2 turnos', 'Cliente C', 'Ver los 2', 'No atiende.', 'Falta confirmar', 'Lun 7 · 10:00', 'Confirmar']) expect(t).toContain(x)
    expect(t).not.toContain('Cliente B')
    expect(t).not.toContain('Cliente E')
  })
  it('libreta de la semana: están todos, día por día', () => {
    const t = ver(LibretaSemana)
    for (const id of 'ABCDE') expect(t).toContain(`Cliente ${id}`)
    expect(t).toContain('Lunes 30')
    expect(t.match(/Anotar otro turno/g)).toHaveLength(2) // hoy y el lunes que viene: lo que pasó no se anota
  })
  it('el mes, por semana o en dos hojas, dice cuántos hay cada día', () => {
    const tab = ver(TableroMes), lib = ver(LibretaMes)
    for (const t of [tab, lib]) for (const d of ['Lun 30', 'Mar 1', 'Hoy', 'Lun 7']) expect(t).toContain(d)
    expect(tab).toContain('Del 30 al 5 3 turnos')
    expect(lib).toContain('No atiende')
  })
  it('por estado dice de qué día es, y no larga cientos de turnos juntos', () => {
    const muchos = Array.from({ length: 30 }, (_, i) => turno(`x${i}`, 600, 'confirmado', { dia: i + 1 }))
    const t = texto(renderToStaticMarkup(createElement(AgendaPorEstado, { ...base, turnos: muchos, conHoy: false, variosDias: true, conQuien: true })))
    expect(t).toContain('Dom 6 · 10:00 con Lucas')
    expect(t).toContain('Ver los 30')
    expect(t.match(/Cliente X/g)).toHaveLength(12)
    expect(t).not.toContain('En el sillón')
  })
})

describe('el selector no se pierde al cambiar de vista o de pestaña', () => {
  const codigo = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
  // Sin DOM no se puede tocar un botón: se mira que nadie lo ate a una vista o a una sección.
  it.each(['Agenda.tsx', 'Ganancias.tsx', 'Clientes.tsx', 'Espacios.tsx', 'configuracion/Reservas.tsx'])('%s: siempre', f => {
    expect(codigo(f)).toMatch(/^\s*\{verComo\}\s*$/m)
    expect(codigo(f)).not.toMatch(/(===|!==)[^\n]*&& verComo/)
  })
  it('Equipo: también en los roles', () => { expect(codigo('Equipo.tsx')).not.toMatch(/tab ===[^\n]*verComo/) })
  it('los roles, los gastos y las métricas toman la forma', () => {
    const roles = renderToStaticMarkup(createElement(RolesPermisos, { forma: 'tablero', rubro: rubroPorKey('barberia'), roles: [], personas: [], onGuardar: () => {}, onBorrar: () => {} }))
    expect(roles).toContain('data-forma="tablero"')
    const gastos = (forma: 'renglones' | 'tablero' | 'libreta') => renderToStaticMarkup(createElement(GastosTurnos, { forma, propio: false, solo: true, personas: [], movimientos: [], error: null, onReintentar: () => {}, rango: [-5, 0], base: { label: 'Facturaste', valor: 1000 }, descontados: new Set<string>(), puedeAnotar: true, onCrear: async () => true, onBorrar: () => {} }))
    const metricas = (forma: 'renglones' | 'tablero' | 'libreta') => renderToStaticMarkup(createElement(MetricasTurnos, { forma, propio: false, periodo: 'semana', personas: [], recursos: [{ id: 'r1' }] as unknown as PropsPeriodo['recursos'], turnosDelDia: d => [turno(`t${d}`, 600, 'completado', { dia: d })], jornada: () => [], visitas: () => 1 }))
    for (const ver of [gastos, metricas]) {
      expect(ver('libreta')).toContain('class="tuf-libreta"')
      expect(ver('tablero')).toContain('tuf-tablero')
      expect(ver('renglones')).not.toMatch(/class="[^"]*tuf-(libreta|tablero)/)
    }
    for (const f of ['renglones', 'tablero', 'libreta'] as const) for (const x of ['Facturado', 'Turnos atendidos', 'Ocupación', 'Clientes que vuelven', 'Ausencias', 'Lo que más se pide', 'Facturado por día']) expect(texto(metricas(f)), f).toContain(x)
  })
})

describe('los clientes', () => {
  const c = (id: string, nombre: string, ultima: string) => ({ id, nombre, ultima, visitas: 1 }) as Cliente
  it('cuánto hace que no vienen', () => {
    expect([diasSinVenir('01/12'), diasSinVenir('05/12/25'), diasSinVenir('—')]).toEqual([4, 365, null])
  })
  it('hoy, los que se alejaron y los demás: cada uno en un solo grupo', () => {
    const lista = [c('1', 'Ana', '01/12'), c('2', 'Beto', '01/09'), c('3', 'Caro', '01/09'), c('4', 'Dani', '—')]
    const grupos = agruparClientes(lista, new Map([['3', turno('t', 700, 'confirmado')]]))
    expect(grupos.map(g => [g.id, g.lista.map(x => x.id).join()])).toEqual([['hoy', '3'], ['lejos', '2'], ['demas', '1,4']])
  })
  it('por orden alfabético, la letra una sola vez', () => {
    expect(porLetra([c('1', 'Óscar', ''), c('2', 'ana', ''), c('3', 'Olga', '')]).map(x => `${x.letra}:${x.c.nombre}`)).toEqual(['A:ana', 'O:Olga', ':Óscar'])
  })
})

it('lo que entró: por día en la semana, por semana en el mes, y siempre suma lo mismo', () => {
  const del = (d: number) => [turno(`t${d}`, 600, 'completado', { dia: d })]
  const semana = entradasDe(-5, 0, del), mes = entradasDe(-34, 0, del)
  expect(semana).toHaveLength(6)
  expect(semana.at(-1)?.label).toBe('Hoy')
  expect(mes.length).toBeLessThan(8)
  expect(mes.reduce((s, e) => s + e.valor, 0)).toBe(35_000)
})

describe('las reglas dicen lo mismo en las tres formas', () => {
  const base: Reglas = {
    minAnt: 120, maxAnt: 30, buffer: 5, grilla: 30, confirmacion: 'auto', elegirRecurso: true, cualquiera: true, sena: true, senaTipo: 'pct', senaPct: 30, senaFijo: '5000',
    reprogramar: true, reproHoras: 12, reproMax: 2, limite: 2, espera: true, esperaMin: 30, ausentes: true, obraSocial: true, dni: true, motivo: false,
  }
  const ctx = (o: Partial<CtxReglas> = {}): CtxReglas => ({
    rubro: rubroPorKey('barberia'), real: true, v: base, set: () => {}, politica: POLITICA_INICIAL, ponerPolitica: () => {}, cuentas: BENEFICIOS_INICIALES, ponerCuenta: () => {},
    ejemplo: { nombre: 'Corte', precio: 10000, duracion: 30 }, senaMonto: 3000, ...o,
  })
  const enTexto = (rs: (string | Regla)[]) => rs.filter((x): x is Regla => typeof x !== 'string').map(r => r.id).sort()

  it.each(RUBROS_TURNOS.map(r => [r.key, r] as const))('%s: con seña, toda regla está en las palabras', (_, rubro) => {
    for (const real of [true, false]) for (const g of gruposDeReglas(ctx({ rubro, real }))) {
      expect(enTexto(g.texto), g.id).toEqual(g.reglas.map(r => r.id).sort())
      for (const r of g.reglas) { expect(r.valor, r.id).not.toBe(''); expect(renderToStaticMarkup(createElement('div', null, r.editor(() => {})))).toContain('<button') }
    }
  })
  it('se lee de corrido', () => {
    const t = texto(renderToStaticMarkup(createElement(ReglasFormas, { forma: 'palabras', grupos: gruposDeReglas(ctx()) })))
    expect(t).toContain('Tus clientes reservan con 2 horas de anticipación y hasta 30 días antes. Ven un horario cada 30 min, con 5 min de margen entre turnos.')
    expect(t).toContain('El turno se confirma solo. Tus clientes eligen con quién atenderse y pueden tener hasta 2 turnos a la vez.')
    expect(t).toContain('Para reservar pagan una seña del 30%.')
  })
  it('sin seña no se habla de qué pasa con ella, y los valores raros de la API se muestran', () => {
    const [h, , s] = gruposDeReglas(ctx({ v: { ...base, sena: false, minAnt: 90 } }))
    expect(enTexto(s.texto)).not.toContain('fuera')
    expect(h.reglas[0].valor).toBe('90 min')
  })
  it('los datos del paciente, solo en salud', () => {
    for (const r of RUBROS_TURNOS) expect(gruposDeReglas(ctx({ rubro: r })).some(g => g.reglas.some(x => x.id === 'datos'))).toBe(esSalud(r))
  })
  it.each(['renglones', 'tablero'] as const)('%s muestra todas con su valor', forma => {
    const grupos = gruposDeReglas(ctx())
    const t = texto(renderToStaticMarkup(createElement(ReglasFormas, { forma, grupos })))
    for (const r of grupos.flatMap(g => g.reglas)) { expect(t).toContain(r.label); expect(t).toContain(r.valor) }
  })
})
